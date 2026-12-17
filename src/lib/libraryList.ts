/**
 * THE EXERCISE LIBRARY AS A FILTERED LIST (4.1) — what the chips select, and
 * what each row says on its right.
 *
 *   ( ✓ All ) ( Push ) ( Pull ) ( Legs ) ( Core ) ( Cardio ) ( Skill )
 *   Bench press              Chest · Weight & reps        80 kg × 6  ›
 *   Plank                    Core · Time                       1:00  ›
 *
 * ── CHIPS, NOT A TREE ─────────────────────────────────────────────────────
 *
 * 4.0 was a two-level disclosure tree (cluster ⌄ → muscle ⌄ → movements): five
 * collapsed rows, and every exercise two taps deep behind chevrons. The family
 * design shows the list itself with a row of filter chips above it — selected is
 * a fill and a ✓, never a colour — so "what have I got for push day" is one tap
 * on `Push` and the answer is already on screen. A selected cluster lists its
 * muscle groups as sections, each starting with `Add exercise to <muscle>` — the
 * row that files a new exercise without picking the muscle twice, which is the
 * thing the tree existed for and the reason it survives. `All` lists the whole
 * library by cluster, without the add rows (fifteen of them would be the list).
 *
 * The chip lives in the shell's `expanded` set (the 4.0 tree's open keys), so it
 * survives a trip to the create screen and back exactly as an open group did:
 * `filterFromExpanded` reads it, `togglesToSelect` says which keys to flip.
 * REJECTED: a new prop for it — the shell is another screen's file, and the set
 * already is "where the user was in the library".
 *
 * ── THE NUMBER ON THE RIGHT ───────────────────────────────────────────────
 *
 * The last session's top working set — `80 kg × 6` — because the question in
 * front of a library is "what did I do on this last time", and a list of names
 * answers it only by opening each one. The heaviest working set of the latest
 * session that has one (heaviest, then most reps); warm-ups never count, the
 * same rule every derived number follows (`completedWorkout.ts`). Unweighted
 * work states its count in its own unit. Nothing logged → `null`, which the row
 * says as "Not done yet" rather than a dash.
 *
 * Pure and renderer-free.
 */

import type { CompletedWorkout } from './completedWorkout';
import { t } from './i18n';
import { CLUSTERS, muscleLabel, primaryMuscle } from './muscles';
import { formatClock, formatWeight, unitLabel } from './units';
import type { Exercise, ID, MuscleCluster, UnitSystem } from '../types/models';

export type LibraryFilter = 'all' | MuscleCluster;

/** The disclosure key 4.0's tree used for a cluster — kept so the set means the same. */
export const filterKey = (cluster: MuscleCluster): string => `cluster:${cluster}`;

/** The selected chip: the first cluster whose key is in the set, else `All`. */
export function filterFromExpanded(expanded: ReadonlySet<string>): LibraryFilter {
  return CLUSTERS.find((cluster) => expanded.has(filterKey(cluster))) ?? 'all';
}

/**
 * The keys to toggle so that exactly `next` is selected: every other cluster key
 * off, `next`'s on. Muscle keys from 4.0 are left alone — they mean nothing now
 * and touching them would only re-render the shell.
 */
export function togglesToSelect(expanded: ReadonlySet<string>, next: LibraryFilter): string[] {
  const off = CLUSTERS.filter(
    (cluster) => cluster !== next && expanded.has(filterKey(cluster)),
  ).map(filterKey);
  const on = next !== 'all' && !expanded.has(filterKey(next)) ? [filterKey(next)] : [];
  return [...off, ...on];
}

export interface TopSet {
  weightKg: number | null;
  count: number;
}

/** Every exercise's last top working set. `workouts` newest first, as the store holds them. */
export function lastTopSets(workouts: readonly CompletedWorkout[]): Record<ID, TopSet> {
  const out: Record<ID, TopSet> = {};
  for (const workout of workouts) {
    const best: Record<ID, TopSet> = {};
    for (const row of workout.sets) {
      if (row.isWarmup || !row.isCompleted || out[row.exerciseId]) continue;
      const held = best[row.exerciseId];
      const weight = row.weightKg ?? -Infinity;
      const heldWeight = held?.weightKg ?? -Infinity;
      if (!held || weight > heldWeight || (weight === heldWeight && row.count > held.count)) {
        best[row.exerciseId] = { weightKg: row.weightKg, count: row.count };
      }
    }
    Object.assign(out, best);
  }
  return out;
}

/** `80 kg × 6`, `+15 kg × 8`, `10 reps`, `1:00`, `400 m`, or null when never done. */
export function formatTopSet(
  top: TopSet | undefined,
  exercise: Pick<Exercise, 'requiresWeight' | 'countUnit' | 'loadMode'>,
  unitSystem: UnitSystem,
): string | null {
  if (!top) return null;
  const count = formatCountWords(top.count, exercise.countUnit);
  if (!exercise.requiresWeight || top.weightKg == null) return count;
  const weight = `${formatWeight(top.weightKg, unitSystem, exercise.loadMode)} ${unitLabel(unitSystem)}`;
  return exercise.countUnit === 'reps' ? `${weight} × ${top.count}` : `${weight} × ${count}`;
}

function formatCountWords(count: number, countUnit: Exercise['countUnit']): string {
  if (countUnit === 'seconds' || countUnit === 'rounds') return formatClock(count);
  if (countUnit === 'meters') return `${count} m`;
  return count === 1 ? t('1 rep', 'en') : t('{count} reps', 'en', { count });
}

/**
 * The row's second line, in plain words: `Chest · Dip belt`, or the muscle and
 * what you log (`Chest · Weight & reps`, `Core · Time`) when no equipment is set.
 * The same words the create screen's `Type` uses, so the two screens agree.
 */
export function exerciseMeta(exercise: Exercise): string {
  const muscle = primaryMuscle(exercise);
  const what = exercise.equipment?.trim() || shapeWords(exercise);
  return [muscle ? muscleLabel(muscle) : null, what].filter(Boolean).join(' · ');
}

function shapeWords(exercise: Exercise): string {
  if (exercise.requiresWeight) {
    if (exercise.loadMode === 'added_bodyweight') return t('Bodyweight + weight', 'en');
    if (exercise.loadMode === 'assisted') return t('Assisted', 'en');
    return t('Weight & reps', 'en');
  }
  switch (exercise.countUnit) {
    case 'seconds':
      return t('Time', 'en');
    case 'meters':
      return t('Distance', 'en');
    case 'rounds':
      return t('Rounds', 'en');
    default:
      return t('Reps only', 'en');
  }
}
