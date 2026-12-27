import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * EDIT, THEN APPLY — END TO END. A scripted Gemini reply (sloppy where models
 * are sloppy: numbers as text, field names that are not the schema's, an id
 * that does not exist), the card it becomes, edits made on that card the way
 * its buttons make them (`editChange`, `removeSequenceStep`, `setSequenceNext`),
 * then `applyChanges` / `applySequence` through the SAME store actions the
 * screens call, and the one Undo — which must put the library back exactly.
 * Plus what survives a restart, and what the next turn tells the model.
 */
let storedKey: string | null = null;
vi.mock('../lib/ai/secureKey', () => ({
  getKey: async () => storedKey,
  setKey: async () => true,
  clearKey: async () => {
    storedKey = null;
  },
}));

import {
  applyChanges,
  applySequence,
  editChange,
  removeSequenceStep,
  sendMessage,
  setSequenceNext,
} from './aiActions';
import { sanitizeAi, useAi, type ChangesChatBlock, type SequenceChatBlock } from './aiStore';
import { useActiveWorkout } from './activeWorkoutStore';
import { __closeDb } from './historyDb';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';
import { useWorkoutHistory } from './workoutHistoryStore';
import { __resetDatabases } from '../../test/expoSqliteStub';
import type { Exercise, Routine } from '../types/models';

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
  exercise({ id: 'ex_row', name: 'Cable row', defaultCount: 10, defaultSets: 3 }),
  exercise({ id: 'ex_dips', name: 'Dips', defaultCount: 12, defaultSets: 3 }),
];

const routine = (id: string, name: string, ids: string[]): Routine => ({
  id,
  ownerId: 'u1',
  name,
  createdAt: CREATED,
  updatedAt: CREATED,
  items: ids.map((exerciseId, order) => ({
    id: `${id}_${order}`,
    exerciseId,
    order,
    targetSets: 3,
    targetRepsMax: 10,
  })),
});
const UPPER = routine('r_upper', 'Upper', ['ex_bench', 'ex_row', 'ex_dips']);
const LOWER = routine('r_lower', 'Lower', ['ex_row']);
const PULL = routine('r_pull', 'Pull', ['ex_row', 'ex_dips']);

/* Scripted Gemini, as in `aiEditsScenarios.test.ts`. */
type Answer = { status: number; body: unknown };
let answers: Answer[] = [];
let sent: string[] = [];

function answer(blocks: unknown[]): Answer {
  return {
    status: 200,
    body: { candidates: [{ content: { parts: [{ text: JSON.stringify({ blocks }) }] } }] },
  };
}
const changesReply = (items: unknown[]) =>
  answer([
    { type: 'text', text: 'Here is the card.' },
    { type: 'changes_proposal', changes: { items, why: 'As asked.' } },
  ]);

async function ask(items: unknown[]): Promise<string> {
  answers.push(changesReply(items));
  await sendMessage('Workout', 'do it');
  const last = useAi.getState().chats.Workout.at(-1)!;
  if (last.role !== 'model') throw new Error(`no answer: ${JSON.stringify(last)}`);
  return last.id;
}

function cardOf(id: string): ChangesChatBlock {
  const message = useAi.getState().chats.Workout.find((m) => m.id === id);
  const card =
    message?.role === 'model'
      ? message.blocks.find((b): b is ChangesChatBlock => b.type === 'changes')
      : undefined;
  if (!card) throw new Error('no card');
  return card;
}

function loopOf(id: string): SequenceChatBlock {
  const message = useAi.getState().chats.Workout.find((m) => m.id === id);
  const card =
    message?.role === 'model'
      ? message.blocks.find((b): b is SequenceChatBlock => b.type === 'sequence')
      : undefined;
  if (!card) throw new Error('no loop card');
  return card;
}

/** The row for a change, by its label — what a thumb aims at. */
function at(id: string, label: string, subject?: string): number {
  const row = cardOf(id).rows.find(
    (r) => r.label === label && (subject == null || r.subject === subject),
  );
  if (row?.at == null) throw new Error(`no row ${label}: ${JSON.stringify(cardOf(id).rows)}`);
  return row.at;
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const library = () => plain({ ...useLibrary.getState() });
const lines = (card: ChangesChatBlock) =>
  card.rows.map(
    (r) => `${r.subject} | ${r.label} | ${r.from} → ${r.to}${r.destructive ? ' !' : ''}`,
  );

beforeEach(() => {
  __resetDatabases();
  __closeDb();
  storedKey = 'AIzaSyTESTKEY-1234567890abcdef';
  answers = [];
  sent = [];
  useAi.setState({ ...sanitizeAi({}), pending: { Workout: false }, retrying: { Workout: false } });
  useAi.getState().markReady(500);
  useSettings.getState().resetToDefaults();
  useLibrary.getState().replaceLibrary({ exercises: EXERCISES, routines: [UPPER, LOWER, PULL] });
  useLibrary
    .getState()
    .replaceSequence({ isActive: true, routineIds: ['r_upper', 'r_lower'], cursor: 0 });
  useWorkoutHistory.setState({ workouts: [], numbering: null, loadFailed: false, ready: true });
  useActiveWorkout.getState().discardSession();
  vi.stubGlobal('fetch', async (_url: string, init: { body?: string }) => {
    sent.push(init?.body ?? '');
    const next = answers.shift();
    if (!next) throw new TypeError('Network request failed');
    return { status: next.status, text: async () => JSON.stringify(next.body) };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/* ------------------------------------------------------------------ */

describe('a new exercise on its own', () => {
  it('from a sloppy answer, corrected on the card, lands in the library and nowhere else', async () => {
    const before = library();
    const id = await ask([
      { target: 'Exercise', id: 'new_1', field: 'Create', name: 'Close grip press' },
      { target: 'exercise', id: 'new_1', field: 'default sets', number: '4' },
      { target: 'exercise', id: 'new_1', field: 'Reps', number: '10' },
      { target: 'exercise', id: 'new_1', field: 'rest', number: '75' },
      { target: 'exercise', id: 'new_1', field: 'muscle', text: 'Triceps, chest' },
      { target: 'exercise', id: 'ex_made_up', field: 'sets', number: 5 },
    ]);
    const card = cardOf(id);
    expect(card.dropped).toBe(1);
    expect(lines(card)).toEqual([
      'Close grip press | New exercise |  → Plates or machine',
      'Close grip press | Sets |  → 4',
      'Close grip press | Rep target |  → 10',
      expect.stringMatching(/^Close grip press \| Rest between sets \| .* → 1:15$/),
      expect.stringMatching(/^Close grip press \| Muscles \| /),
    ]);
    expect(card.rows.map((r) => r.at)).toEqual([0, 1, 2, 3, 4]);

    // The user fixes the name, wants one more set, and a little more rest.
    editChange('Workout', id, at(id, 'New exercise'), { kind: 'text', text: 'Close-grip bench' });
    editChange('Workout', id, at(id, 'Sets'), { kind: 'step', direction: 1 });
    editChange('Workout', id, at(id, 'Rest between sets'), { kind: 'step', direction: 1 });
    const edited = cardOf(id);
    expect(edited.edited).toBe(true);
    expect(lines(edited).slice(0, 4)).toEqual([
      'Close-grip bench | New exercise |  → Plates or machine',
      'Close-grip bench | Sets |  → 5',
      'Close-grip bench | Rep target |  → 10',
      expect.stringMatching(/ → 1:30$/),
    ]);
    expect(library()).toEqual(before); // still nothing written

    const applied = applyChanges('Workout', id)!;
    expect(applied.message).toBe('5 changes applied');
    const state = useLibrary.getState();
    const made = state.exercises.find((e) => e.name === 'Close-grip bench')!;
    expect(made).toMatchObject({
      requiresWeight: true,
      defaultSets: 5,
      defaultCount: 10,
      defaultRestSeconds: 90,
      muscleGroups: ['triceps', 'chest'],
    });
    expect(state.routines.some((r) => r.items.some((i) => i.exerciseId === made.id))).toBe(false);

    applied.undo();
    expect(library()).toEqual(before);
    expect(cardOf(id).status).toBe('pending');
  });

  it('switching the new exercise kind on the card creates it as that kind', async () => {
    const id = await ask([{ target: 'exercise', id: 'new_1', field: 'create', name: 'Hang' }]);
    editChange('Workout', id, 0, { kind: 'cycle' }); // weighted → bodyweight + extra
    editChange('Workout', id, 0, { kind: 'cycle' }); // → assisted
    editChange('Workout', id, 0, { kind: 'cycle' }); // → bodyweight reps
    editChange('Workout', id, 0, { kind: 'cycle' }); // → time
    expect(lines(cardOf(id))).toEqual(['Hang | New exercise |  → Time']);
    applyChanges('Workout', id);
    expect(useLibrary.getState().exercises.find((e) => e.name === 'Hang')).toMatchObject({
      requiresWeight: false,
      countUnit: 'seconds',
    });
  });
});

describe('exercise settings', () => {
  it('every number clamps where the editor clamps; a rename onto the same name is refused', async () => {
    const id = await ask([
      { target: 'exercise', id: 'ex_bench', field: 'rest_seconds', number: 885 },
      { target: 'exercise', id: 'ex_bench', field: 'name', text: 'Flat bench' },
      { target: 'exercise', id: 'ex_bench', field: 'start_weight', number: '62.5' },
      { target: 'exercise', id: 'ex_bench', field: 'cue', text: 'Arch' },
      { target: 'exercise', id: 'ex_dips', field: 'kind', text: 'weighted' },
    ]);
    const rest = at(id, 'Rest between sets');
    editChange('Workout', id, rest, { kind: 'step', direction: 1 });
    editChange('Workout', id, rest, { kind: 'step', direction: 1 });
    editChange('Workout', id, at(id, 'Name'), { kind: 'text', text: 'Bench press' });
    editChange('Workout', id, at(id, 'Start weight'), { kind: 'step', direction: -1 });
    editChange('Workout', id, at(id, 'Form cue'), { kind: 'text', text: '' });
    const card = cardOf(id);
    expect(card.changes).toEqual([
      { target: 'exercise', id: 'ex_bench', field: 'rest_seconds', value: 900 },
      { target: 'exercise', id: 'ex_bench', field: 'name', value: 'Flat bench' },
      { target: 'exercise', id: 'ex_bench', field: 'start_weight', value: 60 },
      { target: 'exercise', id: 'ex_bench', field: 'cue', value: '' },
      { target: 'exercise', id: 'ex_dips', field: 'kind', value: 'weighted' },
    ]);

    applyChanges('Workout', id);
    const bench = useLibrary.getState().exercises.find((e) => e.id === 'ex_bench')!;
    expect(bench).toMatchObject({
      name: 'Flat bench',
      defaultRestSeconds: 900,
      defaultWeightKg: 60,
    });
    expect(bench.cue).toBeUndefined();
    expect(useLibrary.getState().exercises.find((e) => e.id === 'ex_dips')).toMatchObject({
      requiresWeight: true,
      loadMode: 'external',
    });
  });
});

describe('deleting', () => {
  it('a deletion taken off the card is not made; the other is, and Undo restores it exactly', async () => {
    const before = library();
    const id = await ask([
      { target: 'routine', id: 'r_lower', field: 'delete' },
      { target: 'exercise', id: 'ex_row', field: 'remove' },
    ]);
    expect(lines(cardOf(id))).toEqual([
      'Lower | Delete routine |  → Deleted !',
      'Cable row | Delete exercise |  → Deleted !',
    ]);
    editChange('Workout', id, at(id, 'Delete exercise'), { kind: 'remove' });
    expect(lines(cardOf(id))).toEqual(['Lower | Delete routine |  → Deleted !']);

    const applied = applyChanges('Workout', id)!;
    const state = useLibrary.getState();
    expect(state.routines.map((r) => r.id)).toEqual(['r_upper', 'r_pull']);
    expect(state.exercises.some((e) => e.id === 'ex_row')).toBe(true);
    expect(state.sequence.routineIds).toEqual(['r_upper']);

    applied.undo();
    expect(library()).toEqual(before);
  });

  it('taking every change out discards the card — nothing is left to apply', async () => {
    const id = await ask([{ target: 'routine', id: 'r_lower', field: 'delete' }]);
    editChange('Workout', id, 0, { kind: 'remove' });
    expect(cardOf(id).status).toBe('discarded');
    expect(applyChanges('Workout', id)).toBeNull();
    expect(useLibrary.getState().routines).toHaveLength(3);
  });
});

describe('renaming and duplicating a routine', () => {
  it('both names retyped on the card are the names that land', async () => {
    const before = library();
    const id = await ask([
      { target: 'routine', id: 'r_upper', field: 'rename', text: 'Upper A' },
      { target: 'routine', id: 'r_pull', field: 'duplicate' },
    ]);
    editChange('Workout', id, at(id, 'Name'), { kind: 'text', text: 'Push day' });
    editChange('Workout', id, at(id, 'Duplicate this routine'), { kind: 'text', text: 'Pull B' });
    expect(lines(cardOf(id))).toEqual([
      'Upper | Name | Upper → Push day',
      'Pull | Duplicate this routine |  → Pull B',
    ]);
    const applied = applyChanges('Workout', id)!;
    const names = useLibrary.getState().routines.map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(['Push day', 'Pull', 'Pull B', 'Lower']));
    const copy = useLibrary.getState().routines.find((r) => r.name === 'Pull B')!;
    expect(copy.items.map((i) => i.exerciseId)).toEqual(['ex_row', 'ex_dips']);
    applied.undo();
    expect(library()).toEqual(before);
  });
});

describe('a routine row', () => {
  it('an exercise added at a place, its numbers stepped on the card, lands as shown', async () => {
    const id = await ask([
      { target: 'routine_item', id: 'r_pull', exerciseId: 'ex_bench', field: 'add', number: '1' },
      { target: 'routine_item', id: 'r_pull', exerciseId: 'ex_bench', field: 'sets', number: 4 },
      { target: 'routine_item', id: 'r_pull', exerciseId: 'ex_bench', field: 'reps', number: '6' },
      { target: 'routine_item', id: 'r_pull', exerciseId: 'ex_dips', field: 'move', number: 1 },
    ]);
    editChange('Workout', id, at(id, 'Sets'), { kind: 'step', direction: 1 });
    editChange('Workout', id, at(id, 'Reps'), { kind: 'step', direction: -1 });
    applyChanges('Workout', id);
    const pull = useLibrary.getState().routines.find((r) => r.id === 'r_pull')!;
    const bench = pull.items.find((i) => i.exerciseId === 'ex_bench')!;
    expect(bench).toMatchObject({ targetSets: 5, targetRepsMax: 5 });
    expect(pull.items.map((i) => i.exerciseId)).toEqual(['ex_dips', 'ex_bench', 'ex_row']);
  });

  it('taking the add out takes its numbers with it', async () => {
    const id = await ask([
      { target: 'routine_item', id: 'r_pull', exerciseId: 'ex_bench', field: 'add' },
      { target: 'routine_item', id: 'r_pull', exerciseId: 'ex_bench', field: 'sets', number: 4 },
      { target: 'routine', id: 'r_pull', field: 'rename', text: 'Pull A' },
    ]);
    editChange('Workout', id, 0, { kind: 'remove' });
    expect(lines(cardOf(id))).toEqual(['Pull | Name | Pull → Pull A']);
  });
});

describe('the loop card', () => {
  it('a step taken out and another made next, applied as edited, undone exactly', async () => {
    const before = library();
    answers.push(
      answer([
        { type: 'text', text: 'A three-step loop.' },
        {
          type: 'sequence_proposal',
          sequence: { routineIds: ['r_upper', 'r_pull', 'r_lower', 'r_upper'], next: 1, why: '.' },
        },
      ]),
    );
    await sendMessage('Workout', 'new loop');
    const id = useAi.getState().chats.Workout.at(-1)!.id;
    removeSequenceStep('Workout', id, 3);
    setSequenceNext('Workout', id, 2);
    expect(loopOf(id)).toMatchObject({
      routineIds: ['r_upper', 'r_pull', 'r_lower'],
      next: 2,
      edited: true,
    });
    applySequence('Workout', id)!;
    expect(useLibrary.getState().sequence).toMatchObject({
      isActive: true,
      routineIds: ['r_upper', 'r_pull', 'r_lower'],
      cursor: 2,
    });
    // Undo is the shell's toast; the action under it:
    useLibrary.getState().replaceSequence(before.sequence);
    expect(library()).toEqual(before);
  });

  it('the last step cannot be taken out, and a decided loop cannot be edited', async () => {
    answers.push(
      answer([
        { type: 'text', text: '.' },
        { type: 'sequence_proposal', sequence: { routineIds: ['r_pull'], next: 0, why: '.' } },
      ]),
    );
    await sendMessage('Workout', 'loop');
    const id = useAi.getState().chats.Workout.at(-1)!.id;
    removeSequenceStep('Workout', id, 0);
    expect(loopOf(id).routineIds).toEqual(['r_pull']);
    applySequence('Workout', id);
    setSequenceNext('Workout', id, 0);
    expect(loopOf(id).edited).toBeUndefined();
  });
});

describe('after the edit', () => {
  it('a decided card cannot be edited', async () => {
    const id = await ask([{ target: 'exercise', id: 'ex_dips', field: 'sets', number: 4 }]);
    applyChanges('Workout', id);
    editChange('Workout', id, 0, { kind: 'step', direction: 1 });
    expect(cardOf(id).changes[0]).toMatchObject({ value: 4 });
    expect(useLibrary.getState().exercises.find((e) => e.id === 'ex_dips')?.defaultSets).toBe(4);
  });

  it('an edited card survives a restart, still editable and still applicable', async () => {
    const id = await ask([
      { target: 'setting', field: 'rest_between_sets', number: 90 },
      { target: 'exercise', id: 'ex_dips', field: 'sets', number: 4 },
    ]);
    editChange('Workout', id, 0, { kind: 'remove' });
    const restored = sanitizeAi(plain(useAi.getState()));
    useAi.setState({ chats: restored.chats, archive: restored.archive });
    expect(cardOf(id)).toMatchObject({ edited: true, status: 'pending' });
    expect(cardOf(id).rows.map((r) => r.at)).toEqual([0]);
    editChange('Workout', id, 0, { kind: 'step', direction: 1 });
    applyChanges('Workout', id);
    expect(useLibrary.getState().exercises.find((e) => e.id === 'ex_dips')?.defaultSets).toBe(5);
  });

  it('the next turn tells the model the user edited the card before applying it', async () => {
    const id = await ask([{ target: 'exercise', id: 'ex_dips', field: 'sets', number: 4 }]);
    editChange('Workout', id, 0, { kind: 'step', direction: 1 });
    applyChanges('Workout', id);
    answers.push(answer([{ type: 'text', text: 'Noted.' }]));
    await sendMessage('Workout', 'thanks');
    const last = sent.at(-1)!;
    expect(last).toContain('APPLIED by the user');
    expect(last).toContain('EDITED the card first');
  });
});
