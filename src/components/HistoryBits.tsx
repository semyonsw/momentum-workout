/**
 * HistoryBits — the small pieces the 4.1 History family shares: the gradient
 * record badge, the stat strip, a section heading with its meta, the row of
 * labelled choice chips, and the chevron row that opens something.
 *
 *   [ 2 records ]                              ← RecordBadge: gradient, dark text
 *   ╭ This week                 14–20 Dec ╮    ← StatStrip
 *   │ Workouts  Sets  Volume     Time     │
 *   │ 2         38    14 400 kg  2 h 02   │
 *   This week             2 workouts · 38 sets  ← SectionHead
 *   (✓ 4 weeks)( 12 weeks )( Year )            ← ChoiceChips
 *
 * One file because the Log, the Calendar, Progress and an exercise's history
 * all draw them, and four copies of a badge is four badges that drift. Not in
 * `primitives.tsx`: that file is every screen's, and these are this family's.
 *
 * THE BADGE IS THE ONE PLACE THE GRADIENT MARKS A FACT. The family design says
 * "PR marker = gradient badge"; it reads as the app's accent, carries its count
 * in words ("1 record"), and is spoken as part of its row.
 */

import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Icon } from './Icon';
import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import { GradientFill, SelectChip } from './primitives';
import { numFont, uiFont } from '../lib/fonts';
import { tap } from '../lib/feedback';
import { card, onFill, palette, radius } from '../theme/tokens';

/** The gradient pill: "PR", "1 record", "2 records". */
export function RecordBadge({ label }: { label: string }) {
  return (
    <View
      style={{
        height: 22,
        paddingHorizontal: 8,
        borderRadius: 11,
        overflow: 'hidden',
        justifyContent: 'center',
        alignSelf: 'center',
      }}
    >
      <GradientFill radius={11} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={{ ...uiFont(700), fontSize: 12.5, lineHeight: 16, color: onFill }}
      >
        {label}
      </Text>
    </View>
  );
}

/** A card of labelled numbers in one row, with an optional title line. */
export function StatStrip({
  title,
  meta,
  stats,
}: {
  title?: string;
  meta?: string;
  stats: readonly { label: string; value: string; accent?: boolean }[];
}) {
  return (
    <View
      style={{
        padding: 16,
        gap: 12,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      {title ? (
        <View className="flex-row items-baseline justify-between">
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
          >
            {title}
          </Text>
          {meta ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
            >
              {meta}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View className="flex-row justify-between" style={{ gap: 8 }}>
        {stats.map((stat) => (
          <View
            key={stat.label}
            accessible
            accessibilityLabel={`${stat.label} ${stat.value}`}
            style={{ gap: 2, flexShrink: 1 }}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 12.5, color: palette.inkMuted }}
            >
              {stat.label}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{
                ...numFont(700),
                fontSize: 17,
                color: stat.accent ? palette.acc : palette.ink,
              }}
            >
              {stat.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** "Last week   7–13 Dec · 4 workouts · 72 sets" — a section's heading line. */
export function SectionHead({ title, meta }: { title: string; meta?: string }) {
  return (
    <View className="mb-xs flex-row items-baseline justify-between" style={{ gap: 12 }}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 17, color: palette.ink }}
      >
        {title}
      </Text>
      {meta ? (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted, flexShrink: 1 }}
        >
          {meta}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * One choice of several, as labelled chips (`SelectChip`: selected = ink fill +
 * ✓). Wraps by default; `scroll` puts them on one line that scrolls sideways,
 * for a list as long as a log's exercises.
 */
export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
  scroll = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  scroll?: boolean;
}) {
  const chips = options.map((option) => (
    <SelectChip
      key={option.value}
      label={option.label}
      selected={option.value === value}
      onPress={() => {
        tap();
        onChange(option.value);
      }}
    />
  ));
  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20 }}
        style={{ marginHorizontal: -20 }}
      >
        {chips}
      </ScrollView>
    );
  }
  return <View className="flex-row flex-wrap">{chips}</View>;
}

/**
 * A row that opens something, hairline under it, › at its end: a title line
 * (with room for a badge), and a meta line. `onPress` absent = a plain row, and
 * no › — a chevron on a row that does nothing is a promise it breaks.
 */
export function OpenRow({
  title,
  badge,
  extra,
  meta,
  onPress,
  accessibilityLabel,
  lead,
}: {
  title: string;
  badge?: ReactNode;
  /** A dim word after the title — a workout's `#104`. */
  extra?: string;
  meta?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Something before the text — a records row's `PR` mark. */
  lead?: ReactNode;
}) {
  const body = (
    <View
      className="flex-row items-center"
      style={{
        gap: 12,
        minHeight: 68,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: palette.hairline,
      }}
    >
      {lead}
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(500), fontSize: 15, color: palette.ink, flexShrink: 1 }}
          >
            {title}
          </Text>
          {extra ? (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...numFont(600), fontSize: 13, color: palette.inkFaint }}
            >
              {extra}
            </Text>
          ) : null}
          {badge}
        </View>
        {meta ? (
          <Text
            numberOfLines={2}
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
          >
            {meta}
          </Text>
        ) : null}
      </View>
      {onPress ? <Icon name="chevron-right" size={16} color={palette.inkFaint} /> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <BubblePressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={pressedStyle}
    >
      {body}
    </BubblePressable>
  );
}
