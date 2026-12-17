/**
 * The traps: a warm-up single read as the "last top set", an older heavier
 * session beating the latest one, and a chip that leaves two clusters selected.
 */
import { describe, expect, it } from 'vitest';

import type { CompletedWorkout } from './completedWorkout';
import {
  exerciseMeta,
  filterFromExpanded,
  filterKey,
  formatTopSet,
  lastTopSets,
  togglesToSelect,
} from './libraryList';
import type { Exercise, SetHistory } from '../types/models';

function row(
  exerciseId: string,
  weightKg: number | null,
  count: number,
  extra: Partial<SetHistory> = {},
): SetHistory {
  return {
    id: `${exerciseId}-${weightKg}-${count}`,
    sessionId: 's',
    exerciseId,
    performedAt: '2026-12-01T10:00:00.000Z',
    setIndex: 0,
    weightKg,
    count,
    countUnit: 'reps',
    loadMode: 'external',
    isWarmup: false,
    isCompleted: true,
    ...extra,
  };
}

function workout(id: string, sets: SetHistory[]): CompletedWorkout {
  return { id, sets } as unknown as CompletedWorkout;
}

function exercise(patch: Partial<Exercise> = {}): Exercise {
  return {
    id: 'bench',
    ownerId: null,
    name: 'Bench press',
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

describe('lastTopSets', () => {
  it('takes the heaviest working set of the LATEST session, ignoring warm-ups', () => {
    const tops = lastTopSets([
      workout('new', [
        row('bench', 100, 1, { isWarmup: true }),
        row('bench', 80, 6),
        row('bench', 80, 7),
        row('bench', 75, 10),
      ]),
      workout('old', [row('bench', 90, 5)]),
    ]);
    expect(tops.bench).toEqual({ weightKg: 80, count: 7 });
  });

  it('falls back to an older session for an exercise the latest did not have', () => {
    const tops = lastTopSets([
      workout('new', [row('bench', 80, 6)]),
      workout('old', [row('dips', 15, 8)]),
    ]);
    expect(tops.dips).toEqual({ weightKg: 15, count: 8 });
  });
});

describe('formatTopSet', () => {
  it('says weight × reps, with the belt as +', () => {
    expect(formatTopSet({ weightKg: 80, count: 6 }, exercise(), 'metric')).toBe('80 kg × 6');
    expect(
      formatTopSet(
        { weightKg: 15, count: 8 },
        exercise({ loadMode: 'added_bodyweight' }),
        'metric',
      ),
    ).toBe('+15 kg × 8');
  });

  it('says unweighted work in its own unit, and null when never done', () => {
    const plain = exercise({ requiresWeight: false, loadMode: 'none' });
    expect(formatTopSet({ weightKg: null, count: 10 }, plain, 'metric')).toBe('10 reps');
    expect(
      formatTopSet({ weightKg: null, count: 60 }, { ...plain, countUnit: 'seconds' }, 'metric'),
    ).toBe('1:00');
    expect(formatTopSet(undefined, plain, 'metric')).toBeNull();
  });
});

describe('the chip, kept in the expanded set', () => {
  it('reads the first selected cluster, or All', () => {
    expect(filterFromExpanded(new Set())).toBe('all');
    expect(filterFromExpanded(new Set([filterKey('pull'), 'muscle:back']))).toBe('pull');
  });

  it('toggles everything else off and the new one on', () => {
    const now = new Set([filterKey('push'), filterKey('legs'), 'muscle:chest']);
    expect(togglesToSelect(now, 'pull').sort()).toEqual(
      [filterKey('push'), filterKey('legs'), filterKey('pull')].sort(),
    );
    expect(togglesToSelect(now, 'all').sort()).toEqual(
      [filterKey('push'), filterKey('legs')].sort(),
    );
    expect(togglesToSelect(new Set([filterKey('push')]), 'push')).toEqual([]);
  });
});

describe('exerciseMeta', () => {
  it('names the muscle, then the equipment or what you log', () => {
    expect(exerciseMeta(exercise())).toBe('Chest · Weight & reps');
    expect(exerciseMeta(exercise({ equipment: 'Dip belt' }))).toBe('Chest · Dip belt');
    expect(
      exerciseMeta(exercise({ muscleGroups: [], requiresWeight: false, countUnit: 'seconds' })),
    ).toBe('Time');
  });
});
