import { afterEach, expect, it, jest } from '@jest/globals';
import { cleanup, render } from '@testing-library/react-native';
import { ScrollView, Text } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

import { PushHost } from './PushHost';
import { SheetPortal } from '../components/SheetPortal';

/**
 * Settings is a PUSHED screen since 4.1, drawn by this host — not by
 * `ShellStage`, whose layers were the only ones with a `SheetHost`. So the
 * 93dc4f7 portal found no host above Settings and drew its sheet in place,
 * inside the scroll: the 4.1.0 bug, still on the phone. Every pushed screen
 * needs its own host, as every root has one.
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

function ScrollingScreen() {
  return (
    <ScrollView>
      <Text>row</Text>
      <SheetPortal>
        <Text>the sheet</Text>
      </SheetPortal>
    </ScrollView>
  );
}

it('draws a sheet portalled from a pushed screen outside that screen’s scroll', () => {
  const view = render(
    <PushHost
      depth={1}
      topKey="1:settings"
      beneathKey="none"
      top={<ScrollingScreen />}
      renderBeneath={() => null}
      covered={makeMutable(1)}
      onRootsVisible={jest.fn()}
      onBack={jest.fn()}
    />,
  );
  expect(hasScrollAncestor(view.getByText('the sheet'))).toBe(false);
});
