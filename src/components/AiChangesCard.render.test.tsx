import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AiChangesCard } from './AiChangesCard';
import type { ChangesChatBlock } from '../state/aiStore';
import { useSettings } from '../state/settingsStore';

/**
 * The changes card's Edit mode, as a thumb meets it: `Edit` only on a pending
 * card whose rows know their change; then a ✕ per row, − / + on a number, a tap
 * on a choice, and a name retyped in a sheet — each reaching `onEdit` with the
 * change's index (not the row's place) and the edit. Apply stays where it was.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function card(over: Partial<ChangesChatBlock> = {}): ChangesChatBlock {
  return {
    type: 'changes',
    changes: [
      { target: 'exercise_create', field: 'create', ref: 'new_1', name: 'Hang', kind: 'seconds' },
      { target: 'exercise', id: 'ex_bench', field: 'rest_seconds', value: 90 },
      { target: 'exercise', id: 'ex_dips', field: 'kind', value: 'weighted' },
      { target: 'routine', field: 'delete', id: 'r_lower', name: 'Lower' },
    ],
    rows: [
      { subject: 'Hang', label: 'New exercise', from: '', to: 'Time', at: 0 },
      { subject: 'Bench press', label: 'Rest between sets', from: '2:00', to: '1:30', at: 1 },
      {
        subject: 'Dips',
        label: 'Exercise type',
        from: 'Bodyweight reps',
        to: 'Plates or machine',
        at: 2,
      },
      {
        subject: 'Lower',
        label: 'Delete routine',
        from: '',
        to: 'Deleted',
        destructive: true,
        at: 3,
      },
    ],
    why: 'As asked.',
    status: 'pending',
    ...over,
  };
}

function draw(block: ChangesChatBlock, onEdit?: (at: number, edit: unknown) => void) {
  const onApply = jest.fn();
  const view = render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AiChangesCard block={block} onApply={onApply} onDiscard={jest.fn()} onEdit={onEdit} />
    </SafeAreaProvider>,
  );
  return { view, onApply };
}

beforeEach(() => {
  useSettings.setState({ language: 'en' });
});

it('offers Edit on a pending card only', () => {
  expect(draw(card(), jest.fn()).view.getByLabelText('Edit this suggestion')).toBeTruthy();
  expect(
    draw(card({ status: 'accepted' }), jest.fn()).view.queryByLabelText('Edit this suggestion'),
  ).toBeNull();
  // No handler, or rows stored before rows knew their change: nothing to edit with.
  expect(draw(card()).view.queryByLabelText('Edit this suggestion')).toBeNull();
  const old = card();
  const legacy = { ...old, rows: old.rows.map(({ at: _at, ...row }) => row) };
  expect(draw(legacy, jest.fn()).view.queryByLabelText('Edit this suggestion')).toBeNull();
});

it('draws no controls until Edit is pressed', () => {
  const { view } = draw(card(), jest.fn());
  expect(view.queryByLabelText('More: Rest between sets')).toBeNull();
  expect(view.queryAllByLabelText(/^Take out: /)).toHaveLength(0);
  act(() => {
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  expect(view.getAllByLabelText(/^Take out: /)).toHaveLength(4);
  expect(view.getByLabelText('Done editing')).toBeTruthy();
});

it('each control reaches onEdit with the change index and the edit', () => {
  const onEdit = jest.fn();
  const { view, onApply } = draw(card(), onEdit);
  act(() => {
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('More: Rest between sets'));
  });
  expect(onEdit).toHaveBeenLastCalledWith(1, { kind: 'step', direction: 1 });
  act(() => {
    fireEvent.press(view.getByLabelText('Less: Rest between sets'));
  });
  expect(onEdit).toHaveBeenLastCalledWith(1, { kind: 'step', direction: -1 });
  act(() => {
    fireEvent.press(view.getByLabelText('Switch: Exercise type'));
  });
  expect(onEdit).toHaveBeenLastCalledWith(2, { kind: 'cycle' });
  act(() => {
    fireEvent.press(view.getByLabelText('Take out: Lower Delete routine'));
  });
  expect(onEdit).toHaveBeenLastCalledWith(3, { kind: 'remove' });
  // A delete has nothing to change but whether it happens.
  expect(view.queryByLabelText('More: Delete routine')).toBeNull();
  // Apply is still there, and still Apply.
  act(() => {
    fireEvent.press(view.getByLabelText('Apply changes'));
  });
  expect(onApply).toHaveBeenCalledTimes(1);
});

it('a name is retyped in a sheet, and only Save sends it', () => {
  const onEdit = jest.fn();
  const { view } = draw(card(), onEdit);
  act(() => {
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('Change: New exercise'));
  });
  const field = view.getByDisplayValue('Hang');
  act(() => {
    fireEvent.changeText(field, 'Dead hang');
  });
  expect(onEdit).not.toHaveBeenCalled();
  act(() => {
    fireEvent.press(view.getByText('Save'));
  });
  expect(onEdit).toHaveBeenCalledWith(0, { kind: 'text', text: 'Dead hang' });
  expect(view.queryByDisplayValue('Dead hang')).toBeNull();
});

it('an emptied name cannot be saved', () => {
  const onEdit = jest.fn();
  const { view } = draw(card(), onEdit);
  act(() => {
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('Change: New exercise'));
  });
  act(() => {
    fireEvent.changeText(view.getByDisplayValue('Hang'), '   ');
  });
  act(() => {
    fireEvent.press(view.getByText('Save'));
  });
  expect(onEdit).not.toHaveBeenCalled();
});
