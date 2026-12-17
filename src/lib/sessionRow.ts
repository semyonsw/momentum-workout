/**
 * THE 4.1 SET TABLE — `SET | LAST | KG | REPS | Log`, and the small decisions
 * each of its cells makes.
 *
 *   ┌ 40 ┬─── 1fr ───┬── 62 ──┬─ 52 ─┬──── 72 ────┐
 *   │ W  │ 40 × 10   │   40   │  10  │  Done ✓    │  ← a logged warm-up, amber W
 *   │ 3  │ 80 × 6    │   80   │   6  │ ▓▓ Log ▓▓  │  ← up next: the gradient Log
 *   │ 4  │ 80 × 5    │   80   │   6  │    Log     │  ← later: a chip Log
 *   └────┴───────────┴────────┴──────┴────────────┘
 *
 * It replaced `setRowLayout.ts`'s `80 | 1fr | 1fr | 48` row, whose one-tap ✓ was
 * a 44 dp circle with no word on it. The family design asks for a labelled `Log`
 * at least 64 dp tall, and for LAST SESSION'S NUMBERS IN THEIR OWN COLUMN, so the
 * wells can drop their units (the column header says `KG`) and the weight well
 * can be a fixed 62 instead of half the leftover width.
 *
 * ── WHY LAST IS THE FLEXIBLE COLUMN ──────────────────────────────────────────
 *
 * Everything you press has a fixed width, so the targets never move between a
 * 360 dp phone and a 412 dp one; the column you only READ takes what is left.
 * On a narrow phone that can be too little for `102.5 × 10` on one line, so it
 * stacks (`lastFitsOneLine`) rather than shrinking below the type floor.
 *
 * ── THE LOG CELL HAS THREE STATES, AND ONE TAP IN EACH ──────────────────────
 *
 *   • `done`  — `Done ✓` on the success tint; a tap takes the set back.
 *   • `next`  — the gradient `Log`, on the one row of the session that is next.
 *   • `open`  — a chip `Log` on every other unlogged row. Still one tap: a set
 *               done out of order is logged exactly like the next one.
 *
 * Rejected: a ✓ glyph with the word only in the screen-reader label (the 4.0
 * row), and logging by tapping the whole row (it fought the KG / REPS wells).
 *
 * Pure and renderer-free; `SetRow` and `ExerciseCard` only draw what this says.
 */

import type { CountUnit, ID, UnitSystem } from '../types/models';
import { movableRange } from './setOrder';
import { textWidth } from './setRowLayout';

/** The grid, in dp. */
export const SESSION_ROW = {
  /** Every row, and so every target in it: the in-session floor is 64. */
  height: 64,
  set: 40,
  /** The tag inside the SET cell: a 32 dp rounded square. */
  tag: 32,
  kg: 62,
  reps: 52,
  log: 72,
  gap: 6,
  /** The card's inner padding, each side. */
  cardPadding: 14,
  /** The session list's side gutter, each side. */
  gutter: 16,
  /** The LAST column's text size. */
  lastFont: 15,
} as const;

/** What the LAST column is left with at a screen width. */
export function lastColumnWidth(screenWidth: number, hasWeight = true): number {
  const inner = screenWidth - 2 * SESSION_ROW.gutter - 2 * SESSION_ROW.cardPadding;
  const fixed =
    SESSION_ROW.set + SESSION_ROW.reps + SESSION_ROW.log + (hasWeight ? SESSION_ROW.kg : 0);
  const gaps = (hasWeight ? 4 : 3) * SESSION_ROW.gap;
  return Math.max(0, inner - fixed - gaps);
}

/**
 * The count well's width. With no weight column the count takes the weight's
 * place as well, so a bodyweight row's numbers sit where a loaded row's do.
 */
export function countColumnWidth(hasWeight: boolean): number {
  return hasWeight ? SESSION_ROW.reps : SESSION_ROW.reps + SESSION_ROW.gap + SESSION_ROW.kg;
}

/** Does `text` fit the LAST column on one line, or does it stack? */
export function lastFitsOneLine(text: string, columnWidth: number): boolean {
  return textWidth(text, SESSION_ROW.lastFont) <= columnWidth;
}

export type LogCell = 'done' | 'next' | 'open';

/** Which of the three Log buttons a row draws — see the file header. */
export function logCell(set: { isCompleted: boolean }, isUpNext: boolean): LogCell {
  if (set.isCompleted) return 'done';
  return isUpNext ? 'next' : 'open';
}

/** The SET cell's tag: the working number, or `W` for a warm-up. */
export function setTag(isWarmup: boolean, workingNumber: number | null): string {
  return isWarmup || workingNumber == null ? 'W' : String(workingNumber);
}

/** The weight column's header, in the user's unit. */
export function weightHeader(unitSystem: UnitSystem): string {
  return unitSystem === 'imperial' ? 'LB' : 'KG';
}

/**
 * The count column's header. A timed set (a plank, a boxing round) is stored in
 * seconds and drawn as a clock, so its column is `TIME` — `REPS` over `1:30`
 * would be a lie, and `SECONDS` over `1:30` a different one.
 */
export function countHeader(countUnit: CountUnit): string {
  switch (countUnit) {
    case 'seconds':
    case 'rounds':
      return 'TIME';
    case 'meters':
      return 'METRES';
    default:
      return 'REPS';
  }
}

/**
 * What the set's tools may do. A set moves only inside the run of unlogged rows
 * after the last logged one (`lib/setOrder.ts`), so `Move up` is off on the
 * first movable row and both are off on a logged one. `Remove` is always there:
 * a logged set leaves with an Undo.
 */
export function setTools(
  sets: readonly { localId: ID; isCompleted: boolean }[],
  setId: ID,
): { index: number; canMoveUp: boolean; canMoveDown: boolean } {
  const index = sets.findIndex((s) => s.localId === setId);
  const range = movableRange(sets);
  if (index === -1 || !range || index < range[0] || index > range[1]) {
    return { index, canMoveUp: false, canMoveDown: false };
  }
  return { index, canMoveUp: index > range[0], canMoveDown: index < range[1] };
}

/**
 * Where an exercise may go with `Move up` / `Move down` — the visible twins of
 * the long-press drag, which stays as a shortcut. Index-based because the store's
 * `moveEntry` takes the index the exercise should land at.
 */
export function entryMoves(
  ids: readonly ID[],
  id: ID,
): { index: number; canMoveUp: boolean; canMoveDown: boolean } {
  const index = ids.indexOf(id);
  return { index, canMoveUp: index > 0, canMoveDown: index !== -1 && index < ids.length - 1 };
}

/** What the open card leaves its contents at a screen width. */
export function cardInnerWidth(screenWidth: number): number {
  return screenWidth - 2 * SESSION_ROW.gutter - 2 * SESSION_ROW.cardPadding;
}

/** `SessionButton`'s side padding, each side, and the gap between card buttons. */
const BUTTON_PADDING = 12;
const BUTTON_GAP = 8;
/** The caption in front of a set's tools (`Set 3`) is drawn at 13. */
const CAPTION_FONT = 13;

/**
 * Can these labelled buttons share ONE line of a card without a label clipping?
 *
 * The card's button rows are `flex` (equal shares, or `weights`) with
 * single-line labels, so a label longer than its share draws as `Move d…`. The
 * footer `Move up | Move down | Remove exercise` and a set's
 * `Set 3 | Move up | Move down | Remove` did exactly that on 360–412 dp phones.
 * When this says no, the card stacks the row — the danger button gets a line of
 * its own — rather than shrink the type or the 48 dp targets. `leading` is a
 * caption drawn before the buttons on the same line.
 *
 * An estimate (`textWidth`), like `lastFitsOneLine`: it errs wide, which costs
 * a stacked row on a phone that might just have fitted, never a clipped label.
 */
export function buttonsShareRow(
  labels: readonly string[],
  fontSize: number,
  rowWidth: number,
  { weights, leading }: { weights?: readonly number[]; leading?: string } = {},
): boolean {
  if (labels.length === 0) return true;
  const caption = leading ? textWidth(leading, CAPTION_FONT) + BUTTON_GAP : 0;
  const shares = labels.map((_, i) => weights?.[i] ?? 1);
  const total = shares.reduce((sum, w) => sum + w, 0);
  const room = rowWidth - caption - BUTTON_GAP * (labels.length - 1);
  return labels.every(
    (label, i) => textWidth(label, fontSize) + 2 * BUTTON_PADDING <= (room * shares[i]) / total,
  );
}
