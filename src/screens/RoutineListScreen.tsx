/**
 * RoutineListScreen — every routine, and the two places beside them (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ( ‹ Back )                                   │  ← back to Home
 *   │ Routines                                     │
 *   │ ╭ Routine order    On · Push is next     › ╮ │
 *   │ │ Exercise library  51 exercises         › │ │  ← `LibrarySwitch`
 *   │ ╰──────────────────────────────────────────╯ │
 *   │ Your routines                     4 routines │
 *   │ ╭ Push day A                       Edit ›  ╮ │
 *   │ │ Push · chest · 6 exercises · 18 sets     │ │
 *   │ │ ( ▶ Start )        ( Move up )(Move down)│ │
 *   │ ╰──────────────────────────────────────────╯ │
 *   │ ( ✦ Build one for me )                       │
 *   │ ╭──────────── + New routine ───────────────╮ │  ← pinned
 *   └──────────────────────────────────────────────┘
 *
 * Pushed from Home's `Routines` pill since 4.1 (it was a tab), so it has a
 * `‹ Back`, and the exercise library is a row in the card at the top rather
 * than a segmented switch (`components/LibrarySwitch.tsx` says why).
 *
 * EACH ROUTINE IS A CARD WITH THREE KINDS OF CONTROL, each a word:
 *   • `Edit ›` opens the routine to edit it (the name too — the card reads it);
 *   • `Start` starts the workout, the same start as Home's
 *     (`navigation/sessionRoute.startsAfterOpen`); absent for a routine whose
 *     every exercise was deleted, which has nothing to start;
 *   • `Move up` / `Move down` reorder the list — the order Home lists routines
 *     in. 4.0 had no way to reorder routines at all.
 *
 * NEW ROUTINE IS THE ONE PRIMARY, pinned at the foot like every pushed screen's
 * (`ctaSlot`). 4.0 asked "Empty or Random…" in a sheet first; the blank
 * routine is what nearly everyone wants, so it is the button, and the random one
 * is the labelled secondary `Build one for me` that opens the same
 * `RandomRoutineSheet` — the roll still happens in the new routine's editor,
 * where the reel can show it.
 *
 * `Routine order` states whether it is on and which routine is next, because a
 * feature that is off and invisible is a feature nobody finds.
 */

import { useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { withLibraryMeta } from '../components/LibrarySwitch';
import { RandomRoutineSheet } from '../components/RandomRoutineSheet';
import { MoveButtons } from '../components/ReorderRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { BubblePressable } from '../components/bubbles';
import { pressedStyle } from '../components/motion';
import { Card, ListRow, PrimaryButton } from '../components/primitives';
import { useLanguage, useT, type Translate } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import type { Language } from '../lib/i18n';
import { describeItemsFocus } from '../lib/muscles';
import { DEFAULT_RANDOM_SPEC, type RandomSpec } from '../lib/randomRoutine';
import { moveAvailability, moveOneStep } from '../lib/routineMoves';
import { useLibrary } from '../state/libraryStore';
import { chip, ctaSlot, palette, radius } from '../theme/tokens';
import type { Exercise, ID, Routine, TrainingSequence } from '../types/models';

interface RoutineListScreenProps {
  routines: Routine[];
  exercisesById: Record<ID, Exercise>;
  sequence: TrainingSequence;
  onOpen: (routineId: ID) => void;
  /** Start this routine as a workout. */
  onStartWorkout: (routineId: ID) => void;
  /** `New routine`: an empty routine, opened in its editor. */
  onCreate: () => void;
  /**
   * `Build one for me`, once the spec sheet says `Roll`. The new routine's
   * editor does the rolling, so the reel plays where the answer lands.
   */
  onCreateRandom: (spec: RandomSpec) => void;
  /** The whole library, for the random sheet and the library row's count. */
  library: readonly Exercise[];
  onOpenSequence: () => void;
  /** The `Exercise library ›` row (`components/LibrarySwitch.tsx`). */
  switcher?: ReactNode;
  /** The scroll's foot: clear of whatever is pinned under the list. */
  footInset?: number;
  /** `‹ Back` — the list is pushed from the Home header since 4.1. */
  onBack?: () => void;
  /**
   * `Move up` / `Move down`: put the routine one place over. Optional — without
   * it the list writes the new order to the library store itself (the order is
   * just the array's; no shape changes), so the buttons work before the shell
   * passes a handler.
   */
  onMoveRoutine?: (routineId: ID, direction: -1 | 1) => void;
}

/** The default reorder: the same array, one routine swapped with its neighbour. */
function moveInStore(routineId: ID, direction: -1 | 1) {
  useLibrary.setState((state) => ({
    routines: moveOneStep(state.routines, (r) => r.id === routineId, direction),
  }));
}

export function RoutineListScreen({
  routines,
  exercisesById,
  sequence,
  onOpen,
  onStartWorkout,
  onCreate,
  onCreateRandom,
  library,
  onOpenSequence,
  switcher,
  footInset = 24,
  onBack,
  onMoveRoutine = moveInStore,
}: RoutineListScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const insets = useSafeAreaInsets();
  /** The random routine's spec sheet. */
  const [rolling, setRolling] = useState(false);
  const ctaBottom = insets.bottom + ctaSlot.bottomPushed;
  const libraryMeta =
    library.length === 1 ? t('1 exercise') : t('{count} exercises', { count: library.length });

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader kicker={t('Routines')} onBack={onBack} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: Math.max(footInset, ctaBottom + ctaSlot.height + 32),
          gap: 18,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Card>
          <ListRow
            label={t('Routine order')}
            meta={orderMeta(sequence, routines, t)}
            onPress={onOpenSequence}
          />
          {switcher ? (
            <>
              <View style={{ height: 1, marginLeft: 16, backgroundColor: palette.hairline }} />
              {withLibraryMeta(switcher, libraryMeta)}
            </>
          ) : null}
        </Card>

        <View style={{ gap: 10 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'baseline',
            }}
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 17, color: palette.ink }}
            >
              {t('Your routines')}
            </Text>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
            >
              {routines.length === 1
                ? t('1 routine')
                : t('{count} routines', { count: routines.length })}
            </Text>
          </View>

          {routines.map((routine, index) => {
            const { canMoveUp, canMoveDown } = moveAvailability(index, routines.length);
            return (
              <RoutineCard
                key={routine.id}
                name={routine.name}
                meta={summarize(routine, exercisesById, t, lang)}
                // A routine whose every exercise was deleted has nothing to start.
                onStart={
                  routine.items.some((item) => exercisesById[item.exerciseId])
                    ? () => onStartWorkout(routine.id)
                    : null
                }
                onEdit={() => onOpen(routine.id)}
                onMoveUp={canMoveUp ? () => onMoveRoutine(routine.id, -1) : null}
                onMoveDown={canMoveDown ? () => onMoveRoutine(routine.id, 1) : null}
              />
            );
          })}
        </View>

        <View style={{ alignSelf: 'flex-start' }}>
          <PrimaryButton
            label={t('Build one for me')}
            icon="sparkle"
            variant="secondary"
            onPress={() => setRolling(true)}
          />
        </View>
      </ScrollView>

      {/* THE ONE PRIMARY, pinned where every pushed screen keeps it, over a fade
          so the list scrolls out beneath it rather than under a hard edge. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(6,8,7,0)', palette.bg, palette.bg]}
          locations={[0, 0.3, 1]}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ctaBottom + 96 }}
        />
        <View style={{ marginHorizontal: ctaSlot.side, marginBottom: ctaBottom }}>
          <PrimaryButton label={t('New routine')} icon="plus" onPress={onCreate} />
        </View>
      </View>

      {rolling ? (
        <RandomRoutineSheet
          exercises={library}
          spec={DEFAULT_RANDOM_SPEC}
          onRoll={(spec) => {
            setRolling(false);
            onCreateRandom(spec);
          }}
          onDismiss={() => setRolling(false)}
        />
      ) : null}
    </View>
  );
}

/**
 * One routine as its own card: the name and what is in it, `Edit ›` beside
 * them, and under them `Start` on the left and the two Move buttons on the
 * right — far enough apart that a thumb going for one does not land on the other.
 */
function RoutineCard({
  name,
  meta,
  onStart,
  onEdit,
  onMoveUp,
  onMoveDown,
}: {
  name: string;
  meta: string;
  onStart: (() => void) | null;
  onEdit: () => void;
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
}) {
  const t = useT();
  return (
    <Card>
      <View style={{ paddingVertical: 14, paddingLeft: 16, paddingRight: 14, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 16, lineHeight: 22, color: palette.ink }}
            >
              {name}
            </Text>
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
            >
              {meta}
            </Text>
          </View>
          <BubblePressable
            onPress={onEdit}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t('Edit {name}', { name })}
            style={(state) => [
              pressedStyle(state),
              { height: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 12 },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 14, color: palette.ink }}
            >
              {t('Edit')}
            </Text>
            <Icon name="chevron-right" size={16} color={palette.inkFaint} />
          </BubblePressable>
        </View>
        <MoveButtons
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          name={name}
          leading={onStart ? <StartPill name={name} onPress={onStart} /> : undefined}
        />
      </View>
    </Card>
  );
}

/** `▶ Start` — a 44 dp chip pill in the accent. Starts the workout. */
function StartPill({ name, onPress }: { name: string; onPress: () => void }) {
  const t = useT();
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={2}
      accessibilityRole="button"
      accessibilityLabel={t('Start {name}', { name })}
      style={(state) => [
        pressedStyle(state),
        {
          height: 44,
          paddingLeft: 12,
          paddingRight: 16,
          borderRadius: radius.pill,
          backgroundColor: chip,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        },
      ]}
    >
      <Icon name="play" size={16} color={palette.acc} />
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 14, color: palette.acc }}
      >
        {t('Start')}
      </Text>
    </BubblePressable>
  );
}

/** "On · Push day A is next", "Off · 3 steps", or "Off · no order set". */
function orderMeta(sequence: TrainingSequence, routines: readonly Routine[], t: Translate): string {
  const steps = sequence.routineIds.length;
  if (steps === 0) return t('Off · no order set');
  if (!sequence.isActive) {
    return steps === 1 ? t('Off · 1 step') : t('Off · {count} steps', { count: steps });
  }
  const nextId = sequence.routineIds[sequence.cursor];
  const next = routines.find((routine) => routine.id === nextId);
  return next ? t('On · {name} is next', { name: next.name }) : t('On');
}

/**
 * "Pull · back, biceps · 6 exercises · 18 sets" — what day it is, then how much.
 *
 * The focus clause comes from the exercises themselves (`lib/muscles.ts`), so it
 * is a fact about the routine rather than a repeat of its name: a routine called
 * "Pull + swimming" that is secretly all squats says `Legs`.
 */
function summarize(
  routine: Routine,
  exercisesById: Record<ID, Exercise>,
  t: Translate,
  lang: Language,
): string {
  const items = routine.items.filter((item) => exercisesById[item.exerciseId]);
  const sets = items.reduce((total, item) => total + item.targetSets, 0);
  const focus = describeItemsFocus(items, exercisesById, lang);
  return [focus, t('{exercises} exercises · {sets} sets', { exercises: items.length, sets })]
    .filter(Boolean)
    .join(' · ');
}
