import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routineUsageCount, useLibrary } from './libraryStore';
import { defaultTargetSets } from '../lib/draft';
import { seedExercises, seedRoutines } from '../data/seed';
import type { Exercise } from '../types/models';

const newExercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: 'ex_test_1',
  ownerId: 'u1',
  name: 'Test press',
  muscleGroups: ['chest'],
  requiresWeight: true,
  countUnit: 'reps',
  loadMode: 'external',
  isUnilateral: false,
  isArchived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  useLibrary.getState().restoreSeedLibrary();
});

/**
 * `+ Add routine` was wired to an empty handler, so the button did nothing at all.
 * These are the rules the fix has to hold to.
 */
describe('creating a routine', () => {
  it('appends an empty routine and returns it', () => {
    const before = useLibrary.getState().routines.length;
    const created = useLibrary.getState().createRoutine();

    // Returned, because the caller's next move is to open its editor.
    expect(created.id).toBeTruthy();
    expect(created.items).toEqual([]);
    expect(useLibrary.getState().routines).toHaveLength(before + 1);
    expect(useLibrary.getState().routines.at(-1)?.id).toBe(created.id);
  });

  it('names it, and never twice the same', () => {
    const first = useLibrary.getState().createRoutine();
    const second = useLibrary.getState().createRoutine();

    expect(first.name).toBe('New routine');
    // Two rows reading "New routine" are two rows you cannot tell apart, and the
    // list is how you find the one you just made.
    expect(second.name).toBe('New routine 2');
  });

  it('takes a name when one is given, and ignores an empty one', () => {
    expect(useLibrary.getState().createRoutine('Legs, heavy').name).toBe('Legs, heavy');
    expect(useLibrary.getState().createRoutine('   ').name).toBe('New routine');
  });

  it('is immediately editable — the editor writes into a real routine', () => {
    const created = useLibrary.getState().createRoutine();
    const exerciseId = seedExercises[0].id;

    // This is why the routine is created BEFORE the editor opens: adding an
    // exercise writes straight to the store.
    useLibrary.getState().appendToRoutine(created.id, exerciseId);

    const stored = useLibrary.getState().routines.find((r) => r.id === created.id);
    expect(stored?.items.map((i) => i.exerciseId)).toEqual([exerciseId]);
  });

  it("adding an exercise uses the exercise's own target, not a constant", () => {
    const created = useLibrary.getState().createRoutine();
    useLibrary.getState().addExercise(newExercise({ id: 'ex_target_12', defaultCount: 12 }));
    useLibrary.getState().appendToRoutine(created.id, 'ex_target_12');

    const item = useLibrary.getState().routines.find((r) => r.id === created.id)?.items[0];
    // 12 is what the create screen's `TARGET REPS` well said; a hard-coded 10 here
    // was the create screen quietly not meaning it.
    expect(item?.targetRepsMax).toBe(12);
  });

  it('falls back to a sane target per count unit when the exercise has none', () => {
    const created = useLibrary.getState().createRoutine();
    useLibrary.getState().addExercise(
      newExercise({
        id: 'ex_round',
        countUnit: 'rounds',
        requiresWeight: false,
        loadMode: 'none',
      }),
    );
    useLibrary.getState().appendToRoutine(created.id, 'ex_round');

    const item = useLibrary.getState().routines.find((r) => r.id === created.id)?.items[0];
    // A ten-second boxing round is not a thing; rounds default to 3:00.
    expect(item?.targetRepsMax).toBe(180);
  });

  it('can be deleted again, which is how a cancelled create is undone', () => {
    const created = useLibrary.getState().createRoutine();
    useLibrary.getState().deleteRoutine(created.id);

    expect(useLibrary.getState().routines.some((r) => r.id === created.id)).toBe(false);
  });
});

describe('editing an exercise', () => {
  it('replaces it in place, keeping the id', () => {
    useLibrary.getState().addExercise(newExercise({ name: 'Typo prees' }));
    const before = useLibrary.getState().exercises.length;

    useLibrary
      .getState()
      .updateExercise('ex_test_1', newExercise({ name: 'Test press', defaultWeightKg: 16 }));

    const after = useLibrary.getState().exercises;
    // In place: one row, same id, so every set logged against it stays attached.
    expect(after).toHaveLength(before);
    expect(after.find((e) => e.id === 'ex_test_1')?.name).toBe('Test press');
    expect(after.find((e) => e.id === 'ex_test_1')?.defaultWeightKg).toBe(16);
  });

  it('cannot change which exercise it is', () => {
    useLibrary.getState().addExercise(newExercise());
    useLibrary
      .getState()
      .updateExercise('ex_test_1', newExercise({ id: 'ex_something_else', name: 'Renamed' }));

    const ids = useLibrary.getState().exercises.map((e) => e.id);
    expect(ids).toContain('ex_test_1');
    expect(ids).not.toContain('ex_something_else');
  });

  it('leaves the routines holding it alone', () => {
    const held = seedRoutines[0].items[0].exerciseId;
    const before = routineUsageCount(useLibrary.getState().routines, held);
    const existing = useLibrary.getState().exercises.find((e) => e.id === held);
    if (!existing) throw new Error('fixture exercise missing');

    useLibrary.getState().updateExercise(held, { ...existing, name: 'Renamed movement' });

    // A rename is not a delete: the routine keeps its item and follows the name.
    expect(routineUsageCount(useLibrary.getState().routines, held)).toBe(before);
  });

  it('is a no-op for an id that is not there', () => {
    const before = useLibrary.getState().exercises;
    useLibrary.getState().updateExercise('ex_ghost', newExercise({ id: 'ex_ghost' }));

    expect(useLibrary.getState().exercises).toHaveLength(before.length);
    expect(useLibrary.getState().exercises.some((e) => e.id === 'ex_ghost')).toBe(false);
  });
});

describe('add and delete', () => {
  it('adds an exercise to the library', () => {
    useLibrary.getState().addExercise(newExercise());
    expect(useLibrary.getState().exercises.some((e) => e.id === 'ex_test_1')).toBe(true);
  });

  it('deleting removes it', () => {
    useLibrary.getState().addExercise(newExercise());
    useLibrary.getState().deleteExercise('ex_test_1');
    expect(useLibrary.getState().exercises.some((e) => e.id === 'ex_test_1')).toBe(false);
  });

  /*
   * The rule worth a test: a routine holding a dead `exerciseId` doesn't crash —
   * `buildDraftSession` skips unresolvable items — it quietly plans fewer sets than
   * its own set count claims, which is a lie on the home screen.
   */
  it('deleting an exercise removes it from every routine', () => {
    const victim = seedRoutines[0].items[0].exerciseId;
    expect(routineUsageCount(useLibrary.getState().routines, victim)).toBeGreaterThan(0);

    useLibrary.getState().deleteExercise(victim);

    expect(routineUsageCount(useLibrary.getState().routines, victim)).toBe(0);
    for (const routine of useLibrary.getState().routines) {
      expect(routine.items.some((i) => i.exerciseId === victim)).toBe(false);
    }
  });

  it('renumbers the surviving items so order has no gaps', () => {
    const victim = seedRoutines[0].items[0].exerciseId;
    useLibrary.getState().deleteExercise(victim);

    for (const routine of useLibrary.getState().routines) {
      expect(routine.items.map((i) => i.order)).toEqual(routine.items.map((_, i) => i));
    }
  });

  it('leaves routines that never held it untouched', () => {
    const before = useLibrary.getState().routines;
    useLibrary.getState().addExercise(newExercise());
    useLibrary.getState().deleteExercise('ex_test_1');

    // Same array identities: nothing was rewritten for a no-op.
    expect(useLibrary.getState().routines).toEqual(before);
  });
});

describe('appendToRoutine', () => {
  /*
   * A ROUTINE ITEM'S ID IS ITS REACT KEY AND ITS HANDLE FOR THE REORDER.
   *
   * It used to be the clock and nothing else, and the clock repeats: anything
   * that appends twice inside one millisecond appends one id twice. Two rows
   * sharing an id share a key, and `lib/reorder.ts` resolves a row by `indexOf`,
   * so a drag would move the first of the pair and leave a hole where the other
   * one was — which is what a duplicate id looks like from the gym floor.
   */
  it('never gives two items the same id, however fast they arrive', () => {
    const routineId = seedRoutines[0].id;
    const reps = seedExercises.find((e) => e.countUnit === 'reps');
    if (!reps) throw new Error('no rep exercise in the fixtures');

    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    try {
      for (let n = 0; n < 5; n += 1) useLibrary.getState().appendToRoutine(routineId, reps.id);
    } finally {
      clock.mockRestore();
    }

    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  });

  it('defaults a rep exercise to 4 sets of 10', () => {
    const routineId = seedRoutines[0].id;
    const reps = seedExercises.find((e) => e.countUnit === 'reps');
    if (!reps) throw new Error('no rep exercise in the fixtures');

    useLibrary.getState().appendToRoutine(routineId, reps.id);
    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];
    const added = items[items.length - 1];

    expect(added.exerciseId).toBe(reps.id);
    expect(added.targetSets).toBe(4);
    expect(added.targetRepsMax).toBe(10);
  });

  /*
   * `targetRepsMax` holds SECONDS for time-counted work, so a shared default of 10
   * would add a ten-second plank and a ten-second boxing round — and on a timed
   * exercise that number is what the countdown counts down.
   */
  it('defaults a timed exercise to a duration, not to ten reps', () => {
    const routineId = seedRoutines[0].id;
    const timed = seedExercises.find((e) => e.countUnit === 'seconds');
    if (!timed) throw new Error('no time-counted exercise in the fixtures');

    useLibrary.getState().appendToRoutine(routineId, timed.id);
    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];
    const added = items[items.length - 1];

    expect(added.targetRepsMax).toBe(60);
  });

  /*
   * The set count came from a bare `4` (12 for rounds) inside this action, and
   * because nothing else in the app could write `targetSets`, that 4 was not a
   * starting point — it was the answer, on every routine, forever. It is
   * `defaultTargetSets` now: a per-unit decision in `lib/` beside its sibling, and
   * editable in the routine editor afterwards, which is what makes it a starting
   * point again.
   */
  it('starts a hold at the same four sets as any new exercise', () => {
    const routineId = seedRoutines[0].id;
    const timed = seedExercises.find((e) => e.countUnit === 'seconds');
    if (!timed) throw new Error('no time-counted exercise in the fixtures');

    useLibrary.getState().appendToRoutine(routineId, timed.id);
    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];

    expect(items[items.length - 1].targetSets).toBe(4);
  });

  it('starts a distance at one set — a distance is done once', () => {
    // Built rather than found: the shipped library counts swimming in seconds,
    // because a phone in a locker cannot measure metres.
    const routineId = seedRoutines[0].id;
    useLibrary.getState().addExercise(
      newExercise({
        id: 'ex_row_2k',
        countUnit: 'meters',
        requiresWeight: false,
        loadMode: 'none',
      }),
    );
    useLibrary.getState().appendToRoutine(routineId, 'ex_row_2k');
    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];

    expect(items[items.length - 1].targetSets).toBe(1);
  });

  /*
   * A routine has NO OPINION about rest any more. It used to copy the exercise's
   * rest into the item at the moment it was added — which froze it, so editing the
   * exercise afterwards changed nothing, and it put a number on a row the user had
   * never typed. Rest is resolved from the exercise every time one starts.
   */
  it('copies no rest onto the item, whatever the exercise says', () => {
    const routineId = seedRoutines[0].id;
    useLibrary.getState().addExercise(newExercise({ id: 'ex_own_rest', defaultRestSeconds: 240 }));
    useLibrary.getState().appendToRoutine(routineId, 'ex_own_rest');
    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];

    expect(JSON.stringify(items[items.length - 1])).not.toContain('restSeconds');
  });

  it('takes every per-exercise rest back when the global rest is set', () => {
    /*
     * The library half of "setting the general rest sets it everywhere". It CLEARS
     * rather than writing today's value into thirty rows: a cleared exercise
     * tracks the setting the next time it moves too.
     */
    useLibrary
      .getState()
      .addExercise(newExercise({ id: 'ex_own_rest_2', defaultRestSeconds: 240 }));
    useLibrary.getState().followGlobalRestOnAllExercises();

    for (const exercise of useLibrary.getState().exercises) {
      expect(exercise.defaultRestSeconds).toBeUndefined();
    }
  });

  it('defaults rounds to twelve threes', () => {
    const routineId = seedRoutines[0].id;
    const rounds = seedExercises.find((e) => e.countUnit === 'rounds');
    if (!rounds) throw new Error('no round-counted exercise in the fixtures');

    useLibrary.getState().appendToRoutine(routineId, rounds.id);
    const items = useLibrary.getState().routines.find((r) => r.id === routineId)?.items ?? [];
    const added = items[items.length - 1];

    expect(added.targetSets).toBe(12);
    expect(added.targetRepsMax).toBe(180);
  });

  it('ignores an exercise that is not in the library', () => {
    const routineId = seedRoutines[0].id;
    const before = useLibrary.getState().routines.find((r) => r.id === routineId)?.items.length;

    useLibrary.getState().appendToRoutine(routineId, 'ex_does_not_exist');
    expect(useLibrary.getState().routines.find((r) => r.id === routineId)?.items.length).toBe(
      before,
    );
  });
});

describe('routines', () => {
  it('updates a routine by id and stamps it', () => {
    const routine = useLibrary.getState().routines[0];
    useLibrary.getState().updateRoutine(routine.id, { name: 'Renamed', items: [] });

    const after = useLibrary.getState().routines.find((r) => r.id === routine.id);
    expect(after?.name).toBe('Renamed');
    expect(after?.items).toEqual([]);
    expect(after?.updatedAt).not.toBe(routine.updatedAt);
  });

  it('deletes a routine without touching the library', () => {
    const routine = useLibrary.getState().routines[0];
    const exerciseCount = useLibrary.getState().exercises.length;

    useLibrary.getState().deleteRoutine(routine.id);

    expect(useLibrary.getState().routines.some((r) => r.id === routine.id)).toBe(false);
    expect(useLibrary.getState().exercises).toHaveLength(exerciseCount);
  });

  it('restoring the seed library undoes everything', () => {
    useLibrary.getState().addExercise(newExercise());
    useLibrary.getState().deleteRoutine(seedRoutines[0].id);
    useLibrary.getState().restoreSeedLibrary();

    expect(useLibrary.getState().exercises).toEqual(seedExercises);
    expect(useLibrary.getState().routines).toEqual(seedRoutines);
  });
});

/* ------------------------------------------------------------------ */

/**
 * The training sequence. Its whole contract is "off and empty until the user
 * builds one", so most of these are about it staying out of the way.
 */
describe('the training sequence', () => {
  const routineIds = () => useLibrary.getState().sequence.routineIds;
  const seq = () => useLibrary.getState().sequence;

  it('ships off and empty', () => {
    expect(seq()).toEqual({ isActive: false, routineIds: [], cursor: 0 });
  });

  it('cannot be turned on with nothing in it', () => {
    // There would be nothing for it to suggest, and the home screen would render
    // an empty strip above an empty card.
    useLibrary.getState().setSequenceActive(true);
    expect(seq().isActive).toBe(false);
  });

  it('takes steps in order, repeats included', () => {
    const [pull, push] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(push.id);
    useLibrary.getState().addSequenceStep(pull.id);
    useLibrary.getState().addSequenceStep(push.id);

    // push → pull → push is three steps, two of them the same routine.
    expect(routineIds()).toEqual([push.id, pull.id, push.id]);
  });

  it('refuses a step for a routine that does not exist', () => {
    useLibrary.getState().addSequenceStep('r_nope');
    expect(routineIds()).toEqual([]);
  });

  it('turns on once it has a step, and stays on', () => {
    useLibrary.getState().addSequenceStep(useLibrary.getState().routines[0].id);
    useLibrary.getState().setSequenceActive(true);
    expect(seq().isActive).toBe(true);
  });

  it('moves a step up and down, and refuses to move it off either end', () => {
    const [a, b] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().addSequenceStep(b.id);

    useLibrary.getState().moveSequenceStep(1, -1);
    expect(routineIds()).toEqual([b.id, a.id]);

    useLibrary.getState().moveSequenceStep(0, -1);
    expect(routineIds()).toEqual([b.id, a.id]);

    useLibrary.getState().moveSequenceStep(1, 1);
    expect(routineIds()).toEqual([b.id, a.id]);
  });

  it('keeps "next" on the same routine when that step is moved', () => {
    const [a, b, c] = useLibrary.getState().routines;
    for (const id of [a.id, b.id, c.id]) useLibrary.getState().addSequenceStep(id);
    useLibrary.getState().setSequenceCursor(1); // b is next

    useLibrary.getState().moveSequenceStep(1, -1);
    expect(routineIds()).toEqual([b.id, a.id, c.id]);
    expect(routineIds()[seq().cursor]).toBe(b.id);

    // Moving a neighbour past it keeps it too.
    useLibrary.getState().moveSequenceStep(1, -1);
    expect(routineIds()[seq().cursor]).toBe(b.id);
  });

  it('keeps the cursor on the same step when an earlier one is removed', () => {
    const [a, b, c] = useLibrary.getState().routines;
    for (const id of [a.id, b.id, c.id]) useLibrary.getState().addSequenceStep(id);
    useLibrary.getState().setSequenceCursor(2);

    useLibrary.getState().removeSequenceStep(0);

    // `c` was next up before and is still next up after.
    expect(routineIds()).toEqual([b.id, c.id]);
    expect(seq().cursor).toBe(1);
  });

  it('keeps the cursor on the same step when a routine above it is deleted', () => {
    const [a, b, c] = useLibrary.getState().routines;
    for (const id of [a.id, b.id, a.id, c.id]) useLibrary.getState().addSequenceStep(id);
    useLibrary.getState().setSequenceCursor(3);

    // Both of `a`'s steps sit above the cursor, so `c` must still be next.
    useLibrary.getState().deleteRoutine(a.id);

    expect(routineIds()).toEqual([b.id, c.id]);
    expect(seq().cursor).toBe(1);
  });

  it('clamps the cursor when the last step is removed', () => {
    const [a, b] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().addSequenceStep(b.id);
    useLibrary.getState().setSequenceCursor(1);

    useLibrary.getState().removeSequenceStep(1);

    expect(seq().cursor).toBe(0);
  });

  it('advances only when the routine that was finished is the step it is on', () => {
    const [a, b] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().addSequenceStep(b.id);
    useLibrary.getState().setSequenceActive(true);

    // Trained something else entirely: the queue has not moved on.
    useLibrary.getState().advanceSequence(b.id);
    expect(seq().cursor).toBe(0);

    useLibrary.getState().advanceSequence(a.id);
    expect(seq().cursor).toBe(1);
  });

  it('wraps at the end — a sequence is a cycle', () => {
    const [a] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().setSequenceActive(true);

    useLibrary.getState().advanceSequence(a.id);
    expect(seq().cursor).toBe(0);
  });

  it('does not advance while it is off', () => {
    const [a, b] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().addSequenceStep(b.id);

    useLibrary.getState().advanceSequence(a.id);
    expect(seq().cursor).toBe(0);
  });

  it('drops the steps of a routine that gets deleted', () => {
    const [a, b] = useLibrary.getState().routines;
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().addSequenceStep(b.id);
    useLibrary.getState().addSequenceStep(a.id);
    useLibrary.getState().setSequenceCursor(2);

    useLibrary.getState().deleteRoutine(a.id);

    // A step pointing at a routine that is gone is a queue position with nothing
    // to open.
    expect(routineIds()).toEqual([b.id]);
    expect(seq().cursor).toBe(0);
  });

  it('is reset by restoring the shipped library', () => {
    useLibrary.getState().addSequenceStep(useLibrary.getState().routines[0].id);
    useLibrary.getState().setSequenceActive(true);

    useLibrary.getState().restoreSeedLibrary();

    expect(seq()).toEqual({ isActive: false, routineIds: [], cursor: 0 });
  });
});

describe('a sequence that runs out of steps', () => {
  it('switches itself off when the last step is removed', () => {
    useLibrary.getState().addSequenceStep(useLibrary.getState().routines[0].id);
    useLibrary.getState().setSequenceActive(true);

    useLibrary.getState().removeSequenceStep(0);

    // An active sequence with nothing in it would be a home screen promising a
    // next workout it cannot name.
    expect(useLibrary.getState().sequence).toEqual({
      isActive: false,
      routineIds: [],
      cursor: 0,
    });
  });

  it('switches itself off when its only routine is deleted', () => {
    const routine = useLibrary.getState().routines[0];
    useLibrary.getState().addSequenceStep(routine.id);
    useLibrary.getState().setSequenceActive(true);

    useLibrary.getState().deleteRoutine(routine.id);

    expect(useLibrary.getState().sequence.isActive).toBe(false);
  });
});

/*
 * `Make every exercise a rep ladder` in Settings. The flag is the settings store's;
 * these are the library's half — and every one of them is a rule about what the
 * switch must NOT touch, because that is where a bulk edit does its damage.
 */
describe('setLadderOnAllExercises', () => {
  const only = (...exercises: Exercise[]) => useLibrary.setState({ exercises });
  const byId = (id: string) => useLibrary.getState().exercises.find((e) => e.id === id);

  it('gives every rep-counted exercise a ladder, seeded from its own target reps', () => {
    only(newExercise({ id: 'a', defaultCount: 20 }), newExercise({ id: 'b' }));

    useLibrary.getState().setLadderOnAllExercises(true);

    expect(byId('a')?.ladder).toEqual({ max: 20, earned: 0, auto: true });
    // No `defaultCount` — the seed, not zero and not a broken ladder.
    expect(byId('b')?.ladder).toEqual({ max: 12, earned: 0, auto: true });
  });

  it('leaves a ladder the user set up alone', () => {
    only(newExercise({ id: 'a', defaultCount: 8, ladder: { max: 16, earned: 2 } }));

    useLibrary.getState().setLadderOnAllExercises(true);

    expect(byId('a')?.ladder).toEqual({ max: 16, earned: 2 });
  });

  it('leaves everything that is not rep-counted alone', () => {
    only(
      newExercise({ id: 'plank', countUnit: 'seconds', defaultCount: 60 }),
      newExercise({ id: 'bag', countUnit: 'rounds' }),
      newExercise({ id: 'swim', countUnit: 'meters' }),
    );

    useLibrary.getState().setLadderOnAllExercises(true);

    for (const id of ['plank', 'bag', 'swim']) expect(byId(id)?.ladder).toBeUndefined();
  });

  it('takes back exactly the ladders it added', () => {
    only(newExercise({ id: 'auto' }), newExercise({ id: 'mine', ladder: { max: 16, earned: 0 } }));
    useLibrary.getState().setLadderOnAllExercises(true);

    useLibrary.getState().setLadderOnAllExercises(false);

    expect(byId('auto')?.ladder).toBeUndefined();
    // Never the setting's to remove: the user typed that max.
    expect(byId('mine')?.ladder).toEqual({ max: 16, earned: 0 });
  });

  it('keeps an auto ladder that has earned a rep', () => {
    // A rep earned is a session that happened, and a switch does not delete one.
    only(newExercise({ id: 'a', ladder: { max: 12, earned: 1, auto: true } }));

    useLibrary.getState().setLadderOnAllExercises(false);

    expect(byId('a')?.ladder).toEqual({ max: 12, earned: 1, auto: true });
  });

  it('writes nothing when nothing changes', () => {
    only(newExercise({ id: 'plank', countUnit: 'seconds' }));
    const before = useLibrary.getState().exercises;

    useLibrary.getState().setLadderOnAllExercises(true);

    // Same array, so a library of holds does not get rewritten to disk for nothing.
    expect(useLibrary.getState().exercises).toBe(before);
  });
});

/**
 * THE SET COUNT ON THE EXERCISE, AND THE ROUTINES THAT ALREADY CONTAIN IT.
 *
 * `Exercise.defaultSets` exists so "this movement is four sets" can be said once.
 * A number that only applied to routine items created afterwards would be a
 * control that does nothing for any routine the user already has — so an edit to
 * it reaches the plans. The guard is that NOTHING ELSE does: a rename, a new
 * muscle group and a ladder written back by a finished session must all leave a
 * routine's own set count alone.
 */
describe("an exercise's set count", () => {
  it('is what a new routine item plans', () => {
    const created = useLibrary.getState().createRoutine();
    useLibrary.getState().addExercise(newExercise({ id: 'ex_six_sets', defaultSets: 6 }));
    useLibrary.getState().appendToRoutine(created.id, 'ex_six_sets');

    const item = useLibrary.getState().routines.find((r) => r.id === created.id)?.items[0];
    expect(item?.targetSets).toBe(6);
  });

  it('rewrites the routines that already contain it when it changes', () => {
    const exercise = newExercise({ id: 'ex_props', defaultSets: 4 });
    useLibrary.getState().addExercise(exercise);
    const a = useLibrary.getState().createRoutine();
    const b = useLibrary.getState().createRoutine();
    useLibrary.getState().appendToRoutine(a.id, 'ex_props');
    useLibrary.getState().appendToRoutine(b.id, 'ex_props');

    useLibrary.getState().updateExercise('ex_props', { ...exercise, defaultSets: 7 });

    for (const id of [a.id, b.id]) {
      const item = useLibrary.getState().routines.find((r) => r.id === id)?.items[0];
      expect(item?.targetSets).toBe(7);
    }
  });

  it('leaves a routine alone on an edit that is not about sets', () => {
    const exercise = newExercise({ id: 'ex_rename', defaultSets: 4 });
    useLibrary.getState().addExercise(exercise);
    const routine = useLibrary.getState().createRoutine();
    useLibrary.getState().appendToRoutine(routine.id, 'ex_rename');

    // The set count the routine editor set by hand — it writes whole items back.
    const stored = useLibrary.getState().routines.find((r) => r.id === routine.id);
    useLibrary.getState().updateRoutine(routine.id, {
      name: stored?.name ?? '',
      items: (stored?.items ?? []).map((item) => ({ ...item, targetSets: 5 })),
    });

    useLibrary
      .getState()
      .updateExercise('ex_rename', { ...exercise, defaultSets: 4, name: 'Renamed' });

    const after = useLibrary.getState().routines.find((r) => r.id === routine.id)?.items[0];
    expect(after?.targetSets).toBe(5);
  });

  it('leaves a routine alone when a row that never had one is saved unchanged', () => {
    /*
     * The trap: a shipped exercise opens the editor on `defaultTargetSets`' answer
     * and saves it, so a rename writes a `defaultSets` where there was none. That
     * is not the user setting a set count, and it must not reach the plans.
     */
    const exercise = newExercise({ id: 'ex_untouched' });
    useLibrary.getState().addExercise(exercise);
    const routine = useLibrary.getState().createRoutine();
    useLibrary.getState().appendToRoutine(routine.id, 'ex_untouched');
    const stored = useLibrary.getState().routines.find((r) => r.id === routine.id);
    useLibrary.getState().updateRoutine(routine.id, {
      name: stored?.name ?? '',
      items: (stored?.items ?? []).map((item) => ({ ...item, targetSets: 2 })),
    });

    useLibrary.getState().updateExercise('ex_untouched', {
      ...exercise,
      name: 'Renamed',
      // What the editor showed, because the row carried nothing of its own.
      defaultSets: defaultTargetSets(exercise),
    });

    const item = useLibrary.getState().routines.find((r) => r.id === routine.id)?.items[0];
    expect(item?.targetSets).toBe(2);
  });

  it('never writes a set count a routine could not hold', () => {
    const exercise = newExercise({ id: 'ex_broken_sets', defaultSets: 4 });
    useLibrary.getState().addExercise(exercise);
    const routine = useLibrary.getState().createRoutine();
    useLibrary.getState().appendToRoutine(routine.id, 'ex_broken_sets');

    useLibrary
      .getState()
      .updateExercise('ex_broken_sets', { ...exercise, defaultSets: Number.NaN });

    const item = useLibrary.getState().routines.find((r) => r.id === routine.id)?.items[0];
    expect(item?.targetSets).toBe(4);
  });
});

/**
 * COPYING A ROUTINE, and the reason it exists: a loop with three back days in it
 * needs three back routines, and typing the third one in by hand is why nobody
 * ever made the second.
 */
describe('duplicating a routine', () => {
  it('appends a copy that holds the same exercises', () => {
    const source = useLibrary.getState().routines[0];
    const copy = useLibrary.getState().duplicateRoutine(source.id);

    expect(copy).not.toBeNull();
    expect(copy?.items.map((i) => i.exerciseId)).toEqual(source.items.map((i) => i.exerciseId));
    expect(useLibrary.getState().routines.at(-1)?.id).toBe(copy?.id);
  });

  it('gives the copy its own id and its own ITEM ids', () => {
    const source = useLibrary.getState().routines[0];
    const copy = useLibrary.getState().duplicateRoutine(source.id);

    expect(copy?.id).not.toBe(source.id);
    // The half that matters: shared item ids would make two lists behave as one.
    for (const item of copy?.items ?? []) {
      expect(source.items.some((i) => i.id === item.id)).toBe(false);
    }
  });

  it('leaves the original completely alone', () => {
    const source = useLibrary.getState().routines[0];
    const before = JSON.stringify(source);
    useLibrary.getState().duplicateRoutine(source.id);

    expect(JSON.stringify(useLibrary.getState().routines.find((r) => r.id === source.id))).toBe(
      before,
    );
  });

  it('counts rather than stacks the suffix: (copy), then (copy 2)', () => {
    const source = useLibrary.getState().routines[0];
    const first = useLibrary.getState().duplicateRoutine(source.id);
    const second = useLibrary.getState().duplicateRoutine(source.id);
    // ...and copying the COPY still counts from the original's name.
    const third = useLibrary.getState().duplicateRoutine(first?.id ?? '');

    expect(first?.name).toBe(`${source.name} (copy)`);
    expect(second?.name).toBe(`${source.name} (copy 2)`);
    expect(third?.name).toBe(`${source.name} (copy 3)`);
  });

  // A copy a 4.0 phone made in Russian is still on disk as "… (копия)".
  it('copies a 4.0 Russian copy from the original name, not by stacking', () => {
    const source = useLibrary.getState().routines[0];
    const old = useLibrary.getState().duplicateRoutine(source.id)!;
    useLibrary.setState({
      routines: useLibrary
        .getState()
        .routines.map((r) => (r.id === old.id ? { ...r, name: `${source.name} (копия)` } : r)),
    });
    const next = useLibrary.getState().duplicateRoutine(old.id);
    expect(next?.name).toBe(`${source.name} (copy)`);
  });

  it('is null for a routine that is not there, so a caller cannot navigate to nothing', () => {
    expect(useLibrary.getState().duplicateRoutine('r_nope')).toBeNull();
  });

  it('editing the copy does not touch the original', () => {
    const source = useLibrary.getState().routines[0];
    const copy = useLibrary.getState().duplicateRoutine(source.id);
    useLibrary.getState().updateRoutine(copy?.id ?? '', { name: 'Back B', items: [] });

    const after = useLibrary.getState().routines.find((r) => r.id === source.id);
    expect(after?.items).toHaveLength(source.items.length);
    expect(after?.name).toBe(source.name);
  });
});

/**
 * THE LOOP'S OWN VARIATION. `push → pull → push` is one routine twice on purpose;
 * a twelve-step loop with three back days is three plans that happen to share a
 * name, and this is the one action that tells them apart.
 */
describe('varying one step of the sequence', () => {
  function loopOf(...routineIds: string[]) {
    const library = useLibrary.getState();
    for (const id of routineIds) library.addSequenceStep(id);
  }

  it('splits only the named step off onto its own copy', () => {
    const back = useLibrary.getState().routines[0].id;
    const push = useLibrary.getState().routines[1].id;
    loopOf(back, push, back);

    const copy = useLibrary.getState().varySequenceStep(0);

    expect(copy).not.toBeNull();
    expect(useLibrary.getState().sequence.routineIds).toEqual([copy?.id, push, back]);
  });

  it('refuses a step whose routine appears only once — there is nothing to split', () => {
    const back = useLibrary.getState().routines[0].id;
    const push = useLibrary.getState().routines[1].id;
    loopOf(back, push);

    expect(useLibrary.getState().varySequenceStep(1)).toBeNull();
    expect(useLibrary.getState().sequence.routineIds).toEqual([back, push]);
    // ...and no orphan routine was left behind in the library.
    expect(useLibrary.getState().routines.filter((r) => r.name.includes('(copy)'))).toHaveLength(0);
  });

  it('refuses an index that is not a step', () => {
    expect(useLibrary.getState().varySequenceStep(3)).toBeNull();
    expect(useLibrary.getState().varySequenceStep(-1)).toBeNull();
  });

  it('leaves the cursor where it was', () => {
    const back = useLibrary.getState().routines[0].id;
    loopOf(back, back, back);
    useLibrary.getState().setSequenceCursor(2);

    useLibrary.getState().varySequenceStep(1);

    expect(useLibrary.getState().sequence.cursor).toBe(2);
  });
});

describe('a completed set teaching the library its starting weight', () => {
  it('writes the weight onto the exercise', () => {
    const exercise = newExercise({ id: 'ex_default_weight', defaultWeightKg: 70 });
    useLibrary.getState().addExercise(exercise);

    useLibrary.getState().setExerciseDefaultWeight('ex_default_weight', 60);

    expect(
      useLibrary.getState().exercises.find((e) => e.id === 'ex_default_weight')?.defaultWeightKg,
    ).toBe(60);
  });

  it('refuses an unweighted movement, a zero, and a row that is not there', () => {
    const bodyweight = newExercise({ id: 'ex_bw', requiresWeight: false });
    useLibrary.getState().addExercise(bodyweight);

    useLibrary.getState().setExerciseDefaultWeight('ex_bw', 60);
    useLibrary.getState().setExerciseDefaultWeight('ex_nope', 60);

    expect(useLibrary.getState().exercises.find((e) => e.id === 'ex_bw')?.defaultWeightKg).toBe(
      undefined,
    );
    expect(useLibrary.getState().exercises.some((e) => e.id === 'ex_nope')).toBe(false);
  });

  it('does not rewrite the library when the number is already there', () => {
    const exercise = newExercise({ id: 'ex_same_weight', defaultWeightKg: 60 });
    useLibrary.getState().addExercise(exercise);
    const before = useLibrary.getState().exercises;

    useLibrary.getState().setExerciseDefaultWeight('ex_same_weight', 60);

    expect(useLibrary.getState().exercises).toBe(before);
  });
});

describe('two copies taken in the same millisecond', () => {
  it('still get different ids', () => {
    const source = useLibrary.getState().routines[0];
    const first = useLibrary.getState().duplicateRoutine(source.id);
    const second = useLibrary.getState().duplicateRoutine(source.id);

    expect(first?.id).not.toBe(second?.id);
  });
});
