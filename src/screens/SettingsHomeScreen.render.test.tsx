import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SettingsHomeScreen } from './SettingsHomeScreen';
import { SheetHost } from '../components/SheetPortal';
import { DEFAULT_SETTINGS, useSettings } from '../state/settingsStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';

/**
 * SMOKE: the 4.1 Settings page, as drawn. Its words are `lib/settingsDisplay`'s
 * and tested there; what only a renderer shows is that the page is a pushed
 * screen with a working `Back`, that a switch SAYS its state, that a number is
 * a row which opens a sheet of worded buttons — and that those buttons still
 * write the setting — and that the AI coach rows appear only when the shell
 * hands the page a way into the chat.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

beforeEach(() => {
  jest.useFakeTimers();
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en' });
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function renderSettings(props: { onOpenAi?: (prompt?: string) => void } = {}) {
  const onBack = jest.fn();
  /* Inside a `SheetHost`, as every screen is in the app (`ShellStage`), so a
     sheet is drawn where the phone draws it. */
  const view = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SheetHost>
        <SettingsHomeScreen
          onBack={onBack}
          onOpenAiSettings={jest.fn()}
          onOpenBody={jest.fn()}
          {...props}
        />
      </SheetHost>
    </SafeAreaProvider>,
  );
  return { view, onBack };
}

it('is a pushed page: a labelled Back that goes back', () => {
  const { view, onBack } = renderSettings();
  fireEvent.press(view.getByLabelText('Back'));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('says every switch’s state in words', () => {
  const { view } = renderSettings();
  expect(view.getAllByText('On').length).toBeGreaterThan(0);
  expect(view.getAllByText('Off').length).toBeGreaterThan(0);
});

it('opens a number as a sheet of worded buttons that still write it', () => {
  const { view } = renderSettings();
  expect(view.getByText('2:00')).toBeTruthy();
  act(() => {
    fireEvent.press(view.getByLabelText('Rest between exercises'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('Rest between exercises: 15 s more'));
  });
  expect(useSettings.getState().restSecondsBetweenExercises).toBe(165);
});

/**
 * 4.1.0 BUG: a value sheet opened from a row was drawn INSIDE the page's scroll,
 * so it filled the scroll's content instead of the screen — dimmed page, pane at
 * the foot of the content, later sections painted over it. The sheet must sit
 * outside every scroll view.
 */
it.each(['Rest between sets', 'Rest between exercises'])(
  'draws the %s sheet over the screen, not inside the scroll',
  (row) => {
    const { view } = renderSettings();
    act(() => {
      fireEvent.press(view.getByLabelText(row));
    });
    /* Up from the button to the sheet's own modal root (the sheet scrolls its
       own body, so a scroll INSIDE the sheet is expected), then check that
       nothing above that root is a scroll. */
    let node = view.getByLabelText(`${row}: 15 s more`).parent;
    while (node && node.props.accessibilityViewIsModal !== true) node = node.parent;
    expect(node).not.toBeNull();
    const above: string[] = [];
    for (let at = node?.parent ?? null; at; at = at.parent) {
      if (typeof at.type === 'string' && /ScrollView/.test(at.type)) above.push(at.type);
    }
    expect(above).toEqual([]);
  },
);

/** Up from `node` to its sheet's modal root, then every scroll above that root. */
function scrollsAboveSheet(start: { parent: unknown } | null): string[] | null {
  type Node = { parent: Node | null; type: unknown; props: Record<string, unknown> };
  let node = start as Node | null;
  while (node && node.props.accessibilityViewIsModal !== true) node = node.parent;
  if (!node) return null;
  const above: string[] = [];
  for (let at = node.parent; at; at = at.parent) {
    if (typeof at.type === 'string' && /ScrollView/.test(at.type)) above.push(at.type);
  }
  return above;
}

/**
 * Every row on the page that opens a sheet — the 93dc4f7 fix, held for ALL of
 * them, not only the two rests: Training, Timers and sound, Bodyweight and the
 * weigh-in reminder's time picker. `inside` is a control drawn in the sheet.
 */
it.each([
  ['Rest between sets', 'Rest between sets: 15 s more'],
  ['Weekly sets goal per muscle', 'Done'],
  ['Timer buttons add or remove', 'Done'],
  ['Get-ready countdown', 'Done'],
  ['Beep for the last', 'Done'],
  ['Bodyweight', 'Bodyweight: 2 kg more'],
  ['At what time', 'Hours 06'],
])('draws the %s sheet over the screen, outside every scroll', (row, inside) => {
  useSettings.setState({ weighInReminderEnabled: true, weighInReminderTime: '06:00' });
  const { view } = renderSettings();
  act(() => {
    fireEvent.press(view.getByLabelText(row));
  });
  expect(scrollsAboveSheet(view.getByLabelText(inside))).toEqual([]);
});

/** The data and Start-over confirms are drawn at the screen root. */
it.each([
  ['Reset settings', 'Reset every setting?'],
  ['Delete all workout history', 'Delete all workout history?'],
])('draws the %s confirm outside every scroll', (pill, title) => {
  useWorkoutHistory.setState({
    workouts: [{ id: 'w1' } as never],
    countOnDisk: () => 1,
  });
  const { view } = renderSettings();
  act(() => {
    fireEvent.press(view.getByLabelText(pill));
  });
  expect(scrollsAboveSheet(view.getByText(title))).toEqual([]);
});

it('hides the chat rows when the shell passes no way in', () => {
  expect(renderSettings().view.queryByText('Ask the AI coach')).toBeNull();
});

it('asks the AI coach for a weekly review when it does', () => {
  const onOpenAi = jest.fn();
  const { view } = renderSettings({ onOpenAi });
  fireEvent.press(view.getByLabelText('Weekly review'));
  expect(onOpenAi).toHaveBeenCalledWith(expect.stringContaining('last week'));
});
