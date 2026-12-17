/**
 * The nav model — two roots, one action between them, two pushed places — and
 * the gestures between them.
 *
 *   ┌──────────────────────────────────────────┐
 *   │  Workout       ( + )         History     │   the bar: root · action · root
 *   │              Quick start                 │
 *   └──────────────────────────────────────────┘
 *   Home header:  [ Routines ]  [ Settings ]       pushed, with a `‹ Back`
 *
 * ── WHY THREE ITEMS, ONE OF THEM NOT A PLACE (4.1) ────────────────────────
 *
 * 4.0 had four tabs — Workout, Routines, History, Settings — and the family
 * redesign keeps only the two places a session starts from or ends up in.
 * Routines and Settings are visited, not lived in: each is one labelled button
 * in the Home header, pushed like any detail and left with `‹ Back`. The middle
 * of the bar goes to the one thing worth a thumb's reach from anywhere — start
 * training now — as a raised gradient circle that says `Quick start`.
 * Rejected: keeping Routines as a tab (Home already lists every routine with a
 * `Start`, so the tab was a second door to the same room) and a centre `+`
 * that opens a menu (one more decision between the user and the first set).
 *
 * ── QUICK START NEVER STARTS A SECOND WORKOUT ─────────────────────────────
 *
 * It is the existing `Start an empty workout` path, moved to the bar — and the
 * bar is reachable while a workout runs (Home, History), which that button
 * never was. So `quickStartAction` answers the one question that matters: a
 * session that is running, or an empty one that is merely open, is RESUMED;
 * only otherwise is an empty workout built. It is `sessionRoute.reusesSession`
 * with the empty workout's routine id, so the bar and the shell's handler
 * cannot disagree.
 *
 * ── WHY THE ORDER IS A CONSTANT AND NOT A TAB BAR DETAIL ───────────────────
 *
 * A slide between the two roots goes the way the bar reads
 * (`navigation/ShellStage.tsx`), and the spares are built along it
 * (`lib/stageBuilds.ts`). The order lives here and all of them read it.
 */

/** The ROOTS — places the bar switches between — in bar order. */
export const SECTIONS = ['Workout', 'History'] as const;

export type SectionTab = (typeof SECTIONS)[number];

/** The bar's three items, left to right. `QuickStart` is an action, not a place. */
export const NAV_ITEMS = ['Workout', 'QuickStart', 'History'] as const;

export type NavItem = (typeof NAV_ITEMS)[number];

/** What each item is called on the bar (English keys; translated where drawn). */
export const NAV_LABEL: Record<NavItem, string> = {
  Workout: 'Workout',
  QuickStart: 'Quick start',
  History: 'History',
};

/**
 * Places that used to be tabs and are PUSHED since 4.1, each from its own
 * labelled button in the Home header.
 */
export const PUSHED_PLACES = ['Routines', 'Settings'] as const;

export type PushedPlace = (typeof PUSHED_PLACES)[number];

/* ══════════════════════════════════════════════════════════════════════════
   THE ROOTS — and the gestures between them.

     Root ◀──tap nav / back──▶ Workout
       │  ▲
       push  back / edge
       ▼  │
     Inner screen (Routines, Settings, an editor, the session …)

   The training IS the landing — the thing you open the app to see — so it is
   the root Back returns to from History, Back on it arms the exit, and a route
   is exactly a section.
   ══════════════════════════════════════════════════════════════════════════ */

export type ShellRoute = SectionTab;

/** Where the app opens, and where Back from anywhere else in it lands. */
export const SHELL_ROOT: SectionTab = 'Workout';

/** Is this bar item a place to switch to (as opposed to the Quick start action)? */
export function isRoot(item: NavItem): item is SectionTab {
  return (SECTIONS as readonly string[]).includes(item);
}

/** The session the bar needs to know about — `activeWorkoutStore`'s, by its facts. */
export interface QuickStartSession {
  startedAt?: unknown;
  routineId?: string | null;
}

export type QuickStartAction = 'resume' | 'startEmpty';

/**
 * What `Quick start` does. RESUME when a workout is running (rebuilding would
 * discard what is logged) or an empty one is already open (a double tap must
 * not build a second); otherwise start an empty workout. An unstarted PREVIEW
 * of some routine is replaced — nobody committed to it, and `Quick start` said
 * what it wants. The empty workout's routine id is `''`
 * (`lib/workoutHome.emptyWorkoutRoutine`).
 */
export function quickStartAction(session: QuickStartSession | null | undefined): QuickStartAction {
  if (session == null) return 'startEmpty';
  return session.startedAt != null || session.routineId === '' ? 'resume' : 'startEmpty';
}

/** What a tap on a bar item does: switch root, or run Quick start. */
export function navItemAction(
  item: NavItem,
  session: QuickStartSession | null | undefined,
): { kind: 'root'; route: SectionTab } | { kind: 'quickStart'; action: QuickStartAction } {
  return isRoot(item)
    ? { kind: 'root', route: item }
    : { kind: 'quickStart', action: quickStartAction(session) };
}

/**
 * Is the bar on screen? Only on a root at rest: never while a screen is pushed
 * (the session is pushed — a workout is not a tab — and so are Routines and
 * Settings), and never under a sheet.
 */
export function navBarVisible(state: { stackDepth: number; overlayOpen: boolean }): boolean {
  return state.stackDepth === 0 && !state.overlayOpen;
}

/**
 * The bar's slot centres for the items it shows, as fractions of the bar's
 * width: evenly spaced, each in the middle of its own share. Three items land
 * at 1/6, 1/2 and 5/6 — Quick start dead centre, under the thumb.
 */
export function navSlots<T extends string>(items: readonly T[]): Partial<Record<T, number>> {
  const slots: Partial<Record<T, number>> = {};
  items.forEach((item, i) => {
    slots[item] = (i + 0.5) / items.length;
  });
  return slots;
}

/**
 * Which way a switch slides: +1 when `to` is to the RIGHT of `from` on the bar
 * the app actually draws, so the screen goes the way the bar reads.
 */
export function slideDir(
  sections: readonly SectionTab[],
  from: SectionTab,
  to: SectionTab,
): 1 | -1 {
  return sections.indexOf(to) < sections.indexOf(from) ? -1 : 1;
}

/** The edge that starts a back-swipe on a pushed screen. */
export const EDGE_BACK_PX = 44;

/** Released edge-swipe: pop past 120 dp or a flick faster than 0.6 px/ms. */
export function edgeBackCommits(dx: number, vx: number): boolean {
  return dx > 120 || vx > 0.6;
}

/**
 * Does a move become an edge-swipe back? Only a clearly rightward one that
 * started at the edge — so every tap, the 46 dp back circle included, is
 * untouched — and never while a sheet is up: Android back closes the sheet
 * first (`backAction`), and the swipe is back. It used to pop the screen out
 * from under the sheet, from a drag that began on the sheet's dimmed edge.
 */
export function edgeBackCaptures(move: {
  x0: number;
  dx: number;
  dy: number;
  overlayOpen: boolean;
}): boolean {
  return (
    !move.overlayOpen && move.x0 < EDGE_BACK_PX && move.dx > 10 && move.dx > 1.3 * Math.abs(move.dy)
  );
}

/** How long a first back press on the root keeps the second one armed. */
export const EXIT_WINDOW_MS = 2000;

export type BackAction = 'closeSheet' | 'pop' | 'root' | 'armExit' | 'exit';

/**
 * Android back, in the design's order: a sheet closes first, then a pushed
 * screen pops (Routines and Settings included), then History goes back to the
 * training (`root`) — and there the first press arms an exit (a toast says so)
 * and a second within two seconds leaves.
 *
 * `root` is `SHELL_ROOT`, passed in so the rule reads the same whichever root
 * a test stands in. `exitArmedAt` is when the last press armed it, or null.
 */
export function backAction(state: {
  sheetOpen: boolean;
  stackDepth: number;
  route: ShellRoute;
  root: ShellRoute;
  exitArmedAt: number | null;
  now: number;
}): BackAction {
  if (state.sheetOpen) return 'closeSheet';
  if (state.stackDepth > 0) return 'pop';
  if (state.route !== state.root) return 'root';
  if (state.exitArmedAt != null && state.now - state.exitArmedAt <= EXIT_WINDOW_MS) return 'exit';
  return 'armExit';
}
