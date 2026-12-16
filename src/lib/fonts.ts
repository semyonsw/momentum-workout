/**
 * THE TWO TYPEFACES (4.1) — Inter for everything you read, Manrope for page
 * titles and numbers — and the rule for when the app may draw without them.
 *
 *   Inter 400 · 500 · 600 · 700      body, labels, buttons      `font-sans`
 *   Manrope 700                      the 30 px page title        `font-display`
 *   Manrope 600 (tabular)            weights, reps, clocks       `font-num`
 *
 * ── ONE FAMILY NAME PER WEIGHT ────────────────────────────────────────────
 *
 * Fonts loaded at runtime (`expo-font`) register each file under its own name,
 * and Android does not group them into a family: `fontFamily: 'Inter'` with
 * `fontWeight: '600'` would either miss or synthesise a fake bold over the
 * regular cut. So a weight IS a family name here (`Inter_600SemiBold`), and
 * `tailwind.config.js` attaches the matching name to `font-medium`,
 * `font-semibold` and `font-bold` — which is what lets the ~250 existing
 * weight classNames switch typeface without a call site changing. Rejected:
 * embedding the files through the `expo-font` config plugin's Android font
 * XML, which groups weights natively but only takes effect after a prebuild,
 * leaving every dev build and test on Roboto with no way to tell.
 *
 * ── THE GATE NEVER HOLDS THE APP HOSTAGE ──────────────────────────────────
 *
 * The shell waits for the fonts so the first frame is not Roboto turning into
 * Inter — but only for `FONT_WAIT_MS`. A font that fails to load, or loads
 * slowly, costs the typeface and never the app: past the deadline, or on an
 * error, it draws in the system face. The timers and the persisted session
 * never wait on this at all (`App.tsx` mounts them before the gate).
 *
 * Pure and renderer-free; `tailwind.config.js` repeats the names, and
 * `fonts.test.ts` holds the two spellings together.
 */

/** Inter, by weight. The UI face. */
export const INTER = {
  400: 'Inter_400Regular',
  500: 'Inter_500Medium',
  600: 'Inter_600SemiBold',
  700: 'Inter_700Bold',
} as const;

/** Manrope, by weight. Titles and numerals. */
export const MANROPE = {
  600: 'Manrope_600SemiBold',
  700: 'Manrope_700Bold',
  800: 'Manrope_800ExtraBold',
} as const;

export type UiWeight = keyof typeof INTER;
export type NumWeight = keyof typeof MANROPE;

/** What a style needs to draw Inter at a weight: the family AND the matching weight. */
export function uiFont(weight: UiWeight = 400): {
  fontFamily: string;
  fontWeight: '400' | '500' | '600' | '700';
} {
  return { fontFamily: INTER[weight], fontWeight: String(weight) as '400' };
}

/**
 * Manrope with tabular figures — the `.num` class of the design. A number that
 * shifts a pixel going from 9 to 10 reps is the difference between an app and
 * an instrument, so the variant is part of the font, not a separate choice.
 */
export function numFont(weight: NumWeight = 600): {
  fontFamily: string;
  fontWeight: '600' | '700' | '800';
  fontVariant: ['tabular-nums'];
} {
  return {
    fontFamily: MANROPE[weight],
    fontWeight: String(weight) as '600',
    fontVariant: ['tabular-nums'],
  };
}

/** The page title: Manrope 700 at 30/36, −0.6 tracking. */
export const PAGE_TITLE = {
  fontFamily: MANROPE[700],
  fontWeight: '700',
  fontSize: 30,
  lineHeight: 36,
  letterSpacing: -0.6,
} as const;

/**
 * How long the shell waits for the fonts before drawing without them. Long
 * enough for a cold read of seven small files from the APK's assets (tens of
 * milliseconds on any phone this runs on), short enough that a failure reads
 * as a slow launch rather than a dead one.
 */
export const FONT_WAIT_MS = 1200;

/** May the shell draw? Once the fonts are in, once they have failed, or once the wait is over. */
export function fontsSettled(state: {
  loaded: boolean;
  error: unknown;
  timedOut: boolean;
}): boolean {
  return state.loaded || state.error != null || state.timedOut;
}
