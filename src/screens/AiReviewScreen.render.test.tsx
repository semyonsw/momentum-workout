import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiReviewScreen } from './AiReviewScreen';
import { SheetHost } from '../components/SheetPortal';
import type { ReviewProposal } from '../lib/ai/aiProposal';
import { useAi } from '../state/aiStore';
import { useSettings } from '../state/settingsStore';
import { ctaSlot } from '../theme/tokens';

/**
 * The AI review, as drawn: its pinned `Apply all suggestions` must not cover
 * the page's foot on a phone with a navigation bar (4.1.0 left the inset out of
 * the clearance), and the sheet `Edit numbers` opens to type an exact value is
 * drawn over the screen, not inside the scroll.
 */

const NAV_BAR = 48;
const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 24, left: 0, right: 0, bottom: NAV_BAR },
};

const PROPOSAL: ReviewProposal = {
  kind: 'new',
  name: 'Push day',
  why: 'More pressing volume.',
  rows: [
    {
      key: 'r1',
      exerciseId: null,
      name: 'Bench press',
      sets: 4,
      reps: 8,
      weightKg: 60,
      was: null,
      removed: false,
      repsLocked: false,
      weightLocked: false,
      baseWeightKg: 60,
    },
  ],
};

beforeEach(() => {
  jest.useFakeTimers();
  useSettings.setState({ language: 'en' });
  useAi.setState({ proposals: { p1: { proposal: PROPOSAL, status: 'pending' } } });
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function renderReview() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SheetHost>
        <AiReviewScreen
          proposalId="p1"
          onBack={jest.fn()}
          onAccept={jest.fn()}
          onDiscard={jest.fn()}
        />
      </SheetHost>
    </SafeAreaProvider>,
  );
}

type Node = { parent: Node | null; type: unknown; props: Record<string, unknown> };

it('leaves room under the page for the pinned button AND the navigation bar', () => {
  const view = renderReview();
  const scroll = view.UNSAFE_root.findAll(
    (node: { type: unknown }) => typeof node.type === 'string' && /ScrollView/.test(node.type),
  )[0];
  const style = scroll.props.contentContainerStyle as { paddingBottom: number };
  const pillTop = NAV_BAR + ctaSlot.bottomPushed + ctaSlot.height;
  expect(style.paddingBottom).toBeGreaterThanOrEqual(pillTop + 16);
});

it('draws the type-a-number sheet over the screen, outside the scroll', () => {
  const view = renderReview();
  act(() => {
    fireEvent.press(view.getByLabelText('Edit numbers: Bench press'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('Type Sets, now 4'));
  });
  let node = view.getAllByText('Sets').at(-1) as unknown as Node | null;
  while (node && node.props.accessibilityViewIsModal !== true) node = node.parent;
  expect(node).not.toBeNull();
  const above: string[] = [];
  for (let at = node?.parent ?? null; at; at = at.parent) {
    if (typeof at.type === 'string' && /ScrollView/.test(at.type)) above.push(at.type);
  }
  expect(above).toEqual([]);
});
