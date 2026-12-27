import { expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionDock } from './SessionDock';

/**
 * The door into focus mode floats in the dock, not in the list — so it is drawn
 * absolutely over the screen and no scroll can move it. 4.1.1 had it in the
 * scroll view under the summary, and two exercises down it was gone.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 0, left: 0, right: 0, bottom: 24 },
};

function dock(focus: { onPress: () => void } | null, onFinish = jest.fn()) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SessionDock
        focus={focus ? { label: 'Focus mode', caption: 'one set, big buttons', ...focus } : null}
        primary={{ label: 'Finish workout', icon: 'check', onPress: onFinish }}
      />
    </SafeAreaProvider>,
  );
}

it('draws Focus mode above Finish, in a container pinned over the screen', () => {
  const onFocus = jest.fn();
  const onFinish = jest.fn();
  const view = dock({ onPress: onFocus }, onFinish);
  const focus = view.getByLabelText('Focus mode');
  const finish = view.getByLabelText('Finish workout');

  // pinned: the dock is absolutely positioned above the bottom inset
  let node = focus.parent;
  let pinned = null;
  while (node) {
    const flat = StyleSheet.flatten(node.props.style);
    if (flat?.position === 'absolute') {
      pinned = flat;
      break;
    }
    node = node.parent;
  }
  expect(pinned).not.toBeNull();
  expect(pinned!.bottom).toBeGreaterThanOrEqual(24);

  // above Finish, as its own button — two presses, two different actions
  const buttons = view.getAllByRole('button');
  expect(buttons.indexOf(focus)).toBeLessThan(buttons.indexOf(finish));
  fireEvent.press(focus);
  expect(onFocus).toHaveBeenCalledTimes(1);
  expect(onFinish).not.toHaveBeenCalled();
});

it('has an opaque fill, so a list row scrolling under it cannot show through', () => {
  const view = dock({ onPress: jest.fn() });
  const focus = view.getByLabelText('Focus mode');
  const flat = StyleSheet.flatten(
    typeof focus.props.style === 'function'
      ? focus.props.style({ pressed: false })
      : focus.props.style,
  );
  expect(flat.backgroundColor).toBeTruthy();
});

it('draws no Focus mode when there is none to offer', () => {
  const view = dock(null);
  expect(view.queryByLabelText('Focus mode')).toBeNull();
  expect(view.getByLabelText('Finish workout')).toBeTruthy();
});
