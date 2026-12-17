import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ExerciseLibraryScreen, clusterKey, muscleKey } from './ExerciseLibraryScreen';
import { useSettings } from '../state/settingsStore';
import type { Exercise } from '../types/models';

/**
 * ADD COMES FIRST. The owner's complaint (4.0.2): open Push → Chest and the
 * `+ Add exercise to chest` row was the LAST row, under every chest exercise,
 * and `+ New exercise` sat under the whole tree. Both are now above what they
 * add to; this pins the order on the real screen so a later edit cannot quietly
 * sink them again. Order is read from the rendered text, top to bottom.
 *
 * 4.1: the tree became chips (`Push` selected here, through the same `expanded`
 * set), and `New exercise` became the pinned `Create exercise` — the one primary
 * action, at the foot of the screen on purpose. Its test now pins that it is
 * there, not that it is above the list.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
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

const chest = [exercise('dips', 'Dips'), exercise('flies', 'Pec flies')];

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function renderLibrary(query: string, matches: Exercise[] = []): string {
  useSettings.setState({ language: 'en' });
  const screen = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ExerciseLibraryScreen
        query={query}
        exercises={chest}
        matches={matches}
        recentlyUsed={[]}
        expanded={new Set([clusterKey('push'), muscleKey('chest')])}
        onToggleExpanded={() => {}}
        onChangeQuery={() => {}}
        onPick={() => {}}
        onCreate={() => {}}
        onDelete={() => {}}
      />
    </SafeAreaProvider>,
  );
  return JSON.stringify(screen.toJSON());
}

it('puts "Add exercise to chest" above the chest exercises', () => {
  const tree = renderLibrary('');

  const add = tree.indexOf('Add exercise to chest');
  expect(add).toBeGreaterThan(-1);
  expect(add).toBeLessThan(tree.indexOf('Dips'));
  expect(add).toBeLessThan(tree.indexOf('Pec flies'));
});

it('always offers "Create exercise", the pinned primary action', () => {
  expect(renderLibrary('')).toContain('Create exercise');
  expect(renderLibrary('pec', [chest[1]])).toContain('Create exercise');
});

it('puts "Create …" above the search results', () => {
  const tree = renderLibrary('pec', [chest[1]]);

  const create = tree.indexOf('Create');
  expect(create).toBeGreaterThan(-1);
  expect(create).toBeLessThan(tree.indexOf('Pec flies'));
});
