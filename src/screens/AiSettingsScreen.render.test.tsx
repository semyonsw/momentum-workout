import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiSettingsScreen } from './AiSettingsScreen';
import { ctaSlot } from '../theme/tokens';
import { useSettings } from '../state/settingsStore';
import { useAi } from '../state/aiStore';

/* The keystore, the clipboard and the network half of the AI actions — the
   three things this screen reaches that are not React. `mock`-prefixed so the
   hoisted factories may close over them. */
const mockStore = { getItemAsync: jest.fn<(key: string) => Promise<string | null>>() };
const mockBoard = {
  getStringAsync: jest.fn<() => Promise<string>>(),
  setStringAsync: jest.fn<(text: string) => Promise<boolean | void>>(),
};
const mockTestKey = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) => mockStore.getItemAsync(key),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));
jest.mock('expo-clipboard', () => ({
  getStringAsync: () => mockBoard.getStringAsync(),
  setStringAsync: (text: string) => mockBoard.setStringAsync(text),
}));
jest.mock('../state/aiActions', () => ({
  listModels: () => Promise.resolve([]),
  testKey: (...args: unknown[]) => mockTestKey(...args),
  disconnect: () => Promise.resolve(),
}));

const KEY = 'AIzaSyTESTKEY0123456789abcdefghijklmnop';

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
  useAi.setState({ status: 'off' });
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

/* ── 4.1.2: the saved key can be copied back out; Paste and Test say what happened ── */

function screen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AiSettingsScreen onBack={jest.fn()} onOpenChat={jest.fn()} />
    </SafeAreaProvider>,
  );
}

/** Lets the keystore's and clipboard's promises settle. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('the saved key', () => {
  beforeEach(() => {
    mockStore.getItemAsync.mockReset().mockResolvedValue(KEY);
    mockBoard.getStringAsync.mockReset().mockResolvedValue('');
    mockBoard.setStringAsync.mockReset().mockResolvedValue(undefined);
    mockTestKey.mockReset();
    useAi.setState({ status: 'ready', lastTestedAt: new Date().toISOString(), latencyMs: 800 });
  });

  it('shows masked — never whole — and copies the stored key on Copy', async () => {
    const view = screen();
    await settle();
    expect(view.getByText('AIza••••••••••mnop')).toBeTruthy();
    expect(view.queryByText(KEY)).toBeNull();

    fireEvent.press(view.getByLabelText('Copy the key'));
    await settle();
    // Android's setStringAsync resolves nothing: that is a copy, not a failure.
    expect(mockBoard.setStringAsync).toHaveBeenCalledWith(KEY);
    expect(view.getByText('Copied')).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(1900);
    });
    expect(view.getByText('Copy')).toBeTruthy();
  });

  it('reads the keystore at the tap, and says so when it cannot', async () => {
    const view = screen();
    await settle();
    mockStore.getItemAsync.mockResolvedValue(null);
    fireEvent.press(view.getByLabelText('Copy the key'));
    await settle();
    expect(mockBoard.setStringAsync).not.toHaveBeenCalled();
    expect(
      view.getByText('The saved key could not be read. Paste it again to reconnect.'),
    ).toBeTruthy();
  });

  it('says so when the clipboard refuses', async () => {
    mockBoard.setStringAsync.mockRejectedValue(new Error('denied'));
    const view = screen();
    await settle();
    fireEvent.press(view.getByLabelText('Copy the key'));
    await settle();
    expect(view.getByText('The clipboard did not accept the key. Try again.')).toBeTruthy();
    expect(view.queryByText('Copied')).toBeNull();
  });

  it('starts ONE test on a double tap of Test again', async () => {
    mockTestKey.mockReturnValue(new Promise(() => {}));
    const view = screen();
    await settle();
    const cta = view.getByText('Test again');
    fireEvent.press(cta);
    fireEvent.press(cta);
    await settle();
    await settle();
    expect(mockTestKey).toHaveBeenCalledTimes(1);
  });
});

describe('Paste', () => {
  beforeEach(() => {
    mockStore.getItemAsync.mockReset().mockResolvedValue(null);
    mockBoard.getStringAsync.mockReset();
    useAi.setState({ status: 'off' });
  });

  it('says the clipboard is empty instead of doing nothing', async () => {
    mockBoard.getStringAsync.mockResolvedValue('   ');
    const view = screen();
    fireEvent.press(view.getByText('Paste'));
    await settle();
    expect(
      view.getByText('The clipboard is empty. Copy the key in Google AI Studio first.'),
    ).toBeTruthy();
  });

  it('fills the field from the clipboard, trimmed', async () => {
    mockBoard.getStringAsync.mockResolvedValue(`  ${KEY}\n`);
    const view = screen();
    fireEvent.press(view.getByText('Paste'));
    await settle();
    expect(view.getByLabelText('Google AI API key').props.value).toBe(KEY);
    expect(view.queryByText(/clipboard is empty/)).toBeNull();
  });
});
