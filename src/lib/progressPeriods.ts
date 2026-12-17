/**
 * THE PERIOD A PROGRESS CHART IS READ THROUGH, and the one plain line under it:
 * `Up 2.5 kg on the 4 weeks before (80 kg)`.
 *
 *   [ 4 weeks ][ 12 weeks ][ Year ]        ← three periods, words not "4w"
 *   82.5 kg × 5
 *   Up 2.5 kg on the 4 weeks before (80 kg)
 *
 * ── WHY A PERIOD NOW, WHEN THE GRAPHS HAD NONE ─────────────────────────────
 *
 * `lib/trends.ts` kept the session charts windowless so a plateau could not be
 * cropped out of view. The 4.1 Progress view asks a different question — "am I
 * doing better than I was" — and that question has a "than when" in it. So the
 * chart shows a period and the sentence under it compares that period with the
 * one of equal length right before it. The whole line is still one tap away on
 * `Year`, and the per-exercise screen keeps every session.
 *
 * ── HOW EACH METRIC BECOMES ONE NUMBER (`PeriodReduce`) ────────────────────
 *
 *   max      the best value in the period — a best set is a best, not an average
 *   latest   the last reading — body weight now, not the mean of the month
 *   mean     the average per point — reps per workout
 *   perWeek  the total spread over the period's weeks — volume a week, workouts
 *            a week. Empty weeks count: a week off is part of the average.
 *
 * Rejected: a fitted slope (a claim about the future; this screen reports the
 * past) and a percentage everywhere (`+3%` of a body weight is a number nobody
 * reads; the unit is what people check). Percent is opt-in, for volume.
 *
 * ── WHEN THERE IS NOTHING TO COMPARE WITH ──────────────────────────────────
 *
 * The period before may be empty — a new log, a long break. Then the line says
 * so instead of inventing a "+100%". Equal as PRINTED is "Same as": 80.02 against
 * 80 is the same 80 kg on screen, and "Up 0 kg" would be the line arguing with
 * its own numbers.
 *
 * Pure and renderer-free.
 */

import { dayKey, parseDay, shiftDay, weekStart } from './days';
import type { TrendPoint } from './trends';

export type ProgressPeriod = 'w4' | 'w12' | 'year';

export const PROGRESS_PERIODS: readonly {
  value: ProgressPeriod;
  label: string;
  days: number;
  /** How the period before is named in the comparison line. */
  before: string;
}[] = [
  { value: 'w4', label: '4 weeks', days: 28, before: 'the 4 weeks before' },
  { value: 'w12', label: '12 weeks', days: 84, before: 'the 12 weeks before' },
  { value: 'year', label: 'Year', days: 364, before: 'the year before' },
];

export type PeriodReduce = 'max' | 'latest' | 'mean' | 'perWeek';

function periodOf(period: ProgressPeriod) {
  return PROGRESS_PERIODS.find((p) => p.value === period) ?? PROGRESS_PERIODS[0];
}

/** The window, as local day keys: `[from, to]` and the equal span before it. */
export function periodWindow(
  period: ProgressPeriod,
  today: string,
): { from: string; to: string; prevFrom: string; prevTo: string } {
  const { days } = periodOf(period);
  const from = shiftDay(today, -(days - 1));
  return { from, to: today, prevFrom: shiftDay(from, -days), prevTo: shiftDay(from, -1) };
}

/** Points whose local day falls in `[from, to]`, order kept. */
export function pointsIn(points: readonly TrendPoint[], from: string, to: string): TrendPoint[] {
  return points.filter((p) => {
    const day = dayKey(p.at);
    return day >= from && day <= to;
  });
}

/** One number for a span of points — see the header. Null when the span is empty. */
export function reducePoints(
  points: readonly TrendPoint[],
  reduce: PeriodReduce,
  days: number,
): number | null {
  if (reduce === 'perWeek') {
    const total = points.reduce((sum, p) => sum + p.value, 0);
    return points.length === 0 ? null : total / (days / 7);
  }
  if (points.length === 0) return null;
  if (reduce === 'max') return Math.max(...points.map((p) => p.value));
  if (reduce === 'latest') return points[points.length - 1].value;
  return points.reduce((sum, p) => sum + p.value, 0) / points.length;
}

export interface PeriodComparison {
  current: number;
  /** Null when the period before had nothing in it. */
  previous: number | null;
}

/** This period against the one before it. Null when this period is empty. */
export function comparePeriods(
  points: readonly TrendPoint[],
  period: ProgressPeriod,
  today: string,
  reduce: PeriodReduce,
): PeriodComparison | null {
  const { days } = periodOf(period);
  const w = periodWindow(period, today);
  const current = reducePoints(pointsIn(points, w.from, w.to), reduce, days);
  if (current == null) return null;
  return { current, previous: reducePoints(pointsIn(points, w.prevFrom, w.prevTo), reduce, days) };
}

/**
 * "Up 2.5 kg on the 4 weeks before (80 kg)" / "Down 0.6 kg on …" /
 * "Same as the 12 weeks before (3.3 a week)" / "Nothing in the year before to
 * compare with". `format` prints a value with its unit; `percent` states the
 * change as a percentage of the period before instead.
 */
export function describeComparison(
  comparison: PeriodComparison,
  period: ProgressPeriod,
  format: (value: number) => string,
  percent = false,
): string {
  const { before } = periodOf(period);
  const { current, previous } = comparison;
  if (previous == null) return `Nothing in ${before} to compare with`;
  const was = format(previous);
  if (format(current) === was) return `Same as ${before} (${was})`;
  const direction = current > previous ? 'Up' : 'Down';
  const amount =
    percent && previous !== 0
      ? `${Math.abs(Math.round(((current - previous) / previous) * 100))}%`
      : format(Math.abs(current - previous));
  return `${direction} ${amount} on ${before} (${was})`;
}

/** Local noon on a day key, as ISO — a stable instant for a week's point. */
function noonOf(day: string): string {
  const date = parseDay(day) ?? new Date(0);
  date.setHours(12, 0, 0, 0);
  return date.toISOString();
}

/**
 * One point per ISO week from the week holding `from` to the week holding `to`,
 * each the SUM of the points in it — volume a week, or workouts a week when every
 * point is worth 1. Empty weeks are zeros: a week off is a fact on this chart.
 */
export function weeklyTotals(
  points: readonly TrendPoint[],
  from: string,
  to: string,
): TrendPoint[] {
  const sums = new Map<string, number>();
  for (const p of pointsIn(points, from, to)) {
    const week = weekStart(dayKey(p.at));
    sums.set(week, (sums.get(week) ?? 0) + p.value);
  }
  const out: TrendPoint[] = [];
  for (let week = weekStart(from); week <= to; week = shiftDay(week, 7)) {
    out.push({ at: noonOf(week), value: sums.get(week) ?? 0 });
  }
  return out;
}

/** The period's own label ("4 weeks"), for chips and spoken text. */
export function periodLabel(period: ProgressPeriod): string {
  return periodOf(period).label;
}
