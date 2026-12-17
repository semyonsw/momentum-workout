/**
 * THE HOME SCREEN'S TWO NEW FACTS (4.1, direction "A · Next up").
 *
 *   This week                         2 workouts
 *   Mon Tue Wed Thu Fri Sat Sun
 *   (✓) (✓) ( ◯ ) ( ) ( ) ( ) ( )            ← ✓ trained, ring = today
 *
 *   ╭ Next up ────────────────────────────────╮
 *   │ Push day A                              │
 *   │ 6 exercises · 18 sets · last done Friday│
 *   │ Bench press               80 kg × 6     │  ← last top set
 *   │ Incline dumbbell press    30 kg × 8     │
 *   │ + 3 more · numbers are your last top set│
 *   ╰─────────────────────────────────────────╯
 *
 * ── THE WEEK STRIP ────────────────────────────────────────────────────────
 *
 * Monday-first, like every grid in the app (`lib/days.weekdayIndex`). A day is
 * TRAINED when any finished workout was performed on it, in local days — the
 * same day key History files a workout under. The count beside it is workouts,
 * not days: two sessions on one day are two workouts. No goal ("2 of 4"): the
 * app has no weekly target setting, and a denominator it invented would be a
 * goal the user never set. REJECTED: a rolling seven days ending today — the
 * strip would shift its labels daily, and "this week" is what people count in.
 *
 * ── THE NEXT-UP LINES ─────────────────────────────────────────────────────
 *
 * The first three exercises of the suggested routine, in routine order, each
 * with its last top working set (`lib/libraryList.lastTopSets` — the same number
 * the library shows, so the two screens agree). Exercises that were deleted from
 * the library are skipped, as everywhere else. "Not done yet" for one never
 * logged rather than an empty cell. Three because the artboard's card holds
 * three before the Start pill without pushing "Or pick another" off the screen.
 *
 * ── "LAST DONE FRIDAY" ────────────────────────────────────────────────────
 *
 * Within the last six days a weekday reads faster than a date ("Friday"); past
 * that the weekday is ambiguous, so it becomes `11 Dec`. Today and yesterday are
 * words. Local days throughout.
 *
 * Pure and renderer-free; `today` is injected so the tests own the calendar.
 */

import { dayKey, daysBetween, shiftDay, weekStart, weekdayLabels, weekdayNames } from './days';
import { formatTopSet, type TopSet } from './libraryList';
import { formatShortDate } from './units';
import type { Exercise, ID, Routine, UnitSystem } from '../types/models';

export interface WeekDay {
  /** `YYYY-MM-DD`. */
  day: string;
  /** "Mon". */
  label: string;
  trained: boolean;
  isToday: boolean;
}

export interface WeekStrip {
  days: WeekDay[];
  /** Finished workouts performed this week (Monday to today). */
  workouts: number;
}

/** Monday to Sunday of the week `today` falls in, with the trained days marked. */
export function weekStrip(today: string, performedAt: readonly string[]): WeekStrip {
  const monday = weekStart(today);
  const sunday = shiftDay(monday, 6);
  const keys = performedAt.map((at) => dayKey(at)).filter((key) => key >= monday && key <= sunday);
  const trained = new Set(keys);
  const labels = weekdayLabels();
  const days = labels.map((label, index) => {
    const day = shiftDay(monday, index);
    return { day, label, trained: trained.has(day), isToday: day === today };
  });
  return { days, workouts: keys.length };
}

export interface NextUpLine {
  exerciseId: ID;
  name: string;
  /** "80 kg × 6", or null when it was never logged. */
  last: string | null;
}

export interface NextUpLines {
  lines: NextUpLine[];
  /** How many more exercises the routine has past the lines shown. */
  more: number;
}

/** How many exercises the Next up card lists. */
export const NEXT_UP_LINES = 3;

/** The routine's first exercises with their last top sets — see the header. */
export function nextUpLines(
  routine: Pick<Routine, 'items'>,
  exercisesById: Readonly<Record<ID, Exercise>>,
  topSets: Readonly<Record<ID, TopSet>>,
  unitSystem: UnitSystem,
  limit: number = NEXT_UP_LINES,
): NextUpLines {
  const present = [...routine.items]
    .sort((a, b) => a.order - b.order)
    .map((item) => exercisesById[item.exerciseId])
    .filter((exercise): exercise is Exercise => exercise != null);
  const lines = present.slice(0, Math.max(0, limit)).map((exercise) => ({
    exerciseId: exercise.id,
    name: exercise.name,
    last: formatTopSet(topSets[exercise.id], exercise, unitSystem),
  }));
  return { lines, more: Math.max(0, present.length - lines.length) };
}

/** "today", "yesterday", "Friday" (within six days) or "11 Dec". Null if never. */
export function lastDoneWords(lastTrainedAt: string | null, today: string): string | null {
  if (!lastTrainedAt) return null;
  const day = dayKey(lastTrainedAt);
  const ago = daysBetween(day, today);
  if (!Number.isFinite(ago) || ago < 0) return formatShortDate(lastTrainedAt);
  if (ago === 0) return 'today';
  if (ago === 1) return 'yesterday';
  if (ago <= 6) {
    const date = new Date(lastTrainedAt);
    return weekdayNames()[(date.getDay() + 6) % 7];
  }
  return formatShortDate(lastTrainedAt);
}
