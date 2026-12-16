import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FONT_WAIT_MS, INTER, MANROPE, PAGE_TITLE, fontsSettled, numFont, uiFont } from './fonts';

/**
 * The traps: a font that fails must never blank the app, and a weight must
 * name the file that IS that weight — a family/weight mismatch is a fake bold
 * on Android, and a name `tailwind.config.js` spells differently is Roboto.
 */
describe('the font gate', () => {
  it('waits only while nothing has happened', () => {
    expect(fontsSettled({ loaded: false, error: null, timedOut: false })).toBe(false);
  });

  it('opens on load, on an error, or on the deadline — whichever comes first', () => {
    expect(fontsSettled({ loaded: true, error: null, timedOut: false })).toBe(true);
    expect(fontsSettled({ loaded: false, error: new Error('no file'), timedOut: false })).toBe(
      true,
    );
    expect(fontsSettled({ loaded: false, error: null, timedOut: true })).toBe(true);
  });

  it('gives up within about a second', () => {
    expect(FONT_WAIT_MS).toBeGreaterThan(0);
    expect(FONT_WAIT_MS).toBeLessThanOrEqual(1500);
  });
});

describe('family and weight agree', () => {
  it('pairs each Inter file with its own weight', () => {
    expect(uiFont(600)).toEqual({ fontFamily: 'Inter_600SemiBold', fontWeight: '600' });
    expect(uiFont()).toEqual({ fontFamily: 'Inter_400Regular', fontWeight: '400' });
    for (const [weight, family] of Object.entries(INTER)) expect(family).toContain(weight);
  });

  it('draws numbers in tabular Manrope', () => {
    expect(numFont()).toEqual({
      fontFamily: 'Manrope_600SemiBold',
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    });
    for (const [weight, family] of Object.entries(MANROPE)) expect(family).toContain(weight);
  });

  it('sets the page title at 30/36 in Manrope 700, above the 12.5 floor', () => {
    expect(PAGE_TITLE).toMatchObject({ fontFamily: MANROPE[700], fontSize: 30, lineHeight: 36 });
  });
});

describe('tailwind.config.js, the second spelling', () => {
  const config = readFileSync(join(__dirname, '..', '..', 'tailwind.config.js'), 'utf8');

  it('names every Inter weight and the two Manrope cuts it uses', () => {
    for (const family of [...Object.values(INTER), MANROPE[600], MANROPE[700]])
      expect(config, family).toContain(`'${family}'`);
  });
});
