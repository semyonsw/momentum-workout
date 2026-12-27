/**
 * BodyScreen — body weight: where it is, where it went, today's reading (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                                       │
 *   │ Body weight                                  │
 *   │ ╭ Now                                      ╮ │
 *   │ │ 77.2 kg                                  │ │
 *   │ │ Down 2.2 kg in 12 weeks · last weighed   │ │
 *   │ │ Mon 14 Dec                               │ │
 *   │ ╰ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~●  ╯ │
 *   │ Today's weight (kg)                          │
 *   │ ( − 0.1 ) ╭     77.2 kg     ╮ ( + 0.1 )      │  ← the well: tap to type
 *   │ ╭ Weigh-in reminder              ( ✓ On ) ╮  │
 *   │ ╰ Every day at 06:00                       ╯ │
 *   │ ╭═══════════════ Log weight ═══════════════╮ │  ← pinned, the one action
 *   └──────────────────────────────────────────────┘
 *
 * The value is a labelled well that opens the keypad, "− 0.1" / "+ 0.1" nudge it
 * by the fine step (the step is printed ON the button — 4.1's rule that a button
 * says what it does), and the pinned `Log weight` records it. Every write is
 * `setBodyweightKg`, the same one the settings row uses, which updates the number
 * volume reads AND the dated log together — one value with one history. The
 * decisions (where it starts, the step, the clamp) are `lib/weighIn.ts`.
 *
 * 4.1 ADDED THE CHART AND THE REMINDER ROW. The chart was rejected in 4.0 ("this
 * screen is where a reading goes in"); the family design puts "Now" and its line
 * first because the reading you are about to type is read against it. Twelve
 * weeks, the Progress screen's middle period, with no range switch — studying it
 * longer is Progress's job. The reminder row is the same setting as Training
 * settings' (`weighInReminderEnabled`), shown as On/Off text on a pill, so the
 * person who came here from a 06:00 notification can turn it off where it rang.
 * Days and time stay in Training settings: one place to edit them.
 *
 * ── OPENED FROM THE WEIGH-IN REMINDER (4.0) ──────────────────────────────
 *
 *   TIME TO WEIGH IN
 *   [ the card above, the well on the last reading ]
 *   ╭──────── Remind me tomorrow at 06:00 ────────╮
 *                       Skip
 *
 * A tap on "Time to weigh in" lands here (`AppShell`, `fromReminder`), and the
 * screen becomes a question with three answers, every one of which LEAVES: log
 * a weight, skip this one, or ask again tomorrow at the reminder's own time.
 * Staying on a log screen after answering is a screen the user then has to
 * dismiss by hand, at six in the morning. The keypad is NOT opened for them —
 * it would cover the other two answers — but the well already holds the last
 * reading, so a scale that agrees is one tap on the pinned `Log weight`. When "tomorrow"
 * is, is `lib/weighInReminder.ts`.
 */

import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { BubblePressable } from '../components/bubbles';
import { pressedStyle } from '../components/motion';
import { NumberSheet } from '../components/NumberSheet';
import { PrimaryButton, TextButton, ValueWell } from '../components/primitives';
import { TrendChart } from '../components/TrendChart';
import { useLanguage, useT } from '../hooks/useT';
import { useToday } from '../hooks/useToday';
import { syncWeighInFromSettings } from '../hooks/useWeighInReminder';
import {
  dismissWeighInAlerts,
  ensureNotificationPermission,
  scheduleWeighInSnooze,
} from '../lib/notify';
import { weighInCopy, weighInSnoozeAt } from '../lib/weighInReminder';
import { tap } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { formatRowDate } from '../lib/historyWeeks';
import { periodWindow, pointsIn } from '../lib/progressPeriods';
import { formatWeight, kgToLb, unitLabel, weightSteps } from '../lib/units';
import { bodyweightSeries, type BodyweightEntry } from '../lib/bodyweightLog';
import { useSettings } from '../state/settingsStore';
import { nudgeWeighIn, weighInDisplay, weighInFromDisplay, weighInStart } from '../lib/weighIn';
import type { UnitSystem } from '../types/models';
import { card, chip, ctaSlot, onFill, palette, radius } from '../theme/tokens';

export function BodyScreen({
  onBack,
  fromReminder = false,
  onDone,
}: {
  onBack: () => void;
  /** Opened by a tap on the weigh-in reminder — see the header. */
  fromReminder?: boolean;
  /** Leave after the reminder was answered, with what to say on the way out. */
  onDone?: (toast?: string) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const insets = useSafeAreaInsets();
  const reminderTime = useSettings((s) => s.weighInReminderTime);
  const unitSystem = useSettings((s) => s.unitSystem);
  const bodyweightLog = useSettings((s) => s.bodyweightLog);
  const bodyweightKg = useSettings((s) => s.bodyweightKg);
  const setBodyweightKg = useSettings((s) => s.setBodyweightKg);
  /** The weight well's value — a draft until `Log weight`. See `WeightInput`. */
  const [weightDraft, setWeightDraft] = useState(() => weighInStart(bodyweightLog, bodyweightKg));
  const [typingWeight, setTypingWeight] = useState(false);
  const logWeight = (kg: number) => {
    tap();
    setWeightDraft(kg);
    setBodyweightKg(kg);
    if (fromReminder) answer();
  };
  /** The reminder has its answer: clear it from the shade and go. */
  const answer = (toast?: string) => {
    void dismissWeighInAlerts();
    (onDone ?? onBack)(toast);
  };
  const skip = () => {
    tap();
    answer();
  };
  const snooze = () => {
    tap();
    void scheduleWeighInSnooze(weighInSnoozeAt(new Date(), reminderTime), lang);
    answer(t('I’ll remind you tomorrow at {time}', { time: reminderTime }));
  };

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader
        kicker={t('Body')}
        title={fromReminder ? weighInCopy(lang).title : t('Body weight')}
        subtitle={fromReminder ? weighInCopy(lang).body : undefined}
        onBack={fromReminder ? skip : onBack}
      />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: ctaSlot.height + ctaSlot.bottomPushed + insets.bottom + 32,
          gap: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <NowCard log={bodyweightLog} unitSystem={unitSystem} />
        <WeightInput
          unitSystem={unitSystem}
          draft={weightDraft}
          onDraft={setWeightDraft}
          onType={() => setTypingWeight(true)}
        />
        {fromReminder ? (
          <View>
            <PrimaryButton
              variant="ghost"
              label={t('Remind me tomorrow at {time}', { time: reminderTime })}
              onPress={snooze}
            />
            <TextButton label={t('Skip')} onPress={skip} />
          </View>
        ) : (
          <ReminderRow />
        )}
      </ScrollView>

      {/* The one primary action, pinned in the family's slot. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: ctaSlot.side,
          right: ctaSlot.side,
          bottom: ctaSlot.bottomPushed + insets.bottom,
        }}
      >
        <PrimaryButton label={t('Log weight')} onPress={() => logWeight(weightDraft)} />
      </View>

      {typingWeight ? (
        <NumberSheet
          title={t('Today’s weight')}
          initial={weighInDisplay(weightDraft, unitSystem)}
          decimal
          confirmLabel={t('Log weight')}
          onConfirm={(value) => {
            setTypingWeight(false);
            logWeight(weighInFromDisplay(value, unitSystem));
          }}
          onCancel={() => setTypingWeight(false)}
        />
      ) : null}
    </View>
  );
}

/** Twelve weeks: the line and the change the card states. */
const NOW_PERIOD = 'w12' as const;

/** "Now 77.2 kg", the change over twelve weeks, when it was last read, the line. */
function NowCard({ log, unitSystem }: { log: readonly BodyweightEntry[]; unitSystem: UnitSystem }) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const unit = unitLabel(unitSystem, lang);
  const toUnit = (kg: number) => (unitSystem === 'imperial' ? kgToLb(kg) : kg);
  const latest = log[0];
  const window = periodWindow(NOW_PERIOD, today);
  const all = bodyweightSeries(log);
  const recent = pointsIn(all, window.from, window.to);
  /* Fewer than two readings in twelve weeks: the whole log is the line. */
  const points = recent.length >= 2 ? recent : all;

  let change: string | null = null;
  if (points.length >= 2) {
    const delta =
      Math.round((toUnit(points[points.length - 1].value) - toUnit(points[0].value)) * 10) / 10;
    const span =
      points === recent
        ? t('in 12 weeks')
        : t('since {date}', { date: formatRowDate(points[0].at, today) });
    change =
      delta === 0
        ? t('Level {span}', { span })
        : t(delta > 0 ? 'Up {amount} {span}' : 'Down {amount} {span}', {
            amount: `${Math.abs(delta).toFixed(1)} ${unit}`,
            span,
          });
  }
  const meta = latest
    ? [change, t('last weighed {day}', { day: formatRowDate(latest.at) })]
        .filter(Boolean)
        .join(' · ')
    : t('Nothing logged yet');

  return (
    <View
      style={{
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 13, color: palette.inkMuted }}
      >
        {t('Now')}
      </Text>
      {latest ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...numFont(700), fontSize: 30, color: palette.ink }}
        >
          {`${formatWeight(latest.kg, unitSystem)} ${unit}`}
        </Text>
      ) : null}
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(400), fontSize: 14, color: palette.inkSecondary, marginTop: 2 }}
      >
        {meta}
      </Text>
      {points.length >= 2 ? (
        <View className="mt-md">
          <TrendChart
            points={points}
            formatValue={(kg) => (Math.round(toUnit(kg) * 10) / 10).toString()}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Today's weight: a visible label, the value as a well, the step on each side.
 *
 * The well holds a DRAFT until `Log weight` — nudging past 81.5 on the way to
 * 80.5 should not record 81 and 81.5 as weigh-ins. The keypad is the exception:
 * a typed number is a reading somebody just read off a scale, so its sheet's
 * button is `Log weight` itself rather than a Save that then needs a second tap.
 */
function WeightInput({
  unitSystem,
  draft,
  onDraft,
  onType,
}: {
  unitSystem: UnitSystem;
  draft: number;
  onDraft: (update: (kg: number) => number) => void;
  /** The well: open the keypad (the sheet is the screen's, drawn over everything). */
  onType: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const weightUnit = unitLabel(unitSystem, lang);
  const step = String(weightSteps(unitSystem).fine);
  const label = t('Today’s weight ({unit})', { unit: weightUnit });

  return (
    <View>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 14, color: palette.inkSecondary }}
      >
        {label}
      </Text>
      <View className="mt-sm flex-row items-center" style={{ gap: 8 }}>
        <StepButton
          label={`− ${step}`}
          spoken={t('Down {step} {unit}', { step, unit: weightUnit })}
          onPress={() => onDraft((kg) => nudgeWeighIn(kg, -1, unitSystem))}
        />
        <ValueWell
          onPress={onType}
          accessibilityLabel={`${label}, ${formatWeight(draft, unitSystem)} ${weightUnit}`}
          accessibilityHint={t('Opens the keypad')}
          style={{ height: 60 }}
        >
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...numFont(700), fontSize: 24, color: palette.ink }}
          >
            {formatWeight(draft, unitSystem)}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="ml-[3px] text-label text-ink-muted">
            {weightUnit}
          </Text>
        </ValueWell>
        <StepButton
          label={`+ ${step}`}
          spoken={t('Up {step} {unit}', { step, unit: weightUnit })}
          onPress={() => onDraft((kg) => nudgeWeighIn(kg, 1, unitSystem))}
        />
      </View>
    </View>
  );
}

/** "− 0.1" / "+ 0.1" — a nudge that says its own size. */
function StepButton({
  label,
  spoken,
  onPress,
}: {
  label: string;
  spoken: string;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={() => {
        tap();
        onPress();
      }}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={(state) => [
        pressedStyle(state),
        {
          height: 60,
          minWidth: 72,
          paddingHorizontal: 12,
          borderRadius: 30,
          backgroundColor: chip,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...numFont(600), fontSize: 16, color: palette.ink }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * The weigh-in reminder, On or Off in words on a pill (selected = fill + ✓). The
 * permission is asked at the switch, as in Training settings — the one moment
 * the user knows why — and a fresh grant arms the alert now.
 */
function ReminderRow() {
  const t = useT();
  const enabled = useSettings((s) => s.weighInReminderEnabled);
  const days = useSettings((s) => s.weighInReminderDays);
  const time = useSettings((s) => s.weighInReminderTime);
  const setEnabled = useSettings((s) => s.setWeighInReminderEnabled);
  const when =
    days.length === 7
      ? t('Every day at {time}', { time })
      : days.length === 1
        ? t('1 day a week at {time}', { time })
        : t('{count} days a week at {time}', { count: days.length, time });
  const meta = `${when} · ${t('days and time in Training settings')}`;

  const toggle = () => {
    tap();
    const on = !enabled;
    setEnabled(on);
    if (on) {
      void ensureNotificationPermission().then((state) => {
        if (state === 'granted') void syncWeighInFromSettings(true);
      });
    }
  };

  return (
    <View
      className="flex-row items-center"
      style={{
        gap: 12,
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(500), fontSize: 15, color: palette.ink }}
        >
          {t('Weigh-in reminder')}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
        >
          {meta}
        </Text>
      </View>
      <BubblePressable
        onPress={toggle}
        radius="pill"
        accessibilityRole="switch"
        accessibilityState={{ checked: enabled }}
        accessibilityLabel={t('Weigh-in reminder')}
        style={(state) => [
          pressedStyle(state),
          {
            height: 44,
            minWidth: 72,
            paddingHorizontal: 14,
            borderRadius: 22,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: enabled ? palette.ink : chip,
          },
        ]}
      >
        {enabled ? <Icon name="check" size={14} color={onFill} /> : null}
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(600), fontSize: 14, color: enabled ? onFill : palette.inkSecondary }}
        >
          {enabled ? t('On') : t('Off')}
        </Text>
      </BubblePressable>
    </View>
  );
}
