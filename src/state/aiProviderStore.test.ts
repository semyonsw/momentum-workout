import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it } from 'vitest';

import { sanitizeAi, useAi, type AiMessage } from './aiStore';

/**
 * The provider choice in the `ai` store — and the promise that matters most:
 * a phone that connected Gemini before there was a choice is STILL connected to
 * Gemini after the update, with its model, its last test and every chat, and
 * nothing to paste. Then: switching providers keeps each one's connection and
 * never touches the conversation.
 */

const question: AiMessage = { id: 'u1', role: 'user', text: 'How is bench?', at: '2026-12-01' };
const answer: AiMessage = {
  id: 'm1',
  role: 'model',
  blocks: [{ type: 'text', text: 'Up 5 kg.' }],
  raw: '{"blocks":[{"type":"text","text":"Up 5 kg."}]}',
  at: '2026-12-01',
};

/** The `ai` blob exactly as a Gemini-only build (4.1.2) wrote it. */
const LEGACY = {
  state: {
    provider: 'google',
    model: 'gemini-3.8-pro',
    status: 'ready',
    lastError: null,
    lastTestedAt: '2026-12-20T18:44:00.000Z',
    latencyMs: 812,
    chats: { Workout: [question, answer] },
    archive: { Workout: [] },
    proposals: {},
    unseenRoutineIds: [],
  },
  version: 1,
};

beforeEach(async () => {
  useAi.setState({
    ...sanitizeAi({}),
    pending: { Workout: false },
    retrying: { Workout: false },
  });
  await AsyncStorage.removeItem('ai');
});

async function relaunch(blob?: string) {
  const stored = blob ?? (await AsyncStorage.getItem('ai'));
  if (!stored) throw new Error('nothing was written');
  useAi.setState(sanitizeAi({}));
  await AsyncStorage.setItem('ai', stored);
  await useAi.persist.rehydrate();
}

describe('an existing Gemini user, after the update', () => {
  it('is still connected to Gemini, with the same model, test and chats', async () => {
    await relaunch(JSON.stringify(LEGACY));
    const s = useAi.getState();
    expect(s).toMatchObject({
      provider: 'google',
      model: 'gemini-3.8-pro',
      status: 'ready',
      lastTestedAt: '2026-12-20T18:44:00.000Z',
      latencyMs: 812,
    });
    expect(s.chats.Workout.map((m) => m.id)).toEqual(['u1', 'm1']);
    expect(s.connections.google).toMatchObject({ model: 'gemini-3.8-pro', status: 'ready' });
    expect(s.connections.openai).toEqual({
      model: 'gpt-6.2-sol',
      status: 'off',
      lastError: null,
      lastTestedAt: null,
      latencyMs: null,
    });
    expect(s.connections.anthropic).toMatchObject({ model: 'claude-sonnet-5-6', status: 'off' });
  });

  it('a fresh install, or garbage, defaults to Gemini, off', () => {
    for (const raw of [undefined, {}, { provider: 'gpt' }, { provider: 7, connections: 'x' }]) {
      const clean = sanitizeAi(raw);
      expect(clean.provider).toBe('google');
      expect(clean.status).toBe('off');
      expect(clean.model).toBe('gemini-3.8-flash');
    }
  });

  it('a malformed connection entry comes back fresh, never half-read', () => {
    const clean = sanitizeAi({
      provider: 'google',
      connections: {
        openai: { status: 'testing', model: '  ', latencyMs: 'fast' },
        anthropic: 'ready',
      },
    });
    expect(clean.connections.openai).toMatchObject({
      status: 'off',
      model: 'gpt-6.2-sol',
      latencyMs: null,
    });
    expect(clean.connections.anthropic.status).toBe('off');
  });
});

describe('switching providers', () => {
  it('files the current connection and brings the chosen one back', () => {
    useAi.getState().setModel('gemini-3.8-pro');
    useAi.getState().markReady(700);
    useAi.getState().setProvider('anthropic');
    expect(useAi.getState()).toMatchObject({
      provider: 'anthropic',
      model: 'claude-sonnet-5-6',
      status: 'off',
    });

    useAi.getState().markReady(1200);
    useAi.getState().setModel('claude-haiku-5-5');
    useAi.getState().setProvider('google');
    expect(useAi.getState()).toMatchObject({
      provider: 'google',
      model: 'gemini-3.8-pro',
      status: 'ready',
      latencyMs: 700,
    });
    useAi.getState().setProvider('anthropic');
    expect(useAi.getState()).toMatchObject({
      model: 'claude-haiku-5-5',
      status: 'ready',
      latencyMs: 1200,
    });
  });

  it('keeps every chat, past chat and suggestion', () => {
    useAi.getState().appendMessage('Workout', question);
    useAi.getState().appendMessage('Workout', answer);
    const before = useAi.getState();
    for (const id of ['openai', 'anthropic', 'google'] as const) {
      useAi.getState().setProvider(id);
      expect(useAi.getState().chats).toBe(before.chats);
      expect(useAi.getState().archive).toBe(before.archive);
      expect(useAi.getState().proposals).toBe(before.proposals);
    }
  });

  it('does not carry a test in progress to the next provider', () => {
    useAi.getState().markTesting();
    useAi.getState().setProvider('openai');
    expect(useAi.getState().connections.google.status).toBe('off');
  });

  it('survives a relaunch: the choice and every connection', async () => {
    useAi.getState().markReady(500);
    useAi.getState().setProvider('openai');
    useAi.getState().setModel('gpt-6-luna');
    useAi.getState().markReady(900);
    await relaunch();
    const s = useAi.getState();
    expect(s).toMatchObject({ provider: 'openai', model: 'gpt-6-luna', status: 'ready' });
    expect(s.connections.google).toMatchObject({ status: 'ready', latencyMs: 500 });
    useAi.getState().setProvider('google');
    expect(useAi.getState()).toMatchObject({ status: 'ready', model: 'gemini-3.8-flash' });
  });

  it('a disconnect turns off only the active provider', () => {
    useAi.getState().markReady(500);
    useAi.getState().setProvider('anthropic');
    useAi.getState().markReady(600);
    useAi.getState().markOff();
    useAi.getState().setProvider('google');
    expect(useAi.getState().status).toBe('ready');
  });

  it('markStillReady restores a working connection after a failed new key', () => {
    useAi.getState().markReady(500);
    useAi.getState().markTesting();
    useAi.getState().markStillReady();
    expect(useAi.getState()).toMatchObject({ status: 'ready', lastError: null, latencyMs: 500 });
  });
});
