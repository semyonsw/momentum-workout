import { describe, expect, it } from 'vitest';

import {
  cardProgress,
  countStepUnit,
  restNote,
  sessionMetaLine,
  sessionStats,
  stepLabel,
  timedSetNote,
} from './sessionCopy';

/**
 * The words on the session screens. The traps they guard: a stepper whose label
 * drops its unit, a header that reads 0:00 for a workout nobody started, and a
 * timer sentence that promises a chain or a beep the settings switched off.
 */

describe('stepLabel', () => {
  it('says the sign, the step and the unit', () => {
    expect(stepLabel(-2.5, 'kg')).toBe('− 2.5 kg');
    expect(stepLabel(1, 'rep')).toBe('+ 1 rep');
    expect(stepLabel(15, 's')).toBe('+ 15 s');
  });
  it('drops float noise', () => {
    expect(stepLabel(0.1 + 0.2, 'kg')).toBe('+ 0.3 kg');
  });
});

describe('countStepUnit', () => {
  it('agrees reps with the step, and steps a timed count in seconds', () => {
    expect(countStepUnit('reps', 1)).toBe('rep');
    expect(countStepUnit('reps', 2)).toBe('reps');
    expect(countStepUnit('seconds', 15)).toBe('s');
    expect(countStepUnit('rounds', 15)).toBe('s');
    expect(countStepUnit('meters', 25)).toBe('m');
  });
});

describe('sessionStats', () => {
  it('prints time, grouped volume and the set count', () => {
    expect(
      sessionStats({ clock: '42:10', volumeKg: 6240, unitSystem: 'metric', done: 7, total: 18 }),
    ).toEqual([
      { label: 'Time', value: '42:10', unit: '' },
      { label: 'Volume', value: '6,240', unit: ' kg' },
      { label: 'Sets', value: '7', unit: ' of 18' },
    ]);
  });
  it('shows a dash for the time of a workout not started, and pounds when asked', () => {
    const stats = sessionStats({
      clock: null,
      volumeKg: 100,
      unitSystem: 'imperial',
      done: 0,
      total: 4,
    });
    expect(stats[0].value).toBe('—');
    expect(stats[1]).toEqual({ label: 'Volume', value: '220', unit: ' lb' });
  });
});

describe('notes', () => {
  it('says the card’s progress in words', () => {
    expect(cardProgress(2, 4)).toBe('2 of 4 done');
  });
  it('mentions beeps only when they are on', () => {
    expect(restNote(5)).toBe('Beeps for the last 5 s and buzzes at zero');
    expect(restNote(0)).toBe('Buzzes at zero');
  });
  it('explains the boxing auto-chain while rounds remain, and stops promising it after', () => {
    const base = {
      kind: 'rounds' as const,
      restSeconds: 60,
      beepSeconds: 5,
      workedSeconds: 46,
      targetSeconds: 180,
    };
    expect(timedSetNote({ ...base, roundsLeft: 5 })).toEqual([
      'Next round starts on its own after the 1:00 rest. Each round logs itself at the bell; beeps for the last 5 s.',
    ]);
    expect(timedSetNote({ ...base, roundsLeft: 0 })[0]).toBe(
      'Last round. It logs itself at the bell; beeps for the last 5 s.',
    );
  });
  it('tells a hold what Stop and Done will each log', () => {
    expect(
      timedSetNote({
        kind: 'countdown',
        restSeconds: 0,
        beepSeconds: 0,
        roundsLeft: 0,
        workedSeconds: 45,
        targetSeconds: 60,
      }),
    ).toEqual(['Logs itself at the bell', 'Stop logs 0:45 · Done logs 1:00.']);
  });
});

describe('sessionMetaLine', () => {
  it('names the workout and the day it started', () => {
    expect(
      sessionMetaLine({ workoutNumber: 92, startedAt: '2026-12-16T10:00:00', total: 18 }),
    ).toBe('Workout 92 · Wednesday 16 December');
  });
  it('says a routine opened to read is not started', () => {
    expect(sessionMetaLine({ workoutNumber: 92, startedAt: null, total: 18 })).toBe(
      'Not started · 18 sets planned',
    );
  });
});
