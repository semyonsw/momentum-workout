/**
 * THE CALENDAR, ONE MONTH AT A TIME (4.1).
 *
 *   This month 9 workouts · Days trained 104
 *   December 2026                     [ ‹ November ]
 *   Mon Tue Wed Thu Fri Sat Sun
 *        1✓  2   3✓ …  14●  16○       ← trained = filled + ✓, today = outlined
 *   Monday 14 December
 *   ╭ Push day A  [2 records]  17:05 · 58 min · 18 sets  › ╮
 *
 * ── WHY ONE MONTH, NOT THE SCROLL OF EVERY MONTH IT WAS ────────────────────
 *
 * The 4.0 calendar stacked every month since the first workout, oldest on top,
 * and opened scrolled to the bottom. It answered "how often" with a long scroll
 * and put the day's preview wherever that month happened to be. One month with
 * labelled buttons either side ("‹ November", "January ›") keeps the grid, the
 * legend and the selected day's card on one screen. Gaps stay visible: every
 * month is reachable, empty ones included, from the first trained month to this.
 * Rejected: icon-only ‹ › (the design's rule: every button says what it does),
 * and a swipe (a gesture you have to be told about).
 *
 * The month opens on the latest trained day in it, so the card under the grid is
 * never empty when there is something to show.
 *
 * Still no streak: `lib/calendar.ts` has why a calendar is a fact and a streak is
 * not. The strip states counts — this month's workouts, all-time days trained.
 *
 * Pure and renderer-free.
 */

import { workoutsByDay } from './calendar';
import type { CompletedWorkout } from './completedWorkout';
import { dayKey, formatMonth, MONTH_NAMES } from './days';

export interface MonthCursor {
  year: number;
  /** 0-based. */
  month: number;
}

/** The month `delta` months from `cursor`. */
export function shiftMonth(cursor: MonthCursor, delta: number): MonthCursor {
  const date = new Date(cursor.year, cursor.month + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

/** Comparable month number. */
function ordinal(cursor: MonthCursor): number {
  return cursor.year * 12 + cursor.month;
}

/** The month a day key falls in. */
export function monthOf(day: string): MonthCursor {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 };
}

/**
 * The earliest month the buttons may reach: the first trained month, or this
 * month on an empty log.
 */
export function firstMonth(workouts: readonly CompletedWorkout[], today: string): MonthCursor {
  let earliest = today;
  for (const workout of workouts) {
    const day = dayKey(workout.startedAt);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day < earliest) earliest = day;
  }
  return monthOf(earliest);
}

/** Whether a step from `cursor` stays within `[first, last]`. */
export function canStep(
  cursor: MonthCursor,
  delta: number,
  first: MonthCursor,
  last: MonthCursor,
): boolean {
  const next = ordinal(shiftMonth(cursor, delta));
  return next >= ordinal(first) && next <= ordinal(last);
}

/**
 * A month button's label: the month's name, with its year when it is not the
 * shown month's year — "November", "December 2025".
 */
export function monthButtonLabel(target: MonthCursor, shown: MonthCursor): string {
  return target.year === shown.year
    ? MONTH_NAMES[target.month]
    : formatMonth(target.year, target.month);
}

/** The latest trained day in the month, on or before `today`; null if none. */
export function latestTrainedDay(
  workouts: readonly CompletedWorkout[],
  cursor: MonthCursor,
  today: string,
): string | null {
  const prefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-`;
  let latest: string | null = null;
  for (const day of Object.keys(workoutsByDay(workouts))) {
    if (day.startsWith(prefix) && day <= today && (latest == null || day > latest)) latest = day;
  }
  return latest;
}

export interface CalendarSummary {
  /** Workouts started in `today`'s month. */
  thisMonth: number;
  /** Distinct days with a workout, ever. */
  daysTrained: number;
}

export function calendarSummary(
  workouts: readonly CompletedWorkout[],
  today: string,
): CalendarSummary {
  const byDay = workoutsByDay(workouts);
  const prefix = today.slice(0, 8);
  let thisMonth = 0;
  for (const [day, count] of Object.entries(byDay)) {
    if (day.startsWith(prefix)) thisMonth += count;
  }
  return { thisMonth, daysTrained: Object.keys(byDay).length };
}

const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Monday 14 December" — the selected day's heading. */
export function formatDayHeading(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (!Number.isFinite(date.getTime())) return day;
  return `${WEEKDAY_LONG[date.getDay()]} ${d} ${MONTH_NAMES[m - 1]}`;
}
