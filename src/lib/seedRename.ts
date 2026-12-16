/**
 * Renaming the shipped library rows on disk, from one language's seed names to
 * another's — the decision behind the library store's v2 → v3 and v3 → v4 steps.
 *
 *   v2 → v3 (1.9.0)  English seed names → Russian, when the app became Russian
 *   v3 → v4 (4.1.0)  Russian seed names → English, when it became English only
 *
 * ── WHY A MIGRATION AT ALL ────────────────────────────────────────────────
 *
 * The library store's `merge` replaces the seeds with the stored list
 * wholesale, so that deleting a shipped exercise stays deleted. The flip side
 * is that editing `data/seed.ts` reaches only a fresh install; a persisted row
 * keeps whatever name it was given until a migration touches it.
 *
 * ── WHAT IS RENAMED, AND WHAT IS NOT ──────────────────────────────────────
 *
 * Only a row whose stored name still EXACTLY equals the name the app gave it,
 * matched by id. A row the user named themselves is theirs, so a near-miss
 * ("Подтягивания 90° с весом!") is left alone — the rejected alternative,
 * fuzzy matching, would rename somebody's own words.
 *
 * The old name is kept in an EXERCISE's `aliases` (added if absent, never
 * removed), so a search typed in either language keeps finding it. Routines
 * have no aliases, so a routine row only gets its name changed.
 *
 * Idempotent: once renamed, the stored name no longer equals the `from` name,
 * so a second pass changes nothing.
 *
 * Tolerant of shape: it runs on a raw blob from disk before the store's
 * validator, so anything that is not a row with a string id and name is passed
 * through for the validator to reject in the normal way.
 */

/** id → name, for the shipped rows of one kind, in one language. */
export type SeedNames = Readonly<Record<string, string>>;

export interface SeedRenameTables {
  exercises: { from: SeedNames; to: SeedNames };
  routines: { from: SeedNames; to: SeedNames };
}

function renameRow(row: unknown, from: SeedNames, to: SeedNames, keepAlias: boolean): unknown {
  if (typeof row !== 'object' || row === null) return row;
  const record = row as { id?: unknown; name?: unknown; aliases?: unknown };
  if (typeof record.id !== 'string' || typeof record.name !== 'string') return row;
  const was = from[record.id];
  const next = to[record.id];
  if (!was || !next || record.name !== was || was === next) return row;
  if (!keepAlias) return { ...record, name: next };
  const aliases = Array.isArray(record.aliases) ? (record.aliases as unknown[]) : [];
  return {
    ...record,
    name: next,
    aliases: aliases.includes(was) ? aliases : [was, ...aliases],
  };
}

/** The persisted library with every still-seed-named row renamed. A new object; the input is untouched. */
export function renameSeededRows(persisted: unknown, tables: SeedRenameTables): unknown {
  if (typeof persisted !== 'object' || persisted === null) return persisted;
  const state = persisted as { exercises?: unknown; routines?: unknown };
  const { exercises: ex, routines: rt } = tables;

  const exercises = Array.isArray(state.exercises)
    ? state.exercises.map((row) => renameRow(row, ex.from, ex.to, true))
    : state.exercises;
  const routines = Array.isArray(state.routines)
    ? state.routines.map((row) => renameRow(row, rt.from, rt.to, false))
    : state.routines;

  return { ...state, exercises, routines };
}
