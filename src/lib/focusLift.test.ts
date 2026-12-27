import { describe, expect, it } from 'vitest';

import {
  LIFT_NUMERAL_CEILING,
  LIFT_UNIT_RATIO,
  NUMERAL_ADVANCE,
  LETTER_ADVANCE,
  UNIT_GAP,
  liftLayout,
  type WorkLine,
} from './focusType';

/**
 * The LIFT screen's numbers — the user asked for them readable from a couple of
 * metres, about twice the ~80 dp 4.1.1 drew on their 6.5" phone. Each case is a
 * phone, or a set, that the old fixed furniture got wrong.
 */

/** A 6.5" Android at 2.625×: 411 × 914 dp, a 32 dp status bar, a 24 dp gesture bar. */
const PHONE_65 = { width: 411, sheet: 914 - 32 - 24 };
/** A short 360 × 740 phone with three-button navigation. */
const SHORT = { width: 360, sheet: 740 - 24 - 48 };

const GUTTERS = 48;
const set = (weight: string, count: string): WorkLine[] => [
  { value: weight, unit: 'KG' },
  { value: count, unit: 'REPS' },
];

function advance(text: string): number {
  let ems = 0;
  for (const ch of text) ems += /[0-9+\-.,:]/.test(ch) ? NUMERAL_ADVANCE : LETTER_ADVANCE;
  return ems;
}
/** What a line is drawn at, in dp, by the model `liftLayout` sizes against. */
function drawn(line: WorkLine, numeral: number, unit: number): number {
  return (
    advance(line.value) * numeral + (line.unit ? UNIT_GAP * numeral + advance(line.unit) * unit : 0)
  );
}

/** 4.1.1's own arithmetic: 676 dp of furniture, two lines at 1.1. */
function oldNumeral(sheet: number): number {
  return Math.max(40, Math.min(120, Math.floor((sheet - 676) / 2.2)));
}

describe('the 6.5" phone in the report', () => {
  it('draws 40 kg × 12 at roughly twice what 4.1.1 did', () => {
    const layout = liftLayout({
      lines: set('40', '12'),
      width: PHONE_65.width - GUTTERS,
      sheetHeight: PHONE_65.sheet,
    });
    expect(oldNumeral(PHONE_65.sheet)).toBeLessThan(90);
    expect(layout.numeral).toBeGreaterThanOrEqual(150);
    expect(layout.numeral).toBeGreaterThanOrEqual(1.8 * oldNumeral(PHONE_65.sheet));
  });

  it('still fits the whole screen — numbers, ± rows, undo, caption and DONE', () => {
    const layout = liftLayout({
      lines: set('40', '12'),
      width: PHONE_65.width - GUTTERS,
      sheetHeight: PHONE_65.sheet,
    });
    expect(layout.total).toBeLessThanOrEqual(PHONE_65.sheet);
  });

  it('draws the unit small beside the numeral, never below legibility', () => {
    const layout = liftLayout({
      lines: set('40', '12'),
      width: PHONE_65.width - GUTTERS,
      sheetHeight: PHONE_65.sheet,
    });
    expect(layout.unit).toBe(Math.round(layout.numeral * LIFT_UNIT_RATIO));
    expect(layout.unit).toBeLessThan(layout.numeral / 3);
    expect(layout.unitLine).toBeGreaterThanOrEqual(layout.unit);
  });
});

describe('long values shrink instead of wrapping or clipping', () => {
  for (const [weight, count] of [
    ['102.5', '12'],
    ['40', '1000'],
    ['+120', '12'],
    ['1002.5', '1000'],
  ]) {
    it(`${weight} kg × ${count} fits the width`, () => {
      const lines = set(weight, count);
      const width = PHONE_65.width - GUTTERS;
      const layout = liftLayout({ lines, width, sheetHeight: PHONE_65.sheet });
      for (const line of lines) {
        expect(drawn(line, layout.numeral, layout.numeral * LIFT_UNIT_RATIO)).toBeLessThanOrEqual(
          width,
        );
      }
      // and it is smaller than the ordinary set, not clipped at the same size
      const ordinary = liftLayout({
        lines: set('40', '12'),
        width,
        sheetHeight: PHONE_65.sheet,
      });
      expect(layout.numeral).toBeLessThanOrEqual(ordinary.numeral);
    });
  }

  it('MAX, a word, is measured as letters', () => {
    const lines: WorkLine[] = [{ value: 'MAX', unit: '' }];
    const width = SHORT.width - GUTTERS;
    const layout = liftLayout({ lines, width, sheetHeight: SHORT.sheet });
    expect(advance('MAX') * layout.numeral).toBeLessThanOrEqual(width);
  });
});

describe('across phones', () => {
  it('a bodyweight set (one line) is capped, and still fits', () => {
    const lines: WorkLine[] = [{ value: '12', unit: 'REPS' }];
    const layout = liftLayout({
      lines,
      width: PHONE_65.width - GUTTERS,
      sheetHeight: PHONE_65.sheet,
    });
    expect(layout.numeral).toBeLessThanOrEqual(LIFT_NUMERAL_CEILING);
    expect(layout.total).toBeLessThanOrEqual(PHONE_65.sheet);
  });

  it('a short phone gets bigger numbers than 4.1.1 gave it, and still fits', () => {
    const layout = liftLayout({
      lines: set('40', '12'),
      width: SHORT.width - GUTTERS,
      sheetHeight: SHORT.sheet,
    });
    // 4.1.1 hit its 40 dp floor here AND overflowed the screen
    expect(oldNumeral(SHORT.sheet)).toBe(40);
    expect(layout.numeral).toBeGreaterThan(60);
    expect(layout.total).toBeLessThanOrEqual(SHORT.sheet);
  });

  it('a phone too short for anything keeps the floor (the screen scrolls instead)', () => {
    const layout = liftLayout({ lines: set('40', '12'), width: 320, sheetHeight: 400 });
    expect(layout.numeral).toBe(40);
  });

  it('returns whole numbers — a fractional size shivers between renders', () => {
    for (let sheet = 600; sheet <= 1000; sheet += 37) {
      const layout = liftLayout({ lines: set('82.5', '8'), width: 363, sheetHeight: sheet });
      expect(Number.isInteger(layout.numeral)).toBe(true);
      expect(Number.isInteger(layout.lineHeight)).toBe(true);
    }
  });
});
