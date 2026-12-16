/**
 * Library store — the exercises and routines, on disk.
 *
 * These used to be `useState(seedExercises)` in `AppShell`, which was fine while
 * the library was read-only: the seed was the library, and nothing edited it. It
 * stops being fine the moment the user can ADD and DELETE exercises, because
 * state that lives in a component is state that is gone on the next cold launch —
 * and an exercise you created, filed under `chest`, and lost overnight is worse
 * than no create button at all.
 *
 * AsyncStorage rather than SQLite: the whole library is a few dozen rows, so
 * loading it into memory costs nothing and every consumer of this store keeps its
 * signature the day it moves.
 *
 * The rules that matter here:
 *
 *  1. DELETING AN EXERCISE DELETES ITS ROUTINE ITEMS. A routine holding an
 *     `exerciseId` that no longer resolves is a routine that silently plans fewer
 *     sets than it says. `buildDraftSession` skips unresolvable items, so the
 *     alternative isn't a crash — it's a lie in the set count, which is worse.
 *  2. HISTORY IS NEVER TOUCHED. A deleted exercise's `SetHistory` rows stay: they
 *     record something that actually happened, and the log is the one thing in
 *     this app that must be true.
 *  3. REHYDRATION IS VALIDATED, not trusted — same doctrine as the session store.
 *     A row missing `countUnit` reaches `formatCount` and takes the library screen
 *     down with it, so malformed rows are dropped on the way in.
 *  4. THE TRAINING SEQUENCE LIVES HERE TOO, because it is a list of routine ids
 *     and it has to stay in step with them: deleting a routine drops its steps,
 *     and a step pointing at nothing never survives a rehydrate.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistedStorage } from './persistStorage';

import { defaultTargetCount, defaultTargetSets } from '../lib/draft';
import { autoLadderFor, isAutoLadder, ladderOf, resolveTestedMax } from '../lib/repLadder';
import { clearExerciseRest } from '../lib/rest';
import { t, type Language } from '../lib/i18n';
import { useSettings } from './settingsStore';
import { renameSeededRows } from '../lib/seedRename';
import {
  SEEDED_ENGLISH_NAMES,
  SEEDED_ENGLISH_ROUTINE_NAMES,
  SEEDED_RUSSIAN_NAMES,
  SEEDED_RUSSIAN_ROUTINE_NAMES,
  seedExercises,
  seedRoutines,
  seedUser,
} from '../data/seed';
import type {
  Exercise,
  ID,
  MuscleGroup,
  Routine,
  RoutineItem,
  TrainingSequence,
} from '../types/models';

/** Off and empty. A sequence is something the user builds, never a default. */
const NO_SEQUENCE: TrainingSequence = { isActive: false, routineIds: [], cursor: 0 };

interface LibraryState {
  exercises: Exercise[];
  routines: Routine[];
  /** The optional running order of routines. Off by default — see `NO_SEQUENCE`. */
  sequence: TrainingSequence;

  addExercise: (exercise: Exercise) => void;
  /**
   * Replace one exercise in place.
   *
   * IN PLACE is the point: the row keeps its id, so every set ever logged against
   * it stays attached and the history, the chart and the records all follow
   * the rename. Editing by delete-and-recreate — which is what the app forced before
   * this existed — silently orphans all of it.
   */
  updateExercise: (exerciseId: ID, next: Exercise) => void;
  /**
   * `Make every exercise a rep ladder`, applied to the library — see the Settings
   * flag of the same name. Reversible, and that is the whole design of it.
   */
  setLadderOnAllExercises: (on: boolean) => void;
  /**
   * Drop every per-exercise rest override, so the whole library follows the
   * between-sets setting again. See `state/restSync.ts`.
   */
  followGlobalRestOnAllExercises: () => void;
  /**
   * This movement now starts at `weightKg` — the weight a set of it was just
   * completed at. See `state/weightSync.ts`, the only caller.
   */
  setExerciseDefaultWeight: (exerciseId: ID, weightKg: number) => void;
  /**
   * A max test was logged: the waiting ladder takes the reps it proved as its max
   * (`resolveTestedMax` decides). `replacing` is what the test set said before an
   * edit to it, so a correction follows the test. See `state/ladderSync.ts`.
   */
  setExerciseTestedMax: (exerciseId: ID, max: number, replacing?: number | null) => void;
  /** Removes the exercise and every routine item pointing at it. */
  deleteExercise: (exerciseId: ID) => void;
  /**
   * A new, empty routine, appended to the list and returned so the caller can
   * open it. Empty on purpose: a routine is defined by the exercises in it, and
   * those are picked in the editor from the library.
   */
  createRoutine: (name?: string) => Routine;
  /**
   * A COPY of a routine, with its own id, its own item ids, and `(copy)` on the
   * end of its name — appended to the list and returned so the caller can open it.
   *
   * The feature the loop needs. A training sequence is allowed to hold the same
   * routine twice, and that is right for `push → pull → push`; it is wrong the
   * moment the two back days are supposed to be DIFFERENT back days, because
   * editing the routine edits both of them. One routine cannot be two plans, so
   * the answer is a second routine — and typing six exercises back in by hand to
   * change one of them is why nobody did it.
   *
   * Null when there is nothing to copy, so a caller that navigates on the result
   * cannot push a screen for a routine that does not exist.
   */
  duplicateRoutine: (routineId: ID) => Routine | null;
  /** Replaces name + items on one routine. */
  updateRoutine: (routineId: ID, patch: { name: string; items: RoutineItem[] }) => void;
  deleteRoutine: (routineId: ID) => void;
  /** Appends an exercise to a routine with defaults from the exercise itself. */
  appendToRoutine: (routineId: ID, exerciseId: ID) => void;

  /* --- the training sequence --- */
  /** Turn the sequence on or off. Off is the default and hides it everywhere. */
  setSequenceActive: (isActive: boolean) => void;
  /** Append one step: push → pull → push is three steps, two of them the same. */
  addSequenceStep: (routineId: ID) => void;
  /** Drop the step at `index`, keeping the cursor pointing at the same step. */
  removeSequenceStep: (index: number) => void;
  /** Move a step one place up or down. The only reorder a short list needs. */
  moveSequenceStep: (index: number, direction: -1 | 1) => void;
  /** Point the cursor at a step by hand — "I'm doing pull today, not push". */
  setSequenceCursor: (index: number) => void;
  /**
   * Give ONE step of the loop its own copy of the routine, and return that copy.
   *
   * The whole point of a twelve-step loop with three back days in it is that the
   * three back days are not identical — different rows on the same theme. Until
   * this existed the only way to get there was to duplicate the routine by hand in
   * the Routines screen, then remove the step, then add the copy, then drag it back
   * to where it was: four operations to express one intention.
   *
   * A no-op, returning null, when the step is already the only one pointing at
   * that routine — there is nothing to separate it FROM, and a copy would be a
   * second identical routine in the list for nothing.
   */
  varySequenceStep: (index: number) => Routine | null;
  /**
   * A workout from the current step is finished, so the queue moves on. A no-op
   * when the sequence is off, empty, or the finished routine isn't the step the
   * cursor is on — starting something else never advances the queue.
   */
  advanceSequence: (routineId: ID | undefined) => void;
  /**
   * The whole loop at once — an AI suggestion applied, or its Undo. Validated
   * like a restore: steps that name a routine this library does not have are
   * dropped, and the cursor is kept in range.
   */
  replaceSequence: (next: TrainingSequence) => void;
  /** Back to the shipped library. The only way out of a library you've wrecked. */
  restoreSeedLibrary: () => void;
  /**
   * Replace the library from a restored backup. Returns what actually survived
   * validation, so the screen can report a number it can stand behind rather than
   * the number the file claimed.
   *
   * WHOLESALE, not merged. A backup is a photograph of a library at a moment, and
   * merging it with the current one would resurrect every exercise the user has
   * deleted since — silently, and with no way to tell which is which.
   */
  importLibrary: (raw: { exercises?: unknown; routines?: unknown; sequence?: unknown }) => {
    exercises: number;
    routines: number;
  };
  /**
   * Put a whole library in place — the exercises and the routines — keeping the
   * sequence, with every step that no longer resolves dropped.
   *
   * One caller: an AI suggestion being applied, and the Undo that takes it back.
   * `lib/ai/aiProposal.ts` computes the next library as a VALUE, which is what
   * makes the snapshot from before it a working Undo; this is the one write, and
   * it goes through the same validator a rehydration does, so a proposal can no
   * more put a malformed row on disk than a corrupted blob can.
   */
  replaceLibrary: (next: { exercises: Exercise[]; routines: Routine[] }) => void;
}

/** How many routines an exercise appears in — for the delete confirmation copy. */
export function routineUsageCount(routines: Routine[], exerciseId: ID): number {
  return routines.filter((r) => r.items.some((i) => i.exerciseId === exerciseId)).length;
}

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * "New routine", or "New routine 2" if that name is taken.
 *
 * A placeholder rather than a prompt: the editor opens on the name field, so the
 * fastest path is to type over it. The counter exists because two untitled
 * routines in a list are indistinguishable, and the list is how you find them.
 */
function nextUntitledName(routines: readonly Routine[]): string {
  const base = 'New routine';
  const taken = new Set(routines.map((r) => r.name));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 100; n += 1) {
    if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
  }
  return base;
}

/**
 * "Back" → "Back (copy)" → "Back (copy 2)".
 *
 * Counted rather than suffixed blindly, because the whole reason to copy a routine
 * is to make several variants of it: a loop with three back days would otherwise
 * read `Back (copy)`, `Back (copy) (copy)`, `Back (copy) (copy) (copy)`, which is
 * a list you cannot scan. The base is stripped of any existing `(copy …)` first, so
 * the counter applies to the ORIGINAL name however deep the chain goes.
 */
function copyName(name: string, routines: readonly Routine[], lang: Language = 'en'): string {
  /*
   * BOTH words are stripped although the app is English only since 4.1: a
   * routine copied on a 4.0 phone in Russian is on disk as "Back (копия)", and a
   * pattern that knew only English would turn it into "Back (копия) (copy)" —
   * the exact chain the counter exists to stop.
   */
  const base = name.replace(/\s*\((?:copy|копия)(?:\s+\d+)?\)\s*$/i, '').trim() || name.trim();
  const taken = new Set(routines.map((r) => r.name));
  const first = t('{name} (copy)', lang, { name: base });
  if (!taken.has(first)) return first;
  for (let n = 2; n < 100; n += 1) {
    const candidate = t('{name} (copy {n})', lang, { name: base, n });
    if (!taken.has(candidate)) return candidate;
  }
  return first;
}

/**
 * An id nothing in `taken` already claims, stamped with the clock.
 *
 * The clock alone is not unique — `Date.now()` has millisecond resolution, and
 * anything that mints two ids inside one millisecond mints one id twice. For a
 * routine ITEM that is not an abstract worry: two items sharing an id share a
 * React key, and the reorder resolves a row by `indexOf`, so the list would move
 * the wrong row and leave a hole where the right one was.
 */
function freshId(prefix: string, taken: readonly string[]): string {
  const claimed = new Set(taken);
  const base = `${prefix}_${Date.now().toString(36)}`;
  if (!claimed.has(base)) return base;
  for (let n = 1; n < 1000; n += 1) {
    if (!claimed.has(`${base}${n.toString(36)}`)) return `${base}${n.toString(36)}`;
  }
  return base;
}

/** A `r_…` id nothing in `taken` already claims. */
function freshStamp(taken: readonly string[]): string {
  const claimed = new Set(taken);
  const base = Date.now().toString(36);
  if (!claimed.has(`r_${base}`)) return base;
  for (let n = 1; n < 1000; n += 1) {
    if (!claimed.has(`r_${base}${n.toString(36)}`)) return `${base}${n.toString(36)}`;
  }
  return base;
}

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      exercises: seedExercises,
      routines: seedRoutines,
      sequence: NO_SEQUENCE,

      addExercise: (exercise) => set({ exercises: [...get().exercises, exercise] }),

      /**
       * An edited exercise, in place — AND the routines that contain it, where the
       * edit was to its set count.
       *
       * `next.id` is ignored in favour of the key being replaced: an edit can change
       * everything about an exercise except which exercise it is.
       *
       * THE SET COUNT REACHES THE PLANS. `Exercise.defaultSets` is the answer to
       * "how many sets of this", and a number that only applied to routine items
       * built after it was typed would be a control that does nothing for any
       * routine the user already has — which is exactly the complaint the field
       * exists to fix. So changing it rewrites `targetSets` on every item pointing
       * at this exercise, the same way setting the global rest clears every
       * per-exercise rest (`lib/rest.ts`).
       *
       * ONLY WHEN IT CHANGED, and that guard is load-bearing: `updateExercise` is
       * also how a finished session writes back a ladder's advance, and how any
       * unrelated edit (a rename, a new muscle group) is saved. Those must not walk
       * over a set count the routine editor set by hand.
       *
       * "CHANGED" IS AGAINST WHAT THE EDITOR WAS SHOWING, which is not the same as
       * against the stored field. A row that has never carried a set count — every
       * shipped exercise, and everything made before the field existed — opens the
       * editor on `defaultTargetSets`' per-unit answer and therefore SAVES that
       * answer, so comparing against a stored `undefined` would read every rename of
       * a shipped exercise as "the user set four sets" and push a 4 over the plans.
       * `defaultTargetSets` is the same read `exerciseToDraft` opens the row with,
       * so this compares the number the user saw against the number they saved.
       */
      updateExercise: (exerciseId, next) => {
        const { exercises, routines } = get();
        const before = exercises.find((e) => e.id === exerciseId);
        const sets = next.defaultSets;
        const shown = before ? defaultTargetSets(before) : null;
        const setsChanged =
          sets != null && Number.isFinite(sets) && sets >= 1 && shown != null && sets !== shown;

        set({
          exercises: exercises.map((e) => (e.id === exerciseId ? { ...next, id: exerciseId } : e)),
          ...(setsChanged
            ? {
                routines: routines.map((routine) =>
                  routine.items.some((i) => i.exerciseId === exerciseId)
                    ? {
                        ...routine,
                        updatedAt: nowIso(),
                        items: routine.items.map((item) =>
                          item.exerciseId === exerciseId ? { ...item, targetSets: sets } : item,
                        ),
                      }
                    : routine,
                ),
              }
            : {}),
        });
      },

      /**
       * Put an `auto` ladder on every rep-counted exercise, or take back exactly
       * the ones that were put there.
       *
       * THREE things it refuses to touch, and each is a bug it would otherwise be:
       *
       *  1. An exercise that already runs a ladder. Its max is a number the user
       *     tested and its earned reps are sessions they trained; overwriting that
       *     with a seed would throw away the progression this feature is FOR.
       *  2. Anything that is not rep-counted. A plank does not have a ladder —
       *     `ladderOf` is the gate and `autoLadderFor` goes through it, so a hold,
       *     a round and a distance are all left alone rather than handed a rep
       *     prescription in the wrong unit.
       *  3. On the way back off: a ladder that has earned a rep. It stopped being
       *     the setting's to remove the moment a session met it — see
       *     `isAutoLadder`.
       *
       * The `set` is skipped entirely when nothing changed, so toggling this on a
       * library of planks does not rewrite the blob on disk for no reason.
       */
      setLadderOnAllExercises: (on) => {
        const { exercises } = get();
        let changed = false;

        const next = exercises.map((exercise) => {
          if (on) {
            // Already running one: rule 1. `autoLadderFor` would hand the existing
            // ladder straight back, but as a fresh object — writing it would mark
            // the library dirty for a change that isn't one.
            if (ladderOf(exercise)) return exercise;
            const ladder = autoLadderFor(exercise);
            if (!ladder) return exercise; // not rep-counted: rule 2
            changed = true;
            return { ...exercise, ladder };
          }
          if (!isAutoLadder(ladderOf(exercise))) return exercise;
          changed = true;
          const { ladder: _dropped, ...rest } = exercise;
          return rest as Exercise;
        });

        if (changed) set({ exercises: next });
      },

      /**
       * Every exercise goes back to following the between-sets setting.
       *
       * The library half of "setting the global rest sets it everywhere" — see
       * `state/restSync.ts`, which is the only caller and which also reaches the
       * live session. It CLEARS rather than writes the number into each row, and
       * the difference matters: cleared exercises track the setting the next time
       * it moves, while thirty copies of today's value would have to be rewritten
       * again tomorrow.
       *
       * Same shape as `setLadderOnAllExercises` above, for the same reason: a
       * setting that edits the library is worth having when doing it by hand thirty
       * times is how a good default goes unused.
       */
      followGlobalRestOnAllExercises: () => {
        const { exercises } = get();
        let changed = false;

        const next = exercises.map((exercise) => {
          const cleared = clearExerciseRest(exercise);
          if (cleared === exercise) return exercise;
          changed = true;
          return cleared;
        });

        if (changed) set({ exercises: next });
      },

      setExerciseDefaultWeight: (exerciseId, weightKg) => {
        if (!Number.isFinite(weightKg) || weightKg <= 0) return;
        const { exercises } = get();
        const before = exercises.find((e) => e.id === exerciseId);
        // Unknown row, unweighted movement, or nothing to change: writing anyway
        // would mark the library dirty for an edit that isn't one.
        if (!before || !before.requiresWeight || before.defaultWeightKg === weightKg) return;
        set({
          exercises: exercises.map((e) => {
            if (e.id !== exerciseId) return e;
            // A set just logged at another weight is newer than any planned start
            // (`Exercise.startWeightSetAt`), even mid-session, where the session's
            // date is still its start: the stamp goes and history leads again.
            const { startWeightSetAt: _planned, ...rest } = e;
            return { ...rest, defaultWeightKg: weightKg };
          }),
        });
      },

      setExerciseTestedMax: (exerciseId, max, replacing = null) => {
        const { exercises } = get();
        const before = exercises.find((e) => e.id === exerciseId);
        if (!before) return;
        const ladder = resolveTestedMax(ladderOf(before), max, replacing);
        if (!ladder) return;
        set({ exercises: exercises.map((e) => (e.id === exerciseId ? { ...e, ladder } : e)) });
      },

      deleteExercise: (exerciseId) => {
        const { exercises, routines } = get();
        set({
          exercises: exercises.filter((e) => e.id !== exerciseId),
          // Re-`order` the survivors: the field is what the editor sorts by, and a
          // gap in it turns into a drag-and-drop that jumps.
          routines: routines.map((routine) => {
            const items = routine.items.filter((i) => i.exerciseId !== exerciseId);
            if (items.length === routine.items.length) return routine;
            return {
              ...routine,
              items: items.map((item, order) => ({ ...item, order })),
              updatedAt: nowIso(),
            };
          }),
        });
      },

      createRoutine: (name) => {
        const { routines } = get();
        const routine: Routine = {
          // `freshStamp`, as `duplicateRoutine` does: an AI card creating two
          // routines in one Apply runs both inside the same millisecond.
          id: `r_${freshStamp(routines.map((r) => r.id))}`,
          ownerId: seedUser.id,
          name: name?.trim() || nextUntitledName(routines),
          items: [],
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set({ routines: [...routines, routine] });
        return routine;
      },

      /**
       * Every item is rebuilt with a fresh id, and that is the load-bearing half:
       * item ids are what the routine editor keys its rows by and what the finish
       * sheet's `plannedSetDiff` matches on, so two routines sharing them would be
       * two lists that behave like one.
       *
       * The name is `copyName`'s, which counts rather than guesses — copying a copy
       * gives `Back (copy 2)` and not `Back (copy) (copy)`.
       */
      duplicateRoutine: (routineId) => {
        const { routines } = get();
        const source = routines.find((r) => r.id === routineId);
        if (!source) return null;

        // `Date.now()` alone is not unique: duplicating twice inside one millisecond
        // is a tap away in a test and reachable from a fast thumb, and two routines
        // sharing an id is two rows the editor cannot tell apart.
        const stamp = freshStamp(routines.map((r) => r.id));
        const copy: Routine = {
          ...source,
          id: `r_${stamp}`,
          name: copyName(source.name, routines, useSettings.getState().language),
          items: source.items.map((item, order) => ({
            ...item,
            id: `ri_${stamp}_${order}`,
            order,
          })),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set({ routines: [...routines, copy] });
        return copy;
      },

      updateRoutine: (routineId, patch) =>
        set({
          routines: get().routines.map((r) =>
            r.id === routineId ? { ...r, ...patch, updatedAt: nowIso() } : r,
          ),
        }),

      /**
       * Deleting a routine also drops every step that pointed at it: a sequence
       * step whose routine is gone is a queue position with nothing to start.
       */
      deleteRoutine: (routineId) => {
        const { routines, sequence } = get();
        const routineIds = sequence.routineIds.filter((id) => id !== routineId);
        /*
         * Every removed step ABOVE the cursor moves the next one up a place, the
         * same arithmetic `removeSequenceStep` does for one step. Keeping the old
         * index skipped a step: [A, B, C, D] on C, delete A, and D was next.
         */
        const removedAbove = sequence.routineIds
          .slice(0, sequence.cursor)
          .filter((id) => id === routineId).length;
        set({
          routines: routines.filter((r) => r.id !== routineId),
          sequence:
            routineIds.length === sequence.routineIds.length
              ? sequence
              : withSteps(sequence, routineIds, sequence.cursor - removedAbove),
        });
      },

      /**
       * A new routine item, starting from what the EXERCISE says about itself.
       *
       * The target comes from `defaultTargetCount` — the exercise's own number
       * where it has one, and a per-unit fallback where it doesn't. Shared with the
       * mid-workout add path so an exercise appended to a running session and the
       * same exercise appended to a routine plan the same set.
       *
       * The set count used to be a hardcoded 4 (12 for rounds), which is where
       * "every plan is four sets forever" came from: nothing else in the app wrote
       * `targetSets`, so 4 was not a starting point, it was the answer. It comes
       * from `defaultTargetSets` now — a per-unit decision that lives in `lib/`
       * beside `defaultTargetCount` — and the editor can change it afterwards,
       * which is what makes it a starting point rather than the answer.
       *
       * NO REST IS COPIED. It used to seed `item.restSeconds` from the exercise,
       * which froze that exercise's rest into the row at the moment it was added —
       * so editing the exercise's rest afterwards changed nothing, and the shipped
       * routines carried three-minute rests nobody had chosen. Rest is resolved
       * from the exercise every time it starts (`lib/rest.ts`); a routine has no
       * opinion about it.
       */
      appendToRoutine: (routineId, exerciseId) => {
        const { exercises, routines } = get();
        const exercise = exercises.find((e) => e.id === exerciseId);
        if (!exercise) return;

        const target = defaultTargetCount(exercise);
        const sets = defaultTargetSets(exercise);

        set({
          routines: routines.map((routine) =>
            routine.id === routineId
              ? {
                  ...routine,
                  updatedAt: nowIso(),
                  items: [
                    ...routine.items,
                    {
                      id: freshId(
                        'ri',
                        routine.items.map((item) => item.id),
                      ),
                      exerciseId: exercise.id,
                      order: routine.items.length,
                      targetSets: sets,
                      targetRepsMax: target,
                    },
                  ],
                }
              : routine,
          ),
        });
      },

      // A sequence with no steps cannot be on: there is nothing for it to suggest.
      setSequenceActive: (isActive) => {
        const { sequence } = get();
        set({ sequence: { ...sequence, isActive: isActive && sequence.routineIds.length > 0 } });
      },

      addSequenceStep: (routineId) => {
        const { routines, sequence } = get();
        if (!routines.some((r) => r.id === routineId)) return;
        set({ sequence: { ...sequence, routineIds: [...sequence.routineIds, routineId] } });
      },

      removeSequenceStep: (index) => {
        const { sequence } = get();
        if (index < 0 || index >= sequence.routineIds.length) return;
        set({
          sequence: withSteps(
            sequence,
            sequence.routineIds.filter((_, i) => i !== index),
            // Removing a step ABOVE the cursor shifts everything below it up, so
            // the step that was next up is still next up.
            sequence.cursor - (index < sequence.cursor ? 1 : 0),
          ),
        });
      },

      moveSequenceStep: (index, direction) => {
        const { sequence } = get();
        const target = index + direction;
        if (index < 0 || index >= sequence.routineIds.length) return;
        if (target < 0 || target >= sequence.routineIds.length) return;
        const routineIds = [...sequence.routineIds];
        [routineIds[index], routineIds[target]] = [routineIds[target], routineIds[index]];
        // The cursor follows the ROUTINE, not the slot: moving the step that is
        // up next used to hand "next" to whichever routine took its place.
        const cursor =
          sequence.cursor === index ? target : sequence.cursor === target ? index : sequence.cursor;
        set({ sequence: { ...sequence, routineIds, cursor } });
      },

      setSequenceCursor: (index) =>
        set((state) => ({
          sequence: {
            ...state.sequence,
            cursor: clampCursor(index, state.sequence.routineIds.length),
          },
        })),

      /**
       * The step gets its own routine; every other step keeps the shared one.
       *
       * Only THIS position moves — the sequence is a list of positions and a
       * routine repeated at steps 2 and 7 is two separate steps, so varying step 2
       * must leave step 7 exactly where it was. That is why this replaces by index
       * rather than mapping the id.
       */
      varySequenceStep: (index) => {
        const { sequence } = get();
        const routineId = sequence.routineIds[index];
        if (routineId == null) return null;
        // Already unique in the loop: there is nothing to separate it from.
        if (sequence.routineIds.filter((id) => id === routineId).length < 2) return null;

        const copy = get().duplicateRoutine(routineId);
        if (!copy) return null;

        const routineIds = sequence.routineIds.map((id, i) => (i === index ? copy.id : id));
        set({ sequence: { ...get().sequence, routineIds } });
        return copy;
      },

      advanceSequence: (routineId) => {
        const { sequence } = get();
        const { isActive, routineIds, cursor } = sequence;
        if (!isActive || routineIds.length === 0 || !routineId) return;
        if (routineIds[clampCursor(cursor, routineIds.length)] !== routineId) return;
        // The queue wraps: a sequence is a cycle, not a course you finish.
        set({ sequence: { ...sequence, cursor: (cursor + 1) % routineIds.length } });
      },

      replaceSequence: (next) => set({ sequence: sanitizeSequence(next, get().routines) }),

      restoreSeedLibrary: () =>
        set({ exercises: seedExercises, routines: seedRoutines, sequence: NO_SEQUENCE }),

      replaceLibrary: (next) => {
        const library = sanitizeLibrary(next.exercises, next.routines, get());
        set({ ...library, sequence: sanitizeSequence(get().sequence, library.routines) });
      },

      importLibrary: (raw) => {
        /*
         * The same validator rehydration uses, deliberately: a file off an SD card
         * has exactly the same trustworthiness as a blob off disk, and a second
         * validator for the same shape is a second thing to keep in step.
         */
        const { exercises, routines } = sanitizeLibrary(raw.exercises, raw.routines, {
          exercises: [],
          routines: [],
        });
        /*
         * The sequence comes from the FILE, not from this phone: a restore is
         * "make this phone look like that backup", and keeping the local order on
         * top of an imported routine list would be a sequence whose steps point at
         * whatever ids happened to match. A file written before sequences existed
         * has none, which sanitizes to off-and-empty.
         */
        set({ exercises, routines, sequence: sanitizeSequence(raw.sequence, routines) });
        return { exercises: exercises.length, routines: routines.length };
      },
    }),
    {
      name: 'library',
      /*
       * 2 — REST OVERRIDES ARE STRIPPED ON THE WAY IN, ONCE.
       *
       * Every device that ran an earlier build has a library full of rests nobody
       * chose: `defaultRestSeconds` stamped onto every exercise the editor ever
       * saved, and `restSeconds` on every routine item the shipped routines carried
       * or `appendToRoutine` copied. Those are precisely what made `Between sets
       * 1:30` produce a 3:00 countdown, and leaving them would mean the fix only
       * arrived for someone who went and set the global rest a second time.
       *
       * Deleting user data in a migration is a serious thing to do, so: NONE of
       * these values was ever entered by a user. There was no control anywhere in
       * the app that set a per-exercise rest, and the only per-item control seeded
       * itself from a number that came from the same place. What is being dropped
       * is app-generated noise; what the user actually chose — the setting — is the
       * thing that starts working. Both overrides are settable by hand from this
       * version on, and those survive, because migrations run once.
       *
       * 3 — the shipped rows renamed to Russian (1.9.0). 4 — and back to English
       * (4.1.0, English only). See `migrateLibrary`.
       */
      version: 4,
      migrate: (persisted, from) => migrateLibrary(persisted, from),
      storage: persistedStorage(),
      partialize: (state) => ({
        exercises: state.exercises,
        routines: state.routines,
        sequence: state.sequence,
      }),
      /*
       * A first launch has nothing persisted, so `merge` isn't called and the
       * initializer's seeds stand. Every later launch replaces them wholesale
       * rather than merging — otherwise deleting a shipped exercise would undo
       * itself on restart.
       */
      merge: (persisted, current) => {
        const raw = (persisted ?? {}) as Partial<
          Pick<LibraryState, 'exercises' | 'routines' | 'sequence'>
        >;
        const library = sanitizeLibrary(raw.exercises, raw.routines, current);
        return {
          ...current,
          ...library,
          sequence: sanitizeSequence(raw.sequence, library.routines),
        };
      },
    },
  ),
);

/* ------------------------------------------------------------------ */
/* Migrations                                                          */
/* ------------------------------------------------------------------ */

/**
 * v1 → v2: drop every rest the app wrote behind the user's back. See the note on
 * `version` above for why this is safe, and `lib/rest.ts` for what it fixes.
 *
 * Deliberately tolerant of shape — it runs on a raw blob from disk, before
 * `merge` sanitizes anything, so an array that isn't one is left exactly as it is
 * for the validator below to reject in the normal way.
 *
 * Exported for the test that pins it. It runs once per device and then never
 * again, which is exactly the kind of code that is wrong for a year before anyone
 * notices.
 */
export function stripInheritedRest(persisted: unknown): unknown {
  if (typeof persisted !== 'object' || persisted === null) return persisted;
  const state = persisted as { exercises?: unknown; routines?: unknown };

  const exercises = Array.isArray(state.exercises)
    ? state.exercises.map((exercise) =>
        typeof exercise === 'object' && exercise !== null
          ? clearExerciseRest(exercise as Exercise)
          : exercise,
      )
    : state.exercises;

  const routines = Array.isArray(state.routines)
    ? state.routines.map((routine) => {
        if (typeof routine !== 'object' || routine === null) return routine;
        const items = (routine as { items?: unknown }).items;
        if (!Array.isArray(items)) return routine;
        return {
          ...routine,
          items: items.map((item) => {
            if (typeof item !== 'object' || item === null) return item;
            const { restSeconds: _dropped, ...rest } = item as Record<string, unknown>;
            return rest;
          }),
        };
      })
    : state.routines;

  return { ...state, exercises, routines };
}

/**
 * v2 → v3: the shipped library became Russian (1.9.0), so the rows on disk that
 * still carried the exact English seed name were renamed, the English name kept
 * as an exercise alias. The decision itself is `lib/seedRename.ts`.
 *
 * It stays although 4.1 is English again: a phone still on v2 passes through it
 * and then through v3 → v4, which lands it in English with both names as
 * aliases — one path for every old install rather than a v2 shortcut that would
 * have to be kept equivalent by hand.
 *
 * Exported for the test that pins it: it runs once per device, which is exactly
 * the kind of code that is wrong for a year before anybody notices.
 */
export function renameSeededToRussian(persisted: unknown): unknown {
  return renameSeededRows(persisted, {
    exercises: { from: SEEDED_ENGLISH_NAMES, to: SEEDED_RUSSIAN_NAMES },
    routines: { from: SEEDED_ENGLISH_ROUTINE_NAMES, to: SEEDED_RUSSIAN_ROUTINE_NAMES },
  });
}

/**
 * v3 → v4: the app is English only (4.1.0), so a row that still carries the
 * exact Russian seed name gets its English one back. A row the user renamed is
 * untouched; the Russian name stays in an exercise's aliases so a search typed
 * in Russian still finds it. Idempotent.
 */
export function renameSeededToEnglish(persisted: unknown): unknown {
  return renameSeededRows(persisted, {
    exercises: { from: SEEDED_RUSSIAN_NAMES, to: SEEDED_ENGLISH_NAMES },
    routines: { from: SEEDED_RUSSIAN_ROUTINE_NAMES, to: SEEDED_ENGLISH_ROUTINE_NAMES },
  });
}

/**
 * Every step from the stored version up to the current one, in order. Each
 * step is gated on `from`, so a v3 phone never runs the v2 → v3 rename — which
 * would otherwise turn a row the user had renamed to an English seed name
 * back into Russian.
 */
export function migrateLibrary(persisted: unknown, from: number): unknown {
  const v2 = from < 2 ? stripInheritedRest(persisted) : persisted;
  const v3 = from < 3 ? renameSeededToRussian(v2) : v2;
  return from < 4 ? renameSeededToEnglish(v3) : v3;
}

/* ------------------------------------------------------------------ */
/* Rehydration guards                                                  */
/* ------------------------------------------------------------------ */

/**
 * A renderable library out of anything at all — a persisted blob, or a backup file.
 *
 * `fallback` is what a MISSING collection becomes: on rehydration that is the seed
 * (a first launch keeps the shipped library), and on an import it is empty (a backup
 * with no routines in it means the user has no routines, not that they get the
 * shipped ones back).
 *
 * Routine items pointing at an exercise that didn't survive are dropped, so the set
 * counts on the home screen match what a session will actually build.
 */
function sanitizeLibrary(
  rawExercises: unknown,
  rawRoutines: unknown,
  fallback: Pick<LibraryState, 'exercises' | 'routines'>,
): Pick<LibraryState, 'exercises' | 'routines'> {
  const exercises = Array.isArray(rawExercises)
    ? rawExercises.filter(isRenderableExercise)
    : fallback.exercises;
  const known = new Set(exercises.map((e) => e.id));
  const routines = Array.isArray(rawRoutines)
    ? rawRoutines.filter(isRenderableRoutine).map((routine) => ({
        ...routine,
        // `supersetGroup` (until 4.0) is dropped: supersets are gone, and a stale
        // group string would ride along through every edit and backup forever.
        items: routine.items
          .filter((item) => known.has(item.exerciseId))
          .map((item) => {
            const { supersetGroup: _retired, ...rest } = item as typeof item & {
              supersetGroup?: unknown;
            };
            return rest;
          }),
      }))
    : fallback.routines;

  return { exercises, routines };
}

/**
 * A sequence with a new step list: the cursor clamped into it, and the whole
 * thing switched OFF if nothing is left. An active sequence with no steps would
 * be a home screen promising a next workout it cannot name.
 */
function withSteps(sequence: TrainingSequence, routineIds: ID[], cursor: number): TrainingSequence {
  return {
    isActive: sequence.isActive && routineIds.length > 0,
    routineIds,
    cursor: clampCursor(cursor, routineIds.length),
  };
}

/** An index that is inside a list of `length`, or 0 for an empty one. */
function clampCursor(value: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, Math.round(value)), length - 1);
}

/**
 * A usable sequence out of anything at all.
 *
 * Steps pointing at a routine that no longer exists are dropped — the whole
 * point of the sequence is that its next step can be STARTED, and an id that
 * resolves to nothing is a home screen suggesting a workout that isn't there.
 */
function sanitizeSequence(value: unknown, routines: readonly Routine[]): TrainingSequence {
  if (typeof value !== 'object' || value === null) return NO_SEQUENCE;
  const raw = value as Partial<TrainingSequence>;
  const known = new Set(routines.map((r) => r.id));
  const routineIds = Array.isArray(raw.routineIds)
    ? raw.routineIds.filter((id): id is ID => typeof id === 'string' && known.has(id))
    : [];
  return {
    isActive: raw.isActive === true && routineIds.length > 0,
    routineIds,
    cursor: clampCursor(typeof raw.cursor === 'number' ? raw.cursor : 0, routineIds.length),
  };
}

const COUNT_UNITS = new Set(['reps', 'seconds', 'meters', 'rounds']);
const LOAD_MODES = new Set(['external', 'added_bodyweight', 'assisted', 'none']);

/**
 * Does this row have everything the set row and the library list index into?
 *
 * Checked structurally because `SetRow` reaches straight for `exercise.countUnit`
 * and `exercise.loadMode` without asking, and `buildMuscleTree` reads
 * `muscleGroups`. One malformed row would otherwise take out the whole screen.
 */
function isRenderableExercise(value: unknown): value is Exercise {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Partial<Exercise>;
  return (
    typeof e.id === 'string' &&
    typeof e.name === 'string' &&
    Array.isArray(e.muscleGroups) &&
    e.muscleGroups.every((m): m is MuscleGroup => typeof m === 'string') &&
    typeof e.requiresWeight === 'boolean' &&
    typeof e.countUnit === 'string' &&
    COUNT_UNITS.has(e.countUnit) &&
    typeof e.loadMode === 'string' &&
    LOAD_MODES.has(e.loadMode)
  );
}

function isRenderableRoutine(value: unknown): value is Routine {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Partial<Routine>;
  return (
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    Array.isArray(r.items) &&
    r.items.every((item: unknown) => {
      if (typeof item !== 'object' || item === null) return false;
      const i = item as Partial<RoutineItem>;
      return (
        typeof i.id === 'string' &&
        typeof i.exerciseId === 'string' &&
        Number.isFinite(i.order) &&
        Number.isFinite(i.targetSets)
      );
    })
  );
}
