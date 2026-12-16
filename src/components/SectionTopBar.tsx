/**
 * SectionTopBar — the strip at the top of a section root.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ WORKOUT                       ( ✦ AI coach ) │
 *   │ SETTINGS                                     │
 *   └──────────────────────────────────────────────┘
 *
 * ── THE CORNER USED TO BE A ROW OF DESTINATIONS ───────────────────────────
 *
 * Until 4.0 the Workout corner held three captioned 46 dp circles — the AI
 * coach, `Routines & exercises` and the ⟲ history — because those were the
 * places in the section that were not its content. The routines and the
 * history are roots on the bar now (`lib/sectionNav.ts`), where a newcomer
 * looks for places, so the ⟲ prop and the library glyph are gone and the corner
 * holds what is left: the assistant.
 *
 * ── THE ASSISTANT IS A LABELLED PILL ──────────────────────────────────────
 *
 * With the corner to itself there is room to say what it is in words BESIDE
 * the orb — `✦ AI coach` in one pill, one target — instead of a 12.5 px caption
 * under a circle. An orb nobody can name is an orb nobody taps; a pill that
 * reads `AI coach` is a button. Plain (non-AI) actions keep the 46 dp circle
 * with a caption under it, for a caller that ever needs one.
 *
 * ── THE CORNER HOLDS DESTINATIONS ONLY ─────────────────────────────────────
 *
 * Placement rule 1, and this component is where it is enforced: an action takes
 * an ICON and a caption NAMING ITS DESTINATION, and nothing else, so there is no
 * button-shaped way to put a word like `Save` up here. Every commit action in the app lives in the floating slot
 * (`components/glass.tsx`) instead — `right: 16, bottom: 92`, which on an 800 dp
 * phone is about 620 dp of diagonal closer to a right thumb than this corner.
 *
 * Settings' corner used to hold the `РУ | EN` language letters, the one
 * non-glyph here; 4.1 is English only and they are gone.
 *
 * ── IT IS A PANE NOW, AND THE CONTENT RUNS UNDER IT ────────────────────────
 *
 * Absolutely positioned, at the `bar` tier, with each section's scroll paying
 * `barInset.top` in padding rather than the bar claiming the space in the flow.
 * Together with the detached nav pill (`components/NavBar.tsx`) that is the
 * load-bearing half of the redesign: a list that visibly passes behind glass is
 * the only thing that tells the eye a bar is a LAYER and not a strip of chrome.
 *
 * ── THE ONE BUTTON THAT IS NOT GHOST GLASS ────────────────────────────────
 *
 * The assistant's pill carries the `AiOrb` — its own conic ring and sparkle,
 * in fixed colours that no theme uses — instead of a theme glyph. It is the one destination in the corner that is a conversation rather
 * than a place, so it has to stand apart from the app's own colours. An
 * action is the assistant's when it says `ai: true`, or, for the callers written
 * before that flag, when its glyph is the `sparkle` — nothing else uses it.
 *
 * ── WHY NOT `ScreenHeader` ─────────────────────────────────────────────────
 *
 * That one is for a screen you are INSIDE: it leads with back, and its kicker
 * reads as a place you can leave. A section root is somewhere you already are —
 * nothing to go back to, and the tab bar says where you are as well. So this is
 * the same type scale and the same safe-area handling with the two halves
 * swapped: no back, and a row of actions.
 */

import type { ReactNode } from 'react';
import { Animated, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiOrb } from './AiOrb';
import { Icon, type IconName } from './Icon';
import { BubblePressable } from './bubbles';
import { GlassBar, SpecularEdge } from './glass';
import { usePressScale } from './motion';
import { ai, glass, palette, radius, tint } from '../theme/tokens';

/** The v3 top buttons: 46 dp circles, 23 dp glyphs, 8 apart. */
const BUTTON = 46;
const GLYPH = 23;
const GAP = 8;
/** The row: a circle, 3 of air and a 16 dp caption line. */
const ROW = 66;
/** The prototype's ghost glyph — between `ink` and `inkMuted`, so an idle row reads as live. */
const GHOST_GLYPH = '#AEB9B3';

export interface TopBarAction {
  /** Stable across renders, so a row of three does not re-key on every tick. */
  key: string;
  icon: IconName;
  /** Spoken — the full name ("Open the AI coach"). */
  label: string;
  /**
   * The micro caption under the circle (redesign #9): the destination in a word
   * or two — `AI coach`, `Routines`, `Accounts`. Absent, the circle stands alone.
   */
  caption?: string;
  onPress: () => void;
  /** Lit, for an action that is currently the answer. */
  active?: boolean;
  /**
   * The whole circle lit, not just its glyph: the assistant's sparkle once a key
   * has passed its test. A green glyph alone says "selected"; a lit circle says
   * "this is switched on and waiting", which is what a connected assistant is.
   */
  lit?: boolean;
  /**
   * Drawn as the assistant's `AiOrb` rather than a ghost circle. Defaults to
   * `icon === 'sparkle'` — see the file header.
   */
  ai?: boolean;
}

interface SectionTopBarProps {
  /** The section's own name: 13 / ls 1.4 / 600, uppercase, ink-muted. */
  title: string;
  /** Second line, for a count or a total the section wants in the corner. */
  subtitle?: string;
  /** The corner's actions, left to right. */
  actions?: readonly TopBarAction[];
  /** Anything the corner cannot be — Settings' two letters. */
  trailing?: ReactNode;
}

export function SectionTopBar({ title, subtitle, actions = [], trailing }: SectionTopBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      // `zIndex` rather than order in the tree: the bar is declared BEFORE the
      // scroll in every screen that has one, because that is the reading order
      // of the file, and without this the list would paint straight over it.
      style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }}
    >
      <GlassBar>
        {/* The prototype's `padding: 34px 12px 8px 16px` around a 60 tall row,
            with its 34 of status bar being the real inset here. */}
        <View
          style={{ paddingTop: insets.top, paddingRight: 12, paddingBottom: 6, paddingLeft: 16 }}
        >
          <View style={{ height: ROW, flexDirection: 'row', alignItems: 'center', gap: GAP }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={{
                  fontSize: 13,
                  lineHeight: 16,
                  letterSpacing: 1.4,
                  fontWeight: '600',
                  textTransform: 'uppercase',
                  color: palette.inkMuted,
                }}
              >
                {title}
              </Text>
              {subtitle ? (
                <Text className="mt-xs text-label font-medium tabular-nums text-ink-muted">
                  {subtitle}
                </Text>
              ) : null}
            </View>

            {trailing}

            {actions.map((action) =>
              (action.ai ?? action.icon === 'sparkle') ? (
                <AiButton key={action.key} action={action} />
              ) : (
                <Captioned key={action.key} caption={action.caption}>
                  <TopBarButton action={action} />
                </Captioned>
              ),
            )}
          </View>
        </View>
      </GlassBar>
    </View>
  );
}

/**
 * A circle and its caption, stacked. The caption is NOT inside the pressable —
 * the circle is the 46 dp target and the caption names it — and it is hidden
 * from the screen reader, which already hears the circle's fuller `label`.
 */
function Captioned({ caption, children }: { caption?: string; children: ReactNode }) {
  if (!caption) return <>{children}</>;
  return (
    <View style={{ alignItems: 'center', minWidth: BUTTON }}>
      {children}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={{ marginTop: 3, fontSize: 12.5, lineHeight: 16, fontWeight: '600' }}
        className="text-ink-muted"
      >
        {caption}
      </Text>
    </View>
  );
}

/**
 * One 46 dp circle. The size is fixed here rather than passed, because the whole
 * argument for the row is that they are the same size — see the file header.
 */
function TopBarButton({ action }: { action: TopBarAction }) {
  const press = usePressScale(0.94);
  return (
    <BubblePressable
      onPress={action.onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={4}
      radius="pill"
      accessibilityRole="button"
      accessibilityState={{ selected: action.active }}
      accessibilityLabel={action.label}
      style={{ height: BUTTON, width: BUTTON, borderRadius: radius.pill }}
    >
      <Animated.View
        style={[
          {
            height: BUTTON,
            width: BUTTON,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.pill,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: action.lit ? glass.greenEdge : 'rgba(236,241,238,0.07)',
            backgroundColor: action.lit ? tint(0.16) : 'rgba(236,241,238,0.055)',
          },
          press.style,
        ]}
      >
        {/* No `BlurView` inside these. Three of them sit on a bar that is already
            the heaviest blur in the app; blurring a small circle against a
            surface that is itself blurred buys nothing the tint does not, and it
            would be more native layers on the one bar that is always on screen. */}
        <SpecularEdge
          color={action.lit ? 'rgba(236,241,238,0.12)' : 'rgba(236,241,238,0.10)'}
          radius={radius.pill}
        />
        <Icon
          name={action.icon}
          size={GLYPH}
          color={action.active || action.lit ? palette.acc : GHOST_GLYPH}
        />
      </Animated.View>
    </BubblePressable>
  );
}

/**
 * The assistant's button: the `AiOrb` and its caption side by side in one
 * 46 dp ghost pill, so the corner says `AI coach` in words at body size. `lit`
 * is not shown — the orb is always alive, whether a key is connected or not,
 * because the card under the hero is where "not connected yet" is said.
 */
function AiButton({ action }: { action: TopBarAction }) {
  const press = usePressScale(0.96);
  return (
    <BubblePressable
      onPress={action.onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={4}
      radius="pill"
      bubbleColor={ai.glyph}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      style={{ height: BUTTON, borderRadius: radius.pill }}
    >
      <Animated.View
        style={[
          {
            height: BUTTON,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingLeft: 5,
            paddingRight: action.caption ? 16 : 5,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: 'rgba(236,241,238,0.07)',
            backgroundColor: 'rgba(236,241,238,0.055)',
          },
          press.style,
        ]}
      >
        <AiOrb size={36} glyph={18} />
        {action.caption ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={{ fontSize: 15, lineHeight: 20, fontWeight: '600' }}
            className="text-ink"
          >
            {action.caption}
          </Text>
        ) : null}
      </Animated.View>
    </BubblePressable>
  );
}
