/**
 * What the pinned dock at the foot of a workout offers — and, above all, that
 * the door into focus mode is in it whenever there is a set left to do.
 *
 * ── THE BUG THIS EXISTS FOR ─────────────────────────────────────────────────
 *
 * The dock (`components/SessionDock.tsx`) floats over the list, so whatever is
 * in it survives scrolling. 4.1 moved `Focus mode` OUT of it, into the list as
 * its own labelled button under the summary — and the list scrolls. Two exercises
 * down, the door into focus mode was off the top of the screen, and it was never
 * there at all before `Start workout`, though focus mode has never needed a
 * started clock (its DONE starts the session, like any ✓). The usual way in —
 * open the routine, walk to the rack — offered no focus mode until you had
 * pressed Start, then hid it as soon as you scrolled to your exercise.
 *
 * Now the rule is one sentence: while a set is unlogged, the dock has `Focus
 * mode`, started or not, scrolled or not.
 *
 * ── WHEN IT IS GONE, AND WHY THAT IS STILL FINE ────────────────────────────
 *
 *   • focus mode is open — it IS focus mode (the screen drops the whole dock);
 *   • a sheet is up (`dimmed`) — the sheet owns the screen until it is answered;
 *   • a card is lifted for reordering — the finger is dragging over that band,
 *     and a drop must not land on a button.
 *
 * All three are modes the user entered and leaves on purpose; none is scrolling.
 *
 * ── `Finish` STAYS HARD TO HIT BY ACCIDENT ─────────────────────────────────
 *
 * `Focus mode` is a separate, outlined pill ABOVE the primary rather than half
 * of it — the 2.9 split dock this family rule replaced put the two in one slot.
 * And whenever `Focus` is offered there is an unlogged set, which is exactly
 * when `Finish` opens its sheet instead of saving (`lib/finishSheet.ts`), so a
 * thumb that lands one pill low still saves nothing.
 */

export interface DockPlan {
  /** Offer `Focus mode`. */
  focus: boolean;
  /** The one gradient pill: start the workout, finish it, or none. */
  primary: 'start' | 'finish' | null;
}

export function sessionDockPlan({
  isStarted,
  unloggedSets,
  focusOpen,
  dimmed,
  lifted,
}: {
  isStarted: boolean;
  /** `progress.total - progress.done`. */
  unloggedSets: number;
  focusOpen: boolean;
  /** A sheet is up over the list. */
  dimmed: boolean;
  /** A card is lifted for reordering. */
  lifted: boolean;
}): DockPlan {
  if (focusOpen || dimmed || lifted) return { focus: false, primary: null };
  return { focus: unloggedSets > 0, primary: isStarted ? 'finish' : 'start' };
}
