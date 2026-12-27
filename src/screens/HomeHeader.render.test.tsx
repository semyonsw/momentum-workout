import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HomeScreen } from './HomeScreen';
import { SheetHost } from '../components/SheetPortal';
import { DEFAULT_SETTINGS, useSettings } from '../state/settingsStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';

/**
 * SMOKE: Home's header keeps the chat one tap away (4.1.2).
 *
 * 4.1's only door into the chat was the `AI coach` card, which hides itself for
 * good after the first chat. The header's `AI` pill is the door that stays —
 * this pins that it is there, says what it is, and opens the chat; and that
 * Settings, now the gear alone to make room, is still a button named Settings.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en' });
  useWorkoutHistory.setState({ ready: true, workouts: [] });
});
afterEach(() => cleanup());

function renderHome(aiReady: boolean) {
  const noop = () => {};
  const onOpenAi = jest.fn();
  const onOpenSettings = jest.fn();
  const onOpenRoutines = jest.fn();
  const view = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SheetHost>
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
          onOpenRoutines={onOpenRoutines}
          onOpenSettings={onOpenSettings}
          aiReady={aiReady}
          onOpenAi={onOpenAi}
        />
      </SheetHost>
    </SafeAreaProvider>,
  );
  return { view, onOpenAi, onOpenSettings, onOpenRoutines };
}

it('has an AI pill in the header that opens the chat without a prompt', () => {
  const { view, onOpenAi } = renderHome(false);
  const pill = view.getByLabelText('Open AI chat');
  expect(pill.props.accessibilityValue).toEqual({ text: 'Not connected yet' });
  fireEvent.press(pill);
  expect(onOpenAi).toHaveBeenCalledTimes(1);
  expect(onOpenAi.mock.calls[0]).toEqual([]);
});

it('says when the key is connected', () => {
  const { view } = renderHome(true);
  expect(view.getByLabelText('Open AI chat').props.accessibilityValue).toEqual({
    text: 'Connected',
  });
});

it('keeps Routines and Settings as named buttons beside it', () => {
  const { view, onOpenSettings, onOpenRoutines } = renderHome(false);
  fireEvent.press(view.getByLabelText('Settings'));
  expect(onOpenSettings).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByLabelText('Routines'));
  expect(onOpenRoutines).toHaveBeenCalledTimes(1);
});
