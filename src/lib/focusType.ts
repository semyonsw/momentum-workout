/**
 * How big the working numbers can be drawn.
 *
 * ── WHY A FUNCTION AND NOT A SIZE IN THE SCALE ──────────────────────────────
 *
 * `focus-work` was 56 dp and the comment in `tailwind.config.js` says exactly why:
 * `+120 kg × 12 reps` on ONE line, with its units at 22, lands at 314 of the 328
 * dp a 360 dp phone has inside its gutter. That is a line already touching the
 * edge — so no constant in the scale could be raised without clipping the worst
 * realistic set, and the size everybody actually reads was being set by a set
 * almost nobody does.
 *
 * The line is two lines now (`components/FocusNumbers.tsx`), which gives each
 * number the whole width, and at that point the right size stops being a constant
 * at all: `5 REPS` could be drawn at 140 and `+120 KG` at 96 on the same phone.
 * This is that arithmetic — the biggest size at which EVERY line still fits —
 * and it is here rather than in the component because it is a decision with
 * edge cases (the long weight, the narrow phone, the floor) and none of them can
 * be reached from a test that has to render a screen.
 *
 * ── THE MODEL ───────────────────────────────────────────────────────────────
 *
 * Measured off the app's own numerals rather than guessed: at weight 600 with
 * `tabular-nums`, a digit occupies almost exactly 0.60 of the font size, and the
 * unit beside it is drawn at `UNIT_RATIO` of the numeral with the same 0.6 per
 * character. A `+` and a `.` are narrower than a digit and are counted as full
 * ones, which is the direction an estimate here should err in: a line that ends
 * up 4 dp short of the edge costs nothing, and one that ends 4 dp past it clips
 * the number the whole screen exists to show.
 *
 * Every line gets the SAME size — the smallest that fits all of them. Two numbers
 * stacked at different sizes read as two different kinds of fact, and they are
 * the same kind: what to load, and how many.
 */

/** How wide one numeral glyph is, as a fraction of the font size. */
export const NUMERAL_ADVANCE = 0.6;

/**
 * And how wide a LETTER is — `MAX`, `МАКС`, the one value here that is a word.
 *
 * Tabular numerals are all one width and a capital M is not: measuring `MAX` as
 * three digits under-counts it by nearly half a line, which at 120 dp is the word
 * running off the screen. Capitals are the only letters that reach this, so this
 * is sized for them.
 */
export const LETTER_ADVANCE = 0.85;

/** Per character, by what it is. Digits and the signs around them are tabular. */
function advanceOf(text: string): number {
  let ems = 0;
  for (const ch of text) ems += /[0-9+\-.,:]/.test(ch) ? NUMERAL_ADVANCE : LETTER_ADVANCE;
  return ems;
}

/** The unit's font size, as a fraction of the numeral's. `KG`, `REPS`, `SEC`. */
export const UNIT_RATIO = 0.3;

/** The gap between a number and its unit, in numeral em. */
export const UNIT_GAP = 0.2;

/**
 * Below this the two-line layout has stopped being worth its vertical space —
 * `display` is what the same numbers are drawn at everywhere else in the app, so
 * a "big" number that went under it would be a regression wearing a feature's
 * clothes. Reached only on a phone narrower than anything sold.
 */
const FLOOR = 40;

export interface WorkLine {
  /** The numerals, already formatted: `+120`, `32.5`, `12`. */
  value: string;
  /** What follows them, already translated: `KG`, `REPS`. May be empty. */
  unit: string;
}

/**
 * The biggest font size at which every line fits `width`, capped at `ceiling`.
 *
 * `width` is what the numbers actually have — the caller has already taken the
 * gutters and anything sitting beside them (the `±` box) off it. Returns a whole
 * number: fractional font sizes round differently on every renderer, and a size
 * that changes by a third of a pixel between two renders of the same set is a
 * number that shivers.
 */
export function workNumeralSize(
  lines: readonly WorkLine[],
  width: number,
  ceiling: number,
  /** The unit's size against the numeral's. Lift draws its units smaller — see `liftLayout`. */
  unitRatio: number = UNIT_RATIO,
): number {
  if (lines.length === 0) return Math.floor(ceiling);
  /*
   * A width nobody has measured yet — the first render before layout, a caller
   * whose arithmetic went negative. The FLOOR is the only answer that cannot
   * overflow something, and it is one frame of a smaller number rather than one
   * frame of a number running off the screen.
   */
  if (!Number.isFinite(width) || width <= 0) return FLOOR;

  let fits = ceiling;
  for (const line of lines) {
    // In numeral em: the digits, then the unit at its own size, then the gap
    // between them — and no gap at all when there is no unit to separate.
    const ems =
      advanceOf(line.value) + (line.unit === '' ? 0 : UNIT_GAP + advanceOf(line.unit) * unitRatio);
    if (ems <= 0) continue;
    fits = Math.min(fits, width / ems);
  }

  // FLOOR rather than round: rounding up is a half-pixel that puts the widest
  // line back over the edge, which is the one outcome this whole file exists to
  // prevent. The floor is applied last so a phone too narrow for the smallest
  // legible number gets that number anyway rather than an unreadable one.
  return Math.max(FLOOR, Math.floor(Math.min(ceiling, fits)));
}

/* ------------------------------------------------------------------ */
/* The LIFT screen — numbers sized to be read from two metres          */
/* ------------------------------------------------------------------ */

/**
 * ── WHY LIFT HAS ITS OWN BUDGET ─────────────────────────────────────────────
 *
 * On a 6.5" phone 4.1.1 drew the set at about 80 dp: wide enough, but HEIGHT ran
 * out first. A field label over each number, a 64 dp stepper row under it, the
 * `Tap a number` hint, a 176 dp DONE and the set kicker on its own line spent
 * ~680 of the ~860 dp the sheet has, and two numbers shared what was left. The
 * user asked for numbers readable from a couple of metres — roughly twice that.
 *
 * So the furniture was cut rather than the numbers: the kicker moved into the
 * top band beside `Exit focus`, the labels went (the unit beside each number
 * already says `KG` / `REPS`), the hint went with the tap-to-open chips it
 * described, the steppers are 56, and DONE is a 120 dp full-width pill — still
 * the biggest target on the screen by a factor of two. What that frees goes to
 * the numbers, up to `LIFT_NUMERAL_CEILING`.
 *
 * Rejected: steppers BESIDE the numbers (the 4.0 circles). They take ~130 dp of
 * width from every line, which is exactly where `102.5 KG` is already tight.
 *
 * This mirrors the layout in `components/FocusMode.tsx`'s `Lift` — change one,
 * change the other — and it is here so a test can walk it across phones.
 */

/** The most a Lift number is drawn at: a little over twice 4.1.1's ~80 dp. */
export const LIFT_NUMERAL_CEILING = 180;

/** Lift's unit (`KG`, `REPS`) against its numeral: small beside it, so the digits win the width. */
export const LIFT_UNIT_RATIO = 0.22;

/** The smallest a unit stays legible at, whatever the numeral. */
export const LIFT_UNIT_MIN = 16;

/** A rolling numeral's cell against its font size. Tight — digits have no descenders. */
export const LIFT_LINE_RATIO = 1.08;

/** The ± row under each number: its 4 dp margin and the 56 dp steppers. */
export const LIFT_STEPPER = 56;
export const LIFT_STEP_ROW = 4 + LIFT_STEPPER;

/** The air between the weight's ± row and the count line. */
export const LIFT_LINE_GAP = 12;

/** DONE on the Lift screen. See the header for why it is no longer 176. */
export const LIFT_DONE = 120;

/**
 * Everything on the Lift screen that is NOT a number or its ± row, in dp, with
 * the safe-area insets already taken off by the caller:
 *
 *   72   the top band (8 + the 56 dp `Exit focus` + 8), the kicker beside it
 *   38   the name: 4 dp margin, 34 dp line
 *   22   `Last time:` and its 2 dp margin
 *   12   the margin above the numbers
 *    8   a floor for the spacer between the numbers and undo
 *  236   undo (56) + 8 + the `Logs …` caption (20 + 8) + DONE + the bottom's 24
 */
export const LIFT_FURNITURE = 72 + 38 + 22 + 12 + 8 + (56 + 8 + 28 + LIFT_DONE + 24);

export interface LiftLayout {
  /** The numerals' font size. Both lines share it — see this file's header. */
  numeral: number;
  /** The rolling cell's height. */
  lineHeight: number;
  /** The unit's font size and line height. */
  unit: number;
  unitLine: number;
  /** What the whole Lift screen comes to at this size; over the sheet only at the floor. */
  total: number;
}

/**
 * The biggest numbers that fit BOTH ways: every line across `width` (the screen
 * less its gutters) and both lines with their ± rows inside `sheetHeight` (the
 * window less the safe-area insets). Never below the floor; a phone so short that
 * the floor overflows it scrolls instead of clipping (`Lift` is a ScrollView).
 */
export function liftLayout({
  lines,
  width,
  sheetHeight,
}: {
  lines: readonly WorkLine[];
  width: number;
  sheetHeight: number;
}): LiftLayout {
  const n = Math.max(1, lines.length);
  const byWidth = workNumeralSize(lines, width, LIFT_NUMERAL_CEILING, LIFT_UNIT_RATIO);
  const forNumbers = sheetHeight - LIFT_FURNITURE - n * LIFT_STEP_ROW - (n - 1) * LIFT_LINE_GAP;
  const byHeight = Math.floor(forNumbers / (n * LIFT_LINE_RATIO));
  const numeral = Math.max(
    FLOOR,
    Math.min(LIFT_NUMERAL_CEILING, Number.isFinite(byHeight) ? byHeight : FLOOR, byWidth),
  );
  const lineHeight = Math.round(numeral * LIFT_LINE_RATIO);
  const unit = Math.max(LIFT_UNIT_MIN, Math.round(numeral * LIFT_UNIT_RATIO));
  return {
    numeral,
    lineHeight,
    unit,
    unitLine: Math.round(unit * 1.2),
    total: LIFT_FURNITURE + n * (lineHeight + LIFT_STEP_ROW) + (n - 1) * LIFT_LINE_GAP,
  };
}
