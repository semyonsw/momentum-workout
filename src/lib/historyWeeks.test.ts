import { describe, expect, it } from 'vitest';

import type { CompletedWorkout } from './completedWorkout';
import {
  formatRowDate,
  formatTrainedTime,
  formatWeekRange,
  groupByWeek,
  recordsBySession,
  recordsLabel,
  thisWeekTotals,
  totalsOf,
} from './historyWeeks';
import type { SetHistory } from '../types/models';

/**
 * The log by week: which week a workout lands in (the LOCAL Monday-to-Sunday
 * week, as every other week in the app), what the group says about itself, and
 * the per-workout record count behind the badge.
 */

const TODAY = '2026-12-16'; // a Wednesday

function row(sessionId: string, at: Date, weightKg: number, count: number, index = 0): SetHistory {
  return {
    id: `${sessionId}-${index}`,
    sessionId,
    exerciseId: 'bench',
    performedAt: at.toISOString(),
    setIndex: index,
    weightKg,
    count,
    countUnit: 'reps',
    loadMode: 'external',
    isWarmup: false,
    isCompleted: true,
  };
}

function workout(
  id: string,
  at: Date,
  extra: Partial<CompletedWorkout> = {},
  sets: SetHistory[] = [],
): CompletedWorkout {
  return {
    id,
    title: id,
    startedAt: at.toISOString(),
    endedAt: at.toISOString(),
    durationMinutes: 60,
    setCount: 10,
    totalVolumeKg: 1000,
    volumeIsPartial: false,
    exercises: [],
    sets,
    ...extra,
  };
}

describe('groupByWeek', () => {
  const log = [
    workout('wed', new Date(2026, 11, 16, 18)),
    workout('mon', new Date(2026, 11, 14, 7)),
    workout('sun', new Date(2026, 11, 13, 23, 30)),
    workout('old', new Date(2026, 10, 30, 18)),
  ];

  it('groups Monday to Sunday by the local start day, newest week first', () => {
    const groups = groupByWeek(log, TODAY);
    expect(groups.map((g) => g.from)).toEqual(['2026-12-14', '2026-12-07', '2026-11-30']);
    expect(groups[0].items.map((w) => w.id)).toEqual(['wed', 'mon']);
    // Sunday 23:30 belongs to the week it was trained in, not the next one.
    expect(groups[1].items.map((w) => w.id)).toEqual(['sun']);
  });

  it('names this week and last week and dates the rest', () => {
    expect(groupByWeek(log, TODAY).map((g) => g.relation)).toEqual(['this', 'last', 'earlier']);
  });

  it('totals each week, and remembers a partial volume', () => {
    const groups = groupByWeek(
      [
        workout('a', new Date(2026, 11, 15)),
        workout('b', new Date(2026, 11, 14), { volumeIsPartial: true }),
      ],
      TODAY,
    );
    expect(groups[0]).toMatchObject({ workouts: 2, sets: 20, volumeKg: 2000, minutes: 120 });
    expect(groups[0].volumeIsPartial).toBe(true);
  });

  it('skips a workout whose start cannot be read', () => {
    const bad = { ...workout('bad', new Date(2026, 11, 1)), startedAt: 'not a date' };
    expect(groupByWeek([bad], TODAY)).toEqual([]);
  });
});

describe('thisWeekTotals', () => {
  it('counts only the current week, and is zeros on a quiet one', () => {
    const totals = thisWeekTotals([workout('last', new Date(2026, 11, 10))], TODAY);
    expect(totals).toMatchObject({ workouts: 0, sets: 0, from: '2026-12-14', to: '2026-12-20' });
  });

  it('totalsOf an empty run is all zeros', () => {
    expect(totalsOf([])).toEqual({
      workouts: 0,
      sets: 0,
      volumeKg: 0,
      volumeIsPartial: false,
      minutes: 0,
    });
  });
});

describe('formatting', () => {
  it('writes a week range with the month once, and the year only off this year', () => {
    expect(formatWeekRange('2026-12-14', '2026-12-20', TODAY)).toBe('14–20 Dec');
    expect(formatWeekRange('2026-11-30', '2026-12-06', TODAY)).toBe('30 Nov – 6 Dec');
    expect(formatWeekRange('2025-12-29', '2026-01-04', TODAY)).toBe('29 Dec 2025 – 4 Jan 2026');
  });

  it('writes time trained as minutes, then hours', () => {
    expect(formatTrainedTime(45)).toBe('45 min');
    expect(formatTrainedTime(122)).toBe('2 h 02');
    expect(formatTrainedTime(-3)).toBe('0 min');
  });

  it('dates a row with its weekday', () => {
    expect(formatRowDate(new Date(2026, 11, 16, 18).toISOString())).toBe('Wed 16 Dec');
    expect(formatRowDate('nope')).toBe('');
  });

  it("names the year of a row outside today's year, and only then", () => {
    const lastDec = new Date(2025, 11, 16, 18).toISOString();
    const thisDec = new Date(2026, 11, 16, 18).toISOString();
    expect(formatRowDate(lastDec, '2026-12-27')).toBe('Tue 16 Dec 2025');
    expect(formatRowDate(thisDec, '2026-12-27')).toBe('Wed 16 Dec');
    // Across the rollover: on 1 Jan 2027 this December is last year's.
    expect(formatRowDate(thisDec, '2027-01-01')).toBe('Wed 16 Dec 2026');
    expect(formatRowDate('nope', '2026-12-27')).toBe('');
  });

  it('says record and records', () => {
    expect(recordsLabel(1)).toBe('1 record');
    expect(recordsLabel(2)).toBe('2 records');
  });
});

describe('recordsBySession', () => {
  it('counts the exercises whose best moved, once each, and never the first session', () => {
    const d1 = new Date(2026, 11, 1, 18);
    const d2 = new Date(2026, 11, 8, 18);
    const d3 = new Date(2026, 11, 15, 18);
    const log = [
      // Heavier AND more reps AND a better estimate: still one exercise, one record.
      workout('w3', d3, {}, [row('w3', d3, 85, 6)]),
      workout('w2', d2, {}, [row('w2', d2, 80, 5)]), // equals the bar: no record
      workout('w1', d1, {}, [row('w1', d1, 80, 5)]),
    ];
    expect(recordsBySession(log)).toEqual({ w3: 1 });
  });
});
