/**
 * CreateExerciseScreen — define what a set of this thing even is, or change it.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ( ‹ Back )                                   │
 *   │ New exercise                                 │   30 px title
 *   │ Name                                         │   every field has a label
 *   │ ╭ Landmine press                           ╮ │
 *   │ Tip while you train                          │
 *   │ ╭ Brace, press up and slightly forward     ╮ │
 *   │ Muscle group  (✓ Push)( Pull )( Legs )…      │
 *   │ Main muscle   ( Chest )(✓ Shoulders )…       │
 *   │ Type          (✓ Weight & reps)( Reps only )…│
 *   │ Weight        (✓ Plates or machine )…        │
 *   │ Starting weight   ( −2 )( −0.5 ) 25 kg ( +…) │
 *   │ Sets  ( −1 ) 3 ( +1 )   Default rest (−15s)… │
 *   │ Weight step   ( 1.25 kg )(✓ 2.5 kg )…        │
 *   │ ╭ Fewer reps each set              ( Off ) ╮ │
 *   │ ╰ Every set: as many as you can    ( Off ) ╯ │
 *   │ ╭──────────── ✓ Save exercise ─────────────╮ │   pinned, 60 dp gradient
 *   └──────────────────────────────────────────────┘
 *
 * ONE SCREEN FOR BOTH. `mode: 'edit'` relabels the header and nothing else,
 * because "what is this exercise" is the same question the second time you
 * answer it. A separate edit screen would be two screens that have to agree
 * about a data model with three interacting axes (`requiresWeight` ×
 * `countUnit` × `loadMode`), and they would stop agreeing.
 *
 * ── 4.1: THE FAMILY DESIGN ────────────────────────────────────────────────
 *
 *   • EVERY INPUT IS LABELLED in words above it, and every choice is a chip that
 *     is filled and ticked when selected (`SelectChip`) — never a tint alone.
 *   • `Requires weight` and `Counted in` are ONE row now, `Type`, with five plain
 *     answers. `lib/exerciseType.ts` maps them onto the two fields and says what
 *     each answer resets.
 *   • NOTHING IS FOLDED. 4.0 hid the rep ladder, MAX and the increment under
 *     `Advanced ⌄`; the design shows them, in plain words: `Fewer reps each set`
 *     (the ladder), `Every set: as many as you can` (MAX) and `Weight step` (the
 *     increment). Their toggles SAY `On` / `Off` — a knob position is colour.
 *     (`lib/exerciseEditor.advancedRows` still decides which of them exist for
 *     this exercise's shape; its labels are no longer drawn.)
 *   • EVERY NUMBER IS A LABELLED STEPPER, always open. 4.0's wells opened an ±
 *     panel on a tap, one at a time — a hidden second step to change a number.
 *     Weight still steps by the app's ±0.5 and ±2 (`weightSteps`), unsnapped, so
 *     a machine whose pin reads 16 can be entered as 16.
 *   • THE COMMIT is the 60 dp gradient pill pinned at the foot, `Save exercise`,
 *     the same place as every pushed screen's — it replaces 4.0's right-aligned
 *     floating `Create` / `Save`. It is disabled while the name is empty: an
 *     exercise with no name is a row you cannot find again.
 *
 * MUSCLES THROUGH THE HIERARCHY: a muscle group, then the muscles inside it. The
 * FIRST muscle picked is the main one and decides where the exercise is filed.
 *
 * SETS is a fact about the movement, saved as `Exercise.defaultSets`; every
 * routine item built from it plans that many, including existing ones
 * (`libraryStore.updateExercise`). REST is one per movement: it starts on your
 * setting and says so; the first ± makes it this exercise's own and `Use app
 * rest` gives it back (`lib/rest.ts` has the whole argument).
 *
 * THE LADDER previews the session it produces at the `Sets` count, and its max
 * is never typed — `Find my max in the next workout` tests it. Ladder and MAX are
 * opposite claims about the rep target, so switching one on switches the other
 * off (`lib/exerciseDraft.ts`), where the user can see it happen.
 *
 * EDIT MODE ends with `Delete exercise`, which asks first in the library's words.
 * Back asks before discarding unsaved edits (`navigation/leaveGuard.ts`).
 *
 * What this file does NOT own: the draft and its two conversions to and from a
 * library row — load-bearing once this screen can edit a row with history
 * against it — which live in `lib/exerciseDraft.ts`, pure and tested.
 */

import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubblePressable } from '../components/bubbles';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Icon } from '../components/Icon';
import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { pressedStyle } from '../components/motion';
import { ScreenHeader } from '../components/ScreenHeader';
import { Card, FieldWell, PrimaryButton, Segmented, SelectChip } from '../components/primitives';
import { useLeaveGuard } from '../navigation/leaveGuard';
import { useLanguage, usePlural, useT, type Translate } from '../hooks/useT';
import {
  bumpDraftRest,
  bumpDraftSets,
  exerciseDraftChanged,
  findMaxNextWorkout,
  followSettingsRest,
  toggleLadder,
  toggleMaxReps,
  type ExerciseDraft,
} from '../lib/exerciseDraft';
import { advancedRows, WEIGHT_CHOICES } from '../lib/exerciseEditor';
import { wellsFor, type WellSpec } from '../lib/exerciseShape';
import { applyExerciseType, EXERCISE_TYPES, exerciseTypeOf } from '../lib/exerciseType';
import { editorBack, editorCommitSlot, editorGuardsBack } from '../lib/editorLeave';
import { tap } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { term, type Language } from '../lib/i18n';
import { countsToMax, maxLabel } from '../lib/maxReps';
import { CLUSTERS, CLUSTER_MUSCLES, clusterLabel, clusterOf, muscleLabel } from '../lib/muscles';
import {
  describeLadder,
  ladderTargets,
  ladderTotal,
  sessionsToNextMax,
  supportsLadder,
} from '../lib/repLadder';
import { REST_LIMITS } from '../lib/rest';
import { formatClock, weightSteps } from '../lib/units';
import { card, chip, ctaSlot, field, onFill, palette, radius } from '../theme/tokens';
import type { MuscleCluster, MuscleGroup, TimerMode } from '../types/models';

function timerModes(t: Translate): readonly { value: TimerMode; label: string }[] {
  return [
    { value: 'manual', label: t('Manual') },
    { value: 'countdown', label: t('Countdown') },
    { value: 'countup', label: t('Count up') },
  ];
}

/**
 * Get-ready lengths. Four sane answers, so four chips rather than a keypad; 0 is
 * first-class — a boxing round starts when you say go.
 */
const PREPARE_CHOICES = [0, 3, 5, 10] as const;

/**
 * The weight steps that exist on real equipment: the smallest disc, cable and
 * machine stacks, change plates, the smallest dumbbell jump, a pin stack, a
 * plate per side. Nothing between them is loadable, so they are chips, not a
 * keypad. This is the PROGRESSION step (the ± on a set row mid-workout); it does
 * not constrain the starting weight, which is a fact about a machine.
 */
const INCREMENT_CHOICES = [0.5, 1, 1.25, 2, 2.5, 5, 10] as const;

/** Room under the scroll for the pinned `Save exercise` and its fade. */
const FOOT_CLEARANCE = ctaSlot.height + ctaSlot.bottomPushed + 40;

interface CreateExerciseScreenProps {
  initial: ExerciseDraft;
  /** `edit` relabels the header. Everything else is identical. */
  mode?: 'create' | 'edit';
  /**
   * The between-sets rest from Settings — what this exercise runs unless it is
   * given one of its own. Live rather than seeded: `Use app rest` has to put the
   * setting's number back after the draft's copy has been nudged away from it.
   */
  settingsRestSeconds: number;
  onBack: () => void;
  /** Create it, or save the changes — the caller knows which. */
  onSubmit: (draft: ExerciseDraft) => void;
  /** Delete, after the screen's own confirmation. Edit mode only. */
  onDelete?: () => void;
  /** How many routines hold it — the confirmation says what deleting does to them. */
  routineUses?: number;
}

export function CreateExerciseScreen({
  initial,
  mode = 'create',
  settingsRestSeconds,
  onBack,
  onSubmit,
  onDelete,
  routineUses = 0,
}: CreateExerciseScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const countedRoutines = usePlural();
  const insets = useSafeAreaInsets();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [draft, setDraft] = useState<ExerciseDraft>(initial);
  /** Which muscle group's muscles are on show. A lens, never part of the draft. */
  const [pickerCluster, setPickerCluster] = useState<MuscleCluster>(
    () => clusterOf(initial) ?? 'push',
  );
  const patch = (next: Partial<ExerciseDraft>) => setDraft((d) => ({ ...d, ...next }));

  // A ladder owns the rep target, so its well is not drawn (`lib/exerciseShape.ts`).
  const wells = wellsFor(draft, lang);
  const isRounds = draft.countUnit === 'rounds';
  const isTimeCounted = draft.countUnit === 'seconds' || draft.countUnit === 'rounds';
  const type = exerciseTypeOf(draft);
  const options = advancedRows(draft);

  /** Tapping a muscle appends or removes it; append order IS main-muscle order. */
  const toggleMuscle = (muscle: MuscleGroup) =>
    patch({
      muscleGroups: draft.muscleGroups.includes(muscle)
        ? draft.muscleGroups.filter((m) => m !== muscle)
        : [...draft.muscleGroups, muscle],
    });

  /* Back asks once there is something to lose — hardware back and the edge
     swipe too, through `navigation/leaveGuard.ts`. */
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  /** Discarded and on the way out: nothing left to guard during the exit slide. */
  const [left, setLeft] = useState(false);
  const dirty = exerciseDraftChanged(initial, draft);
  const handleBack = () => {
    if (editorBack(dirty) === 'ask') setConfirmingLeave(true);
    else onBack();
  };
  const busy = confirmingLeave || confirmingDelete;
  useLeaveGuard(editorGuardsBack({ dirty, leaving: left, busy }), () => setConfirmingLeave(true));
  const named = draft.name.trim() !== '';
  const commitSlot = editorCommitSlot({ busy, canCommit: named });
  const restHint = draft.restFollowsSettings ? t('Same as your setting') : t('This exercise only');

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader
        kicker={mode === 'edit' ? t('Edit exercise') : t('New exercise')}
        onBack={handleBack}
      />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="never"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: FOOT_CLEARANCE + insets.bottom,
          gap: 18,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Group label={t('Name')}>
          <FieldWell
            value={draft.name}
            size="body"
            placeholder={t('Exercise name')}
            onChangeText={(name) => patch({ name })}
            accessibilityLabel={t('Name')}
          />
        </Group>

        {/* THE TIP (stored as `cue`): one line of form or setup, shown on the open
            exercise card mid-session. Optional and usually empty. */}
        <Group
          label={t('Tip while you train')}
          hint={t('Shown on the exercise card during your workout.')}
        >
          <FieldWell
            value={draft.cue}
            size="body"
            placeholder={t('Elbows in, pause at the chest')}
            onChangeText={(cue) => patch({ cue })}
            accessibilityLabel={t('Tip while you train')}
          />
        </Group>

        <Group label={t('Muscle group')}>
          <Chips>
            {CLUSTERS.map((option) => (
              <SelectChip
                key={option}
                label={clusterLabel(option, lang)}
                selected={pickerCluster === option}
                onPress={() => setPickerCluster(option)}
              />
            ))}
          </Chips>
        </Group>

        <Group
          label={t('Main muscle')}
          hint={
            draft.muscleGroups.length > 0
              ? t('Main: {muscles}. The first one you pick decides where it is filed.', {
                  muscles: draft.muscleGroups.map((m) => muscleLabel(m, lang)).join(', '),
                })
              : t('Pick at least one, or it is filed under Unfiled.')
          }
        >
          <Chips>
            {CLUSTER_MUSCLES[pickerCluster].map((muscle) => (
              <SelectChip
                key={muscle}
                label={muscleLabel(muscle, lang)}
                selected={draft.muscleGroups.includes(muscle)}
                onPress={() => toggleMuscle(muscle)}
              />
            ))}
          </Chips>
        </Group>

        <Group
          label={t('Type')}
          hint={
            isTimeCounted
              ? t('Time and Rounds can run a timer for you.')
              : draft.requiresWeight
                ? t('Every set has a weight and reps.')
                : t('Sets have no weight.')
          }
        >
          <Chips>
            {EXERCISE_TYPES.map((option) => (
              <SelectChip
                key={option.value}
                label={t(option.label)}
                selected={type === option.value}
                onPress={() => {
                  tap();
                  patch(applyExerciseType(draft, option.value));
                }}
              />
            ))}
          </Chips>
        </Group>

        {/* WEIGHT — what the number on a set means. Each choice's example is the
            hint under the chips (`lib/exerciseEditor`). */}
        {draft.requiresWeight ? (
          <Group
            label={t('Weight')}
            hint={(() => {
              const chosen = WEIGHT_CHOICES.find((c) => c.value === draft.loadMode);
              return chosen ? t(chosen.example) : undefined;
            })()}
          >
            <Chips>
              {WEIGHT_CHOICES.map((choice) => (
                <SelectChip
                  key={choice.value}
                  label={t(choice.label)}
                  selected={draft.loadMode === choice.value}
                  onPress={() => {
                    tap();
                    patch({ loadMode: choice.value });
                  }}
                />
              ))}
            </Chips>
          </Group>
        ) : null}

        {isTimeCounted ? (
          <Group label={t('Timer')} hint={timerHelp(draft, isRounds, t)}>
            <Segmented
              options={timerModes(t)}
              value={draft.timerMode}
              onChange={(timerMode) => patch({ timerMode })}
              accessibilityLabel={t('Timer')}
            />
          </Group>
        ) : null}

        {isTimeCounted && draft.timerMode !== 'manual' ? (
          <Group label={t('Get ready')} hint={t('A count before the clock starts.')}>
            <Chips>
              {PREPARE_CHOICES.map((seconds) => (
                <SelectChip
                  key={seconds}
                  label={seconds > 0 ? t('{seconds} sec', { seconds }) : t('None')}
                  selected={draft.prepareSeconds === seconds}
                  onPress={() => patch({ prepareSeconds: seconds })}
                />
              ))}
            </Chips>
          </Group>
        ) : null}

        {/* The set's own numbers. A bodyweight ladder has none — its max derives
            every set, and the ladder card below says so. */}
        {wells.length === 0 ? (
          <Hint>{t('The ladder’s max is the only number needed — it sets every set.')}</Hint>
        ) : null}
        {wells.map((well) => (
          <WellStepper
            key={well.field}
            well={well}
            label={wellLabel(well, draft, t)}
            draft={draft}
            onChange={patch}
          />
        ))}

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <StepTile
            label={isRounds ? t('Rounds') : t('Sets')}
            value={String(draft.targetSets)}
            minus="−1"
            plus="+1"
            onMinus={() => {
              tap();
              setDraft((d) => bumpDraftSets(d, -1));
            }}
            onPlus={() => {
              tap();
              setDraft((d) => bumpDraftSets(d, 1));
            }}
          />
          <StepTile
            label={isRounds ? t('Rest between rounds') : t('Default rest')}
            value={draft.restSeconds > 0 ? formatClock(draft.restSeconds) : t('None')}
            minus={`−${REST_LIMITS.step}s`}
            plus={`+${REST_LIMITS.step}s`}
            onMinus={() => {
              tap();
              patch(bumpDraftRest(draft, -REST_LIMITS.step));
            }}
            onPlus={() => {
              tap();
              patch(bumpDraftRest(draft, REST_LIMITS.step));
            }}
          />
        </View>
        <View style={{ marginTop: -10, gap: 8 }}>
          <Hint>
            {draft.ladderOn
              ? t('The ladder is shaped to this many sets.')
              : t('Routines plan this many sets.')}{' '}
            {restHint}.
          </Hint>
          {/* Not "copy the current value" — stop overriding, so the exercise
              follows the setting as it changes. */}
          {draft.restFollowsSettings ? null : (
            <PrimaryButton
              label={t('Use app rest ({time})', { time: formatClock(settingsRestSeconds) })}
              variant="secondary"
              onPress={() => {
                tap();
                patch(followSettingsRest(draft, settingsRestSeconds));
              }}
            />
          )}
        </View>

        {options.includes('increment') ? (
          <Group label={t('Weight step')} hint={t('How much the + and − add during a workout.')}>
            <Chips>
              {INCREMENT_CHOICES.map((step) => (
                <SelectChip
                  key={step}
                  label={`${step} ${term('unit', 'kg', lang)}`}
                  selected={draft.incrementKg === step}
                  onPress={() => {
                    tap();
                    patch({ incrementKg: step });
                  }}
                />
              ))}
            </Chips>
          </Group>
        ) : null}

        {options.includes('ladder') || options.includes('max') ? (
          <Card>
            {options.includes('ladder') ? (
              <OptionRow
                title={t('Fewer reps each set')}
                hint={t('For example 10, 8, 6')}
                on={draft.ladderOn}
                onChange={(on) => setDraft((d) => toggleLadder(d, on))}
                divided={false}
              />
            ) : null}
            {options.includes('max') ? (
              <OptionRow
                title={t('Every set: as many as you can')}
                hint={t('No target. Each set starts at 0 and you count up.')}
                on={draft.countToMax}
                onChange={(on) => setDraft((d) => toggleMaxReps(d, on))}
                divided={options.includes('ladder')}
              />
            ) : null}
          </Card>
        ) : null}

        {options.includes('ladder') ? <LadderDetails draft={draft} onChange={setDraft} /> : null}

        {onDelete ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            <PrimaryButton
              label={t('Delete exercise')}
              variant="danger"
              onPress={() => setConfirmingDelete(true)}
            />
            <Hint>{t('Sets you already logged stay in your history.')}</Hint>
          </View>
        ) : null}
      </KeyboardAwareScrollView>

      {/* THE COMMIT, pinned where every pushed screen keeps it. */}
      {commitSlot === 'hidden' ? null : (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
        >
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(6,8,7,0)', palette.bg, palette.bg]}
            locations={[0, 0.3, 1]}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: -24 }}
          />
          <View
            style={{
              paddingHorizontal: ctaSlot.side,
              paddingBottom: ctaSlot.bottomPushed + insets.bottom,
            }}
          >
            <PrimaryButton
              label={t('Save exercise')}
              icon="check"
              disabled={commitSlot === 'asleep'}
              onPress={() => {
                if (!named) return;
                onSubmit(draft);
              }}
            />
          </View>
        </View>
      )}

      {confirmingLeave ? (
        <ConfirmSheet
          tone="danger"
          title={t('Discard your changes?')}
          body={t('Your edits to this exercise are not saved yet.')}
          confirmLabel={t('Discard changes')}
          cancelLabel={t('Keep editing')}
          onConfirm={() => {
            setLeft(true);
            setConfirmingLeave(false);
            onBack();
          }}
          onCancel={() => setConfirmingLeave(false)}
        />
      ) : null}

      {/* The library's delete asks this same question, in these words. */}
      {confirmingDelete && onDelete ? (
        <ConfirmSheet
          tone="danger"
          title={t('Delete “{title}”?', { title: initial.name })}
          body={[
            routineUses > 0
              ? t('It is in {count} {routines}, and will be removed from them.', {
                  count: routineUses,
                  routines: countedRoutines(routineUses, {
                    one: t('routine'),
                    many: t('routines'),
                  }),
                })
              : t('It is not in any routine.'),
            t('Sets you already logged stay in your history.'),
          ].join(' ')}
          confirmLabel={t('Delete it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            setLeft(true);
            setConfirmingDelete(false);
            onDelete();
          }}
          onCancel={() => setConfirmingDelete(false)}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

/** A field's visible label: 13 px, muted, above what it names. */
function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
    >
      {children}
    </Text>
  );
}

/** A one-line explanation under a field, at the faintest legal ink. */
function Hint({ children }: { children: ReactNode }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkFaint }}
    >
      {children}
    </Text>
  );
}

/** Label, control, optional hint — the unit every section of this form is. */
function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <FieldLabel>{label}</FieldLabel>
      {children}
      {hint ? <Hint>{hint}</Hint> : null}
    </View>
  );
}

/** A wrapping row of chips. `SelectChip` carries its own right/bottom margin. */
function Chips({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: -8 }}>{children}</View>
  );
}

/** A labelled step button: chip-coloured, 44 dp, the step written on it. */
function StepButton({
  label,
  spoken,
  onPress,
}: {
  label: string;
  spoken: string;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={(state) => [
        pressedStyle(state),
        {
          height: 44,
          minWidth: 48,
          paddingHorizontal: 8,
          borderRadius: radius.row,
          backgroundColor: chip,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...numFont(600), fontSize: 14, color: palette.ink }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/** Half a row: `Sets` · ( −1 ) 3 ( +1 ). */
function StepTile({
  label,
  value,
  minus,
  plus,
  onMinus,
  onPlus,
}: {
  label: string;
  value: string;
  minus: string;
  plus: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <FieldLabel>{label}</FieldLabel>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <StepButton label={minus} spoken={`${label} ${minus}`} onPress={onMinus} />
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          accessibilityLabel={`${label} ${value}`}
          style={{
            ...numFont(700),
            flex: 1,
            textAlign: 'center',
            fontSize: 19,
            color: palette.ink,
          }}
        >
          {value}
        </Text>
        <StepButton label={plus} spoken={`${label} ${plus}`} onPress={onPlus} />
      </View>
    </View>
  );
}

/**
 * One of the set's own numbers, as an always-open stepper:
 *
 *   Starting weight
 *   ╭ ( −2 )( −0.5 )     25 kg     ( +0.5 )( +2 ) ╮
 *   ╰ (MAX)  ← the rep target of rep-counted work  ╯
 *
 * A fine step and a coarse one, the same pairs a set row's `QuickAdjust` uses —
 * the number set here is the number you will be adding to in the gym.
 */
function WellStepper({
  well,
  label,
  draft,
  onChange,
}: {
  well: WellSpec;
  label: string;
  draft: ExerciseDraft;
  onChange: (patch: Partial<ExerciseDraft>) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const { small, large, min, isTime } = stepsFor(well.field, draft);
  /* The rep target of a rep-counted exercise can BE `MAX` — see `MaxChip`. */
  const offersMax = well.field === 'count' && supportsLadder(draft.countUnit);
  const showsMax = wellShowsMax(draft, well.field);

  const bump = (delta: number) => {
    tap();
    if (well.field === 'weight') {
      /* NOT snapped to the increment: 16 kg is what a rope-machine pin says.
         `toFixed(2)` so float drift never reaches the numeral. */
      onChange({
        defaultWeightKg: Math.max(min, Number((draft.defaultWeightKg + delta).toFixed(2))),
      });
      return;
    }
    if (well.field === 'duration') {
      onChange({ durationSeconds: Math.max(min, draft.durationSeconds + delta) });
      return;
    }
    /* A ± on `MAX` hands back a number; stepping BELOW the floor is the way in. */
    if (showsMax) {
      onChange({ countToMax: false, targetCount: Math.max(min, draft.targetCount + delta) });
      return;
    }
    if (offersMax && draft.targetCount + delta < min) {
      onChange(toggleMaxReps(draft, true));
      return;
    }
    onChange({ targetCount: Math.max(min, draft.targetCount + delta) });
  };

  const button = (delta: number) => {
    const text = formatDelta(delta, isTime);
    return (
      <StepButton
        key={delta}
        label={text}
        spoken={`${label} ${text}`}
        onPress={() => bump(delta)}
      />
    );
  };
  const value = wellValue(draft, well.field, lang);
  const unit = well.unit && !showsMax ? well.unit : '';

  return (
    <View style={{ gap: 6 }}>
      <FieldLabel>{label}</FieldLabel>
      <View
        style={{
          borderRadius: radius.row,
          backgroundColor: field,
          borderWidth: 1,
          borderColor: palette.hairline,
          padding: 8,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {button(-large)}
          {button(-small)}
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel={`${label} ${value} ${unit}`.trim()}
            style={{
              ...numFont(700),
              flex: 1,
              textAlign: 'center',
              fontSize: 22,
              color: palette.ink,
            }}
          >
            {unit ? `${value} ${unit}` : value}
          </Text>
          {button(small)}
          {button(large)}
        </View>
        {offersMax ? (
          <MaxChip
            on={showsMax}
            label={t('Every set: as many as you can')}
            onPress={() => {
              tap();
              onChange(toggleMaxReps(draft, !showsMax));
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

/**
 * `✓ MAX` as a value of the rep target, under its stepper — where the thumb is
 * when somebody decides "no target, as many as I can". The option row below says
 * the same thing in words. Filled and ticked when on.
 */
function MaxChip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const lang = useLanguage();
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={(state) => [
        pressedStyle(state),
        {
          alignSelf: 'flex-start',
          height: 44,
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          backgroundColor: on ? palette.ink : chip,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        },
      ]}
    >
      {on ? <Icon name="check" size={15} color={onFill} /> : null}
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 14, color: on ? onFill : palette.ink }}
      >
        {maxLabel(lang).toUpperCase()}
      </Text>
    </BubblePressable>
  );
}

/**
 * A row in the options card: a title, a plain hint, and a switch that SAYS what
 * it is — `✓ On` filled, `Off` outlined. A knob's position is not a word.
 */
function OptionRow({
  title,
  hint,
  on,
  onChange,
  divided,
}: {
  title: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
  divided: boolean;
}) {
  const t = useT();
  return (
    <View
      style={{
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingLeft: 16,
        paddingRight: 14,
        paddingVertical: 10,
        borderTopWidth: divided ? 1 : 0,
        borderTopColor: palette.hairline,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: palette.ink }}>
          {title}
        </Text>
        <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}>
          {hint}
        </Text>
      </View>
      <BubblePressable
        onPress={() => {
          tap();
          onChange(!on);
        }}
        hitSlop={4}
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel={title}
        style={(state) => [
          pressedStyle(state),
          {
            height: 44,
            paddingLeft: on ? 12 : 16,
            paddingRight: 16,
            borderRadius: radius.pill,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: on ? palette.ink : 'transparent',
            borderWidth: on ? 0 : 1,
            borderColor: 'rgba(236,241,238,0.16)',
          },
        ]}
      >
        {on ? <Icon name="check" size={16} color={onFill} /> : null}
        <Text
          maxFontSizeMultiplier={1.3}
          style={{
            ...uiFont(on ? 600 : 500),
            fontSize: 14,
            color: on ? onFill : palette.inkSecondary,
          }}
        >
          {on ? t('On') : t('Off')}
        </Text>
      </BubblePressable>
    </View>
  );
}

/**
 * What `Fewer reps each set` (the ladder) will do, under the options card.
 *
 * Waiting for a max: what the next workout's first set is for. With a max: the
 * session it produces at the `Sets` count (`16 + 10 + 8 + 8 + 6 · 48 reps`) and
 * how it grows. And the one way to set a max — test it, never type it.
 */
function LadderDetails({
  draft,
  onChange,
}: {
  draft: ExerciseDraft;
  onChange: (next: (draft: ExerciseDraft) => ExerciseDraft) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const ladder = { max: draft.ladderMax, earned: draft.ladderEarned };
  const sets = draft.targetSets;
  const targets = draft.ladderOn ? ladderTargets(ladder, sets) : [];
  const untilPR = draft.ladderOn ? sessionsToNextMax(ladder, sets) : 0;
  const offerTest = supportsLadder(draft.countUnit) && !(draft.ladderOn && draft.ladderAwaitingMax);

  return (
    <>
      {draft.ladderOn && draft.ladderAwaitingMax ? (
        <LadderCard title={t('Waiting for your max')}>
          {t(
            'In your next workout, do set 1 for as many reps as you can. The other sets are built from that number.',
          )}
        </LadderCard>
      ) : null}

      {draft.ladderOn && !draft.ladderAwaitingMax ? (
        <LadderCard
          title={`${describeLadder(targets)} · ${t('{count} {unit}', {
            count: ladderTotal(targets),
            unit: term('unit', 'reps', lang),
          })}`}
          numeric
        >
          {[
            t('Your max: {max}.', { max: draft.ladderMax }),
            untilPR === 1
              ? t('Hit every set and the max becomes {max}.', { max: draft.ladderMax + 1 })
              : t(
                  'Hit every set and a rep is added. After {count} such workouts the max becomes {max}.',
                  {
                    count: untilPR,
                    max: draft.ladderMax + 1,
                  },
                ),
            t('Miss one and the same numbers come back next time.'),
          ].join(' ')}
        </LadderCard>
      ) : null}

      {offerTest ? (
        <PrimaryButton
          label={t('Find my max in the next workout')}
          variant="secondary"
          onPress={() => {
            tap();
            onChange(findMaxNextWorkout);
          }}
        />
      ) : null}
    </>
  );
}

function LadderCard({
  title,
  numeric = false,
  children,
}: {
  title: string;
  numeric?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        borderRadius: radius.row,
        backgroundColor: card.fill,
        borderWidth: 1,
        borderColor: card.border,
        padding: 14,
        gap: 4,
        marginTop: -6,
      }}
    >
      <Text
        style={{
          ...(numeric ? numFont(700) : uiFont(600)),
          fontSize: 15,
          lineHeight: 20,
          color: palette.acc,
        }}
      >
        {title}
      </Text>
      <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}>
        {children}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Decisions small enough to stay beside the screen                    */
/* ------------------------------------------------------------------ */

/**
 * The fine and coarse step for a field, and the floor it cannot go below.
 *
 * WEIGHT STEPS BY THE APP'S 0.5 AND 2, never by the exercise's increment — with
 * a 2.5 increment you could reach 15 and 17.5 but never the 16 a machine pin
 * says. Floors: 0 kg is real (bodyweight plus nothing yet); 0 reps is not.
 */
function stepsFor(
  wellField: WellSpec['field'],
  draft: ExerciseDraft,
): { small: number; large: number; min: number; isTime: boolean } {
  if (wellField === 'weight') {
    const { fine, coarse } = weightSteps('metric');
    return { small: fine, large: coarse, min: 0, isTime: false };
  }
  if (wellField === 'duration') return { small: 15, large: 60, min: 5, isTime: true };

  switch (draft.countUnit) {
    case 'seconds':
      // A weighted-but-time-counted set keeps its target in `count`.
      return { small: 15, large: 60, min: 5, isTime: true };
    case 'meters':
      return { small: 25, large: 100, min: 25, isTime: false };
    case 'rounds':
      return { small: 1, large: 4, min: 1, isTime: false };
    default:
      return { small: 1, large: 5, min: 1, isTime: false };
  }
}

/** "+2.5" / "−10" / "+15s" — a real minus sign (U+2212), matching the plus. */
function formatDelta(delta: number, isTime: boolean): string {
  const rounded = Number(delta.toFixed(2));
  const body = `${Math.abs(rounded)}${isTime ? 's' : ''}`;
  return rounded < 0 ? `−${body}` : `+${body}`;
}

/**
 * The stepper's label, in the design's words: `Starting weight` for the weight
 * well, the shape's own name (capitalised) for the rest.
 */
function wellLabel(well: WellSpec, draft: ExerciseDraft, t: Translate): string {
  if (well.field === 'weight') return t('Starting weight');
  if (well.field === 'count' && draft.countUnit === 'reps') return t('Target reps');
  return well.label.charAt(0).toUpperCase() + well.label.slice(1);
}

/** What the chosen timer mode will actually do, in one line. */
function timerHelp(draft: ExerciseDraft, isRounds: boolean, t: Translate): string {
  const target = formatClock(draft.durationSeconds);
  switch (draft.timerMode) {
    case 'countdown':
      return isRounds
        ? t('Each round counts down from {target}, then logs itself.', { target })
        : t('Counts down from {target}, then logs the set.', { target });
    case 'countup':
      return t('Counts up until you stop it, then logs the time.');
    default:
      return t('You type the number after the set. No clock runs.');
  }
}

function wellValue(draft: ExerciseDraft, wellField: WellSpec['field'], lang: Language): string {
  if (wellField === 'weight') return String(draft.defaultWeightKg);
  if (wellField === 'duration') return formatClock(draft.durationSeconds);
  if (wellShowsMax(draft, wellField)) return maxLabel(lang).toUpperCase();
  return String(draft.targetCount);
}

/** Is this well the rep target, and is that target `MAX`? */
function wellShowsMax(draft: ExerciseDraft, wellField: WellSpec['field']): boolean {
  return wellField === 'count' && countsToMax(draft);
}
