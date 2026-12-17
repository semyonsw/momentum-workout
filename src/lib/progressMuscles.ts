/**
 * SETS TO GO (4.1) — the muscle map's list, `Push 31 of 40 sets · 9 to go`.
 *
 *   Sets to go                              this week
 *   Push    31 of 40 sets · 9 to go   ━━━━━━━━━━━━━━━━──────
 *     Chest 14 sets                                       ✓  ← selectable rows
 *     Shoulders 9.5 sets
 *   Legs    22 sets · no target set
 *
 * ── THE TARGET IS THE CLUSTER'S, AND STAYS THERE ───────────────────────────
 *
 * The weekly targets the user typed (Settings → weekly targets) are per CLUSTER
 * and were typed against the primary-only count — `muscleVolume.ts` has the
 * argument. The 4.1 design draws "Chest 12 of 16 sets" per muscle, but there is
 * no per-muscle target anywhere in the data, and inventing one (a cluster target
 * split evenly, say) would put a number on screen the user never chose. So the
 * "of N · M to go" line sits on the cluster, the only place a target exists, and
 * each muscle under it states its own count. Rejected: per-muscle targets (new
 * data; out of scope), and the cluster target beside the muscle number (a sum
 * that does not add up, since secondaries count half).
 *
 * ── THE FOUR-WEEK VIEW IS AN AVERAGE A WEEK ─────────────────────────────────
 *
 * A weekly target compared with four weeks' total would be met four times over.
 * `averageMuscleVolume` divides by the weeks, empty ones included, and rounds to
 * one decimal — the map's own `formatSets` already prints halves.
 *
 * Pure and renderer-free.
 */

import type { CompletedWorkout } from './completedWorkout';
import { shiftDay, weekStart } from './days';
import { MUSCLE_GROUPS } from './muscles';
import { formatSets, muscleVolume, type MuscleVolume } from './muscleVolume';
import type { Exercise, ID, MuscleCluster, MuscleGroup } from '../types/models';

export interface SetsToGo {
  sets: number;
  /** Null when the user set no target for this cluster. */
  target: number | null;
  /** Sets still to do; 0 once met. Null without a target. */
  left: number | null;
  /** The target is met (or passed). False without a target. */
  done: boolean;
  /** Share of the target done, 0–1, for the bar. 0 without a target. */
  fraction: number;
}

export function setsToGo(sets: number, target: number | undefined | null): SetsToGo {
  if (target == null || !(target > 0)) {
    return { sets, target: null, left: null, done: false, fraction: 0 };
  }
  const left = Math.max(0, Math.round((target - sets) * 10) / 10);
  return { sets, target, left, done: left === 0, fraction: Math.min(1, sets / target) };
}

/**
 * "31 of 40 sets · 9 to go" / "40 of 40 sets · Done" / "22 sets · no target set".
 * The name goes in front at the call site, where it is a separate Text.
 */
export function describeSetsToGo(value: SetsToGo): string {
  const sets = formatSets(value.sets);
  if (value.target == null || value.left == null) {
    return `${sets} ${value.sets === 1 ? 'set' : 'sets'} · no target set`;
  }
  const head = `${sets} of ${formatSets(value.target)} sets`;
  return value.done ? `${head} · Done` : `${head} · ${formatSets(value.left)} to go`;
}

/** One decimal, so an average reads as `9.3`, not `9.333333`. */
function oneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * The average week over the `weeks` weeks ending with the one holding `day` —
 * every muscle and cluster divided by `weeks`, empty weeks included.
 */
export function averageMuscleVolume(params: {
  workouts: readonly CompletedWorkout[];
  exercisesById: Record<ID, Pick<Exercise, 'muscleGroups'>>;
  day: string;
  weeks: number;
}): MuscleVolume {
  const weeks = Math.max(1, Math.floor(params.weeks));
  const last = weekStart(params.day);
  const each = Array.from({ length: weeks }, (_, i) =>
    muscleVolume({
      workouts: params.workouts,
      exercisesById: params.exercisesById,
      day: shiftDay(last, -7 * i),
    }),
  );
  const muscles = Object.fromEntries(
    MUSCLE_GROUPS.map((m) => [m, oneDecimal(each.reduce((s, v) => s + v.muscles[m], 0) / weeks)]),
  ) as Record<MuscleGroup, number>;
  const clusterKeys = Object.keys(each[0].clusters) as MuscleCluster[];
  const clusters = Object.fromEntries(
    clusterKeys.map((c) => [c, oneDecimal(each.reduce((s, v) => s + v.clusters[c], 0) / weeks)]),
  ) as Record<MuscleCluster, number>;
  return {
    week: { from: shiftDay(last, -7 * (weeks - 1)), to: shiftDay(last, 6) },
    muscles,
    clusters,
    unfiled: oneDecimal(each.reduce((s, v) => s + v.unfiled, 0) / weeks),
    totalSets: oneDecimal(each.reduce((s, v) => s + v.totalSets, 0) / weeks),
  };
}
