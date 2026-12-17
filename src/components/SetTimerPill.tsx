/**
 * SetTimerPill — the clock on the set you are in the middle of, docked above
 * `Finish workout` like the rest bar (4.1).
 *
 *   count-in    ╭───────────────────────────────────────────────╮
 *               │ 3   Get ready · Round 1 of 8                  │
 *               │ (▓ Start now ▓)( Cancel )                     │
 *               │ Counts out loud and ends on a long tone       │
 *               ╰───────────────────────────────────────────────╯
 *   hold        │ 0:45  Plank · set 1 of 2                      │
 *               │ ( +15 s )( Stop )(▓ Done ▓)                   │
 *               │ Logs itself at the bell                       │
 *               │ Stop logs 0:15 · Done logs 1:00.  ( Cancel set )
 *   rounds      │ 2:14  Round 3 of 8                            │
 *               │ ( +15 s )( End round )( Stop rounds )         │
 *               │ Next round starts on its own after the 1:00 … │
 *   count-up    │ 0:47  Dead hang · holding                     │
 *               │ ( Stop )( Cancel set )                        │
 *
 * What 4.1 changed is WORDS, not timing. The 4.0 pill escaped with a bare ✕,
 * started a boxing round after the rest without saying it would, and counted in
 * with no hint of what the beeps meant. Every control now says what it does, and
 * one line under the controls (`lib/sessionCopy.ts`) says what the clock will do
 * next — from the same numbers the store and the beeps run on.
 *
 *  • STOP IS NOT SKIP. Stopping a hold LOGS what the clock read; `Done` logs the
 *    target (the hold you did when you lost count); `Cancel set` is the one way
 *    out with nothing recorded.
 *  • `End round` and `Stop rounds` are the old Stop and ✕ on a boxing round, with
 *    the difference spelled out: the first logs the round and leaves the chain
 *    running, the second ends the chain (`cancelSetTimer` disarms `roundsAuto`).
 *  • `+15 s` EXISTS ONLY FOR A PRESCRIBED HOLD. There is no target to extend on an
 *    open hang, and a chip that silently does nothing is worse than no chip.
 */

import { useMemo } from 'react';

import { isRoundExercise } from '../lib/rounds';
import { resolveRest } from '../lib/rest';
import { COUNT_IN_NOTE, timedSetNote } from '../lib/sessionCopy';
import { formatClock } from '../lib/units';
import { useSetTimer } from '../hooks/useSetTimer';
import { useActiveWorkout } from '../state/activeWorkoutStore';
import { useSettings } from '../state/settingsStore';
import { cardTone, FINAL_SECONDS, PillClock, PillControl, TimerPill } from './TimerPill';
import { SessionButton } from './SessionDock';
import { useT } from '../hooks/useT';

export function SetTimerPill() {
  const t = useT();
  const { timer, reading, stepSeconds, add, startNow, stop, cancel } = useSetTimer();
  const session = useActiveWorkout((s) => s.session);
  const patchSet = useActiveWorkout((s) => s.patchSet);
  const completeSet = useActiveWorkout((s) => s.completeSet);
  const restSetting = useSettings((s) => s.restSecondsBetweenSets);
  const beepSeconds = useSettings((s) => s.beepSeconds);

  const where = useMemo(() => {
    if (!timer || !session) return null;
    const entry = session.entries.find((e) => e.localId === timer.entryId);
    if (!entry) return null;
    const working = entry.sets.filter((s) => !s.isWarmup);
    const position = working.findIndex((s) => s.localId === timer.setId);
    return {
      entry,
      number: position + 1,
      of: working.length,
      roundsLeft: entry.sets.filter((s) => !s.isCompleted && s.localId !== timer.setId).length,
    };
  }, [session, timer]);

  if (!timer || !reading) return null;

  const preparing = reading.phase === 'prepare';
  const rounds = where != null && isRoundExercise(where.entry.exercise);
  // A countdown inverts in its last ten seconds, exactly as rest does. The
  // get-ready count never inverts: it is about to become the loud thing, and two
  // slabs in a row would make neither of them read as an alert.
  const finalTen = !preparing && timer.mode === 'countdown' && reading.display <= FINAL_SECONDS;
  const tone = cardTone(finalTen);
  const name = where?.entry.exercise.name ?? t('Timed set');
  const position = where
    ? rounds
      ? t('Round {n} of {of}', { n: where.number, of: where.of })
      : t('{name} · set {n} of {of}', { name, n: where.number, of: where.of })
    : name;
  const label = preparing
    ? t('Get ready · {what}', { what: position })
    : timer.mode === 'countup'
      ? t('{name} · holding', { name })
      : position;

  /** `Done`: the hold as planned, logged now — the clock is let go first. */
  const logTarget = () => {
    const { entryId, setId, workSeconds } = timer;
    cancel();
    patchSet(entryId, setId, { count: workSeconds });
    completeSet(entryId, setId);
  };

  const notes = preparing
    ? [t(COUNT_IN_NOTE)]
    : timedSetNote({
        kind: rounds ? 'rounds' : timer.mode === 'countup' ? 'countup' : 'countdown',
        restSeconds: where ? resolveRest(where.entry.exercise, restSetting).seconds : 0,
        beepSeconds,
        roundsLeft: where?.roundsLeft ?? 0,
        workedSeconds: reading.workedSeconds,
        targetSeconds: timer.workSeconds,
      }).map((line) => t(line));

  return (
    <TimerPill
      inverted={finalTen}
      label={label}
      remainingFraction={reading.remainingFraction}
      notes={notes}
      clock={
        <PillClock
          value={preparing ? reading.display : formatClock(reading.display)}
          tone={tone}
          variant={preparing ? 'count' : 'clock'}
          breathe={finalTen}
          accessibilityLabel={
            preparing
              ? t('Starting in {seconds} seconds', { seconds: reading.display })
              : timer.mode === 'countup'
                ? t('{clock} held', { clock: formatClock(reading.display) })
                : t('{clock} left', { clock: formatClock(reading.display) })
          }
        />
      }
      controls={
        preparing ? (
          <>
            <PillControl
              tone={tone}
              emphasis="ink"
              onPress={startNow}
              label={t('Start now')}
              accessibilityLabel={t('Start now, skip the get-ready count')}
            />
            <PillControl
              tone={tone}
              onPress={cancel}
              label={t('Cancel')}
              accessibilityLabel={t('Cancel timer without logging')}
            />
          </>
        ) : rounds ? (
          <>
            {timer.mode === 'countdown' ? (
              <PillControl
                tone={tone}
                onPress={() => add(stepSeconds)}
                label={`+${t('{seconds} s', { seconds: stepSeconds })}`}
                accessibilityLabel={t('Add {seconds} seconds', { seconds: stepSeconds })}
              />
            ) : null}
            <PillControl
              tone={tone}
              flex={1.3}
              onPress={stop}
              label={t('End round')}
              accessibilityLabel={t('End the round and log {clock}', {
                clock: formatClock(reading.workedSeconds),
              })}
            />
            <PillControl
              tone={tone}
              flex={1.3}
              emphasis="danger"
              onPress={cancel}
              label={t('Stop rounds')}
              accessibilityLabel={t('Stop rounds without logging this one')}
            />
          </>
        ) : (
          <>
            {timer.mode === 'countdown' ? (
              <PillControl
                tone={tone}
                onPress={() => add(stepSeconds)}
                label={`+${t('{seconds} s', { seconds: stepSeconds })}`}
                accessibilityLabel={t('Add {seconds} seconds', { seconds: stepSeconds })}
              />
            ) : null}
            <PillControl
              tone={tone}
              onPress={stop}
              label={t('Stop')}
              accessibilityLabel={t('Stop and log {clock}', {
                clock: formatClock(reading.workedSeconds),
              })}
            />
            {timer.mode === 'countdown' ? (
              <PillControl
                tone={tone}
                emphasis="gradient"
                onPress={logTarget}
                label={t('Done')}
                accessibilityLabel={t('Done, log {clock}', {
                  clock: formatClock(timer.workSeconds),
                })}
              />
            ) : null}
          </>
        )
      }
      footer={
        preparing || rounds ? null : (
          <SessionButton
            label={t('Cancel set')}
            height={48}
            accessibilityHint={t('Stops the clock without logging')}
            onPress={cancel}
          />
        )
      }
    />
  );
}
