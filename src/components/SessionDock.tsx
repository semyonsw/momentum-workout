/**
 * SessionDock — the foot of a running workout (4.1).
 *
 *   ╭────────────────────────────────────────────╮
 *   │ 1:28   Rest            Next: set 3 · 80 × 6│  ← the docked timer, when one runs
 *   │ ( −15 s )( +15 s )( Pause )(▓ Skip ▓)      │     (`RestTimerPill` / `SetTimerPill`)
 *   ╰────────────────────────────────────────────╯
 *   ╭─────── Focus mode · one set, big buttons ───╮  ← the door to focus mode,
 *   ╰────────────────────────────────────────────╯     outlined, while a set is left
 *   ╭▓▓▓▓▓▓▓▓▓▓▓▓▓ ✓ Finish workout ▓▓▓▓▓▓▓▓▓▓▓▓▓╮  ← the one primary, pinned
 *   ╰────────────────────────────────────────────╯
 *
 * It replaced the 2.9 split dock — `Focus` and `Finish` as two equal halves of
 * a glass bar — with the family rule: ONE primary action per screen, a full-width
 * 60 dp gradient pill pinned 24 dp above the safe area, the same place on every
 * pushed screen. `Focus mode` is its own labelled, outlined pill above it, so
 * it no longer shares a slot with the button that ends the workout; the
 * muscle-memory guard the split dock kept by colour is now kept by shape. (It
 * spent 4.1 in the list instead, and scrolled away — `lib/sessionDock.ts`.)
 *
 * THE TIMER DOCKS HERE TOO. The rest countdown used to sit at the top of the list,
 * where it was read; at the bottom it is read AND pressed, by the thumb that has
 * just pressed `Log`, and the big numerals still lead the card. The dock reports
 * its height (`onHeight`) so the list can pad its foot and nothing hides under it.
 *
 * `SessionButton` is the session's one button shape — 64 dp by default, a label
 * always — exported so the set table, the timers and focus mode press the same
 * thing.
 */

import type { ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { uiFont, numFont } from '../lib/fonts';
import { chip, ctaSlot, dangerTint, onFill, palette, success } from '../theme/tokens';
import { Icon, type IconName } from './Icon';
import { pressedStyle } from './motion';
import { GradientFill } from './primitives';
import { Pressable } from './Pressable';

/** The gap between the docked timer and the primary pill. */
const DOCK_GAP = 12;

export interface DockPrimary {
  label: string;
  icon?: IconName;
  onPress: () => void;
  /** The quieter words after the label — `· one set, big buttons`. */
  caption?: string;
  hint?: string;
}

/** The focus pill's height: past the 48 a mid-workout target needs, under the primary's 60. */
const FOCUS_HEIGHT = 56;

export function SessionDock({
  primary,
  focus = null,
  children,
  onHeight,
}: {
  /** The one primary action. Null hides the pill (mid-move, under a sheet). */
  primary: DockPrimary | null;
  /** The door into focus mode, above the primary. Null hides it. */
  focus?: DockPrimary | null;
  /** The docked timer, when one runs. */
  children?: ReactNode;
  /** The dock's full height, so the list can clear it. */
  onHeight?: (height: number) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      onLayout={(e) => onHeight?.(e.nativeEvent.layout.height + ctaSlot.bottomPushed)}
      style={{
        position: 'absolute',
        left: ctaSlot.side,
        right: ctaSlot.side,
        bottom: ctaSlot.bottomPushed + insets.bottom,
        gap: DOCK_GAP,
      }}
    >
      {children}
      {focus ? (
        <SessionButton
          label={focus.label}
          icon={focus.icon}
          tone="float"
          height={FOCUS_HEIGHT}
          radius={20}
          accessibilityHint={focus.hint}
          onPress={focus.onPress}
        >
          {focus.caption ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 14, color: palette.inkSecondary, flexShrink: 1 }}
            >
              {`· ${focus.caption}`}
            </Text>
          ) : null}
        </SessionButton>
      ) : null}
      {primary ? (
        <SessionButton
          label={primary.label}
          icon={primary.icon}
          tone="gradient"
          height={ctaSlot.height}
          fontSize={17}
          onPress={primary.onPress}
        />
      ) : null}
    </View>
  );
}

export type SessionButtonTone =
  'chip' | 'gradient' | 'ink' | 'success' | 'danger' | 'outline' | 'float';

/**
 * One labelled session button. `tone`:
 *   chip      ink at 7 % — every secondary action
 *   gradient  the commit fill — `Log` on the next set, `Skip`, `Done`, the primary
 *   ink       a light fill, dark text — the one emphasised non-commit (`Start now`)
 *   success   the done tint — `Done ✓` on a logged row
 *   danger    coral on coral — `Remove`, `Stop rounds`
 *   outline   a 1.5 dp c2 edge
 *   float     the outline on an opaque surface — `Focus mode`, which floats over
 *             the list and must not let a row's text show through it
 */
export function SessionButton({
  label,
  onPress,
  tone = 'chip',
  height = 64,
  flex = false,
  width,
  icon,
  fontSize = 16,
  numeric = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  radius,
  children,
}: {
  label: string;
  onPress: () => void;
  tone?: SessionButtonTone;
  height?: number;
  /** Share the row with its siblings. */
  flex?: boolean | number;
  width?: number;
  icon?: IconName;
  fontSize?: number;
  /** Manrope tabular, for `−15 s` / `+ 2.5 kg`. */
  numeric?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Defaults to a pill. */
  radius?: number;
  /** Extra content after the label (a caption). */
  children?: ReactNode;
}) {
  const ink = buttonInk(tone);
  const surface: ViewStyle = {
    height,
    width,
    flex: flex === true ? 1 : flex === false ? undefined : flex,
    borderRadius: radius ?? height / 2,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    gap: 8,
    opacity: disabled ? 0.4 : 1,
    ...buttonSurface(tone),
  };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={disabled ? { disabled } : undefined}
      style={(state) => [surface, disabled ? null : pressedStyle(state)]}
    >
      {tone === 'gradient' ? <GradientFill radius={radius ?? height / 2} /> : null}
      {icon ? <Icon name={icon} size={fontSize + 3} color={ink ?? palette.ink} /> : null}
      {/* The danger hue reaches this label through its class, never an import:
          `lib/destructive.ts` keeps the token itself to the confirm sheet. */}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        className={tone === 'danger' ? 'text-danger' : undefined}
        style={{
          ...(numeric
            ? numFont(700)
            : uiFont(tone === 'chip' || tone === 'outline' || tone === 'float' ? 600 : 700)),
          fontSize,
          ...(ink ? { color: ink } : null),
        }}
      >
        {label}
      </Text>
      {children}
    </Pressable>
  );
}

/** The label's colour; undefined = the `text-danger` class carries it. */
function buttonInk(tone: SessionButtonTone): string | undefined {
  switch (tone) {
    case 'gradient':
    case 'ink':
      return onFill;
    case 'success':
      return palette.acc;
    case 'danger':
      return undefined;
    default:
      return palette.ink;
  }
}

function buttonSurface(tone: SessionButtonTone): ViewStyle {
  switch (tone) {
    case 'gradient':
      return {};
    case 'ink':
      return { backgroundColor: palette.ink };
    case 'success':
      return { backgroundColor: success.fill, borderWidth: 1, borderColor: success.border };
    case 'danger':
      return { backgroundColor: dangerTint.fill };
    case 'outline':
      return { borderWidth: 1.5, borderColor: palette.green };
    case 'float':
      return { borderWidth: 1.5, borderColor: palette.green, backgroundColor: palette.surfaceAlt };
    default:
      return { backgroundColor: chip };
  }
}
