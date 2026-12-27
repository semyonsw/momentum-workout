/**
 * The Gemini API, as data: the requests the app sends and what it makes of the
 * answers. Nothing in this file touches the network — `transport.ts` does the one
 * `fetch`, and everything here is a function a test can call.
 *
 *   buildListRequest   GET  /models?pageSize=…        the key test, steps 1–2
 *   buildHelloRequest  POST /models/{m}:generateContent  the key test, step 3
 *   buildChatRequest   POST /models/{m}:generateContent  a chat turn
 *   parseChatResponse  candidates[0] → the JSON the model wrote, or why not
 *   mapError           an HTTP status + body → one readable sentence
 *
 * ── STRAIGHT FROM THE PHONE, WITH THE KEY IN A HEADER ──────────────────────
 *
 * There is no server. The user's own Google AI key goes from this phone to
 * `generativelanguage.googleapis.com` and nowhere else, and it travels in
 * `x-goog-api-key` rather than in `?key=` — a query string is what ends up in a
 * proxy log, a crash report or a screenshot of an error, and a header is not.
 * A test pins that the key never appears in any URL built here.
 *
 * ── EVERY FAILURE IS A SENTENCE ────────────────────────────────────────────
 *
 * The person holding the phone did not write this request and cannot debug it.
 * So a 404 is "This key cannot use gemini-3.8-flash", a 429 is "over its quota",
 * and a 403 is Google's own message behind "Google said:", because Google's
 * sentence about a restricted key is better than any guess made here. The key
 * itself is never part of one.
 */

import { t, type Language } from '../i18n';
import { responseSchema } from './aiSchema';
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

/*
 * What used to live here and is now shared by all three providers (`wire.ts`),
 * re-exported so every import written for the Gemini-only app still resolves.
 */
export {
  CHAT_TIMEOUT_MS,
  HISTORY_TURNS,
  RETRY_DELAYS_MS,
  TEST_TIMEOUT_MS,
  alternating,
  isRetryable,
  mapParseFailure,
  maskKey,
  type ChatParse,
  type HistoryTurn,
  type HttpRequest,
} from './wire';

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

/** The default model id, kept in `aiStore` so it can be changed. */
export const DEFAULT_MODEL = 'gemini-3.8-flash';

/* ------------------------------------------------------------------ */
/* When Google has a bad moment                                        */
/* ------------------------------------------------------------------ */

/**
 * The model tried when the chosen one keeps failing on Google's side.
 *
 * `gemini-flash-latest` is Google's own alias for its current Flash model, so it
 * is the one id that cannot go stale in a build nobody updates. It is only ever
 * a fallback for a 5xx: a 404, a refused key or a quota is about the KEY, and a
 * different model would not help.
 *
 * ── WHY A 5xx IS RETRIED AND NOT SHOWN ─────────────────────────────────────
 *
 * `500 INTERNAL` and `503 UNAVAILABLE` ("the model is overloaded") are the two
 * errors Gemini returns most, they are Google's and not the request's — the same
 * body succeeds seconds later. Two quiet retries with a growing pause
 * (`RETRY_DELAYS_MS`) cover nearly all of them; the fallback model covers a
 * model that is having a bad hour; only then is the sentence shown.
 */
export const FALLBACK_MODEL = 'gemini-flash-latest';

/** A failure that another model might not have: a 5xx, not a timeout or the key. */
export function wantsFallback(result: { kind: string; status?: number }, model: string): boolean {
  if (result.kind !== 'response' || result.status == null || result.status < 500) return false;
  return model.trim().replace(/^models\//, '') !== FALLBACK_MODEL;
}

function headers(key: string): Record<string, string> {
  return { 'x-goog-api-key': key, 'Content-Type': 'application/json' };
}

/** `models/gemini-x` or `gemini-x` → the path segment, with nothing a URL cannot hold. */
function modelPath(model: string): string {
  const id = model.trim().replace(/^models\//, '');
  return `models/${encodeURIComponent(id)}`;
}

/**
 * A Google AI key, before the network is asked about it.
 *
 * Google's keys start `AIza`. A string that does not is a half-copied key, a
 * key from a different service, or a password manager's other field, and there
 * is no reason to send it to Google to find that out.
 */
export function checkKeyShape(key: string, lang: Language): string | null {
  const trimmed = key.trim();
  if (trimmed === '') return t('Paste a Google AI key first.', lang);
  if (!trimmed.startsWith('AIza')) {
    return t('Google keys start with "AIza". Check that the whole key was copied.', lang);
  }
  return null;
}

/** Steps 1 and 2 of the key test, and the model picker's list. */
export function buildListRequest(key: string, pageSize = 1): HttpRequest {
  return {
    url: `${GEMINI_BASE}/models?pageSize=${pageSize}`,
    method: 'GET',
    headers: headers(key),
  };
}

/** Step 3: the smallest request that proves this key can use this model. */
export function buildHelloRequest(key: string, model: string): HttpRequest {
  return {
    url: `${GEMINI_BASE}/${modelPath(model)}:generateContent`,
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }],
      generationConfig: { maxOutputTokens: 8 },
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
  const turns = windowed(history);

  return {
    url: `${GEMINI_BASE}/${modelPath(model)}:generateContent`,
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [
        { role: 'user', parts: [{ text: contextTurn(context) }] },
        { role: 'model', parts: [{ text: READY }] },
        ...turns.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
        { role: 'user', parts: [{ text: userText }] },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        // Low: the answers are edits of the user's own routines, where the same
        // question should get the same card, and 0.4 drifted between turns —
        // a removal kept in one proposal and dropped from the next.
        temperature: 0.2,
      },
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Reading what came back                                              */
/* ------------------------------------------------------------------ */

/**
 * `candidates[0].content.parts[*].text`, joined and parsed as JSON.
 *
 * `SAFETY` (and the prompt-level block, which arrives as `promptFeedback`) is its
 * own reason, because "the AI coach declined to answer that" is a different
 * sentence from "the answer came back in a shape I could not read" — the first
 * one means asking again will not help.
 */
export function parseChatResponse(body: unknown): ChatParse {
  const root = rec(body);
  if (!root) return { ok: false, reason: 'shape' };
  if (rec(root.promptFeedback)?.blockReason) return { ok: false, reason: 'safety' };

  const candidates = Array.isArray(root.candidates) ? root.candidates : [];
  const first = rec(candidates[0]);
  if (!first) return { ok: false, reason: 'shape' };
  const blocked = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'];
  if (blocked.includes(first.finishReason as string)) {
    return { ok: false, reason: 'safety' };
  }

  // A thinking model can return its reasoning as parts marked `thought: true`;
  // those are not the answer, and joined into it they break the JSON.
  const parts = rec(first.content)?.parts;
  const text = (Array.isArray(parts) ? parts : [])
    .filter((part) => rec(part)?.thought !== true)
    .map((part) => (typeof rec(part)?.text === 'string' ? (rec(part)?.text as string) : ''))
    .join('');
  return parseAnswerText(text, first.finishReason === 'MAX_TOKENS');
}

/** Ids from `GET /models` that can answer a chat, without the `models/` prefix. */
export function parseModelList(body: unknown): string[] {
  const models = rec(body)?.models;
  if (!Array.isArray(models)) return [];
  const out: string[] = [];
  for (const item of models) {
    const model = rec(item);
    if (!model || typeof model.name !== 'string') continue;
    const methods = Array.isArray(model.supportedGenerationMethods)
      ? model.supportedGenerationMethods
      : [];
    if (!methods.includes('generateContent')) continue;
    const id = model.name.replace(/^models\//, '');
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Failures                                                            */
/* ------------------------------------------------------------------ */

/** An HTTP failure as a sentence — `wire.mapHttpError` with Google named. */
export function mapError(status: number, body: unknown, model: string, lang: Language): string {
  return mapHttpError('Google', status, body, model, lang);
}

/** The two failures that never reached an HTTP status. */
export function mapTransportFailure(kind: 'timeout' | 'network', lang: Language): string {
  return mapTransport('Google', kind, lang);
}
