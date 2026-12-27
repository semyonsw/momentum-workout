/**
 * What every provider's wire format has in common: the request as data, the
 * history as alternating turns, the text of an answer read as JSON, and an HTTP
 * failure said as one sentence. `gemini.ts`, `openai.ts` and `claude.ts` build
 * their own request bodies and read their own response envelopes; everything
 * after "here is the text the model wrote" is decided once, here.
 *
 * ── WHY ONE READER FOR THREE ENVELOPES ─────────────────────────────────────
 *
 * The three APIs wrap an answer differently (`candidates[0].content.parts`,
 * `choices[0].message.content`, `content[*].text`), and that is all each adapter
 * unwraps. What a model does INSIDE the text — fence it, put a sentence either
 * side of it, answer in prose — is the same habit whoever made the model, and a
 * reader written three times would be fixed in one copy and not the others.
 *
 * ── ONE SET OF SENTENCES, THE COMPANY NAMED ────────────────────────────────
 *
 * "Google said: …" was the chat's error before there was a second provider.
 * It is now "{company} said: …", filled with Google, OpenAI or Anthropic, so a
 * Gemini user reads exactly the words they read before and a Claude user is not
 * told that Google refused their key. Nothing here ever includes the key.
 *
 * Pure: no network, no store. `transport.ts` does the one `fetch`.
 */

import { t, type Language } from '../i18n';

export interface HttpRequest {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
}

/**
 * 90 s for a chat turn, 10 s for each step of the key test.
 *
 * 90 since the context became the WHOLE log rather than a 24,000-character
 * window of it: a year of sessions is ~100k tokens, and a thinking model reads
 * that before its first token. A slow answer is still an answer; a timeout is a
 * question asked again, with the same wait again.
 */
export const CHAT_TIMEOUT_MS = 90_000;
export const TEST_TIMEOUT_MS = 10_000;

/** How long to wait before each retry of a chat turn: 1.2 s, then 3 s. */
export const RETRY_DELAYS_MS = [1200, 3000] as const;

/** How many earlier messages of this section's chat travel with a new question. */
export const HISTORY_TURNS = 10;

/**
 * A failure worth asking again: the provider's side, or a turn that ran out of
 * time. 529 is Anthropic's "overloaded"; the others are everyone's 5xx. A 429,
 * a 4xx and no network are not retried — the same request would fail the same way.
 */
export function isRetryable(result: { kind: string; status?: number }): boolean {
  if (result.kind === 'timeout') return true;
  if (result.kind !== 'response' || result.status == null) return false;
  return [500, 502, 503, 504, 529].includes(result.status);
}

/** `AIza••••••••••3kQ2` — enough to recognise, not enough to use. */
export function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '•'.repeat(trimmed.length);
  return `${trimmed.slice(0, 4)}••••••••••${trimmed.slice(-4)}`;
}

/* ------------------------------------------------------------------ */
/* The history                                                         */
/* ------------------------------------------------------------------ */

/** One earlier message of the chat. Model turns are their raw JSON. */
export interface HistoryTurn {
  role: 'user' | 'model';
  text: string;
}

/**
 * The history as strictly alternating user/model pairs.
 *
 * Gemini and Claude refuse a conversation whose turns do not alternate, and a
 * real chat does not: a question that failed (no signal, a timeout) has no model
 * turn after it, so asking the next one puts two user turns side by side. The
 * unanswered question is dropped — it has no answer to be context for — and so
 * is a trailing question, because the new one is about to follow it.
 */
export function alternating(history: readonly HistoryTurn[]): HistoryTurn[] {
  const out: HistoryTurn[] = [];
  for (const turn of history) {
    if (out.length > 0 && out[out.length - 1].role === turn.role) out[out.length - 1] = turn;
    else out.push(turn);
  }
  while (out.length > 0 && out[out.length - 1].role === 'user') out.pop();
  return out;
}

/**
 * The turns that travel with a question: alternating, the last `HISTORY_TURNS`,
 * and opening on a user turn — they follow the priming model turn (`READY`), and
 * the window may have cut mid-exchange.
 */
export function windowed(history: readonly HistoryTurn[]): HistoryTurn[] {
  const turns = alternating(history).slice(-HISTORY_TURNS);
  if (turns[0]?.role === 'model') turns.shift();
  return turns;
}

/**
 * The canned model reply that acknowledges the context.
 *
 * The CONTEXT goes in as the first USER turn rather than into the system prompt.
 * The system prompt is the same for every question; the context is rebuilt from
 * the stores on every turn — and keeping the two apart is what lets the history
 * that follows read as a conversation about data the model has already seen.
 */
export const READY = JSON.stringify({ blocks: [{ type: 'text', text: 'Ready.' }] });

/** The context as the first user turn says it. */
export const contextTurn = (context: string) => `CONTEXT (JSON):\n${context}`;

/* ------------------------------------------------------------------ */
/* Reading what came back                                              */
/* ------------------------------------------------------------------ */

export type ChatParse =
  /** `json` is the parsed object; `raw` is the text, kept for the next turn's history. */
  { ok: true; json: unknown; raw: string } | { ok: false; reason: 'safety' | 'shape' | 'length' };

type Rec = Record<string, unknown>;
export const rec = (value: unknown): Rec | null =>
  typeof value === 'object' && value !== null ? (value as Rec) : null;

/**
 * The text a model wrote, as JSON — whatever the envelope it came in.
 *
 * `truncated` is the provider's "ran out of tokens" (`MAX_TOKENS`, `length`,
 * `max_tokens`): an unterminated object is then "the answer ran out of room",
 * not "a shape I could not read", which would send the user asking the same
 * long question again.
 */
export function parseAnswerText(text: string, truncated: boolean): ChatParse {
  const raw = text.trim();
  if (raw === '') return { ok: false, reason: truncated ? 'length' : 'shape' };

  // A model asked for JSON occasionally fences it anyway.
  const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return { ok: true, json: JSON.parse(unfenced), raw: unfenced };
  } catch {
    // Cut off mid-answer: nothing below can make an unterminated object whole.
    if (truncated) return { ok: false, reason: 'length' };
  }

  // The JSON with a sentence either side of it ("Here you go: {...}").
  const embedded = embeddedJson(unfenced);
  if (embedded !== undefined) return { ok: true, json: embedded, raw: JSON.stringify(embedded) };

  // No JSON at all: the model answered in prose. That IS an answer, and
  // `validateBlocks` reads a bare string as one text block. Re-wrapped for the
  // history, so the next turn shows the model the shape it was meant to use.
  if (!/^[[{]/.test(unfenced)) {
    return {
      ok: true,
      json: unfenced,
      raw: JSON.stringify({ blocks: [{ type: 'text', text: unfenced }] }),
    };
  }
  return { ok: false, reason: 'shape' };
}

/** The outermost `{...}` or `[...]` inside some text that parses, if any. */
function embeddedJson(value: string): unknown {
  for (const [open, close] of [
    ['{', '}'],
    ['[', ']'],
  ] as const) {
    const start = value.indexOf(open);
    const end = value.lastIndexOf(close);
    if (start === -1 || end <= start) continue;
    try {
      return JSON.parse(value.slice(start, end + 1));
    } catch {
      // Try the other bracket.
    }
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Failures                                                            */
/* ------------------------------------------------------------------ */

/**
 * The provider's own `error.message`, if the body carries one. All three put it
 * there: Google `{error:{code,message}}`, OpenAI `{error:{message,type}}`,
 * Anthropic `{type:'error', error:{type,message}}`.
 */
export function apiMessage(body: unknown): string | null {
  const message = rec(rec(body)?.error)?.message;
  if (typeof message !== 'string' || message.trim() === '') return null;
  // One sentence, not a stack: these messages can run to a paragraph of links.
  const trimmed = message.trim();
  return trimmed.length > 220 ? `${trimmed.slice(0, 219)}…` : trimmed;
}

/**
 * An HTTP failure as the sentence shown under the key field or in the chat.
 *
 * 400 / 401 / 403 are the provider's words: an invalid key, a key restricted to
 * other APIs, a project with billing off — the provider says which, precisely,
 * and this does not. 503 and 529 are an overload: the same request succeeds a
 * minute later, and the user should hear that, not that something broke.
 */
export function mapHttpError(
  company: string,
  status: number,
  body: unknown,
  model: string,
  lang: Language,
): string {
  if (status === 404) return t('This key cannot use {model}.', lang, { model });
  if (status === 429) return t('The key works but is over its quota right now.', lang);
  if (status === 400 || status === 401 || status === 403) {
    const said = apiMessage(body);
    return said
      ? t('{company} said: {message}', lang, { company, message: said })
      : t('{company} refused the key.', lang, { company });
  }
  if (status === 503 || status === 529) {
    return t('The AI coach is overloaded right now. Try again in a minute.', lang);
  }
  if (status >= 500) {
    return t('{company} had a problem answering. Try again in a minute.', lang, { company });
  }
  const said = apiMessage(body);
  return said
    ? t('{company} said: {message}', lang, { company, message: said })
    : t('{company} answered with error {status}.', lang, { company, status });
}

/** The two failures that never reached an HTTP status. */
export function mapTransport(company: string, kind: 'timeout' | 'network', lang: Language): string {
  return kind === 'timeout'
    ? t('{company} took too long to answer. Try again.', lang, { company })
    : t('Could not reach {company}. Check your connection.', lang, { company });
}

/** The chat's three ways for a 200 to still be unusable. */
export function mapParseFailure(reason: 'safety' | 'shape' | 'length', lang: Language): string {
  if (reason === 'safety') return t('The AI coach declined to answer that.', lang);
  if (reason === 'length') {
    return t('The answer ran out of room before it finished. Try a narrower question.', lang);
  }
  return t('The answer came back in a shape I could not read. Try asking again.', lang);
}
