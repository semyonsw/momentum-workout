import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiChatButton } from './AiChatButton';
import { SectionTopBar } from './SectionTopBar';
import { useSettings } from '../state/settingsStore';

/**
 * "Make a new AI button": the way into the chat must SAY `AI`, be a thumb-sized
 * target, tell a screen reader whether a key is connected, and open the chat —
 * on its own, and as the top bar's assistant action, beside a plain action that
 * keeps working.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

beforeEach(() => {
  useSettings.setState({ language: 'en' });
});

function flatStyle(node: { props: { style?: unknown } }) {
  return Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean)) as {
    height?: number;
    minWidth?: number;
    width?: number;
  };
}

describe('AiChatButton', () => {
  it('spells AI and opens the chat on a tap', () => {
    const onPress = jest.fn();
    const view = render(<AiChatButton onPress={onPress} />);
    expect(view.getByText('AI')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Open AI chat'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is at least 46 dp, tall and wide', () => {
    const style = flatStyle(render(<AiChatButton onPress={jest.fn()} />).getByRole('button'));
    expect(style.height).toBeGreaterThanOrEqual(46);
    expect(style.minWidth ?? style.width).toBeGreaterThanOrEqual(46);
  });

  it('says whether a key is connected, to the eye and to the screen reader', () => {
    const off = render(<AiChatButton onPress={jest.fn()} />);
    expect(off.queryByTestId('ai-pill-lit')).toBeNull();
    expect(off.getByRole('button').props.accessibilityValue).toEqual({
      text: 'Not connected yet',
    });
    off.unmount();
    const on = render(<AiChatButton onPress={jest.fn()} lit />);
    expect(on.getByTestId('ai-pill-lit')).toBeTruthy();
    expect(on.getByRole('button').props.accessibilityValue).toEqual({ text: 'Connected' });
  });
});

describe('SectionTopBar', () => {
  it('draws the assistant action as the AI pill and leaves a plain action alone', () => {
    const onAi = jest.fn();
    const onRoutines = jest.fn();
    const view = render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <SectionTopBar
          title="Workout"
          actions={[
            {
              key: 'ai',
              icon: 'sparkle',
              label: 'Open the AI coach',
              caption: 'AI coach',
              lit: true,
              onPress: onAi,
            },
            { key: 'routines', icon: 'routines', label: 'Routines', onPress: onRoutines },
          ]}
        />
      </SafeAreaProvider>,
    );
    expect(view.getByText('AI')).toBeTruthy();
    expect(view.getByTestId('ai-pill-lit')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Open the AI coach'));
    expect(onAi).toHaveBeenCalledTimes(1);
    expect(onRoutines).not.toHaveBeenCalled();
    fireEvent.press(view.getByLabelText('Routines'));
    expect(onRoutines).toHaveBeenCalledTimes(1);
  });
});
