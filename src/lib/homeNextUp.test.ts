/**
 * The traps: a week strip that files a late-evening workout on the wrong day or
 * counts last Sunday as this week, and a Next up card that lists a deleted
 * exercise or loses the routine's order.
 */
import { describe, expect, it } from 'vitest';

import { lastDoneWords, nextUpLines, weekStrip } from './homeNextUp';
import type { Exercise, Routine, RoutineItem } from '../types/models';

/** A local-time ISO stamp for `YYYY-MM-DD` at `hour`. */
function at(day: string, hour = 18): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, 30).toISOString();
}

function exercise(id: string, name: string, patch: Partial<Exercise> = {}): Exercise {
  return {
    id,
    ownerId: null,
    name,
    muscleGroups: ['chest'],
    requiresWeight: true,
    countUnit: 'reps',
    loadMode: 'external',
    isUnilateral: false,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

function item(exerciseId: string, order: number): RoutineItem {
  return { id: `i-${exerciseId}`, exerciseId, order, targetSets: 3 };
}

describe('weekStrip', () => {
  // Wednesday 16 December 2026.
  const today = '2026-12-16';

  it('runs Monday to Sunday with today marked', () => {
    const strip = weekStrip(today, []);
    expect(strip.days.map((d) => d.label)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    expect(strip.days[0].day).toBe('2026-12-14');
    expect(strip.days.find((d) => d.isToday)?.day).toBe(today);
  });

  it('ticks trained days and counts workouts, not days', () => {
    const strip = weekStrip(today, [
      at('2026-12-14'),
      at('2026-12-14', 7),
      at('2026-12-15', 23),
      at('2026-12-13'), // last Sunday: not this week
    ]);
    expect(strip.days.filter((d) => d.trained).map((d) => d.day)).toEqual([
      '2026-12-14',
      '2026-12-15',
    ]);
    expect(strip.workouts).toBe(3);
  });
});

describe('nextUpLines', () => {
  const byId = {
    bench: exercise('bench', 'Bench press'),
    incline: exercise('incline', 'Incline dumbbell press'),
    dips: exercise('dips', 'Weighted dips', { loadMode: 'added_bodyweight' }),
    fly: exercise('fly', 'Cable fly'),
  };
  const routine: Pick<Routine, 'items'> = {
    items: [item('incline', 1), item('bench', 0), item('gone', 2), item('dips', 3), item('fly', 4)],
  };

  it('lists the first exercises in routine order with their last top set', () => {
    const { lines, more } = nextUpLines(
      routine,
      byId,
      { bench: { weightKg: 80, count: 6 }, dips: { weightKg: 15, count: 8 } },
      'metric',
    );
    expect(lines).toEqual([
      { exerciseId: 'bench', name: 'Bench press', last: '80 kg × 6' },
      { exerciseId: 'incline', name: 'Incline dumbbell press', last: null },
      { exerciseId: 'dips', name: 'Weighted dips', last: '+15 kg × 8' },
    ]);
    // The deleted one is not counted among the rest either.
    expect(more).toBe(1);
  });

  it('shows everything when the routine is short', () => {
    expect(nextUpLines({ items: [item('bench', 0)] }, byId, {}, 'metric').more).toBe(0);
  });
});

describe('lastDoneWords', () => {
  const today = '2026-12-16';

  it('says today, yesterday, a weekday within six days, then a date', () => {
    expect(lastDoneWords(at('2026-12-16', 9), today)).toBe('today');
    expect(lastDoneWords(at('2026-12-15', 23), today)).toBe('yesterday');
    expect(lastDoneWords(at('2026-12-11'), today)).toBe('Friday');
    expect(lastDoneWords(at('2026-12-09'), today)).toBe('9 Dec');
  });

  it('is null for a routine never done', () => {
    expect(lastDoneWords(null, today)).toBeNull();
  });
});
