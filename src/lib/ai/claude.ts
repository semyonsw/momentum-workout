/**
 * The Anthropic (Claude) API, as data — the same jobs `gemini.ts` does for Google:
 *
 *   buildListRequest   GET  /v1/models     the key test, steps 1–2
 *   buildHelloRequest  POST /v1/messages   the key test, step 3
 *   buildChatRequest   POST /v1/messages   a chat turn
 *   parseChatResponse  content[*] → the JSON the model wrote, or why not
 *
 * ── ONE NON-STRICT TOOL, OFFERED, NOT FORCED ───────────────────────────────
 *
 * Two obvious ways to get JSON out of Claude were each rejected:
 *
 *   - A forced tool (`tool_choice: {type: 'tool'}`): the current Sonnet and Opus
 *     (5.5, 5.6) answer it with a 400.
 *   - JSON outputs (`output_config.format`): the schema is compiled into a
 *     grammar, and this one — a single block object whose every field is
 *     optional, because one object carries five block types — is far past the
 *     24 optional parameters Claude 5.5 models (Haiku 5.5 among them) allow, and
 *     at risk of "Schema is too complex for compilation" on 5.6. A 400 on every
 *     question is the whole chat gone.
 *
 * So the request offers ONE ordinary tool, `reply`, whose input schema is the
 * converted chat schema, with `tool_choice: auto` and a line in the system
 * prompt saying to answer through it. A non-strict tool is guidance, not a
 * grammar: nothing is compiled, nothing has a limit. The answer comes back as
 * the tool call's input — or, if the model writes the JSON as text instead, as
 * a text block; `parseChatResponse` reads both, and the validator in
 * `aiSchema.ts` is the contract either way, as it is for Gemini.
 *
 * ── NO TEMPERATURE, LOW EFFORT ─────────────────────────────────────────────
 *
 * Thinking is always on in these models and a non-default temperature is a 400,
 * so none is sent. `effort: 'low'` keeps a chat turn quick and cheap; the
 * questions are about the user's own log, which is all in the context, and a
 * phone waiting on a 90-second timeout is no place for the default `medium`.
 *
 * ── THE TURNS MUST ALTERNATE ───────────────────────────────────────────────
 *
 * Claude wants user and assistant turns in turn, starting with a user turn and
 * ending with one (a trailing assistant turn would be a prefill, which these
 * models refuse). `wire.windowed` already drops failed questions; `claudeMessages`
 * then merges anything still side by side, so a history this app did not expect
 * becomes one longer turn rather than a 400.
 *
 * The key travels in `x-api-key`, never in a URL; nothing here is logged.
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

export const ANTHROPIC_BASE = 'https://api.anthropic.com/v1';
export const ANTHROPIC_VERSION = '2023-06-01';

/**
 * Upper bound for one answer. Under 16k keeps a non-streamed request well inside
 * the API's own time limits; a long proposal is ~3k tokens of JSON.
 */
const MAX_TOKENS = 16000;

/** The schema as Claude wants it — converted once, at load. */
export const claudeSchema = toJsonSchema(responseSchema);

/** The one tool the answer goes through. */
export const REPLY_TOOL = {
  name: 'reply',
  description:
    'Your whole answer to the user, as the {"blocks":[...]} object described in your instructions. Call it exactly once.',
  input_schema: claudeSchema,
} as const;

/** Appended to the system prompt: where the answer goes. */
export const REPLY_RULE =
  'Answer by calling the `reply` tool exactly once, with the {"blocks":[...]} object as its input. Write nothing outside it.';

function headers(key: string): Record<string, string> {
  return {
    'x-api-key': key,
    'anthropic-version': ANTHROPIC_VERSION,
    'content-type': 'application/json',
  };
}

/** An Anthropic key, before the network is asked about it: `sk-ant-`. */
export function checkKeyShape(key: string, lang: Language): string | null {
  const trimmed = key.trim();
  if (trimmed === '') return t('Paste a Claude API key first.', lang);
  if (!trimmed.startsWith('sk-ant-')) {
    return t('Claude keys start with "sk-ant-". Check that the whole key was copied.', lang);
  }
  return null;
}

/** Steps 1 and 2: listing models costs nothing and needs a valid key. */
export function buildListRequest(key: string): HttpRequest {
  return { url: `${ANTHROPIC_BASE}/models?limit=1`, method: 'GET', headers: headers(key) };
}

/** Step 3: the smallest request that proves this key can use this model. */
export function buildHelloRequest(key: string, model: string): HttpRequest {
  return {
    url: `${ANTHROPIC_BASE}/messages`,
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify({
      model: model.trim(),
      max_tokens: 64,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
    }),
  };
}

export interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * The conversation as Claude accepts it: the context and its acknowledgement,
 * the history, the question — alternating, opening and closing on a user turn.
 * Two turns of the same role side by side are merged into one.
 */
export function claudeMessages(
  context: string,
  history: readonly HistoryTurn[],
  userText: string,
): ClaudeMessage[] {
  const raw: ClaudeMessage[] = [
    { role: 'user', content: contextTurn(context) },
    { role: 'assistant', content: READY },
    ...windowed(history).map((turn) => ({
      role: turn.role === 'model' ? ('assistant' as const) : ('user' as const),
      content: turn.text,
    })),
    { role: 'user', content: userText },
  ];
  return alternate(raw);
}

/** Merge same-role neighbours; never open on, or close on, an assistant turn. */
export function alternate(messages: readonly ClaudeMessage[]): ClaudeMessage[] {
  const out: ClaudeMessage[] = [];
  for (const message of messages) {
    if (message.content.trim() === '') continue;
    const last = out[out.length - 1];
    if (last && last.role === message.role) {
      out[out.length - 1] = { role: last.role, content: `${last.content}\n\n${message.content}` };
    } else {
      out.push({ ...message });
    }
  }
  while (out[0]?.role === 'assistant') out.shift();
  while (out[out.length - 1]?.role === 'assistant') out.pop();
  return out;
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
    url: `${ANTHROPIC_BASE}/messages`,
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify({
      model: model.trim(),
      max_tokens: MAX_TOKENS,
      system: `${systemPrompt}\n\n${REPLY_RULE}`,
      messages: claudeMessages(context, history, userText),
      tools: [REPLY_TOOL],
      tool_choice: { type: 'auto' },
      output_config: { effort: 'low' },
    }),
  };
}

/**
 * The `reply` tool's input — or, failing that, the text blocks joined — parsed
 * as JSON.
 *
 * `refusal` is the model declining; `max_tokens` is the answer running out of
 * room (a tool input cut off mid-object is not trusted either);
 * `schema_enforcement_failed` is an unreadable answer, discarded — which sends
 * it down the one repair re-ask. Thinking blocks are not the answer and are
 * skipped.
 */
export function parseChatResponse(body: unknown): ChatParse {
  const root = rec(body);
  if (!root || !Array.isArray(root.content)) return { ok: false, reason: 'shape' };
  if (root.stop_reason === 'refusal') return { ok: false, reason: 'safety' };
  if (root.stop_reason === 'schema_enforcement_failed') return { ok: false, reason: 'shape' };

  const truncated = root.stop_reason === 'max_tokens';
  const blocks = root.content.map(rec).filter((b): b is Record<string, unknown> => b != null);
  const tool = blocks.find((b) => b.type === 'tool_use' && rec(b.input));
  if (tool && truncated) return { ok: false, reason: 'length' };
  const text = tool
    ? JSON.stringify(tool.input)
    : blocks
        .filter((b) => b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text as string)
        .join('');
  return parseAnswerText(text, truncated);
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
  return mapHttpError('Anthropic', status, body, model, lang);
}

export function mapTransportFailure(kind: 'timeout' | 'network', lang: Language): string {
  return mapTransport('Anthropic', kind, lang);
}
