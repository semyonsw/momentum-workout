import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, describe, expect, it } from 'vitest';

import { migrateLibrary, renameSeededToEnglish, useLibrary } from './libraryStore';
import {
  SEEDED_ENGLISH_NAMES,
  SEEDED_RUSSIAN_NAMES,
  SEEDED_RUSSIAN_ROUTINE_NAMES,
  seedExercises,
  seedRoutines,
} from '../data/seed';
import type { Exercise, Routine } from '../types/models';

/**
 * The library store's v3 → v4 step (4.1.0, English only), and the whole path an
 * old phone takes to it. Runs once per device, so it is pinned here rather than
 * discovered a year late: a v3 phone has the Russian seed names on disk, a v2
 * phone the English ones from before 1.9.0, and both must land on English
 * without touching a single name the user chose.
 */

type Blob = { exercises: Exercise[]; routines: Routine[] };

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The library as a 1.9–4.0 phone stored it: every seed row under its Russian name. */
function v3Library(): Blob {
  return {
    exercises: seedExercises.map((e) => ({
      ...clone(e),
      name: SEEDED_RUSSIAN_NAMES[e.id],
      aliases: [SEEDED_ENGLISH_NAMES[e.id]],
    })),
    routines: seedRoutines.map((r) => ({ ...clone(r), name: SEEDED_RUSSIAN_ROUTINE_NAMES[r.id] })),
  };
}

/** The library as a pre-1.9 phone stored it: English names, no aliases. */
function v2Library(): Blob {
  return {
    exercises: seedExercises.map((e) => {
      const { aliases: _aliases, ...rest } = clone(e);
      return rest;
    }),
    routines: clone(seedRoutines),
  };
}

const byId = <T extends { id: string }>(rows: T[], id: string) => rows.find((r) => r.id === id)!;

describe('renameSeededToEnglish (v3 → v4)', () => {
  it('renames every row still carrying its Russian seed name, keeping it as an alias', () => {
    const migrated = renameSeededToEnglish(v3Library()) as Blob;
    for (const e of migrated.exercises) {
      expect(e.name).toBe(SEEDED_ENGLISH_NAMES[e.id]);
      expect(e.aliases).toContain(SEEDED_RUSSIAN_NAMES[e.id]);
    }
    expect(byId(migrated.routines, 'r_push').name).toBe('Push');
    expect(byId(migrated.routines, 'r_boxing').name).toBe('Boxing (cardio)');
  });

  it('keeps the aliases a row already had', () => {
    const migrated = renameSeededToEnglish({
      exercises: [{ id: 'ex_row_stomach', name: 'Тяга к животу', aliases: ['pull to փոր'] }],
    }) as Blob;
    expect(migrated.exercises[0].aliases).toEqual(['Тяга к животу', 'pull to փոր']);
  });

  it('leaves a row the user renamed exactly as it is', () => {
    const migrated = renameSeededToEnglish({
      exercises: [{ id: 'ex_dips_weighted', name: 'Брусья с синим поясом', aliases: ['x'] }],
      routines: [{ id: 'r_push', name: 'Жим (мой)' }],
    }) as Blob;
    expect(migrated.exercises[0]).toEqual({
      id: 'ex_dips_weighted',
      name: 'Брусья с синим поясом',
      aliases: ['x'],
    });
    expect(migrated.routines[0].name).toBe('Жим (мой)');
  });

  it('leaves a user row with a seed name but no seed id alone', () => {
    const migrated = renameSeededToEnglish({
      exercises: [{ id: 'ex_mine', name: 'Отжимания' }],
    }) as Blob;
    expect(migrated.exercises[0].name).toBe('Отжимания');
  });

  it('does not give a routine an alias list it never had', () => {
    const migrated = renameSeededToEnglish({ routines: [{ id: 'r_push', name: 'Жим' }] }) as Blob;
    expect(migrated.routines[0]).toEqual({ id: 'r_push', name: 'Push' });
  });

  it('is idempotent', () => {
    const once = renameSeededToEnglish(v3Library());
    expect(renameSeededToEnglish(once)).toEqual(once);
  });

  it('does not mutate what it was handed', () => {
    const input = v3Library();
    const before = JSON.stringify(input);
    renameSeededToEnglish(input);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('survives a blob that is not the shape it expects', () => {
    expect(renameSeededToEnglish(null)).toBeNull();
    expect(renameSeededToEnglish({ exercises: 'nonsense' })).toEqual({ exercises: 'nonsense' });
    expect(renameSeededToEnglish({ exercises: [null, 7] })).toEqual({ exercises: [null, 7] });
  });
});

describe('migrateLibrary, from each version a phone can have', () => {
  it('v3 → v4 lands in English', () => {
    const migrated = migrateLibrary(v3Library(), 3) as Blob;
    expect(byId(migrated.exercises, 'ex_squat').name).toBe('Back squat');
    expect(byId(migrated.routines, 'r_pull').name).toBe('Pull + swimming');
  });

  it('v2 → v4 passes through Russian and lands in English, both names findable', () => {
    const migrated = migrateLibrary(v2Library(), 2) as Blob;
    const squat = byId(migrated.exercises, 'ex_squat');
    expect(squat.name).toBe('Back squat');
    expect(squat.aliases).toContain('Приседания со штангой');
    expect(byId(migrated.routines, 'r_calisthenics').name).toBe('Calisthenics skills');
  });

  // The v2 → v3 rename must not run on a v3 phone: it would turn a row the user
  // had named with an English seed name back into Russian.
  it('a v3 row the user already named in English stays English', () => {
    const library = v3Library();
    library.exercises[0] = { ...library.exercises[0], name: SEEDED_ENGLISH_NAMES.ex_pullup_90 };
    const migrated = migrateLibrary(library, 3) as Blob;
    expect(migrated.exercises[0].name).toBe(SEEDED_ENGLISH_NAMES.ex_pullup_90);
  });

  it('v1 still has its inherited rests stripped on the way', () => {
    const library = v2Library();
    library.exercises[0] = { ...library.exercises[0], defaultRestSeconds: 180 };
    const migrated = migrateLibrary(library, 1) as Blob;
    expect(migrated.exercises[0].defaultRestSeconds).toBeUndefined();
    expect(migrated.exercises[0].name).toBe(SEEDED_ENGLISH_NAMES[migrated.exercises[0].id]);
  });
});

describe('a real rehydrate of an old blob', () => {
  afterEach(async () => {
    await AsyncStorage.removeItem('library');
    useLibrary.getState().restoreSeedLibrary();
  });

  async function relaunchWith(blob: Blob, version: number) {
    await AsyncStorage.setItem('library', JSON.stringify({ version, state: blob }));
    await useLibrary.persist.rehydrate();
  }

  it('a v3 library comes up in English, under the same store name', async () => {
    await relaunchWith(v3Library(), 3);
    const { exercises, routines } = useLibrary.getState();
    expect(exercises).toHaveLength(seedExercises.length);
    expect(byId(exercises, 'ex_boxing_bag').name).toBe('Boxing bag');
    expect(byId(exercises, 'ex_boxing_bag').aliases).toContain('Боксёрский мешок');
    expect(byId(routines, 'r_boxing').name).toBe('Boxing (cardio)');
  });

  it('a v2 library comes up in English too', async () => {
    await relaunchWith(v2Library(), 2);
    expect(byId(useLibrary.getState().exercises, 'ex_plank').name).toBe('Plank');
  });
});
