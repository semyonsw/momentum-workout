import { describe, expect, it } from 'vitest';

import { searchExercises } from './search';
import { seedExercises } from '../data/seed';

/**
 * Search matches the name, the aliases and the muscles. Since 4.1 the app is
 * English only: the seed names are English, and the Russian names a 4.0 phone
 * shipped with are aliases, so a Russian word still finds its row by NAME. A
 * Russian muscle word no longer does — the Russian labels went with the
 * interface.
 */
describe('searchExercises', () => {
  it('finds a row by the muscle it works, though the word is not in its name', () => {
    const ids = searchExercises(seedExercises, 'back').map((e) => e.id);
    expect(ids).toContain('ex_pulldown_wide');
    expect(ids).toContain('ex_row_stomach');
  });

  it('no longer matches a Russian muscle word, since 4.1 dropped those labels', () => {
    expect(searchExercises(seedExercises, 'спина')).toEqual([]);
  });

  it('still finds it by the English identifier, which is what is stored', () => {
    expect(searchExercises(seedExercises, 'back').length).toBeGreaterThan(0);
  });

  it('finds a row by its English name', () => {
    const hits = searchExercises(seedExercises, 'weighted dips');
    expect(hits.map((e) => e.id)).toContain('ex_dips_weighted');
  });

  it('finds a row by the Russian name it shipped under in 4.0, now an alias', () => {
    const hits = searchExercises(seedExercises, 'отжимания');
    expect(hits.map((e) => e.id)).toContain('ex_pushups');
  });

  it('returns every live row for an empty query', () => {
    expect(searchExercises(seedExercises, '  ')).toHaveLength(seedExercises.length);
  });
});

describe('a muscle this build does not know', () => {
  it('is searched by its own word instead of crashing the search', () => {
    const odd = { ...seedExercises[0], id: 'odd', name: 'Odd one', muscleGroups: ['zzz' as never] };
    expect(() => searchExercises([odd], 'row')).not.toThrow();
    expect(searchExercises([odd], 'zzz').map((e) => e.id)).toEqual(['odd']);
  });
});
