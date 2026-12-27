import { describe, expect, it } from 'vitest';

import { sessionDockPlan } from './sessionDock';

/**
 * The door into focus mode lives in the pinned dock, so scrolling can never take
 * it away. These are the states in which 4.1.1 had no way into focus mode on
 * screen: before Start, and after scrolling the list.
 */

const base = { isStarted: true, unloggedSets: 5, focusOpen: false, dimmed: false, lifted: false };

describe('Focus mode in the dock', () => {
  it('is offered mid-workout while a set is unlogged', () => {
    expect(sessionDockPlan(base)).toEqual({ focus: true, primary: 'finish' });
  });

  it('is offered BEFORE the workout starts — focus mode does not need a started clock', () => {
    expect(sessionDockPlan({ ...base, isStarted: false })).toEqual({
      focus: true,
      primary: 'start',
    });
  });

  it('goes once every set is logged: Finish is the one thing left', () => {
    expect(sessionDockPlan({ ...base, unloggedSets: 0 })).toEqual({
      focus: false,
      primary: 'finish',
    });
  });

  it('goes, with the primary, under a sheet, mid-move, and inside focus mode itself', () => {
    for (const mode of ['dimmed', 'lifted', 'focusOpen'] as const) {
      expect(sessionDockPlan({ ...base, [mode]: true })).toEqual({ focus: false, primary: null });
    }
  });
});
