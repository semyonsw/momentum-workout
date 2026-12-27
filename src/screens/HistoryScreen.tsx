/**
 * HistoryScreen — every workout you have actually finished (4.1: the Log).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ History                                      │
 *   │ 104 workouts · 1 840 sets · 612 000 kg       │
 *   │ [ ✓ Log | Calendar | Progress ]              │  ← the shell's switch
 *   │ ╭ This week                     14–20 Dec ╮  │
 *   │ │ Workouts  Sets  Volume     Time         │  │  ← the week strip
 *   │ ╰ 2         38    14 400 kg  2 h 02       ╯  │
 *   │ ( Body weight  77.2 kg › )( Muscle map › )   │  ← labelled doors
 *   │ ╭ Sets per muscle group                   ╮  │
 *   │ │ (✓ 4 weeks)( 12 weeks )( All )          │  │
 *   │ │ Pull   42 /40  ━━━━━━━━━━━━━━━━━━━━     │  │
 *   │ ╰ Push   31      ━━━━━━━━━━━━             ╯  │
 *   │ This week               2 workouts · 38 sets │
 *   │ Pull day A  #104  [1 record]               › │
 *   │ '26 #104 · Wed 16 Dec · 64 min · 20 sets · … │
 *   │ ╭ (open) the date well, sets, edits …      ╮ │
 *   │ Last week     7–13 Dec · 4 workouts · 72 sets│
 *   │ …                                            │
 *   └──────────────────────────────────────────────┘
 *
 * Design decisions worth keeping:
 *
 *  • A ROW OPENS IN PLACE. Tapping a workout expands it rather than pushing a
 *    detail screen. What you want from history is almost always one line — "what
 *    did I do last Tuesday" — and a route you have to come back from turns a
 *    glance into navigation. The row ends in › (the family design's mark for "this
 *    opens"), and the › turns down while it is open. The exercise lines use the
 *    SAME shorthand as the exercise cards and the exercise-history screen, so a
 *    session reads the same everywhere it appears.
 *  • GROUPED BY WEEK (4.1), NOT PAGINATED. It was by month; training is planned in
 *    weeks and every other count in the app is Monday to Sunday — see
 *    `lib/historyWeeks.ts`. Each week's heading states its workouts and sets, and
 *    names the two weeks people say by name ("This week", "Last week").
 *  • THE WEEK STRIP IS A FACT, NOT A GOAL. Workouts, sets, volume and time for this
 *    week, and the lifetime totals under the title. No streaks, no target to hit.
 *  • THE RECORDS BADGE. A workout that beat a best says how many exercises did
 *    (`recordsBySession` — `prTimeline`'s own rules), as the gradient badge the
 *    design gives records. It is the one celebration on this screen, and it is a
 *    count of facts rather than a medal for showing up.
 *  • A TYPO IS NOT A WORKOUT. Tapping an exercise line inside an open workout
 *    lists its logged sets, and one of them at a time can be corrected with the
 *    same ± chips the session uses. 40 kg typed where 4 was meant used to cost the
 *    whole session — delete the workout and re-enter it was the only route, and it
 *    also took those sets out of what the prefills and the suggestions read.
 *  • AND NEITHER IS A MIS-TAP. The same argument applied to everything a session
 *    gets wrong that is NOT one number: a set removed by accident, an exercise
 *    dropped by `Remove exercise` on the wrong card, a workout finished an hour
 *    after it ended because the phone was in a bag, a session dated to the wrong
 *    day because it ran past midnight. So an open workout can also gain a set,
 *    gain or lose an exercise, be renamed, be moved in time and be told how long
 *    it took — every one of them through `lib/workoutEdit.ts`, and every one of
 *    them regenerating the record rather than patching it.
 *
 *    THE DATE IS A WELL, AND IT PICKS A DAY (redesign #15). The open workout's
 *    first line is the date as a tappable well, and it opens `DayPicker` in "Move
 *    to another day"; `lib/pastWorkout.ts` turns the picked day into the shift the
 *    store already applies, so the clock time and every set move with it.
 *
 *    WHAT IS CORRECTABLE LOOKS IT. "Tap a set to correct it" under the date, a
 *    labelled `Edit` on every exercise header (the visible twin of tapping the
 *    header — 4.1 replaced the icon-only pencil), and the logged weight and count
 *    drawn as wells — a number in a well is a control everywhere in the app.
 *
 *    THE STRUCTURAL EDITS ARE WHERE THEIR SUBJECT IS. `+ Add a set` and `Remove
 *    exercise` appear under the exercise whose rows are open; the workout-level
 *    ones — name, start, length — are behind one row, shut by default: history is
 *    read far more often than it is corrected.
 *
 *    Every number around the corrected row is REGENERATED, never patched: the
 *    store hands the new row list to `recomputeWorkout`, so the shorthand, the set
 *    count, the exercise total and the volume cannot drift from their rows.
 *
 *    ONE ROW AT A TIME, AND VISIBLY. The set being corrected is the only one with
 *    an editor under it, and it stays on screen while it changes.
 *  • DELETE IS INSIDE THE OPEN ROW, AND IT ASKS. History is the one thing in this
 *    app that must be true, so removing a piece of it is never a swipe away: you
 *    open the workout, read what it was, and then confirm. The control is the
 *    family's muted foot action; the coral is the confirm's alone (U19).
 *  • EVERY EXERCISE STATES ITS TOTAL. Under the per-set line — "+40 kg · 4 4 4"
 *    — sits the sum of those counts: 12 reps, or 4:00 of plank. Only when there
 *    was more than one set, because the total of one set is the set.
 *  • AND NO SUMMARY MAY TAKE THE NAME'S HALF OF THE ROW. The summary is clamped to
 *    five values before it is rendered (`lib/summaryClamp.ts`) with green dots
 *    after it, and opening the exercise is what shows the whole thing.
 *  • EVERY WORKOUT IS NUMBERED, AND THE NUMBERING IS YOURS. `#92` is an ordinal,
 *    not an id: one workout is pinned to a number you type and every other one
 *    counts from it, forwards and backwards. See `workoutNumbers`.
 *  • SETS PER MUSCLE GROUP IS A COUNT, NOT A SCORE. `lib/balance.ts` joins every
 *    set to its exercise's cluster. It states counts and stops: no cluster
 *    coloured as neglected, no "you should train legs". A zero IS the feature. The
 *    bar is measured against the user's own weekly target where one exists, and
 *    against the busiest group otherwise. 4.1 renamed it from "Sets per cluster"
 *    and spelled the windows out ("4 weeks", not "4w"), as labelled chips.
 *  • AND WHEN A NUMBER CANNOT BE STOOD BEHIND, IT IS NOT SHOWN. A workout logged
 *    without a bodyweight carries `volumeIsPartial`, and every total that includes
 *    it drops its volume clause rather than print a figure that silently omits
 *    half the session.
 */

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { Pressable } from '../components/Pressable';

import { BodyDoor, DoorPill } from '../components/BodyDoor';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Toast, type ToastAction } from '../components/glass';
import { ChoiceChips, RecordBadge, SectionHead, StatStrip } from '../components/HistoryBits';
import { Icon } from '../components/Icon';
import { pressedStyle, Reveal } from '../components/motion';
import { NumberSheet } from '../components/NumberSheet';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  DangerFootAction,
  FieldWell,
  Kicker,
  PrimaryButton,
  ProgressBar,
  Separator,
  StepperRow,
  ValueWell,
} from '../components/primitives';
import { DayPicker } from '../components/DayPicker';
import { Sheet, SheetCancel } from '../components/Sheet';
import { useToday } from '../hooks/useToday';
import { canMoveToDay, shiftToDay, workoutDateLabel } from '../lib/pastWorkout';
import {
  BALANCE_WINDOWS,
  balanceWindowDays,
  clusterBalance,
  describeClusterTotals,
  type BalanceWindow,
  type ClusterCount,
} from '../lib/balance';
import { bodyweightAt } from '../lib/bodyweightLog';
import { tap, undo } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import {
  yearNumbers,
  type CompletedExercise,
  type CompletedWorkout,
} from '../lib/completedWorkout';
import {
  formatRowDate,
  formatTrainedTime,
  formatWeekRange,
  groupByWeek,
  recordsBySession,
  recordsLabel,
  thisWeekTotals,
  type WeekGroup,
} from '../lib/historyWeeks';
import { clusterLabel } from '../lib/muscles';
import { clampSummary } from '../lib/summaryClamp';
import {
  countStep,
  countUnitLabel,
  formatCount,
  formatDuration,
  formatShortDate,
  formatVolumeKg,
  formatWeight,
  kgToLb,
  lbToKg,
  unitLabel,
  weightSteps,
} from '../lib/units';
import { historyTotals, type SetCorrection } from '../state/workoutHistoryStore';
import { workingSetLabels } from '../lib/draft';
import { useLanguage, useT, type Translate } from '../hooks/useT';
import { term, type Language } from '../lib/i18n';
import { dayKey } from '../lib/days';
import { HISTORY_PAGE, monthsToRender, nearEnd, rowsIn } from '../lib/historyWindow';
import { supersedesUndo } from '../lib/historyUndo';
import { card, curve, palette, radius, tint } from '../theme/tokens';
import { useSettings } from '../state/settingsStore';
import {
  DURATION_LIMITS,
  formatEndTime,
  formatTimeOfDay,
  formatTimeSpan,
} from '../lib/workoutEdit';
import type { Exercise, ID, SessionEffort, SetHistory, UnitSystem } from '../types/models';

/**
 * The step on the `Started` row, in minutes.
 *
 * Fifteen, not one: nobody corrects the start of a finished workout to the minute,
 * and the reason to touch this row at all is a phone that was in a bag for half an
 * hour. Four taps an hour is the right coarseness for that.
 */
const TIME_STEP_MINUTES = 15;

/** The chevron turns from › to ⌄ with a slight overshoot as the row opens. */
const CHEVRON_EASE = [0.34, 1.3, 0.64, 1] as const;

/*
 * How a session's effort reads on a history row: lower case, because it is a
 * clause in a sentence of facts and not a label. A function rather than a
 * constant, because the words go through `t`.
 */
function effortWords(t: Translate): Record<SessionEffort, string> {
  return {
    easy: t('easy'),
    right: t('right'),
    hard: t('brutal'),
  };
}

export interface HistoryScreenProps {
  workouts: CompletedWorkout[];
  /**
   * The log could not be READ off disk — see `workoutHistoryStore.loadFailed`.
   *
   * Changes the empty state and nothing else: "you have not finished a workout
   * yet" and "your workouts are on disk and I could not open them" are different
   * facts, and printing the first over the second is what makes an app look like
   * it lost a year of training.
   */
  loadFailed?: boolean;
  /** Every workout's ordinal, keyed by id — see `workoutNumbers`. */
  numbers: Record<ID, number>;
  /** The library, for the muscles behind the group counts. */
  exercisesById: Record<ID, Exercise>;
  /**
   * A workout to open and scroll to, from a tap somewhere else in the app (Home's
   * recent rows, an exercise's session rows, a calendar day). An id that no longer
   * resolves opens nothing and is not an error: the workout may have been deleted
   * between the tap and the render.
   */
  focusWorkoutId?: ID | null;
  /** Called once the id above has been acted on, so it fires once and not again. */
  onFocusHandled?: () => void;
  unitSystem: UnitSystem;
  onDelete: (id: ID) => void;
  /**
   * Correct one logged set. The store recomputes every derived number from the
   * rows — see `recomputeWorkout` — so this screen never patches a summary string.
   */
  onEditSet: (workoutId: ID, setId: ID, patch: SetCorrection) => void;
  /** Remove one logged set. False when it was refused — the last row of a workout. */
  onDeleteSet: (workoutId: ID, setId: ID) => boolean;
  /**
   * Change what a finished workout IS: its name, when it happened, how long it took.
   *
   * `shiftMinutes` nudges the start and drags every set's date with it — see
   * `lib/workoutEdit.ts` on why those cannot move independently.
   */
  onEditWorkout: (
    workoutId: ID,
    patch: { title?: string; shiftMinutes?: number; durationMinutes?: number },
  ) => void;
  /** One more row on an exercise the workout already has. */
  onAddSet: (workoutId: ID, exerciseId: ID) => void;
  /** Take an exercise out, rows and all. False when it was the last one. */
  onRemoveExercise: (workoutId: ID, exerciseId: ID) => boolean;
  /**
   * Put a workout back as it was before a removal — the toast's Undo. Absent =
   * removals still happen, with no Undo offered.
   */
  onRestoreWorkout?: (snapshot: CompletedWorkout) => void;
  /**
   * Open the library picker to put an exercise INTO a finished workout. Optional:
   * a caller with nowhere to push renders no row rather than a dead one.
   */
  onAddExercise?: (workoutId: ID) => void;
  /** Pin this workout's number; everything else renumbers from it. */
  onSetNumber: (id: ID, number: number) => void;
  /** The `Log | Calendar | Progress` switch, rendered under the title by its owner. */
  toolbar?: ReactNode;
  /** The scroll's foot: clear of the nav, since this is a root (4.0). */
  footInset?: number;
  /** `Muscle map ›`, beside `Body weight ›`. Absent = no door. */
  onOpenMuscles?: () => void;
  /** `Body weight ›` (4.1). Absent = no door. */
  onOpenBody?: () => void;
}

export function HistoryScreen({
  workouts,
  loadFailed,
  exercisesById,
  focusWorkoutId,
  onFocusHandled,
  unitSystem,
  onDelete,
  onEditSet,
  onDeleteSet,
  onEditWorkout,
  onAddSet,
  onRemoveExercise,
  onRestoreWorkout,
  onAddExercise,
  numbers,
  onSetNumber,
  toolbar,
  footInset = 40,
  onOpenMuscles,
  onOpenBody,
}: HistoryScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  /** The open workout, the one being deleted, the one being renumbered. */
  const [openId, setOpenId] = useState<ID | null>(null);
  const [deleting, setDeleting] = useState<CompletedWorkout | null>(null);
  const [numbering, setNumbering] = useState<CompletedWorkout | null>(null);
  /** The workout whose "Move to another day" sheet is open. */
  const [moving, setMoving] = useState<CompletedWorkout | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  /**
   * Where each workout row sits in the SCROLL CONTENT, captured on layout.
   *
   * `onLayout` reports a y relative to the immediate parent, so a row's position
   * in the scroll is the sum of two: the week group's offset in the content and
   * the row's offset inside that group. Each level records its own, so none of
   * them guesses a heading's height.
   *
   * Refs rather than state: written during layout, read by an effect. In state,
   * every row measuring itself would re-render the list.
   */
  const weekOffsets = useRef<Record<string, number>>({});
  const rowOffsets = useRef<Record<ID, { week: string; y: number }>>({});
  /**
   * The focused workout, until it has been scrolled to. One frame after opening
   * was all the scroll ever got, and a row mounted by that same render — a
   * calendar day's `Open ›` on a week past the first page, or the Log built fresh
   * by the switch from Calendar — has not reported its layout by then: the row
   * opened somewhere below the fold and the screen stayed at the top. So the
   * request waits here, and whichever comes last — the frame, the week's layout,
   * the row's — makes the scroll. For a moment only (`FOCUS_SCROLL_MS`): a
   * layout long after the tap is the reader's own scrolling, not to be yanked.
   */
  const pendingScroll = useRef<{ id: ID; until: number } | null>(null);
  const scrollToPending = () => {
    const pending = pendingScroll.current;
    if (pending == null) return;
    if (Date.now() > pending.until) {
      pendingScroll.current = null;
      return;
    }
    const row = rowOffsets.current[pending.id];
    const week = row ? weekOffsets.current[row.week] : undefined;
    if (row == null || week == null) return;
    pendingScroll.current = null;
    // −8 so the row is not flush against the header.
    scrollRef.current?.scrollTo({ y: Math.max(0, week + row.y - 8), animated: true });
  };
  /**
   * The group-count window. Four weeks by default: long enough that one missed
   * session does not swing it, short enough that it is about now.
   */
  const [window, setWindow] = useState<BalanceWindow>('4w');

  /*
   * The user's own weekly set targets, and the bodyweight log the records read.
   * Settings, read here rather than threaded through the shell, which has no
   * opinion about either.
   */
  const weeklyTargets = useSettings((s) => s.weeklySetTargets);
  const bodyweightLog = useSettings((s) => s.bodyweightLog);

  const totals = useMemo(() => historyTotals(workouts), [workouts]);
  /* "'27 #1" beside "#112" — derived from the same numbers, see `yearNumbers`. */
  const years = useMemo(() => yearNumbers(workouts, numbers), [numbers, workouts]);
  const weeks = useMemo(() => groupByWeek(workouts, today), [today, workouts]);
  const week = useMemo(() => thisWeekTotals(workouts, today), [today, workouts]);
  const records = useMemo(
    () => recordsBySession(workouts, (at) => bodyweightAt(bodyweightLog, at)),
    [bodyweightLog, workouts],
  );
  const balance = useMemo(
    () => clusterBalance({ workouts, exercisesById, windowDays: balanceWindowDays(window) }),
    [workouts, exercisesById, window],
  );
  /* A sheet takes the screen; the list behind it dims and stops scrolling. */
  const dimmed = deleting != null || numbering != null || moving != null;

  /*
   * HOW MUCH OF THE LOG IS MOUNTED — `lib/historyWindow.ts`. A page of workouts
   * first, the next as the reader nears the bottom, and always as far back as the
   * workout somebody asked to open. Its "months" are any groups; here, weeks.
   */
  const [rowBudget, setRowBudget] = useState(HISTORY_PAGE);
  const weekSizes = useMemo(() => weeks.map((w) => w.items.length), [weeks]);
  const focusWeek = focusWorkoutId
    ? weeks.findIndex((w) => w.items.some((item) => item.id === focusWorkoutId))
    : -1;
  const shownWeeks = monthsToRender(weekSizes, rowBudget, focusWeek);
  const shown = weeks.slice(0, shownWeeks);
  const hasMore = shownWeeks < weeks.length;

  /*
   * ONE STABLE SET OF HANDLERS for every row, reading the latest props through a
   * ref, so the memoised rows redraw only when their own workout, number or open
   * state changes.
   */
  const latest = useRef({
    t,
    workouts,
    onEditSet,
    onDeleteSet,
    onEditWorkout,
    onAddSet,
    onRemoveExercise,
    onRestoreWorkout,
    onAddExercise,
  });
  latest.current = {
    t,
    workouts,
    onEditSet,
    onDeleteSet,
    onEditWorkout,
    onAddSet,
    onRemoveExercise,
    onRestoreWorkout,
    onAddExercise,
  };

  /*
   * REMOVING FROM THE RECORD OFFERS AN UNDO, the session's rule. The workout is
   * snapshotted before the edit and the toast's Undo writes the snapshot back.
   */
  const [toast, setToast] = useState<{ text: string; key: number; action: ToastAction } | null>(
    null,
  );
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  const withUndo = (workoutId: ID, text: string, remove: () => boolean): boolean => {
    const snapshot = latest.current.workouts.find((w) => w.id === workoutId);
    const removed = remove();
    const restore = latest.current.onRestoreWorkout;
    if (removed && snapshot && restore) {
      setToast({
        text,
        key: Date.now(),
        action: {
          label: t('Undo'),
          onPress: () => {
            tap();
            restore(snapshot);
            setToast(null);
          },
        },
      });
    }
    return removed;
  };
  const undoable = useRef(withUndo);
  undoable.current = withUndo;

  /* Any other edit retires a pending Undo — `lib/historyUndo.ts` has why. */
  const dismissUndo = () => setToast(null);

  const actions = useMemo<RowActions>(
    () => ({
      editSet: supersedesUndo(
        (workoutId: ID, setId: ID, patch: SetCorrection) =>
          latest.current.onEditSet(workoutId, setId, patch),
        dismissUndo,
      ),
      deleteSet: (workoutId, setId) =>
        undoable.current(workoutId, latest.current.t('Removed a set'), () =>
          latest.current.onDeleteSet(workoutId, setId),
        ),
      editWorkout: supersedesUndo(
        (workoutId: ID, patch: Parameters<RowActions['editWorkout']>[1]) =>
          latest.current.onEditWorkout(workoutId, patch),
        dismissUndo,
      ),
      addSet: supersedesUndo(
        (workoutId: ID, exerciseId: ID) => latest.current.onAddSet(workoutId, exerciseId),
        dismissUndo,
      ),
      removeExercise: (workoutId, exerciseId) => {
        const name =
          latest.current.workouts
            .find((w) => w.id === workoutId)
            ?.exercises.find((e) => e.exerciseId === exerciseId)?.name ?? '';
        return undoable.current(workoutId, latest.current.t('Removed {name}', { name }), () =>
          latest.current.onRemoveExercise(workoutId, exerciseId),
        );
      },
      addExercise: supersedesUndo(
        (workoutId: ID) => latest.current.onAddExercise?.(workoutId),
        dismissUndo,
      ),
      toggle: (workoutId) => {
        tap();
        setOpenId((current) => (current === workoutId ? null : workoutId));
      },
      askDelete: (workout) => {
        undo();
        setDeleting(workout);
      },
      askNumber: (workout) => {
        tap();
        setNumbering(workout);
      },
      askMove: (workout) => setMoving(workout),
    }),
    [],
  );

  /*
   * OPEN THE WORKOUT SOMEBODY TAPPED, and scroll it into view.
   *
   * Two steps, because the row cannot be scrolled to until it has been measured
   * and it is only measured once it is rendered: open now, scroll on the next
   * frame. `onFocusHandled` is called from INSIDE the frame — calling it beside
   * `setOpenId` clears the parent's id, which re-runs this effect's cleanup and
   * cancels the frame before it scrolls. An id that does not resolve is handled
   * and forgotten.
   */
  useEffect(() => {
    if (!focusWorkoutId) return;

    if (!workouts.some((w) => w.id === focusWorkoutId)) {
      onFocusHandled?.();
      return;
    }
    setOpenId(focusWorkoutId);
    /* Keep it mounted once the id is cleared, too. */
    const index = weeks.findIndex((w) => w.items.some((item) => item.id === focusWorkoutId));
    if (index >= 0) setRowBudget((budget) => Math.max(budget, rowsIn(weekSizes, index + 1)));

    pendingScroll.current = { id: focusWorkoutId, until: Date.now() + FOCUS_SCROLL_MS };
    const frame = requestAnimationFrame(() => {
      scrollToPending();
      onFocusHandled?.();
    });
    return () => cancelAnimationFrame(frame);
    // `weeks`/`weekSizes` follow `workouts`, which is already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusWorkoutId, onFocusHandled, workouts]);

  const lifetime =
    totals.workouts > 0
      ? [
          totals.workouts === 1
            ? t('1 workout')
            : t('{count} workouts', { count: totals.workouts }),
          t('{count} sets', { count: totals.sets }),
          totals.volumeKg > 0 && !totals.volumeIsPartial
            ? formatVolumeKg(totals.volumeKg, lang)
            : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : undefined;

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-1" style={dimmed ? { opacity: 0.28 } : undefined}>
        <ScreenHeader kicker={t('History')} subtitle={lifetime} bordered={false}>
          {toolbar ? <View className="mt-lg">{toolbar}</View> : null}
        </ScreenHeader>

        {workouts.length === 0 ? (
          <Empty loadFailed={loadFailed} />
        ) : (
          <KeyboardAwareScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="never"
            contentContainerStyle={{ paddingTop: 8, paddingBottom: footInset }}
            showsVerticalScrollIndicator={false}
            scrollEnabled={!dimmed}
            scrollEventThrottle={100}
            onScroll={
              hasMore
                ? (e) => {
                    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
                    if (nearEnd(contentOffset.y, layoutMeasurement.height, contentSize.height)) {
                      setRowBudget((budget) =>
                        Math.max(budget, rowsIn(weekSizes, shownWeeks) + HISTORY_PAGE),
                      );
                    }
                  }
                : undefined
            }
          >
            <View className="px-[20px]" style={{ gap: 18 }}>
              <StatStrip
                title={t('This week')}
                meta={formatWeekRange(week.from, week.to, today)}
                stats={[
                  { label: t('Workouts'), value: String(week.workouts) },
                  { label: t('Sets'), value: String(week.sets) },
                  {
                    label: t('Volume'),
                    value:
                      week.volumeKg > 0 && !week.volumeIsPartial
                        ? formatVolumeKg(week.volumeKg, lang)
                        : '–',
                  },
                  { label: t('Time'), value: formatTrainedTime(week.minutes) },
                ]}
              />

              {onOpenBody || onOpenMuscles ? (
                <View className="flex-row" style={{ gap: 8 }}>
                  {onOpenBody ? <BodyDoor compact onPress={onOpenBody} /> : null}
                  {onOpenMuscles ? (
                    <DoorPill label={t('Muscle map')} onPress={onOpenMuscles} />
                  ) : null}
                </View>
              ) : null}

              {balance.totalSets > 0 ? (
                <GroupCounts
                  window={window}
                  onWindow={setWindow}
                  clusters={balance.clusters}
                  maxSets={balance.maxSets}
                  unfiled={balance.unfiled}
                  targets={weeklyTargets}
                />
              ) : null}

              {shown.map((group) => (
                <View
                  key={group.from}
                  onLayout={(e) => {
                    weekOffsets.current[group.from] = e.nativeEvent.layout.y;
                    scrollToPending();
                  }}
                >
                  <WeekHead group={group} today={today} />
                  {group.items.map((workout) => (
                    <View
                      key={workout.id}
                      onLayout={(e) => {
                        rowOffsets.current[workout.id] = {
                          week: group.from,
                          y: e.nativeEvent.layout.y,
                        };
                        scrollToPending();
                      }}
                    >
                      <HistoryRow
                        workout={workout}
                        number={numbers[workout.id]}
                        yearNumber={years[workout.id]}
                        recordCount={records[workout.id] ?? 0}
                        isOpen={openId === workout.id}
                        unitSystem={unitSystem}
                        canAddExercise={onAddExercise != null}
                        actions={actions}
                      />
                    </View>
                  ))}
                </View>
              ))}

              {!hasMore ? (
                <Text maxFontSizeMultiplier={1.3} className="text-label text-ink-faint">
                  {t('Open a workout to fix a set, move it to another day or delete it.')}
                </Text>
              ) : null}
            </View>
          </KeyboardAwareScrollView>
        )}
      </View>

      {numbering ? (
        <NumberSheet
          title={t('Which workout was this?')}
          body={t(
            'Every other workout renumbers from this one — the ones before it count down, the ones after it count up. Set it once on any session and the whole log lines up, including the sessions you did before this app existed.',
          )}
          initial={numbers[numbering.id] ?? null}
          onConfirm={(value) => {
            onSetNumber(numbering.id, value);
            setNumbering(null);
          }}
          onCancel={() => setNumbering(null)}
        />
      ) : null}

      {moving ? (
        <MoveDaySheet
          workout={moving}
          onMove={(shiftMinutes) => {
            dismissUndo();
            onEditWorkout(moving.id, { shiftMinutes });
            setMoving(null);
          }}
          onDismiss={() => setMoving(null)}
        />
      ) : null}

      {deleting ? (
        <ConfirmSheet
          tone="danger"
          title={t('Delete “{title}”?', { title: deleting.title })}
          body={t(
            '{date} · {count} sets. This is the record of a workout you did — deleting it also removes those sets from what the prefills and the records read.',
            {
              date: formatShortDate(deleting.startedAt, lang),
              count: deleting.setCount,
            },
          )}
          confirmLabel={t('Delete it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            // An Undo still up would put this workout back from its snapshot.
            dismissUndo();
            onDelete(deleting.id);
            setDeleting(null);
            setOpenId(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      ) : null}

      {toast ? <Toast key={toast.key} label={toast.text} action={toast.action} /> : null}
    </View>
  );
}

/** "This week · 2 workouts · 38 sets" / "30 Nov – 6 Dec · 3 workouts · 54 sets". */
function WeekHead({ group, today }: { group: WeekGroup; today: string }) {
  const t = useT();
  const range = formatWeekRange(group.from, group.to, today);
  const title =
    group.relation === 'this' ? t('This week') : group.relation === 'last' ? t('Last week') : range;
  const counts = [
    group.workouts === 1 ? t('1 workout') : t('{count} workouts', { count: group.workouts }),
    t('{count} sets', { count: group.sets }),
  ].join(' · ');
  return (
    <SectionHead
      title={title}
      meta={group.relation === 'earlier' ? counts : `${range} · ${counts}`}
    />
  );
}

/**
 * Sets per muscle group, over a window: one line per group, a bar, the totals.
 * The window is three labelled chips (`4 weeks · 12 weeks · All`), selected =
 * fill + ✓. See the file header for why a count and not a score.
 */
function GroupCounts({
  window,
  onWindow,
  clusters,
  maxSets,
  unfiled,
  targets,
}: {
  window: BalanceWindow;
  onWindow: (next: BalanceWindow) => void;
  clusters: readonly ClusterCount[];
  maxSets: number;
  unfiled: number;
  targets: Partial<Record<ClusterCount['cluster'], number>>;
}) {
  const t = useT();
  return (
    <View
      style={{
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
      >
        {t('Sets per muscle group')}
      </Text>
      <View className="mt-md">
        <ChoiceChips
          options={BALANCE_WINDOWS.map((w) => ({ value: w.value, label: t(w.label) }))}
          value={window}
          onChange={onWindow}
        />
      </View>
      <View className="mt-sm" style={{ gap: 12 }}>
        {clusters.map((row) => (
          <GroupRow key={row.cluster} row={row} maxSets={maxSets} target={targets[row.cluster]} />
        ))}
        {/* Sets whose exercise has since been deleted still happened. */}
        {unfiled > 0 ? (
          <View className="flex-row items-center">
            <Text className="flex-1 text-label text-ink-faint">{t('Exercise since deleted')}</Text>
            <Text style={numFont(600)} className="text-label text-ink-faint">
              {unfiled}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * One group: name, `14 /16` (or `14`), a bar, what the sets added up to. The bar
 * is measured against the user's target where there is one, else the busiest
 * group; capped at full — the numerals already say an overshoot.
 */
function GroupRow({
  row,
  maxSets,
  target,
}: {
  row: ClusterCount;
  maxSets: number;
  target?: number;
}) {
  const t = useT();
  const lang = useLanguage();
  const totals = describeClusterTotals(row.totals, (s) => formatDuration(s, lang), lang);
  const fraction =
    target != null && target > 0 ? row.sets / target : maxSets > 0 ? row.sets / maxSets : 0;
  const label = clusterLabel(row.cluster, lang);
  const valueText =
    target != null
      ? t('{n} of {target} sets', { n: row.sets, target })
      : t('{count} sets', { count: row.sets });
  return (
    <View style={{ gap: 6 }}>
      <View className="flex-row items-baseline" style={{ gap: 8 }}>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(500), fontSize: 14.5, color: palette.inkSecondary, flex: 1 }}
        >
          {label}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...numFont(700), fontSize: 14.5, color: palette.ink }}
        >
          {row.sets}
          {target != null ? (
            <Text
              style={{ ...numFont(600), fontSize: 13, color: palette.inkFaint }}
            >{` /${target}`}</Text>
          ) : null}
        </Text>
      </View>
      <ProgressBar value={fraction} label={label} valueText={valueText} />
      {totals ? <Text className="text-micro text-ink-faint">{totals}</Text> : null}
    </View>
  );
}

/** A logged set's weight and count wells: room for "102.5 KG" on a 360 dp phone. */
const WELL_WIDTH = 92;

/** How long a focused workout may wait for its layout before the scroll is dropped. */
const FOCUS_SCROLL_MS = 1500;

/** How long the Undo after a removal stays up — the session screen's number. */
const UNDO_TOAST_MS = 4500;

/* ------------------------------------------------------------------ */

/** What every row can do, keyed by workout — one object for the whole list. */
interface RowActions {
  editSet: (workoutId: ID, setId: ID, patch: SetCorrection) => void;
  deleteSet: (workoutId: ID, setId: ID) => boolean;
  editWorkout: (
    workoutId: ID,
    patch: { title?: string; shiftMinutes?: number; durationMinutes?: number },
  ) => void;
  addSet: (workoutId: ID, exerciseId: ID) => void;
  removeExercise: (workoutId: ID, exerciseId: ID) => boolean;
  addExercise: (workoutId: ID) => void;
  toggle: (workoutId: ID) => void;
  askDelete: (workout: CompletedWorkout) => void;
  askNumber: (workout: CompletedWorkout) => void;
  /** Open "Move to another day" for this workout. */
  askMove: (workout: CompletedWorkout) => void;
}

/**
 * One workout of the list, memoised: its props are its own data plus the list's
 * one stable `actions`, so it redraws when THIS workout changes and not when a
 * neighbour opens. The per-workout closures are made here, below the memo.
 */
/** One labelled clock time in an open session: `STARTED` over `18:05`. */
function SessionTime({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`}>
      <Kicker>{label}</Kicker>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ fontSize: 17, lineHeight: 22 }}
        className="mt-[2px] font-semibold tabular-nums text-ink"
      >
        {value}
      </Text>
    </View>
  );
}

const HistoryRow = memo(function HistoryRow({
  workout,
  number,
  yearNumber,
  recordCount,
  isOpen,
  unitSystem,
  canAddExercise,
  actions,
}: {
  workout: CompletedWorkout;
  number?: number;
  yearNumber?: number;
  recordCount: number;
  isOpen: boolean;
  unitSystem: UnitSystem;
  canAddExercise: boolean;
  actions: RowActions;
}) {
  const id = workout.id;
  return (
    <WorkoutRow
      workout={workout}
      number={number}
      yearNumber={yearNumber}
      recordCount={recordCount}
      isOpen={isOpen}
      unitSystem={unitSystem}
      onEditSet={(setId, patch) => actions.editSet(id, setId, patch)}
      onDeleteSet={(setId) => actions.deleteSet(id, setId)}
      onEditWorkout={(patch) => actions.editWorkout(id, patch)}
      onAddSet={(exerciseId) => actions.addSet(id, exerciseId)}
      onRemoveExercise={(exerciseId) => actions.removeExercise(id, exerciseId)}
      onAddExercise={canAddExercise ? () => actions.addExercise(id) : undefined}
      onPress={() => actions.toggle(id)}
      onDelete={() => actions.askDelete(workout)}
      onEditNumber={() => actions.askNumber(workout)}
      onMoveDay={() => actions.askMove(workout)}
    />
  );
});

function WorkoutRow({
  workout,
  number,
  yearNumber,
  recordCount,
  isOpen,
  unitSystem,
  onPress,
  onDelete,
  onEditSet,
  onDeleteSet,
  onEditNumber,
  onMoveDay,
  onEditWorkout,
  onAddSet,
  onRemoveExercise,
  onAddExercise,
}: {
  workout: CompletedWorkout;
  /** Its ordinal, or undefined / below 1 when the pinning leaves it without one. */
  number?: number;
  /** Its place in its own calendar year — `yearNumbers`. Absent with `number`. */
  yearNumber?: number;
  /** Exercises that set a record in it — the badge. */
  recordCount: number;
  isOpen: boolean;
  unitSystem: UnitSystem;
  onPress: () => void;
  onDelete: () => void;
  onEditSet: (setId: ID, patch: SetCorrection) => void;
  onDeleteSet: (setId: ID) => boolean;
  onEditNumber: () => void;
  /** The date well: open "Move to another day". */
  onMoveDay: () => void;
  /** Rename it, move it in time, or say how long it took. */
  onEditWorkout: (patch: {
    title?: string;
    shiftMinutes?: number;
    durationMinutes?: number;
  }) => void;
  /** One more row on an exercise this workout already has. */
  onAddSet: (exerciseId: ID) => void;
  /** Take an exercise out, rows and all. False when it was the last one. */
  onRemoveExercise: (exerciseId: ID) => boolean;
  /** Open the library picker for this workout. Absent = no way to navigate there. */
  onAddExercise?: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const exerciseCount = workout.exercises.length;
  const numbered = number != null && number >= 1;
  const year = new Date(workout.startedAt).getFullYear();
  const inYear = numbered && yearNumber != null ? yearNumber : null;
  /** The exercise whose logged sets are listed, and the set being corrected. */
  const [openExerciseId, setOpenExerciseId] = useState<ID | null>(null);
  const [editing, setEditing] = useState<{ setId: ID; field: 'weight' | 'count' } | null>(null);
  /**
   * The workout-level edit block is SHUT by default.
   *
   * What you want from history is almost always a glance — the file header says so
   * — and a name field, three steppers and an `Add an exercise` row on every open
   * workout would put five controls between the reader and the sets they came to
   * see. One row reveals them, which is the same shape `Set the workout number`
   * already had.
   */
  const [editingWorkout, setEditingWorkout] = useState(false);
  /** The name, while it is being typed. Committed on blur — see the field below. */
  const [draftTitle, setDraftTitle] = useState(workout.title);
  /* The chevron turns over rather than swapping glyphs: 180° in 320 ms. */
  const turn = useRef(new Animated.Value(isOpen ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(turn, {
      toValue: isOpen ? 1 : 0,
      duration: 320,
      easing: curve(CHEVRON_EASE),
      useNativeDriver: true,
    }).start();
  }, [isOpen, turn]);

  /*
   * ONE LINE OF FACTS under the title, the date first — `Wed 16 Dec · 64 min ·
   * 20 sets · 7 980 kg`, the design's line, then how it felt where the user said.
   * The clock times and the exercises are inside the open row, where they are
   * labelled. It RUNS instead of being cut.
   */
  const detail = [
    formatRowDate(workout.startedAt),
    t('{minutes} min', { minutes: workout.durationMinutes }),
    t('{count} sets', { count: workout.setCount }),
    workout.totalVolumeKg > 0 && !workout.volumeIsPartial
      ? formatVolumeKg(workout.totalVolumeKg, lang)
      : null,
    /* HOW IT FELT: one more fact, not a badge — a brutal session is not a worse one. */
    workout.effort ? effortWords(t)[workout.effort] : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const turnRotate = useMemo(
    () => turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }),
    [turn],
  );
  return (
    <View
      style={
        isOpen
          ? {
              marginVertical: 6,
              borderRadius: radius.card,
              overflow: 'hidden',
              borderWidth: 1,
              // The open session is lit at the edge: the one being looked at.
              borderColor: tint(0.26),
              backgroundColor: card.fill,
            }
          : { borderBottomWidth: 1, borderBottomColor: palette.hairline }
      }
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={[
          numbered ? `${t('Workout {number}', { number })},` : '',
          inYear != null ? `${t('number {number} of {year}', { number: inYear, year })},` : '',
          workout.title,
          recordCount > 0 ? `${recordsLabel(recordCount)},` : '',
          formatShortDate(workout.startedAt, lang),
          t('from {start} to {end}', {
            start: formatTimeOfDay(workout.startedAt),
            end: formatTimeOfDay(workout.endedAt),
          }),
          `(${formatTimeSpan(workout.startedAt, workout.endedAt)})`,
          t('{count} sets', { count: workout.setCount }),
          t('{minutes} minutes', { minutes: workout.durationMinutes }),
        ]
          .filter(Boolean)
          .join(' ')}
        style={pressedStyle}
        className={['min-h-[68px] flex-row items-center py-[10px]', isOpen ? 'px-lg' : ''].join(
          ' ',
        )}
      >
        <View className="flex-1 pr-md" style={{ minWidth: 0, gap: 4 }}>
          {/* The name, then its ordinal dim beside it, then the records badge. */}
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(500), fontSize: 15, color: palette.ink, flexShrink: 1 }}
            >
              {workout.title}
            </Text>
            {numbered ? (
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ ...numFont(600), fontSize: 13, color: palette.inkFaint }}
              >
                {`#${number}`}
              </Text>
            ) : null}
            {recordCount > 0 ? <RecordBadge label={recordsLabel(recordCount)} /> : null}
          </View>
          {/* The year's own count leads the facts, small: the lifetime number is
              the one you scan for, "the 1st of '27" the one you read once there. */}
          <View className="flex-row items-center" style={{ gap: 6, minWidth: 0 }}>
            {inYear != null ? (
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                style={{ ...numFont(600), fontSize: 13, color: palette.inkFaint }}
              >
                {`'${String(year).slice(-2)} #${inYear}`}
              </Text>
            ) : null}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...numFont(600), fontSize: 13, color: palette.inkMuted, flexShrink: 1 }}
            >
              {detail}
            </Text>
          </View>
        </View>

        <Animated.View style={{ transform: [{ rotate: turnRotate }] }}>
          <Icon name="chevron-right" size={16} color={palette.inkFaint} />
        </Animated.View>
      </Pressable>

      {isOpen ? (
        <Reveal>
          <View className="border-t border-hairline pb-sm pt-xs">
            {/* THE DATE WELL (redesign #15): when it happened and how long it
                took, as one control that moves it. See the file header. */}
            <View className="px-lg pt-sm">
              <ValueWell
                onPress={onMoveDay}
                accessibilityLabel={t('{date}, {minutes} min. Move to another day', {
                  date: workoutDateLabel(workout.startedAt, lang),
                  minutes: workout.durationMinutes,
                })}
                style={{ height: 44, paddingHorizontal: 12, justifyContent: 'flex-start' }}
              >
                <Icon name="calendar" size={16} color={palette.inkMuted} />
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  className="ml-sm flex-1 text-body font-medium tabular-nums text-ink"
                >
                  {workoutDateLabel(workout.startedAt, lang)}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.3}
                  className="mr-xs text-label tabular-nums text-ink-muted"
                >
                  {t('{minutes} min', { minutes: workout.durationMinutes })}
                </Text>
                <Icon name="chevron-down" size={16} color={palette.inkMuted} />
              </ValueWell>
            </View>
            {/* WHEN, spelled out. The row above says it in one run of facts;
                open, the two times get a label each, because "18:05–19:20" in a
                marquee is easy to read past and the start and end are exactly
                what someone opens a past session to check. */}
            <View className="flex-row px-lg pb-xs pt-sm" style={{ gap: 28 }}>
              <SessionTime label={t('Started')} value={formatTimeOfDay(workout.startedAt)} />
              <SessionTime
                label={t('Ended')}
                value={formatEndTime(workout.startedAt, workout.endedAt) ?? '--:--'}
              />
            </View>
            {/* What can be corrected, said once, above the things that can be. */}
            <View className="flex-row items-center px-lg pb-xs pt-sm">
              <Icon name="edit" size={14} color={palette.inkFaint} />
              <Text maxFontSizeMultiplier={1.3} className="ml-xs text-label text-ink-faint">
                {t('Tap a set to correct it')}
              </Text>
            </View>
            {workout.exercises.map((exercise) => {
              const total = describeTotal(exercise, t, lang);
              const listing = openExerciseId === exercise.exerciseId;
              /* Bounded before it is rendered, so it can never take the name's
               half of the row. Open, the row shows the whole thing. */
              const clamped = clampSummary(exercise.summary);
              const rows = listing
                ? workout.sets
                    .filter((row) => row.exerciseId === exercise.exerciseId)
                    .sort((a, b) => a.setIndex - b.setIndex)
                : [];
              /* Working sets numbered around warm-ups, as the session numbers
                 them: W, 1, 2 — so `Set 2` here is the `Set 2` it was on the day. */
              const labels = workingSetLabels(rows);
              const toggleExercise = () => {
                tap();
                setEditing(null);
                setOpenExerciseId((current) =>
                  current === exercise.exerciseId ? null : exercise.exerciseId,
                );
              };

              return (
                <View key={`${exercise.exerciseId}-${exercise.name}`}>
                  <View className="flex-row items-start">
                    <Pressable
                      onPress={toggleExercise}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: listing }}
                      accessibilityLabel={`${exercise.name}, ${exercise.summary}. ${
                        clamped.hidden > 0 && !listing
                          ? `${t('Show all {count} sets.', { count: exercise.setCount })} `
                          : ''
                      }${t('Correct a set.')}`}
                      style={pressedStyle}
                      className="flex-1 flex-row items-start py-sm pl-lg"
                    >
                      {/* TWO LINES OF NAME, and a column no summary can take.

                      The name used to be `flex-1` beside a column that sized
                      itself to whatever the shorthand was, and an exercise with
                      seven held sets rendered a row with NO NAME ON IT — see
                      `lib/summaryClamp.ts`. `maxWidth` is inline because it is a
                      percentage and the scale in `tailwind.config.js` is dp on
                      purpose; this is the one place in the app where the split has
                      to follow the phone's width rather than a step of the
                      spacing scale. */}
                      <Text
                        numberOfLines={2}
                        className="flex-1 pr-md text-label font-medium text-ink"
                      >
                        {exercise.name}
                      </Text>
                      <View className="shrink items-end" style={{ maxWidth: '56%' }}>
                        <View className="flex-row items-baseline">
                          <Text
                            /* Open, the summary is worth its full height: the rows
                           under it are the same sets one per line, so a wrapped
                           shorthand above them is a heading, not a wall. */
                            numberOfLines={listing ? 3 : 1}
                            className="shrink text-label tabular-nums text-ink-muted"
                          >
                            {listing ? exercise.summary : clamped.text}
                          </Text>
                          {/* THE DOTS. Green, because green is what a tap does in this
                          app, and inside the row's own Pressable rather than a
                          nested one — the thing they open is the thing the row
                          opens. */}
                          {clamped.hidden > 0 && !listing ? (
                            <Text className="ml-xs text-body font-semibold leading-none text-green-bright">
                              {'\u2026'}
                            </Text>
                          ) : null}
                        </View>
                        {total ? (
                          <Text className="mt-[2px] text-micro font-semibold uppercase tabular-nums text-green-bright">
                            {total}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                    {/* `Edit`, labelled (4.1 — it was an icon-only pencil): the
                      visible twin of tapping the header, which lists the sets so
                      one can be corrected. `Close` while they are listed. */}
                    <Pressable
                      onPress={toggleExercise}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: listing }}
                      accessibilityLabel={t('Correct the sets of {name}', { name: exercise.name })}
                      style={pressedStyle}
                      className="mr-sm mt-[2px] h-hit justify-center rounded-pill bg-ink/[0.07] px-md"
                    >
                      <Text
                        maxFontSizeMultiplier={1.3}
                        style={{ ...uiFont(500), fontSize: 13.5, color: palette.ink }}
                      >
                        {listing ? t('Close') : t('Edit')}
                      </Text>
                    </Pressable>
                  </View>

                  {/* The logged rows, one correctable at a time. See the header. */}
                  {listing ? (
                    <Reveal>
                      {rows.map((row, index) => (
                        <LoggedSetRow
                          key={row.id}
                          row={row}
                          number={labels[index]}
                          unitSystem={unitSystem}
                          editing={editing?.setId === row.id ? editing.field : null}
                          onFocusField={(field) =>
                            setEditing((current) =>
                              current?.setId === row.id && current.field === field
                                ? null
                                : { setId: row.id, field },
                            )
                          }
                          onChange={(patch) => onEditSet(row.id, patch)}
                          onRemove={() => {
                            if (onDeleteSet(row.id)) setEditing(null);
                          }}
                          onDone={() => setEditing(null)}
                          canRemove={workout.sets.length > 1}
                        />
                      ))}
                    </Reveal>
                  ) : null}

                  {/* THE TWO STRUCTURAL EDITS, and only on the exercise whose rows
                    are open — which is the exercise the user is looking at, and
                    the only one for which "one more set" is unambiguous.

                    `+ Add a set` is the way back from a mis-tapped ✕, and it is
                    the reason a set row's ✕ can stay a single tap. `Remove
                    exercise` is `ink-muted` rather than green because it takes
                    something away, the same weight `Delete this workout` has —
                    and not `ink-faint`, which is for labels, never actions (U3). */}
                  {listing ? (
                    <View className="flex-row px-lg pb-sm">
                      <Pressable
                        onPress={() => {
                          tap();
                          onAddSet(exercise.exerciseId);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={t('Add a set to {name}', { name: exercise.name })}
                        style={pressedStyle}
                        className="h-hit flex-1 justify-center"
                      >
                        <Text className="text-label font-medium text-green-bright">
                          {t('+ Add a set')}
                        </Text>
                      </Pressable>

                      {exerciseCount > 1 ? (
                        <Pressable
                          onPress={() => {
                            undo();
                            if (onRemoveExercise(exercise.exerciseId)) {
                              setOpenExerciseId(null);
                              setEditing(null);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={t('Remove {name} from this workout', {
                            name: exercise.name,
                          })}
                          style={pressedStyle}
                          className="h-hit justify-center"
                        >
                          <Text className="text-label font-medium text-ink-muted">
                            {t('Remove exercise')}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}

            {/* An exercise the session missed, or one removed by mistake. Above the
              edit block because it is about the CONTENT of the workout, which is
              what everything above it is too. */}
            {onAddExercise ? (
              <Pressable
                onPress={() => {
                  tap();
                  onAddExercise();
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Add an exercise to this workout')}
                style={pressedStyle}
                className="h-hit justify-center px-lg"
              >
                <Text className="text-label font-medium text-green-bright">
                  {t('+ Add an exercise')}
                </Text>
              </Pressable>
            ) : null}

            {/* WHAT THE WORKOUT IS: its name, when it started, how long it took.

              Behind one row, because history is read far more often than it is
              corrected. Every control in here is the app's own ± idiom rather than
              a native picker: there is no date picker in this codebase, a stepper
              needs no permissions and no module, and the edits people actually
              make to a finished session are small ones — a day out because it ran
              past midnight, an hour because the phone was in a bag, a duration
              that kept counting on the walk home. */}
            <Pressable
              onPress={() => {
                tap();
                setDraftTitle(workout.title);
                setEditingWorkout((open) => !open);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: editingWorkout }}
              accessibilityLabel={t('Edit the name, start and length of {title}', {
                title: workout.title,
              })}
              style={pressedStyle}
              className="h-hit justify-center px-lg"
            >
              <Text className="text-label font-medium text-green-bright">
                {editingWorkout ? t('Done editing') : t('Edit name, start and length')}
              </Text>
            </Pressable>

            {editingWorkout ? (
              <View className="px-lg pb-sm">
                <Kicker className="mb-sm">{t('Name')}</Kicker>
                <FieldWell
                  value={draftTitle}
                  placeholder={t('Workout name')}
                  onChangeText={setDraftTitle}
                  /*
                   * Committed on BLUR, not on every keystroke. Every write here
                   * recomputes the record and re-sorts the log, and doing that once
                   * per typed character would rebuild the list under the keyboard.
                   */
                  onBlur={() => onEditWorkout({ title: draftTitle })}
                  accessibilityLabel={t('Workout name')}
                />

                <View className="mt-md overflow-hidden rounded-surface border border-hairline bg-surface">
                  {/* The day is the date well's job now, at the top of the open
                      workout; what is left here is the time within it. */}
                  <StepperRow
                    label={t('Started')}
                    value={formatTimeOfDay(workout.startedAt)}
                    onDecrease={() => {
                      tap();
                      onEditWorkout({ shiftMinutes: -TIME_STEP_MINUTES });
                    }}
                    onIncrease={() => {
                      tap();
                      onEditWorkout({ shiftMinutes: TIME_STEP_MINUTES });
                    }}
                  />
                  <Separator />
                  <StepperRow
                    label={t('Took')}
                    // The end is not a third control: it IS start + length, so
                    // it moves with either stepper and is stated here.
                    hint={t('Ended at {time}', { time: formatTimeOfDay(workout.endedAt) })}
                    value={t('{minutes} min', { minutes: workout.durationMinutes })}
                    onDecrease={() => {
                      tap();
                      onEditWorkout({
                        durationMinutes: workout.durationMinutes - DURATION_LIMITS.step,
                      });
                    }}
                    onIncrease={() => {
                      tap();
                      onEditWorkout({
                        durationMinutes: workout.durationMinutes + DURATION_LIMITS.step,
                      });
                    }}
                  />
                </View>
              </View>
            ) : null}

            {/* Renumbering sits above delete because it is the one you actually
              reach for, and both are inside the open row for the same reason:
              you read what the workout was before you touch it. A workout kept
              out of the count has no number to change, so it has no row. */}
            {workout.unnumbered ? null : (
              <Pressable
                onPress={onEditNumber}
                accessibilityRole="button"
                accessibilityLabel={
                  numbered
                    ? t('Change the number of workout {number}', { number })
                    : t('Set this workout’s number')
                }
                style={pressedStyle}
                className="h-hit justify-center px-lg"
              >
                <Text className="text-label font-medium text-green-bright">
                  {numbered
                    ? inYear != null
                      ? t('Workout number: {number} · {yearNumber} in {year}', {
                          number,
                          yearNumber: inYear,
                          year,
                        })
                      : t('Workout number: {number}', { number })
                    : t('Set the workout number')}
                </Text>
              </Pressable>
            )}

            {/* Not a swipe: see the file header. 24 dp and a hairline away from
              the number above it (U20) — a thumb reaching for the renumber must
              not land on delete. The family's muted foot action,
              labelled with what it loses; the coral is kept for the confirm (U19). */}
            <View className="mt-xl">
              <Separator inset={16} />
            </View>
            <View className="px-lg pt-sm">
              <DangerFootAction
                label={t('Delete this workout')}
                accessibilityLabel={t('Delete the {title} workout', { title: workout.title })}
                onPress={onDelete}
              />
            </View>
          </View>
        </Reveal>
      ) : null}
    </View>
  );
}

/**
 * One logged set, correctable.
 *
 * ── WHY THIS IS NOT `SetRow` + `QuickAdjust` ────────────────────────────────
 *
 * They are the right shape and the wrong contract. `SetRow` is 56 dp built around
 * a ✓ that logs, a ▶ that runs a clock, and a prefill-ghost state — none of which
 * means anything about a set that happened three weeks ago, and the ✓ in
 * particular would be a control that either does nothing or un-logs history.
 * `QuickAdjust` edits a `DraftSet` and offers `Remove set` against a live session.
 *
 * So this is deliberately quieter and smaller than both: a number, a chip row, and
 * two words. It reuses the app's own weight and count steps (`weightSteps`,
 * `countStep`) so a correction nudges by exactly what a set row nudges by, and it
 * snaps nothing — `QuickAdjust`'s rule about not rounding to a grid the app has
 * never seen applies at least as strongly to a number that is already a record.
 *
 * A WARM-UP is corrected here too — the `Warm-up` switch in the correction
 * panel, so a mis-logged warm-up stops counting towards volume, records and
 * progress. The left column numbers WORKING sets (W, 1, 2),
 * as the session does — it used to count warm-ups, so a set read `2` here that
 * had been `Set 1` on the day.
 *
 * NO CONFIRMATION on a nudge, because a nudge is reversible by the opposite nudge
 * and the number is on screen while it changes. `Remove set` is not offered at all
 * on the last row of a workout: that is deleting the workout, which exists two rows
 * below and asks first.
 */
function LoggedSetRow({
  row,
  number,
  unitSystem,
  editing,
  canRemove,
  onFocusField,
  onChange,
  onRemove,
  onDone,
}: {
  row: SetHistory;
  /** The working-set number (warm-ups not counted), or null for a warm-up. */
  number: number | null;
  unitSystem: UnitSystem;
  editing: 'weight' | 'count' | null;
  canRemove: boolean;
  onFocusField: (field: 'weight' | 'count') => void;
  onChange: (patch: SetCorrection) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const weighted = row.weightKg != null;
  const steps = weightSteps(unitSystem);
  const countDelta = countStep(row.countUnit);

  const bumpWeight = (delta: number) => {
    tap();
    const current = unitSystem === 'imperial' ? kgToLb(row.weightKg ?? 0) : (row.weightKg ?? 0);
    const next = Math.max(0, Number((current + delta).toFixed(2)));
    onChange({ weightKg: unitSystem === 'imperial' ? lbToKg(next) : next });
  };

  const bumpCount = (delta: number) => {
    tap();
    onChange({ count: Math.max(0, row.count + delta) });
  };

  return (
    <View>
      <View className="flex-row items-center px-lg py-xs">
        {/* The working-set number, or W for a warm-up. */}
        <View
          accessible
          accessibilityLabel={number == null ? t('Warm-up') : t('Set {n}', { n: number })}
          className="w-[24px]"
        >
          <Text className="text-micro font-semibold uppercase tabular-nums text-ink-faint">
            {number ?? 'W'}
          </Text>
        </View>

        {/* The values are WELLS (redesign #15): a number in a well is one you
            can tap, here as on the session's set row. The open one is lit. */}
        {weighted ? (
          <ValueWell
            onPress={() => onFocusField('weight')}
            lit={editing === 'weight'}
            width={WELL_WIDTH}
            accessibilityLabel={t('Correct the weight, {weight} {unit}', {
              weight: formatWeight(row.weightKg, unitSystem, row.loadMode),
              unit: unitLabel(unitSystem, lang),
            })}
            style={{ marginLeft: 4, marginRight: 8 }}
          >
            <Text numberOfLines={1} className="text-label font-semibold tabular-nums text-ink">
              {formatWeight(row.weightKg, unitSystem, row.loadMode)}
            </Text>
            <Text numberOfLines={1} className="ml-xs text-micro uppercase text-ink-faint">
              {unitLabel(unitSystem, lang)}
            </Text>
          </ValueWell>
        ) : null}

        <ValueWell
          onPress={() => onFocusField('count')}
          lit={editing === 'count'}
          width={WELL_WIDTH}
          accessibilityLabel={t('Correct the count, {count} {unit}', {
            count: formatCount(row.count, row.countUnit),
            unit: countUnitLabel(row.countUnit, lang),
          })}
          style={weighted ? undefined : { marginLeft: 4 }}
        >
          <Text numberOfLines={1} className="text-label font-semibold tabular-nums text-ink">
            {formatCount(row.count, row.countUnit)}
          </Text>
          <Text numberOfLines={1} className="ml-xs text-micro uppercase text-ink-faint">
            {countUnitLabel(row.countUnit, lang)}
          </Text>
        </ValueWell>

        <View className="flex-1" />
        <Icon
          name={editing ? 'chevron-down' : 'chevron-right'}
          size={14}
          color={palette.inkFaint}
        />
      </View>

      {editing ? (
        <View className="mx-lg mb-sm rounded-surface bg-surface px-md py-sm">
          <View className="flex-row items-center justify-between">
            {(editing === 'weight'
              ? [-steps.coarse, -steps.fine, steps.fine, steps.coarse]
              : [-countDelta * 2, -countDelta, countDelta, countDelta * 2]
            ).map((delta) => (
              <Pressable
                key={delta}
                onPress={() => (editing === 'weight' ? bumpWeight(delta) : bumpCount(delta))}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${delta > 0 ? 'Add' : 'Subtract'} ${Math.abs(delta)}`}
                style={pressedStyle}
                className="h-hit min-w-[52px] items-center justify-center rounded-pill border border-hairline bg-surface-alt"
              >
                <Text className="text-label font-medium tabular-nums text-ink">
                  {delta < 0 ? '−' : '+'}
                  {Math.abs(Number(delta.toFixed(2)))}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Warm-up or working: a warm-up counts toward nothing. */}
          <View className="mt-sm flex-row items-center justify-between">
            <Text maxFontSizeMultiplier={1.3} className="text-label text-ink-muted">
              {t('Warm-up')}
            </Text>
            <Pressable
              onPress={() => {
                tap();
                onChange({ isWarmup: !row.isWarmup });
              }}
              hitSlop={4}
              accessibilityRole="switch"
              accessibilityState={{ checked: row.isWarmup }}
              accessibilityLabel={t('Warm-up')}
              style={pressedStyle}
              className="h-hit min-w-[72px] items-center justify-center rounded-pill border border-hairline bg-surface-alt px-md"
            >
              <Text
                className={[
                  'text-label font-semibold',
                  row.isWarmup ? 'text-green-bright' : 'text-ink',
                ].join(' ')}
              >
                {row.isWarmup ? t('Yes') : t('No')}
              </Text>
            </Pressable>
          </View>

          <View className="mt-sm flex-row items-center justify-between">
            {/* Only where it is not the last row of the workout. See the note above. */}
            {canRemove ? (
              <Pressable
                onPress={onRemove}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('Remove this set from the workout')}
                style={pressedStyle}
                className="h-hit justify-center"
              >
                <Text className="text-label font-medium text-ink-muted">{t('Remove set')}</Text>
              </Pressable>
            ) : (
              <Text className="text-label text-ink-faint">
                {t('The only set — delete the workout')}
              </Text>
            )}

            <Pressable
              onPress={onDone}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('Done correcting')}
              style={pressedStyle}
              className="h-hit justify-center"
            >
              <Text className="text-label font-semibold text-green-bright">{t('Done')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * "Move to another day" (redesign #15): a month to tap a day on, and `Move here`.
 *
 * The picked day is held here and only written on `Move here`, so browsing the
 * months moves nothing. `Move here` stays inert (ghost) on the day the workout
 * is already on and on a future day — see `canMoveToDay` for why the future is
 * refused rather than clamped.
 */
function MoveDaySheet({
  workout,
  onMove,
  onDismiss,
}: {
  workout: CompletedWorkout;
  onMove: (shiftMinutes: number) => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const today = useToday();
  const [day, setDay] = useState(() => dayKey(workout.startedAt));
  const ready = canMoveToDay(workout.startedAt, day, today);
  return (
    <Sheet title={t('Move to another day')} onDismiss={onDismiss}>
      <DayPicker value={day} onChange={setDay} latest={today} />
      <Text maxFontSizeMultiplier={1.3} className="mt-md text-label text-ink-faint">
        {t('Every set in this workout moves with it')}
      </Text>
      <View className="mt-xl">
        <PrimaryButton
          label={t('Move here')}
          variant={ready ? 'primary' : 'ghost'}
          onPress={() => {
            const shift = shiftToDay(workout.startedAt, day);
            if (ready && shift != null) onMove(shift);
          }}
        />
        <SheetCancel label={t('Cancel')} onDismiss={onDismiss} />
      </View>
    </Sheet>
  );
}

/**
 * Nothing to show — and WHICH nothing, because they are not the same.
 *
 * An empty log is the normal state of a new install and reads as an invitation. A
 * log that could not be opened is a fault, the workouts are still on disk, and the
 * worst thing the screen can do is describe it as an empty log: that is the app
 * telling somebody their training is gone when it is not. So it says what happened
 * and what to do about it — reopening the app re-reads the file, and the number of
 * workouts actually on disk is stated in Settings.
 */
function Empty({ loadFailed = false }: { loadFailed?: boolean }) {
  const t = useT();

  if (loadFailed) {
    return (
      <View className="flex-1 items-center justify-center px-xl">
        <Text className="text-title font-medium text-ink">{t("Couldn't open your log")}</Text>
        <Text className="mt-sm text-center text-body text-ink-muted">
          {t(
            'Your workouts are still on disk — this is a failure to read them, not a loss. Close the app and open it again. Settings shows how many are stored, and “Export everything” still works.',
          )}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 items-center justify-center px-xl">
      <Text className="text-title font-medium text-ink">{t('Nothing finished yet')}</Text>
      <Text className="mt-sm text-center text-body text-ink-muted">
        {t(
          'Finish a workout and it lands here — every set, with what you lifted and how long it took.',
        )}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * "12 reps total" / "4:00 total" — every set of one exercise added up.
 *
 * Null for a single set, where the total is just the set restated, and for work
 * whose counts don't add to anything meaningful. Rounds state both numbers,
 * because "12 rounds" and "36:00" are two different facts about the same session.
 */
function describeTotal(exercise: CompletedExercise, t: Translate, lang: Language): string | null {
  const { totalCount, setCount, countUnit } = exercise;
  if (setCount <= 1 || totalCount <= 0) return null;

  if (countUnit === 'seconds') return t('{what} total', { what: formatDuration(totalCount, lang) });
  if (countUnit === 'rounds') {
    return `${t('{count} rounds', { count: setCount })} · ${formatDuration(totalCount, lang)}`;
  }
  return t('{what} total', {
    what: `${totalCount} ${term('unit', countUnit === 'meters' ? 'm' : 'reps', lang)}`,
  });
}
