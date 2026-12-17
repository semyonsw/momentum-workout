/**
 * LibrarySwitch — how the Routines screen reaches the exercise library (4.1).
 *
 * Until 4.0 it was a `Routines | Exercises` segmented switch under the header:
 * one pushed route, two halves, the shell remembering which one was up
 * (`navigation/AppShell.tsx`). The family design draws the library as a place
 * you GO from the routine list — an `Exercise library ›` row in the card at the
 * top of Routines — and the library's `‹ Back` as the way back to the list.
 *
 * The shell still holds the half and still hands this element to both screens,
 * so the change lives here rather than in the shell:
 *
 *   • on the routines half it draws the `Exercise library ›` row, whose tap
 *     flips the half (`onChange('exercises')`);
 *   • on the exercises half it draws nothing, and `switcherBack` hands the
 *     library screen a Back that flips the half back instead of popping to Home.
 *
 * REJECTED: keeping the segmented switch (two screens wearing one header, and a
 * selected state that is a place rather than a choice), and a new route for the
 * library (the shell is another screen's file; the half already is that route).
 */

import { isValidElement, type ReactNode } from 'react';
import { View } from 'react-native';

import { ListRow } from './primitives';
import { useT } from '../hooks/useT';
import type { LibraryTab } from '../lib/discoverability';

interface LibrarySwitchProps {
  value: LibraryTab;
  onChange: (tab: LibraryTab) => void;
  /** A meta line under the row — "51 exercises · 3 of your own". */
  meta?: string;
}

export function LibrarySwitch({ value, onChange, meta }: LibrarySwitchProps) {
  const t = useT();
  if (value !== 'routines') return null;
  return (
    <View>
      <ListRow label={t('Exercise library')} meta={meta} onPress={() => onChange('exercises')} />
    </View>
  );
}

/**
 * The library's `‹ Back` when it was reached through the switch: back to the
 * routine list rather than off the stack. Null for any other `switcher` (or
 * none), so the caller keeps its own `onBack`.
 */
export function switcherBack(switcher: ReactNode): (() => void) | null {
  if (!isValidElement<LibrarySwitchProps>(switcher) || switcher.type !== LibrarySwitch) return null;
  const { value, onChange } = switcher.props;
  return value === 'exercises' ? () => onChange('routines') : null;
}

/** The same element with a meta line added — the routine list knows the counts. */
export function withLibraryMeta(switcher: ReactNode, meta: string): ReactNode {
  if (!isValidElement<LibrarySwitchProps>(switcher) || switcher.type !== LibrarySwitch) {
    return switcher;
  }
  return <LibrarySwitch {...switcher.props} meta={meta} />;
}
