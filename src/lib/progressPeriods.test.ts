import { describe, expect, it } from 'vitest';

import {
  PROGRESS_PERIODS,
  comparePeriods,
  describeComparison,
  periodLabel,
  periodWindow,
  pointsIn,
  reducePoints,
  weeklyTotals,
} from './progressPeriods';
import type { TrendPoint } from './trends';

/**
 * The period comparison: which days are "this period" and "the one before", how
 * each metric becomes one number, and the plain sentence — including the two
 * cases that must not invent a change (nothing before; equal as printed).
 */

const TODAY = '2026-12-16';

function at(day: string, value: number): TrendPoint {
  const [y, m, d] = day.split('-').map(Number);
  return { at: new Date(y, m - 1, d, 18).toISOString(), value };
}

const kg = (v: number) => `${Number(v.toFixed(1))} kg`;

describe('periodWindow', () => {
  it('is the last N days including today, and the N days before that', () => {
    expect(periodWindow('w4', TODAY)).toEqual({
      from: '2026-11-19',
      to: '2026-12-16',
      prevFrom: '2026-10-22',
      prevTo: '2026-11-18',
    });
  });

  it('labels the periods in words', () => {
    expect(PROGRESS_PERIODS.map((p) => p.label)).toEqual(['4 weeks', '12 weeks', 'Year']);
    expect(periodLabel('w12')).toBe('12 weeks');
  });
});

describe('reducePoints', () => {
  const pts = [at('2026-12-01', 80), at('2026-12-08', 82.5), at('2026-12-15', 81)];
  it('takes the best, the latest or the mean', () => {
    expect(reducePoints(pts, 'max', 28)).toBe(82.5);
    expect(reducePoints(pts, 'latest', 28)).toBe(81);
    expect(reducePoints(pts, 'mean', 28)).toBeCloseTo(81.17, 1);
  });
  it('spreads a total over the weeks, empty weeks included', () => {
    expect(reducePoints([at('2026-12-01', 1), at('2026-12-02', 1)], 'perWeek', 28)).toBe(0.5);
  });
  it('is null on an empty span', () => {
    expect(reducePoints([], 'max', 28)).toBeNull();
  });
});

describe('comparePeriods + describeComparison', () => {
  it('compares a best with the best of the period before', () => {
    const pts = [at('2026-11-01', 80), at('2026-12-14', 82.5)];
    const cmp = comparePeriods(pts, 'w4', TODAY, 'max');
    expect(cmp).toEqual({ current: 82.5, previous: 80 });
    expect(describeComparison(cmp!, 'w4', kg)).toBe('Up 2.5 kg on the 4 weeks before (80 kg)');
  });

  it('says down, and can say it as a percentage', () => {
    const cmp = { current: 90, previous: 100 };
    expect(describeComparison(cmp, 'w12', kg)).toBe('Down 10 kg on the 12 weeks before (100 kg)');
    expect(describeComparison(cmp, 'year', kg, true)).toBe('Down 10% on the year before (100 kg)');
  });

  it('calls equal-as-printed the same, never "Up 0"', () => {
    expect(describeComparison({ current: 80.02, previous: 80 }, 'w4', kg)).toBe(
      'Same as the 4 weeks before (80 kg)',
    );
  });

  it('says when there is nothing to compare with', () => {
    const cmp = comparePeriods([at('2026-12-10', 80)], 'w4', TODAY, 'max');
    expect(describeComparison(cmp!, 'w4', kg)).toBe(
      'Nothing in the 4 weeks before to compare with',
    );
  });

  it('is null when the period itself is empty', () => {
    expect(comparePeriods([at('2026-01-01', 80)], 'w4', TODAY, 'max')).toBeNull();
  });
});

describe('weeklyTotals', () => {
  it('sums each ISO week in the window and keeps the empty ones as zero', () => {
    const pts = [at('2026-12-01', 1), at('2026-12-03', 1), at('2026-12-15', 1)];
    const weeks = weeklyTotals(pts, '2026-11-30', '2026-12-16');
    expect(weeks.map((w) => w.value)).toEqual([2, 0, 1]);
  });

  it('drops points outside the window', () => {
    expect(pointsIn([at('2026-01-01', 5)], '2026-12-01', '2026-12-16')).toEqual([]);
  });
});
