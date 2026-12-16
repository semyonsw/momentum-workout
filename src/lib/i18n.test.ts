import { describe, expect, it } from 'vitest';

import { plural, t, term, usableLanguage } from './i18n';

/**
 * The read path, English only since 4.1.
 *
 * Two properties still matter and both are about FAILURE: the string comes back
 * as written rather than as a key or an empty string, and a placeholder that is
 * not filled survives as itself rather than becoming `undefined` on somebody's
 * phone. And the boundary: whatever language a 4.0 phone stored, it reads as
 * English.
 */

describe('looking a string up', () => {
  it('returns the English string itself', () => {
    expect(t('Add task', 'en')).toBe('Add task');
    expect(t('A string nobody has translated', 'en')).toBe('A string nobody has translated');
  });
});

describe('filling the holes', () => {
  it('substitutes by name', () => {
    expect(t('{done} of {total} done', 'en', { done: 6, total: 8 })).toBe('6 of 8 done');
  });

  it('leaves a placeholder alone rather than printing undefined', () => {
    expect(t('{done} of {total} done', 'en', { done: 6 })).toBe('6 of {total} done');
  });

  it('leaves a string without vars untouched, braces and all', () => {
    expect(t('{n} widgets', 'en')).toBe('{n} widgets');
  });
});

describe('counted nouns', () => {
  it('reads English as two forms: one at exactly ±1, many otherwise', () => {
    const english = { one: 'day', many: 'days' };
    expect(plural(1, 'en', english)).toBe('day');
    expect(plural(-1, 'en', english)).toBe('day');
    expect(plural(0, 'en', english)).toBe('days');
    expect(plural(3, 'en', english)).toBe('days');
    expect(plural(21, 'en', english)).toBe('days');
  });

  // Call sites written for the three-form Russian rule still pass `few`.
  it('ignores a few form a call site still passes', () => {
    expect(plural(3, 'en', { one: 'day', few: 'dayz', many: 'days' })).toBe('days');
  });
});

describe('words with two senses', () => {
  it('returns the bare word, never the namespaced key', () => {
    expect(term('muscle', 'Back', 'en')).toBe('Back');
    expect(term('unit', 'kg', 'en')).toBe('kg');
  });
});

describe('the setting', () => {
  // A 4.0 phone, or its backup file, may say 'ru'. The app speaks English.
  it('reads a stored ru as English', () => {
    expect(usableLanguage('ru')).toBe('en');
  });

  it('reads English as English, and anything else too', () => {
    expect(usableLanguage('en')).toBe('en');
    expect(usableLanguage('fr')).toBe('en');
    expect(usableLanguage(undefined)).toBe('en');
    expect(usableLanguage(null)).toBe('en');
    expect(usableLanguage(7)).toBe('en');
    expect(usableLanguage({ language: 'ru' })).toBe('en');
  });
});
