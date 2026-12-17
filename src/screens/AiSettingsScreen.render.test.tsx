import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiSettingsScreen } from './AiSettingsScreen';
import { ctaSlot } from '../theme/tokens';
import { useSettings } from '../state/settingsStore';

/**
 * The pinned `Test & connect` sits `ctaSlot.bottomPushed` above the SAFE AREA,
 * so the scroll under it must clear the safe area too. 4.1.0 left the inset out
 * of the clearance: on a phone with three-button navigation (a 48 dp inset) the
 * pill covered the last 16 dp of the page.
 */

const NAV_BAR = 48;
const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 24, left: 0, right: 0, bottom: NAV_BAR },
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

it('leaves room under the page for the pinned button AND the navigation bar', () => {
  const view = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AiSettingsScreen onBack={jest.fn()} onOpenChat={jest.fn()} />
    </SafeAreaProvider>,
  );
  const scroll = view.UNSAFE_root.findAll(
    (node: { type: unknown }) => typeof node.type === 'string' && /ScrollView/.test(node.type),
  )[0];
  const style = scroll.props.contentContainerStyle as { paddingBottom: number };
  /* Where the pill's top edge is, measured from the screen's foot. */
  const pillTop = NAV_BAR + ctaSlot.bottomPushed + ctaSlot.height;
  expect(style.paddingBottom).toBeGreaterThanOrEqual(pillTop + 16);
});
