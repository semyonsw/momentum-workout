import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ActiveWorkoutScreen } from './ActiveWorkoutScreen';
import { useActiveWorkout } from '../state/activeWorkoutStore';
import { useLibrary } from '../state/libraryStore';
import { useSettings } from '../state/settingsStore';
import { seedRoutines } from '../data/seed';
import type { Exercise, ID } from '../types/models';

/**
 * The door into focus mode, on the real session screen. 4.1.1 drew it inside
 * the scrolling list, and only once the workout had started: open a routine and
 * there was no focus mode; scroll to your exercise and it was gone. It lives in
 * the pinned dock now (`lib/sessionDock.ts`), so it is outside the scroll view.
 */

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
  useKeepAwake: jest.fn(),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

function open() {
  useActiveWorkout.getState().startSession({
    routine: seedRoutines[0],
    exercisesById: Object.fromEntries(
      useLibrary.getState().exercises.map((e) => [e.id, e]),
    ) as Record<ID, Exercise>,
    historyByExerciseId: {},
    unitSystem: 'metric',
    defaultRestSeconds: 120,
    defaultTransitionRestSeconds: 150,
  });
}

function screen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ActiveWorkoutScreen
        unitSystem="metric"
        onFinish={() => undefined}
        onExit={() => undefined}
      />
    </SafeAreaProvider>,
  );
}

/** Is `node` inside a scroll view? Anything that is can be scrolled off screen. */
function insideScroll(node: { type?: unknown; parent: unknown } | null): boolean {
  let at = node as { type?: unknown; parent: unknown } | null;
  while (at) {
    const name = typeof at.type === 'string' ? at.type : '';
    if (/ScrollView/.test(name)) return true;
    at = at.parent as typeof at;
  }
  return false;
}

beforeEach(() => {
  jest.useFakeTimers();
  useActiveWorkout.getState().discardSession();
  useLibrary.getState().restoreSeedLibrary();
  useSettings.getState().resetToDefaults();
  open();
});
afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

it('offers Focus mode before Start, outside the scroll view', () => {
  const view = screen();
  const door = view.getByLabelText('Focus mode');
  expect(insideScroll(door)).toBe(false);
  expect(view.getByLabelText('Start workout')).toBeTruthy();
  // the probe itself works: the routine's title scrolls with the list
  expect(insideScroll(view.getAllByText(seedRoutines[0].name)[0])).toBe(true);
});

it('keeps Focus mode pinned once started, and it opens focus mode', () => {
  useActiveWorkout.getState().startWorkout();
  const view = screen();
  const door = view.getByLabelText('Focus mode');
  expect(insideScroll(door)).toBe(false);
  fireEvent.press(door);
  expect(view.getByLabelText('Exit focus')).toBeTruthy();
  // the dock goes while focus mode is up — focus mode runs the timers
  expect(view.queryByLabelText('Focus mode')).toBeNull();
});
