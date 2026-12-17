import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  EXIT_WINDOW_MS,
  NAV_ITEMS,
  NAV_LABEL,
  PUSHED_PLACES,
  SECTIONS,
  SHELL_ROOT,
  backAction,
  edgeBackCaptures,
  edgeBackCommits,
  isRoot,
  navBarVisible,
  navItemAction,
  navSlots,
  quickStartAction,
  slideDir,
} from './sectionNav';
import { reusesSession } from '../navigation/sessionRoute';

describe('edgeBackCommits', () => {
  it('pops past 120 dp or on a flick', () => {
    expect(edgeBackCommits(130, 0)).toBe(true);
    expect(edgeBackCommits(40, 0.9)).toBe(true);
    expect(edgeBackCommits(100, 0.3)).toBe(false);
  });
});

describe('edgeBackCaptures', () => {
  const swipe = { x0: 12, dx: 30, dy: 4, overlayOpen: false };
  it('takes a clearly rightward move that started at the edge', () => {
    expect(edgeBackCaptures(swipe)).toBe(true);
    expect(edgeBackCaptures({ ...swipe, x0: 60 })).toBe(false);
    expect(edgeBackCaptures({ ...swipe, dx: 8 })).toBe(false);
    expect(edgeBackCaptures({ ...swipe, dy: 40 })).toBe(false);
  });
  // Back closes a sheet before it pops anything; the swipe is back, so it
  // must not pop the screen out from under an open sheet.
  it('never while a sheet is up', () => {
    expect(edgeBackCaptures({ ...swipe, overlayOpen: true })).toBe(false);
  });
});

describe('backAction', () => {
  const base = {
    sheetOpen: false,
    stackDepth: 0,
    route: 'Workout' as const,
    root: 'Workout' as const,
    exitArmedAt: null,
    now: 10_000,
  };

  it('closes a sheet before anything else', () => {
    expect(backAction({ ...base, sheetOpen: true, stackDepth: 2 })).toBe('closeSheet');
  });

  it('pops a pushed screen, then goes back to the app’s own section from History', () => {
    expect(backAction({ ...base, route: 'History', stackDepth: 1 })).toBe('pop');
    expect(backAction({ ...base, route: 'History' })).toBe('root');
  });

  it('pops Routines and Settings like any pushed screen (4.1: they are not roots)', () => {
    expect(backAction({ ...base, stackDepth: 1 })).toBe('pop');
  });

  it('arms the exit on the root, and exits on a second press inside two seconds', () => {
    expect(backAction(base)).toBe('armExit');
    expect(backAction({ ...base, exitArmedAt: 9_000 })).toBe('exit');
    expect(backAction({ ...base, exitArmedAt: 10_000 - EXIT_WINDOW_MS - 1 })).toBe('armExit');
  });

  it('arms the exit on the training, never on another root', () => {
    expect(backAction({ ...base, route: SHELL_ROOT, root: SHELL_ROOT })).toBe('armExit');
    for (const route of SECTIONS.filter((s) => s !== SHELL_ROOT))
      expect(backAction({ ...base, route, root: SHELL_ROOT })).toBe('root');
  });

  it('goes straight to the training from History, even with an exit armed', () => {
    expect(backAction({ ...base, route: 'History', exitArmedAt: 9_500 })).toBe('root');
  });

  it('pops a screen pushed over History before leaving the root', () => {
    expect(backAction({ ...base, route: 'History', stackDepth: 2 })).toBe('pop');
  });
});

/*
 * 4.1 REPLACED THE FOUR TABS on purpose: the bar is Workout · Quick start ·
 * History, and Routines and Settings are pushed from the Home header. The old
 * assertions (four roots, quarters, Settings to the right) encoded that design.
 */
describe('the 4.1 bar', () => {
  it('has two roots, Workout then History, opening on Workout', () => {
    expect(SECTIONS).toEqual(['Workout', 'History']);
    expect(SHELL_ROOT).toBe('Workout');
  });

  it('has three items with Quick start in the middle, and it is not a root', () => {
    expect(NAV_ITEMS).toEqual(['Workout', 'QuickStart', 'History']);
    expect(NAV_ITEMS.filter(isRoot)).toEqual([...SECTIONS]);
    expect(isRoot('QuickStart')).toBe(false);
    expect(NAV_LABEL.QuickStart).toBe('Quick start');
  });

  it('pushes Routines and Settings instead of switching to them', () => {
    expect(PUSHED_PLACES).toEqual(['Routines', 'Settings']);
    for (const place of PUSHED_PLACES) expect(SECTIONS).not.toContain(place);
  });

  it('shows the bar only on a root at rest', () => {
    expect(navBarVisible({ stackDepth: 0, overlayOpen: false })).toBe(true);
    expect(navBarVisible({ stackDepth: 1, overlayOpen: false })).toBe(false);
    expect(navBarVisible({ stackDepth: 0, overlayOpen: true })).toBe(false);
  });
});

describe('Quick start', () => {
  it('starts an empty workout when nothing is open', () => {
    expect(quickStartAction(null)).toBe('startEmpty');
    expect(quickStartAction(undefined)).toBe('startEmpty');
  });

  it('resumes a running workout rather than starting a second one', () => {
    expect(quickStartAction({ startedAt: 1_000, routineId: 'push' })).toBe('resume');
    expect(quickStartAction({ startedAt: 1_000, routineId: '' })).toBe('resume');
  });

  it('reopens an empty workout that is open but not started (the double tap)', () => {
    expect(quickStartAction({ startedAt: null, routineId: '' })).toBe('resume');
  });

  it('replaces an unstarted preview of some routine', () => {
    expect(quickStartAction({ startedAt: null, routineId: 'push' })).toBe('startEmpty');
  });

  it('agrees with the shell’s own rule for the empty workout', () => {
    const cases = [
      null,
      { startedAt: 5, routineId: 'pull' },
      { startedAt: null, routineId: '' },
      { startedAt: null, routineId: 'pull' },
    ];
    for (const session of cases)
      expect(quickStartAction(session) === 'resume').toBe(reusesSession(session, ''));
  });

  it('is what the middle item does; the other two switch root', () => {
    expect(navItemAction('QuickStart', null)).toEqual({ kind: 'quickStart', action: 'startEmpty' });
    expect(navItemAction('History', null)).toEqual({ kind: 'root', route: 'History' });
  });
});

describe('navSlots', () => {
  it('centres each of the three items in its own third', () => {
    const slots = navSlots(NAV_ITEMS);
    expect(slots.Workout).toBeCloseTo(1 / 6);
    expect(slots.QuickStart).toBe(0.5);
    expect(slots.History).toBeCloseTo(5 / 6);
  });

  it('still puts a two-item bar at the quarters', () => {
    expect(navSlots(['Workout', 'History'])).toEqual({ Workout: 0.25, History: 0.75 });
  });
});

describe('slideDir', () => {
  it('slides the way the bar reads', () => {
    expect(slideDir(SECTIONS, 'Workout', 'History')).toBe(1);
    expect(slideDir(SECTIONS, 'History', 'Workout')).toBe(-1);
  });
});

/** Every non-test .ts/.tsx under `src`, as one string. */
function appSource(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return appSource(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)
        ? readFileSync(path, 'utf8')
        : '';
    })
    .join('\n');
}

describe('the 4.0 labels', () => {
  // Until 4.1 this read the Russian catalogue; English only, the source is the truth.
  it('drops the labels of the doors the tabs replaced', () => {
    const source = appSource(join(__dirname, '..'));
    for (const key of ['Routines & exercises', 'Workout settings', 'Open {name} as a workout'])
      expect(source).not.toContain(`'${key}'`);
  });
});
