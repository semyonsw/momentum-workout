/**
 * `const t = useT()` — the translator the screens were written against.
 *
 * Since 4.1 the app is English only, so these no longer subscribe to anything:
 * `useT()` fills `{placeholders}`, `usePlural()` picks one of two forms, and
 * `useLanguage()` is always 'en'. They stay hooks (rather than being replaced by
 * plain imports at ~950 call sites) so the screens need no change, and because
 * a constant return is a perfectly valid hook. Reading the stored `language`
 * here was rejected: a 4.0 phone has 'ru' on disk until its next write, and the
 * answer must be English from the first frame regardless.
 *
 * The returned functions are module constants, so they are stable between
 * renders — a component passing `t` to a memoised child does not re-render it.
 */

import { plural, t as translate, type Language, type PluralForms, type Vars } from '../lib/i18n';

const ENGLISH: Language = 'en';

export function useLanguage(): Language {
  return ENGLISH;
}

export type Translate = (key: string, vars?: Vars) => string;

const translateEnglish: Translate = (key, vars) => translate(key, ENGLISH, vars);

export function useT(): Translate {
  return translateEnglish;
}

const pluralEnglish = (n: number, forms: PluralForms): string => plural(n, ENGLISH, forms);

/** The counted-noun form, for the rows that print "12 days in a row". */
export function usePlural(): (n: number, forms: PluralForms) => string {
  return pluralEnglish;
}
