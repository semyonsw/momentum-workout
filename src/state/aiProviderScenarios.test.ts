import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * THE SAME CHAT, ANSWERED BY EACH OF THE THREE PROVIDERS.
 *
 * A user with only an OpenAI key, or only a Claude key, must get the whole AI
 * coach: the key test, routine proposals, settings cards with Apply and Undo,
 * the one repair re-ask, the error sentences. So every scenario here runs three
 * times — Gemini, OpenAI, Claude — with `fetch` scripted to answer in THAT
 * provider's real envelope, and asserts the app draws the SAME card each time.
 * Everything between the network and the screen is the real code.
 *
 * The keystore is native, so it is a map keyed by provider: which slot a key
 * lands in is part of what is asserted.
 */
const keystore: Record<string, string | null> = {};
vi.mock('../lib/ai/secureKey', () => ({
  getKey: async (provider = 'google') => keystore[provider] ?? null,
  setKey: async (value: string, provider = 'google') => {
    keystore[provider] = value;
    return true;
  },
  clearKey: async (provider = 'google') => {
    keystore[provider] = null;
  },
}));

import { applyChanges, disconnect, sendMessage, testKey } from './aiActions';
import { sanitizeAi, useAi, type ChangesChatBlock } from './aiStore';
import { useLibrary } from './libraryStore';
import { useSettings } from './settingsStore';
import { useWorkoutHistory } from './workoutHistoryStore';
import { PROVIDERS, PROVIDER_INFO, type ProviderId } from '../lib/ai/providers';
import type { Exercise, Routine } from '../types/models';

/* ------------------------------------------------------------------ */
/* The user's library                                                  */
/* ------------------------------------------------------------------ */

const CREATED = '2026-06-01T00:00:00.000Z';

function exercise(over: Partial<Exercise> & Pick<Exercise, 'id' | 'name'>): Exercise {
  return {
    ownerId: 'u1',
    muscleGroups: ['chest'],
    requiresWeight: true,
    countUnit: 'reps',
    loadMode: 'external',
    isUnilateral: false,
    isArchived: false,
    createdAt: CREATED,
    ...over,
  };
}

const EXERCISES: Exercise[] = [
  exercise({ id: 'ex_bench', name: 'Bench press', defaultWeightKg: 60, defaultRestSeconds: 120 }),
  exercise({ id: 'ex_row', name: 'Cable row', defaultWeightKg: 40 }),
  exercise({ id: 'ex_ohp', name: 'Overhead press', defaultWeightKg: 35 }),
];

const ROUTINE: Routine = {
  id: 'r_upper',
  ownerId: 'u1',
  name: 'Upper',
  createdAt: CREATED,
  updatedAt: CREATED,
  items: ['ex_bench', 'ex_row'].map((exerciseId, order) => ({
    id: `ui_${order}`,
    exerciseId,
    order,
    targetSets: 3,
    targetRepsMax: 10,
  })),
};

/* ------------------------------------------------------------------ */
/* Each provider's real envelope                                       */
/* ------------------------------------------------------------------ */

const KEYS: Record<ProviderId, string> = {
  google: 'AIzaSyTESTKEY-1234567890abcdef',
  openai: 'sk-proj-TESTKEY-1234567890abcdef',
  anthropic: 'sk-ant-api03-TESTKEY-1234567890',
};

const HOST: Record<ProviderId, string> = {
  google: 'https://generativelanguage.googleapis.com/v1beta/',
  openai: 'https://api.openai.com/v1/',
  anthropic: 'https://api.anthropic.com/v1/',
};

const COMPANY: Record<ProviderId, string> = {
  google: 'Google',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
};

type Answer = { status: number; body: unknown };

/** A 200 in `provider`'s envelope whose answer text is `text`. */
function envelope(provider: ProviderId, text: string): Answer {
  if (provider === 'openai') {
    return {
      status: 200,
      body: {
        id: 'chatcmpl-1',
        object: 'chat.completion',
        model: PROVIDER_INFO.openai.defaultModel,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: text, refusal: null },
            finish_reason: 'stop',
          },
        ],
      },
    };
  }
  if (provider === 'anthropic') {
    // Claude answers through the `reply` tool: its input IS the JSON.
    return {
      status: 200,
      body: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: PROVIDER_INFO.anthropic.defaultModel,
        stop_reason: 'tool_use',
        content: [
          { type: 'thinking', thinking: '', signature: 'sig' },
          { type: 'tool_use', id: 'toolu_1', name: 'reply', input: JSON.parse(text) },
        ],
      },
    };
  }
  return {
    status: 200,
    body: { candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] },
  };
}

const blocks = (provider: ProviderId, list: unknown[]) =>
  envelope(provider, JSON.stringify({ blocks: list }));

/** What the key test's list call returns for each provider. */
const LISTED: Record<ProviderId, unknown> = {
  google: { models: [] },
  openai: { object: 'list', data: [{ id: 'gpt-6.2-sol' }] },
  anthropic: { data: [{ id: 'claude-sonnet-5-6', type: 'model' }], has_more: true },
};

let answers: Answer[] = [];
const calls: { url: string; headers: Record<string, string>; body?: string }[] = [];

beforeEach(() => {
  for (const id of Object.keys(keystore)) delete keystore[id];
  answers = [];
  calls.length = 0;
  useAi.setState({
    ...sanitizeAi({}),
    pending: { Workout: false },
    retrying: { Workout: false },
  });
  useSettings.getState().resetToDefaults();
  useLibrary.getState().replaceLibrary({ exercises: EXERCISES, routines: [ROUTINE] });
  useWorkoutHistory.setState({ workouts: [] });
  vi.stubGlobal(
    'fetch',
    async (url: string, init: { headers: Record<string, string>; body?: string }) => {
      calls.push({ url, headers: init.headers, body: init.body });
      const next = answers.shift();
      if (!next) throw new TypeError('Network request failed');
      return { status: next.status, text: async () => JSON.stringify(next.body) };
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The user picked `provider` and its key passed — the state after Test & connect. */
function connect(provider: ProviderId) {
  useAi.getState().setProvider(provider);
  keystore[provider] = KEYS[provider];
  useAi.getState().markReady(400);
}

const lastMessage = () => useAi.getState().chats.Workout.at(-1)!;

/** The routine the model proposes: Upper with overhead press added. */
const PROPOSAL = {
  type: 'routine_proposal',
  proposal: {
    kind: 'edit',
    targetRoutineId: 'r_upper',
    name: 'Upper',
    why: 'Add a vertical press.',
    exercises: [
      {
        exerciseId: 'ex_bench',
        name: 'Bench press',
        sets: 3,
        reps: 10,
        weightKg: 60,
        change: 'same',
      },
      { exerciseId: 'ex_row', name: 'Cable row', sets: 3, reps: 10, weightKg: 40, change: 'same' },
      {
        exerciseId: 'ex_ohp',
        name: 'Overhead press',
        sets: 3,
        reps: 8,
        weightKg: 35,
        change: 'new',
      },
    ],
  },
};

/* ------------------------------------------------------------------ */

describe.each(PROVIDERS)('with only a %s key', (provider) => {
  const company = COMPANY[provider];

  it('Test & connect walks list → hello at the provider and stores the key in ITS slot', async () => {
    useAi.getState().setProvider(provider);
    answers = [
      { status: 200, body: LISTED[provider] },
      blocks(provider, [{ type: 'text', text: 'OK' }]),
    ];
    const steps: number[] = [];
    const result = await testKey(`  ${KEYS[provider]} `, (n) => steps.push(n));
    expect(result).toMatchObject({ ok: true });
    expect(steps).toEqual([1, 2, 3]);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.url.startsWith(HOST[provider])).toBe(true);
      expect(call.url).not.toContain(KEYS[provider]);
    }
    expect(keystore[provider]).toBe(KEYS[provider]);
    for (const other of PROVIDERS.filter((id) => id !== provider)) {
      expect(keystore[other] ?? null).toBeNull();
    }
  });

  it('a key of another provider is refused before any network', async () => {
    useAi.getState().setProvider(provider);
    const wrong = PROVIDERS.find((id) => id !== provider)!;
    const result = await testKey(KEYS[wrong], () => {});
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
    expect(keystore[provider] ?? null).toBeNull();
  });

  it('a refused key is said in the provider’s own words, and not stored', async () => {
    useAi.getState().setProvider(provider);
    answers = [{ status: 401, body: { error: { message: 'Invalid API key.' } } }];
    expect(await testKey(KEYS[provider], () => {})).toEqual({
      ok: false,
      error: `${company} said: Invalid API key.`,
    });
    expect(keystore[provider] ?? null).toBeNull();
  });

  it('a routine proposal becomes the same editable card', async () => {
    connect(provider);
    answers = [blocks(provider, [{ type: 'text', text: 'Here is Upper with a press.' }, PROPOSAL])];
    await sendMessage('Workout', 'Add a shoulder exercise to Upper');

    expect(calls).toHaveLength(1);
    expect(calls[0].url.startsWith(HOST[provider])).toBe(true);
    expect(calls[0].body).toContain('Add a shoulder exercise to Upper');
    expect(calls[0].body).not.toContain(KEYS[provider]);

    const message = lastMessage();
    if (message.role !== 'model') throw new Error(`expected an answer, got ${message.role}`);
    expect(message.blocks[0]).toEqual({ type: 'text', text: 'Here is Upper with a press.' });
    const card = message.blocks[1];
    if (card.type !== 'proposal') throw new Error('expected a proposal card');
    const stored = useAi.getState().proposals[card.proposalId];
    expect(stored.status).toBe('pending');
    expect(stored.proposal).toMatchObject({ kind: 'edit', targetRoutineId: 'r_upper' });
    expect(
      stored.proposal.rows.map((r) => [r.exerciseId, r.sets, r.reps, r.weightKg, r.removed]),
    ).toEqual([
      ['ex_bench', 3, 10, 60, false],
      ['ex_row', 3, 10, 40, false],
      ['ex_ohp', 3, 8, 35, false],
    ]);
  });

  it('a settings card applies, and Undo puts it back', async () => {
    connect(provider);
    answers = [
      blocks(provider, [
        {
          type: 'changes_proposal',
          changes: {
            items: [{ target: 'exercise', id: 'ex_bench', field: 'rest', number: 90 }],
            why: 'Shorter rests on bench.',
          },
        },
      ]),
    ];
    await sendMessage('Workout', 'Shorter rest on bench');
    const message = lastMessage();
    if (message.role !== 'model') throw new Error('expected an answer');
    const card = message.blocks[0] as ChangesChatBlock;
    expect(card).toMatchObject({
      type: 'changes',
      status: 'pending',
      why: 'Shorter rests on bench.',
    });
    expect(card.rows).toHaveLength(1);

    const applied = applyChanges('Workout', message.id);
    expect(applied).not.toBeNull();
    const bench = () => useLibrary.getState().exercises.find((e) => e.id === 'ex_bench')!;
    expect(bench().defaultRestSeconds).toBe(90);
    applied!.undo();
    expect(bench().defaultRestSeconds).toBe(120);
  });

  it('an unreadable reply is asked ONCE more, and the second answer shown', async () => {
    connect(provider);
    answers = [
      envelope(provider, JSON.stringify({ nothing: 'here' })),
      blocks(provider, [{ type: 'text', text: 'Bench is up 5 kg.' }]),
    ];
    await sendMessage('Workout', 'How is bench?');
    expect(calls).toHaveLength(2);
    expect(calls[1].body).toContain('Your previous reply could not be read');
    expect(lastMessage()).toMatchObject({
      role: 'model',
      blocks: [{ type: 'text', text: 'Bench is up 5 kg.' }],
    });
  });

  it('a refused key mid-chat names the provider, with Try again', async () => {
    connect(provider);
    answers = [{ status: 403, body: { error: { message: 'Key revoked.' } } }];
    await sendMessage('Workout', 'How is bench?');
    expect(lastMessage()).toMatchObject({
      role: 'error',
      text: `${company} said: Key revoked.`,
      retry: 'How is bench?',
    });
  });

  it('an overload is retried quietly, then answered', async () => {
    connect(provider);
    const overloaded = provider === 'anthropic' ? 529 : 503;
    answers = [
      { status: overloaded, body: { error: { message: 'Overloaded' } } },
      blocks(provider, [{ type: 'text', text: 'Mon, Wed, Fri.' }]),
    ];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const turn = sendMessage('Workout', 'Suggest a schedule');
      for (let i = 0; i < 5; i += 1) await vi.advanceTimersByTimeAsync(2000);
      await turn;
    } finally {
      vi.useRealTimers();
    }
    expect(calls).toHaveLength(2);
    expect(lastMessage()).toMatchObject({ role: 'model' });
  });

  it('without its key, the chat asks for THIS provider’s key', async () => {
    useAi.getState().setProvider(provider);
    await sendMessage('Workout', 'Hello');
    expect(calls).toHaveLength(0);
    expect(lastMessage()).toMatchObject({
      role: 'error',
      text: `Connect a ${PROVIDER_INFO[provider].label} key in Settings first.`,
    });
  });

  it('Disconnect removes only this provider’s key', async () => {
    for (const id of PROVIDERS) keystore[id] = KEYS[id];
    connect(provider);
    await disconnect();
    expect(useAi.getState().status).toBe('off');
    expect(keystore[provider]).toBeNull();
    for (const other of PROVIDERS.filter((id) => id !== provider)) {
      expect(keystore[other]).toBe(KEYS[other]);
    }
  });
});

describe('switching providers mid-conversation', () => {
  it('keeps the chat, and the next provider receives it as history', async () => {
    connect('google');
    answers = [blocks('google', [{ type: 'text', text: 'Bench is up 5 kg.' }])];
    await sendMessage('Workout', 'How is bench?');

    connect('anthropic');
    answers = [blocks('anthropic', [{ type: 'text', text: 'Row is steady.' }])];
    await sendMessage('Workout', 'And row?');

    expect(useAi.getState().chats.Workout.map((m) => m.role)).toEqual([
      'user',
      'model',
      'user',
      'model',
    ]);
    expect(calls[1].url.startsWith(HOST.anthropic)).toBe(true);
    const body = JSON.parse(calls[1].body!);
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
      'user',
    ]);
    expect(body.messages[2].content).toBe('How is bench?');
    expect(body.messages[3].content).toContain('Bench is up 5 kg.');
    expect(body.messages[4].content).toBe('And row?');
  });
});

describe('Claude answering in text instead of through the tool', () => {
  it('is still read, and draws the same card', async () => {
    connect('anthropic');
    answers = [
      {
        status: 200,
        body: {
          type: 'message',
          role: 'assistant',
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: JSON.stringify({ blocks: [PROPOSAL] }) }],
        },
      },
    ];
    await sendMessage('Workout', 'Add a shoulder exercise to Upper');
    const message = lastMessage();
    if (message.role !== 'model') throw new Error('expected an answer');
    expect(message.blocks[0].type).toBe('proposal');
    const body = JSON.parse(calls[0].body!);
    expect(body.tools[0].name).toBe('reply');
    expect(body.tool_choice).toEqual({ type: 'auto' });
  });
});
