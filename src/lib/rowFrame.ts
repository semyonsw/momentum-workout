/**
 * The frame round a History row, closed and open — and the Android bug that
 * decided its shape.
 *
 *   closed   a hairline under the row, nothing else
 *   open     a lit card: radius 20, a 1 dp c2 edge all round, the card fill
 *
 * ── THE BLANK CARD (4.1.1 and 4.1.2 on the phone) ──────────────────────────
 *
 * Opening a workout drew a lit, rounded card the height of the session with
 * NOTHING in it — not the body, not even the row's own title and chevron, which
 * had been on screen a frame earlier. The render tests passed, because React was
 * right: everything was mounted at opacity 1. The bug is in React Native 0.81's
 * Android drawing, and it takes two ingredients:
 *
 *   1. A border width that goes AWAY. The closed row set `borderBottomWidth: 1`
 *      and the open one did not, so on opening React sent
 *      `borderBottomWidth: null`. `ReactViewManager.setBorderWidth` takes that
 *      as its `defaultFloat = Float.NaN`, and
 *      `BackgroundStyleApplicator.setBorderWidth` stores the NaN, not a null, in
 *      the composite background's `BorderInsets`. `BorderInsets.resolve` falls
 *      back to `ALL` only past a NULL (`?:`), so the bottom inset resolves to
 *      NaN from then on. The border itself is drawn by `BorderDrawable`, whose
 *      `Spacing` treats NaN as "unset" and falls back to `borderWidth: 1` — so
 *      the lit edge looked perfect.
 *   2. `overflow: 'hidden'`. `ReactViewGroup.dispatchDraw` then calls
 *      `clipToPaddingBox`, which builds the padding box as
 *      `bounds.bottom - insets.bottom` = NaN and clips the canvas to it. A NaN
 *      rect is an EMPTY clip: every child of the card is cut away, while the
 *      background (`drawRoundRect` on the border box, no insets) and the border
 *      were drawn before the clip and survive. A lit, empty card.
 *
 * Remove either ingredient and the children draw. So the frame removes BOTH:
 *
 *   • it never clips — nothing in the open row bleeds past its corners (the
 *     header and every action are inset by `px-lg`, and nothing in it paints a
 *     full-width fill), so the clip bought nothing a reader could see;
 *   • both states carry the SAME border-width keys with real numbers, so no
 *     width is ever reset to NaN in the first place.
 *
 * `droppedBorderWidths` is the second rule as something a test can hold: any
 * border-width key one state sets and the next leaves out is a NaN on Android.
 *
 * REJECTED: keeping the clip and only fixing the keys. It works today, and it is
 * one forgotten key from the blank card again; a clip that hides nothing is not
 * worth that. REJECTED too: `borderBottomWidth: 0` "to be safe" while still
 * dropping `borderBottomColor` — colours reset to null harmlessly, so only the
 * widths need to stay, but the frame keeps every key anyway so a later edit
 * cannot reintroduce the asymmetry by accident.
 */

/** Every border-width style key React Native's Android view manager knows. */
export const BORDER_WIDTH_KEYS = [
  'borderWidth',
  'borderTopWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderRightWidth',
  'borderStartWidth',
  'borderEndWidth',
] as const;

/**
 * The border-width keys `from` sets and `to` leaves out (or sets to
 * `undefined`/`null`) — each one reaches Android as NaN on the change from one
 * to the other. Empty when the change is safe.
 */
export function droppedBorderWidths(from: object, to: object): string[] {
  const before = from as Record<string, unknown>;
  const after = to as Record<string, unknown>;
  return BORDER_WIDTH_KEYS.filter((key) => before[key] != null && after[key] == null);
}

export interface RowFrameColors {
  /** The closed row's under-line. */
  hairline: string;
  /** The open card's lit edge. */
  lit: string;
  /** The open card's fill. */
  fill: string;
  /** The open card's corner. */
  radius: number;
}

export interface RowFrame {
  marginVertical: number;
  borderRadius: number;
  borderWidth: number;
  borderBottomWidth: number;
  borderColor: string;
  borderBottomColor: string;
  backgroundColor: string;
}

/**
 * The row's frame. Same keys either way, every width a number, and no
 * `overflow` — see the header for why each of those is load-bearing.
 */
export function historyRowFrame(isOpen: boolean, colors: RowFrameColors): RowFrame {
  return isOpen
    ? {
        marginVertical: 6,
        borderRadius: colors.radius,
        borderWidth: 1,
        borderBottomWidth: 1,
        // The open session is lit at the edge: the one being looked at.
        borderColor: colors.lit,
        borderBottomColor: colors.lit,
        backgroundColor: colors.fill,
      }
    : {
        marginVertical: 0,
        borderRadius: 0,
        borderWidth: 0,
        borderBottomWidth: 1,
        borderColor: 'transparent',
        borderBottomColor: colors.hairline,
        backgroundColor: 'transparent',
      };
}
