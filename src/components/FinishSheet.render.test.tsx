import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSettings } from '../state/settingsStore';
import { FinishSheet } from './FinishSheet';
import { isOverlayOpen } from './overlay';

/**
 * Android's back gesture over the Finish sheet.
 *
 * Every other sheet declares itself an overlay (`useIsOverlay`), so back answers
 * "Keep training" instead of reaching the shell. The Finish sheet did not: with
 * nothing claiming the press, `AppShell` popped the session screen out from
 * under the open sheet — and over focus mode, focus mode's own listener closed
 * focus mode and left the sheet's question standing.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

type BackListener = () => boolean | null | undefined;

let listeners: BackListener[] = [];

beforeEach(() => {
  jest.useFakeTimers();
  useSettings.setState({ language: 'en' });
  listeners = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener as BackListener);
    return {
      remove: () => {
        listeners = listeners.filter((l) => l !== listener);
      },
    };
  });
});
afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** What Android does: the newest listener first, until one returns true. */
function pressBack() {
  for (const listener of [...listeners].reverse()) {
    if (listener()) return;
  }
}

it('back dismisses the Finish sheet, and the sheet counts as an overlay while up', () => {
  const onDismiss = jest.fn();
  const view = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <FinishSheet
        unloggedCount={0}
        loggedCount={6}
        planOffer={null}
        ladderChange={null}
        onConfirm={jest.fn()}
        onConfirmAndUpdatePlan={jest.fn()}
        onDismiss={onDismiss}
      />
    </SafeAreaProvider>,
  );

  expect(isOverlayOpen()).toBe(true);
  act(() => pressBack());
  expect(onDismiss).toHaveBeenCalledTimes(1);

  view.unmount();
  expect(isOverlayOpen()).toBe(false);
});
