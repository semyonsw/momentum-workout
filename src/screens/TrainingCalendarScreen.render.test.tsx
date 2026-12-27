import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react-native';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HomeScreen } from './HomeScreen';
import { TrainingCalendarScreen } from './TrainingCalendarScreen';
import { SheetHost } from '../components/SheetPortal';
import type { CompletedWorkout } from '../lib/completedWorkout';
import { DEFAULT_SETTINGS, useSettings } from '../state/settingsStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';

/**
 * SMOKE: Home's week strip opens the scrolling calendar (4.1.2).
 *
 * The range, the grid and the tap rule are `lib/calendarScroll`'s and tested
 * there. What only a renderer shows is that the strip IS a button and the shell
 * gets asked to open the calendar; that the list opens on THIS month (the last
 * item of a virtualized list, not the first); that a trained day carries the
 * mark and says so; that a tap opens the workout, or asks which of two; and
 * that Back goes back.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function workout(id: string, title: string, local: Date): CompletedWorkout {
  const iso = local.toISOString();
  return {
    id,
    title,
    startedAt: iso,
    endedAt: iso,
    durationMinutes: 55,
    setCount: 18,
    totalVolumeKg: 0,
    volumeIsPartial: false,
    exercises: [],
    sets: [],
  };
}

/* Today is Sunday 27 December 2026 (local). */
const NOW = new Date(2026, 11, 27, 12, 0);

const workouts = [
  workout('mon', 'Push day A', new Date(2026, 11, 21, 18)),
  workout('am', 'Morning pull', new Date(2026, 11, 14, 7)),
  workout('pm', 'Evening legs', new Date(2026, 11, 14, 19)),
  workout('old', 'Old session', new Date(2025, 2, 3, 18)),
];

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en' });
  useWorkoutHistory.setState({ ready: true, workouts });
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function wrap(node: React.ReactNode) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <SheetHost>{node}</SheetHost>
    </SafeAreaProvider>
  );
}

function renderCalendar(list: CompletedWorkout[] = workouts) {
  const onBack = jest.fn();
  const onOpenWorkout = jest.fn();
  const view = render(
    wrap(<TrainingCalendarScreen workouts={list} onBack={onBack} onOpenWorkout={onOpenWorkout} />),
  );
  return { view, onBack, onOpenWorkout };
}

/** Home, with the calendar pushed over it the way the shell does. */
function HomeWithCalendar({ onOpenWorkout }: { onOpenWorkout: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const noop = () => {};
  if (open) {
    return (
      <TrainingCalendarScreen
        workouts={workouts}
        onBack={() => setOpen(false)}
        onOpenWorkout={onOpenWorkout}
      />
    );
  }
  return (
    <HomeScreen
      inProgress={null}
      sequence={null}
      choices={[]}
      recent={[]}
      numbers={{}}
      onOpen={noop}
      onStart={noop}
      onResume={noop}
      onOpenSequence={noop}
      onOpenSession={noop}
      onNewRoutine={noop}
      onOpenGraphs={noop}
      onOpenMuscles={noop}
      onOpenBody={noop}
      onStartEmpty={noop}
      onOpenCalendar={() => setOpen(true)}
      aiReady={false}
      onOpenAi={noop}
    />
  );
}

it('opens from the week strip on Home, and Back returns to Home', () => {
  const onOpenWorkout = jest.fn();
  const view = render(wrap(<HomeWithCalendar onOpenWorkout={onOpenWorkout} />));

  const strip = view.getByTestId('home-week-strip');
  expect(strip.props.accessibilityRole).toBe('button');
  expect(strip.props.accessibilityLabel).toContain('This week');
  expect(strip.props.accessibilityLabel).toContain('trained Mon');
  expect(view.getByText('Calendar')).toBeTruthy();

  fireEvent.press(strip);
  act(() => {
    jest.runOnlyPendingTimers();
  });
  expect(view.getByText('December 2026')).toBeTruthy();
  expect(view.queryByTestId('home-week-strip')).toBeNull();

  fireEvent.press(view.getByLabelText('Back'));
  expect(view.getByTestId('home-week-strip')).toBeTruthy();
});

it('opens on this month, with the trained days marked and today ringed', () => {
  const { view } = renderCalendar();
  expect(view.getByText('December 2026')).toBeTruthy();
  expect(view.getByText('3 workouts · 2 days')).toBeTruthy();
  expect(view.getByText('3 days trained')).toBeTruthy();
  // A virtualized list opened at its END: 22 months back, the oldest is not built.
  expect(view.queryByText('March 2025')).toBeNull();

  const trained = view.getByLabelText('Monday 21 December, trained');
  expect(trained.props.accessibilityRole).toBe('button');
  expect(view.getByLabelText('Monday 14 December, 2 workouts')).toBeTruthy();
  // Today, untrained: marked, and not a button.
  const today = view.getByLabelText('Sunday 27 December, no workout, today');
  expect(today.props.accessibilityRole).toBeUndefined();
});

it('opens a day with one workout straight in the log', () => {
  const { view, onOpenWorkout } = renderCalendar();
  fireEvent.press(view.getByLabelText('Monday 21 December, trained'));
  expect(onOpenWorkout).toHaveBeenCalledWith('mon');
});

it('asks which, on a day with two workouts', () => {
  const { view, onOpenWorkout } = renderCalendar();
  fireEvent.press(view.getByLabelText('Monday 14 December, 2 workouts'));
  act(() => {
    jest.runOnlyPendingTimers();
  });
  expect(onOpenWorkout).not.toHaveBeenCalled();
  const evening = view.getByLabelText(/^Evening legs, /);
  expect(within(evening).getByText('Evening legs')).toBeTruthy();
  expect(view.getByText('Morning pull')).toBeTruthy();
  fireEvent.press(evening);
  expect(onOpenWorkout).toHaveBeenCalledWith('pm');
});

it('does nothing for an untrained day', () => {
  const { view, onOpenWorkout } = renderCalendar();
  fireEvent.press(view.getByLabelText('Tuesday 22 December, no workout'));
  expect(onOpenWorkout).not.toHaveBeenCalled();
});

it('shows this month and says how to fill it when nothing is logged', () => {
  const { view, onBack } = renderCalendar([]);
  expect(view.getByText('December 2026')).toBeTruthy();
  expect(view.getByText('No workouts yet')).toBeTruthy();
  expect(view.getByText('Finish a workout and the days you trained appear here.')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Back'));
  expect(onBack).toHaveBeenCalledTimes(1);
});
