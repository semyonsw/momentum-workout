/**
 * THE WHOLE TRAINING CALENDAR, EVERY MONTH IN ONE SCROLL (4.1.2) — opened by
 * tapping Home's week strip.
 *
 *   ‹ Calendar                         104 days trained
 *   Mon Tue Wed Thu Fri Sat Sun                         ← pinned, Monday first
 *   November 2026                        11 workouts
 *        (✓)  2  (✓)  4 …
 *   December 2026                  9 workouts · 8 days
 *    1  (✓)  3 … (27)                                   ← ring = today
 *
 * ── WHY A SCROLL HERE, WHEN HISTORY'S CALENDAR STEPS A MONTH AT A TIME ─────
 *
 * They answer different questions. History's Calendar tab (`historyCalendar.ts`)
 * is for reading ONE month next to the workouts of the day you picked, so it
 * keeps grid and cards on one screen. The week strip on Home asks "and the weeks
 * before this one?" — a question about the shape of months in a row, which is
 * what a continuous scroll shows and labelled steps hide. So the strip opens
 * this, and History keeps its own.
 *
 * ── ORDER, RANGE, AND WHERE IT OPENS ───────────────────────────────────────
 *
 * Oldest month on top, this month last — the way a wall calendar reads, so the
 * 30th never sits above the 1st at a month's seam (`calendar.trainingMonths`
 * has the longer argument). It opens scrolled to THIS month. The first month is
 * the first one with a workout in it (`historyCalendar.firstMonth`, which also
 * ignores a workout dated in the future by a wrong clock), and nothing past this
 * month is drawn: future months are empty squares that read as "skipped". Empty
 * months in between are kept — the gaps are the point. No cap: the list is
 * virtualized, so a decade is 120 rows of which a screenful is ever built.
 *
 * ── FIXED HEIGHTS ──────────────────────────────────────────────────────────
 *
 * A month is 4, 5 or 6 weeks tall, and its height is known before it renders:
 * header + weeks × row + gap. `monthLayouts` turns that into the offsets
 * `FlatList.getItemLayout` wants, which is what lets the list open on the last
 * month without measuring every month above it — and what keeps a fling through
 * three years from jumping as rows measure themselves.
 *
 * ── WEEKS START ON MONDAY ──────────────────────────────────────────────────
 *
 * As every grid in the app (`days.weekdayIndex`, `calendar.ts` says why). There
 * is no week-start setting to respect, and inventing one for one screen would
 * make this the only grid that disagrees with the strip that opened it.
 *
 * ── A DAY ──────────────────────────────────────────────────────────────────
 *
 * Trained is the strip's own mark: a green disc with a ✓. Two workouts on one
 * day get a small count beside the ✓ so the second is not lost. A tap on a day
 * with one workout opens it in History's log (the path Home's Recent rows use);
 * a day with two asks which (`dayTap`). An untrained or future day is not a
 * button: there is nothing behind it to open.
 *
 * Still no streak (`calendar.ts`): a month states how many, nothing more.
 *
 * Pure and renderer-free; `today` is injected so the tests own the calendar.
 */

import { describeMonth, monthGrid, workoutsByDay, type CalendarMonth } from './calendar';
import type { CompletedWorkout } from './completedWorkout';
import { weekdayIndex } from './days';
import { firstMonth, monthOf, shiftMonth, type MonthCursor } from './historyCalendar';

/** Comparable month number. */
function ordinal(cursor: MonthCursor): number {
  return cursor.year * 12 + cursor.month;
}

/**
 * Every month from the first trained one to `today`'s, OLDEST FIRST, gaps
 * included. An empty log is just this month.
 */
export function calendarMonthSpan(
  workouts: readonly CompletedWorkout[],
  today: string,
): MonthCursor[] {
  const last = monthOf(today);
  const first = firstMonth(workouts, today);
  const months: MonthCursor[] = [];
  for (let cursor = first; ordinal(cursor) <= ordinal(last); cursor = shiftMonth(cursor, 1)) {
    months.push(cursor);
  }
  return months.length > 0 ? months : [last];
}

/** Blanks before the 1st in a Monday-first row: 0 when it is a Monday, 6 for a Sunday. */
export function leadingBlanks(year: number, month: number): number {
  return weekdayIndex(new Date(year, month, 1));
}

/** Rows the month needs: 4 (a 28-day February from a Monday) to 6. */
export function weeksInMonth(year: number, month: number): number {
  const days = new Date(year, month + 1, 0).getDate();
  return Math.ceil((leadingBlanks(year, month) + days) / 7);
}

/** The heights a month is built from, in dp. The screen draws exactly these. */
export interface MonthMetrics {
  /** The month's name and count line. */
  header: number;
  /** One week of day cells. */
  row: number;
  /** Space after the month, before the next one's header. */
  gap: number;
}

export const MONTH_METRICS: MonthMetrics = { header: 52, row: 48, gap: 20 };

export function monthHeight(
  year: number,
  month: number,
  metrics: MonthMetrics = MONTH_METRICS,
): number {
  return metrics.header + weeksInMonth(year, month) * metrics.row + metrics.gap;
}

export interface MonthLayout {
  length: number;
  offset: number;
  index: number;
}

/** `getItemLayout`'s answers for every month, computed once per span. */
export function monthLayouts(
  months: readonly MonthCursor[],
  metrics: MonthMetrics = MONTH_METRICS,
): MonthLayout[] {
  let offset = 0;
  return months.map((cursor, index) => {
    const length = monthHeight(cursor.year, cursor.month, metrics);
    const layout = { length, offset, index };
    offset += length;
    return layout;
  });
}

/** Each month's grid and counts, built from one shared day index. */
export function calendarMonths(
  workouts: readonly CompletedWorkout[],
  today: string,
): CalendarMonth[] {
  const byDay = workoutsByDay(workouts);
  return calendarMonthSpan(workouts, today).map((cursor) =>
    monthGrid(cursor.year, cursor.month, byDay),
  );
}

/** "9 workouts · 8 days", or "No workouts" — every month says something. */
export function monthCaption(month: CalendarMonth): string {
  return describeMonth(month) ?? 'No workouts';
}

export interface DayMark {
  trained: boolean;
  /** Workouts started that day; the cell shows it when it is 2 or more. */
  count: number;
  isToday: boolean;
  /** After today: dimmed, never a button. */
  isFuture: boolean;
}

export function dayMark(date: string, workouts: number, today: string): DayMark {
  return {
    trained: workouts > 0,
    count: workouts,
    isToday: date === today,
    isFuture: date > today,
  };
}

/** What a tap on a day does. */
export type DayTap =
  { kind: 'none' } | { kind: 'open'; workoutId: string } | { kind: 'choose'; workoutIds: string[] };

/**
 * One workout opens straight away; two or more ask which, in the order they
 * were done; none is not a tap at all.
 */
export function dayTap(workoutsThatDay: readonly Pick<CompletedWorkout, 'id'>[]): DayTap {
  if (workoutsThatDay.length === 0) return { kind: 'none' };
  if (workoutsThatDay.length === 1) return { kind: 'open', workoutId: workoutsThatDay[0].id };
  return { kind: 'choose', workoutIds: workoutsThatDay.map((w) => w.id) };
}

/** Distinct days with a workout, ever — the header's "104 days trained". */
export function daysTrained(workouts: readonly CompletedWorkout[]): number {
  return Object.keys(workoutsByDay(workouts)).length;
}
