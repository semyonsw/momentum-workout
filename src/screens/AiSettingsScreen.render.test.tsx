import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiSettingsScreen } from './AiSettingsScreen';
import { ctaSlot } from '../theme/tokens';
import { useSettings } from '../state/settingsStore';
import { sanitizeAi, useAi } from '../state/aiStore';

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

/* ── Three providers: the row picks the AI, and the form below becomes its own ── */

const CLAUDE_KEY = 'sk-ant-api03-TESTKEY-0123456789abcdefWXYZ';
const OPENAI_KEY = 'sk-proj-TESTKEY-0123456789abcdefQRST';

describe('the provider row', () => {
  /** The keystore, by slot. */
  let slots: Record<string, string>;

  beforeEach(() => {
    slots = {};
    mockStore.getItemAsync
      .mockReset()
      .mockImplementation((slot: string) => Promise.resolve(slots[slot] ?? null));
    mockBoard.getStringAsync.mockReset().mockResolvedValue('');
    mockBoard.setStringAsync.mockReset().mockResolvedValue(undefined);
    mockTestKey.mockReset();
    useAi.setState({ ...sanitizeAi({}) });
  });
  afterEach(() => {
    useAi.setState({ ...sanitizeAi({}) });
  });

  const radio = (view: ReturnType<typeof screen>, label: string) =>
    view.getByRole('radio', { name: label });

  it('offers Gemini, OpenAI and Claude, with Gemini chosen for an existing user', () => {
    const view = screen();
    for (const label of ['Gemini', 'OpenAI', 'Claude']) expect(radio(view, label)).toBeTruthy();
    expect(radio(view, 'Gemini').props.accessibilityState).toMatchObject({ selected: true });
    expect(radio(view, 'Claude').props.accessibilityState).toMatchObject({ selected: false });
    expect(view.getByLabelText('Google AI API key')).toBeTruthy();
  });

  it('picking Claude turns the whole form into Claude’s', async () => {
    const view = screen();
    fireEvent.press(radio(view, 'Claude'));
    await settle();
    expect(useAi.getState().provider).toBe('anthropic');
    expect(radio(view, 'Claude').props.accessibilityState).toMatchObject({ selected: true });
    expect(view.getByLabelText('Claude API key')).toBeTruthy();
    expect(view.queryByLabelText('Google AI API key')).toBeNull();
    expect(view.getByText('Uses Anthropic Claude with your own key')).toBeTruthy();
    // Claude's models, the default marked recommended and selected.
    expect(view.getByLabelText('claude-sonnet-5-6').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(view.getByLabelText('claude-haiku-5-5')).toBeTruthy();
    expect(view.getByLabelText('claude-opus-5-6')).toBeTruthy();

    fireEvent.press(view.getByLabelText('claude-opus-5-6'));
    expect(useAi.getState().model).toBe('claude-opus-5-6');
  });

  it('picking OpenAI offers OpenAI’s models and key', async () => {
    const view = screen();
    fireEvent.press(radio(view, 'OpenAI'));
    await settle();
    expect(view.getByLabelText('OpenAI API key')).toBeTruthy();
    expect(view.getByLabelText('gpt-6.2-sol').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('Paste fills the chosen provider’s field, and an empty clipboard names its console', async () => {
    const view = screen();
    fireEvent.press(radio(view, 'Claude'));
    fireEvent.press(view.getByText('Paste'));
    await settle();
    expect(
      view.getByText('The clipboard is empty. Copy the key in the Claude Console first.'),
    ).toBeTruthy();

    mockBoard.getStringAsync.mockResolvedValue(` ${CLAUDE_KEY}\n`);
    fireEvent.press(view.getByText('Paste'));
    await settle();
    expect(view.getByLabelText('Claude API key').props.value).toBe(CLAUDE_KEY);
  });

  it('nothing typed for one provider is carried to the next', async () => {
    mockBoard.getStringAsync.mockResolvedValue(CLAUDE_KEY);
    const view = screen();
    fireEvent.press(radio(view, 'Claude'));
    fireEvent.press(view.getByText('Paste'));
    await settle();
    fireEvent.press(radio(view, 'OpenAI'));
    await settle();
    expect(view.getByLabelText('OpenAI API key').props.value).toBe('');
  });

  it('a key of the wrong provider is refused before the test', async () => {
    mockBoard.getStringAsync.mockResolvedValue(OPENAI_KEY);
    const view = screen();
    fireEvent.press(radio(view, 'Claude'));
    fireEvent.press(view.getByText('Paste'));
    await settle();
    fireEvent.press(view.getByText('Test & connect'));
    await settle();
    expect(mockTestKey).not.toHaveBeenCalled();
    expect(
      view.getByText('Claude keys start with "sk-ant-". Check that the whole key was copied.'),
    ).toBeTruthy();
  });

  it('Test & connect tests the key against the chosen provider, once', async () => {
    mockTestKey.mockReturnValue(new Promise(() => {}));
    mockBoard.getStringAsync.mockResolvedValue(CLAUDE_KEY);
    const view = screen();
    fireEvent.press(radio(view, 'Claude'));
    fireEvent.press(view.getByText('Paste'));
    await settle();
    const cta = view.getByText('Test & connect');
    fireEvent.press(cta);
    fireEvent.press(cta);
    await settle();
    expect(mockTestKey).toHaveBeenCalledTimes(1);
    expect(mockTestKey.mock.calls[0][0]).toBe(CLAUDE_KEY);
    expect(mockTestKey.mock.calls[0][2]).toBe('anthropic');
  });

  it('the row is locked while a test runs', async () => {
    mockTestKey.mockReturnValue(new Promise(() => {}));
    mockBoard.getStringAsync.mockResolvedValue(OPENAI_KEY);
    const view = screen();
    fireEvent.press(radio(view, 'OpenAI'));
    fireEvent.press(view.getByText('Paste'));
    await settle();
    fireEvent.press(view.getByText('Test & connect'));
    await settle();
    // The overlay hides the page from accessibility; the row underneath is
    // still there, and disabled.
    const gemini = view.UNSAFE_root.findAll(
      (node: { props: Record<string, unknown> }) =>
        node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === 'Gemini',
    )[0];
    expect(gemini.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(gemini);
    await settle();
    expect(useAi.getState().provider).toBe('openai');
  });

  it('a connected Claude shows ITS key masked, and Copy copies that one', async () => {
    slots['ai.google.apiKey'] = KEY;
    slots['ai.anthropic.apiKey'] = CLAUDE_KEY;
    useAi.getState().setProvider('anthropic');
    useAi.getState().markReady(900);
    const view = screen();
    await settle();
    expect(view.getByText('sk-a••••••••••WXYZ')).toBeTruthy();
    expect(view.queryByText('AIza••••••••••mnop')).toBeNull();

    fireEvent.press(view.getByLabelText('Copy the key'));
    await settle();
    expect(mockStore.getItemAsync).toHaveBeenLastCalledWith('ai.anthropic.apiKey');
    expect(mockBoard.setStringAsync).toHaveBeenCalledWith(CLAUDE_KEY);
    expect(view.getByText('Copied')).toBeTruthy();
  });

  it('switching back to a connected provider shows it connected, with its key', async () => {
    slots['ai.google.apiKey'] = KEY;
    useAi.getState().markReady(800);
    const view = screen();
    await settle();
    fireEvent.press(radio(view, 'Claude'));
    await settle();
    expect(view.queryByText('Connected and working')).toBeNull();
    // The row still says Gemini has a working key.
    expect(radio(view, 'Gemini').props.accessibilityHint).toBe('Connected');

    fireEvent.press(radio(view, 'Gemini'));
    await settle();
    expect(view.getByText('Connected and working')).toBeTruthy();
    expect(view.getByText('AIza••••••••••mnop')).toBeTruthy();
  });
});
