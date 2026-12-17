/**
 * RoutineEditorScreen — the template, and the order you do it in.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ( ‹ Back )                ( ⚄ Roll )(Options)│  ← die: a NEW random routine only
 *   │ Edit routine                                 │
 *   │ Routine name                                 │  ← a visible label, always
 *   │ ╭ Pull + swimming|                         ╮ │
 *   │ Exercises · 6               Done in this order│
 *   │ ╭──────────────────────────────────────────╮ │  ← the open one: green outline
 *   │ │ 1 · Bench press                 ( Done ) │ │
 *   │ │ Sets  (−1) 4 (+1)   Most reps (−1) 8 (+1)│ │
 *   │ │ Fewest reps … 6     Rest (−15s) 2:30 (+15s)│
 *   │ │ This rest is used for bench press in …   │ │
 *   │ │ ( Use default rest )  ( History › )      │ │
 *   │ │ ( Move up )( Move down )      ( Remove ) │ │
 *   │ ╰──────────────────────────────────────────╯ │
 *   │ 2 · Incline dumbbell press        Edit ›     │
 *   │ ( Move up )( Move down )          ( Remove ) │
 *   │ ( + Add exercise )                           │
 *   │ ( Duplicate routine )  ( Delete routine )    │
 *   │ ╭──────────── ✓ Save routine ─────────────╮  │  ← pinned, full width
 *   └──────────────────────────────────────────────┘
 *
 * ── THE PLAN IS EDITABLE, AND IT EXPANDS IN PLACE ───────────────────────────
 *
 * For two releases it was not. `appendToRoutine` wrote `targetSets: 4`, this
 * screen rendered `4 × 8–10 · rest 2:00` as a summary line, and no control
 * anywhere changed any of it — so every plan in the app was four sets forever.
 * `Edit ›` on a row now opens the numbers in place.
 *
 * IN PLACE, not a pushed screen — the same decision `HistoryScreen` makes about a
 * workout, for the same reason. What you want from a routine row is one number
 * changed, and a route you have to come back from turns a nudge into navigation.
 * `History ›` keeps the path that tapping the row used to take, one level down.
 *
 * LABELLED STEPPERS, NO KEYBOARD (4.1). Each number is a tile — its name above,
 * `−1 · value · +1` under it — and the buttons SAY their step (`−1`, `−15s`)
 * rather than drawing a bare − and +: a glyph is a button you have to be told
 * about, and the step is the one thing the glyph never said. `Fewest reps` is the
 * optional low end of a rep range ("Down to" until 4.1): nudging it to or past the
 * target switches it off, so one stepper both opens and closes the range, and the
 * top number reads `Most reps` while a range is on and plain `Reps` while it is
 * not.
 *
 * A LADDER TAKES THE REP TILES' PLACE. An exercise running one (`lib/repLadder.ts`)
 * derives every set's reps from a single max, so rep steppers under it would be
 * controls that quietly do nothing. The card states the ladder instead —
 * `16 + 10 + 8 + 8 + 6` — and `Sets` re-shapes it live. A `MAX` target removes
 * the same tiles, by the opposite argument.
 *
 * REST NAMES ITS SOURCE, AND IT EDITS THE EXERCISE. Rest is one number on the
 * movement (`lib/rest.ts`), committed immediately through `onPatchExercise` —
 * which is why the card says "This rest is used for bench press in every
 * routine" — or it follows the Settings value LIVE, which the card also says.
 * `Use default rest` is "stop overriding", not "copy the current value", so it
 * only appears while there is an override to stop.
 *
 * `Remove` ON EVERY ROW takes the exercise out of the routine. It asks first and
 * commits immediately (`onCommit`): adding from the picker already writes straight
 * to the store, and a removal that backing out could undo would be the only edit
 * here that lies about what it did. The exercise stays in the library.
 *
 * ── REORDER: `Move up` / `Move down`, AND THE HOLD AS A SHORTCUT ────────────
 *
 * 4.0 reordered only by holding a row's grip and sliding (`hooks/useDragReorder`,
 * shared with the session); the only other way in was a screen reader's actions.
 * Every row now carries labelled `Move up` / `Move down` (`components/ReorderRow`
 * `MoveButtons`, through the hook's `moveBy` — the same commit a drop makes), and
 * the end a row cannot move past is drawn disabled rather than hidden.
 *
 * The hold on a row's name stays, as the fast path for a long move. It is still a
 * MODE: the long press lifts the row and leaves it lifted, `Drop` in the header is
 * always a way out, the list dims and stops taking taps, the scroll stops taking
 * the thumb (and scrolls ITSELF at the edges), and the header reads the position
 * the row would land in. Everything above and below the list keeps its ROOM while
 * a row is up, because content changing size under a lifted row moved the list a
 * slot away beneath the finger.
 *
 * ── THE DRAFT IS COMMITTED BEFORE THIS SCREEN NAVIGATES AWAY ────────────────
 *
 * The name, the order and the numbers live in local state and are written on
 * `Save routine`. But `Add exercise` pushes the library, the library writes the
 * picked exercise STRAIGHT to the store, and this screen is rebuilt from props in
 * the meantime — so a name you had just typed silently reverted while the
 * exercise you added survived. Every callback that navigates therefore hands the
 * working draft up (`{ name, items }`) so it can be committed first.
 *
 * ── ONE PRIMARY, PINNED (4.1) ───────────────────────────────────────────────
 *
 * `Save routine` is the full-width 60 dp gradient pill at the foot, in the same
 * place on every pushed screen (`ctaSlot`). It was a right-aligned floating pill
 * that said `Save`. `Duplicate routine` and `Delete routine` are labelled 48 dp
 * pills above it in the scroll — the delete in the danger tint, because muted
 * foot text read as a sentence rather than a button.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubblePressable } from '../components/bubbles';
import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { useLeaveGuard } from '../navigation/leaveGuard';
import { RandomRoutineSheet } from '../components/RandomRoutineSheet';
import { MoveButtons, ReorderRow, RowPill } from '../components/ReorderRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { ShuffleReel } from '../components/ShuffleReel';
import { Icon } from '../components/Icon';
import { pressedStyle } from '../components/motion';
import { FieldWell, PrimaryButton } from '../components/primitives';
import { useDragAutoScroll } from '../hooks/useDragAutoScroll';
import { useDragReorder, type CardLayout } from '../hooks/useDragReorder';
import { useLanguage, useT, type Translate } from '../hooks/useT';
import type { Language } from '../lib/i18n';
import { editorBack, editorCommitSlot, editorGuardsBack } from '../lib/editorLeave';
import { uiFont, numFont } from '../lib/fonts';
import { tap, undo } from '../lib/feedback';
import { countsToMax, maxLabel } from '../lib/maxReps';
import {
  DEFAULT_RANDOM_SPEC,
  drawablePool,
  rollRoutine,
  type RandomSpec,
  type RolledRoutine,
} from '../lib/randomRoutine';
import {
  bumpTargetCount,
  bumpTargetMin,
  bumpTargetSets,
  routineDraftChanged,
  targetCountStep,
} from '../lib/routinePlan';
import { REST_LIMITS, bumpExerciseRest, clearExerciseRest, resolveRest } from '../lib/rest';
import { moveToIndex } from '../lib/reorder';
import { moveAvailability } from '../lib/routineMoves';
import {
  describeLadder,
  isAwaitingMax,
  ladderOf,
  ladderTargets,
  ladderTotal,
} from '../lib/repLadder';
import { countUnitLabel, formatClock, formatDuration } from '../lib/units';
import { card, chip, ctaSlot, palette, radius } from '../theme/tokens';
import type { Exercise, ID, Routine, RoutineItem } from '../types/models';

interface RoutineEditorScreenProps {
  routine: Routine;
  exercisesById: Record<ID, Exercise>;
  /**
   * THE WHOLE LIBRARY, for the die.
   *
   * `exercisesById` resolves the rows this routine already has; the die needs
   * everything it could draw instead, which is a different question and not one
   * a lookup keyed by the current items can answer.
   */
  library: readonly Exercise[];
  /**
   * The between-sets rest from Settings, for the rows that are following it.
   *
   * Passed in rather than read here: this screen is composition, and the two rest
   * settings are already the only rest controls the app exposes. What it needs is
   * the CURRENT value so a row can say `rest · setting 2:00` and mean it.
   */
  defaultRestSeconds: number;
  /**
   * This routine was created by opening this screen. It renames the header and
   * opens the keyboard on the name, because the placeholder name is the first
   * thing anyone wants to change.
   */
  isNew?: boolean;
  /**
   * `Random…` in the list's add-routine sheet: roll THIS on arrival, so the reel
   * plays here, where the answer lands (redesign #16). The editor of an existing
   * routine has no die any more; a new one keeps it as the re-roll.
   */
  initialRoll?: RandomSpec;
  /**
   * The arrival roll has been taken. The caller drops `initialRoll` from the
   * route, or coming back from `+ Add exercise` (which remounts this screen)
   * would roll a second time over the first one.
   */
  onInitialRoll?: () => void;
  onBack: () => void;
  /** Commits the working name and order together — this screen is one draft. */
  onSave: (patch: RoutineDraft) => void;
  /**
   * Open one item. Handed the working draft because it navigates away, and
   * anything not committed first is lost — see the file header.
   */
  onOpenItem: (item: RoutineItem, draft: RoutineDraft) => void;
  /** Same contract as `onOpenItem`: commit the draft, then push the picker. */
  onAddExercise: (draft: RoutineDraft) => void;
  /**
   * Write the draft to the store WITHOUT leaving the screen. Removing an exercise
   * goes through this, so the removal survives backing out — see the file header.
   */
  onCommit: (draft: RoutineDraft) => void;
  /**
   * Edit an exercise in the LIBRARY, from a row of this routine. Rest is the only
   * thing that uses it, and it is committed on the spot rather than held in the
   * draft — see the file header.
   */
  onPatchExercise: (exerciseId: ID, fn: (exercise: Exercise) => Exercise) => void;
  onDelete: () => void;
  /**
   * COPY this routine, and open the copy.
   *
   * The routine editor is where it belongs rather than the list, because copying is
   * never the end of the intention: you copy `Back` in order to make a second back
   * day with two exercises swapped, and the next thing you need is this screen,
   * pointed at the copy. The current draft is committed on the way — copying a
   * routine and getting a copy of what it looked like before your last three edits
   * is the kind of thing you only notice a week later.
   *
   * Absent = no row, which is what a brand-new empty routine should get: there is
   * nothing in it to copy.
   */
  onDuplicate?: (draft: RoutineDraft) => void;
}

/** The two things this screen edits. */
export interface RoutineDraft {
  name: string;
  items: RoutineItem[];
}

/**
 * `display: none` rather than unmounting the list while the die spins.
 *
 * Unmounting would throw away every row's measured offset in `rowLayouts`, and
 * those are what the drag-reorder reads — so the first long press after a roll
 * would drag against stale geometry. Hidden, the rows keep their layout, take no
 * space and receive no touches, which is all three things this needs.
 */
const HIDDEN_WHILE_ROLLING = { display: 'none' } as const;

export function RoutineEditorScreen({
  routine,
  exercisesById,
  library,
  defaultRestSeconds,
  isNew = false,
  initialRoll,
  onInitialRoll,
  onBack,
  onSave,
  onOpenItem,
  onAddExercise,
  onCommit,
  onPatchExercise,
  onDelete,
  onDuplicate,
}: RoutineEditorScreenProps) {
  /** Working name and order. Committed on `Save routine` — this screen is a draft. */
  const [name, setName] = useState(routine.name);
  const [items, setItems] = useState<RoutineItem[]>(() =>
    [...routine.items].sort((a, b) => a.order - b.order),
  );
  /**
   * The one open row. One at a time, like `HistoryScreen`: two open editors is a
   * form, and the point of expanding in place is that the list stays readable.
   */
  const [openId, setOpenId] = useState<ID | null>(null);
  /** The item the user asked to remove, held while the sheet asks. */
  const [removing, setRemoving] = useState<RoutineItem | null>(null);
  /* Deleting the whole routine asks, as removing one exercise from it already
     did: it sits one row under `Duplicate`, and it took the plan and its steps
     in the training loop on a single tap. */
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  /** Back was pressed on a draft with edits in it: the sheet asks before they go. */
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  /** Discarded and on the way out: nothing left to guard during the exit slide. */
  const [left, setLeft] = useState(false);
  const t = useT();
  const lang = useLanguage();

  /*
   * ── THE DIE ──────────────────────────────────────────────────────────
   *
   * Three pieces of state and they are three different things. `randomSpec` is
   * what the die will draw from NEXT — it survives a roll, so re-rolling the same
   * request is one tap. `rolling` is the answer the reel is currently spinning
   * towards, and it is what the screen shows INSTEAD of the exercise list while
   * it spins. `asking` is the long-press sheet.
   *
   * The roll is computed BEFORE the animation rather than after it: the reel's
   * last frame has to be the real answer (see `ShuffleReel`), and an animation
   * that decides at the end is an animation that can disagree with what it just
   * showed you.
   */
  const [randomSpec, setRandomSpec] = useState<RandomSpec>(initialRoll ?? DEFAULT_RANDOM_SPEC);
  /* The arrival roll is taken in the initialiser rather than an effect, so the
     first frame is already the reel and never a flash of the empty routine. */
  const [rolling, setRolling] = useState<RolledRoutine | null>(() =>
    initialRoll ? rollRoutine(library, initialRoll, Math.random, lang) : null,
  );
  const [asking, setAsking] = useState(false);
  /** Nothing to roll from: the die is present but inert, and says so. */
  const [rollFailed, setRollFailed] = useState(initialRoll != null && rolling == null);
  const consumeRoll = useRef(onInitialRoll);
  useEffect(() => {
    if (initialRoll) consumeRoll.current?.();
    // Once, on arrival: the route is rewritten without the spec straight after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Where each row sits and how tall it is, captured on layout. Offsets are
   * relative to the list wrapper, which is all the drag maths compares them to.
   */
  const rowLayouts = useRef<Record<ID, CardLayout>>({});
  const itemIds = useMemo(() => items.map((i) => i.id), [items]);

  /**
   * Splice the lifted row into the gap the finger stopped over, and renumber.
   *
   * The splice is `lib/reorder.ts`, shared with the session's drag-reorder — and
   * `toIndex` is a position in the list WITHOUT the moved row, which is exactly what
   * a drop position on screen is, so there is no off-by-one correction and dropping
   * a row back where it came from is a no-op.
   *
   * The renumber is this screen's own: `order` is a persisted field and the list
   * sorts by it, so it has to stay a dense 0..n. A gap in it turns the next reorder
   * into a drag that jumps.
   */
  const commitMove = (itemId: ID, toIndex: number) => {
    setItems((current) =>
      moveToIndex(current, (i) => i.id === itemId, toIndex).map((item, order) => ({
        ...item,
        order,
      })),
    );
  };

  /* A routine longer than the screen scrolls itself while a row is held at an edge. */
  const dragScroll = useDragAutoScroll();
  const { lifted, dragY, targetIndex, panHandlers, listRef, lift, drop, shiftFor, moveBy } =
    useDragReorder(itemIds, rowLayouts, commitMove, dragScroll.autoScroll);

  /** `Move up` / `Move down`: one place, through the drop's own commit. */
  const moveItem = (itemId: ID, direction: -1 | 1) => {
    tap();
    moveBy(itemId, direction);
  };
  const liftedExercise = lifted
    ? (exercisesById[items.find((i) => i.id === lifted)?.exerciseId ?? ''] ?? null)
    : null;

  /** What this screen would save right now. Handed to anything that navigates. */
  const draft = (): RoutineDraft => ({ name, items });

  const handleLift = (item: RoutineItem) => {
    // A row cannot be open and in the air at once: the editor's chips would be
    // under a finger that is dragging.
    setOpenId(null);
    lift(item.id);
  };

  /**
   * Rewrite one item through a pure function from `lib/routinePlan`.
   *
   * The numbers stay in this screen's draft rather than going straight to the
   * store, exactly like the name and the order — and for the same reason `Save`
   * exists. What is NOT in this screen is any decision about what the numbers may
   * be: every clamp, every "a floor at the target is not a range", lives in
   * `routinePlan` where it is testable without a renderer.
   */
  const patchItem = (itemId: ID, fn: (item: RoutineItem) => RoutineItem) => {
    tap();
    setItems((current) => current.map((item) => (item.id === itemId ? fn(item) : item)));
  };

  /**
   * Take one exercise out of the routine, and renumber what is left so `order`
   * stays a dense 0..n — the field the list sorts by, and a gap in it turns the
   * reorder into a drag that jumps.
   */
  const removeItem = (itemId: ID) => {
    undo();
    const next = items.filter((i) => i.id !== itemId).map((item, order) => ({ ...item, order }));
    setItems(next);
    setRemoving(null);
    onCommit({ name, items: next });
  };

  /**
   * Roll, and REPLACE what is in the editor.
   *
   * Replace and not append, because "random routine" is what the die promises
   * and a die that adds five exercises to the six you have is a die that built
   * an eleven-exercise routine nobody asked for. The name goes with it — that is
   * the derived `Pull + Core` — and both land in the DRAFT rather than the store,
   * so backing out without saving leaves the routine exactly as it was. The die
   * is an edit like any other on this screen.
   */
  const roll = (spec: RandomSpec) => {
    const rolled = rollRoutine(library, spec, Math.random, lang);
    setRandomSpec(spec);
    setAsking(false);
    if (!rolled) {
      setRollFailed(true);
      return;
    }
    setRollFailed(false);
    // The row is open on an item the roll is about to delete.
    setOpenId(null);
    setRolling(rolled);
  };

  /** The reel has stopped on the answer: commit it to the draft. */
  const settle = (rolled: RolledRoutine) => {
    const stamp = Date.now().toString(36);
    setName(rolled.name);
    setItems(rolled.items.map((item, order) => ({ ...item, id: `ri_${stamp}_${order}`, order })));
  };

  /*
   * BACK ASKS, ONCE THERE IS SOMETHING TO LOSE. The draft still waits for `Save
   * routine` — backing out is how an edit is cancelled — but it used to go without
   * a word. Asked only when `routineDraftChanged` says so: backing out of an
   * untouched routine is one press, as it always was.
   */
  const dirty = routineDraftChanged(routine, { name, items });
  const handleBack = () => {
    if (editorBack(dirty) === 'ask') setConfirmingLeave(true);
    else onBack();
  };
  /*
   * Hardware back and the edge swipe never reach this screen, so it guards them
   * — `navigation/leaveGuard.ts`. Not while a sheet is up (it answers back
   * itself) or a row is in the air.
   */
  const busy = lifted != null || asking || confirmingLeave || removing != null || confirmingDelete;
  const interceptBack = editorGuardsBack({ dirty, leaving: left, busy });
  useLeaveGuard(interceptBack, () => setConfirmingLeave(true));

  const dimmed = removing != null || confirmingDelete || confirmingLeave;
  const insets = useSafeAreaInsets();
  /* The scroll's foot clears the pinned pill: its slot, the pill, and air. */
  const footClearance = ctaSlot.bottomPushed + ctaSlot.height + 24 + insets.bottom;
  /* Rows that resolve to an exercise, numbered as they are drawn. */
  const shown = items.filter((item) => exercisesById[item.exerciseId]);
  /* Everything around the list keeps its room while a row is up — see the header. */
  const inertWhileLifted = {
    pointerEvents: lifted ? ('none' as const) : ('auto' as const),
    accessibilityElementsHidden: lifted != null,
    importantForAccessibility: lifted ? ('no-hide-descendants' as const) : ('auto' as const),
  };

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-1" style={dimmed ? { opacity: 0.28 } : undefined}>
        <ScreenHeader
          kicker={
            lifted && liftedExercise
              ? `${t('Moving')} · ${liftedExercise.name}`
              : isNew
                ? t('New routine')
                : t('Edit routine')
          }
          kickerTone={lifted ? 'green' : 'faint'}
          /* Where it would land, because the list does not shuffle under the
             finger to show it. Same readout as the logging screen's. */
          subtitle={
            lifted
              ? t('Slide to move it · position {at} of {of}', {
                  at: targetIndex + 1,
                  of: items.length,
                })
              : undefined
          }
          onBack={lifted ? undefined : handleBack}
          /* The die is a NEW routine's only (redesign #16): on one that already
             exists, a stray tap replaced weeks of hand-shaping. It also goes while
             a row is in the air. `⚄ Roll`, labelled; its hold has the visible
             `Options` twin. */
          iconAction={
            lifted || !isNew
              ? undefined
              : {
                  icon: 'dice',
                  label: t('Roll'),
                  active: rolling != null,
                  onPress: () => roll(randomSpec),
                  onLongPress: () => {
                    tap();
                    setAsking(true);
                  },
                  onOptions: () => setAsking(true),
                  optionsLabel: t('Random routine options'),
                }
          }
          /* `Drop` only: it ends a mode the header is announcing, and is not a
             commit. `Save routine` is the pinned pill at the foot. */
          action={lifted ? { label: t('Drop'), onPress: drop } : undefined}
        />

        <View ref={dragScroll.viewportRef} collapsable={false} style={{ flex: 1 }}>
          <KeyboardAwareScrollView
            ref={dragScroll.scrollRef}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="never"
            contentContainerStyle={{
              paddingTop: 8,
              paddingHorizontal: 20,
              paddingBottom: footClearance,
            }}
            showsVerticalScrollIndicator={false}
            scrollEnabled={!lifted && !dimmed}
            onScroll={dragScroll.onScroll}
            scrollEventThrottle={16}
            onContentSizeChange={dragScroll.onContentSizeChange}
          >
            {/* The name field steps back while reordering but keeps its SPACE:
                unmounting it slid the list a slot away under a lifted row. */}
            <View {...inertWhileLifted} style={lifted ? { opacity: 0.5 } : undefined}>
              <FieldLabel>{t('Routine name')}</FieldLabel>
              <FieldWell
                value={name}
                placeholder={t('Routine name')}
                onChangeText={setName}
                selectAllOnFocus={isNew}
                /* Not while the die is spinning: a keyboard arriving over the
                   reel hides the thing the user is watching. */
                autoFocus={isNew && rolling == null}
                accessibilityLabel={t('Routine name')}
              />
            </View>

            {rollFailed ? (
              <Text
                style={{ ...uiFont(400), fontSize: 13, marginTop: 12, color: palette.inkFaint }}
              >
                {t('Nothing to roll — the library is empty.')}
              </Text>
            ) : null}

            {/* While the reel spins it stands IN PLACE OF the list and everything
                under it: two routines on screen at once is one too many, and a
                reachable `Add exercise` could commit the pre-roll draft and
                navigate away while the reel counts down to overwrite it. */}
            {rolling ? (
              <View style={{ marginTop: 24 }}>
                <ShuffleReel
                  key={rolling.exercises.map((e) => e.id).join('-')}
                  pool={drawablePool(library, randomSpec.clusters).map((e) => e.name)}
                  result={rolling.exercises.map((e) => e.name)}
                  onSettled={() => {
                    settle(rolling);
                    setRolling(null);
                  }}
                />
              </View>
            ) : (
              <View
                style={{
                  marginTop: 24,
                  marginBottom: 6,
                  flexDirection: 'row',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                }}
              >
                <Text
                  accessibilityRole="header"
                  style={{ ...uiFont(600), fontSize: 17, lineHeight: 22, color: palette.ink }}
                >
                  {t('Exercises · {count}', { count: shown.length })}
                </Text>
                {shown.length > 1 ? (
                  <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
                    {t('Done in this order')}
                  </Text>
                ) : null}
              </View>
            )}

            {/* The drag surface. It claims a touch only while a row is lifted, so
                every tap and the scroll itself are untouched until then. Hidden
                (not unmounted) while the die spins, so the rows keep the measured
                offsets the drag reads. */}
            <View
              ref={listRef}
              collapsable={false}
              {...panHandlers}
              style={rolling ? HIDDEN_WHILE_ROLLING : undefined}
            >
              {shown.map((item, index) => {
                const exercise = exercisesById[item.exerciseId];
                if (!exercise) return null;
                const isLifted = item.id === lifted;
                const isOpen = openId === item.id && !lifted;
                const { canMoveUp, canMoveDown } = moveAvailability(index, shown.length);
                const summary = summarizeItem(item, exercise, defaultRestSeconds, t, lang);
                const toggle = () => {
                  tap();
                  setOpenId((current) => (current === item.id ? null : item.id));
                };
                const controls = (
                  <MoveButtons
                    name={exercise.name}
                    onMoveUp={canMoveUp ? () => moveItem(item.id, -1) : null}
                    onMoveDown={canMoveDown ? () => moveItem(item.id, 1) : null}
                  >
                    <RowPill
                      label={t('Remove')}
                      spoken={t('Remove {name} from this routine', { name: exercise.name })}
                      tone="danger"
                      onPress={() => {
                        tap();
                        setRemoving(item);
                      }}
                    />
                  </MoveButtons>
                );

                return (
                  <ReorderRow
                    key={item.id}
                    lifted={isLifted}
                    dragging={lifted != null}
                    dragY={dragY}
                    // The rows above and below open the gap while the finger is
                    // still over it, so you can see where it will land.
                    shift={shiftFor(item.id)}
                    onLayout={(e) => {
                      const { y, height } = e.nativeEvent.layout;
                      rowLayouts.current[item.id] = { y, height };
                    }}
                  >
                    <ItemBlock
                      open={isOpen}
                      isLifted={isLifted}
                      dimmed={lifted != null && !isLifted}
                    >
                      <ItemHead
                        title={`${index + 1} · ${exercise.name}`}
                        summary={summary}
                        open={isOpen}
                        isLifted={isLifted}
                        showToggle={lifted == null}
                        onToggle={toggle}
                        // A one-row list has nowhere for a drag to end.
                        onLongPress={shown.length > 1 ? () => handleLift(item) : undefined}
                      />
                      {isOpen ? (
                        <ItemEditor
                          item={item}
                          exercise={exercise}
                          settingsRestSeconds={defaultRestSeconds}
                          onPatch={(fn) => patchItem(item.id, fn)}
                          onPatchExercise={(fn) => onPatchExercise(exercise.id, fn)}
                          onOpenHistory={() => onOpenItem(item, draft())}
                        />
                      ) : null}
                      {lifted == null ? controls : null}
                    </ItemBlock>
                  </ReorderRow>
                );
              })}
            </View>

            {/* Below the list, and still taking its room while a row is up:
                unmounting it shrank the content, and a list scrolled to its end
                was clamped back by the platform — the list jumping under the row. */}
            {rolling ? null : (
              <View
                {...inertWhileLifted}
                style={[{ marginTop: 20, gap: 12 }, lifted ? { opacity: 0 } : null]}
              >
                <PrimaryButton
                  label={t('Add exercise')}
                  icon="plus"
                  variant="secondary"
                  onPress={() => onAddExercise(draft())}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {onDuplicate && items.length > 0 ? (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton
                        label={t('Duplicate routine')}
                        variant="secondary"
                        onPress={() => onDuplicate(draft())}
                      />
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label={t('Delete routine')}
                      variant="danger"
                      onPress={() => setConfirmingDelete(true)}
                    />
                  </View>
                </View>
              </View>
            )}
          </KeyboardAwareScrollView>
        </View>
      </View>

      {/* THE ONE PRIMARY, pinned in the same place on every pushed screen. Gone
          while a row is in the air or a sheet is up — `lib/editorLeave.ts`. */}
      {editorCommitSlot({ busy, canCommit: true }) === 'hidden' ? null : (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(6,8,7,0)', palette.bg]}
            locations={[0, 0.3]}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: ctaSlot.bottomPushed + ctaSlot.height + 26 + insets.bottom,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: ctaSlot.side,
              right: ctaSlot.side,
              bottom: ctaSlot.bottomPushed + insets.bottom,
            }}
          >
            <PrimaryButton label={t('Save routine')} icon="check" onPress={() => onSave(draft())} />
          </View>
        </>
      )}

      {asking ? (
        <RandomRoutineSheet
          exercises={library}
          spec={randomSpec}
          onRoll={roll}
          onDismiss={() => setAsking(false)}
        />
      ) : null}

      {removing ? (
        <ConfirmSheet
          tone="danger"
          title={t('Remove “{name}”?', {
            name: exercisesById[removing.exerciseId]?.name ?? t('this exercise'),
          })}
          body={t(
            'It comes out of this routine only. The exercise stays in your library with every set you have ever logged against it.',
          )}
          confirmLabel={t('Remove it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => removeItem(removing.id)}
          onCancel={() => setRemoving(null)}
        />
      ) : null}

      {confirmingLeave ? (
        <ConfirmSheet
          tone="danger"
          title={t('Discard your changes?')}
          body={t('This routine goes back to how it was when you opened it.')}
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

      {confirmingDelete ? (
        <ConfirmSheet
          tone="danger"
          title={t('Delete “{title}”?', { title: name.trim() || routine.name })}
          body={t(
            'The routine goes, and so do its steps in your training loop. Workouts you logged from it stay in your history.',
          )}
          confirmLabel={t('Delete it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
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

/** The 13 px muted label above a field — every input has one (4.1). */
function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <Text
      style={{
        ...uiFont(400),
        fontSize: 13,
        lineHeight: 18,
        marginBottom: 6,
        color: palette.inkMuted,
      }}
    >
      {children}
    </Text>
  );
}

/**
 * One exercise's block. Collapsed it is a row on a hairline; open it is a card
 * with a 1.5 px c2 outline — "this is the one you are editing" said by an edge,
 * and by the `Done` that replaced `Edit ›`, never by colour alone. The lifted row
 * is marked with a `green-dim` edge and no shadow (the app's one elevation is the
 * rest timer's).
 */
function ItemBlock({
  open,
  isLifted,
  dimmed,
  children,
}: {
  open: boolean;
  isLifted: boolean;
  dimmed: boolean;
  children: ReactNode;
}) {
  const boxed = open || isLifted;
  return (
    <View
      style={[
        boxed
          ? {
              marginVertical: 6,
              padding: 14,
              borderRadius: radius.card,
              backgroundColor: isLifted ? palette.surfaceAlt : card.fill,
              borderWidth: 1.5,
              borderColor: isLifted ? palette.greenDim : palette.green,
            }
          : { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.hairline },
        dimmed ? { opacity: 0.5 } : null,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * The name and the one-line summary, then `Edit ›` (or `Done` while open). The
 * name area toggles too, and HOLDING it lifts the row for a drag — the shortcut
 * beside the labelled `Move up` / `Move down` under it.
 */
function ItemHead({
  title,
  summary,
  open,
  isLifted,
  showToggle,
  onToggle,
  onLongPress,
}: {
  title: string;
  summary: string;
  open: boolean;
  isLifted: boolean;
  showToggle: boolean;
  onToggle: () => void;
  onLongPress?: () => void;
}) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <BubblePressable
        onPress={onToggle}
        onLongPress={onLongPress}
        delayLongPress={280}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${summary}`}
        accessibilityHint={onLongPress ? t('Long press, then slide to reorder') : undefined}
        style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }}
      >
        <Text
          numberOfLines={2}
          style={{
            ...uiFont(open ? 600 : 500),
            fontSize: open ? 16 : 15,
            lineHeight: 21,
            color: isLifted ? palette.greenBright : palette.ink,
          }}
        >
          {title}
        </Text>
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
          {summary}
        </Text>
      </BubblePressable>

      {showToggle ? (
        open ? (
          <BubblePressable
            onPress={onToggle}
            accessibilityRole="button"
            accessibilityLabel={t('Done')}
            style={(state) => [
              pressedStyle(state),
              {
                height: 44,
                paddingHorizontal: 16,
                borderRadius: 22,
                justifyContent: 'center',
                backgroundColor: chip,
              },
            ]}
          >
            <Text style={{ ...uiFont(600), fontSize: 14, lineHeight: 18, color: palette.ink }}>
              {t('Done')}
            </Text>
          </BubblePressable>
        ) : (
          <BubblePressable
            onPress={onToggle}
            accessibilityRole="button"
            accessibilityLabel={t('Edit {name}', { name: title })}
            style={(state) => [
              pressedStyle(state),
              {
                height: 44,
                paddingLeft: 12,
                paddingRight: 2,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
              },
            ]}
          >
            <Text style={{ ...uiFont(600), fontSize: 14, lineHeight: 18, color: palette.ink }}>
              {t('Edit')}
            </Text>
            <Icon name="chevron-right" size={16} color={palette.inkFaint} />
          </BubblePressable>
        )
      ) : null}
    </View>
  );
}

/**
 * The numbers, open in the card. Every stepper goes through a pure function in
 * `lib/routinePlan` (or `lib/rest` for the rest, which edits the EXERCISE); this
 * component knows how to draw a tile and nothing about what a legal target is.
 */
function ItemEditor({
  item,
  exercise,
  settingsRestSeconds,
  onPatch,
  onPatchExercise,
  onOpenHistory,
}: {
  item: RoutineItem;
  exercise: Exercise;
  settingsRestSeconds: number;
  onPatch: (fn: (item: RoutineItem) => RoutineItem) => void;
  /** Edit the EXERCISE this row points at — rest only, committed on the spot. */
  onPatchExercise: (fn: (exercise: Exercise) => Exercise) => void;
  onOpenHistory: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const { countUnit } = exercise;
  const timed = countUnit === 'seconds' || countUnit === 'rounds';
  const countDelta = targetCountStep(countUnit);
  const rest = resolveRest(exercise, settingsRestSeconds);
  const target = item.targetRepsMax ?? item.targetRepsMin ?? 0;
  const ladder = ladderOf(exercise);
  const ladderPlan = ladder ? ladderTargets(ladder, item.targetSets) : null;
  const toMax = countsToMax(exercise);
  const ranged = item.targetRepsMin != null;
  /*
   * A hold or a round reads as a duration ("3 min" — a plan, not a countdown),
   * metres with their unit, reps as the bare number its tile already names.
   */
  const showCount = timed
    ? formatDuration(target, lang)
    : countUnit === 'reps'
      ? String(target)
      : `${target} ${countUnitLabel(countUnit, lang)}`;
  const countStepText = timed ? `${countDelta}s` : String(countDelta);
  const restStep = REST_LIMITS.step;

  return (
    <View style={{ marginTop: 10, gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: 12 }}>
        <StepTile
          label={timed ? (countUnit === 'rounds' ? t('Rounds') : t('Holds')) : t('Sets')}
          value={String(item.targetSets)}
          step="1"
          onDecrease={() => onPatch((i) => bumpTargetSets(i, -1))}
          onIncrease={() => onPatch((i) => bumpTargetSets(i, 1))}
        />
        {toMax || ladderPlan ? null : (
          <StepTile
            label={timed ? t('Each one') : ranged ? t('Most reps') : t('Reps')}
            value={showCount}
            step={countStepText}
            onDecrease={() => onPatch((i) => bumpTargetCount(i, countUnit, -countDelta))}
            onIncrease={() => onPatch((i) => bumpTargetCount(i, countUnit, countDelta))}
          />
        )}
        {/* The low end of a rep range, and only where a range means something. */}
        {toMax || ladderPlan || timed ? null : (
          <StepTile
            label={t('Fewest reps')}
            value={ranged ? String(item.targetRepsMin) : t('Off')}
            step="1"
            onDecrease={() => onPatch((i) => bumpTargetMin(i, countUnit, -1))}
            onIncrease={() => onPatch((i) => bumpTargetMin(i, countUnit, 1))}
          />
        )}
        <StepTile
          label={t('Rest')}
          value={rest.seconds > 0 ? formatClock(rest.seconds) : t('None')}
          step={`${restStep}s`}
          inherited={rest.source !== 'exercise'}
          onDecrease={() => onPatchExercise((e) => bumpExerciseRest(e, -restStep, rest.seconds))}
          onIncrease={() => onPatchExercise((e) => bumpExerciseRest(e, restStep, rest.seconds))}
        />
      </View>

      {toMax ? (
        <Fact
          label={t('Reps')}
          value={maxLabel(lang).toUpperCase()}
          hint={t('As many as you can — set in the exercise, not in the plan')}
        />
      ) : ladderPlan ? (
        /* Stated, not offered: the max is a fact about the lifter and lives on
           the exercise, which `History ›` leads to. */
        <Fact
          label={t('Fewer reps each set')}
          value={isAwaitingMax(ladder) ? t('MAX, then the ladder') : describeLadder(ladderPlan)}
          hint={
            isAwaitingMax(ladder)
              ? t('Your max is found in the next workout: set 1 is all-out')
              : t('Max {max} · {total} reps · one rep is added every session you meet it', {
                  max: ladderPlan[0],
                  total: ladderTotal(ladderPlan),
                })
          }
        />
      ) : null}

      {/* Rest names its source — and says that it is the EXERCISE's. */}
      <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}>
        {rest.source === 'exercise'
          ? t('This rest is used for {name} in every routine.', { name: exercise.name })
          : t('This rest follows your setting and moves when you change it.')}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {rest.source === 'exercise' ? (
          <RowPill
            label={t('Use default rest')}
            spoken={t("Follow the rest setting instead of this exercise's own")}
            onPress={() => onPatchExercise(clearExerciseRest)}
          />
        ) : null}
        <BubblePressable
          onPress={onOpenHistory}
          accessibilityRole="button"
          accessibilityLabel={t('Open the history for {name}', { name: exercise.name })}
          style={(state) => [
            pressedStyle(state),
            {
              height: 44,
              paddingLeft: 14,
              paddingRight: 10,
              borderRadius: 22,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              backgroundColor: chip,
            },
          ]}
        >
          <Text style={{ ...uiFont(500), fontSize: 14, lineHeight: 18, color: palette.ink }}>
            {t('History')}
          </Text>
          <Icon name="chevron-right" size={16} color={palette.inkFaint} />
        </BubblePressable>
      </View>
    </View>
  );
}

/**
 * One number as a tile: its name, then `−step · value · +step`. The buttons say
 * their step in words-and-digits (`−1`, `−15s`) — no bare glyph. `inherited`
 * (a rest that follows Settings) draws the value in `inkFaint`: quieter, not a
 * second hue, and the note under the grid says why.
 */
function StepTile({
  label,
  value,
  step,
  inherited = false,
  onDecrease,
  onIncrease,
}: {
  label: string;
  value: string;
  step: string;
  inherited?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const t = useT();
  return (
    <View style={{ flexBasis: '46%', flexGrow: 1, gap: 6 }}>
      <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <StepButton
          text={`−${step}`}
          spoken={t('Decrease {label}', { label })}
          onPress={onDecrease}
        />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{
            ...numFont(700),
            flex: 1,
            textAlign: 'center',
            fontSize: 19,
            color: inherited ? palette.inkFaint : palette.ink,
          }}
        >
          {value}
        </Text>
        <StepButton
          text={`+${step}`}
          spoken={t('Increase {label}', { label })}
          onPress={onIncrease}
        />
      </View>
    </View>
  );
}

function StepButton({
  text,
  spoken,
  onPress,
}: {
  text: string;
  spoken: string;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={2}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={(state) => [
        pressedStyle(state),
        {
          height: 44,
          minWidth: 48,
          paddingHorizontal: 6,
          borderRadius: radius.row,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: chip,
        },
      ]}
    >
      <Text style={{ ...numFont(600), fontSize: 14, color: palette.ink }}>{text}</Text>
    </BubblePressable>
  );
}

/** A number the routine does not own, stated rather than offered. */
function Fact({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
        <Text style={{ ...uiFont(500), flex: 1, fontSize: 14, color: palette.ink }}>{label}</Text>
        <Text style={{ ...numFont(700), fontSize: 16, color: palette.ink }}>{value}</Text>
      </View>
      <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkFaint }}>
        {hint}
      </Text>
    </View>
  );
}

/**
 * "4 × 6–8 · Rest 2:30 · each side" — everything a routine row needs to say.
 *
 * Rest goes through `resolveRest`, the same function the session calls when it
 * starts one, so the summary and the countdown agree by construction.
 */
function summarizeItem(
  item: RoutineItem,
  exercise: Exercise,
  settingsRestSeconds: number,
  t: Translate,
  lang: Language,
): string {
  const parts: string[] = [];

  const ladder = ladderOf(exercise);
  if (ladder) {
    parts.push(
      isAwaitingMax(ladder)
        ? t('MAX, then the ladder')
        : describeLadder(ladderTargets(ladder, item.targetSets)),
    );
  } else if (countsToMax(exercise)) {
    parts.push(`${item.targetSets} × ${maxLabel(lang).toUpperCase()}`);
  } else if (exercise.countUnit === 'seconds' || exercise.countUnit === 'rounds') {
    parts.push(`${item.targetSets} × ${formatDuration(item.targetRepsMax ?? 0, lang)}`);
  } else {
    const { targetRepsMin: min, targetRepsMax: max } = item;
    const range = min && max && min !== max ? `${min}–${max}` : String(max ?? min ?? '');
    parts.push(`${item.targetSets} × ${range}`);
  }

  // Rest is a clock ("2:30"); a target duration is prose ("3 min").
  const rest = resolveRest(exercise, settingsRestSeconds);
  parts.push(
    rest.seconds > 0 ? t('Rest {clock}', { clock: formatClock(rest.seconds) }) : t('No rest'),
  );
  if (rest.source === 'settings' && rest.seconds > 0) parts.push(t('your setting'));

  if (exercise.isUnilateral) parts.push(t('each side'));
  return parts.join(' · ');
}
