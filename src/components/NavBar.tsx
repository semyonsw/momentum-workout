/**
 * NavBar — Workout · Quick start · History, the family design's bar (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │                    ╭───╮                     │
 *   │   ⫿⫿              │ + │            ⟲         │
 *   │  Workout       Quick start      History     │
 *   └──────────────────────────────────────────────┘
 *
 * ── TWO PLACES AND ONE ACTION ─────────────────────────────────────────────
 *
 * `lib/sectionNav.ts` has the model and the why: the two roots sit at the
 * ends, and the middle is not a place but `Quick start` — a 56 dp gradient
 * circle raised 26 dp into the page, ringed in the page colour so it reads as
 * lifted rather than pasted on. It resumes a running workout rather than
 * starting a second one; the bar only reports the tap (`onQuickStart`) and the
 * shell decides (`quickStartAction`).
 *
 * ── EVERY ITEM IS NAMED, AND THE ACTIVE ONE IS SAID TWICE ─────────────────
 *
 * Glyph and word, 12.5 px, on every item. The active root is `acc` in both its
 * glyph and its word and at 600; the other is `inkMuted` at 500 — a colour
 * change PLUS a weight change, so the lit item is not told apart by hue alone.
 * Quick start's word is `ink`: it is always available, never "active".
 *
 * ── FLAT, FULL WIDTH ──────────────────────────────────────────────────────
 *
 * 4.0's floating glass pill and its liquid blob are gone: the family design is
 * a full-width bar, near-opaque (`glassTier.bar`) on one hairline, so nothing
 * scrolling under it can be read through it. Hidden on every pushed screen and
 * under a sheet; it drops away in 380 ms and rises 160 ms after a root
 * arrives, so the section is on screen before the chrome is. Reanimated, on
 * the UI thread — a JS-thread slide here stutters on every tap.
 */

import { memo, useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubblePressable } from './bubbles';
import { Icon, type IconName } from './Icon';
import { GradientFill } from './primitives';
import { pressedStyle } from './motion';
import { useOverlayOpen } from './overlay';
import { useT } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import { NAV_LABEL, type SectionTab } from '../lib/sectionNav';
import { glassTier, navBar, onFill, palette } from '../theme/tokens';

const GLYPH: Record<SectionTab, IconName> = {
  Workout: 'dumbbell',
  History: 'history',
};

const RISE = Easing.bezier(0.34, 1.45, 0.64, 1);
const DROP = Easing.bezier(0.5, 0, 0.75, 0);

/** How far a hidden bar sits below its place. Past the bar and the raised circle. */
const HIDDEN_DROP = 140;
/** The page-coloured ring that lifts the circle off the bar. */
const RING = 6;
/** Each item's minimum width — a 64 dp target even with a short label. */
const ITEM_MIN = 64;
/** The bar's own top padding above each glyph. */
const ITEM_TOP = 8;
/**
 * How far the circle and its ring rise above the bar's top edge: the circle's
 * `navBar.raise` (26, measured from the items' padded top as in the design)
 * plus the ring.
 */
const OVERHANG = navBar.raise + RING;

interface NavBarProps {
  /** The roots, in bar order (`SECTIONS`): the first goes left, the second right. */
  sections: readonly SectionTab[];
  active: SectionTab;
  /**
   * False under a pushed screen. A sheet being up hides it too, but that is
   * read here rather than passed in: the overlay count is subscribed to by THIS
   * component, so a sheet opening re-renders the bar and not the shell.
   */
  visible: boolean;
  onSelect: (tab: SectionTab) => void;
  /**
   * The middle item. Optional only so an older caller still compiles; without
   * it the bar draws the two roots and no circle.
   */
  onQuickStart?: () => void;
}

function NavBarComponent({
  sections,
  active,
  visible: onRoute,
  onSelect,
  onQuickStart,
}: NavBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const visible = onRoute && !overlayOpen;

  const shown = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    shown.value = visible
      ? withDelay(160, withTiming(1, { duration: 520, easing: RISE }))
      : withTiming(0, { duration: 380, easing: DROP });
  }, [shown, visible]);

  const barStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.value * 1.4),
    transform: [{ translateY: (1 - shown.value) * HIDDEN_DROP }],
  }));

  const [left, right] = sections;

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          /* Tall enough to hold the raised circle INSIDE the view: Android does
             not deliver a touch to the part of a child outside its parent, so a
             circle poking out of a 76 dp bar would lose its top. */
          height: OVERHANG + navBar.height + insets.bottom,
          paddingTop: OVERHANG,
          paddingBottom: insets.bottom,
          paddingHorizontal: 48,
          flexDirection: 'row',
          justifyContent: 'space-around',
          alignItems: 'flex-start',
        },
        barStyle,
      ]}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          top: OVERHANG,
          backgroundColor: glassTier.bar.tint,
          borderTopWidth: 1,
          borderTopColor: palette.hairline,
        }}
      />
      {left ? (
        <RootItem
          section={left}
          label={t(NAV_LABEL[left])}
          active={left === active}
          onSelect={onSelect}
        />
      ) : null}
      {onQuickStart ? (
        <QuickStartItem label={t(NAV_LABEL.QuickStart)} onPress={onQuickStart} />
      ) : null}
      {right ? (
        <RootItem
          section={right}
          label={t(NAV_LABEL[right])}
          active={right === active}
          onSelect={onSelect}
        />
      ) : null}
    </Animated.View>
  );
}

/**
 * Memoized, and handed the section rather than a bound closure, so the items
 * only re-render when one of them changes state.
 */
export const NavBar = memo(NavBarComponent);

const RootItem = memo(function RootItem({
  section,
  label,
  active,
  onSelect,
}: {
  section: SectionTab;
  label: string;
  active: boolean;
  onSelect: (tab: SectionTab) => void;
}) {
  const colour = active ? palette.acc : palette.inkMuted;
  return (
    <BubblePressable
      onPress={() => onSelect(section)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8 }}
      style={pressedStyle}
    >
      <View style={{ minWidth: ITEM_MIN, paddingTop: ITEM_TOP, alignItems: 'center', gap: 4 }}>
        <Icon name={GLYPH[section]} size={24} color={colour} />
        <NavLabel label={label} colour={colour} weight={active ? 600 : 500} />
      </View>
    </BubblePressable>
  );
});

function QuickStartItem({ label, onPress }: { label: string; onPress: () => void }) {
  const size = navBar.circle + RING * 2;
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [pressedStyle(state), { marginTop: ITEM_TOP - OVERHANG }]}
    >
      <View style={{ minWidth: ITEM_MIN, alignItems: 'center' }}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: palette.bg,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 4 - RING,
          }}
        >
          <View
            style={{
              width: navBar.circle,
              height: navBar.circle,
              borderRadius: navBar.circle / 2,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <GradientFill />
            <Icon name="plus" size={24} color={onFill} />
          </View>
        </View>
        <NavLabel label={label} colour={palette.ink} weight={600} />
      </View>
    </BubblePressable>
  );
}

/** The name under a glyph. 12.5 is the floor; a giant system font clips rather than shrinks. */
function NavLabel({ label, colour, weight }: { label: string; colour: string; weight: 500 | 600 }) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.15}
      importantForAccessibility="no"
      accessibilityElementsHidden
      style={{ ...uiFont(weight), fontSize: 12.5, lineHeight: 16, color: colour }}
    >
      {label}
    </Text>
  );
}
