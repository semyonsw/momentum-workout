/**
 * CalendarScreen — which days you trained, one month at a time (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ History                                      │
 *   │ [ Log | ✓ Calendar | Progress ]              │
 *   │ ╭ This month 9 workouts · Days trained 104 ╮ │
 *   │ December 2026                 [ ‹ November ] │
 *   │ Mon Tue Wed Thu Fri Sat Sun                  │
 *   │      1✓  2   3✓ …  14●  15  (16)             │  ← trained: filled + ✓
 *   │ ✓ Trained  ◯ Today  ● Selected               │  ← the legend, in words
 *   │ Monday 14 December                           │
 *   │ ╭ Push day A [2 records]                 › ╮ │
 *   │ │ 17:05 · 58 min · 18 sets · 6 420 kg      │ │
 *   │ ╰ Bench press, Incline dumbbell press…     ╯ │
 *   └──────────────────────────────────────────────┘
 *
 * The question this view answers is "how often am I actually going" — sixteen
 * rows of dates is not a shape; a grid with holes in it is.
 *
 * ── ONE MONTH, LABELLED STEPS ──────────────────────────────────────────────
 *
 * `lib/historyCalendar.ts` has why the 4.0 scroll of every month became one
 * month with "‹ November" / "January ›" buttons, and why the month opens on its
 * latest trained day. Every month from the first trained one to this one is
 * reachable, empty ones included: the gaps are still the point.
 *
 * ── TRAINED IS FILLED AND TICKED ───────────────────────────────────────────
 *
 * A trained day is a green disc with a ✓ under its numeral; today is an ink
 * ring; the selected day is an ink fill. Three looks for three facts, none of
 * them colour alone, and the legend under the grid says which is which in words.
 * Two workouts in a day still get one mark: the question is whether you trained,
 * and the count is in the strip and on the day's cards.
 *
 * ── A DAY OPENS ITS WORKOUT ────────────────────────────────────────────────
 *
 * Tapping a trained day selects it and shows its workouts as cards under the
 * grid — name, records, time, length, sets, volume, the exercises — each ending
 * in ›. The card hands the id to the shell, which opens it in the Log the way a
 * tap on Home's recent rows does (`focusWorkoutId`). A card first rather than
 * jumping straight to the Log, because a calendar is read by scanning and a
 * mis-tapped square should not throw the reader out of it.
 *
 * Still no streak (`lib/calendar.ts`): the strip states counts, not a run to keep.
 */

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { MonthButton } from '../components/DayPicker';
import { RecordBadge, StatStrip } from '../components/HistoryBits';
import { Icon } from '../components/Icon';
import { BubblePressable } from '../components/bubbles';
import { pressedStyle } from '../components/motion';
import { ScreenHeader } from '../components/ScreenHeader';
import { monthGrid, workoutsByDay, type CalendarCell } from '../lib/calendar';
import type { CompletedWorkout } from '../lib/completedWorkout';
import { bodyweightAt } from '../lib/bodyweightLog';
import { formatMonth, weekdayLabels } from '../lib/days';
import { tap } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import {
  calendarSummary,
  canStep,
  firstMonth,
  formatDayHeading,
  latestTrainedDay,
  monthButtonLabel,
  monthOf,
  shiftMonth,
  type MonthCursor,
} from '../lib/historyCalendar';
import { recordsBySession, recordsLabel } from '../lib/historyWeeks';
import { workoutsOnDay } from '../lib/pastWorkout';
import { formatVolumeKg } from '../lib/units';
import { formatTimeOfDay } from '../lib/workoutEdit';
import { useToday } from '../hooks/useToday';
import { useT } from '../hooks/useT';
import { useSettings } from '../state/settingsStore';
import { card, onFill, palette, radius } from '../theme/tokens';
import type { ID } from '../types/models';

interface CalendarScreenProps {
  workouts: CompletedWorkout[];
  /** The `Log | Calendar | Progress` switch, owned by the tab. */
  toolbar?: ReactNode;
  /** The scroll's foot: clear of the nav, since this is a root (4.0). */
  footInset?: number;
  /** A day's workout card: show that workout in the Log. */
  onOpenWorkout?: (workoutId: ID) => void;
}

export function CalendarScreen({
  workouts,
  toolbar,
  footInset = 40,
  onOpenWorkout,
}: CalendarScreenProps) {
  const t = useT();
  const today = useToday();
  const bodyweightLog = useSettings((s) => s.bodyweightLog);

  const last = monthOf(today);
  const first = useMemo(() => firstMonth(workouts, today), [today, workouts]);
  const [cursor, setCursor] = useState<MonthCursor>(last);
  /** The picked day, `YYYY-MM-DD`; `undefined` = the month's own default. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined);

  const byDay = useMemo(() => workoutsByDay(workouts), [workouts]);
  const month = useMemo(
    () => monthGrid(cursor.year, cursor.month, byDay),
    [byDay, cursor.month, cursor.year],
  );
  const summary = useMemo(() => calendarSummary(workouts, today), [today, workouts]);
  const records = useMemo(
    () => recordsBySession(workouts, (at) => bodyweightAt(bodyweightLog, at)),
    [bodyweightLog, workouts],
  );
  const selected = picked === undefined ? latestTrainedDay(workouts, cursor, today) : picked;

  const step = (delta: number) => {
    tap();
    setCursor((current) => shiftMonth(current, delta));
    setPicked(undefined);
  };
  const onPick = useCallback((day: string) => {
    tap();
    setPicked((current) => (current === day ? null : day));
  }, []);

  const before = shiftMonth(cursor, -1);
  const after = shiftMonth(cursor, 1);

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader kicker={t('History')} bordered={false}>
        {toolbar}
      </ScreenHeader>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: footInset }}
        showsVerticalScrollIndicator={false}
      >
        <StatStrip
          stats={[
            {
              label: t('This month'),
              value:
                summary.thisMonth === 1
                  ? t('1 workout')
                  : t('{count} workouts', { count: summary.thisMonth }),
            },
            {
              label: t('Days trained'),
              value: t('{count} all time', { count: summary.daysTrained }),
            },
          ]}
        />

        <View className="mt-lg flex-row items-center justify-between" style={{ gap: 8 }}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(600), fontSize: 17, color: palette.ink, flexShrink: 1 }}
          >
            {formatMonth(cursor.year, cursor.month)}
          </Text>
          <View className="flex-row" style={{ gap: 8 }}>
            {canStep(cursor, -1, first, last) ? (
              <MonthButton
                label={monthButtonLabel(before, cursor)}
                direction="back"
                onPress={() => step(-1)}
                accessibilityLabel={t('Show {month}', {
                  month: formatMonth(before.year, before.month),
                })}
              />
            ) : null}
            {canStep(cursor, 1, first, last) ? (
              <MonthButton
                label={monthButtonLabel(after, cursor)}
                direction="forward"
                onPress={() => step(1)}
                accessibilityLabel={t('Show {month}', {
                  month: formatMonth(after.year, after.month),
                })}
              />
            ) : null}
          </View>
        </View>

        <View className="mt-md flex-row">
          {weekdayLabels().map((label) => (
            <Text
              key={label}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 12.5, color: palette.inkMuted }}
              className="flex-1 text-center"
            >
              {label}
            </Text>
          ))}
        </View>
        <View className="mt-xs">
          {month.weeks.map((week, weekIndex) => (
            <View key={weekIndex} className="flex-row">
              {week.map((cell, dayIndex) => (
                <Day
                  key={`${weekIndex}-${dayIndex}`}
                  cell={cell}
                  isToday={cell.date === today}
                  future={cell.date != null && cell.date > today}
                  selected={cell.date != null && cell.date === selected}
                  onPick={onPick}
                />
              ))}
              {/* The last week is SHORT, not padded: a pad would draw squares for
                  days that are not in the month. */}
              {week.length < 7
                ? Array.from({ length: 7 - week.length }, (_, i) => (
                    <View key={`pad-${i}`} className="flex-1" />
                  ))
                : null}
            </View>
          ))}
        </View>
        <Legend />

        {selected ? (
          <DayCards
            day={selected}
            workouts={workoutsOnDay(workouts, selected)}
            records={records}
            onOpen={onOpenWorkout}
          />
        ) : workouts.length === 0 ? (
          <Text maxFontSizeMultiplier={1.3} className="mt-xl text-label text-ink-muted">
            {t('Finish a workout and the days you trained appear here.')}
          </Text>
        ) : month.total === 0 ? (
          <Text maxFontSizeMultiplier={1.3} className="mt-xl text-label text-ink-muted">
            {t('No workouts this month.')}
          </Text>
        ) : (
          <Text maxFontSizeMultiplier={1.3} className="mt-xl text-label text-ink-muted">
            {t('Pick a trained day to see its workout.')}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * One day. Only a trained day is a button: an empty day has nothing to open.
 * Future days are dimmer, so "not yet" never reads as "skipped".
 */
function Day({
  cell,
  isToday,
  future,
  selected,
  onPick,
}: {
  cell: CalendarCell;
  isToday: boolean;
  future: boolean;
  selected: boolean;
  onPick: (day: string) => void;
}) {
  const t = useT();
  if (cell.day == null || cell.date == null) return <View className="h-[48px] flex-1" />;

  const trained = cell.workouts > 0;
  const date = cell.date;
  const fill = selected ? palette.ink : trained ? palette.green : 'transparent';
  const ink = selected || trained ? onFill : future ? palette.inkFaint : palette.inkSecondary;
  const filled = selected || trained;
  const disc = (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: fill,
        // Today unfilled: an ink ring on the disc itself. Filled: see `ring`.
        borderWidth: isToday && !filled ? 2 : 0,
        borderColor: palette.ink,
      }}
    >
      <Text
        style={{
          ...numFont(selected || trained || isToday ? 700 : 600),
          fontSize: 14,
          lineHeight: 16,
          color: ink,
        }}
      >
        {cell.day}
      </Text>
      {trained ? <Icon name="check" size={12} color={onFill} /> : null}
    </View>
  );
  /* Today AND filled: the page colour, then an ink ring, outside the disc. */
  const ring =
    isToday && filled ? (
      <View style={{ padding: 1, borderRadius: 25, borderWidth: 2, borderColor: palette.ink }}>
        {disc}
      </View>
    ) : (
      disc
    );

  const spoken = [
    formatDayHeading(date),
    trained ? t('trained') : t('no workout'),
    isToday ? t('today') : null,
    selected ? t('selected') : null,
  ]
    .filter(Boolean)
    .join(', ');

  if (!trained) {
    return (
      <View
        accessible
        accessibilityLabel={spoken}
        className="h-[48px] flex-1 items-center justify-center"
      >
        {ring}
      </View>
    );
  }
  return (
    <BubblePressable
      onPress={() => onPick(date)}
      radius="pill"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={spoken}
      accessibilityHint={t('Shows the workout under the month')}
      style={pressedStyle}
      className="h-[48px] flex-1 items-center justify-center"
    >
      {ring}
    </BubblePressable>
  );
}

/** "✓ Trained  ◯ Today  ● Selected" — the three looks, said in words. */
function Legend() {
  const t = useT();
  const text = { ...uiFont(400), fontSize: 13, color: palette.inkSecondary };
  return (
    <View className="mt-sm flex-row flex-wrap items-center" style={{ gap: 16 }}>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: palette.green,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="check" size={11} color={onFill} />
        </View>
        <Text maxFontSizeMultiplier={1.3} style={text}>
          {t('Trained')}
        </Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <View
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            borderWidth: 2,
            borderColor: palette.ink,
          }}
        />
        <Text maxFontSizeMultiplier={1.3} style={text}>
          {t('Today')}
        </Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: palette.ink }} />
        <Text maxFontSizeMultiplier={1.3} style={text}>
          {t('Selected')}
        </Text>
      </View>
    </View>
  );
}

/**
 * The picked day's workouts, one card each. Usually one; two on a day with a
 * morning and an evening session, which "open this day" could not have answered.
 */
function DayCards({
  day,
  workouts,
  records,
  onOpen,
}: {
  day: string;
  workouts: readonly CompletedWorkout[];
  records: Record<ID, number>;
  onOpen?: (workoutId: ID) => void;
}) {
  const t = useT();
  return (
    <View className="mt-lg" style={{ gap: 8 }}>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 13, color: palette.acc }}
      >
        {formatDayHeading(day)}
      </Text>
      {workouts.map((workout) => {
        const count = records[workout.id] ?? 0;
        const facts = [
          formatTimeOfDay(workout.startedAt),
          t('{minutes} min', { minutes: workout.durationMinutes }),
          t('{count} sets', { count: workout.setCount }),
          workout.totalVolumeKg > 0 && !workout.volumeIsPartial
            ? formatVolumeKg(workout.totalVolumeKg)
            : null,
        ]
          .filter(Boolean)
          .join(' · ');
        const names = workout.exercises.map((e) => e.name).join(', ');
        return (
          <BubblePressable
            key={workout.id}
            onPress={() => {
              tap();
              onOpen?.(workout.id);
            }}
            disabled={!onOpen}
            radius={radius.card}
            accessibilityRole="button"
            accessibilityLabel={[
              workout.title,
              count > 0 ? recordsLabel(count) : null,
              facts,
              t('Open in the log'),
            ]
              .filter(Boolean)
              .join(', ')}
            style={(state) => [
              pressedStyle(state),
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 16,
                borderRadius: radius.card,
                borderWidth: 1,
                borderColor: card.border,
                backgroundColor: card.fill,
              },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View className="flex-row items-center" style={{ gap: 8 }}>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{ ...numFont(700), fontSize: 19, color: palette.ink, flexShrink: 1 }}
                >
                  {workout.title}
                </Text>
                {count > 0 ? <RecordBadge label={recordsLabel(count)} /> : null}
              </View>
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ ...numFont(600), fontSize: 13, color: palette.inkMuted }}
              >
                {facts}
              </Text>
              {names ? (
                <Text
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.3}
                  style={{ ...uiFont(400), fontSize: 13, color: palette.inkSecondary }}
                >
                  {names}
                </Text>
              ) : null}
            </View>
            {onOpen ? <Icon name="chevron-right" size={16} color={palette.inkFaint} /> : null}
          </BubblePressable>
        );
      })}
    </View>
  );
}
