import { beforeEach, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import { AiSequenceCard } from './AiSequenceCard';
import { useLibrary } from '../state/libraryStore';
import { useSettings } from '../state/settingsStore';

/**
 * A routine name has no length limit, and a suggested loop draws each one in a
 * chip of a wrapping row. 4.1.0's chip took the width of its text and nothing
 * capped it, so a long name ran out of the card on a 360–412 dp phone instead
 * of being cut with an ellipsis. The chip must be capped at its row and its
 * name allowed to shrink.
 */

const LONG = 'Upper body strength and hypertrophy, heavy week';

beforeEach(() => {
  useSettings.setState({ language: 'en' });
  useLibrary.setState({
    routines: [{ id: 'r1', name: LONG } as never],
    sequence: { routineIds: [], next: 0 } as never,
  });
});

it('keeps a long routine name inside the card', () => {
  const view = render(
    <AiSequenceCard
      block={{ type: 'sequence', routineIds: ['r1'], next: 0, why: '', status: 'pending' }}
      onApply={jest.fn()}
      onDiscard={jest.fn()}
    />,
  );
  const name = view.getByText(LONG);
  expect(StyleSheet.flatten(name.props.style)).toMatchObject({ flexShrink: 1 });
  const chip = name.parent?.parent;
  expect(StyleSheet.flatten(chip?.props.style)).toMatchObject({ maxWidth: '100%' });
});

/**
 * Edit mode: tap a step to make it next, ✕ to take it out — and no ✕ on a
 * loop of one, which `Not now` already answers.
 */
it('in Edit, a step is made next by a tap and taken out by its cross', () => {
  useLibrary.setState({
    routines: [{ id: 'a', name: 'Push' } as never, { id: 'b', name: 'Pull' } as never],
  });
  const onRemoveStep = jest.fn();
  const onSetNext = jest.fn();
  const view = render(
    <AiSequenceCard
      block={{ type: 'sequence', routineIds: ['a', 'b'], next: 0, why: '', status: 'pending' }}
      onApply={jest.fn()}
      onDiscard={jest.fn()}
      onRemoveStep={onRemoveStep}
      onSetNext={onSetNext}
    />,
  );
  expect(view.queryByLabelText('Train Pull next')).toBeNull();
  act(() => {
    fireEvent.press(view.getByLabelText('Edit this suggestion'));
  });
  act(() => {
    fireEvent.press(view.getByLabelText('Train Pull next'));
  });
  expect(onSetNext).toHaveBeenCalledWith(1);
  act(() => {
    fireEvent.press(view.getByLabelText('Take out step 1: Push'));
  });
  expect(onRemoveStep).toHaveBeenCalledWith(0);
});

it('a loop of one has no cross, and a decided loop no Edit', () => {
  const props = {
    onApply: jest.fn(),
    onDiscard: jest.fn(),
    onRemoveStep: jest.fn(),
    onSetNext: jest.fn(),
  };
  const one = render(
    <AiSequenceCard
      block={{ type: 'sequence', routineIds: ['r1'], next: 0, why: '', status: 'pending' }}
      {...props}
    />,
  );
  act(() => {
    fireEvent.press(one.getByLabelText('Edit this suggestion'));
  });
  expect(one.queryByLabelText(/^Take out step/)).toBeNull();
  const done = render(
    <AiSequenceCard
      block={{ type: 'sequence', routineIds: ['r1'], next: 0, why: '', status: 'accepted' }}
      {...props}
    />,
  );
  expect(done.queryByLabelText('Edit this suggestion')).toBeNull();
});
