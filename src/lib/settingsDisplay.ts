/**
 * How the Settings page SAYS its values (4.1), kept apart from the page so each
 * rule can be tested without a renderer.
 *
 * ── A VALUE ROW, NOT A ± STEPPER ──────────────────────────────────────────
 *
 * Until 4.0 every number on Settings was a row with a bare `−` and `+` beside
 * it: two glyph-only buttons per row, thirty of them on one page, each a 36 dp
 * circle. 4.1's rule is that every control has a word on it, so a number is now
 * a row that states its value and ends in ›, and the row opens a small sheet
 * whose two buttons say what they do — `15 s less` / `15 s more`. The step and
 * the clamping are still `settingsStore`'s (`SETTING_LIMITS`); this file only
 * decides the words. Rejected: a keypad (nobody types "135" seconds of rest —
 * the reason `QuickAdjust` nudges too) and a slider (a 0–900 s track is a
 * control that cannot land on 2:15 with a thumb).
 *
 * ── THE WEEKLY TARGET'S TWO EDGES ─────────────────────────────────────────
 *
 * A weekly set target is optional, so the control has an OFF below zero and a
 * plausible start above it. Both edges are here (`nextWeeklyTarget`) because
 * they are decisions, not arithmetic: stepping down from 0 clears the target
 * (zero itself — "not training legs this block" — is a real answer), and the
 * first step up from "no target" lands on 12, not on 1.
 */

import { formatClock, kgToLb, lbToKg, weightSteps } from './units';
import type { UnitSystem } from '../types/models';

/** `t` as the screens pass it. */
type Translate = (key: string, vars?: Record<string, string | number>) => string;

/**
 * A duration as the user thinks about it: clock form past a minute ("2:30"),
 * seconds below it ("45 s"), and a WORD for zero — `0 s` on a switched-off
 * setting reads like a value that failed to load.
 */
export function formatSeconds(seconds: number, t: Translate, zeroLabel = 'Off'): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return t(zeroLabel);
  if (seconds < 60) return t('{seconds} s', { seconds: Math.round(seconds) });
  return formatClock(seconds);
}

/**
 * The two labelled buttons of a duration's sheet: `15 s less` / `15 s more`, or
 * `1 min less` when the step is a whole minute. The amount is on the button so
 * a press is never a guess at how far it goes.
 */
export function stepButtonLabels(
  stepSeconds: number,
  t: Translate,
): { less: string; more: string } {
  const amount =
    stepSeconds >= 60 && stepSeconds % 60 === 0
      ? t('{minutes} min', { minutes: stepSeconds / 60 })
      : t('{seconds} s', { seconds: stepSeconds });
  return { less: t('{amount} less', { amount }), more: t('{amount} more', { amount }) };
}

/** The word a switch row prints beside its switch — never colour alone. */
export function onOffLabel(value: boolean, t: Translate): string {
  return value ? t('On') : t('Off');
}

/** Where the first `More` on a muscle group with no target lands. */
export const FIRST_WEEKLY_TARGET = 12;

/**
 * The weekly set target after one step. `undefined` is "no target".
 *
 *   no target ─ less ─► no target        no target ─ more ─► 12
 *   0         ─ less ─► no target        n         ─ more ─► n + 1
 */
export function nextWeeklyTarget(
  target: number | undefined,
  direction: 1 | -1,
): number | undefined {
  if (direction === 1) return target == null ? FIRST_WEEKLY_TARGET : target + 1;
  if (target == null || target <= 0) return undefined;
  return target - 1;
}

/** How many muscle groups have a target — the summary on the closed row. */
export function weeklyTargetsSummary(
  targets: Partial<Record<string, number | undefined>>,
  total: number,
  t: Translate,
): string {
  const set = Object.values(targets).filter((v) => v != null).length;
  if (set === 0) return t('None set');
  return t('{set} of {total} set', { set, total });
}

/** Where the bodyweight starts from when it has never been set. */
export const BODYWEIGHT_START_KG = 70;

/**
 * The bodyweight after one step, in kilograms, stepped in the user's OWN unit
 * by the app's coarse weight step (2 kg / 5 lb).
 *
 * THE FIRST PRESS SEEDS rather than nudges: walking up from nothing would start
 * at 2 kg, while `BODYWEIGHT_START_KG` puts a readable number on screen in one
 * press, to be corrected from there.
 */
export function stepBodyweightKg(
  kg: number | undefined,
  unitSystem: UnitSystem,
  direction: 1 | -1,
): number {
  if (kg == null) return BODYWEIGHT_START_KG;
  const { coarse } = weightSteps(unitSystem);
  const display = unitSystem === 'imperial' ? kgToLb(kg) : kg;
  const next = Number((display + coarse * direction).toFixed(2));
  return unitSystem === 'imperial' ? lbToKg(next) : next;
}

/** The version line in About: `Version 4.1.0`. */
export function versionLine(version: string | undefined, t: Translate): string {
  return version ? t('Version {version}', { version }) : t('Version unknown');
}
