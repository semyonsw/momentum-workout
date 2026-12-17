/**
 * The trap: a Move button that is one off — moving the row past the end, or a
 * press on the first row's `Move up` quietly reordering something else.
 */
import { describe, expect, it } from 'vitest';

import { moveToIndex } from './reorder';
import { moveAvailability, moveOneStep, stepTarget } from './routineMoves';

describe('moveAvailability', () => {
  it('disables Move up on the first row and Move down on the last', () => {
    expect(moveAvailability(0, 3)).toEqual({ canMoveUp: false, canMoveDown: true });
    expect(moveAvailability(1, 3)).toEqual({ canMoveUp: true, canMoveDown: true });
    expect(moveAvailability(2, 3)).toEqual({ canMoveUp: true, canMoveDown: false });
  });

  it('offers nothing for a single row or a row not in the list', () => {
    expect(moveAvailability(0, 1)).toEqual({ canMoveUp: false, canMoveDown: false });
    expect(moveAvailability(-1, 3)).toEqual({ canMoveUp: false, canMoveDown: false });
  });
});

describe('stepTarget', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('lands exactly one place over when handed to the drag splice', () => {
    expect(moveToIndex(ids, (x) => x === 'b', stepTarget(ids, 'b', -1)!)).toEqual([
      'b',
      'a',
      'c',
      'd',
    ]);
    expect(moveToIndex(ids, (x) => x === 'b', stepTarget(ids, 'b', 1)!)).toEqual([
      'a',
      'c',
      'b',
      'd',
    ]);
  });

  it('is null at either end and for an unknown id', () => {
    expect(stepTarget(ids, 'a', -1)).toBeNull();
    expect(stepTarget(ids, 'd', 1)).toBeNull();
    expect(stepTarget(ids, 'z', 1)).toBeNull();
  });
});

describe('moveOneStep', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('swaps with the neighbour and leaves the input alone', () => {
    const next = moveOneStep(list, (r) => r.id === 'c', -1);
    expect(next.map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(list.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('returns an unchanged copy at the ends', () => {
    expect(moveOneStep(list, (r) => r.id === 'a', -1).map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(moveOneStep(list, (r) => r.id === 'c', 1).map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
});
