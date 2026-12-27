import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiChatScreen } from './AiChatScreen';
import { SheetHost } from '../components/SheetPortal';
import { useAi, type AiMessage, type ChangesChatBlock } from '../state/aiStore';
import { useSettings } from '../state/settingsStore';

/**
 * The editable changes card inside the real thread, as 4.1.2 found it broken:
 *
 * - its rename sheet was drawn INSIDE the card (a sheet fills its parent), so
 *   it covered one message, spilled where Android takes no touches and was
 *   painted over by the messages after it — it must be drawn by the screen
 *   layer's `SheetHost`, outside the thread's scroll;
 * - the thread scrolled to its end on every content-size change, so Edit or a
 *   ✕ on a card above the newest message threw the user to the bottom — only a
 *   new turn may do that.
 */

const mockEditChange = jest.fn();
jest.mock('../state/aiActions', () => ({
  chatContext: () => ({ count: 0 }),
  discardChanges: jest.fn(),
  discardProposal: jest.fn(),
  discardSequence: jest.fn(),
  editChange: (...args: unknown[]) => mockEditChange(...args),
  removeSequenceStep: jest.fn(),
  reorderChange: jest.fn(),
  sendMessage: jest.fn(() => Promise.resolve()),
  setSequenceNext: jest.fn(),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const AT = '2026-12-01T10:00:00.000Z';

const CARD: ChangesChatBlock = {
  type: 'changes',
  changes: [
    { target: 'exercise_create', field: 'create', ref: 'new_1', name: 'Hang', kind: 'seconds' },
    { target: 'exercise', id: 'ex_bench', field: 'rest_seconds', value: 90 },
  ],
  rows: [
    { subject: 'Hang', label: 'New exercise', from: '', to: 'Time', at: 0 },
    { subject: 'Bench press', label: 'Rest between sets', from: '2:00', to: '1:30', at: 1 },
  ],
  why: 'As asked.',
  status: 'pending',
};

/** The card, then a later answer under it — so the card is NOT the last item. */
const THREAD: AiMessage[] = [
  { id: 'm1', role: 'user', text: 'Add a hang', at: AT },
  { id: 'm2', role: 'model', blocks: [CARD], raw: '{}', at: AT },
  {
    id: 'm3',
    role: 'model',
    blocks: [{ type: 'text', text: 'Anything else?' }],
    raw: '{}',
    at: AT,
  },
];

const scrollToEnd = ScrollView.prototype.scrollToEnd as unknown as jest.Mock;

function draw() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SheetHost>
        <AiChatScreen
          section="Workout"
          onPromptSent={jest.fn()}
          onBack={jest.fn()}
          onReview={jest.fn()}
          onAccept={jest.fn()}
          onApplySequence={jest.fn()}
          onApplyChanges={jest.fn()}
          onToast={jest.fn()}
        />
      </SheetHost>
    </SafeAreaProvider>,
  );
}

type Node = { type: unknown; props: Record<string, unknown>; parent: Node | null };

/** Whether `node` sits inside an element whose props pass `test`. */
function inside(node: Node, test: (props: Record<string, unknown>) => boolean): boolean {
  for (let at = node.parent; at; at = at.parent) if (test(at.props)) return true;
  return false;
}

beforeEach(() => {
  jest.useFakeTimers();
  useSettings.setState({ language: 'en' });
  useAi.setState({
    chats: { Workout: THREAD },
    pending: { Workout: false },
    retrying: { Workout: false },
  });
  mockEditChange.mockClear();
});
afterEach(() => {
  cleanup();
  useAi.setState({ chats: { Workout: [] } });
  jest.clearAllTimers();
  jest.useRealTimers();
});

it('draws the rename sheet in the screen layer, outside the thread, and Save sends it', () => {
  const view = draw();
  act(() => {
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('Change: New exercise'));
  });
  const field = view.getByDisplayValue('Hang');
  // Not in the thread's scroll, and so not in the card or the message either.
  const inThread = (props: Record<string, unknown>) =>
    props.accessibilityLabel === 'AI coach · Workout';
  expect(inside(field as unknown as Node, inThread)).toBe(false);
  const save = view.getByText('Save');
  expect(inside(save as unknown as Node, inThread)).toBe(false);
  act(() => {
    fireEvent.changeText(field, 'Dead hang');
  });
  act(() => {
    fireEvent.press(save);
  });
  expect(mockEditChange).toHaveBeenCalledWith('Workout', 'm2', 0, {
    kind: 'text',
    text: 'Dead hang',
  });
  expect(view.queryByDisplayValue('Dead hang')).toBeNull();
});

it('editing a card above the newest message does not scroll to the end; a new message does', () => {
  const view = draw();
  const thread = view.UNSAFE_getAllByType(ScrollView)[0];
  scrollToEnd.mockClear();

  // The finger lands on the thread, then Edit and a ✕ resize the card.
  act(() => {
    fireEvent(thread, 'touchStart');
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  act(() => {
    fireEvent(thread, 'contentSizeChange', 360, 1400);
  });
  act(() => {
    fireEvent(thread, 'touchStart');
    fireEvent.press(view.getByLabelText('Take out: Bench press Rest between sets'));
  });
  act(() => {
    fireEvent(thread, 'contentSizeChange', 360, 1300);
  });
  expect(mockEditChange).toHaveBeenCalledWith('Workout', 'm2', 1, { kind: 'remove' });
  expect(scrollToEnd).not.toHaveBeenCalled();

  // A new turn follows the thread down again, through its late layout too.
  act(() => {
    useAi.setState({
      chats: { Workout: [...THREAD, { id: 'm4', role: 'user', text: 'Thanks', at: AT }] },
    });
  });
  act(() => {
    fireEvent(thread, 'contentSizeChange', 360, 1500);
  });
  expect(scrollToEnd.mock.calls.length).toBeGreaterThanOrEqual(2);
});
