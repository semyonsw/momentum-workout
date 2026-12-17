/**
 * TrainingSettings — the training's three sections of the one Settings page.
 *
 *   Training                    units, both rests, weekly set goals,
 *                               auto-start rest, rep ladder
 *   Timers and sound            timer step, get ready, beeps, sound,
 *                               vibration, screen on, timer alert, test beep
 *   Bodyweight and reminders    the number, its log, the weigh-in reminder
 *
 * Components rather than one screen so the page (`screens/SettingsHomeScreen`)
 * composes them under its own headings, and each still reads and writes
 * `settingsStore` itself.
 *
 * ── 4.1: A NUMBER IS A ROW THAT OPENS ─────────────────────────────────────
 *
 * Every number used to be a `StepperRow` — a value between two glyph-only
 * circles. Now it is a `ListRow` that states the value and ends in ›, and the
 * row opens a `ValueSheet` whose two buttons say what they do (`15 s less`).
 * The words are `lib/settingsDisplay.ts`; the steps and the clamping are still
 * `settingsStore`'s, so a row cannot hand a `NaN` to a deadline. The page is a
 * third of its old height, which is what made the sections fit their new,
 * plainer names. Rejected: a keypad per number (nobody types "135" seconds) —
 * the same call `QuickAdjust` makes on a set row.
 *
 * ── WHY `TEST THE BEEP` IS HERE ───────────────────────────────────────────
 *
 * The count-in has to reach someone who isn't looking at the phone, so its
 * failure is silent: a muted stream, a switch left off. Finding that out at
 * 0:05 of a two-minute plank is too late. One press here proves it first.
 */

import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { ListRow, PrimaryButton, Segmented, SelectChip, TextButton } from './primitives';
import {
  LabelledStepper,
  Note,
  OnOffRow,
  RowDivider,
  SectionHeading,
  SettingsCard,
  ValueSheet,
} from './SettingsKit';
import { TimeWheel } from './TimeWheel';
import { useLanguage, useT, type Translate } from '../hooks/useT';
import { syncWeighInFromSettings } from '../hooks/useWeighInReminder';
import {
  formatClockTime,
  parseClockTime,
  weekdayIndex,
  weekdayLabels,
  weekdayNames,
  type Weekday,
} from '../lib/days';
import { countFinal, countTick, tap } from '../lib/feedback';
import { CLUSTERS, clusterLabel } from '../lib/muscles';
import {
  ensureNotificationPermission,
  notificationsGranted,
  openNotificationSettings,
} from '../lib/notify';
import { LADDER_SETS, describeLadder, ladderForMax } from '../lib/repLadder';
import {
  formatSeconds,
  nextWeeklyTarget,
  stepBodyweightKg,
  stepButtonLabels,
  weeklyTargetsSummary,
} from '../lib/settingsDisplay';
import { formatWeight, unitLabel } from '../lib/units';
import { nextWeighInAt } from '../lib/weighInReminder';
import { useLibrary } from '../state/libraryStore';
import { bumpRestBetweenSets } from '../state/restSync';
import { SETTING_LIMITS, useSettings, type NumericSetting } from '../state/settingsStore';
import type { UnitSystem } from '../types/models';

/** The two unit systems, named in full — translated, so built per render. */
function unitOptions(t: Translate): readonly { value: UnitSystem; label: string }[] {
  return [
    { value: 'metric', label: t('Kilograms (kg)') },
    { value: 'imperial', label: t('Pounds (lb)') },
  ];
}

/** ± on a numeric setting, by its own step, with the tap's tick. */
function useBump() {
  const bumpNumber = useSettings((s) => s.bumpNumber);
  return (key: NumericSetting, direction: 1 | -1) => {
    tap();
    bumpNumber(key, SETTING_LIMITS[key].step * direction);
  };
}

/** Which duration sheet is open — the setting's own key. */
type DurationKey = NumericSetting;

/** Copy for each duration's row and sheet. `zero` is what 0 is called. */
const DURATIONS: Record<DurationKey, { label: string; zero: string; hint?: string }> = {
  restSecondsBetweenSets: {
    label: 'Rest between sets',
    zero: 'No rest',
    hint: 'Every set of every exercise. Setting it clears any exercise you have given a rest of its own.',
  },
  restSecondsBetweenExercises: { label: 'Rest between exercises', zero: 'No rest' },
  adjustStepSeconds: {
    label: 'Timer buttons add or remove',
    zero: 'Off',
    hint: 'The +15 s and −15 s on the rest and set timers.',
  },
  prepareSeconds: {
    label: 'Get-ready countdown',
    zero: 'Straight to work',
    hint: 'Counted in before a plank or a hang starts.',
  },
  beepSeconds: {
    label: 'Beep for the last',
    zero: 'Silent',
    hint: 'Every countdown: rest, get ready, and a timed set.',
  },
};

/** A duration's value row. */
function DurationRow({ setting, onOpen }: { setting: DurationKey; onOpen: () => void }) {
  const t = useT();
  const value = useSettings((s) => s[setting]);
  const copy = DURATIONS[setting];
  return (
    <ListRow
      label={t(copy.label)}
      value={formatSeconds(value, t, copy.zero)}
      onPress={() => {
        tap();
        onOpen();
      }}
    />
  );
}

/** The sheet a duration row opens: the value and two worded buttons. */
function DurationSheet({ setting, onDismiss }: { setting: DurationKey; onDismiss: () => void }) {
  const t = useT();
  const value = useSettings((s) => s[setting]);
  const bump = useBump();
  const copy = DURATIONS[setting];
  const { step, min, max } = SETTING_LIMITS[setting];
  const labels = stepButtonLabels(step, t);
  const press = (direction: 1 | -1) => {
    /*
     * The between-sets rest does NOT go through `bump`: it is the one setting
     * that reaches outside this store — every exercise with a rest of its own
     * goes back to following it, in a running workout too (`state/restSync.ts`).
     */
    if (setting === 'restSecondsBetweenSets') {
      tap();
      bumpRestBetweenSets(step * direction);
      return;
    }
    bump(setting, direction);
  };
  return (
    <ValueSheet title={t(copy.label)} onDismiss={onDismiss}>
      <LabelledStepper
        label={t(copy.label)}
        value={formatSeconds(value, t, copy.zero)}
        lessLabel={labels.less}
        moreLabel={labels.more}
        onLess={() => (value > min ? press(-1) : undefined)}
        onMore={() => (value < max ? press(1) : undefined)}
      />
      {copy.hint ? <Note inset={false}>{t(copy.hint)}</Note> : null}
    </ValueSheet>
  );
}

/* ------------------------------------------------------------------ */

/** TRAINING — units, the rests, the weekly goals, auto-start, the ladder. */
export function TrainingSection() {
  const t = useT();
  const settings = useSettings();
  const [open, setOpen] = useState<DurationKey | 'weekly' | null>(null);
  /**
   * The bulk half of the rep-ladder switch. The flag lives in Settings, the
   * ladders on the exercises, and this row keeps the two in step — see
   * `libraryStore.setLadderOnAllExercises` for what it will and will not touch.
   */
  const setLadderOnAllExercises = useLibrary((s) => s.setLadderOnAllExercises);

  return (
    <>
      <SectionHeading first>{t('Training')}</SectionHeading>
      <SettingsCard>
        <View className="px-lg py-md" style={{ gap: 8 }}>
          <Text className="text-meta text-ink-muted">{t('Weight units')}</Text>
          <Segmented
            options={unitOptions(t)}
            value={settings.unitSystem}
            onChange={settings.setUnitSystem}
            accessibilityLabel={t('Weight units')}
          />
        </View>
        <RowDivider />
        <DurationRow
          setting="restSecondsBetweenSets"
          onOpen={() => setOpen('restSecondsBetweenSets')}
        />
        <RowDivider />
        <DurationRow
          setting="restSecondsBetweenExercises"
          onOpen={() => setOpen('restSecondsBetweenExercises')}
        />
        <RowDivider />
        <ListRow
          label={t('Weekly sets goal per muscle')}
          value={weeklyTargetsSummary(settings.weeklySetTargets, CLUSTERS.length, t)}
          onPress={() => {
            tap();
            setOpen('weekly');
          }}
        />
        <RowDivider />
        <OnOffRow
          label={t('Start rest timer automatically')}
          hint={t('Off: rest only runs when you start it')}
          value={settings.autoStartRest}
          onChange={(v) => settings.setFlag('autoStartRest', v)}
        />
        <RowDivider />
        <OnOffRow
          label={t('Make every exercise a rep ladder')}
          hint={t('One max, {sets} sets — {ladder} at a max of 12', {
            sets: LADDER_SETS,
            ladder: describeLadder(ladderForMax(12, LADDER_SETS)),
          })}
          value={settings.ladderAllExercises}
          onChange={(v) => {
            settings.setFlag('ladderAllExercises', v);
            setLadderOnAllExercises(v);
          }}
        />
      </SettingsCard>
      <Note>
        {settings.ladderAllExercises
          ? t(
              'Every rep-counted exercise runs a ladder, and new ones start with it on. Switching this off takes back only the ladders it added — a max you set yourself, and any ladder that has earned a rep, stay as they are.',
            )
          : t(
              'Units are for display only: every set is stored in kilograms, so switching never changes what your history says you lifted.',
            )}
      </Note>

      {open === 'weekly' ? <WeeklyTargetsSheet onDismiss={() => setOpen(null)} /> : null}
      {open != null && open !== 'weekly' ? (
        <DurationSheet setting={open} onDismiss={() => setOpen(null)} />
      ) : null}
    </>
  );
}

/**
 * WEEKLY SETS PER MUSCLE GROUP — targets, every one optional. `lib/balance.ts`
 * counts sets per cluster and refuses to score them; a target YOU chose is a
 * fact about your plan, so where one exists the history's row reads `14 / 16`.
 * Nothing turns red, and going over is not an error.
 */
function WeeklyTargetsSheet({ onDismiss }: { onDismiss: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const targets = useSettings((s) => s.weeklySetTargets);
  const setWeeklyTarget = useSettings((s) => s.setWeeklyTarget);
  return (
    <ValueSheet title={t('Weekly sets goal per muscle')} onDismiss={onDismiss}>
      {CLUSTERS.map((cluster, index) => {
        const target = targets[cluster];
        return (
          <View key={cluster} className={index > 0 ? 'border-t border-t-hairline' : ''}>
            <LabelledStepper
              label={clusterLabel(cluster, lang)}
              value={target == null ? t('No goal') : t('{count} sets', { count: target })}
              lessLabel={target === 0 ? t('Clear goal') : t('1 fewer')}
              moreLabel={target == null ? t('Set a goal') : t('1 more')}
              onLess={() => {
                tap();
                setWeeklyTarget(cluster, nextWeeklyTarget(target, -1));
              }}
              onMore={() => {
                tap();
                setWeeklyTarget(cluster, nextWeeklyTarget(target, 1));
              }}
            />
          </View>
        );
      })}
      <Note inset={false}>
        {t(
          'Optional. Set one and the training history compares this window against it; with no goal the counts stay counts.',
        )}
      </Note>
    </ValueSheet>
  );
}

/* ------------------------------------------------------------------ */

/**
 * TIMERS AND SOUND — how a countdown reaches somebody who is not looking at
 * the phone.
 */
export function TimersSoundSection() {
  const t = useT();
  const settings = useSettings();
  const [open, setOpen] = useState<DurationKey | null>(null);
  return (
    <>
      <SectionHeading>{t('Timers and sound')}</SectionHeading>
      <SettingsCard>
        <DurationRow setting="adjustStepSeconds" onOpen={() => setOpen('adjustStepSeconds')} />
        <RowDivider />
        <DurationRow setting="prepareSeconds" onOpen={() => setOpen('prepareSeconds')} />
        <RowDivider />
        <DurationRow setting="beepSeconds" onOpen={() => setOpen('beepSeconds')} />
        <RowDivider />
        <OnOffRow
          label={t('Sound')}
          value={settings.soundEnabled}
          onChange={(v) => settings.setFlag('soundEnabled', v)}
        />
        <RowDivider />
        <OnOffRow
          label={t('Vibration')}
          value={settings.hapticsEnabled}
          onChange={(v) => settings.setFlag('hapticsEnabled', v)}
        />
        <RowDivider />
        <OnOffRow
          label={t('Keep the screen on')}
          hint={t('While a timer is running')}
          value={settings.keepAwakeEnabled}
          onChange={(v) => settings.setFlag('keepAwakeEnabled', v)}
        />
        <RowDivider />
        <OnOffRow
          label={t('Notify me when a timer ends')}
          hint={t(
            "How the beep reaches you when the app isn't open — a tick 5 s out, then the tone",
          )}
          value={settings.notifyOnTimerEnd}
          onChange={(v) => {
            settings.setFlag('notifyOnTimerEnd', v);
            if (v) void ensureNotificationPermission();
          }}
        />
        <RowDivider />
        <TestBeep />
      </SettingsCard>
      {open ? <DurationSheet setting={open} onDismiss={() => setOpen(null)} /> : null}
    </>
  );
}

/**
 * Plays the two tones a real countdown uses — three ticks, then the long one —
 * from timeouts, because there is no countdown to attach to. The pending tones
 * are cleared on unmount, so leaving mid-sequence takes them with it.
 */
function TestBeep() {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );

  const play = () => {
    if (playing) return;
    setPlaying(true);
    countTick();
    timers.current = [
      setTimeout(() => countTick(), 700),
      setTimeout(() => countTick(), 1400),
      setTimeout(() => {
        countFinal();
        setPlaying(false);
      }, 2100),
    ];
  };

  return (
    <View className="px-lg py-md">
      <PrimaryButton
        variant="secondary"
        label={playing ? t('Counting… 3 · 2 · 1 · go') : t('Test the beep (3 · 2 · 1 · go)')}
        onPress={play}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * BODYWEIGHT AND REMINDERS — the number, the log behind it, and the reminder to
 * weigh in.
 *
 * The number is what makes bodyweight and assisted work COUNTABLE: a +40 kg dip
 * moves a body plus forty, and without it the app leaves such sets out of
 * session volume rather than print one that undercounts.
 */
export function BodyweightSection({ onOpenBody }: { onOpenBody: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const settings = useSettings();
  const latest = useSettings((s) => s.bodyweightLog[0]);
  const [editing, setEditing] = useState(false);
  const unit = unitLabel(settings.unitSystem, lang);
  const value =
    settings.bodyweightKg == null
      ? t('Not set')
      : `${formatWeight(settings.bodyweightKg, settings.unitSystem)} ${unit}`;
  const step = settings.unitSystem === 'imperial' ? 5 : 2;

  return (
    <>
      <SectionHeading>{t('Bodyweight and reminders')}</SectionHeading>
      <SettingsCard>
        <ListRow
          label={t('Bodyweight')}
          meta={t('What makes push-ups, dips and assisted work countable')}
          value={value}
          onPress={() => {
            tap();
            setEditing(true);
          }}
        />
        <RowDivider />
        <ListRow
          label={t('Bodyweight log')}
          meta={t('History and chart')}
          value={
            latest
              ? `${formatWeight(latest.kg, settings.unitSystem)} ${unit}`
              : t('Nothing logged yet')
          }
          onPress={onOpenBody}
        />
        <RowDivider />
        <WeighInReminder />
      </SettingsCard>
      <Note>
        {settings.bodyweightKg == null
          ? t(
              'Until your bodyweight is set, a session of push-ups or dips reports no volume — the app will not guess what your body weighs.',
            )
          : t('Read only when working out session volume.')}
      </Note>

      {editing ? (
        <ValueSheet title={t('Bodyweight')} onDismiss={() => setEditing(false)}>
          <LabelledStepper
            label={t('Bodyweight')}
            value={value}
            lessLabel={t('{amount} less', { amount: `${step} ${unit}` })}
            moreLabel={t('{amount} more', { amount: `${step} ${unit}` })}
            onLess={() => {
              tap();
              settings.setBodyweightKg(
                stepBodyweightKg(settings.bodyweightKg, settings.unitSystem, -1),
              );
            }}
            onMore={() => {
              tap();
              settings.setBodyweightKg(
                stepBodyweightKg(settings.bodyweightKg, settings.unitSystem, 1),
              );
            }}
          />
          {settings.bodyweightKg != null ? (
            <TextButton
              label={t('Clear my bodyweight')}
              onPress={() => {
                tap();
                settings.setBodyweightKg(undefined);
              }}
            />
          ) : null}
        </ValueSheet>
      ) : null}
    </>
  );
}

/**
 * "Remind me to weigh in" — a switch, the days, the time, and when it fires
 * next. The decisions are `lib/weighInReminder.ts`; `hooks/useWeighInReminder`
 * arms them.
 *
 * It is ON by default, so "everything looks right and nothing arrives" is the
 * default state on a phone that refused notifications at install. This says so
 * where the switch is, with the one button that can fix it. The days and the
 * time fold away while it is off: a picker under an off switch does nothing.
 */
function WeighInReminder() {
  const t = useT();
  const lang = useLanguage();
  const enabled = useSettings((s) => s.weighInReminderEnabled);
  const days = useSettings((s) => s.weighInReminderDays);
  const time = useSettings((s) => s.weighInReminderTime);
  const setEnabled = useSettings((s) => s.setWeighInReminderEnabled);
  const toggleDay = useSettings((s) => s.toggleWeighInReminderDay);
  const setTime = useSettings((s) => s.setWeighInReminderTime);
  const [picking, setPicking] = useState(false);

  /** Null while it is still being asked. Nothing is said until there is an answer. */
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void notificationsGranted().then((ok) => {
      if (alive) setGranted(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  /** A fresh grant arms the alerts now, rather than at the next foreground. */
  const allowed = (state: 'granted' | 'denied' | 'blocked') => {
    setGranted(state === 'granted');
    if (state === 'granted') void syncWeighInFromSettings(true);
    return state;
  };

  const at = parseClockTime(time) ?? { hour: 6, minute: 0 };
  const next = granted ? nextWeighInAt(new Date(), { enabled, days, time }) : null;

  return (
    <>
      <OnOffRow
        label={t('Remind me to weigh in')}
        hint={
          next
            ? t('Next: {day} at {time}', {
                day: weekdayNames(lang)[weekdayIndex(next)],
                time: formatClockTime(next.getHours(), next.getMinutes()),
              })
            : t('A notification at the time you set, on the days you picked.')
        }
        value={enabled}
        onChange={(on) => {
          setEnabled(on);
          // Asked HERE, at the switch — the one moment the user knows why.
          if (on) void ensureNotificationPermission().then(allowed);
        }}
      />

      {enabled ? (
        <>
          <RowDivider />
          <View className="px-lg pt-md" style={{ gap: 8 }}>
            <Text className="text-meta text-ink-muted">{t('On which days')}</Text>
            <View className="flex-row flex-wrap">
              {weekdayLabels(lang).map((label, index) => {
                const weekday = index as Weekday;
                return (
                  <SelectChip
                    key={label + index}
                    label={label}
                    selected={days.includes(weekday)}
                    onPress={() => {
                      tap();
                      toggleDay(weekday);
                    }}
                  />
                );
              })}
            </View>
          </View>
          <RowDivider />
          <ListRow
            label={t('At what time')}
            value={formatClockTime(at.hour, at.minute)}
            onPress={() => {
              tap();
              setPicking(true);
            }}
          />
        </>
      ) : null}

      {enabled && granted === false ? (
        <View className="px-lg pb-md">
          <Text className="text-meta text-ink-muted">
            {t('Notifications are switched off for this app, so nothing will arrive.')}
          </Text>
          <TextButton
            label={t('Allow notifications')}
            tone="green"
            onPress={() => {
              void ensureNotificationPermission()
                .then(allowed)
                .then((state) => {
                  if (state !== 'granted') void openNotificationSettings();
                });
            }}
          />
        </View>
      ) : null}

      {picking ? (
        <ValueSheet title={t('At what time')} onDismiss={() => setPicking(false)}>
          <TimeWheel hour={at.hour} minute={at.minute} onChange={setTime} />
        </ValueSheet>
      ) : null}
    </>
  );
}
