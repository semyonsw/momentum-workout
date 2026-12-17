import { beforeEach, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';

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
