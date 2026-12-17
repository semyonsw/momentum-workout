/**
 * DayPicker — a month of squares you tap one of.
 *
 *   September 2026      [ ‹ August ] [ October › ]
 *   Mon Tue Wed Thu Fri Sat Sun
 *            1   2   3   4   5
 *    6   7   8   9  10  11  12
 *   13  14✓ 15  16  17  18  19   ← 13 is today (outlined), 14 is picked
 *
 * 4.1: THE MONTH BUTTONS SAY WHICH MONTH (the family design's rule: no icon-only
 * buttons), and the picked day is FILLED AND TICKED — ink fill, a ✓ under the
 * numeral — never colour alone. Today is an ink outline, so "picked" and "today"
 * are two different looks even on the same square.
 *
 * ── WHY A GRID AND NOT ‹ TODAY › ──────────────────────────────────────────
 *
 * Its one job here is `Move to another day` on a logged workout, and the day
 * you want is often a week or more back: a pair of chevrons stepping one day at
 * a time makes that a dozen taps, a month answers it in one. It is the same shape
 * the training calendar already draws, so it is not a new thing to learn.
 *
 * ── DAYS PAST `latest` ARE DRAWN, BUT NOT OFFERED ─────────────────────────
 *
 * A workout cannot be moved into the future (`lib/pastWorkout.canMoveToDay`), and
 * a square that takes the tap and then has `Move here` refuse it is a control
 * that lies. With `latest` set, the days after it are faint and inert. Absent,
 * every day is tappable — the picker itself has no opinion about time.
 *
 * Each square speaks its date (`14 Sep`), not its key: `2026-09-14` read aloud
 * is eleven syllables of punctuation.
 *
 * Padded at the start only, like every other calendar here: a trailing pad draws
 * squares for days that are not in the month.
 */

import { useState } from 'react';
import { Text, View } from 'react-native';

import { Icon } from './Icon';
import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import { dayKey, formatMonth, parseDay, weekdayIndex, weekdayLabels } from '../lib/days';
import { tap } from '../lib/feedback';
import { monthButtonLabel, shiftMonth, type MonthCursor } from '../lib/historyCalendar';
import { uiFont } from '../lib/fonts';
import { formatShortDate } from '../lib/units';
import { useT } from '../hooks/useT';
import { chip, onFill, palette } from '../theme/tokens';

interface DayPickerProps {
  /** The day currently chosen, `YYYY-MM-DD`. */
  value: string;
  onChange: (day: string) => void;
  /** The last day that may be picked, `YYYY-MM-DD`; later ones are inert. */
  latest?: string;
}

export function DayPicker({ value, onChange, latest }: DayPickerProps) {
  const t = useT();
  const today = dayKey(new Date());
  const anchor = parseDay(value) ?? new Date();
  const [cursor, setCursor] = useState<MonthCursor>({
    year: anchor.getFullYear(),
    month: anchor.getMonth(),
  });

  const step = (delta: number) => {
    tap();
    setCursor((current) => shiftMonth(current, delta));
  };

  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const lead = weekdayIndex(new Date(cursor.year, cursor.month, 1));

  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      dayKey(new Date(cursor.year, cursor.month, i + 1)),
    ),
  ];
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const before = shiftMonth(cursor, -1);
  const after = shiftMonth(cursor, 1);
  /* No stepping into a month that is wholly past `latest`. */
  const canForward = latest == null || dayKey(new Date(after.year, after.month, 1)) <= latest;

  return (
    <View>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 17, color: palette.ink }}
      >
        {formatMonth(cursor.year, cursor.month)}
      </Text>
      <View className="mt-sm flex-row" style={{ gap: 8 }}>
        <MonthButton
          label={monthButtonLabel(before, cursor)}
          direction="back"
          onPress={() => step(-1)}
          accessibilityLabel={t('Show {month}', { month: formatMonth(before.year, before.month) })}
        />
        {canForward ? (
          <MonthButton
            label={monthButtonLabel(after, cursor)}
            direction="forward"
            onPress={() => step(1)}
            accessibilityLabel={t('Show {month}', { month: formatMonth(after.year, after.month) })}
          />
        ) : null}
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
        {weeks.map((week, index) => (
          <View key={index} className="flex-row">
            {week.map((day, position) => (
              <Cell
                key={day ?? `pad${index}-${position}`}
                day={day}
                selected={day === value}
                isToday={day === today}
                disabled={day != null && latest != null && day > latest}
                onPress={() => {
                  if (!day) return;
                  tap();
                  onChange(day);
                }}
              />
            ))}
            {week.length < 7
              ? Array.from({ length: 7 - week.length }, (_, i) => (
                  <View key={`tail${i}`} className="flex-1" />
                ))
              : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * `‹ November` / `January ›` — a labelled month step. The chevron sits on the
 * side the month is on, beside the word, never instead of it. Exported because
 * the training calendar steps its month the same way.
 */
export function MonthButton({
  label,
  direction,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  direction: 'back' | 'forward';
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={(state) => [
        pressedStyle(state),
        {
          height: 44,
          borderRadius: 22,
          backgroundColor: chip,
          paddingLeft: direction === 'back' ? 10 : 16,
          paddingRight: direction === 'back' ? 16 : 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        },
      ]}
    >
      {direction === 'back' ? (
        <Icon name="chevron-left" size={16} color={palette.inkSecondary} />
      ) : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 14, color: palette.ink }}
      >
        {label}
      </Text>
      {direction === 'forward' ? (
        <Icon name="chevron-right" size={16} color={palette.inkSecondary} />
      ) : null}
    </BubblePressable>
  );
}

function Cell({
  day,
  selected,
  isToday,
  disabled,
  onPress,
}: {
  day: string | null;
  selected: boolean;
  isToday: boolean;
  /** After `latest`: drawn so the month keeps its shape, but not offered. */
  disabled: boolean;
  onPress: () => void;
}) {
  if (day === null) return <View className="flex-1 p-[3px]" />;
  const number = Number(day.slice(8));
  const date = parseDay(day);
  const spoken = date ? formatShortDate(date.toISOString()) : day;

  if (disabled) {
    return (
      <View
        className="flex-1 items-center p-[3px]"
        accessibilityLabel={spoken}
        accessibilityState={{ disabled: true }}
      >
        <View className="h-[40px] w-[40px] items-center justify-center">
          <Text className="text-label tabular-nums text-ink-faint" style={{ opacity: 0.45 }}>
            {number}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={spoken}
      style={pressedStyle}
      className="flex-1 items-center p-[3px]"
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? palette.ink : 'transparent',
          borderWidth: isToday && !selected ? 2 : 0,
          borderColor: palette.ink,
        }}
      >
        <Text
          style={{
            ...uiFont(selected || isToday ? 700 : 500),
            fontSize: 14,
            lineHeight: 16,
            color: selected ? onFill : palette.inkSecondary,
            fontVariant: ['tabular-nums'],
          }}
        >
          {number}
        </Text>
        {selected ? <Icon name="check" size={11} color={onFill} /> : null}
      </View>
    </BubblePressable>
  );
}
