import { describe, expect, it } from 'vitest';

import { changeEditor, editChanges, removeLoopStep, type ChangeEdit } from './aiChangeEdits';
import { describeChanges, validateChanges, type AiChange, type ChangeContext } from './aiChanges';
import type { Exercise, Routine } from '../../types/models';

/*
 * The card's Edit mode, without a renderer: which control each change gets, and
 * that every edit comes back re-checked — clamped by the validator's own limits,
 * refused where the validator refuses, and taking out what leaned on a change
 * that was taken out.
 */

const CREATED = '2026-06-01T00:00:00.000Z';

function exercise(over: Partial<Exercise> & Pick<Exercise, 'id' | 'name'>): Exercise {
  return {
    ownerId: 'u1',
    muscleGroups: ['chest'],
    requiresWeight: false,
    countUnit: 'reps',
    loadMode: 'none',
    isUnilateral: false,
    isArchived: false,
    createdAt: CREATED,
    ...over,
  };
}

const EXERCISES: Exercise[] = [
  exercise({
    id: 'ex_bench',
    name: 'Bench press',
    requiresWeight: true,
    loadMode: 'external',
    defaultWeightKg: 60,
    defaultCount: 8,
    defaultSets: 3,
    defaultRestSeconds: 120,
  }),
  exercise({ id: 'ex_dips', name: 'Dips', defaultCount: 12, defaultSets: 3 }),
  exercise({
    id: 'ex_plank',
    name: 'Plank',
    countUnit: 'seconds',
    timerMode: 'countdown',
    defaultCount: 60,
  }),
];

const UPPER: Routine = {
  id: 'r_upper',
  ownerId: 'u1',
  name: 'Upper',
  createdAt: CREATED,
  updatedAt: CREATED,
  items: ['ex_bench', 'ex_dips'].map((exerciseId, order) => ({
    id: `r_upper_${order}`,
    exerciseId,
    order,
    targetSets: 3,
    targetRepsMax: 10,
  })),
};

const CTX: ChangeContext = {
  exercises: EXERCISES,
  routines: [UPPER],
  sequence: { isActive: true, routineIds: ['r_upper'], cursor: 0 },
  restSeconds: 90,
};

const check = (items: unknown[]) => validateChanges(items, CTX);
const step = (direction: 1 | -1): ChangeEdit => ({ kind: 'step', direction });
const text = (value: string): ChangeEdit => ({ kind: 'text', text: value });
const CYCLE: ChangeEdit = { kind: 'cycle' };
const REMOVE: ChangeEdit = { kind: 'remove' };

/** One edit to a one-change card, and the change that comes back. */
function edited(item: Record<string, unknown>, edit: ChangeEdit): AiChange {
  const changes = check([item]);
  expect(changes).toHaveLength(1);
  return editChanges(changes, 0, edit, CTX)[0];
}

describe('which control a change gets', () => {
  it('numbers get ±, names a text field, choices a tap, deletes only ✕', () => {
    const changes = check([
      { target: 'exercise', id: 'ex_bench', field: 'rest_seconds', number: 90 },
      { target: 'exercise', id: 'ex_bench', field: 'name', text: 'Flat bench' },
      { target: 'exercise', id: 'ex_dips', field: 'kind', text: 'weighted' },
      { target: 'exercise', id: 'ex_dips', field: 'muscles', text: 'triceps, chest' },
      { target: 'exercise', id: 'new_1', field: 'create', name: 'Farmer carry' },
      { target: 'exercise', id: 'ex_dips', field: 'delete' },
      { target: 'routine', id: 'r_upper', field: 'rename', text: 'Upper A' },
      { target: 'routine', id: 'r_upper', field: 'delete' },
      { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_bench', field: 'sets', number: 4 },
      { target: 'setting', field: 'sound', on: false },
      { target: 'bodyweight', field: 'log', number: 81 },
    ]);
    expect(changes.map((c) => changeEditor(c)?.kind ?? 'remove-only')).toEqual([
      'number',
      'text',
      'cycle',
      'remove-only',
      'text',
      'remove-only',
      'text',
      'remove-only',
      'number',
      'cycle',
      'number',
    ]);
  });

  it('a cue may be emptied (that clears it); a name may not', () => {
    const [cue, name] = check([
      { target: 'exercise', id: 'ex_bench', field: 'cue', text: 'Arch' },
      { target: 'exercise', id: 'ex_bench', field: 'name', text: 'Flat bench' },
    ]);
    expect(changeEditor(cue)).toMatchObject({ kind: 'text', allowEmpty: true, max: 120 });
    expect(changeEditor(name)).toMatchObject({ kind: 'text', value: 'Flat bench', max: 40 });
    expect(changeEditor(name)).not.toHaveProperty('allowEmpty');
  });
});

describe('exercise settings, through the validator', () => {
  it('steps by the editor step and stops at the validator limit', () => {
    const rest = { target: 'exercise', id: 'ex_bench', field: 'rest_seconds', number: 90 };
    expect(edited(rest, step(1))).toMatchObject({ value: 105 });
    expect(edited({ ...rest, number: 900 }, step(1))).toMatchObject({ value: 900 });
    const sets = { target: 'exercise', id: 'ex_bench', field: 'sets', number: 20 };
    expect(edited(sets, step(1))).toMatchObject({ value: 20 });
    expect(edited({ ...sets, number: 4 }, step(-1))).toMatchObject({ value: 3 });
    const weight = { target: 'exercise', id: 'ex_bench', field: 'start_weight', number: 60 };
    expect(edited(weight, step(1))).toMatchObject({ value: 62.5 });
    const inc = { target: 'exercise', id: 'ex_bench', field: 'increment_kg', number: 0.25 };
    expect(edited(inc, step(-1))).toMatchObject({ value: 0.25 });
    const reps = { target: 'exercise', id: 'ex_dips', field: 'rep_target', number: 12 };
    expect(edited(reps, step(1))).toMatchObject({ value: 13 });
    const hold = { target: 'exercise', id: 'ex_plank', field: 'duration_seconds', number: 60 };
    expect((edited(hold, step(1)) as { value: number }).value).toBeGreaterThan(60);
  });

  it('a retyped name is re-checked: trimmed, capped, and refused onto the name it has', () => {
    const rename = { target: 'exercise', id: 'ex_bench', field: 'name', text: 'Flat bench' };
    expect(edited(rename, text('  Paused   bench  '))).toMatchObject({ value: 'Paused bench' });
    expect(edited(rename, text('Bench press'))).toMatchObject({ value: 'Flat bench' });
    expect(edited(rename, text('   '))).toMatchObject({ value: 'Flat bench' });
    const long = edited(rename, text('x'.repeat(80))) as { value: string };
    expect(long.value).toHaveLength(40);
  });

  it('an emptied cue clears it', () => {
    const cue = { target: 'exercise', id: 'ex_bench', field: 'cue', text: 'Arch' };
    expect(edited(cue, text(''))).toMatchObject({ value: '' });
  });

  it('a kind cycles through every kind but the one it is now', () => {
    let changes = check([{ target: 'exercise', id: 'ex_dips', field: 'kind', text: 'weighted' }]);
    const seen: unknown[] = [];
    for (let i = 0; i < 7; i += 1) {
      changes = [...editChanges(changes, 0, CYCLE, CTX)];
      seen.push((changes[0] as { value: unknown }).value);
    }
    expect(seen).not.toContain('reps'); // Dips IS bodyweight reps
    expect(new Set(seen).size).toBe(6);
  });

  it('a timer cycles; MAX mode flips', () => {
    const timer = { target: 'exercise', id: 'ex_plank', field: 'timer', text: 'countup' };
    expect(edited(timer, CYCLE)).toMatchObject({ value: 'manual' });
    const max = { target: 'exercise', id: 'ex_dips', field: 'max_reps', on: true };
    expect(edited(max, CYCLE)).toMatchObject({ value: false });
  });

  it('an edit the change has no control for changes nothing — the same array back', () => {
    const changes = check([
      { target: 'exercise', id: 'ex_dips', field: 'muscles', text: 'triceps' },
    ]);
    expect(editChanges(changes, 0, step(1), CTX)).toBe(changes);
    expect(editChanges(changes, 0, text('x'), CTX)).toBe(changes);
    expect(editChanges(changes, 5, REMOVE, CTX)).toBe(changes);
  });
});

describe('settings and a weigh-in', () => {
  it('a rest steps on its 15 s grid; a flag flips; units switch', () => {
    expect(
      edited({ target: 'setting', field: 'rest_between_sets', number: 90 }, step(-1)),
    ).toMatchObject({ value: 75 });
    expect(edited({ target: 'setting', field: 'sound', on: false }, CYCLE)).toMatchObject({
      value: true,
    });
    expect(edited({ target: 'setting', field: 'units', text: 'imperial' }, CYCLE)).toMatchObject({
      value: 'metric',
    });
    expect(
      edited({ target: 'setting', field: 'weekly_target', text: 'push', number: 12 }, step(1)),
    ).toMatchObject({ value: 13, cluster: 'push' });
  });

  it('a weigh-in steps by half a kilo and stops at the limit', () => {
    expect(edited({ target: 'bodyweight', field: 'log', number: 81 }, step(1))).toMatchObject({
      value: 81.5,
    });
    expect(edited({ target: 'bodyweight', field: 'log', number: 300 }, step(1))).toMatchObject({
      value: 300,
    });
  });
});

describe('routines and new things', () => {
  it('renames a routine, but not onto the name it has', () => {
    const rename = { target: 'routine', id: 'r_upper', field: 'rename', text: 'Upper A' };
    expect(edited(rename, text('Push'))).toMatchObject({ value: 'Push' });
    expect(edited(rename, text('Upper'))).toMatchObject({ value: 'Upper A' });
  });

  it('a duplicate copy name may be cleared, back to the screen default', () => {
    const dup = { target: 'routine', id: 'r_upper', field: 'duplicate', text: 'Upper B' };
    expect(edited(dup, text(''))).not.toHaveProperty('value');
    expect(edited(dup, text('Upper copy'))).toMatchObject({ value: 'Upper copy' });
  });

  it('renaming a new exercise renames it everywhere the card names it', () => {
    const changes = check([
      { target: 'exercise', id: 'new_1', field: 'create', name: 'Farmer walk' },
      { target: 'routine_item', id: 'r_upper', exerciseId: 'new_1', field: 'add' },
      { target: 'exercise', id: 'new_1', field: 'sets', number: '4' },
    ]);
    const next = editChanges(changes, 0, text('Farmer carry'), CTX);
    expect(next[0]).toMatchObject({ name: 'Farmer carry' });
    expect(next[1]).toMatchObject({ exerciseName: 'Farmer carry' });
    const rows = describeChanges(next, { exercises: EXERCISES, settings: SETTINGS }, 'en');
    expect(rows.map((r) => r.subject)).toEqual(['Farmer carry', 'Upper', 'Farmer carry']);
  });

  it('a new exercise kind cycles through all seven', () => {
    let changes = check([{ target: 'exercise', id: 'new_1', field: 'create', name: 'Sled' }]);
    const kinds: unknown[] = [];
    for (let i = 0; i < 7; i += 1) {
      changes = [...editChanges(changes, 0, CYCLE, CTX)];
      kinds.push((changes[0] as { kind: unknown }).kind);
    }
    expect(new Set(kinds).size).toBe(7);
    expect(kinds.at(-1)).toBe('weighted');
  });

  it('routine numbers stay in their limits', () => {
    const sets = { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_bench', field: 'sets' };
    expect(edited({ ...sets, number: 1 }, step(-1))).toMatchObject({ value: 1 });
    expect(edited({ ...sets, number: 4 }, step(1))).toMatchObject({ value: 5 });
    const reps = { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_dips', field: 'reps' };
    expect(edited({ ...reps, number: 100 }, step(1))).toMatchObject({ value: 100 });
    const move = { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_dips', field: 'move' };
    // Two rows: places 0 and 1. A step past the end stays at the end.
    expect(edited({ ...move, number: 2 }, step(1))).toMatchObject({ value: 1 });
    expect(edited({ ...move, number: 2 }, step(-1))).toMatchObject({ value: 0 });
  });
});

describe('taking a change out', () => {
  it('takes out what leans on a new exercise with it', () => {
    const changes = check([
      { target: 'exercise', id: 'new_1', field: 'create', name: 'Farmer carry' },
      { target: 'routine_item', id: 'r_upper', exerciseId: 'new_1', field: 'add' },
      { target: 'exercise', id: 'new_1', field: 'cue', text: 'Tall' },
      { target: 'routine', id: 'r_upper', field: 'rename', text: 'Upper A' },
    ]);
    expect(changes).toHaveLength(4);
    const next = editChanges(changes, 0, REMOVE, CTX);
    expect(next).toEqual([changes[3]]);
  });

  it('takes out what leans on a new routine with it', () => {
    const changes = check([
      { target: 'routine', id: 'new_r', field: 'create', name: 'Arms' },
      { target: 'routine_item', id: 'new_r', exerciseId: 'ex_dips', field: 'add' },
      { target: 'exercise', id: 'ex_dips', field: 'sets', number: 4 },
    ]);
    expect(editChanges(changes, 0, REMOVE, CTX)).toEqual([changes[2]]);
  });

  it('takes out the numbers of a row whose add was taken out — not of a row already there', () => {
    const fresh = exercise({ id: 'ex_curl', name: 'Curl' });
    const ctx = { ...CTX, exercises: [...EXERCISES, fresh] };
    const changes = validateChanges(
      [
        { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_curl', field: 'add' },
        { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_curl', field: 'sets', number: 4 },
        { target: 'routine_item', id: 'r_upper', exerciseId: 'ex_dips', field: 'sets', number: 4 },
      ],
      ctx,
    );
    expect(changes).toHaveLength(3);
    expect(editChanges(changes, 0, REMOVE, ctx)).toEqual([changes[2]]);
  });

  it('a delete taken out is simply gone', () => {
    const changes = check([
      { target: 'routine', id: 'r_upper', field: 'delete' },
      { target: 'exercise', id: 'ex_dips', field: 'delete' },
    ]);
    expect(editChanges(changes, 0, REMOVE, CTX)).toEqual([changes[1]]);
  });
});

describe('a suggested loop', () => {
  it('a step taken out keeps the same step up next', () => {
    expect(removeLoopStep(['a', 'b', 'c', 'a'], 2, 0)).toEqual({
      routineIds: ['b', 'c', 'a'],
      next: 1,
    });
    expect(removeLoopStep(['a', 'b', 'c'], 0, 2)).toEqual({ routineIds: ['a', 'b'], next: 0 });
  });

  it('when the step up next goes, the one after it is next — wrapping', () => {
    expect(removeLoopStep(['a', 'b', 'c'], 1, 1)).toEqual({ routineIds: ['a', 'c'], next: 1 });
    expect(removeLoopStep(['a', 'b', 'c'], 2, 2)).toEqual({ routineIds: ['a', 'b'], next: 0 });
  });

  it('the last step stays, and an index off the end changes nothing', () => {
    expect(removeLoopStep(['a'], 0, 0)).toEqual({ routineIds: ['a'], next: 0 });
    expect(removeLoopStep(['a', 'b'], 0, 5)).toEqual({ routineIds: ['a', 'b'], next: 0 });
  });
});

const SETTINGS = {
  restSecondsBetweenSets: 90,
  restSecondsBetweenExercises: 120,
  autoStartRest: true,
};
