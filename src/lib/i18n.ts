/**
 * One language, and the English sentence is what the screen prints.
 *
 *   t('Add task', 'en')                          →  'Add task'
 *   t('{done} of {total} done', 'en', {done: 6}) →  '6 of {total} done'
 *
 * ── WHY THIS FILE STILL EXISTS AT 4.1 ──────────────────────────────────────
 *
 * Until 4.0 the app spoke Russian and English, with a toggle in the corner of
 * Settings and an English → Russian catalogue here. 4.1 is English only: the
 * catalogue, the Russian plural rule and the toggle are gone. What stays is the
 * API — `t()`, `term()`, `plural()` and their hooks — because ~950 call sites
 * read through it, and rewriting each into a bare literal buys nothing but a
 * diff nobody can review. The functions are now thin: `t` fills placeholders,
 * `term` returns the word, `plural` picks one of two forms.
 *
 * The rejected alternative was deleting the module and inlining every string.
 * It would also delete the one thing still worth having: `{name}` holes stay
 * single strings instead of concatenations, so a sentence with a value in the
 * middle is still readable at the call site.
 *
 * ── THE STALE 'ru' ON DISK ────────────────────────────────────────────────
 *
 * Phones that ran 4.0 in Russian have `language: 'ru'` persisted in the
 * `settings` store and in their backup files. `usableLanguage` maps ANY value,
 * that one included, to 'en' — it is the boundary every read goes through, so
 * the narrowed `Language` type is true by the time anything else sees it, and a
 * stale blob never throws (a failed settings read blanks the app).
 *
 * Everything here is pure: no store, no React. `hooks/useT.ts` is the binding.
 */

/** The only language this build speaks. Kept as a type so `lang` params still read. */
export type Language = 'en';

/**
 * Whatever was stored — 'en', a 4.0 'ru', garbage — the app speaks English.
 * The parameter is `unknown` on purpose: this is the boundary for persisted and
 * imported settings, which are not trusted to be well-typed.
 */
export function usableLanguage(_value: unknown): Language {
  return 'en';
}

/**
 * `few` survives as an optional field so call sites written for the
 * three-form Russian rule still type-check; English never reads it.
 */
export interface PluralForms {
  one: string;
  few?: string;
  many: string;
}

/** `one` at exactly ±1, `many` otherwise — English's two forms. */
export function plural(n: number, _lang: Language, forms: PluralForms): string {
  return Math.abs(n) === 1 ? forms.one : forms.many;
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole,
  );
}

/**
 * The one read path: the English string, holes filled. An unfilled `{hole}`
 * survives as itself rather than printing `undefined` on somebody's phone.
 */
export function t(key: string, _lang: Language, vars?: Vars): string {
  return fill(key, vars);
}

/**
 * A word the app once needed in two senses (`Back` the chevron, `Back` the
 * muscle group), told apart by a namespace for the Russian catalogue. In
 * English both are the bare word, so the namespace is accepted and ignored —
 * never a key with a colon in it on screen.
 */
export function term(_namespace: string, word: string, _lang: Language): string {
  return word;
}
