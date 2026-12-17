/**
 * THE EXERCISE EDITOR'S `Type` ROW (4.1) — one choice for two fields.
 *
 *   Type  ( ✓ Weight & reps )( Reps only )( Time )( Rounds )( Distance )
 *
 * 4.0 asked this as two questions: a `Requires weight` switch, and — only once
 * it was off — `Counted in: Reps | Time | Metres | Rounds`. That is the data
 * model's shape (`requiresWeight` × `countUnit`), not the lifter's; the lifter
 * has one question, "what kind of exercise is this", and five answers. The
 * family design draws it as one set of chips, so this file maps one answer onto
 * the two fields and back.
 *
 * WHAT A CHOICE ALSO RESETS, and why — the same rules the old switch carried:
 *   • weighted work is rep-counted, and keeps a weighted load mode (the one it
 *     had, or `external` coming from unweighted);
 *   • unweighted work's only honest load mode is `none`;
 *   • only time can run a timer: reps and metres drop it to `manual` rather
 *     than keep a setting that does nothing.
 *
 * A stored combination the five chips cannot name (a weighted exercise counted
 * in time, which an import or an old build could have written) reads as NO
 * type — nothing ticked — rather than as the nearest chip, which would claim
 * something about the exercise that is not true until the user picks one.
 *
 * REJECTED: keeping the switch and hiding `Counted in` behind it (a control that
 * makes another control appear is two taps for one decision, and the second
 * question was invisible until you answered the first).
 *
 * Pure and renderer-free.
 */

import type { ExerciseDraft } from './exerciseDraft';

export type ExerciseType = 'weight' | 'reps' | 'time' | 'rounds' | 'distance';

/** The five answers in the order they are offered. `label` is a catalogue key. */
export const EXERCISE_TYPES: readonly { value: ExerciseType; label: string }[] = [
  { value: 'weight', label: 'Weight & reps' },
  { value: 'reps', label: 'Reps only' },
  { value: 'time', label: 'Time' },
  { value: 'rounds', label: 'Rounds' },
  { value: 'distance', label: 'Distance' },
];

type TypeFields = Pick<ExerciseDraft, 'requiresWeight' | 'countUnit' | 'loadMode' | 'timerMode'>;

/** Which chip is ticked for this draft, or null for a shape none of them names. */
export function exerciseTypeOf(
  draft: Pick<ExerciseDraft, 'requiresWeight' | 'countUnit'>,
): ExerciseType | null {
  if (draft.requiresWeight) return draft.countUnit === 'reps' ? 'weight' : null;
  switch (draft.countUnit) {
    case 'reps':
      return 'reps';
    case 'seconds':
      return 'time';
    case 'rounds':
      return 'rounds';
    case 'meters':
      return 'distance';
    default:
      return null;
  }
}

/** The fields a choice writes. Merge into the draft; nothing else changes. */
export function applyExerciseType(draft: TypeFields, type: ExerciseType): TypeFields {
  if (type === 'weight') {
    return {
      requiresWeight: true,
      countUnit: 'reps',
      loadMode: draft.loadMode === 'none' ? 'external' : draft.loadMode,
      timerMode: 'manual',
    };
  }
  const countUnit =
    type === 'time'
      ? 'seconds'
      : type === 'rounds'
        ? 'rounds'
        : type === 'distance'
          ? 'meters'
          : 'reps';
  const timed = countUnit === 'seconds' || countUnit === 'rounds';
  return {
    requiresWeight: false,
    countUnit,
    loadMode: 'none',
    timerMode: timed ? draft.timerMode : 'manual',
  };
}
