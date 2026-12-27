import { describe, expect, it } from 'vitest';

import {
  OPENAI_BASE,
  buildChatRequest,
  buildHelloRequest,
  buildListRequest,
  checkKeyShape,
  mapError,
  mapTransportFailure,
  openAiSchema,
  parseChatResponse,
  parseModelList,
} from './openai';
import { READY } from './wire';

/**
 * The OpenAI adapter: the exact request, and what it makes of the answers.
 */

const KEY = 'sk-proj-TESTKEY-0123456789abcdef';

const chat = (overrides: Partial<Parameters<typeof buildChatRequest>[0]> = {}) =>
  buildChatRequest({
    key: KEY,
    model: 'gpt-6.2-sol',
    systemPrompt: 'SYSTEM',
    context: '{"today":"2026-12-27"}',
    history: [],
    userText: 'How is my bench going?',
    ...overrides,
  });

describe('the requests', () => {
  it('sends the key as a Bearer token, never in a URL or body', () => {
    for (const request of [buildListRequest(KEY), buildHelloRequest(KEY, 'gpt-x'), chat()]) {
      expect(request.headers).toEqual({
        Authorization: `Bearer ${KEY}`,
        'Content-Type': 'application/json',
      });
      expect(request.url.startsWith(OPENAI_BASE)).toBe(true);
      expect(request.url).not.toContain(KEY);
      expect(request.body ?? '').not.toContain(KEY);
    }
  });

  it('tests a key with the free model list, then a tiny completion', () => {
    expect(buildListRequest(KEY)).toMatchObject({
      method: 'GET',
      url: 'https://api.openai.com/v1/models',
    });
    const hello = buildHelloRequest(KEY, 'gpt-6-luna');
    expect(hello).toMatchObject({
      method: 'POST',
      url: 'https://api.openai.com/v1/chat/completions',
    });
    expect(JSON.parse(hello.body!)).toEqual({
      model: 'gpt-6-luna',
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
      max_completion_tokens: 16,
    });
  });

  it('asks a chat turn for JSON in the converted schema, with no temperature', () => {
    const body = JSON.parse(
      chat({
        history: [
          { role: 'user', text: 'q1' },
          { role: 'model', text: '{"blocks":[]}' },
        ],
      }).body!,
    );
    expect(body).toEqual({
      model: 'gpt-6.2-sol',
      messages: [
        { role: 'system', content: 'SYSTEM' },
        { role: 'user', content: 'CONTEXT (JSON):\n{"today":"2026-12-27"}' },
        { role: 'assistant', content: READY },
        { role: 'user', content: 'q1' },
        { role: 'assistant', content: '{"blocks":[]}' },
        { role: 'user', content: 'How is my bench going?' },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'reply', schema: openAiSchema, strict: false },
      },
      max_completion_tokens: 16000,
    });
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('max_tokens');
  });
});

describe('reading an answer', () => {
  const completion = (message: Record<string, unknown>, finish = 'stop') => ({
    id: 'chatcmpl-1',
    object: 'chat.completion',
    model: 'gpt-6.2-sol',
    choices: [{ index: 0, message: { role: 'assistant', ...message }, finish_reason: finish }],
    usage: { prompt_tokens: 1200, completion_tokens: 80 },
  });

  it('parses the JSON in message.content', () => {
    const json = { blocks: [{ type: 'text', text: 'Bench is up 5 kg.' }] };
    expect(parseChatResponse(completion({ content: JSON.stringify(json), refusal: null }))).toEqual(
      { ok: true, json, raw: JSON.stringify(json) },
    );
  });

  it('reads content given as parts', () => {
    expect(
      parseChatResponse(completion({ content: [{ type: 'text', text: '{"blocks":[]}' }] })),
    ).toMatchObject({ ok: true, json: { blocks: [] } });
  });

  it('says a refusal, a filter and a cut-off apart from a broken shape', () => {
    expect(parseChatResponse(completion({ content: null, refusal: 'I can’t help.' }))).toEqual({
      ok: false,
      reason: 'safety',
    });
    expect(parseChatResponse(completion({ content: '' }, 'content_filter'))).toEqual({
      ok: false,
      reason: 'safety',
    });
    expect(parseChatResponse(completion({ content: '{"blocks":[{"ty' }, 'length'))).toEqual({
      ok: false,
      reason: 'length',
    });
  });

  it('reads a malformed body as the wrong shape, never a throw', () => {
    for (const body of [null, 'x', {}, { choices: [] }, completion({ content: '' })]) {
      expect(parseChatResponse(body)).toEqual({ ok: false, reason: 'shape' });
    }
  });

  it('lists model ids', () => {
    expect(parseModelList({ object: 'list', data: [{ id: 'gpt-6.2-sol' }, { id: null }] })).toEqual(
      ['gpt-6.2-sol'],
    );
  });
});

describe('keys and failures', () => {
  it('checks the key’s shape, and names a Claude key pasted here', () => {
    expect(checkKeyShape('', 'en')).toBe('Paste an OpenAI API key first.');
    expect(checkKeyShape('AIzaSyX', 'en')).toContain('sk-');
    expect(checkKeyShape('sk-ant-api03-x', 'en')).toBe(
      'That is a Claude key. Choose Claude above, or paste an OpenAI key.',
    );
    expect(checkKeyShape(KEY, 'en')).toBeNull();
    expect(checkKeyShape('sk-abc', 'en')).toBeNull();
  });

  it('names OpenAI, and OpenAI’s own words, in each failure', () => {
    const body = {
      error: { message: 'Incorrect API key provided.', type: 'invalid_request_error' },
    };
    expect(mapError(401, body, 'm', 'en')).toBe('OpenAI said: Incorrect API key provided.');
    expect(mapError(401, null, 'm', 'en')).toBe('OpenAI refused the key.');
    expect(mapError(404, null, 'gpt-x', 'en')).toBe('This key cannot use gpt-x.');
    expect(mapError(429, body, 'm', 'en')).toBe('The key works but is over its quota right now.');
    expect(mapError(503, null, 'm', 'en')).toBe(
      'The AI coach is overloaded right now. Try again in a minute.',
    );
    expect(mapError(502, null, 'm', 'en')).toBe(
      'OpenAI had a problem answering. Try again in a minute.',
    );
    expect(mapTransportFailure('network', 'en')).toBe(
      'Could not reach OpenAI. Check your connection.',
    );
  });
});
