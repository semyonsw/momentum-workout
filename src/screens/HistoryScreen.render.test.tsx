import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { Animated, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HistoryScreen } from './HistoryScreen';
import { useSettings } from '../state/settingsStore';
import { workoutNumbers, type CompletedWorkout } from '../lib/completedWorkout';

/**
 * SMOKE: the year's count beside the lifetime number, on the real History rows.
 *
 * `yearNumbers` is proven pure in `completedWorkout.test.ts`; this proves the
 * screen asks for it — that the first workout of 2027 reads `'27 #1` under its
 * lifetime number, and that a session kept out of the count shows no number and
 * offers no way to give it one.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function workout(id: string, title: string, local: Date, unnumbered = false): CompletedWorkout {
  const iso = local.toISOString();
  return {
    id,
    title,
    startedAt: iso,
    endedAt: iso,
    durationMinutes: 60,
    setCount: 0,
    totalVolumeKg: 0,
    volumeIsPartial: false,
    ...(unnumbered ? { unnumbered: true } : {}),
    exercises: [],
    sets: [],
  };
}

/* Fake clocks, as the other render suites: the title marquee and the row
   animations schedule timers that would otherwise keep jest alive at the end. */
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

const workouts = [
  workout('jan', 'New year pull', new Date(2027, 0, 2, 18)),
  workout('dec', 'Last push', new Date(2026, 11, 30, 18)),
  workout('old', 'Pull notebook', new Date(2024, 8, 3, 6), true),
];

function renderHistory() {
  // The suite's default language is Russian; the assertions below read English.
  useSettings.setState({ language: 'en' });
  const numbers = workoutNumbers(workouts, { workoutId: 'dec', number: 160 });
  const noop = jest.fn();
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <HistoryScreen
        workouts={workouts}
        numbers={numbers}
        exercisesById={{}}
        unitSystem="metric"
        onDelete={noop}
        onEditSet={noop}
        onDeleteSet={() => true}
        onEditWorkout={noop}
        onAddSet={noop}
        onRemoveExercise={() => true}
        onSetNumber={noop}
      />
    </SafeAreaProvider>,
  );
}

it('prints the year count under the lifetime number, restarting in January', () => {
  const screen = renderHistory();
  expect(screen.getByText('#161')).toBeTruthy();
  expect(screen.getByText("'27 #1")).toBeTruthy();
  expect(screen.getByText('#160')).toBeTruthy();
  expect(screen.getByText("'26 #160")).toBeTruthy();
});

it('gives a workout kept out of the count no number and no renumber row', () => {
  const screen = renderHistory();
  expect(screen.queryByText(/'24/)).toBeNull();
  fireEvent.press(screen.getAllByLabelText(/Pull notebook/)[0]);
  // Opened — its delete action is showing — and still no number row.
  expect(screen.getByLabelText('Delete the Pull notebook workout')).toBeTruthy();
  expect(screen.queryByLabelText('Set this workout’s number')).toBeNull();
  expect(screen.queryByText('Set the workout number')).toBeNull();
  // ...while a counted workout, opened, still has its number row.
  fireEvent.press(screen.getAllByLabelText(/New year pull/)[0]);
  expect(screen.getByText('Workout number: 161 · 1 in 2027')).toBeTruthy();
});

/* ------------------------------------------------------------------ */

/**
 * REGRESSION: "can't see the exact finished workout in the history".
 *
 * A workout opened from somewhere else — Home's Recent row right after Finish,
 * a calendar day's `Open ›` — arrived with its edge lit and its body a blank pane
 * the height of the session, pushing the week's other workout off the screen:
 * the body's entrance is a native-driven fade from 0, and when that animation did
 * not run to the end nothing ever brought it up. The animation is stalled outright
 * here (it never runs, never ends), and the body must still be drawn.
 */

function legs(id: string, local: Date): CompletedWorkout {
  const iso = local.toISOString();
  const row = (setIndex: number) => ({
    id: `${id}-s${setIndex}`,
    sessionId: id,
    exerciseId: 'squat',
    performedAt: iso,
    setIndex,
    weightKg: 100,
    count: 8,
    countUnit: 'reps' as const,
    loadMode: 'external' as const,
    isWarmup: false,
    isCompleted: true,
  });
  return {
    ...workout(id, 'Legs', local),
    durationMinutes: 36,
    setCount: 3,
    totalVolumeKg: 2400,
    exercises: [
      {
        exerciseId: 'squat',
        name: 'Back squat',
        countUnit: 'reps',
        loadMode: 'external',
        setCount: 3,
        summary: '100 kg · 8 8 8',
        totalCount: 24,
        topWeightKg: 100,
      },
    ],
    sets: [row(0), row(1), row(2)],
  };
}

/** The opacity `text` is drawn at: the product of every styled ancestor's. */
function drawnOpacity(screen: ReturnType<typeof render>, text: string): number {
  let node = screen.getByText(text).parent;
  let opacity = 1;
  while (node) {
    const flat = StyleSheet.flatten(node.props?.style) as { opacity?: unknown } | undefined;
    if (flat && flat.opacity != null) {
      const value = flat.opacity as number | { __getValue?: () => number };
      opacity *= typeof value === 'number' ? value : (value.__getValue?.() ?? 1);
    }
    node = node.parent;
  }
  return opacity;
}

it('draws the body of a workout opened from elsewhere, even when its entrance stalls', () => {
  jest.spyOn(Animated, 'timing').mockImplementation(
    () =>
      ({
        start: () => {},
        stop: () => {},
        reset: () => {},
      }) as unknown as Animated.CompositeAnimation,
  );
  useSettings.setState({ language: 'en' });
  const log = [legs('sat', new Date(2026, 11, 26, 18)), legs('mon', new Date(2026, 11, 21, 18))];
  const noop = jest.fn();
  const handled = jest.fn();
  const screen = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <HistoryScreen
        workouts={log}
        numbers={workoutNumbers(log)}
        exercisesById={{}}
        focusWorkoutId="sat"
        onFocusHandled={handled}
        unitSystem="metric"
        onDelete={noop}
        onEditSet={noop}
        onDeleteSet={() => true}
        onEditWorkout={noop}
        onAddSet={noop}
        onRemoveExercise={() => true}
        onSetNumber={noop}
      />
    </SafeAreaProvider>,
  );
  act(() => {
    jest.advanceTimersByTime(1000);
  });

  // Both workouts of the week are rows; the focused one is open, and only it.
  expect(screen.getByText('#2')).toBeTruthy();
  expect(screen.getByText('#1')).toBeTruthy();
  expect(screen.getAllByText('Tap a set to correct it')).toHaveLength(1);
  expect(handled).toHaveBeenCalled();
  // ...and its body is drawn, not laid out at opacity 0.
  expect(drawnOpacity(screen, 'Tap a set to correct it')).toBe(1);
  expect(drawnOpacity(screen, 'Back squat')).toBe(1);
  jest.restoreAllMocks();
});

/**
 * REGRESSION: the workout opened from elsewhere must also be SCROLLED to when its
 * row reports its layout after the one frame the scroll used to get — a
 * calendar day's `Open ›` on an older week, the Log built fresh by the switch.
 * It opened below the fold and the screen stayed at the top.
 */
it('scrolls to the focused workout once its row has been measured, however late', () => {
  useSettings.setState({ language: 'en' });
  const log = [legs('sat', new Date(2026, 11, 26, 18)), legs('nov', new Date(2026, 10, 3, 18))];
  const noop = jest.fn();
  const screen = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <HistoryScreen
        workouts={log}
        numbers={workoutNumbers(log)}
        exercisesById={{}}
        focusWorkoutId="nov"
        onFocusHandled={noop}
        unitSystem="metric"
        onDelete={noop}
        onEditSet={noop}
        onDeleteSet={() => true}
        onEditWorkout={noop}
        onAddSet={noop}
        onRemoveExercise={() => true}
        onSetNumber={noop}
      />
    </SafeAreaProvider>,
  );
  const scroll = screen.UNSAFE_getByType(ScrollView).instance as { scrollTo: jest.Mock };
  scroll.scrollTo.mockClear();
  // The frame passes with nothing measured yet: nothing to scroll to.
  act(() => {
    jest.advanceTimersByTime(50);
  });
  expect(scroll.scrollTo).not.toHaveBeenCalled();

  // Then the layouts arrive.
  const measured = screen.UNSAFE_root.findAll(
    (node: { type: unknown; props: { onLayout?: unknown } }) =>
      typeof node.type === 'string' && typeof node.props.onLayout === 'function',
  );
  act(() => {
    for (const node of measured) {
      fireEvent(node, 'layout', {
        nativeEvent: { layout: { x: 0, y: 300, width: 393, height: 80 } },
      });
    }
  });
  expect(scroll.scrollTo).toHaveBeenCalledWith({ y: 592, animated: true });
});
