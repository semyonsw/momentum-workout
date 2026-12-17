import { describe, expect, it } from 'vitest';

import { formatLast, lastSessionRows, lastValuesForRows, setNumbers } from './sessionLast';
import type { Exercise, SetHistory } from '../types/models';

/**
 * The LAST column. The traps it guards: reading an older session than the one
 * the prefill read, numbering warm-ups as working sets, and inventing a value
 * for a row last session never had.
 */

const bench: Pick<Exercise, 'requiresWeight' | 'countUnit' | 'loadMode'> = {
  requiresWeight: true,
  countUnit: 'reps',
  loadMode: 'external',
};

function row(
  sessionId: string,
  performedAt: string,
  setIndex: number,
  weightKg: number,
  count: number,
  extra: Partial<SetHistory> = {},
): SetHistory {
  return {
    id: `${sessionId}-${setIndex}`,
    sessionId,
    exerciseId: 'ex_bench',
    performedAt,
    setIndex,
    weightKg,
    count,
    countUnit: 'reps',
    loadMode: 'external',
    isWarmup: false,
    isCompleted: true,
    ...extra,
  };
}

const OLD = '2026-12-02T10:00:00.000Z';
const LAST = '2026-12-09T10:00:00.000Z';
const history: SetHistory[] = [
  row('s1', OLD, 0, 75, 8),
  row('s2', LAST, 0, 40, 10, { isWarmup: true }),
  row('s2', LAST, 2, 80, 5),
  row('s2', LAST, 1, 80, 6),
  row('s2', LAST, 3, 80, 4, { isCompleted: false }),
  row('s3', LAST, 0, 50, 5, { exerciseId: 'ex_other' }),
];

describe('lastSessionRows', () => {
  it('reads the latest session, in set order, warm-ups apart', () => {
    const { working, warmups } = lastSessionRows(history, 'ex_bench');
    expect(working.map((s) => s.count)).toEqual([6, 5]);
    expect(warmups.map((s) => s.weightKg)).toEqual([40]);
  });
  it('is empty for an exercise never done', () => {
    expect(lastSessionRows(history, 'ex_new')).toEqual({ working: [], warmups: [] });
  });
});

describe('lastValuesForRows', () => {
  it('lines warm-ups up with warm-ups and working sets with working sets', () => {
    const values = lastValuesForRows(history, 'ex_bench', [
      { isWarmup: true },
      { isWarmup: false },
      { isWarmup: false },
      { isWarmup: false },
    ]);
    expect(values).toEqual([
      { weightKg: 40, count: 10 },
      { weightKg: 80, count: 6 },
      { weightKg: 80, count: 5 },
      null,
    ]);
  });
});

describe('formatLast', () => {
  it('prints weight × reps without units, and a dash for nothing', () => {
    expect(formatLast({ weightKg: 80, count: 6 }, bench, 'metric')).toBe('80 × 6');
    expect(formatLast(null, bench, 'metric')).toBe('—');
  });
  it('prints the count alone with no weight, and a hold as a clock', () => {
    const pull = { ...bench, requiresWeight: false, loadMode: 'none' as const };
    expect(formatLast({ weightKg: null, count: 12 }, pull, 'metric')).toBe('12');
    const plank = { ...pull, countUnit: 'seconds' as const };
    expect(formatLast({ weightKg: null, count: 60 }, plank, 'metric')).toBe('1:00');
  });
  it('keeps the belt sign on added weight', () => {
    const dips = { ...bench, loadMode: 'added_bodyweight' as const };
    expect(formatLast({ weightKg: 20, count: 8 }, dips, 'metric')).toBe('+20 × 8');
  });
});

describe('setNumbers', () => {
  it('reads as a sentence with the weight unit', () => {
    expect(setNumbers({ weightKg: 80, count: 6 }, bench, 'metric')).toBe('80 kg × 6');
  });
});
