/**
 * SettingsKit — the handful of 4.1 parts the Settings page and the AI coach
 * screens are composed from.
 *
 *   Training                                   ← SectionHeading (17 / 600)
 *   ╭──────────────────────────────────────────╮
 *   │ Rest between sets             2:30     › │  ← ListRow (from primitives)
 *   │ Start rest timer automatically  On  (●)  │  ← OnOffRow
 *   ╰──────────────────────────────────────────╯  ← SettingsCard
 *
 *   Rest between sets              2:30        ← LabelledStepper, in a
 *   ( 15 s less )        ( 15 s more )            ValueSheet
 *
 * ── WHY A KIT AND NOT MORE PRIMITIVES ─────────────────────────────────────
 *
 * `primitives.tsx` is shared by every screen and owned by the foundation; these
 * are the shapes only the settings-like pages use (a switch that SAYS on or
 * off, a stepper whose buttons are words). They live together so the three
 * pages that use them — Settings, AI coach settings and the AI review — cannot
 * drift into three versions of one row.
 *
 * `OnOffRow` prints "On"/"Off" beside the switch: the family rule that a state
 * is never colour alone, and a switch's track colour is exactly that.
 * `LabelledStepper` replaces the glyph-only `−`/`+` circles (`StepperRow`)
 * with two pills that carry their amount — see `lib/settingsDisplay.ts`.
 */

import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import { Card, PrimaryButton, Separator, Toggle } from './primitives';
import { Sheet, SheetCancel } from './Sheet';
import { SheetPortal } from './SheetPortal';
import { useT } from '../hooks/useT';
import { numFont, uiFont } from '../lib/fonts';
import { onOffLabel } from '../lib/settingsDisplay';
import { chip, ctaSlot, palette, radius, success } from '../theme/tokens';

/** The page gutter — the design's 20. */
export const GUTTER = 20;

/** A section's heading: the design's h2, 17 / 600, over its card. */
export function SectionHeading({ children, first = false }: { children: string; first?: boolean }) {
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={1.3}
      style={{
        ...uiFont(600),
        fontSize: 17,
        lineHeight: 22,
        color: palette.ink,
        marginHorizontal: GUTTER,
        marginTop: first ? 8 : 28,
        marginBottom: 8,
      }}
    >
      {children}
    </Text>
  );
}

/** The card a section's rows sit in, at the page gutter. */
export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <View style={{ marginHorizontal: GUTTER }}>
      <Card>{children}</Card>
    </View>
  );
}

/** The hairline between two rows of a card. */
export const RowDivider = () => <Separator />;

/** A faint line of explanation under a card or a row. */
export function Note({ children, inset = true }: { children: string; inset?: boolean }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{
        ...uiFont(400),
        fontSize: 13,
        lineHeight: 18,
        color: palette.inkMuted,
        marginHorizontal: inset ? GUTTER : 0,
        marginTop: 8,
      }}
    >
      {children}
    </Text>
  );
}

/**
 * A switch that says what it is set to: label, optional hint, the word "On" or
 * "Off", then the switch. The whole row is the target, not only the switch.
 */
export function OnOffRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const t = useT();
  return (
    <View className="min-h-[56px] flex-row items-center px-lg py-md" style={{ gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: palette.ink }}>
          {label}
        </Text>
        {hint ? (
          <Text
            style={{
              ...uiFont(400),
              fontSize: 13,
              lineHeight: 18,
              marginTop: 2,
              color: palette.inkMuted,
            }}
          >
            {hint}
          </Text>
        ) : null}
      </View>
      <Text
        style={{
          ...uiFont(600),
          fontSize: 14,
          minWidth: 28,
          textAlign: 'right',
          color: value ? palette.ink : palette.inkMuted,
        }}
      >
        {onOffLabel(value, t)}
      </Text>
      <Toggle value={value} onChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/**
 * A 44 dp labelled pill — the card-sized secondary action (`Skip`, `Show`,
 * `Delete`). `success` is the outlined green of an action that adds or applies.
 */
export function SmallPill({
  label,
  onPress,
  tone = 'chip',
  disabled = false,
  accessibilityLabel,
  grow = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'chip' | 'success';
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Share a row equally with its neighbours. */
  grow?: boolean;
}) {
  const ok = tone === 'success';
  return (
    <BubblePressable
      onPress={onPress}
      disabled={disabled}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={disabled ? { disabled } : undefined}
      style={(state) => [
        pressedStyle(state),
        {
          flex: grow ? 1 : undefined,
          height: 44,
          paddingHorizontal: 16,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: ok ? success.fill : chip,
          borderWidth: ok ? 1 : 0,
          borderColor: ok ? success.border : 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={{ ...uiFont(600), fontSize: 14, color: ok ? palette.greenBright : palette.ink }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * A number and the two worded buttons that change it.
 *
 *   Sets                                   4
 *   ( 1 fewer )                 ( 1 more )
 *
 * `onType`, when given, makes the number itself a button that types an exact
 * value — said under it as "Tap the number to type it", because a tap nobody
 * is told about is a hidden control.
 */
export function LabelledStepper({
  label,
  value,
  lessLabel,
  moreLabel,
  onLess,
  onMore,
  onType,
  disabled = false,
  highlight = false,
  note,
}: {
  label: string;
  value: string;
  lessLabel: string;
  moreLabel: string;
  onLess: () => void;
  onMore: () => void;
  onType?: () => void;
  /** The app owns this number (a ladder's reps, a bodyweight exercise's load). */
  disabled?: boolean;
  /** The value differs from what it was — drawn in the accent, with `note` saying so. */
  highlight?: boolean;
  note?: string;
}) {
  const t = useT();
  const number = (
    <Text
      numberOfLines={1}
      style={{
        ...numFont(700),
        fontSize: 24,
        lineHeight: 30,
        color: highlight ? palette.greenBright : palette.ink,
      }}
    >
      {value}
    </Text>
  );
  return (
    <View style={{ paddingVertical: 12, gap: 10, opacity: disabled ? 0.5 : 1 }}>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: palette.ink }}>
            {label}
          </Text>
          {note ? (
            <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}>
              {note}
            </Text>
          ) : null}
        </View>
        {onType && !disabled ? (
          <BubblePressable
            onPress={onType}
            radius={radius.row}
            accessibilityRole="button"
            accessibilityLabel={t('Type {label}, now {value}', { label, value })}
            style={pressedStyle}
          >
            {number}
          </BubblePressable>
        ) : (
          number
        )}
      </View>
      <View className="flex-row" style={{ gap: 8 }}>
        <SmallPill
          label={lessLabel}
          onPress={onLess}
          disabled={disabled}
          accessibilityLabel={`${label}: ${lessLabel}`}
          grow
        />
        <SmallPill
          label={moreLabel}
          onPress={onMore}
          disabled={disabled}
          accessibilityLabel={`${label}: ${moreLabel}`}
          grow
        />
      </View>
    </View>
  );
}

/**
 * The sheet a value row opens: a title, whatever controls it holds, and `Done`.
 * Every change is written as it is pressed, so `Done` only closes.
 *
 * Portalled: these sheets are opened from rows inside the Settings scroll, and a
 * sheet drawn there fills the scroll's content instead of the screen — the 4.1.0
 * bug where the rest sheet sat under the page (`SheetPortal.tsx`).
 */
export function ValueSheet({
  title,
  onDismiss,
  children,
}: {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <SheetPortal>
      <Sheet title={title} onDismiss={onDismiss}>
        {children}
        <View style={{ marginTop: 16 }}>
          <SheetCancel label={t('Done')} onDismiss={onDismiss} variant="ghost" />
        </View>
      </Sheet>
    </SheetPortal>
  );
}

/** A full-width secondary or danger pill in the page gutter. */
export function PagePill({
  label,
  onPress,
  variant = 'secondary',
}: {
  label: string;
  onPress: () => void;
  variant?: 'secondary' | 'danger';
}) {
  return (
    <View style={{ marginHorizontal: GUTTER, marginTop: 10 }}>
      <PrimaryButton label={label} onPress={onPress} variant={variant} />
    </View>
  );
}

/** `PinnedCta`'s height, its gap and 32 of air — before the safe area under it. */
const PINNED_CTA_CLEARANCE = ctaSlot.height + ctaSlot.bottomPushed + 32;

/**
 * What a scroll must leave under its last row to clear `PinnedCta`. The pill
 * sits above the SAFE AREA, so the clearance carries the inset too: 4.1.0's
 * constant left it out, and on a phone with three-button navigation (48 dp)
 * the pill covered the foot of the AI review and AI settings pages.
 */
export function usePinnedCtaClearance(): number {
  return PINNED_CTA_CLEARANCE + useSafeAreaInsets().bottom;
}

/**
 * The screen's ONE primary action: the full-width 60 dp gradient pill, pinned
 * at the foot of a pushed screen above the safe area — the same place on
 * every screen (`ctaSlot`).
 */
export function PinnedCta({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: ctaSlot.side,
        right: ctaSlot.side,
        bottom: ctaSlot.bottomPushed + insets.bottom,
      }}
    >
      <PrimaryButton label={label} onPress={onPress} disabled={disabled} />
    </View>
  );
}
