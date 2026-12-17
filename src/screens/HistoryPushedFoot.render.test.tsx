import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ExerciseHistoryScreen } from './ExerciseHistoryScreen';
import { MuscleMapScreen } from './MuscleMapScreen';
import { useSettings } from '../state/settingsStore';
import type { Exercise } from '../types/models';

/**
 * THE LAST ROW CLEARS THE SYSTEM BAR. The app draws edge to edge, and nothing
 * above a pushed screen pads for Android's navigation bar — so a pushed scroll
 * has to leave room for it itself, as Settings does (`insets.bottom + 40`).
 * The exercise history and the muscle map left a flat 40, which on a phone with
 * the 48 dp three-button bar put the last past-session row / the footnote
 * partly under the bar at the end of the scroll.
 */

const BAR = 48;
const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: BAR },
};

beforeEach(() => {
  jest.useFakeTimers();
  useSettings.setState({ language: 'en' });
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function footPadding(screen: ReturnType<typeof render>): number {
  const scroll = screen.UNSAFE_getAllByType(ScrollView)[0];
  const style = StyleSheet.flatten(scroll.props.contentContainerStyle) ?? {};
  return Number(style.paddingBottom ?? 0);
}

const exercise = {
  id: 'bench',
  ownerId: null,
  name: 'Bench press',
  muscleGroups: ['chest'],
  requiresWeight: true,
  countUnit: 'reps',
  loadMode: 'external',
} as unknown as Exercise;

it('pads the exercise history past the system navigation bar', () => {
  const screen = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ExerciseHistoryScreen exercise={exercise} history={[]} onBack={jest.fn()} />
    </SafeAreaProvider>,
  );
  expect(footPadding(screen)).toBeGreaterThanOrEqual(BAR + 40);
});

it('pads the muscle map past the system navigation bar', () => {
  const screen = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <MuscleMapScreen workouts={[]} exercisesById={{}} onBack={jest.fn()} />
    </SafeAreaProvider>,
  );
  expect(footPadding(screen)).toBeGreaterThanOrEqual(BAR + 40);
});
