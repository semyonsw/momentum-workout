/**
 * The trap: the `Type` chips merged two fields, and a merge can lose one — a
 * weighted exercise left with `loadMode: 'none'`, a timer left on a rep set, or a
 * stored shape the chips cannot name shown as if it were one they can.
 */
import { describe, expect, it } from 'vitest';

import { applyExerciseType, EXERCISE_TYPES, exerciseTypeOf } from './exerciseType';

const base = {
  requiresWeight: false,
  countUnit: 'seconds',
  loadMode: 'none',
  timerMode: 'countdown',
} as const;

describe('exerciseTypeOf', () => {
  it('names each of the five shapes', () => {
    expect(exerciseTypeOf({ requiresWeight: true, countUnit: 'reps' })).toBe('weight');
    expect(exerciseTypeOf({ requiresWeight: false, countUnit: 'reps' })).toBe('reps');
    expect(exerciseTypeOf({ requiresWeight: false, countUnit: 'seconds' })).toBe('time');
    expect(exerciseTypeOf({ requiresWeight: false, countUnit: 'rounds' })).toBe('rounds');
    expect(exerciseTypeOf({ requiresWeight: false, countUnit: 'meters' })).toBe('distance');
  });

  it('ticks nothing for a weighted exercise counted in time', () => {
    expect(exerciseTypeOf({ requiresWeight: true, countUnit: 'seconds' })).toBeNull();
  });
});

describe('applyExerciseType', () => {
  it('round-trips every choice', () => {
    for (const { value } of EXERCISE_TYPES) {
      expect(exerciseTypeOf(applyExerciseType(base, value))).toBe(value);
    }
  });

  it('gives weighted work a load and no timer', () => {
    expect(applyExerciseType(base, 'weight')).toEqual({
      requiresWeight: true,
      countUnit: 'reps',
      loadMode: 'external',
      timerMode: 'manual',
    });
  });

  it('keeps a weighted load mode the exercise already had', () => {
    const assisted = {
      ...base,
      requiresWeight: true,
      countUnit: 'reps',
      loadMode: 'assisted',
    } as const;
    expect(applyExerciseType(assisted, 'weight').loadMode).toBe('assisted');
  });

  it('drops the load for unweighted work, and the timer for reps and distance', () => {
    expect(applyExerciseType(base, 'rounds')).toMatchObject({
      loadMode: 'none',
      timerMode: 'countdown',
    });
    expect(applyExerciseType(base, 'reps').timerMode).toBe('manual');
    expect(applyExerciseType(base, 'distance').timerMode).toBe('manual');
  });
});
