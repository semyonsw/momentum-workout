import { afterEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ExerciseLibraryScreen, clusterKey } from './ExerciseLibraryScreen';
import type { Exercise } from '../types/models';

/**
 * THE SEARCH RESULTS UNDER THE KEYBOARD. The app runs edge-to-edge with
 * `resize`, so Android moves nothing when the keyboard opens (`lib/keyboard.ts`)
 * and every surface has to make its own room. The library's list is a plain
 * scroll whose foot only cleared the pinned `Create exercise` (~116 dp), so
 * while the search field held the keyboard (~300 dp) the last few matches sat
 * under it and could not be scrolled up to be tapped. The foot now grows by
 * the part of the screen the keyboard covers.
 */

const KEYBOARD = 320;

jest.mock('../hooks/useKeyboard', () => {
  const actual = jest.requireActual<Record<string, unknown>>('../hooks/useKeyboard');
  return { ...actual, useKeyboardOverlap: () => KEYBOARD };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

function exercise(id: string, name: string): Exercise {
  return {
    id,
    ownerId: null,
    name,
    muscleGroups: ['chest'],
    requiresWeight: true,
    countUnit: 'reps',
    loadMode: 'external',
    isUnilateral: false,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

afterEach(cleanup);

it('lets the last search match scroll above an open keyboard', () => {
  const list = [exercise('a', 'Bench press'), exercise('b', 'Pec flies')];
  const screen = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ExerciseLibraryScreen
        query="p"
        exercises={list}
        matches={list}
        recentlyUsed={[]}
        expanded={new Set([clusterKey('push')])}
        onToggleExpanded={() => {}}
        onChangeQuery={() => {}}
        onPick={() => {}}
        onCreate={() => {}}
        onDelete={() => {}}
      />
    </SafeAreaProvider>,
  );

  const scroll = screen.UNSAFE_getByType(ScrollView);
  const content = StyleSheet.flatten(scroll.props.contentContainerStyle) as {
    paddingBottom: number;
  };
  expect(content.paddingBottom).toBeGreaterThan(KEYBOARD);
});
