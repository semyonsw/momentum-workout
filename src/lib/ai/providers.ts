/**
 * The three AI providers — Gemini, OpenAI, Claude — behind one set of calls, so
 * `aiActions` asks "build the chat request for the active provider" and never
 * branches on which one it is.
 *
 *   PROVIDER_INFO        label, company, models, key wording — what the screens say
 *   checkKeyShape        a key of the wrong shape never reaches the network
 *   buildTestRequests    the key test's list + hello, per provider
 *   buildChat            one chat turn
 *   parseChat            the provider's envelope → `ChatParse`
 *   mapError / mapTransportFailure   the same sentences, the company named
 *   fallbackModel        the model a 5xx falls back to (Gemini only)
 *
 * ── WHY A TABLE AND THREE ADAPTERS, NOT A CLASS PER PROVIDER ───────────────
 *
 * Everything a provider differs in is data (a URL, a header, an envelope) and
 * pure functions over it, like the rest of `lib/ai`. A record keyed by id keeps
 * that testable without instances, and adding a fourth is one entry here and one
 * file beside `gemini.ts`, with the compiler naming every place that must know.
 *
 * ── THE IDS ARE STORAGE ────────────────────────────────────────────────────
 *
 * `google` was persisted in the `ai` store as `provider` since the first AI
 * build, back when it was the only value. It stays the id (and the default), so
 * every phone that connected Gemini is still connected Gemini after the update.
 *
 * ── THE MODEL LISTS ────────────────────────────────────────────────────────
 *
 * Gemini's list is asked of Google once the key works, as before. OpenAI and
 * Anthropic each return dozens of ids, most of them not chat models (images,
 * audio, embeddings, older snapshots), so those two offer a short fixed list of
 * current chat models instead, the first being the default. A model the user
 * picked that later disappears is a 404, said as "This key cannot use {model}".
 */

import type { Language } from '../i18n';
import * as claude from './claude';
import * as gemini from './gemini';
import * as openai from './openai';
import type { ChatParse, HistoryTurn, HttpRequest } from './wire';

export type ProviderId = 'google' | 'openai' | 'anthropic';

export const PROVIDERS: readonly ProviderId[] = ['google', 'openai', 'anthropic'];

export interface ProviderInfo {
  id: ProviderId;
  /** The name on the picker: "Gemini", "OpenAI", "Claude". */
  label: string;
  /** Who runs it — "Google said: …", "Could not reach Anthropic". */
  company: string;
  /** The heading over the test: "Google Gemini". */
  title: string;
  defaultModel: string;
  /** The picker's choices when the provider is not asked for its list. */
  models: readonly string[];
  /** The key field's label (`t()`-wrapped where it is shown). */
  keyLabel: string;
  /** The key field's placeholder: the prefix a real key starts with. */
  keyPlaceholder: string;
  /** Where to make a key — the help line under the field. */
  keyHelp: string;
  /** What the empty-clipboard line tells the user to copy from. */
  keySource: string;
}

export const PROVIDER_INFO: Record<ProviderId, ProviderInfo> = {
  google: {
    id: 'google',
    label: 'Gemini',
    company: 'Google',
    title: 'Google Gemini',
    defaultModel: gemini.DEFAULT_MODEL,
    models: [gemini.DEFAULT_MODEL],
    keyLabel: 'Google AI API key',
    keyPlaceholder: 'AIza…',
    keyHelp:
      'Create one in Google AI Studio → Get API key. It is stored on this phone only and sent to nobody but Google.',
    keySource: 'The clipboard is empty. Copy the key in Google AI Studio first.',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    company: 'OpenAI',
    title: 'OpenAI',
    defaultModel: 'gpt-6.2-sol',
    models: ['gpt-6.2-sol', 'gpt-6-luna', 'gpt-5.6'],
    keyLabel: 'OpenAI API key',
    keyPlaceholder: 'sk-…',
    keyHelp:
      'Create one at platform.openai.com → API keys. It is stored on this phone only and sent to nobody but OpenAI.',
    keySource: 'The clipboard is empty. Copy the key on platform.openai.com first.',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Claude',
    company: 'Anthropic',
    title: 'Anthropic Claude',
    defaultModel: 'claude-sonnet-5-6',
    models: ['claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-opus-5-6'],
    keyLabel: 'Claude API key',
    keyPlaceholder: 'sk-ant-…',
    keyHelp:
      'Create one in the Claude Console (platform.claude.com) → API keys. It is stored on this phone only and sent to nobody but Anthropic.',
    keySource: 'The clipboard is empty. Copy the key in the Claude Console first.',
  },
};

/** A stored value read back as a provider id — anything unknown is Gemini. */
export function asProvider(value: unknown): ProviderId {
  return value === 'openai' || value === 'anthropic' ? value : 'google';
}

/** A key of the wrong shape for this provider, as a sentence — or null. */
export function checkKeyShape(provider: ProviderId, key: string, lang: Language): string | null {
  if (provider === 'openai') return openai.checkKeyShape(key, lang);
  if (provider === 'anthropic') return claude.checkKeyShape(key, lang);
  return gemini.checkKeyShape(key, lang);
}

/** The key test: a free list call (does the key work at all), then a hello. */
export function buildTestRequests(
  provider: ProviderId,
  key: string,
  model: string,
): { list: HttpRequest; hello: HttpRequest } {
  if (provider === 'openai') {
    return { list: openai.buildListRequest(key), hello: openai.buildHelloRequest(key, model) };
  }
  if (provider === 'anthropic') {
    return { list: claude.buildListRequest(key), hello: claude.buildHelloRequest(key, model) };
  }
  return { list: gemini.buildListRequest(key), hello: gemini.buildHelloRequest(key, model) };
}

/** Gemini's picker list request; the other two have fixed lists. */
export function buildModelListRequest(provider: ProviderId, key: string): HttpRequest | null {
  return provider === 'google' ? gemini.buildListRequest(key, 100) : null;
}

export function parseModelList(provider: ProviderId, body: unknown): string[] {
  if (provider === 'openai') return openai.parseModelList(body);
  if (provider === 'anthropic') return claude.parseModelList(body);
  return gemini.parseModelList(body);
}

export interface ChatParams {
  key: string;
  model: string;
  systemPrompt: string;
  context: string;
  history: readonly HistoryTurn[];
  userText: string;
}

export function buildChat(provider: ProviderId, params: ChatParams): HttpRequest {
  if (provider === 'openai') return openai.buildChatRequest(params);
  if (provider === 'anthropic') return claude.buildChatRequest(params);
  return gemini.buildChatRequest(params);
}

export function parseChat(provider: ProviderId, body: unknown): ChatParse {
  if (provider === 'openai') return openai.parseChatResponse(body);
  if (provider === 'anthropic') return claude.parseChatResponse(body);
  return gemini.parseChatResponse(body);
}

export function mapError(
  provider: ProviderId,
  status: number,
  body: unknown,
  model: string,
  lang: Language,
): string {
  if (provider === 'openai') return openai.mapError(status, body, model, lang);
  if (provider === 'anthropic') return claude.mapError(status, body, model, lang);
  return gemini.mapError(status, body, model, lang);
}

export function mapTransportFailure(
  provider: ProviderId,
  kind: 'timeout' | 'network',
  lang: Language,
): string {
  if (provider === 'openai') return openai.mapTransportFailure(kind, lang);
  if (provider === 'anthropic') return claude.mapTransportFailure(kind, lang);
  return gemini.mapTransportFailure(kind, lang);
}

/**
 * The model a turn that keeps failing on the provider's side is tried on, or
 * null. Only Gemini has one: `gemini-flash-latest` is an alias Google keeps
 * current. The other two get the same quiet retries, but switching a Claude or
 * OpenAI user to a model they did not choose — and may not be billed for the
 * same way — is not this app's call.
 */
export function fallbackModel(
  provider: ProviderId,
  result: { kind: string; status?: number },
  model: string,
): string | null {
  if (provider !== 'google') return null;
  return gemini.wantsFallback(result, model) ? gemini.FALLBACK_MODEL : null;
}
