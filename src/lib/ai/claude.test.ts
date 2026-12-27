import { describe, expect, it } from 'vitest';

import {
  ANTHROPIC_BASE,
  alternate,
  buildChatRequest,
  buildHelloRequest,
  buildListRequest,
  checkKeyShape,
  claudeMessages,
  claudeSchema,
  REPLY_RULE,
  REPLY_TOOL,
  mapError,
  mapTransportFailure,
  parseChatResponse,
  parseModelList,
} from './claude';
import { HISTORY_TURNS, READY } from './wire';

/**
 * The Anthropic adapter: the exact request, and what it makes of the answers.
 * The two properties nobody would notice breaking are that the key never
 * reaches a URL or a body, and that the turns alternate — Claude answers a
 * conversation with two user turns side by side, or ending on an assistant
 * turn, with a 400.
 */

const KEY = 'sk-ant-api03-TESTKEY-0123456789abcdef';

const chat = (overrides: Partial<Parameters<typeof buildChatRequest>[0]> = {}) =>
  buildChatRequest({
    key: KEY,
    model: 'claude-sonnet-5-6',
    systemPrompt: 'SYSTEM',
    context: '{"today":"2026-12-27"}',
    history: [],
    userText: 'How is my bench going?',
    ...overrides,
  });

describe('the requests', () => {
  it('sends the key in x-api-key with the API version, never in a URL or body', () => {
    for (const request of [buildListRequest(KEY), buildHelloRequest(KEY, 'claude-x'), chat()]) {
      expect(request.headers).toEqual({
        'x-api-key': KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      });
      expect(request.url.startsWith(ANTHROPIC_BASE)).toBe(true);
      expect(request.url).not.toContain(KEY);
      expect(request.body ?? '').not.toContain(KEY);
    }
  });

  it('tests a key with a free model list, then a tiny message', () => {
    expect(buildListRequest(KEY)).toMatchObject({
      method: 'GET',
      url: 'https://api.anthropic.com/v1/models?limit=1',
    });
    const hello = buildHelloRequest(KEY, ' claude-haiku-5-5 ');
    expect(hello).toMatchObject({ method: 'POST', url: 'https://api.anthropic.com/v1/messages' });
    expect(JSON.parse(hello.body!)).toEqual({
      model: 'claude-haiku-5-5',
      max_tokens: 64,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
    });
  });

  it('offers one non-strict reply tool — not forced, no compiled schema, no temperature', () => {
    const request = chat();
    expect(request).toMatchObject({ method: 'POST', url: 'https://api.anthropic.com/v1/messages' });
    const body = JSON.parse(request.body!);
    expect(body).toEqual({
      model: 'claude-sonnet-5-6',
      max_tokens: 16000,
      system: `SYSTEM\n\n${REPLY_RULE}`,
      messages: [
        { role: 'user', content: 'CONTEXT (JSON):\n{"today":"2026-12-27"}' },
        { role: 'assistant', content: READY },
        { role: 'user', content: 'How is my bench going?' },
      ],
      tools: [{ name: 'reply', description: REPLY_TOOL.description, input_schema: claudeSchema }],
      tool_choice: { type: 'auto' },
      output_config: { effort: 'low' },
    });
    // A forced tool is a 400 on Sonnet/Opus 5.5+; a compiled JSON-output schema
    // this optional-heavy is past Claude 5.5's limits; a temperature is a 400.
    expect(body.tools[0]).not.toHaveProperty('strict');
    expect(body.output_config).not.toHaveProperty('format');
    expect(body).not.toHaveProperty('temperature');
  });
});

describe('the turns alternate', () => {
  it('carries the history as user/assistant turns between the context and the question', () => {
    const messages = claudeMessages(
      '{}',
      [
        { role: 'user', text: 'q1' },
        { role: 'model', text: '{"blocks":[]}' },
      ],
      'q2',
    );
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user']);
    expect(messages.map((m) => m.content).slice(2)).toEqual(['q1', '{"blocks":[]}', 'q2']);
  });

  it('drops a question that never got an answer', () => {
    const messages = claudeMessages(
      '{}',
      [
        { role: 'user', text: 'failed' },
        { role: 'user', text: 'q1' },
        { role: 'model', text: 'a1' },
        { role: 'user', text: 'unanswered, about to be asked again' },
      ],
      'q2',
    );
    expect(messages.map((m) => m.content).slice(2)).toEqual(['q1', 'a1', 'q2']);
    expect(messages.at(-1)?.role).toBe('user');
  });

  it('never opens the window on an assistant turn, however long the chat', () => {
    const history = Array.from({ length: 31 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'model') as 'user' | 'model',
      text: `t${i}`,
    }));
    const messages = claudeMessages('{}', history, 'now');
    for (let i = 1; i < messages.length; i += 1) {
      expect(messages[i].role).not.toBe(messages[i - 1].role);
    }
    expect(messages.length).toBeLessThanOrEqual(HISTORY_TURNS + 3);
    expect(messages[0].role).toBe('user');
  });

  it('`alternate` merges neighbours of one role and trims a leading or trailing assistant', () => {
    expect(
      alternate([
        { role: 'assistant', content: 'stray' },
        { role: 'user', content: 'a' },
        { role: 'user', content: 'b' },
        { role: 'assistant', content: '' },
        { role: 'assistant', content: 'c' },
        { role: 'user', content: 'd' },
        { role: 'assistant', content: 'prefill' },
      ]),
    ).toEqual([
      { role: 'user', content: 'a\n\nb' },
      { role: 'assistant', content: 'c' },
      { role: 'user', content: 'd' },
    ]);
  });
});

describe('reading an answer', () => {
  const answer = (over: Record<string, unknown>) => ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-6',
    stop_reason: 'end_turn',
    usage: { input_tokens: 1200, output_tokens: 80 },
    ...over,
  });

  it('reads the JSON from the text block, skipping thinking', () => {
    const json = { blocks: [{ type: 'text', text: 'Bench is up 5 kg.' }] };
    const parsed = parseChatResponse(
      answer({
        content: [
          { type: 'thinking', thinking: '', signature: 'sig' },
          { type: 'text', text: JSON.stringify(json) },
        ],
      }),
    );
    expect(parsed).toEqual({ ok: true, json, raw: JSON.stringify(json) });
  });

  it('does not trust a tool input cut off by max_tokens', () => {
    expect(
      parseChatResponse(
        answer({
          stop_reason: 'max_tokens',
          content: [{ type: 'tool_use', name: 'reply', input: { blocks: [] } }],
        }),
      ),
    ).toEqual({ ok: false, reason: 'length' });
  });

  it('reads the reply tool’s input, the shape an answer normally comes in', () => {
    const json = { blocks: [{ type: 'text', text: 'Hi' }] };
    expect(
      parseChatResponse(
        answer({
          stop_reason: 'tool_use',
          content: [{ type: 'tool_use', name: 'reply', input: json }],
        }),
      ),
    ).toMatchObject({ ok: true, json });
  });

  it('says a refusal, a cut-off and a schema failure apart', () => {
    expect(parseChatResponse(answer({ stop_reason: 'refusal', content: [] }))).toEqual({
      ok: false,
      reason: 'safety',
    });
    expect(
      parseChatResponse(
        answer({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"blocks":[{"ty' }] }),
      ),
    ).toEqual({ ok: false, reason: 'length' });
    expect(
      parseChatResponse(answer({ stop_reason: 'schema_enforcement_failed', content: [] })),
    ).toEqual({ ok: false, reason: 'shape' });
  });

  it('reads a malformed body as the wrong shape, never a throw', () => {
    for (const body of [null, 'oops', {}, { content: 'x' }, answer({ content: [] })]) {
      expect(parseChatResponse(body)).toEqual({ ok: false, reason: 'shape' });
    }
  });

  it('lists model ids', () => {
    expect(
      parseModelList({ data: [{ id: 'claude-sonnet-5-6', type: 'model' }, { id: 7 }, {}] }),
    ).toEqual(['claude-sonnet-5-6']);
    expect(parseModelList(null)).toEqual([]);
  });
});

describe('keys and failures', () => {
  it('checks the key’s shape before any network', () => {
    expect(checkKeyShape('', 'en')).toBe('Paste a Claude API key first.');
    expect(checkKeyShape('sk-proj-abc', 'en')).toContain('sk-ant-');
    expect(checkKeyShape(`  ${KEY}\n`, 'en')).toBeNull();
  });

  it('names Anthropic, and Anthropic’s own words, in each failure', () => {
    const body = {
      type: 'error',
      error: { type: 'authentication_error', message: 'invalid x-api-key' },
    };
    expect(mapError(401, body, 'm', 'en')).toBe('Anthropic said: invalid x-api-key');
    expect(mapError(403, null, 'm', 'en')).toBe('Anthropic refused the key.');
    expect(mapError(404, null, 'claude-x', 'en')).toBe('This key cannot use claude-x.');
    expect(mapError(429, body, 'm', 'en')).toBe('The key works but is over its quota right now.');
    expect(mapError(529, null, 'm', 'en')).toBe(
      'The AI coach is overloaded right now. Try again in a minute.',
    );
    expect(mapError(500, null, 'm', 'en')).toBe(
      'Anthropic had a problem answering. Try again in a minute.',
    );
    expect(mapTransportFailure('network', 'en')).toBe(
      'Could not reach Anthropic. Check your connection.',
    );
    expect(mapTransportFailure('timeout', 'en')).toBe(
      'Anthropic took too long to answer. Try again.',
    );
  });
});
