import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { WorkoutBubble } from './WorkoutBubble';

/**
 * THE BUBBLE ON A 360 dp PHONE. The capsule is capped at the screen minus 32
 * (328 dp), and its middle column was a fixed 150. Measured in Inter Bold 14,
 * `Resume` makes the Start pill ~99 dp wide against the 94 dp left beside a
 * fixed 150, so its right end was cut off by the capsule's rounded clip — more
 * so at a larger system font. And `IN PROGRESS · ` (~109 dp) plus an hour-long
 * clock (`1:02:03`, ~53 dp) does not fit 150 either: the clock, which could not
 * shrink, ran out of the column onto the pill. The middle now takes what the
 * badge and the pill leave, and the label gives way before the clock does.
 *
 * Layout itself is not computed under jest, so this pins the two properties
 * that make the row fit rather than a pixel result.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function renderRunning() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <WorkoutBubble
        visible
        inProgress={{
          title: 'Push day A',
          startedAt: new Date(Date.now() - 3723_000).toISOString(),
          done: 4,
          total: 18,
        }}
        plan={null}
        number={12}
        onTop={() => {}}
        onPlay={() => {}}
      />
    </SafeAreaProvider>,
  );
}

it('lets the middle column flex, so the Resume pill keeps its full width', () => {
  const screen = renderRunning();
  const [, middle] = screen.getAllByLabelText('Back to the top');
  expect(StyleSheet.flatten(middle.props.style)?.width).toBeUndefined();
  // Its slot in the capsule's row is the one that fills and gives way.
  let at = middle.parent;
  while (at && at.type !== 'View') at = at.parent;
  const slot = StyleSheet.flatten(at?.props.style) as
    { flex?: number; minWidth?: number } | undefined;
  expect(slot?.flex).toBe(1);
  expect(slot?.minWidth).toBe(0);
});

it('shrinks the "In progress" label rather than pushing the clock out', () => {
  const screen = renderRunning();
  const label = screen
    .UNSAFE_getAllByType(Text)
    .find((node) => node.props.children === 'In progress · ');
  expect(label).toBeDefined();
  const style = StyleSheet.flatten(label?.props.style) as { flexShrink?: number };
  expect(style.flexShrink).toBe(1);
});
