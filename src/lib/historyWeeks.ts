/**
 * THE LOG, BY WEEK (4.1) — `This week · 2 workouts · 38 sets`, then the rows.
 *
 *   This week                       2 workouts · 38 sets
 *   ├ Pull day A  #104  [1 record]  Wed 16 Dec · 64 min · 20 sets · 7 980 kg  ›
 *   Last week              7–13 Dec · 4 workouts · 72 sets
 *   30 Nov – 6 Dec                   3 workouts · 54 sets
 *
 * ── WHY A WEEK, AND NOT THE MONTH IT USED TO BE ────────────────────────────
 *
 * Training is planned in weeks: the weekly set targets, the muscle map and the
 * sequence all count Monday to Sunday. A month header put "how is this week
 * going" four to twelve rows away from its answer and split a week in two at
 * every month seam. So the log groups the way the rest of the app counts —
 * the ISO week of the workout's LOCAL start day, Monday first (`days.weekStart`).
 * Rejected: rolling seven-day windows (a group whose edges move every morning
 * cannot be named), and keeping months with week sub-headers (two kinds of
 * header for one list).
 *
 * The heading names the two weeks people mean by name — "This week", "Last week"
 * — and dates every other one, because "3 weeks ago" makes the reader count.
 *
 * ── THE TOTALS ARE STILL FACTS ─────────────────────────────────────────────
 *
 * Each group states what is in it, and the summary strip states this week —
 * workouts, sets, volume, time. No target, no streak: `HistoryScreen`'s rule. A
 * week whose volume is partial (bodyweight work logged with no bodyweight to weigh
 * it) carries `volumeIsPartial`, and the screen drops its volume rather than print
 * a total that silently leaves half of it out.
 *
 * ── RECORDS PER WORKOUT ────────────────────────────────────────────────────
 *
 * `recordsBySession` counts the EXERCISES whose best moved in a workout —
 * `prTimeline`'s rules (strictly beaten, the first session sets the bar), not a
 * new definition. Exercises, not timeline entries: one set can move the estimated
 * max, the heaviest and the most reps at once, and "3 records" for one good set
 * of bench would be the badge inflating itself.
 *
 * Pure and renderer-free.
 */

import { historyByExerciseId, type CompletedWorkout } from './completedWorkout';
import { dayKey, shiftDay, weekStart } from './days';
import { prTimeline, type BodyweightLookup } from './records';
import { formatShortDate } from './units';
import type { ID } from '../types/models';

/** Where a week sits relative to today: the two with names, and the rest. */
export type WeekRelation = 'this' | 'last' | 'earlier';

export interface WeekTotals {
  workouts: number;
  sets: number;
  volumeKg: number;
  /** Some workout in the week undercounts its volume — see the header. */
  volumeIsPartial: boolean;
  minutes: number;
}

export interface WeekGroup extends WeekTotals {
  /** The Monday, `YYYY-MM-DD` — the group's key. */
  from: string;
  /** The Sunday. */
  to: string;
  relation: WeekRelation;
  /** Newest first, as the store keeps them. */
  items: CompletedWorkout[];
}

const EMPTY_TOTALS: WeekTotals = {
  workouts: 0,
  sets: 0,
  volumeKg: 0,
  volumeIsPartial: false,
  minutes: 0,
};

/** Totals of a run of workouts. */
export function totalsOf(workouts: readonly CompletedWorkout[]): WeekTotals {
  return workouts.reduce<WeekTotals>(
    (sum, w) => ({
      workouts: sum.workouts + 1,
      sets: sum.sets + w.setCount,
      volumeKg: sum.volumeKg + (w.totalVolumeKg > 0 ? w.totalVolumeKg : 0),
      volumeIsPartial: sum.volumeIsPartial || w.volumeIsPartial,
      minutes: sum.minutes + w.durationMinutes,
    }),
    EMPTY_TOTALS,
  );
}

function relationOf(from: string, today: string): WeekRelation {
  const current = weekStart(today);
  if (from === current) return 'this';
  if (from === shiftDay(current, -7)) return 'last';
  return 'earlier';
}

/**
 * Workouts grouped by the week they started in, newest week first.
 *
 * The input is newest-first already (the store keeps it so), and insertion order
 * is kept. A workout whose start cannot be read has no week and is skipped rather
 * than filed under 1970.
 */
export function groupByWeek(workouts: readonly CompletedWorkout[], today: string): WeekGroup[] {
  const groups = new Map<string, CompletedWorkout[]>();
  for (const workout of workouts) {
    const day = dayKey(workout.startedAt);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const from = weekStart(day);
    const bucket = groups.get(from);
    if (bucket) bucket.push(workout);
    else groups.set(from, [workout]);
  }
  return [...groups.entries()].map(([from, items]) => ({
    ...totalsOf(items),
    from,
    to: shiftDay(from, 6),
    relation: relationOf(from, today),
    items,
  }));
}

/** This week's totals — the strip at the top of the log. Zeros on a quiet week. */
export function thisWeekTotals(
  workouts: readonly CompletedWorkout[],
  today: string,
): WeekTotals & { from: string; to: string } {
  const from = weekStart(today);
  const to = shiftDay(from, 6);
  const inWeek = workouts.filter((w) => {
    const day = dayKey(w.startedAt);
    return day >= from && day <= to;
  });
  return { ...totalsOf(inWeek), from, to };
}

const SHORT_MONTH = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * "14–20 Dec", "30 Nov – 6 Dec", "29 Dec 2025 – 4 Jan 2026".
 *
 * The month once when both ends share it; the year only when the week is not in
 * the current year (`today`'s), because a log full of "2026" is noise.
 */
export function formatWeekRange(from: string, to: string, today: string): string {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const year = Number(today.slice(0, 4));
  if (fy !== ty || fy !== year) {
    return `${fd} ${SHORT_MONTH[fm - 1]} ${fy} – ${td} ${SHORT_MONTH[tm - 1]} ${ty}`;
  }
  if (fm === tm) return `${fd}–${td} ${SHORT_MONTH[tm - 1]}`;
  return `${fd} ${SHORT_MONTH[fm - 1]} – ${td} ${SHORT_MONTH[tm - 1]}`;
}

/** "2 h 02", "45 min", "0 min" — time trained, read at a glance. */
export function formatTrainedTime(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  if (whole < 60) return `${whole} min`;
  return `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, '0')}`;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * "Wed 16 Dec" — the weekday matters inside a week, so the row says it.
 *
 * With `today`, a date outside today's year carries it — "Tue 16 Dec 2025" —
 * the rule `formatWeekRange` already follows. The Log's rows sit under a week
 * heading that names the year; a list that is NOT grouped by week (an
 * exercise's past sessions, the records) has nothing else to say it, and there
 * a session from last December read exactly like this one.
 */
export function formatRowDate(iso: string, today?: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  const row = `${WEEKDAY_SHORT[date.getDay()]} ${formatShortDate(iso)}`;
  const year = today ? Number(today.slice(0, 4)) : NaN;
  return Number.isFinite(year) && date.getFullYear() !== year
    ? `${row} ${date.getFullYear()}`
    : row;
}

/** "1 record" / "3 records". */
export function recordsLabel(count: number): string {
  return count === 1 ? '1 record' : `${count} records`;
}

/**
 * How many exercises set a record in each workout, keyed by workout id. Workouts
 * that set none are absent. See the header for why exercises, not entries.
 */
export function recordsBySession(
  workouts: readonly CompletedWorkout[],
  bodyweightAtDate: BodyweightLookup = () => null,
): Record<ID, number> {
  const byExercise = historyByExerciseId(workouts);
  const counts: Record<ID, number> = {};
  for (const [exerciseId, rows] of Object.entries(byExercise)) {
    const sessions = new Set(
      prTimeline(rows, exerciseId, bodyweightAtDate).map((e) => e.sessionId),
    );
    for (const id of sessions) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}
