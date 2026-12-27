import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, cleanup, render } from '@testing-library/react-native';
import { Animated, StyleSheet, Text } from 'react-native';

import { Pop, Reveal, Stagger } from './motion';
import { Arrived } from '../hooks/useArrived';
import { GROW_IN_GRACE_MS } from '../lib/growIn';

/**
 * REGRESSION: an entrance whose animation never reports back must still end
 * visible.
 *
 * `Reveal` fades its content in from opacity 0 on the native driver, and the
 * native animation was the only thing that ever moved it off 0. When it did not
 * run to the end, the content stayed laid out and drawn at opacity 0 — History's
 * open workout as a lit, empty card the height of the session ("can't see the
 * exact finished workout in the history"). These stall the animation outright
 * (it never runs, never ends) and prove the deadline takes over.
 */

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Animated, 'timing').mockImplementation(
    () =>
      ({
        start: () => {},
        stop: () => {},
        reset: () => {},
      }) as unknown as Animated.CompositeAnimation,
  );
});
afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

/** The opacity `text` is drawn at: the product of every styled ancestor's. */
function drawnOpacity(screen: ReturnType<typeof render>, text: string): number {
  let node = screen.getByText(text).parent;
  let opacity = 1;
  while (node) {
    const flat = StyleSheet.flatten(node.props?.style) as { opacity?: unknown } | undefined;
    if (flat && flat.opacity != null) {
      const value = flat.opacity as number | { __getValue?: () => number };
      opacity *= typeof value === 'number' ? value : (value.__getValue?.() ?? 1);
    }
    node = node.parent;
  }
  return opacity;
}

/** Past the longest entrance (the 180 ms cap) and its grace. */
const PAST_DEADLINE = 180 + GROW_IN_GRACE_MS + 1;

it('draws a Reveal at full opacity once its deadline passes, animation or not', () => {
  const screen = render(
    <Reveal>
      <Text>Workout body</Text>
    </Reveal>,
  );
  expect(drawnOpacity(screen, 'Workout body')).toBe(0);

  act(() => {
    jest.advanceTimersByTime(PAST_DEADLINE);
  });
  expect(drawnOpacity(screen, 'Workout body')).toBe(1);
});

it('draws a Stagger and a Pop at full opacity past the deadline', () => {
  const screen = render(
    <>
      <Stagger duration={480} rise={24}>
        <Text>Late row</Text>
      </Stagger>
      <Pop duration={360}>
        <Text>Tick</Text>
      </Pop>
    </>,
  );
  act(() => {
    jest.advanceTimersByTime(PAST_DEADLINE);
  });
  expect(drawnOpacity(screen, 'Late row')).toBe(1);
  expect(drawnOpacity(screen, 'Tick')).toBe(1);
});

it('starts the clock at arrival in a section built ahead, not at mount', () => {
  const tree = (arrived: boolean) => (
    <Arrived.Provider value={arrived}>
      <Reveal>
        <Text>Built ahead</Text>
      </Reveal>
    </Arrived.Provider>
  );
  const screen = render(tree(false));
  act(() => {
    jest.advanceTimersByTime(PAST_DEADLINE * 4);
  });
  // Not shown yet, so its entrance has not begun.
  expect(drawnOpacity(screen, 'Built ahead')).toBe(0);

  screen.rerender(tree(true));
  act(() => {
    jest.advanceTimersByTime(PAST_DEADLINE);
  });
  expect(drawnOpacity(screen, 'Built ahead')).toBe(1);
});
