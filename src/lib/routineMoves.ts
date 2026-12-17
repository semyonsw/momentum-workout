/**
 * MOVE UP / MOVE DOWN — the reorder you can do without holding anything (4.1).
 *
 *   ┌ Bench press ─────────────────────────────┐
 *   │ ( Move up )  ( Move down )               │   ← labelled, 44 dp, always there
 *   └──────────────────────────────────────────┘
 *
 * Until 4.0 every list in the app reordered by a long press and a slide, and the
 * only other way in was a screen reader's `accessibilityActions` — a hold nobody
 * can see is a feature nobody finds. The family design's rule is that no action
 * is long-press-only, so each reorderable row now carries two labelled buttons
 * that move it one place. The drag stays as the fast path for a long move.
 *
 * One step at a time, and the button at the end it cannot move past is drawn
 * DISABLED rather than hidden: a row whose controls change shape depending on
 * where it sits is a row you have to read twice. That is `moveAvailability`.
 *
 * `stepTarget` speaks the drag's language — an index into the list WITHOUT the
 * moved row, what `useDragReorder.move` and `lib/reorder.moveToIndex` already
 * take — so a button press and a drop are the same commit, not two splices to
 * keep in agreement. REJECTED: a second "swap with neighbour" mutation per screen;
 * the routine editor, the session and the AI order list would each have grown one.
 *
 * Pure and renderer-free.
 */

/** Which of the two buttons does anything for the row at `index` of `count`. */
export function moveAvailability(
  index: number,
  count: number,
): { canMoveUp: boolean; canMoveDown: boolean } {
  const inList = index >= 0 && index < count;
  return { canMoveUp: inList && index > 0, canMoveDown: inList && index < count - 1 };
}

/**
 * Where a one-place move of `id` lands, as an index into the list without it —
 * or null when it is already at that end (or not in the list), so the caller
 * commits nothing rather than a no-op splice.
 */
export function stepTarget(ids: readonly string[], id: string, direction: -1 | 1): number | null {
  const from = ids.indexOf(id);
  if (from === -1) return null;
  const to = from + direction;
  if (to < 0 || to >= ids.length) return null;
  // Without the row, the slot one above it is `from - 1` and the slot one below
  // it is `from + 1` — the row's own removal shifts nothing before it.
  return to;
}

/**
 * A copy of `items` with the one matching `isMatch` moved one place. The input is
 * returned as a copy unchanged at either end, so a stray press can never reorder
 * anything else.
 */
export function moveOneStep<T>(
  items: readonly T[],
  isMatch: (item: T) => boolean,
  direction: -1 | 1,
): T[] {
  const from = items.findIndex(isMatch);
  const to = from + direction;
  if (from === -1 || to < 0 || to >= items.length) return [...items];
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
