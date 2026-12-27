/**
 * The OpenAI API, as data — the same four jobs `gemini.ts` does for Google:
 *
 *   buildListRequest   GET  /v1/models                the key test, steps 1–2
 *   buildHelloRequest  POST /v1/chat/completions      the key test, step 3
 *   buildChatRequest   POST /v1/chat/completions      a chat turn
 *   parseChatResponse  choices[0].message → the JSON the model wrote, or why not
 *
 * ── CHAT COMPLETIONS, NOT RESPONSES ────────────────────────────────────────
 *
 * Chat Completions takes the conversation as a list of role-tagged messages,
 * which is exactly the shape the other two providers already get, and every
 * current GPT model answers on it with `response_format: json_schema`. The
 * Responses API's extra (server-side state, built-in tools) is nothing this chat
 * uses, and the one restriction OpenAI notes for Chat Completions — tool calling
 * — is irrelevant: the answer is JSON in the message, not a tool call.
 *
 * ── NO TEMPERATURE ─────────────────────────────────────────────────────────
 *
 * Gemini is sent 0.2. The current GPT models are reasoning models, and several
 * refuse any temperature but the default with a 400 — so none is sent, and the
 * schema plus the low-drift prompt carry the consistency instead.
 * `max_completion_tokens` rather than `max_tokens` for the same reason: it is
 * the one the reasoning models accept, and it counts the hidden reasoning too,
 * so it is generous.
 *
 * The key is a Bearer token in a header, never in a URL; nothing here is logged.
 */

import { t, type Language } from '../i18n';
import { responseSchema } from './aiSchema';
import { toJsonSchema } from './jsonSchema';
import {
  READY,
  contextTurn,
  mapHttpError,
  mapTransport,
  parseAnswerText,
  rec,
  windowed,
  type ChatParse,
  type HistoryTurn,
  type HttpRequest,
} from './wire';

export const OPENAI_BASE = 'https://api.openai.com/v1';

/**
 * Upper bound for one answer, reasoning included. A long proposal is ~3k
 * tokens of JSON; the rest is room for the model to think before writing it.
 */
const MAX_COMPLETION_TOKENS = 16000;

/** The schema as OpenAI wants it — converted once, at load. */
export const openAiSchema = toJsonSchema(responseSchema);

function headers(key: string): Record<string, string> {
  return { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
}

/**
 * An OpenAI key, before the network is asked about it: `sk-` (and `sk-proj-`
 * for project keys). An Anthropic key starts `sk-ant-` — the same prefix — and
 * is the likeliest wrong paste on a screen that offers both, so it is named.
 */
export function checkKeyShape(key: string, lang: Language): string | null {
  const trimmed = key.trim();
  if (trimmed === '') return t('Paste an OpenAI API key first.', lang);
  if (trimmed.startsWith('sk-ant-')) {
    return t('That is a Claude key. Choose Claude above, or paste an OpenAI key.', lang);
  }
  if (!trimmed.startsWith('sk-')) {
    return t('OpenAI keys start with "sk-". Check that the whole key was copied.', lang);
  }
  return null;
}

/** Steps 1 and 2: listing models is free and needs nothing but a valid key. */
export function buildListRequest(key: string): HttpRequest {
  return { url: `${OPENAI_BASE}/models`, method: 'GET', headers: headers(key) };
}

/** Step 3: the smallest request that proves this key can use this model. */
export function buildHelloRequest(key: string, model: string): HttpRequest {
  return {
    url: `${OPENAI_BASE}/chat/completions`,
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify({
      model: model.trim(),
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
      max_completion_tokens: 16,
    }),
  };
}

export function buildChatRequest(params: {
  key: string;
  model: string;
  systemPrompt: string;
  context: string;
  history: readonly HistoryTurn[];
  userText: string;
}): HttpRequest {
  const { key, model, systemPrompt, context, history, userText } = params;
  return {
    url: `${OPENAI_BASE}/chat/completions`,
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify({
      model: model.trim(),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: contextTurn(context) },
        { role: 'assistant', content: READY },
        ...windowed(history).map((turn) => ({
          role: turn.role === 'model' ? 'assistant' : 'user',
          content: turn.text,
        })),
        { role: 'user', content: userText },
      ],
      response_format: {
        type: 'json_schema',
        // `strict: false`: strict mode demands every property in `required`,
        // and this schema's block object is deliberately all-optional.
        json_schema: { name: 'reply', schema: openAiSchema, strict: false },
      },
      max_completion_tokens: MAX_COMPLETION_TOKENS,
    }),
  };
}

/**
 * `choices[0].message.content`, parsed as JSON.
 *
 * A `refusal` (structured outputs report one there instead of content) and a
 * `content_filter` finish are the model declining; `length` is the answer
 * running out of room.
 */
export function parseChatResponse(body: unknown): ChatParse {
  const choices = rec(body)?.choices;
  const first = rec(Array.isArray(choices) ? choices[0] : null);
  if (!first) return { ok: false, reason: 'shape' };
  const message = rec(first.message);
  if (first.finish_reason === 'content_filter') return { ok: false, reason: 'safety' };
  if (typeof message?.refusal === 'string' && message.refusal.trim() !== '') {
    return { ok: false, reason: 'safety' };
  }
  const content = message?.content;
  // Content is a string; a few models return it as parts — read those too.
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content
            .map((part) => (typeof rec(part)?.text === 'string' ? (rec(part)?.text as string) : ''))
            .join('')
        : '';
  return parseAnswerText(text, first.finish_reason === 'length');
}

/** The model ids `GET /v1/models` returned. */
export function parseModelList(body: unknown): string[] {
  const data = rec(body)?.data;
  if (!Array.isArray(data)) return [];
  return data
    .map((item) => rec(item)?.id)
    .filter((id): id is string => typeof id === 'string' && id !== '');
}

export function mapError(status: number, body: unknown, model: string, lang: Language): string {
  return mapHttpError('OpenAI', status, body, model, lang);
}

export function mapTransportFailure(kind: 'timeout' | 'network', lang: Language): string {
  return mapTransport('OpenAI', kind, lang);
}
