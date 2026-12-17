/**
 * BodyDoor — the way into the body-weight log, and `DoorPill`, the shape it is.
 *
 *   ╭ Body weight  77.2 kg  › ╮ ╭ Muscle map            › ╮   48 dp chip pills
 *
 * 4.1: a labelled chip pill ending in ›, the family design's "link" — the History
 * log carries two side by side ("Body weight ›", "Muscle map ›") and Progress
 * carries this one under the body-weight chart. It was a 56 dp glass row with a
 * trending glyph in front; the design keeps icons to Back, and a pill half the
 * row's width is what lets two doors share one line on a 360 dp phone.
 *
 * The detail is the latest reading, so the door answers "what did I weigh"
 * before it is tapped — dropped when the pill is too narrow to hold it
 * (`compact`), because the label is the part that must never be cut.
 */

import { Text, View } from 'react-native';

import { Icon } from './Icon';
import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import { useLanguage, useT } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import { formatWeight, unitLabel } from '../lib/units';
import { useSettings } from '../state/settingsStore';
import { chip, palette, radius } from '../theme/tokens';

/** A labelled chip pill that opens something: label, optional detail, ›. */
export function DoorPill({
  label,
  detail,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}. ${detail}` : label)}
      style={(state) => [
        pressedStyle(state),
        {
          flex: 1,
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: 16,
          paddingRight: 14,
          gap: 8,
          borderRadius: radius.pill,
          backgroundColor: chip,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 15, color: palette.ink, flexShrink: 1 }}
      >
        {label}
      </Text>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        {detail ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-right" size={16} color={palette.inkFaint} />
    </BubblePressable>
  );
}

export function BodyDoor({
  onPress,
  compact = false,
}: {
  onPress: () => void;
  /** Half a row: the label alone, no reading. */
  compact?: boolean;
}) {
  const t = useT();
  const lang = useLanguage();
  const unitSystem = useSettings((s) => s.unitSystem);
  const latest = useSettings((s) => s.bodyweightLog[0]);
  const reading = latest
    ? `${formatWeight(latest.kg, unitSystem)} ${unitLabel(unitSystem, lang)}`
    : t('Nothing logged yet');

  return (
    <DoorPill
      label={t('Body weight')}
      detail={compact ? undefined : reading}
      accessibilityLabel={`${t('Body weight')}. ${reading}`}
      onPress={onPress}
    />
  );
}
