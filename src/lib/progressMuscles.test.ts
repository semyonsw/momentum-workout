import { describe, expect, it } from 'vitest';

import type { CompletedWorkout } from './completedWorkout';
import { averageMuscleVolume, describeSetsToGo, setsToGo } from './progressMuscles';
import type { Exercise, SetHistory } from '../types/models';

/**
 * Sets to go: the arithmetic against the user's own target, the line it prints,
 * and the four-week view being an average WEEK rather than a four-week total.
 */

describe('setsToGo', () => {
  it('counts what is left and how far along the bar is', () => {
    expect(setsToGo(12, 16)).toEqual({
      sets: 12,
      target: 16,
      left: 4,
      done: false,
      fraction: 0.75,
    });
  });

  it('is done at or past the target, and never negative', () => {
    expect(setsToGo(18, 16)).toMatchObject({ left: 0, done: true, fraction: 1 });
  });

  it('has no target to measure against when none was set', () => {
    expect(setsToGo(9, undefined)).toEqual({
      sets: 9,
      target: null,
      left: null,
      done: false,
      fraction: 0,
    });
    expect(setsToGo(9, 0).target).toBeNull();
  });
});

describe('describeSetsToGo', () => {
  it('reads "12 of 16 sets · 4 to go"', () => {
    expect(describeSetsToGo(setsToGo(12, 16))).toBe('12 of 16 sets · 4 to go');
  });
  it('reads Done once met', () => {
    expect(describeSetsToGo(setsToGo(16, 16))).toBe('16 of 16 sets · Done');
  });
  it('prints halves, and says when there is no target', () => {
    expect(describeSetsToGo(setsToGo(9.5, undefined))).toBe('9.5 sets · no target set');
    expect(describeSetsToGo(setsToGo(1, null))).toBe('1 set · no target set');
  });
});

describe('averageMuscleVolume', () => {
  const chest: Pick<Exercise, 'muscleGroups'> = { muscleGroups: ['chest'] };
  function workout(id: string, at: Date, sets: number): CompletedWorkout {
    const rows: SetHistory[] = Array.from({ length: sets }, (_, i) => ({
      id: `${id}-${i}`,
      sessionId: id,
      exerciseId: 'bench',
      performedAt: at.toISOString(),
      setIndex: i,
      weightKg: 80,
      count: 5,
      countUnit: 'reps',
      loadMode: 'external',
      isWarmup: false,
      isCompleted: true,
    }));
    return {
      id,
      title: id,
      startedAt: at.toISOString(),
      endedAt: at.toISOString(),
      durationMinutes: 60,
      setCount: sets,
      totalVolumeKg: 0,
      volumeIsPartial: false,
      exercises: [],
      sets: rows,
    };
  }

  it('divides by the weeks, empty ones included', () => {
    const volume = averageMuscleVolume({
      workouts: [
        workout('a', new Date(2026, 11, 15, 18), 8),
        workout('b', new Date(2026, 11, 1, 18), 6),
      ],
      exercisesById: { bench: chest },
      day: '2026-12-16',
      weeks: 4,
    });
    expect(volume.muscles.chest).toBe(3.5);
    expect(volume.clusters.push).toBe(3.5);
    expect(volume.week).toEqual({ from: '2026-11-23', to: '2026-12-20' });
  });
});
