/**
 * ExerciseLibraryScreen — the library as a list you narrow, not a tree you open.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ( ‹ Back )                    ( Edit list )  │
 *   │ Exercise library                             │
 *   │ Search exercises                             │  ← a visible label
 *   │ ╭ Name, muscle or equipment                ╮ │
 *   │ ( ✓ All ) ( Push ) ( Pull ) ( Legs ) …       │  ← fill + ✓ when selected
 *   │ Recently used  ( Dips ) ( Bench press ) …    │
 *   │ Push                                    12   │
 *   │ Bench press              80 kg × 6       ›   │  ← last top set, then ›
 *   │ Chest · Weight & reps                        │
 *   │ ╭──────────── + Create exercise ───────────╮ │  ← pinned
 *   └──────────────────────────────────────────────┘
 *
 * TWO MODES, ONE RULE: BROWSING IS NARROWED BY A CHIP, SEARCHING IS FLAT.
 *
 * 4.0 browsed a two-level disclosure tree. 4.1 shows the list and puts the
 * library's own grouping — push, pull, legs, core, cardio, skill — in a row of
 * chips above it (`lib/libraryList.ts` says why, and why the chip lives in the
 * shell's `expanded` set). A selected cluster lists its muscle groups, each
 * starting with `Add exercise to <muscle>`: creating from inside `chest` files
 * the new exercise under `chest` without picking the muscle twice, so a group
 * with nothing in it is still drawn — it is a destination, not dead space. The
 * moment a query exists the question is "where is the plank", and the answer is
 * one flat ranked list with `Create “<query>”` above it.
 *
 * EVERY ROW ENDS WITH › and says what you did last time (`80 kg × 6`, or "Not
 * done yet"). It opens what it opened before — the exercise's history from the
 * library, the pick from the picker.
 *
 * DELETE IS A MODE, AND IT ASKS (U15). In a list you are PICKING from, a mark
 * beside each row reads as "deselect", so rows only pick, and `Edit list` turns
 * the screen into the other thing: each row ends in a labelled `Delete` instead
 * of ›, a tap on the row picks nothing, and the header says `Done editing`. The
 * rule is `exerciseRowControls` in `lib/discoverability.ts`. It never deletes on
 * the tap: the confirmation is the parent's, because deleting an exercise also
 * edits every routine holding it — a sentence the parent can write and this
 * screen cannot.
 *
 * `Create exercise` is the one primary action, pinned at the foot like every
 * screen's (it was a `+ New exercise` row at the top of the list).
 */

import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubblePressable } from '../components/bubbles';
import { Icon } from '../components/Icon';
import { switcherBack } from '../components/LibrarySwitch';
import { pressedStyle } from '../components/motion';
import { FieldWell, PrimaryButton, SelectChip } from '../components/primitives';
import { RowPill } from '../components/ReorderRow';
import { FADE_ON, RunningText } from '../components/RunningText';
import { ScreenHeader } from '../components/ScreenHeader';
import { useKeyboardOverlap } from '../hooks/useKeyboard';
import { usePlural, useT } from '../hooks/useT';
import { exerciseRowControls } from '../lib/discoverability';
import { KEYBOARD_GAP } from '../lib/keyboard';
import { numFont, uiFont } from '../lib/fonts';
import {
  exerciseMeta,
  filterFromExpanded,
  formatTopSet,
  lastTopSets,
  togglesToSelect,
  type LibraryFilter,
  type TopSet,
} from '../lib/libraryList';
import { CLUSTERS, buildMuscleTree, clusterLabel, muscleLabel } from '../lib/muscles';
import { useSettings } from '../state/settingsStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';
import { ctaSlot, palette } from '../theme/tokens';
import type { Exercise, ID, MuscleGroup, UnitSystem } from '../types/models';

/* Disclosure keys, kept: the shell's `expanded` set still holds the chip as a cluster key. */
export const clusterKey = (cluster: string) => `cluster:${cluster}`;
export const muscleKey = (muscle: string) => `muscle:${muscle}`;

interface ExerciseLibraryScreenProps {
  query: string;
  /** The whole live library. Browse mode builds its own sections from this. */
  exercises: Exercise[];
  /** `exercises` narrowed by `query` and ranked. Only used while searching. */
  matches: Exercise[];
  recentlyUsed: Exercise[];
  /**
   * Held by the parent so it survives a trip to the create screen and back.
   * Since 4.1 it carries the selected chip (a cluster key) — `lib/libraryList.ts`.
   */
  expanded: ReadonlySet<string>;
  onToggleExpanded: (key: string) => void;
  /** Absent when the library is a tab root rather than a pushed picker. */
  onBack?: () => void;
  /**
   * The picker's title. Defaults to `Add exercise` as a picker; a caller with a
   * more specific destination says so ("Add to workout"). Ignored when the
   * screen is the library reached from Routines (`switcher`): that one is
   * `Exercise library`.
   */
  kicker?: string;
  onChangeQuery: (query: string) => void;
  onPick: (exerciseId: ID) => void;
  /** `muscle` pre-files the new exercise under the group it was created from. */
  onCreate: (name: string, muscle?: MuscleGroup) => void;
  onDelete: (exercise: Exercise) => void;
  /**
   * The Routines screen's `LibrarySwitch` when this is the library reached from
   * it. Not drawn here since 4.1; it supplies the Back that returns to the list
   * (`switcherBack`).
   */
  switcher?: ReactNode;
  /** The scroll's foot — at least clear of the pinned `Create exercise`. */
  footInset?: number;
}

export function ExerciseLibraryScreen({
  query,
  exercises,
  matches,
  recentlyUsed,
  expanded,
  onToggleExpanded,
  onBack,
  kicker,
  onChangeQuery,
  onPick,
  onCreate,
  onDelete,
  switcher,
  footInset = 40,
}: ExerciseLibraryScreenProps) {
  const t = useT();
  const counted = usePlural();
  const insets = useSafeAreaInsets();
  /* Local: leaving the screen ends the mode, which is what a mode should do. */
  const [editing, setEditing] = useState(false);
  const controls = exerciseRowControls(editing);
  /*
   * The rows' two handlers, stable across renders so `ExerciseRow` can be
   * memoized: the query lives in the shell, so every keystroke re-rendered every
   * matching row to type one letter. The shell's handlers are fresh on each of
   * its renders, hence the ref.
   */
  const rowActions = useRef({ onPick, onDelete });
  rowActions.current = { onPick, onDelete };
  const pickRow = useCallback((id: ID) => rowActions.current.onPick(id), []);
  const deleteRow = useCallback((exercise: Exercise) => rowActions.current.onDelete(exercise), []);

  const trimmed = query.trim();
  const filter = filterFromExpanded(expanded);
  const { clusters, unfiled } = useMemo(() => buildMuscleTree(exercises), [exercises]);
  const workouts = useWorkoutHistory((s) => s.workouts);
  const tops = useMemo(() => lastTopSets(workouts), [workouts]);
  const unitSystem = useSettings((s) => s.unitSystem);

  const select = (next: LibraryFilter) => {
    for (const key of togglesToSelect(expanded, next)) onToggleExpanded(key);
  };

  const fromRoutines = switcher != null;
  const back = switcherBack(switcher) ?? onBack;
  const title = editing
    ? t('Editing the library')
    : fromRoutines || !onBack
      ? t('Exercise library')
      : (kicker ?? t('Add exercise'));

  const ctaBottom = insets.bottom + ctaSlot.bottomPushed;
  /*
   * The keyboard's share of the foot. Android moves nothing for it
   * (`lib/keyboard.ts`), and this scroll ends at the screen's foot, so while the
   * search field holds it the last matches sat under it and could not be
   * scrolled up to be tapped. Not a `KeyboardAwareScrollView`: its field is
   * above the scroll, and that one's reveal would pull the list back to the top.
   */
  const keyboard = useKeyboardOverlap();
  const rowProps = {
    unitSystem,
    onPick: controls.pick ? pickRow : undefined,
    onDelete: controls.remove ? deleteRow : undefined,
  };
  const rows = (list: readonly Exercise[]) =>
    list.map((exercise) => (
      <ExerciseRow key={exercise.id} exercise={exercise} top={tops[exercise.id]} {...rowProps} />
    ));
  const exerciseCount = (count: number) =>
    t('{count} {exercises}', {
      count,
      exercises: counted(count, { one: t('exercise'), many: t('exercises') }),
    });

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader
        kicker={title}
        kickerTone={editing ? 'green' : 'faint'}
        onBack={back}
        action={
          exercises.length > 0 || editing
            ? editing
              ? { label: t('Done editing'), onPress: () => setEditing(false) }
              : { label: t('Edit list'), tone: 'muted', onPress: () => setEditing(true) }
            : undefined
        }
      />

      <View style={{ marginHorizontal: 20, marginBottom: 12 }}>
        <Text
          style={{
            ...uiFont(400),
            fontSize: 13,
            lineHeight: 18,
            marginBottom: 6,
            color: palette.inkMuted,
          }}
        >
          {t('Search exercises')}
        </Text>
        <FieldWell
          value={query}
          size="body"
          placeholder={t('Name, muscle or equipment')}
          onChangeText={onChangeQuery}
          accessibilityLabel={t('Search exercises')}
        />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: Math.max(
            footInset,
            ctaBottom + ctaSlot.height + 32,
            keyboard > 0 ? keyboard + KEYBOARD_GAP : 0,
          ),
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {trimmed ? null : (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('Filter by muscle group')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}
          >
            <SelectChip
              label={t('All')}
              selected={filter === 'all'}
              onPress={() => select('all')}
            />
            {CLUSTERS.map((cluster) => (
              <SelectChip
                key={cluster}
                label={clusterLabel(cluster)}
                selected={filter === cluster}
                onPress={() => select(cluster)}
              />
            ))}
          </View>
        )}

        {/* RECENTLY USED, ABOVE THE LIST: the fastest pick on the screen. Not
            while searching (the ranked matches are the answer then) and not
            while editing — it is a list of shortcuts to PICK. */}
        {recentlyUsed.length > 0 && !editing && !trimmed ? (
          <View style={{ marginBottom: 18 }}>
            <Text
              style={{
                ...uiFont(400),
                fontSize: 13,
                lineHeight: 18,
                marginBottom: 6,
                color: palette.inkMuted,
              }}
            >
              {t('Recently used')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {recentlyUsed.map((exercise) => (
                <BubblePressable
                  key={exercise.id}
                  onPress={() => onPick(exercise.id)}
                  accessibilityRole="button"
                  accessibilityLabel={exercise.name}
                  style={(state) => [
                    pressedStyle(state),
                    {
                      height: 44,
                      paddingHorizontal: 14,
                      borderRadius: 22,
                      borderWidth: 1,
                      borderColor: 'rgba(236,241,238,0.12)',
                      justifyContent: 'center',
                      maxWidth: '100%',
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{ ...uiFont(500), fontSize: 14, color: palette.ink }}
                  >
                    {exercise.name}
                  </Text>
                </BubblePressable>
              ))}
            </View>
          </View>
        ) : null}

        {trimmed ? (
          <>
            {/* Creating from the query names the exercise from what you typed —
                above the matches, where a long partial-match list cannot push it
                off-screen. */}
            <ActionRow
              label={t('Create “{name}”', { name: trimmed })}
              onPress={() => onCreate(trimmed)}
            />
            <SectionHeading
              title={t('{count} {matches}', {
                count: matches.length,
                matches: counted(matches.length, { one: t('match'), many: t('matches') }),
              })}
            />
            {rows(matches)}
          </>
        ) : filter === 'all' ? (
          <>
            {clusters
              .filter((node) => node.total > 0)
              .map((node) => (
                <View key={node.cluster}>
                  <SectionHeading
                    title={clusterLabel(node.cluster)}
                    meta={exerciseCount(node.total)}
                  />
                  {rows(node.groups.flatMap((group) => group.exercises))}
                </View>
              ))}
            {/* Exercises with no muscles set. Listed, not hidden: an exercise you
                cannot find is worse than one filed under nothing. */}
            {unfiled.length > 0 ? (
              <View>
                <SectionHeading title={t('Unfiled')} meta={exerciseCount(unfiled.length)} />
                {rows(unfiled)}
              </View>
            ) : null}
          </>
        ) : (
          clusters
            .filter((node) => node.cluster === filter)
            .flatMap((node) => node.groups)
            .map((group) => (
              <View key={group.muscle}>
                <SectionHeading
                  title={muscleLabel(group.muscle)}
                  meta={exerciseCount(group.exercises.length)}
                />
                {/* First, not last: in a long group the footer sat below the fold. */}
                {editing ? null : (
                  <ActionRow
                    label={t('Add exercise to {muscle}', {
                      muscle: muscleLabel(group.muscle).toLowerCase(),
                    })}
                    onPress={() => onCreate('', group.muscle)}
                  />
                )}
                {rows(group.exercises)}
              </View>
            ))
        )}
      </ScrollView>

      {/* THE ONE PRIMARY ACTION, pinned where every screen keeps it. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(6,8,7,0)', palette.bg, palette.bg]}
        locations={[0, 0.3, 1]}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: ctaBottom + ctaSlot.height + 26,
        }}
      />
      <View
        style={{ position: 'absolute', left: ctaSlot.side, right: ctaSlot.side, bottom: ctaBottom }}
      >
        <PrimaryButton label={t('Create exercise')} icon="plus" onPress={() => onCreate('')} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */

/** A section's 17 px heading, with a meta count at its right. */
function SectionHeading({ title, meta }: { title: string; meta?: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginTop: 14,
        paddingBottom: 4,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{ ...uiFont(600), fontSize: 17, lineHeight: 22, color: palette.ink }}
      >
        {title}
      </Text>
      {meta ? (
        <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>{meta}</Text>
      ) : null}
    </View>
  );
}

/**
 * `+ Add exercise to chest` / `+ Create “plank”` — a row that MAKES something,
 * in the accent, with its plus. Naming the group is the promise that the new
 * exercise lands HERE rather than wherever the create screen defaults to.
 */
function ActionRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [
        pressedStyle(state),
        {
          minHeight: 52,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderBottomWidth: 1,
          borderBottomColor: palette.hairline,
        },
      ]}
    >
      <Icon name="plus" size={16} color={palette.greenBright} />
      <Text
        numberOfLines={1}
        style={{ ...uiFont(600), fontSize: 15, flex: 1 }}
        className="text-acc"
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * One exercise: name, plain meta line, last top set, ›. In edit mode the row
 * picks nothing and ends in a labelled `Delete` that asks (`onDelete`).
 */
const ExerciseRow = memo(function ExerciseRow({
  exercise,
  top,
  unitSystem,
  onPick,
  onDelete,
}: {
  exercise: Exercise;
  top: TopSet | undefined;
  unitSystem: UnitSystem;
  /** Absent in edit mode: the row picks nothing while it is a delete list. */
  onPick?: (id: ID) => void;
  /** Present in edit mode only (U15). */
  onDelete?: (exercise: Exercise) => void;
}) {
  const t = useT();
  const meta = exerciseMeta(exercise);
  const last = formatTopSet(top, exercise, unitSystem);

  return (
    <View
      style={{
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: palette.hairline,
      }}
    >
      <BubblePressable
        onPress={onPick ? () => onPick(exercise.id) : undefined}
        disabled={!onPick}
        accessibilityRole={onPick ? 'button' : 'text'}
        accessibilityLabel={[exercise.name, meta, last ?? t('Not done yet')].join('. ')}
        style={(state) => [
          pressedStyle(state),
          {
            flex: 1,
            minWidth: 0,
            minHeight: 64,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <RunningText
            text={exercise.name}
            fadeColor={FADE_ON.page}
            style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: palette.ink }}
          />
          {meta ? (
            <Text
              numberOfLines={1}
              style={{
                ...uiFont(400),
                fontSize: 13,
                lineHeight: 18,
                marginTop: 2,
                color: palette.inkMuted,
              }}
            >
              {meta}
            </Text>
          ) : null}
        </View>
        {onDelete ? null : (
          <>
            <Text
              numberOfLines={1}
              style={
                last
                  ? { ...numFont(600), fontSize: 15, color: palette.inkSecondary }
                  : { ...uiFont(400), fontSize: 13, color: palette.inkFaint }
              }
            >
              {last ?? t('Not done yet')}
            </Text>
            <Icon name="chevron-right" size={16} color={palette.inkFaint} />
          </>
        )}
      </BubblePressable>

      {onDelete ? (
        <RowPill
          label={t('Delete')}
          spoken={t('Delete {name}', { name: exercise.name })}
          onPress={() => onDelete(exercise)}
          tone="danger"
        />
      ) : null}
    </View>
  );
});
