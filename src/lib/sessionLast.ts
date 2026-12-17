/**
 * THE LAST COLUMN — what each row of today's card did last session.
 *
 *   SET  LAST      KG   REPS
 *    W   40 × 10   40    10     ← last session's first warm-up
 *    1   80 × 6    80     7     ← last session's first working set
 *    5   —         80     5     ← a row last session did not have
 *
 * The wells are already PREFILLED from last session (`buildDraftEntry`), so the
 * column is not there to make logging faster — that is still one tap on `Log`.
 * It is there so a number the user has changed still shows what it was changed
 * FROM: "80 × 7 against 80 × 6 last time" is the whole of progressive overload,
 * and once the well is edited nothing else on the screen remembers the 6.
 *
 * ── THE ROWS LINE UP THE WAY THE PREFILL LINES THEM UP ──────────────────────
 *
 * Working rows take last session's working sets by position, and warm-up rows
 * take its warm-ups by position — the same two lists, read the same way, as
 * `draft.ts` reads them to fill the wells. One difference, on purpose: a row
 * BEYOND what last session did shows `—`, where the prefill copies the last set
 * down. The prefill needs a number to offer; this column is a record, and a
 * record of a set that never happened is the one thing it must not invent.
 *
 * Rejected: parsing `lastSessionShort` ("+40 kg · 4 4") back into rows — it is a
 * display string with drop sets folded in — and storing the values on each
 * draft set, which would change the persisted session's shape for a read-only
 * column the history can answer.
 *
 * Pure and renderer-free: the screen hands in the exercise's history rows.
 */

import type { DraftSet } from './draft';
import type { Exercise, ID, SetHistory, UnitSystem } from '../types/models';
import { formatCount, formatWeight, unitLabel } from './units';

export interface LastValue {
  weightKg: number | null;
  count: number;
}

/** Last session's completed sets for one exercise: working and warm-up, each in set order. */
export function lastSessionRows(
  history: readonly SetHistory[],
  exerciseId: ID,
): { working: SetHistory[]; warmups: SetHistory[] } {
  const done = history.filter((s) => s.exerciseId === exerciseId && s.isCompleted);
  const working = done.filter((s) => !s.isWarmup);
  if (working.length === 0) return { working: [], warmups: [] };

  /* The session is the one the prefill reads: the latest with a working set. */
  const latestAt = working.reduce(
    (max, s) => (Date.parse(s.performedAt) > Date.parse(max) ? s.performedAt : max),
    working[0].performedAt,
  );
  const bySet = (a: SetHistory, b: SetHistory) => a.setIndex - b.setIndex;
  const sessionId = working.find((s) => s.performedAt === latestAt)?.sessionId;
  return {
    working: working.filter((s) => s.performedAt === latestAt).sort(bySet),
    warmups: done.filter((s) => s.isWarmup && s.sessionId === sessionId).sort(bySet),
  };
}

/** One LAST value per row of `sets`, or null where last session had no such set. */
export function lastValuesForRows(
  history: readonly SetHistory[],
  exerciseId: ID,
  sets: readonly Pick<DraftSet, 'isWarmup'>[],
): (LastValue | null)[] {
  const { working, warmups } = lastSessionRows(history, exerciseId);
  let w = 0;
  let k = 0;
  return sets.map((set) => {
    const source = set.isWarmup ? warmups[w++] : working[k++];
    return source ? { weightKg: source.weightKg, count: source.count } : null;
  });
}

/**
 * `80 × 6`, `+40 × 4`, `12` (no weight), `1:00` (a hold), or `—`. No unit: the
 * column headers say kg and reps, and a unit on every row is the noise the
 * 4.1 table exists to remove.
 */
export function formatLast(
  value: LastValue | null,
  exercise: Pick<Exercise, 'requiresWeight' | 'countUnit' | 'loadMode'>,
  unitSystem: UnitSystem,
): string {
  if (!value) return '—';
  const count = formatCount(value.count, exercise.countUnit);
  if (!exercise.requiresWeight) return count;
  return `${formatWeight(value.weightKg, unitSystem, exercise.loadMode)} × ${count}`;
}

/**
 * `80 kg × 6` — one set's numbers as a sentence, for the places that are not a
 * table: the rest bar's `Next: set 3 · 80 kg × 6`, focus mode's `Last time:` and
 * the next-set card. Reps carry no unit (`× 6` already says reps); a hold or a
 * distance does.
 */
export function setNumbers(
  value: LastValue,
  exercise: Pick<Exercise, 'requiresWeight' | 'countUnit' | 'loadMode'>,
  unitSystem: UnitSystem,
): string {
  const count = formatCount(value.count, exercise.countUnit);
  const counted = exercise.countUnit === 'meters' ? `${count} m` : count;
  if (!exercise.requiresWeight) return counted;
  const weight = `${formatWeight(value.weightKg, unitSystem, exercise.loadMode)} ${unitLabel(unitSystem)}`;
  return `${weight} × ${counted}`;
}
