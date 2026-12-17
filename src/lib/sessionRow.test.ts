import { describe, expect, it } from 'vitest';

import {
  SESSION_ROW,
  buttonsShareRow,
  cardInnerWidth,
  countColumnWidth,
  countHeader,
  entryMoves,
  lastColumnWidth,
  lastFitsOneLine,
  logCell,
  setTag,
  setTools,
  weightHeader,
} from './sessionRow';
import { textWidth } from './setRowLayout';

/**
 * The 4.1 set table. The traps it guards: a Log target that shrinks under the
 * 64 dp in-session floor, a LAST column squeezed to nothing on a narrow phone,
 * and set tools that offer a move the store would refuse.
 */

describe('the grid', () => {
  it('keeps every target in the row at least 64 dp', () => {
    expect(SESSION_ROW.height).toBeGreaterThanOrEqual(64);
    expect(SESSION_ROW.log).toBeGreaterThanOrEqual(64);
  });

  it('leaves LAST a real column on a 360 dp phone, and more on a wide one', () => {
    const narrow = lastColumnWidth(360);
    expect(narrow).toBeGreaterThanOrEqual(44);
    expect(lastColumnWidth(412)).toBeGreaterThan(narrow);
    expect(lastColumnWidth(360, false)).toBeGreaterThan(narrow);
  });

  it('holds 102.5 in the weight well at the 21 px numeral', () => {
    expect(textWidth('102.5', 21)).toBeLessThanOrEqual(SESSION_ROW.kg - 4);
  });

  it('gives a weightless row the weight column too', () => {
    expect(countColumnWidth(false)).toBe(SESSION_ROW.reps + SESSION_ROW.gap + SESSION_ROW.kg);
    expect(countColumnWidth(true)).toBe(SESSION_ROW.reps);
  });

  it('stacks a long LAST value instead of cropping it', () => {
    expect(lastFitsOneLine('80 × 6', lastColumnWidth(360))).toBe(true);
    expect(lastFitsOneLine('102.5 × 10', lastColumnWidth(360))).toBe(false);
  });
});

describe('the Log cell', () => {
  it('is Done once logged, whatever the glow says', () => {
    expect(logCell({ isCompleted: true }, true)).toBe('done');
  });
  it('is the gradient Log on the next set and a chip Log elsewhere — one tap either way', () => {
    expect(logCell({ isCompleted: false }, true)).toBe('next');
    expect(logCell({ isCompleted: false }, false)).toBe('open');
  });
});

describe('labels', () => {
  it('tags a warm-up W and a working set by its number', () => {
    expect(setTag(true, null)).toBe('W');
    expect(setTag(false, 3)).toBe('3');
  });
  it('heads the columns in the user’s unit, and a timed count as TIME', () => {
    expect(weightHeader('metric')).toBe('KG');
    expect(weightHeader('imperial')).toBe('LB');
    expect(countHeader('reps')).toBe('REPS');
    expect(countHeader('seconds')).toBe('TIME');
    expect(countHeader('rounds')).toBe('TIME');
  });
});

describe('set tools', () => {
  const sets = [
    { localId: 'a', isCompleted: true },
    { localId: 'b', isCompleted: false },
    { localId: 'c', isCompleted: false },
    { localId: 'd', isCompleted: false },
  ];
  it('never moves a logged set', () => {
    expect(setTools(sets, 'a')).toEqual({ index: 0, canMoveUp: false, canMoveDown: false });
  });
  it('stops Move up at the first unlogged row and Move down at the last', () => {
    expect(setTools(sets, 'b')).toEqual({ index: 1, canMoveUp: false, canMoveDown: true });
    expect(setTools(sets, 'c')).toEqual({ index: 2, canMoveUp: true, canMoveDown: true });
    expect(setTools(sets, 'd')).toEqual({ index: 3, canMoveUp: true, canMoveDown: false });
  });
  it('offers nothing for an unknown set', () => {
    expect(setTools(sets, 'zz').canMoveUp).toBe(false);
  });
});

describe('exercise moves', () => {
  it('offers Move up and Move down only where there is somewhere to go', () => {
    expect(entryMoves(['x', 'y', 'z'], 'x')).toEqual({
      index: 0,
      canMoveUp: false,
      canMoveDown: true,
    });
    expect(entryMoves(['x', 'y', 'z'], 'z')).toEqual({
      index: 2,
      canMoveUp: true,
      canMoveDown: false,
    });
    expect(entryMoves(['x'], 'x')).toEqual({ index: 0, canMoveUp: false, canMoveDown: false });
  });
});

describe('a row of labelled buttons on a card', () => {
  /*
   * The open card's footer was `Move up | Move down | Remove exercise` (1 : 1 : 1.4)
   * on one line and a set's tools `Set 3 | Move up | Move down | Remove` — both
   * `numberOfLines={1}`, so on a 360–412 dp phone they drew `Move d…` and
   * `Remove exer…`. The card stacks a row that does not fit instead.
   */
  it('measures the card from the screen, gutters and padding out', () => {
    expect(cardInnerWidth(360)).toBe(360 - 2 * 16 - 2 * 14);
  });

  it('the exercise footer does not fit one line on a 360 or a 412 dp phone', () => {
    const labels = ['Move up', 'Move down', 'Remove exercise'];
    for (const screen of [360, 393, 412]) {
      expect(buttonsShareRow(labels, 15, cardInnerWidth(screen), { weights: [1, 1, 1.4] })).toBe(
        false,
      );
    }
    // The move pair alone, and the removal alone, fit even at 360.
    expect(buttonsShareRow(['Move up', 'Move down'], 15, cardInnerWidth(360))).toBe(true);
    expect(buttonsShareRow(['Remove exercise'], 15, cardInnerWidth(360))).toBe(true);
  });

  it("a set's tools with their caption do not fit a 360 dp phone, and fit a tablet", () => {
    const labels = ['Move up', 'Move down', 'Remove'];
    expect(buttonsShareRow(labels, 14, cardInnerWidth(360), { leading: 'Set 3' })).toBe(false);
    expect(buttonsShareRow(labels, 14, cardInnerWidth(800), { leading: 'Set 3' })).toBe(true);
    expect(buttonsShareRow(['Move up', 'Move down'], 14, cardInnerWidth(360))).toBe(true);
    expect(buttonsShareRow(['Remove'], 14, cardInnerWidth(360))).toBe(true);
  });

  it('an empty row trivially fits', () => {
    expect(buttonsShareRow([], 15, 100)).toBe(true);
  });
});
