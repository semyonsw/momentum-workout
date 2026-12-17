import { beforeEach, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { AiProposalCard } from './AiProposalCard';
import type { ReviewProposal } from '../lib/ai/aiProposal';
import { useSettings } from '../state/settingsStore';

/**
 * 4.1.0 BUG: a pending suggestion drew `Not now`, `Edit numbers` and
 * `Add to routines` as three equal pills in ONE row. In a chat card on a
 * 360–412 dp phone each pill is 90–108 dp wide, 58–76 dp of it for the label
 * (16 dp padding a side) — so "Edit numbers" and "Add to routines" were cut to
 * "Edit nu…" and "Add to r…". No row may hold more than two of them.
 */

const PROPOSAL: ReviewProposal = {
  kind: 'new',
  name: 'Push day',
  focus: 'Chest',
  why: '',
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

/* A 360 dp phone — the narrow end the card has to fit. */
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 780, scale: 3, fontScale: 1 }),
}));

beforeEach(() => {
  useSettings.setState({ language: 'en' });
});

type Node = { parent: Node | null; type: unknown; props: Record<string, unknown> };

/** The nearest host view above `node` that lays its children out in a row. */
function rowOf(node: Node): Node | null {
  for (let at = node.parent; at; at = at.parent) {
    const className = at.props.className;
    if (typeof className === 'string' && className.includes('flex-row')) return at;
    const style = at.props.style as { flexDirection?: string } | undefined;
    if (style && !Array.isArray(style) && style.flexDirection === 'row') return at;
  }
  return null;
}

it('never squeezes three action pills into one row', () => {
  const view = render(
    <AiProposalCard
      stored={{ proposal: PROPOSAL, status: 'pending' }}
      onReview={jest.fn()}
      onAccept={jest.fn()}
      onDiscard={jest.fn()}
    />,
  );
  const pills = ['Not now', 'Edit numbers', 'Add to routines'].map(
    (label) => view.getByLabelText(label) as unknown as Node,
  );
  const rows = pills.map(rowOf);
  const counts = new Map<Node | null, number>();
  for (const row of rows) counts.set(row, (counts.get(row) ?? 0) + 1);
  expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  /* And all three are still there to press. */
  expect(pills).toHaveLength(3);
});

/**
 * 4.1.0 BUG: a CHANGED row drew `name · was · new · CHANGED` on one line. On a
 * 360 dp phone the numbers and the tag took about 290 dp of a 262 dp row, the
 * name was squeezed to nothing and the rest clipped. There, the numbers and the
 * tag go on a line of their own under the name (`lib/proposalRow.ts`).
 */
it('puts a changed row’s numbers under the name on a narrow phone', () => {
  const edit: ReviewProposal = {
    ...PROPOSAL,
    kind: 'edit',
    rows: [
      {
        ...PROPOSAL.rows[0],
        exerciseId: 'ex_bench',
        reps: 10,
        repsMin: 8,
        weightKg: 62.5,
        was: { sets: 4, reps: 10, repsMin: 8, weightKg: 60 },
      },
    ],
  };
  const view = render(
    <AiProposalCard
      stored={{ proposal: edit, status: 'pending' }}
      onReview={jest.fn()}
      onAccept={jest.fn()}
    />,
  );
  const name = view.getByText('Bench press') as unknown as Node;
  const now = view.getByText('4 × 8–10 · 62.5 kg') as unknown as Node;
  const was = view.getByText('4 × 8–10 · 60 kg') as unknown as Node;
  const tag = view.getByText('changed') as unknown as Node;
  expect(rowOf(now)).not.toBe(rowOf(name));
  expect(rowOf(was)).toBe(rowOf(now));
  expect(rowOf(tag)).toBe(rowOf(now));
});
