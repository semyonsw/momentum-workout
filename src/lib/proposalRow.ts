/**
 * A suggestion card's exercise row — one line or two.
 *
 *   Bench press      4 × 8–10 · 60 kg  4 × 8–10 · 62.5 kg  CHANGED   ← wide
 *
 *   Bench press                                                      ← narrow
 *   4 × 8–10 · 60 kg  4 × 8–10 · 62.5 kg  CHANGED
 *
 * 4.1.0 drew every row on one line. A changed row's struck-out numbers, new
 * numbers and tag come to about 290 dp, and a chat card on a 360–412 dp phone
 * leaves its row 262–314: the name was squeezed to nothing and the rest
 * clipped. So the row stacks whenever the name, the numbers and the tag do not
 * ALL fit at full width, and the name keeps the whole first line. Rejected:
 * shrinking the type below the 12.5 floor, and dropping the `was` numbers (the
 * card is where a change is read before Apply).
 *
 * An estimate (`textWidth`), like `buttonsShareRow` in `sessionRow.ts`: it errs
 * wide, which costs a stacked row that might just have fitted, never a clipped
 * one. Pure; `components/AiProposalCard` only draws what this says.
 */

import { textWidth } from './setRowLayout';

/** The chat thread's side gutter, each side (`AiChatScreen`). */
const CHAT_GUTTER = 20;
/** The card's padding, each side. */
const CARD_PADDING = 16;
/** The rows' table: a 1 dp edge each side, then 12 dp row padding each side. */
const TABLE_EDGE = 1;
const ROW_PADDING = 12;

/** The type the row draws at, and the space between its parts. */
const NAME_FONT = 14;
const WAS_FONT = 12.5;
const NOW_FONT = 13;
const TAG_FONT = 12.5;
const TAG_TRACKING = 0.9;
const NAME_GAP = 8;
const WAS_GAP = 6;
const TAG_GAP = 8;

/** What a row of the card has for its contents at a screen width. */
export function proposalRowWidth(screenWidth: number): number {
  return Math.max(
    0,
    screenWidth - 2 * CHAT_GUTTER - 2 * CARD_PADDING - 2 * TABLE_EDGE - 2 * ROW_PADDING,
  );
}

/** The parts of one row, as drawn: `was` only on a changed row, `tag` when tagged. */
export interface ProposalRowText {
  name: string;
  was?: string;
  now: string;
  tag?: string;
}

/** The width of the numbers and the tag: everything a row draws after the name. */
function numbersWidth({ was, now, tag }: ProposalRowText): number {
  const wasWidth = was ? textWidth(was, WAS_FONT) + WAS_GAP : 0;
  const tagText = tag?.toUpperCase();
  const tagWidth = tagText
    ? textWidth(tagText, TAG_FONT) + TAG_TRACKING * tagText.length + TAG_GAP
    : 0;
  return wasWidth + textWidth(now, NOW_FONT) + tagWidth;
}

/** Can the numbers and the tag share the name's line, with nothing cut? */
export function proposalNumbersFitBesideName(row: ProposalRowText, rowWidth: number): boolean {
  return textWidth(row.name, NAME_FONT) + NAME_GAP + numbersWidth(row) <= rowWidth;
}
