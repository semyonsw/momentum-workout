import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BackHandler, Dimensions, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FocusMode } from './FocusMode';
import { useActiveWorkout } from '../state/activeWorkoutStore';
import { useLibrary } from '../state/libraryStore';
import { useSettings } from '../state/settingsStore';
import { focusPlan } from '../lib/focusPlan';
import { seedRoutines } from '../data/seed';
import type { Exercise, ID } from '../types/models';

/**
 * SMOKE: focus mode on a real session in the real store, driven by taps.
 *
 * The pure suites prove each decision; this proves they are wired — that a
 * burst of ± on the screen reaches the store tap for tap through 9 → 10, and
 * that DONE logs exactly one set however fast it is hit.
 */

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function openFirstRoutine() {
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
  useActiveWorkout.getState().startWorkout();
}

const current = () => focusPlan(useActiveWorkout.getState().session).current!;
const loggedCount = () =>
  useActiveWorkout
    .getState()
    .session!.entries.flatMap((e) => e.sets)
    .filter((s) => s.isCompleted).length;

function renderFocus() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <FocusMode unitSystem="metric" elapsedMinutes={0} onClose={jest.fn()} onFinish={jest.fn()} />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  useActiveWorkout.getState().discardSession();
  useLibrary.getState().restoreSeedLibrary();
  useSettings.getState().resetToDefaults();
  useSettings.setState({ language: 'en' });
  openFirstRoutine();
});
afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

it('five fast + taps on the count go 8 → 13 in the store, through 9 → 10', () => {
  const target = current();
  expect(target.entry.exercise.countUnit).toBe('reps');
  useActiveWorkout.getState().patchSet(target.entryId, target.setId, { count: 8 });

  const view = renderFocus();
  const plus = view.getByLabelText('+ 1 rep');
  for (let i = 0; i < 5; i++) fireEvent.press(plus);

  expect(current().set.count).toBe(13);
  // and the rolling numeral on screen says so
  expect(view.getAllByLabelText('13').length).toBeGreaterThan(0);
});

it('fast weight taps all land, both directions', () => {
  const target = current();
  if (!target.entry.exercise.requiresWeight) return;
  useActiveWorkout.getState().patchSet(target.entryId, target.setId, { weightKg: 40 });

  const view = renderFocus();
  const plus = view.getAllByLabelText(/^\+ \d+(\.\d+)? kg$/)[0];
  const minus = view.getAllByLabelText(/^− \d+(\.\d+)? kg$|^- \d+(\.\d+)? kg$/)[0];
  for (let i = 0; i < 3; i++) fireEvent.press(plus);
  fireEvent.press(minus);
  const step = Number(plus.props.accessibilityLabel.replace(/[^\d.]/g, ''));
  expect(current().set.weightKg).toBe(40 + 2 * step);
});

it('a double-tap on DONE logs one set', () => {
  const view = renderFocus();
  const done = view.getByLabelText('Done');
  fireEvent.press(done);
  fireEvent.press(done);
  act(() => jest.advanceTimersByTime(1000));
  expect(loggedCount()).toBe(1);
});

it('back stays registered once, so a sheet opened over focus mode keeps it', () => {
  /*
   * Android asks the NEWEST back listener first. Focus mode used to re-add its
   * own whenever the screen handed it a fresh `onClose` — every minute, on the
   * elapsed clock — and so climbed back over the Finish sheet it had opened.
   */
  const add = jest.spyOn(BackHandler, 'addEventListener');
  const tree = (onClose: () => void) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <FocusMode unitSystem="metric" elapsedMinutes={0} onClose={onClose} onFinish={jest.fn()} />
    </SafeAreaProvider>
  );
  const view = render(tree(jest.fn()));
  const before = add.mock.calls.length;
  view.rerender(tree(jest.fn()));
  view.rerender(tree(jest.fn()));
  expect(add.mock.calls.length).toBe(before);
  add.mockRestore();
});

/* ------------------------------------------------------------------ */
/* 4.1.2 — the layout the user's screenshots showed broken             */
/* ------------------------------------------------------------------ */

it('tapping the big numbers opens nothing: no second ± panel under them', () => {
  const target = current();
  useActiveWorkout.getState().patchSet(target.entryId, target.setId, { weightKg: 40, count: 12 });
  const view = renderFocus();
  const before = view.getAllByRole('button').length;

  // The numbers are a phrase now, not a button.
  const weight = view.getByLabelText(/^\+?40 kg by$/);
  const count = view.getByLabelText(/^12 reps\.$/);
  expect(weight.props.accessibilityRole).toBeUndefined();
  expect(count.props.accessibilityRole).toBeUndefined();
  fireEvent.press(weight);
  fireEvent.press(count);

  // The chips it used to open (−2 −0.5 +0.5 +2 / −2 −1 +1 +2) are nowhere.
  for (const chip of ['−0.5', '+0.5', '−2', '+2', '−1', '+1']) {
    expect(view.queryByLabelText(chip)).toBeNull();
  }
  expect(view.queryByText('Tap a number to type it')).toBeNull();
  expect(view.getAllByRole('button').length).toBe(before);
  // and the big ± stay
  expect(view.getByLabelText('+ 1 rep')).toBeTruthy();
  expect(view.getByLabelText('− 1 rep')).toBeTruthy();
});

it('draws the numbers at about twice 4.1.1 size on a 6.5" phone', () => {
  const before = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const phone = { width: 411, height: 914, scale: 2.625, fontScale: 1 };
  Dimensions.set({ window: phone, screen: phone });
  const target = current();
  useActiveWorkout.getState().patchSet(target.entryId, target.setId, { weightKg: 40, count: 12 });
  const tree = render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 411, height: 914 },
        insets: { top: 32, left: 0, right: 0, bottom: 24 },
      }}
    >
      <FocusMode unitSystem="metric" elapsedMinutes={0} onClose={jest.fn()} onFinish={jest.fn()} />
    </SafeAreaProvider>,
  );
  const sizes = tree
    .UNSAFE_getAllByType(Text)
    .map(
      (node: { props: { style?: unknown } }) =>
        (StyleSheet.flatten(node.props.style as never) as { fontSize?: number } | undefined)
          ?.fontSize,
    )
    .filter((size: unknown): size is number => typeof size === 'number');
  Dimensions.set(before);
  // 4.1.1 drew 40 kg × 12 here at 82 dp.
  expect(Math.max(...sizes)).toBeGreaterThanOrEqual(150);
  // …and the size came from THIS phone's height (the default test window is far taller).
  expect(Math.max(...sizes)).toBeLessThan(170);
});

it('pads the sheet by the bottom inset, so DONE never sits under the gesture bar', () => {
  const view = render(
    <SafeAreaProvider
      initialMetrics={{ ...METRICS, insets: { top: 24, left: 0, right: 0, bottom: 34 } }}
    >
      <FocusMode unitSystem="metric" elapsedMinutes={0} onClose={jest.fn()} onFinish={jest.fn()} />
    </SafeAreaProvider>,
  );
  const sheet = view.UNSAFE_root.findAll(
    (node: { props: { accessibilityViewIsModal?: boolean } }) =>
      node.props.accessibilityViewIsModal === true,
  )[0];
  const flat = StyleSheet.flatten(sheet.props.style);
  expect(flat.paddingBottom).toBe(34);
});

it('puts Set N of M in the top band beside Exit focus', () => {
  const view = renderFocus();
  expect(view.getByText(/^Set 1 of \d+$/)).toBeTruthy();
});

it('rest: Change opens BOTH the weight and the reps adjusters, inside a scroll', () => {
  const view = renderFocus();
  fireEvent.press(view.getByLabelText('Done'));
  act(() => jest.advanceTimersByTime(400));
  // resting now, with the next set in the card
  expect(view.getByLabelText('Skip rest')).toBeTruthy();
  const next = current();
  act(() =>
    useActiveWorkout.getState().patchSet(next.entryId, next.setId, { weightKg: 40, count: 12 }),
  );

  fireEvent.press(view.getByText('Change'));
  expect(view.getByText('Close')).toBeTruthy();

  // the weight pill's fine step and the count pill's fine step, both present
  expect(view.getByLabelText('+0.5')).toBeTruthy();
  expect(view.getByLabelText('+1')).toBeTruthy();
  expect(view.queryAllByText(/^kg$/i).length).toBeGreaterThan(0);
  expect(view.queryAllByText(/^reps$/i).length).toBeGreaterThan(0);

  // a + on the count reaches the store
  fireEvent.press(view.getByLabelText('+1'));
  expect(current().set.count).toBe(13);

  // and the rest screen is scrollable, so neither pill can be under the edge
  expect(view.UNSAFE_getAllByType(ScrollView).length).toBeGreaterThan(0);
});

it('rest: the next card states the numbers big, on one line that shrinks', () => {
  const view = renderFocus();
  fireEvent.press(view.getByLabelText('Done'));
  act(() => jest.advanceTimersByTime(400));
  const next = current();
  act(() =>
    useActiveWorkout
      .getState()
      .patchSet(next.entryId, next.setId, { weightKg: 102.5, count: 1000 }),
  );
  const line = view.getByText(/102\.5 kg × 1000/);
  const flat = StyleSheet.flatten(line.props.style);
  expect(flat.fontSize).toBeGreaterThanOrEqual(40);
  expect(line.props.numberOfLines).toBe(1);
  expect(line.props.adjustsFontSizeToFit).toBe(true);
});
