import { describe, expect, it } from 'vitest';

import type { CompletedWorkout } from './completedWorkout';
import {
  calendarSummary,
  canStep,
  firstMonth,
  formatDayHeading,
  latestTrainedDay,
  monthButtonLabel,
  monthOf,
  shiftMonth,
} from './historyCalendar';

/** One month at a time: the stepping bounds, the labels, and the day it opens on. */

const TODAY = '2026-12-16';

function workout(id: string, at: Date): CompletedWorkout {
  return {
    id,
    title: id,
    startedAt: at.toISOString(),
    endedAt: at.toISOString(),
    durationMinutes: 60,
    setCount: 1,
    totalVolumeKg: 0,
    volumeIsPartial: false,
    exercises: [],
    sets: [],
  };
}

const log = [
  workout('a', new Date(2026, 11, 14, 18)),
  workout('b', new Date(2026, 11, 14, 7)),
  workout('c', new Date(2026, 11, 3, 18)),
  workout('d', new Date(2026, 9, 2, 18)),
];

describe('month stepping', () => {
  it('crosses a year both ways', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
  });

  it('stops at the first trained month and at this one', () => {
    const first = firstMonth(log, TODAY);
    const last = monthOf(TODAY);
    expect(first).toEqual({ year: 2026, month: 9 });
    expect(canStep(last, 1, first, last)).toBe(false);
    expect(canStep(last, -1, first, last)).toBe(true);
    expect(canStep(first, -1, first, last)).toBe(false);
  });

  it('starts at this month on an empty log', () => {
    expect(firstMonth([], TODAY)).toEqual({ year: 2026, month: 11 });
  });

  it('labels a button by month name, adding the year only across one', () => {
    expect(monthButtonLabel({ year: 2026, month: 10 }, { year: 2026, month: 11 })).toBe('November');
    expect(monthButtonLabel({ year: 2025, month: 11 }, { year: 2026, month: 0 })).toBe(
      'December 2025',
    );
  });
});

describe('the day it opens on, and the strip', () => {
  it('opens on the latest trained day of the month, never a future one', () => {
    expect(latestTrainedDay(log, { year: 2026, month: 11 }, TODAY)).toBe('2026-12-14');
    expect(latestTrainedDay(log, { year: 2026, month: 11 }, '2026-12-10')).toBe('2026-12-03');
    expect(latestTrainedDay(log, { year: 2026, month: 10 }, TODAY)).toBeNull();
  });

  it('counts this month’s workouts and every distinct day trained', () => {
    expect(calendarSummary(log, TODAY)).toEqual({ thisMonth: 3, daysTrained: 3 });
  });

  it('writes the selected day in full', () => {
    expect(formatDayHeading('2026-12-14')).toBe('Monday 14 December');
  });
});
