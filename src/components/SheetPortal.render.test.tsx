import { afterEach, expect, it } from '@jest/globals';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

import { SheetHost, SheetPortal, withSlot, withoutSlot } from './SheetPortal';

/**
 * The portal behind the 4.1.0 Settings sheet fix: a sheet written inside a
 * scroll is drawn by the layer's host, outside the scroll; it follows its
 * owner's props and leaves with it; and with no host it draws in place.
 */

afterEach(cleanup);

function hasScrollAncestor(node: { type: unknown; parent: unknown } | null): boolean {
  let at = node?.parent as { type: unknown; parent: unknown } | null;
  while (at) {
    if (typeof at.type === 'string' && /ScrollView/.test(at.type)) return true;
    at = at.parent as { type: unknown; parent: unknown } | null;
  }
  return false;
}

function Owner() {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(true);
  return (
    <ScrollView>
      <Pressable accessibilityLabel="bump" onPress={() => setCount((c) => c + 1)} />
      <Pressable accessibilityLabel="close" onPress={() => setOpen(false)} />
      {open ? (
        <SheetPortal>
          <Text>{`sheet ${count}`}</Text>
        </SheetPortal>
      ) : null}
    </ScrollView>
  );
}

it('draws a portalled child in the host, outside the scroll it was written in', () => {
  const view = render(
    <SheetHost>
      <Owner />
    </SheetHost>,
  );
  expect(hasScrollAncestor(view.getByText('sheet 0'))).toBe(false);
});

it('follows its owner’s state and leaves when the owner closes it', () => {
  const view = render(
    <SheetHost>
      <Owner />
    </SheetHost>,
  );
  act(() => {
    fireEvent.press(view.getByLabelText('bump'));
  });
  expect(view.getByText('sheet 1')).toBeTruthy();
  act(() => {
    fireEvent.press(view.getByLabelText('close'));
  });
  expect(view.queryByText(/sheet/)).toBeNull();
});

it('draws in place when there is no host', () => {
  const view = render(<Owner />);
  expect(hasScrollAncestor(view.getByText('sheet 0'))).toBe(true);
});

it('keeps the slot table immutable', () => {
  const empty = {};
  const one = withSlot(empty, 'a', 'x');
  expect(empty).toEqual({});
  expect(one).toEqual({ a: 'x' });
  expect(withoutSlot(one, 'a')).toEqual({});
  expect(withoutSlot(one, 'b')).toBe(one);
});
