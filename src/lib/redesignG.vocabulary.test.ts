import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * The 2.9 redesign's vocabulary (§6): one name per thing, everywhere. The
 * assistant is the "AI coach" (Google Gemini is only the provider, named where
 * it is chosen), the money section is "Finance", and where the money sits is an
 * "account" — never a "subsection". A grep rather than a render, because the old
 * names came back the way they left: one `t('…')` at a time, in screens nobody
 * was looking at.
 *
 * `appGuide.ts` is skipped: it is the model's map of the app, refreshed in its
 * own pass, and quotes the labels it describes.
 */

const SKIP = [/[\\/]ai[\\/]appGuide\.ts$/];

/** Every .ts/.tsx under `src`, tests excluded. */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out.filter((path) => !SKIP.some((skip) => skip.test(path)));
}

/** A `t('…')` whose string — on the call's line or the next — names a retired word. */
const RETIRED = [
  /t\(\s*'[^']*[Ss]ubsection[^']*'/,
  /t\(\s*'[^']*AI assistant[^']*'/,
  /t\(\s*'Coach[^']*'/,
  /t\(\s*'Gemini[^']*'/,
];

describe('2.9 redesign: vocabulary', () => {
  it('no visible string says subsection, AI assistant, Coach or Gemini', () => {
    const root = join(__dirname, '..');
    const found: string[] = [];
    for (const path of sourceFiles(root)) {
      const lines = readFileSync(path, 'utf8').split('\n');
      lines.forEach((line, index) => {
        /* A call broken by prettier keeps its string on the line after `t(`. */
        const call = `${line}${/t\(\s*$/.test(line) ? (lines[index + 1] ?? '') : ''}`;
        if (RETIRED.some((pattern) => pattern.test(call)))
          found.push(`${relative(root, path)}:${index + 1}`);
      });
    }
    expect(found).toEqual([]);
  });

  /*
   * Until 4.0 this also checked the Russian catalogue held the renamed strings.
   * 4.1 is English only, so the check is on the source itself: the new names are
   * what the screens print, and the old ones appear in no `t('…')` at all.
   */
  it('the renamed strings are on screen, and the old ones are gone', () => {
    const source = sourceFiles(join(__dirname, '..'))
      .map((path) => readFileSync(path, 'utf8'))
      .join('\n');
    // 'Open the AI coach' was the label of Home's corner pill; 4.1's Home header
    // carries Routines and Settings instead, and the assistant is reached from
    // the `AI coach` card lower down — so that string left with the pill.
    for (const key of [
      'AI coach · Workout',
      'The AI coach is overloaded right now. Try again in a minute.',
    ])
      expect(source).toContain(`'${key}'`);
    for (const key of ['Subsection', 'AI assistant', 'Open the AI assistant', 'AI · Expenses'])
      expect(source).not.toContain(`t('${key}'`);
  });
});
