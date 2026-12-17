import { describe, expect, it } from 'vitest';

import { proposalNumbersFitBesideName, proposalRowWidth } from './proposalRow';

/**
 * A suggestion card's row: `name · was · new · TAG`. 4.1.0 drew it on one line
 * at every width; on a 360–412 dp phone a changed row's numbers and tag took
 * the whole row and the name was squeezed to nothing. The row stacks the
 * numbers under the name whenever they do not all fit beside it.
 */

const CHANGED = {
  name: 'Bench press',
  was: '4 × 8–10 · 60 kg',
  now: '4 × 8–10 · 62.5 kg',
  tag: 'changed',
};

describe('proposalRowWidth', () => {
  it('is the screen less the chat gutter, the card padding and the row padding', () => {
    expect(proposalRowWidth(360)).toBe(360 - 40 - 32 - 2 - 24);
  });
  it('is never negative', () => {
    expect(proposalRowWidth(10)).toBe(0);
  });
});

describe('proposalNumbersFitBesideName', () => {
  it.each([360, 393, 412])('stacks a changed row on a %i dp phone', (width) => {
    expect(proposalNumbersFitBesideName(CHANGED, proposalRowWidth(width))).toBe(false);
  });

  it('keeps a changed row on one line where it fits', () => {
    expect(proposalNumbersFitBesideName(CHANGED, proposalRowWidth(800))).toBe(true);
  });

  it('keeps an untouched short row on one line on a narrow phone', () => {
    expect(
      proposalNumbersFitBesideName({ name: 'Dips', now: '3 × 10 · BW' }, proposalRowWidth(360)),
    ).toBe(true);
  });

  it('stacks a name too long to share its row, so the name is never cut', () => {
    expect(
      proposalNumbersFitBesideName(
        { name: 'Single-arm cable lateral raise, kneeling', now: '3 × 12 · 7.5 kg' },
        proposalRowWidth(412),
      ),
    ).toBe(false);
  });

  it('counts the tag: the same row fits without it and not with it', () => {
    const row = { name: 'Squat', now: '5 × 5 · 100 kg' };
    const width = 200;
    expect(proposalNumbersFitBesideName(row, width)).toBe(true);
    expect(proposalNumbersFitBesideName({ ...row, tag: 'changed' }, width)).toBe(false);
  });
});
