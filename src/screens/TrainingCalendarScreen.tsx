/**
 * TrainingCalendarScreen — every month you trained in, one scroll (4.1.2).
 * Pushed from Home's week strip, which is the question it answers: "and the
 * weeks before this one?".
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹  Workout                                   │
 *   │    Calendar                                  │
 *   │    104 days trained                          │
 *   │ Mon Tue Wed Thu Fri Sat Sun                  │  ← pinned over the scroll
 *   │ November 2026                   11 workouts  │
 *   │                              (✓)             │
 *   │  2  (✓)  4 …                                 │
 *   │ December 2026            9 workouts · 8 days │
 *   │      1  (✓)²  3 …          (27)              │  ← ² two that day; ring = today
 *   └──────────────────────────────────────────────┘
 *
 * `lib/calendarScroll.ts` holds every decision — the range, the order, the
 * Monday-first grid, the fixed month heights, what a tap does — and why this is
 * a scroll when History's Calendar tab steps one month at a time.
 *
 * A FlatList, not a ScrollView: years of months are cheap as data and dear as
 * views, and the fixed heights let it open on this month (the LAST item)
 * without building the ones above it. The weekday row is pinned above the list
 * rather than repeated per month — the columns never change, so one header is
 * enough and the months stay compact.
 *
 * The day cell is the week strip's (`HomeScreen.WeekStripView`): green disc and
 * ✓ for trained, an accent ring for today, so what you tapped on and what opens
 * speak the same visual language. A trained day opens its workout in History's
 * log through the shell's `openWorkout` — the path Home's Recent rows take; two
 * workouts on a day ask which in a sheet first.
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, Text, View, type ListRenderItem } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { BubblePressable } from '../components/bubbles';
import { pressedStyle } from '../components/motion';
import { ListRow } from '../components/primitives';
import type { CalendarCell, CalendarMonth } from '../lib/calendar';
import {
  calendarMonths,
  dayMark,
  dayTap,
  daysTrained,
  MONTH_METRICS,
  monthCaption,
  monthLayouts,
} from '../lib/calendarScroll';
import type { CompletedWorkout } from '../lib/completedWorkout';
import { weekdayLabels } from '../lib/days';
import { tap } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { formatDayHeading } from '../lib/historyCalendar';
import { workoutsOnDay } from '../lib/pastWorkout';
import { formatTimeOfDay } from '../lib/workoutEdit';
import { useToday } from '../hooks/useToday';
import { useT } from '../hooks/useT';
import { onFill, palette } from '../theme/tokens';
import type { ID } from '../types/models';

interface TrainingCalendarScreenProps {
  workouts: readonly CompletedWorkout[];
  onBack: () => void;
  /** A trained day's workout: shown in History's log, row open. */
  onOpenWorkout: (workoutId: ID) => void;
}

export function TrainingCalendarScreen({
  workouts,
  onBack,
  onOpenWorkout,
}: TrainingCalendarScreenProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const today = useToday();

  const months = useMemo(() => calendarMonths(workouts, today), [today, workouts]);
  const layouts = useMemo(() => monthLayouts(months), [months]);
  const trainedDays = useMemo(() => daysTrained(workouts), [workouts]);
  /** The day whose two-or-more workouts the sheet is asking about. */
  const [choosing, setChoosing] = useState<string | null>(null);

  const onDay = useCallback(
    (date: string) => {
      const action = dayTap(workoutsOnDay(workouts, date));
      if (action.kind === 'none') return;
      tap();
      if (action.kind === 'open') onOpenWorkout(action.workoutId);
      else setChoosing(date);
    },
    [onOpenWorkout, workouts],
  );

  const renderItem = useCallback<ListRenderItem<CalendarMonth>>(
    ({ item }) => <Month month={item} today={today} onDay={onDay} />,
    [onDay, today],
  );
  const getItemLayout = useCallback(
    (_: ArrayLike<CalendarMonth> | null | undefined, index: number) => layouts[index],
    [layouts],
  );

  const subtitle =
    trainedDays === 0
      ? t('No workouts yet')
      : trainedDays === 1
        ? t('1 day trained')
        : t('{count} days trained', { count: trainedDays });

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader kicker={t('Workout')} title={t('Calendar')} subtitle={subtitle} onBack={onBack}>
        <View className="flex-row" style={{ marginTop: 14 }}>
          {weekdayLabels().map((label) => (
            <Text
              key={label}
              maxFontSizeMultiplier={1.3}
              className="flex-1 text-center"
              style={{ ...uiFont(500), fontSize: 12.5, color: palette.inkMuted }}
            >
              {label}
            </Text>
          ))}
        </View>
      </ScreenHeader>

      <FlatList
        testID="training-calendar"
        data={months}
        keyExtractor={(month) => `${month.year}-${month.month}`}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        // This month is the last item; the list opens on it.
        initialScrollIndex={months.length - 1}
        initialNumToRender={3}
        windowSize={7}
        maxToRenderPerBatch={4}
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={
          workouts.length === 0 ? (
            <Text maxFontSizeMultiplier={1.3} className="text-label text-ink-muted">
              {t('Finish a workout and the days you trained appear here.')}
            </Text>
          ) : null
        }
      />

      {choosing ? (
        <Sheet title={formatDayHeading(choosing)} onDismiss={() => setChoosing(null)}>
          {workoutsOnDay(workouts, choosing).map((workout) => (
            <ListRow
              key={workout.id}
              label={workout.title}
              meta={[
                formatTimeOfDay(workout.startedAt),
                t('{minutes} min', { minutes: workout.durationMinutes }),
                t('{count} sets', { count: workout.setCount }),
              ].join(' · ')}
              accessibilityLabel={`${workout.title}, ${formatTimeOfDay(workout.startedAt)}, ${t('Open in the log')}`}
              onPress={() => {
                tap();
                setChoosing(null);
                onOpenWorkout(workout.id);
              }}
            />
          ))}
        </Sheet>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/** One month at exactly `monthHeight`: header, its weeks, the gap. */
function Month({
  month,
  today,
  onDay,
}: {
  month: CalendarMonth;
  today: string;
  onDay: (date: string) => void;
}) {
  const { header, row, gap } = MONTH_METRICS;
  return (
    <View style={{ height: header + month.weeks.length * row + gap }}>
      <View
        style={{
          height: header,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.3}
          numberOfLines={1}
          style={{ ...uiFont(600), fontSize: 17, color: palette.ink, flexShrink: 1 }}
        >
          {month.label}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          numberOfLines={1}
          style={{
            ...uiFont(400),
            fontSize: 13,
            color: month.total > 0 ? palette.inkSecondary : palette.inkFaint,
          }}
        >
          {monthCaption(month)}
        </Text>
      </View>
      {month.weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={{ height: row, flexDirection: 'row' }}>
          {week.map((cell, dayIndex) => (
            <Day key={dayIndex} cell={cell} today={today} onDay={onDay} />
          ))}
          {/* The last week is short, not padded: see `calendar.monthGrid`. */}
          {Array.from({ length: 7 - week.length }, (_, i) => (
            <View key={`pad-${i}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * One day, drawn as the week strip draws it. Only a trained day is a button.
 * Memo-free on purpose: a month re-renders only when its row does, and its 31
 * cells are plain views.
 */
function Day({
  cell,
  today,
  onDay,
}: {
  cell: CalendarCell;
  today: string;
  onDay: (date: string) => void;
}) {
  const t = useT();
  if (cell.day == null || cell.date == null) return <View style={{ flex: 1 }} />;

  const date = cell.date;
  const mark = dayMark(date, cell.workouts, today);
  const disc = (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: mark.trained ? palette.green : 'transparent',
        borderWidth: mark.isToday ? 2 : 0,
        borderColor: mark.trained && mark.isToday ? palette.ink : palette.acc,
      }}
    >
      {/* Capped scale: a 40 dp disc in a 48 dp row whose height getItemLayout
          assumes, so a large system font must not grow it past either. The
          day's meaning is in its spoken label, which does scale. */}
      <Text
        maxFontSizeMultiplier={1.15}
        style={{
          ...numFont(mark.trained || mark.isToday ? 700 : 600),
          fontSize: 14,
          lineHeight: 16,
          color: mark.trained
            ? onFill
            : mark.isToday
              ? palette.acc
              : mark.isFuture
                ? palette.inkFaint
                : palette.inkSecondary,
        }}
      >
        {cell.day}
      </Text>
      {mark.trained ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
          <Icon name="check" size={11} color={onFill} />
          {mark.count > 1 ? (
            <Text
              maxFontSizeMultiplier={1.15}
              style={{ ...numFont(700), fontSize: 12.5, lineHeight: 13, color: onFill }}
            >
              {mark.count}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const spoken = [
    formatDayHeading(date),
    mark.trained
      ? mark.count > 1
        ? t('{count} workouts', { count: mark.count })
        : t('trained')
      : t('no workout'),
    mark.isToday ? t('today') : null,
  ]
    .filter(Boolean)
    .join(', ');

  if (!mark.trained) {
    return (
      <View
        accessible
        accessibilityLabel={spoken}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        {disc}
      </View>
    );
  }
  return (
    <BubblePressable
      onPress={() => onDay(date)}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={mark.count > 1 ? t('Asks which workout to open') : t('Open in the log')}
      style={pressedStyle}
      className="flex-1 items-center justify-center"
    >
      {disc}
    </BubblePressable>
  );
}
