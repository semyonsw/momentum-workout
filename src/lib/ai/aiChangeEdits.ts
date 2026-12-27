/**
 * Editing a suggestion card BEFORE it is applied — the `Edit` mode of the
 * changes card and of the loop card.
 *
 *   change ──changeEditor──► which control its row gets (± · a text field · a tap to cycle)
 *          ──editChanges───► the card's changes with one edit made, re-checked
 *
 * ── WHY THE CARD BECAME EDITABLE ───────────────────────────────────────────
 *
 * The changes card used to be applied whole, on the argument that every field
 * already has an editor and a card full of controls would be a second, worse
 * one. That held while the card nudged a rest by fifteen seconds. It stopped
 * holding once the same card could create an exercise, rename a routine and
 * delete one: "take it or leave it" is the wrong offer when the model got the
 * name nearly right, or when the user wants the new exercise but not the
 * deletion beside it. The routine proposal already answered this with its review
 * screen; this is the same answer at the size of a card row — take one change
 * out, nudge one number, retype one name, flip one choice. The reorder rows were
 * the first editable rows (`AiOrderList`); they stay as they are.
 *
 * ── AN EDIT IS RE-CHECKED, NOT TRUSTED ─────────────────────────────────────
 *
 * An exercise field, a setting or a weigh-in is turned back into the item the
 * model would have written and run through the SAME validator the model's answer
 * met (`validateExerciseItem`, `validateSettingItem`, `validateBodyweightItem`),
 * so a rest stepped past 15 minutes is clamped by the line that clamps the
 * model's, and an edit the validator refuses — a name retyped onto the one the
 * exercise already has — leaves the row as it was. The edits to routines,
 * workouts and the session in flight are clamped to the very limits their
 * validators use (`TARGET_SETS_LIMITS`, `TARGET_COUNT_LIMITS`, …). Apply
 * re-checks each change against the stores once more anyway.
 *
 * ── TAKING ONE OUT TAKES OUT WHAT LEANS ON IT ──────────────────────────────
 *
 * "Create Farmer carry, add it to Legs, 3 sets": the add and the sets point at
 * the new exercise's handle. Take the create out and those two would name an id
 * nothing will ever give, so they go with it — the card never shows a row Apply
 * would silently skip. Likewise a routine created on the card, and the sets of
 * an exercise whose `add` to a routine was taken out.
 *
 * Pure, like everything in `lib/`: the stores are read by the caller.
 */

import { BODYWEIGHT_LIMITS } from '../bodyweightLog';
import { TARGET_COUNT_LIMITS, TARGET_SETS_LIMITS, targetCountStep } from '../routinePlan';
import { REST_LIMITS } from '../rest';
import { clampDurationMinutes } from '../workoutEdit';
import {
  CUE_MAX,
  SETTING_NUMBERS,
  validateBodyweightItem,
  validateExerciseItem,
  validateSettingItem,
  type AiChange,
  type ChangeContext,
} from './aiChanges';
import { kindOf, newExercise, type EditChange, type ExerciseKind } from './aiEdits';
import type { CountUnit, Exercise, ID } from '../../types/models';

/** What a row's value can be changed with, in Edit mode. Null: it can only be taken out. */
export type ChangeEditor =
  | { kind: 'number' }
  | { kind: 'text'; value: string; max: number; allowEmpty?: boolean }
  | { kind: 'cycle' }
  | null;

/** One edit the card makes. */
export type ChangeEdit =
  | { kind: 'remove' }
  | { kind: 'step'; direction: 1 | -1 }
  | { kind: 'text'; text: string }
  | { kind: 'cycle' };

/** A name, as the editors cap it. */
const NAME_MAX = 40;
/** A workout's title, as `validateWorkout` caps it. */
const TITLE_MAX = 80;

/** The kinds, in the order a tap cycles them — the editor's own order. */
const KINDS: readonly ExerciseKind[] = [
  'weighted',
  'bodyweight_plus',
  'assisted',
  'reps',
  'seconds',
  'meters',
  'rounds',
];
const TIMERS = ['manual', 'countdown', 'countup'] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The 2.5 kg plate step, on the 0.25 grid the steppers reach. */
function kgStep(value: number, direction: 1 | -1): number {
  return Math.round(clamp(value + direction * 2.5, 0, 500) * 4) / 4;
}

function cleanText(text: string, max: number): string {
  return text.trim().replace(/\s+/g, ' ').slice(0, max);
}

/* ------------------------------------------------------------------ */
/* What an id is, with what the card itself creates                    */
/* ------------------------------------------------------------------ */

/** The library as the card sees it: the stores, plus a stand-in for each exercise it creates. */
function exercisesOf(changes: readonly AiChange[], ctx: ChangeContext): Map<ID, Exercise> {
  const map = new Map(ctx.exercises.map((e) => [e.id, e]));
  for (const change of changes) {
    if (change.target !== 'exercise_create') continue;
    map.set(
      change.ref,
      newExercise({
        id: change.ref,
        ownerId: '',
        name: change.name,
        muscle: change.muscle,
        kind: change.kind,
        restSeconds: ctx.restSeconds ?? 120,
        ladderAll: ctx.ladderAll === true,
      }),
    );
  }
  return map;
}

function unitOf(exercise: Exercise | undefined): CountUnit {
  return exercise?.countUnit ?? 'reps';
}

/* ------------------------------------------------------------------ */
/* Which control                                                        */
/* ------------------------------------------------------------------ */

/**
 * The control for one change. A change that means "off", "follow the setting"
 * or "clear" (`null`) has no number to step; a delete, an add or a moment in a
 * workout has nothing to change but whether it happens — ✕ alone.
 */
export function changeEditor(change: AiChange): ChangeEditor {
  switch (change.target) {
    case 'exercise': {
      const v = change.value;
      if (change.field === 'name') return { kind: 'text', value: String(v), max: NAME_MAX };
      if (change.field === 'cue') {
        return { kind: 'text', value: String(v), max: CUE_MAX, allowEmpty: true };
      }
      if (change.field === 'kind' || change.field === 'timer' || change.field === 'max_reps') {
        return { kind: 'cycle' };
      }
      return typeof v === 'number' ? { kind: 'number' } : null;
    }
    case 'setting': {
      const v = change.value;
      if (typeof v === 'boolean' || change.field === 'units') return { kind: 'cycle' };
      return typeof v === 'number' ? { kind: 'number' } : null;
    }
    case 'bodyweight':
      return { kind: 'number' };
    case 'exercise_create':
      return { kind: 'text', value: change.name, max: NAME_MAX };
    case 'routine':
      if (change.field === 'create') return { kind: 'text', value: change.name, max: NAME_MAX };
      if (change.field === 'rename') {
        return { kind: 'text', value: change.value ?? '', max: NAME_MAX };
      }
      if (change.field === 'duplicate') {
        return { kind: 'text', value: change.value ?? '', max: NAME_MAX, allowEmpty: true };
      }
      return null;
    case 'routine_item':
      if (change.field === 'sets' || change.field === 'move') return { kind: 'number' };
      if (change.field === 'reps' || change.field === 'reps_min') {
        return change.value == null ? null : { kind: 'number' };
      }
      return null;
    case 'sequence':
      return change.field === 'on' ? { kind: 'cycle' } : null;
    case 'workout':
      if (change.field === 'rename') {
        return { kind: 'text', value: String(change.value ?? ''), max: TITLE_MAX };
      }
      return change.field === 'duration' || change.field === 'number' ? { kind: 'number' } : null;
    case 'workout_set':
      return change.field === 'weight' || change.field === 'reps' ? { kind: 'number' } : null;
    case 'live':
      return change.field === 'move_exercise' ? { kind: 'number' } : null;
    case 'live_set':
      return change.field === 'weight' || change.field === 'reps' ? { kind: 'number' } : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Through the validator: exercise fields, settings, a weigh-in         */
/* ------------------------------------------------------------------ */

type ExerciseChange = Extract<AiChange, { target: 'exercise' }>;
type SettingChange = Extract<AiChange, { target: 'setting' }>;

/** The item the model would have written for this exercise change. */
function exerciseItem(change: ExerciseChange): Record<string, unknown> {
  const item: Record<string, unknown> = { target: 'exercise', id: change.id, field: change.field };
  const v = change.value;
  if (v == null) item.on = false;
  else if (typeof v === 'number') item.number = v;
  else if (typeof v === 'string') item.text = v;
  else if (typeof v === 'boolean') item.on = v;
  else item.text = v.join(', ');
  return item;
}

/** A field's ± step, as its own editor moves it. */
function exerciseStep(change: ExerciseChange, exercise: Exercise): number {
  switch (change.field) {
    case 'rest_seconds':
      return REST_LIMITS.step;
    case 'increment_kg':
      return 0.25;
    case 'start_weight':
      return 2.5;
    case 'duration_seconds':
      return targetCountStep('seconds');
    case 'distance_m':
      return targetCountStep('meters');
    case 'rep_target':
      return targetCountStep(unitOf(exercise));
    default:
      return 1;
  }
}

function editExercise(
  change: ExerciseChange,
  edit: ChangeEdit,
  exercise: Exercise | undefined,
): ExerciseChange {
  if (!exercise) return change;
  const item = exerciseItem(change);
  if (edit.kind === 'step') {
    if (typeof item.number !== 'number') return change;
    // Rounded to two places: 0.1 + 0.2 is not a weight.
    const next = item.number + edit.direction * exerciseStep(change, exercise);
    item.number = Math.round(next * 100) / 100;
  } else if (edit.kind === 'text') {
    item.text = edit.text;
  } else if (edit.kind === 'cycle') {
    if (change.field === 'max_reps') item.on = change.value !== true;
    else if (change.field === 'kind') {
      // Every kind but the one the exercise already is — the validator refuses that one.
      const now = kindOf(exercise);
      const options = KINDS.filter((k) => k !== now);
      const at = options.indexOf(change.value as ExerciseKind);
      item.text = options[(at + 1) % options.length];
    } else if (change.field === 'timer') {
      const now = exercise.timerMode ?? 'manual';
      const options = TIMERS.filter((m) => m !== now);
      const at = options.indexOf(change.value as (typeof TIMERS)[number]);
      item.text = options[(at + 1) % options.length];
    } else return change;
  } else return change;
  const checked = validateExerciseItem(item, exercise);
  return checked?.target === 'exercise' && checked.field === change.field ? checked : change;
}

function settingItem(change: SettingChange): Record<string, unknown> {
  const item: Record<string, unknown> = { target: 'setting', field: change.field };
  const v = change.value;
  if (change.cluster) item.text = change.cluster;
  if (typeof v === 'boolean') item.on = v;
  else if (typeof v === 'number') item.number = v;
  else if (v == null) item.on = false;
  else if (typeof v === 'string') item.text = v;
  return item;
}

function editSetting(change: SettingChange, edit: ChangeEdit): SettingChange {
  const item = settingItem(change);
  if (edit.kind === 'step') {
    if (typeof item.number !== 'number') return change;
    const step =
      SETTING_NUMBERS[change.field]?.step ??
      (change.field === 'weekly_target' ? 1 : REST_LIMITS.step);
    item.number = item.number + edit.direction * step;
  } else if (edit.kind === 'cycle') {
    if (typeof change.value === 'boolean') item.on = !change.value;
    else if (change.field === 'units')
      item.text = change.value === 'metric' ? 'imperial' : 'metric';
    else return change;
  } else return change;
  const checked = validateSettingItem(item);
  return checked?.target === 'setting' && checked.field === change.field ? checked : change;
}

/* ------------------------------------------------------------------ */
/* Clamped to their validators' limits: the edits of `aiEdits.ts`       */
/* ------------------------------------------------------------------ */

function stepEdit(
  change: EditChange,
  direction: 1 | -1,
  exercises: ReadonlyMap<ID, Exercise>,
  ctx: ChangeContext,
): AiChange {
  switch (change.target) {
    case 'routine_item': {
      if (change.value == null) return change;
      if (change.field === 'sets') {
        const { min, max } = TARGET_SETS_LIMITS;
        return { ...change, value: clamp(change.value + direction, min, max) };
      }
      if (change.field === 'reps' || change.field === 'reps_min') {
        const unit = unitOf(exercises.get(change.exerciseId));
        const { min, max } = TARGET_COUNT_LIMITS[unit];
        const next = change.value + direction * targetCountStep(unit);
        return { ...change, value: clamp(next, min, max) };
      }
      if (change.field === 'move') {
        // A place in the routine as it will be: its rows now, plus the one an add puts in.
        const routine = ctx.routines?.find((r) => r.id === change.id);
        const rows = routine?.items.length ?? 1;
        const there = routine?.items.some((i) => i.exerciseId === change.exerciseId) ?? false;
        const last = Math.max(0, rows - (there ? 1 : 0));
        return { ...change, value: clamp(change.value + direction, 0, last) };
      }
      return change;
    }
    case 'workout': {
      if (typeof change.value !== 'number') return change;
      if (change.field === 'duration') {
        return { ...change, value: clampDurationMinutes(change.value + direction * 5) };
      }
      if (change.field === 'number')
        return { ...change, value: Math.max(1, change.value + direction) };
      return change;
    }
    case 'workout_set': {
      if (change.value == null) return change;
      if (change.field === 'weight') return { ...change, value: kgStep(change.value, direction) };
      if (change.field === 'reps') {
        const workout = ctx.workouts?.find((w) => w.id === change.id);
        const unit = workout?.sets.find((s) => s.id === change.setId)?.countUnit ?? 'reps';
        const next = change.value + direction;
        return { ...change, value: clamp(next, 1, TARGET_COUNT_LIMITS[unit].max) };
      }
      return change;
    }
    case 'live': {
      if (change.field !== 'move_exercise' || change.value == null) return change;
      const last = Math.max(0, (ctx.session?.entries.length ?? 1) - 1);
      return { ...change, value: clamp(change.value + direction, 0, last) };
    }
    case 'live_set': {
      if (change.value == null) return change;
      if (change.field === 'weight') return { ...change, value: kgStep(change.value, direction) };
      if (change.field === 'reps') {
        const entry = ctx.session?.entries.find((e) => e.localId === change.entryId);
        const unit = entry?.exercise.countUnit ?? 'reps';
        return {
          ...change,
          value: clamp(change.value + direction, 0, TARGET_COUNT_LIMITS[unit].max),
        };
      }
      return change;
    }
    default:
      return change;
  }
}

function textEdit(change: EditChange, text: string, ctx: ChangeContext): AiChange {
  switch (change.target) {
    case 'exercise_create': {
      const name = cleanText(text, NAME_MAX);
      return name === '' ? change : { ...change, name };
    }
    case 'routine': {
      const name = cleanText(text, NAME_MAX);
      if (change.field === 'create') return name === '' ? change : { ...change, name };
      if (change.field === 'rename') {
        // Renaming onto the name it has is no change — the validator refuses it too.
        const current = ctx.routines?.find((r) => r.id === change.id)?.name ?? change.name;
        return name === '' || name === current ? change : { ...change, value: name };
      }
      if (change.field === 'duplicate') {
        // Empty is allowed: the copy is then named the way the screen names one.
        if (name !== '') return { ...change, value: name };
        const { value: _drop, ...rest } = change;
        return rest;
      }
      return change;
    }
    case 'workout': {
      if (change.field !== 'rename') return change;
      const title = cleanText(text, TITLE_MAX);
      return title === '' ? change : { ...change, value: title };
    }
    default:
      return change;
  }
}

/* ------------------------------------------------------------------ */
/* One edit to a card                                                   */
/* ------------------------------------------------------------------ */

/** The handle a change creates, which later changes may point at. */
function handleOf(change: AiChange): { kind: 'exercise' | 'routine'; id: ID } | null {
  if (change.target === 'exercise_create') return { kind: 'exercise', id: change.ref };
  if (change.target === 'routine' && change.field === 'create') {
    return { kind: 'routine', id: change.id };
  }
  return null;
}

/** Whether `change` points at the exercise or routine `handle` names. */
function leansOn(change: AiChange, handle: { kind: 'exercise' | 'routine'; id: ID }): boolean {
  const c = change as Record<string, unknown>;
  if (handle.kind === 'exercise') {
    if (c.exerciseId === handle.id) return true;
    return (c.target === 'exercise' || c.target === 'exercise_delete') && c.id === handle.id;
  }
  return (c.target === 'routine' || c.target === 'routine_item') && c.id === handle.id;
}

/**
 * The card's changes with the change at `at` taken out, and every change that
 * only made sense because of it.
 */
function removeAt(changes: readonly AiChange[], at: number, ctx: ChangeContext): AiChange[] {
  const gone = changes[at];
  if (!gone) return [...changes];
  const handle = handleOf(gone);
  return changes.filter((change, index) => {
    if (index === at) return false;
    if (handle && leansOn(change, handle)) return false;
    // A routine row's numbers, when the row was only there because of the add taken out.
    if (
      gone.target === 'routine_item' &&
      gone.field === 'add' &&
      change.target === 'routine_item' &&
      change.id === gone.id &&
      change.exerciseId === gone.exerciseId
    ) {
      const routine = ctx.routines?.find((r) => r.id === gone.id);
      return routine?.items.some((i) => i.exerciseId === gone.exerciseId) ?? false;
    }
    return true;
  });
}

/** Names copied into the changes that point at a renamed new exercise or routine. */
function renameCopies(changes: AiChange[], before: AiChange, after: AiChange): AiChange[] {
  const handle = handleOf(after);
  if (!handle) return changes;
  const name =
    after.target === 'exercise_create' ? after.name : after.target === 'routine' ? after.name : '';
  const was =
    before.target === 'exercise_create'
      ? before.name
      : before.target === 'routine'
        ? before.name
        : '';
  if (name === was) return changes;
  return changes.map((change) => {
    if (change === after) return change;
    const c = change as Record<string, unknown>;
    if (handle.kind === 'exercise' && c.exerciseId === handle.id && 'exerciseName' in c) {
      return { ...change, exerciseName: name } as AiChange;
    }
    if (handle.kind === 'routine' && c.target === 'routine_item' && c.id === handle.id) {
      return { ...change, routineName: name } as AiChange;
    }
    return change;
  });
}

/**
 * The card's changes with one edit made to the change at `at`. Returns the SAME
 * array when the edit changed nothing — refused by the validator, a step past a
 * limit, a control the change does not have — so the caller can tell.
 */
export function editChanges(
  changes: readonly AiChange[],
  at: number,
  edit: ChangeEdit,
  ctx: ChangeContext,
): readonly AiChange[] {
  const change = changes[at];
  if (!change) return changes;
  if (edit.kind === 'remove') return removeAt(changes, at, ctx);

  const exercises = exercisesOf(changes, ctx);
  let next: AiChange = change;
  if (change.target === 'exercise') {
    next = editExercise(change, edit, exercises.get(change.id));
  } else if (change.target === 'setting') {
    next = editSetting(change, edit);
  } else if (change.target === 'bodyweight') {
    if (edit.kind === 'step') {
      const value = Math.round((change.value + edit.direction * 0.5) * 10) / 10;
      const checked = validateBodyweightItem({ number: value });
      if (checked?.target === 'bodyweight') next = checked;
      else {
        // Past a limit: stop AT it rather than refusing the tap.
        const { min, max } = BODYWEIGHT_LIMITS;
        next = { ...change, value: clamp(value, min, max) };
      }
    }
  } else if (change.target === 'exercise_create' && edit.kind === 'cycle') {
    next = { ...change, kind: KINDS[(KINDS.indexOf(change.kind) + 1) % KINDS.length] };
  } else if (change.target === 'sequence' && edit.kind === 'cycle') {
    if (change.field === 'on') {
      const on = change.value !== true;
      // A loop with no steps cannot be switched on — the screen's switch refuses too.
      if (!on || (ctx.sequence?.routineIds.length ?? 0) > 0) next = { ...change, value: on };
    }
  } else if (change.target !== 'workout_set' || change.field !== 'kind') {
    const edits = change as EditChange;
    if (edit.kind === 'step') next = stepEdit(edits, edit.direction, exercises, ctx);
    else if (edit.kind === 'text') next = textEdit(edits, edit.text, ctx);
  }

  if (next === change || JSON.stringify(next) === JSON.stringify(change)) return changes;
  const out = [...changes];
  out[at] = next;
  return renameCopies(out, change, next);
}

/* ------------------------------------------------------------------ */
/* The loop card                                                        */
/* ------------------------------------------------------------------ */

/**
 * A suggested loop with the step at `index` taken out. The step up next stays
 * the same STEP where it can (a step before it shifts it down by one); when the
 * one taken out WAS up next, the step after it is — wrapping, as the loop does.
 * A loop of one keeps its last step: an empty loop is "Not now", which is there.
 */
export function removeLoopStep(
  routineIds: readonly ID[],
  next: number,
  index: number,
): { routineIds: ID[]; next: number } {
  if (routineIds.length <= 1 || index < 0 || index >= routineIds.length) {
    return { routineIds: [...routineIds], next };
  }
  const ids = routineIds.filter((_, i) => i !== index);
  let at = next;
  if (index < next) at = next - 1;
  else if (index === next) at = next >= ids.length ? 0 : next;
  return { routineIds: ids, next: clamp(at, 0, ids.length - 1) };
}
