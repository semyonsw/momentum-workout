import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { Line, Text as SvgText } from 'react-native-svg';

import { TrendChart } from './TrendChart';

/**
 * A FLAT SERIES — every session the same number — is common, not an edge: one
 * workout a week on `Workouts per week`, two equal weigh-ins on Body, a plateau
 * on `Best set`. Its gridlines used to be [max, max, floor]: the top line was
 * drawn twice at mid-plot under duplicate React keys, its label printed twice on
 * the same spot, and the top of the plot carried no line at all.
 */

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

const flat = [
  { at: '2026-12-01T18:00:00.000Z', value: 80 },
  { at: '2026-12-08T18:00:00.000Z', value: 80 },
  { at: '2026-12-15T18:00:00.000Z', value: 80 },
];

function axisLabels(screen: ReturnType<typeof render>): string[] {
  return screen
    .UNSAFE_getAllByType(SvgText)
    .filter((node) => node.props.x === 0)
    .map((node) => String(node.props.children));
}

it('draws three distinct gridlines for a flat series, the line mid-plot', () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const screen = render(<TrendChart points={flat} />);

  const labels = axisLabels(screen);
  expect(labels).toHaveLength(3);
  expect(new Set(labels).size).toBe(3);
  expect(labels).toContain('80');

  // Three gridlines plus the baseline, each at its own height.
  const ys = screen.UNSAFE_getAllByType(Line).map((node) => node.props.y1);
  expect(new Set(ys).size).toBe(ys.length);

  const keyWarnings = errors.mock.calls.filter((call) =>
    call.some((arg) => typeof arg === 'string' && arg.includes('same key')),
  );
  expect(keyWarnings).toHaveLength(0);
  errors.mockRestore();
});

it('keeps the highest and lowest values as the outer gridlines of a rising series', () => {
  const screen = render(
    <TrendChart
      points={[
        { at: '2026-12-01T18:00:00.000Z', value: 60 },
        { at: '2026-12-08T18:00:00.000Z', value: 70 },
        { at: '2026-12-15T18:00:00.000Z', value: 80 },
      ]}
    />,
  );
  expect(axisLabels(screen)).toEqual(['80', '70', '60']);
});
