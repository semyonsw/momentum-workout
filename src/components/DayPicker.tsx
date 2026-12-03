/**
 * DayPicker — a month of squares you tap one of.
 *
 *   ‹   September 2026   ›
 *    П  В  С  Ч  П  С  В
 *          1  2  3  4  5
 *    6  7  8  9 10 11 12
 *   13 14 15 16 17 18 19   ← 13 is today, 14 is picked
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
import { Pressable } from './Pressable';

import { Icon } from './Icon';
import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import { dayKey, formatMonth, parseDay, weekdayIndex, weekdayInitials } from '../lib/days';
import { tap } from '../lib/feedback';
import type { Language } from '../lib/i18n';
import { formatShortDate } from '../lib/units';
import { useLanguage, useT } from '../hooks/useT';
import { palette } from '../theme/tokens';

interface DayPickerProps {
  /** The day currently chosen, `YYYY-MM-DD`. */
  value: string;
  onChange: (day: string) => void;
  /** The last day that may be picked, `YYYY-MM-DD`; later ones are inert. */
  latest?: string;
}

export function DayPicker({ value, onChange, latest }: DayPickerProps) {
  const lang = useLanguage();
  const t = useT();
  const today = dayKey(new Date());
  const anchor = parseDay(value) ?? new Date();
  const [cursor, setCursor] = useState({
    year: anchor.getFullYear(),
    month: anchor.getMonth(),
  });

  const step = (delta: number) => {
    tap();
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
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

  return (
    <View>
      <View className="flex-row items-center justify-center">
        <Pressable
          onPress={() => step(-1)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('The month before')}
          style={pressedStyle}
          className="h-hit w-[32px] items-center justify-center"
        >
          <Icon name="chevron-left" size={18} color={palette.inkMuted} />
        </Pressable>
        <Text className="mx-lg text-body font-medium tabular-nums text-ink">
          {formatMonth(cursor.year, cursor.month, lang)}
        </Text>
        <Pressable
          onPress={() => step(1)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('The month after')}
          style={pressedStyle}
          className="h-hit w-[32px] items-center justify-center"
        >
          <Icon name="chevron-right" size={18} color={palette.inkMuted} />
        </Pressable>
      </View>

      <View className="mt-sm flex-row">
        {weekdayInitials(lang).map((initial, index) => (
          <Text
            key={`${initial}${index}`}
            className="flex-1 text-center text-micro font-semibold text-ink-faint"
          >
            {initial}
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
                lang={lang}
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

function Cell({
  day,
  selected,
  isToday,
  disabled,
  lang,
  onPress,
}: {
  day: string | null;
  selected: boolean;
  isToday: boolean;
  /** After `latest`: drawn so the month keeps its shape, but not offered. */
  disabled: boolean;
  lang: Language;
  onPress: () => void;
}) {
  if (day === null) return <View className="flex-1 p-[3px]" />;
  const number = Number(day.slice(8));
  const date = parseDay(day);
  const spoken = date ? formatShortDate(date.toISOString(), lang) : day;

  if (disabled) {
    return (
      <View
        className="flex-1 p-[3px]"
        accessibilityLabel={spoken}
        accessibilityState={{ disabled: true }}
      >
        <View className="aspect-square items-center justify-center rounded-[8px]">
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
      radius={8}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={spoken}
      style={pressedStyle}
      className="flex-1 p-[3px]"
    >
      <View
        className={[
          'aspect-square items-center justify-center rounded-[8px]',
          selected ? 'bg-green' : isToday ? 'border border-green-dim' : '',
        ].join(' ')}
      >
        <Text
          className={[
            'text-label tabular-nums',
            selected
              ? // On the c2 fill: `onAcc`, since ink vanishes on a light theme's c2.
                'font-semibold text-on-acc'
              : isToday
                ? 'text-green-bright'
                : 'text-ink-muted',
          ].join(' ')}
        >
          {number}
        </Text>
      </View>
    </BubblePressable>
  );
}
