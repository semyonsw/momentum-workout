import { describe, expect, it } from 'vitest';

import {
  BODYWEIGHT_START_KG,
  FIRST_WEEKLY_TARGET,
  formatSeconds,
  nextWeeklyTarget,
  onOffLabel,
  stepBodyweightKg,
  stepButtonLabels,
  versionLine,
  weeklyTargetsSummary,
} from './settingsDisplay';
import { kgToLb } from './units';

/** English `t`: the key, with `{name}` filled in. */
const t = (key: string, vars?: Record<string, string | number>) =>
  key.replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? `{${name}}`));

describe('formatSeconds', () => {
  it('says zero as a word, seconds under a minute, a clock above', () => {
    expect(formatSeconds(0, t, 'No rest')).toBe('No rest');
    expect(formatSeconds(0, t)).toBe('Off');
    expect(formatSeconds(45, t)).toBe('45 s');
    expect(formatSeconds(150, t)).toBe('2:30');
  });

  it('treats a non-number as off rather than printing NaN', () => {
    expect(formatSeconds(Number.NaN, t)).toBe('Off');
  });
});

describe('stepButtonLabels', () => {
  it('puts the amount on both buttons', () => {
    expect(stepButtonLabels(15, t)).toEqual({ less: '15 s less', more: '15 s more' });
    expect(stepButtonLabels(1, t)).toEqual({ less: '1 s less', more: '1 s more' });
  });

  it('says a whole-minute step in minutes', () => {
    expect(stepButtonLabels(60, t)).toEqual({ less: '1 min less', more: '1 min more' });
  });
});

describe('onOffLabel', () => {
  it('names the state in words', () => {
    expect(onOffLabel(true, t)).toBe('On');
    expect(onOffLabel(false, t)).toBe('Off');
  });
});

describe('nextWeeklyTarget', () => {
  it('starts a missing target at a plausible number', () => {
    expect(nextWeeklyTarget(undefined, 1)).toBe(FIRST_WEEKLY_TARGET);
  });

  it('steps by one either way', () => {
    expect(nextWeeklyTarget(12, 1)).toBe(13);
    expect(nextWeeklyTarget(12, -1)).toBe(11);
  });

  it('keeps zero as a real answer, and clears below it', () => {
    expect(nextWeeklyTarget(1, -1)).toBe(0);
    expect(nextWeeklyTarget(0, -1)).toBeUndefined();
    expect(nextWeeklyTarget(undefined, -1)).toBeUndefined();
  });
});

describe('weeklyTargetsSummary', () => {
  it('counts the groups that have a target', () => {
    expect(weeklyTargetsSummary({}, 5, t)).toBe('None set');
    expect(weeklyTargetsSummary({ legs: 12, back: undefined, chest: 0 }, 5, t)).toBe('2 of 5 set');
  });
});

describe('stepBodyweightKg', () => {
  it('seeds an unset bodyweight instead of walking up from nothing', () => {
    expect(stepBodyweightKg(undefined, 'metric', 1)).toBe(BODYWEIGHT_START_KG);
    expect(stepBodyweightKg(undefined, 'imperial', -1)).toBe(BODYWEIGHT_START_KG);
  });

  it('steps 2 kg in kilograms', () => {
    expect(stepBodyweightKg(77, 'metric', 1)).toBe(79);
    expect(stepBodyweightKg(77, 'metric', -1)).toBe(75);
  });

  it('steps 5 lb in pounds and stores kilograms', () => {
    const next = stepBodyweightKg(80, 'imperial', 1);
    expect(kgToLb(next)).toBeCloseTo(kgToLb(80) + 5, 1);
  });
});

describe('versionLine', () => {
  it('names the version, or says it is unknown', () => {
    expect(versionLine('4.1.0', t)).toBe('Version 4.1.0');
    expect(versionLine(undefined, t)).toBe('Version unknown');
  });
});
