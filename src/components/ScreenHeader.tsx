/**
 * ScreenHeader — the one header every screen uses, in the family design (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ( ‹ Back )                 ( ⚄ Roll ) (Save) │   40 dp pills, all labelled
 *   │ Pull day A                                   │   30 px Manrope title
 *   │ 11 of 18 sets · 42 min                       │   optional subline
 *   └──────────────────────────────────────────────┘
 *
 * On a ROOT (no `onBack`) the title and the pills share one row, as on Home.
 *
 * ── BACK SAYS "BACK" ──────────────────────────────────────────────────────
 *
 * 4.0's back was a 46 dp glass circle with a chevron in it — a glyph you had to
 * know. The family design's rule is that no button is an icon alone, and Back
 * is the only control that may LEAD with one: a 40 dp chip-coloured pill,
 * `‹ Back`. The other pills follow the same rule — the routine editor's die is
 * `⚄ Roll`, not a die, and its hold's `⋮` is a pill that says `Options`.
 *
 * ── THE KICKER IS THE TITLE NOW ───────────────────────────────────────────
 *
 * The props are 4.0's, so all thirteen screens compile and land in the new
 * header at once: `kicker` — which was always the screen's name, set small and
 * uppercase — is drawn as the 30 px title unless a `title` is given, in which
 * case it becomes the small accent line above it. `kickerTone="green"` (a
 * transient mode: MOVING, EDITING) draws the kicker in `acc` either way, so the
 * mode is still said by a word and a colour, never by colour alone.
 *
 * Titles WRAP to two lines rather than running: a routine's name is exactly
 * the string that is longer than the row, and at 30 px a marquee is unreadable.
 */

import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '../hooks/useT';
import { PAGE_TITLE, uiFont } from '../lib/fonts';
import { chip, onFill, palette, radius } from '../theme/tokens';
import { BubblePressable } from './bubbles';
import { Icon, type IconName } from './Icon';
import { pressedStyle } from './motion';
import { GradientFill } from './primitives';

/** The pill height: Back, and every labelled header button. */
const PILL = 40;

export interface HeaderAction {
  label: string;
  onPress: () => void;
  /** `primary` = the gradient. `muted` = the chip, for "not yet / not now". */
  tone?: 'primary' | 'muted';
  /**
   * A glyph before the label — `Edit exercise` carries the pencil (#17). The
   * label stays: the glyph says what kind of thing, the word says which.
   */
  icon?: IconName;
}

/**
 * A second, chip-coloured pill LEFT of the action — the routine editor's die.
 *
 * It is drawn with its label since 4.1 (`⚄ Roll`), because a glyph alone is a
 * button you have to be told about. `onLongPress` keeps the die's hold, and
 * `onOptions` the visible `Options` pill that opens the same thing by a tap.
 */
export interface HeaderIconAction {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Held rather than tapped — the die's "ask me what to put in it". */
  onLongPress?: () => void;
  /**
   * The hold's mark (U11): a pill beside it that opens what the hold opens, by
   * a tap. A hold nobody can see is a feature nobody finds — see
   * `lib/discoverability.ts`. Spoken as `optionsLabel`.
   */
  onOptions?: () => void;
  optionsLabel?: string;
  /** Lit, while it is doing something. */
  active?: boolean;
}

interface ScreenHeaderProps {
  /**
   * The screen's name. Drawn as the 30 px title when there is no `title`; the
   * small line above the title when there is.
   */
  kicker: string;
  /** Tinted kicker for a transient mode (reorder, moving, recording). */
  kickerTone?: 'faint' | 'green';
  /** The page title, when it is not the kicker (a routine's own name). */
  title?: string;
  /** A line under the title — progress, counts, dates. */
  subtitle?: string;
  onBack?: () => void;
  action?: HeaderAction;
  /** A labelled chip pill before the action. See `HeaderIconAction`. */
  iconAction?: HeaderIconAction;
  /**
   * A hairline under the header. Off by default since 4.1 (the family design
   * separates header from content with space, not a rule); kept for a screen
   * whose first row needs one.
   */
  bordered?: boolean;
  children?: ReactNode;
}

export function ScreenHeader({
  kicker,
  kickerTone = 'faint',
  title,
  subtitle,
  onBack,
  action,
  iconAction,
  bordered = false,
  children,
}: ScreenHeaderProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const heading = title ?? kicker;
  const headingColour = title == null && kickerTone === 'green' ? palette.acc : palette.ink;

  const pills =
    iconAction || action ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {iconAction ? (
          <HeaderPill
            label={iconAction.label}
            icon={iconAction.icon}
            onPress={iconAction.onPress}
            onLongPress={iconAction.onLongPress}
            active={iconAction.active}
          />
        ) : null}
        {iconAction?.onOptions ? (
          <HeaderPill
            label={t('Options')}
            accessibilityLabel={iconAction.optionsLabel ?? iconAction.label}
            icon="more"
            onPress={iconAction.onOptions}
          />
        ) : null}
        {action ? (
          <HeaderPill
            label={action.label}
            icon={action.icon}
            onPress={action.onPress}
            tone={action.tone === 'muted' ? 'chip' : 'gradient'}
          />
        ) : null}
      </View>
    ) : null;

  const titleBlock = (
    <View style={{ flex: 1, minWidth: 0 }}>
      {title != null ? (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{
            ...uiFont(600),
            fontSize: 13,
            lineHeight: 18,
            marginBottom: 2,
            color: kickerTone === 'green' ? palette.acc : palette.inkMuted,
          }}
        >
          {kicker}
        </Text>
      ) : null}
      <Text
        accessibilityRole="header"
        numberOfLines={2}
        maxFontSizeMultiplier={1.3}
        style={{ ...PAGE_TITLE, color: headingColour }}
      >
        {heading}
      </Text>
      {subtitle ? (
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.3}
          style={{
            ...uiFont(400),
            fontSize: 14.5,
            lineHeight: 20,
            marginTop: 4,
            color: palette.inkMuted,
            fontVariant: ['tabular-nums'],
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View
      style={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 20,
        paddingBottom: 12,
        borderBottomWidth: bordered ? 1 : 0,
        borderBottomColor: palette.hairline,
      }}
      className="bg-bg"
    >
      {onBack ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
              gap: 8,
            }}
          >
            <BackPill onPress={onBack} label={t('Back')} />
            {pills}
          </View>
          {titleBlock}
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          {titleBlock}
          {pills}
        </View>
      )}

      {children}
    </View>
  );
}

/**
 * `‹ Back` — the 40 dp chip pill every pushed screen starts with. Exported so
 * a screen that draws its own header (the session, focus mode) uses the same
 * one.
 */
export function BackPill({ onPress, label }: { onPress: () => void; label?: string }) {
  const t = useT();
  const text = label ?? t('Back');
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={text}
      style={(state) => [
        pressedStyle(state),
        {
          height: PILL,
          borderRadius: radius.pill,
          backgroundColor: chip,
          paddingLeft: 10,
          paddingRight: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          alignSelf: 'flex-start',
        },
      ]}
    >
      <Icon name="chevron-left" size={18} color={palette.inkSecondary} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 14, lineHeight: 18, color: palette.ink }}
      >
        {text}
      </Text>
    </BubblePressable>
  );
}

/**
 * A labelled 40 dp header pill: chip-coloured, or the gradient for the one
 * commit a header may carry. `active` outlines it in c2 and says so to a
 * screen reader — never colour alone.
 */
export function HeaderPill({
  label,
  accessibilityLabel,
  icon,
  onPress,
  onLongPress,
  tone = 'chip',
  active,
  iconOnly = false,
}: {
  label: string;
  accessibilityLabel?: string;
  icon?: IconName;
  onPress: () => void;
  onLongPress?: () => void;
  tone?: 'chip' | 'gradient';
  active?: boolean;
  /** A 40 dp circle with the glyph alone; `label` is still what is spoken. */
  iconOnly?: boolean;
}) {
  const gradient = tone === 'gradient';
  const bare = iconOnly && icon != null;
  const textColour = gradient ? onFill : palette.ink;
  return (
    <BubblePressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={active != null ? { selected: active } : undefined}
      accessibilityLabel={accessibilityLabel ?? label}
      style={(state) => [
        pressedStyle(state),
        {
          height: PILL,
          borderRadius: radius.pill,
          overflow: 'hidden',
          backgroundColor: gradient ? undefined : chip,
          borderWidth: active ? 1.5 : 0,
          borderColor: palette.green,
          width: bare ? PILL : undefined,
          justifyContent: bare ? 'center' : undefined,
          paddingLeft: bare ? 0 : icon ? 12 : 16,
          paddingRight: bare ? 0 : 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        },
      ]}
    >
      {gradient ? <GradientFill /> : null}
      {icon ? (
        <Icon
          name={active ? 'check' : icon}
          size={16}
          color={gradient ? onFill : palette.inkSecondary}
        />
      ) : null}
      {bare ? null : (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{
            ...uiFont(gradient ? 600 : 500),
            fontSize: 14,
            lineHeight: 18,
            color: textColour,
          }}
        >
          {label}
        </Text>
      )}
    </BubblePressable>
  );
}
