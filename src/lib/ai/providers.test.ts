import { describe, expect, it } from 'vitest';

import {
  PROVIDERS,
  PROVIDER_INFO,
  asProvider,
  buildChat,
  buildModelListRequest,
  buildTestRequests,
  checkKeyShape,
  fallbackModel,
  mapError,
  mapTransportFailure,
  parseChat,
  type ProviderId,
} from './providers';
import { keySlot } from './secureKey';
import { send } from './transport';
import { isRetryable } from './wire';

/**
 * The three providers behind one set of calls — and each adapter driven through
 * the real `send` with a stubbed fetch, so the path from "the network answered
 * X" to "the chat says Y" is held for Gemini, OpenAI and Claude alike.
 */

const KEYS: Record<ProviderId, string> = {
  google: 'AIzaSyTESTKEY-1234567890abcdef',
  openai: 'sk-proj-TESTKEY-1234567890abcdef',
  anthropic: 'sk-ant-api03-TESTKEY-1234567890',
};

const ANSWER = { blocks: [{ type: 'text', text: 'Bench is up 5 kg.' }] };

/** A realistic 200 for each provider, carrying `json` as the model's answer. */
function success(provider: ProviderId, json: unknown = ANSWER): unknown {
  const text = JSON.stringify(json);
  if (provider === 'openai') {
    return {
      id: 'chatcmpl-1',
      object: 'chat.completion',
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: text, refusal: null },
          finish_reason: 'stop',
        },
      ],
    };
  }
  if (provider === 'anthropic') {
    return {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      stop_reason: 'end_turn',
      content: [
        { type: 'thinking', thinking: '', signature: 's' },
        { type: 'text', text },
      ],
    };
  }
  return { candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] };
}

const COMPANY: Record<ProviderId, string> = {
  google: 'Google',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
};

const HOST: Record<ProviderId, string> = {
  google: 'https://generativelanguage.googleapis.com/',
  openai: 'https://api.openai.com/',
  anthropic: 'https://api.anthropic.com/',
};

const params = (provider: ProviderId) => ({
  key: KEYS[provider],
  model: PROVIDER_INFO[provider].defaultModel,
  systemPrompt: 'SYSTEM',
  context: '{}',
  history: [],
  userText: 'q',
});

type Reply = { status: number; text: string } | 'offline';
const fetchWith = (reply: Reply) => async () => {
  if (reply === 'offline') throw new TypeError('Network request failed');
  return { status: reply.status, text: async () => reply.text };
};

describe('the provider table', () => {
  it('offers exactly Gemini, OpenAI and Claude, in that order', () => {
    expect(PROVIDERS.map((id) => PROVIDER_INFO[id].label)).toEqual(['Gemini', 'OpenAI', 'Claude']);
  });

  it('has the default models', () => {
    expect(PROVIDER_INFO.google.defaultModel).toBe('gemini-3.8-flash');
    expect(PROVIDER_INFO.anthropic.defaultModel).toBe('claude-sonnet-5-6');
    expect(PROVIDER_INFO.anthropic.models).toEqual([
      'claude-sonnet-5-6',
      'claude-haiku-5-5',
      'claude-opus-5-6',
    ]);
    expect(PROVIDER_INFO.openai.defaultModel).toBe('gpt-6.2-sol');
    for (const id of PROVIDERS) {
      expect(PROVIDER_INFO[id].models[0]).toBe(PROVIDER_INFO[id].defaultModel);
    }
  });

  it('reads any stored value as a provider, Gemini when unknown', () => {
    expect(asProvider('openai')).toBe('openai');
    expect(asProvider('anthropic')).toBe('anthropic');
    for (const value of ['google', undefined, null, 'GEMINI', 7]) {
      expect(asProvider(value)).toBe('google');
    }
  });

  it('keeps one keystore slot per provider, Google’s the slot it always was', () => {
    expect(keySlot()).toBe('ai.google.apiKey');
    expect(keySlot('google')).toBe('ai.google.apiKey');
    expect(keySlot('openai')).toBe('ai.openai.apiKey');
    expect(keySlot('anthropic')).toBe('ai.anthropic.apiKey');
  });

  it('checks each key against its own provider', () => {
    for (const id of PROVIDERS) {
      expect(checkKeyShape(id, KEYS[id], 'en')).toBeNull();
      for (const other of PROVIDERS.filter((o) => o !== id)) {
        // `sk-ant-` starts with `sk-`, but OpenAI names it as a Claude key.
        expect(checkKeyShape(id, KEYS[other], 'en')).not.toBeNull();
      }
    }
  });

  it('only Gemini asks for its model list, and only Gemini falls back', () => {
    expect(buildModelListRequest('google', KEYS.google)?.url).toContain('pageSize=100');
    expect(buildModelListRequest('openai', KEYS.openai)).toBeNull();
    expect(buildModelListRequest('anthropic', KEYS.anthropic)).toBeNull();
    const failed = { kind: 'response', status: 503 };
    expect(fallbackModel('google', failed, 'gemini-3.8-flash')).toBe('gemini-flash-latest');
    expect(fallbackModel('openai', failed, 'gpt-6.2-sol')).toBeNull();
    expect(fallbackModel('anthropic', failed, 'claude-sonnet-5-6')).toBeNull();
  });

  it('retries Anthropic’s 529 like any overload', () => {
    expect(isRetryable({ kind: 'response', status: 529 })).toBe(true);
    expect(isRetryable({ kind: 'response', status: 401 })).toBe(false);
  });
});

describe.each(PROVIDERS)('%s, through the real transport', (provider) => {
  const company = COMPANY[provider];

  it('sends every request to its own host, the key in a header only', () => {
    const { list, hello } = buildTestRequests(provider, KEYS[provider], 'm');
    for (const request of [list, hello, buildChat(provider, params(provider))]) {
      expect(request.url.startsWith(HOST[provider])).toBe(true);
      expect(request.url).not.toContain(KEYS[provider]);
      expect(request.body ?? '').not.toContain(KEYS[provider]);
      expect(Object.values(request.headers).some((v) => v.includes(KEYS[provider]))).toBe(true);
    }
  });

  it('reads a 200 into the answer', async () => {
    const result = await send(
      buildChat(provider, params(provider)),
      1000,
      fetchWith({ status: 200, text: JSON.stringify(success(provider)) }),
    );
    expect(result).toMatchObject({ kind: 'response', status: 200 });
    if (result.kind !== 'response') throw new Error('no response');
    expect(parseChat(provider, result.body)).toEqual({
      ok: true,
      json: ANSWER,
      raw: JSON.stringify(ANSWER),
    });
  });

  it('turns a 401 into the provider’s own words', async () => {
    const result = await send(
      buildChat(provider, params(provider)),
      1000,
      fetchWith({ status: 401, text: JSON.stringify({ error: { message: 'bad key' } }) }),
    );
    if (result.kind !== 'response') throw new Error('no response');
    expect(mapError(provider, result.status, result.body, 'm', 'en')).toBe(
      `${company} said: bad key`,
    );
  });

  it('turns a 429 into the quota sentence and a 5xx into a retry', async () => {
    for (const [status, sentence, retry] of [
      [429, 'The key works but is over its quota right now.', false],
      [500, `${company} had a problem answering. Try again in a minute.`, true],
      [503, 'The AI coach is overloaded right now. Try again in a minute.', true],
    ] as const) {
      const result = await send(
        buildChat(provider, params(provider)),
        1000,
        fetchWith({ status, text: '<html>error page</html>' }),
      );
      expect(result).toEqual({ kind: 'response', status, body: null });
      if (result.kind !== 'response') throw new Error('no response');
      expect(mapError(provider, result.status, result.body, 'm', 'en')).toBe(sentence);
      expect(isRetryable(result)).toBe(retry);
    }
  });

  it('names the provider when the network is down', async () => {
    const result = await send(buildChat(provider, params(provider)), 1000, fetchWith('offline'));
    expect(result).toEqual({ kind: 'network' });
    expect(mapTransportFailure(provider, 'network', 'en')).toBe(
      `Could not reach ${company}. Check your connection.`,
    );
  });

  it('reads a malformed 200 as the wrong shape — never a throw', async () => {
    for (const text of ['not json', '{}', '{"choices":[],"content":[],"candidates":[]}']) {
      const result = await send(
        buildChat(provider, params(provider)),
        1000,
        fetchWith({ status: 200, text }),
      );
      if (result.kind !== 'response') throw new Error('no response');
      expect(parseChat(provider, result.body)).toEqual({ ok: false, reason: 'shape' });
    }
  });

  it('reads a fenced answer with a sentence around it, as every model sometimes writes', () => {
    const fenced = 'Sure! ```json\n' + JSON.stringify(ANSWER) + '\n```';
    const body = success(provider);
    const text = JSON.stringify(body).replace(
      JSON.stringify(JSON.stringify(ANSWER)),
      JSON.stringify(fenced),
    );
    expect(parseChat(provider, JSON.parse(text))).toMatchObject({ ok: true, json: ANSWER });
  });
});
