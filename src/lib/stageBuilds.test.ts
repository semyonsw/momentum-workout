import { describe, expect, it } from 'vitest';

import { addSpare, dropGone, initialBuilds, nextSpare, reconcileBuilds } from './stageBuilds';

/**
 * The pre-built root, as bookkeeping. The rule worth pinning is the one that
 * keeps a spare invisible as an optimisation: a root you LEFT is never reused,
 * so coming back always finds a build that has never been shown.
 */
describe('reconcileBuilds', () => {
  it('keeps a spare’s id when it goes live, so the early mount is the one shown', () => {
    const stage = addSpare(initialBuilds('Workout'), 'History');
    const historyId = stage.builds.History?.id;
    const sliding = reconcileBuilds(stage, ['Workout', 'History']);
    expect(sliding.builds.History).toEqual({ id: historyId, seen: true });
    expect(sliding.builds.Workout).toEqual({ id: 0, seen: true });
  });

  it('keeps a left root mounted until the stage is idle, then drops it', () => {
    const sliding = reconcileBuilds(initialBuilds('Workout'), ['Workout', 'History']);
    const settled = reconcileBuilds(sliding, ['History']);
    expect(settled.builds.Workout).toBeUndefined();
    expect(settled.gone).toEqual([{ route: 'Workout', id: 0 }]);
    /* Coming straight back gets a new build beside the old one, never the old one. */
    const back = reconcileBuilds(settled, ['History', 'Workout']);
    expect(back.builds.Workout?.id).not.toBe(0);
    expect(back.gone).toEqual([{ route: 'Workout', id: 0 }]);
    const dropped = dropGone(back);
    expect(dropped.gone).toEqual([]);
    expect(dropGone(dropped)).toBe(dropped);
  });

  it('builds a live root that has no spare', () => {
    const opened = reconcileBuilds(initialBuilds('History'), ['History', 'Workout']);
    expect(opened.builds.Workout?.seen).toBe(true);
  });

  it('returns the same object when nothing changed, leaving an unseen spare alone', () => {
    const stage = addSpare(initialBuilds('Workout'), 'History');
    expect(reconcileBuilds(stage, ['Workout'])).toBe(stage);
  });

  it('never hands two builds the same id', () => {
    let stage = initialBuilds('Workout');
    stage = addSpare(stage, 'History');
    stage = reconcileBuilds(stage, ['History']);
    stage = reconcileBuilds(stage, ['History', 'Workout']);
    const ids = [...Object.values(stage.builds).map((b) => b?.id), ...stage.gone.map((g) => g.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('nextSpare', () => {
  /* 4.1: two roots on the bar (Workout, History) — Routines and Settings are
     pushed screens now, so there is one spare to build and then none. */
  it('builds the other root, then stops', () => {
    let stage = initialBuilds('Workout');
    expect(nextSpare(stage, 'Workout')).toBe('History');
    stage = addSpare(stage, 'History');
    expect(nextSpare(stage, 'Workout')).toBeNull();
    expect(nextSpare(initialBuilds('History'), 'History')).toBe('Workout');
  });

  it('builds only along the bar it is given', () => {
    const one = ['Workout'] as const;
    const stage = initialBuilds('Workout');
    expect(nextSpare(stage, 'Workout', one)).toBeNull();
  });

  it('does not rebuild a root that is already mounted', () => {
    const stage = addSpare(initialBuilds('Workout'), 'History');
    expect(addSpare(stage, 'History')).toBe(stage);
  });
});
