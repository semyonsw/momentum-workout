import { describe, expect, it } from 'vitest';

import { BORDER_WIDTH_KEYS, droppedBorderWidths, historyRowFrame } from './rowFrame';

/**
 * REGRESSION: History's open workout drew as a lit, EMPTY card on Android
 * (4.1.1, 4.1.2). A border width dropped between two renders reaches React
 * Native 0.81's Android view as NaN, and under `overflow: 'hidden'` a NaN
 * padding box clips every child away. See `rowFrame.ts`.
 */

const COLORS = { hairline: '#111', lit: '#0f0', fill: '#222', radius: 20 };

describe('historyRowFrame', () => {
  it('never clips, open or closed', () => {
    expect(historyRowFrame(true, COLORS)).not.toHaveProperty('overflow');
    expect(historyRowFrame(false, COLORS)).not.toHaveProperty('overflow');
  });

  it('drops no border width opening or closing', () => {
    const open = historyRowFrame(true, COLORS);
    const closed = historyRowFrame(false, COLORS);
    expect(droppedBorderWidths(closed, open)).toEqual([]);
    expect(droppedBorderWidths(open, closed)).toEqual([]);
  });

  it('carries exactly the same keys either way', () => {
    expect(Object.keys(historyRowFrame(true, COLORS)).sort()).toEqual(
      Object.keys(historyRowFrame(false, COLORS)).sort(),
    );
  });

  it('sets every width it carries to a finite number', () => {
    for (const isOpen of [true, false]) {
      const frame = historyRowFrame(isOpen, COLORS) as unknown as Record<string, unknown>;
      for (const key of BORDER_WIDTH_KEYS) {
        if (key in frame) expect(Number.isFinite(frame[key])).toBe(true);
      }
    }
  });

  it('still looks like the design: a hairline closed, a lit card open', () => {
    expect(historyRowFrame(false, COLORS)).toMatchObject({
      borderWidth: 0,
      borderBottomWidth: 1,
      borderBottomColor: '#111',
    });
    expect(historyRowFrame(true, COLORS)).toMatchObject({
      borderRadius: 20,
      borderWidth: 1,
      borderColor: '#0f0',
      backgroundColor: '#222',
    });
  });
});

describe('droppedBorderWidths', () => {
  it('names the 4.1.2 transition that blanked the card', () => {
    const closed = { borderBottomWidth: 1, borderBottomColor: '#111' };
    const open = { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#0f0' };
    expect(droppedBorderWidths(closed, open)).toEqual(['borderBottomWidth']);
  });

  it('counts undefined and null as dropped, and 0 as kept', () => {
    expect(droppedBorderWidths({ borderWidth: 1 }, { borderWidth: undefined })).toEqual([
      'borderWidth',
    ]);
    expect(droppedBorderWidths({ borderWidth: 1 }, { borderWidth: null })).toEqual(['borderWidth']);
    expect(droppedBorderWidths({ borderWidth: 1 }, { borderWidth: 0 })).toEqual([]);
  });

  it('ignores colours, which reset harmlessly', () => {
    expect(droppedBorderWidths({ borderColor: '#000' }, {})).toEqual([]);
  });
});
