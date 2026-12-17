/**
 * THE WORDS ON THE 4.1 SESSION SCREENS — the stepper labels, the header strip,
 * and the sentences under the timers that say what the clock will do next.
 *
 * Three groups, one reason: each is a sentence assembled from numbers, and a
 * sentence assembled in a component is a sentence no test can read.
 *
 * ── STEPPERS SAY THEIR UNIT ─────────────────────────────────────────────────
 *
 * `− 2.5 kg`, `+ 1 rep`, `+ 15 s`. The 4.0 circles read `−2` and `+1`, and the
 * unit lived only in the screen-reader label; on a screen read from two metres
 * "+1" next to a weight and "+1" next to the reps are the same button. The weight
 * step is the user's own (`stepperStep`: the exercise's increment, else the
 * app's), so the label is the plate they will actually hang.
 *
 * ── THE TIMERS EXPLAIN THEMSELVES ───────────────────────────────────────────
 *
 * The count-in, the bell that logs a hold, and the boxing chain that starts the
 * next round on its own were all things the app DID without ever saying so —
 * a round that started by itself read as a bug the first time. Each now carries
 * one line saying what will happen. The timing logic is untouched: these
 * functions only describe it, from the same numbers the store runs on.
 *
 * Pure and renderer-free.
 */

import type { CountUnit, UnitSystem } from '../types/models';
import { formatClock, formatValue, kgToLb } from './units';

/* ── steppers ──────────────────────────────────────────────────────────── */

/** `2.5`, `1`, `15` — no trailing zeros, no sign. */
function amount(delta: number): string {
  return String(Number(Math.abs(delta).toFixed(2)));
}

/** `− 2.5 kg` / `+ 1 rep` — a real minus sign, a space, the unit. */
export function stepLabel(delta: number, unit: string): string {
  return `${delta < 0 ? '−' : '+'} ${amount(delta)} ${unit}`;
}

/**
 * The unit a COUNT step is labelled in. Reps agree in number with the step
 * (`1 rep`, `2 reps`); a timed count steps in seconds whatever its cell shows,
 * because the step is fifteen seconds, not a quarter of a minute.
 */
export function countStepUnit(countUnit: CountUnit, step: number): string {
  switch (countUnit) {
    case 'seconds':
    case 'rounds':
      return 's';
    case 'meters':
      return 'm';
    default:
      return Math.abs(step) === 1 ? 'rep' : 'reps';
  }
}

/* ── the header strip ──────────────────────────────────────────────────── */

export interface SessionStat {
  label: string;
  value: string;
  /** Drawn smaller after the value: ` kg`, ` of 18`. */
  unit: string;
}

/**
 * `Time 42:10 · Volume 6,240 kg · Sets 7 of 18` — the three numbers the session
 * header prints in big numerals. Time is `—` until the workout is started:
 * opening a routine to read it is not training, and a 0:00 that never moves
 * would say it was.
 */
export function sessionStats(input: {
  /** Elapsed ms, or null before the start. Formatted by the caller's clock. */
  clock: string | null;
  volumeKg: number;
  unitSystem: UnitSystem;
  done: number;
  total: number;
}): SessionStat[] {
  const imperial = input.unitSystem === 'imperial';
  const volume = imperial ? kgToLb(input.volumeKg) : input.volumeKg;
  return [
    { label: 'Time', value: input.clock ?? '—', unit: '' },
    { label: 'Volume', value: formatValue(volume), unit: imperial ? ' lb' : ' kg' },
    { label: 'Sets', value: String(input.done), unit: ` of ${input.total}` },
  ];
}

/** `2 of 4 done` — the open card's progress, in words. */
export function cardProgress(done: number, total: number): string {
  return `${done} of ${total} done`;
}

/* ── the timers ────────────────────────────────────────────────────────── */

/** `Beeps for the last 5 s and buzzes at zero` — the rest view's footnote. */
export function restNote(beepSeconds: number): string {
  return beepSeconds > 0
    ? `Beeps for the last ${beepSeconds} s and buzzes at zero`
    : 'Buzzes at zero';
}

/** The get-ready count, which only ever runs before the first round or hold. */
export const COUNT_IN_NOTE = 'Counts out loud and ends on a long tone';

/**
 * What a running timed set will do, in one or two lines.
 *
 *   rounds     `Next round starts on its own after the 1:00 rest. Each round
 *              logs itself at the bell; beeps for the last 5 s.`
 *   last round `Last round. It logs itself at the bell.`
 *   countdown  `Logs itself at the bell` / `Stop logs 0:45 · Done logs 1:00.`
 *   count-up   `No target, so it counts up. Stop logs what it reads.`
 *
 * The rounds sentence is the auto-chain (`lib/rounds.ts`) said out loud: the
 * store starts the next round after the rest, with no count-in, while rounds
 * remain and the chain is armed. `Stop rounds` is the off switch, and says so.
 */
export function timedSetNote(input: {
  kind: 'rounds' | 'countdown' | 'countup';
  /** Seconds of rest between rounds. */
  restSeconds: number;
  beepSeconds: number;
  /** Rounds still to do after this one. */
  roundsLeft: number;
  /** Seconds the clock would log if stopped now. */
  workedSeconds: number;
  /** The planned length of the hold. */
  targetSeconds: number;
}): string[] {
  const beeps = input.beepSeconds > 0 ? `; beeps for the last ${input.beepSeconds} s` : '';
  switch (input.kind) {
    case 'rounds':
      if (input.roundsLeft <= 0) return [`Last round. It logs itself at the bell${beeps}.`];
      return [
        input.restSeconds > 0
          ? `Next round starts on its own after the ${formatClock(input.restSeconds)} rest. Each round logs itself at the bell${beeps}.`
          : `Next round starts on its own. Each round logs itself at the bell${beeps}.`,
      ];
    case 'countdown':
      return [
        'Logs itself at the bell',
        `Stop logs ${formatClock(input.workedSeconds)} · Done logs ${formatClock(input.targetSeconds)}.`,
      ];
    default:
      return ['No target, so it counts up. Stop logs what it reads.'];
  }
}

/* ── the header's meta line ────────────────────────────────────────────── */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * `Workout 92 · Wednesday 16 December`, or `Not started · 18 sets planned`.
 *
 * Spelled out by hand rather than through `toLocaleDateString`: Hermes ships a
 * partial `Intl`, and a header that read `12/16/2026` on one phone and `16 Dec`
 * on another is two apps. The date is the START's, so a session carried past
 * midnight keeps the day it was trained on.
 */
export function sessionMetaLine(input: {
  workoutNumber: number | null;
  startedAt: string | null;
  total: number;
}): string {
  if (!input.startedAt) {
    return `Not started · ${input.total} ${input.total === 1 ? 'set' : 'sets'} planned`;
  }
  const date = new Date(input.startedAt);
  const day = Number.isFinite(date.getTime())
    ? `${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`
    : '';
  const number = input.workoutNumber != null ? `Workout ${input.workoutNumber}` : '';
  return [number, day].filter(Boolean).join(' · ');
}
