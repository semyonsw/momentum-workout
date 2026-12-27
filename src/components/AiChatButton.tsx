/**
 * AiChatButton — the one button that means "talk to the assistant".
 *
 *   ( ✦ AI )•        ← 46 dp tall, the AI colours; the pink dot = key connected
 *
 * ── WHY IT EXISTS ─────────────────────────────────────────────────────────
 *
 * 4.1 moved the way into the chat to the `AI coach` card on the home screen,
 * and that card hides itself — on `Hide`, and for good after the first chat
 * (`AiEntryCard`). From then on the chat was two screens deep in Settings,
 * while the card's own hint promised "the sparkle at the top stays the way in".
 * This is that sparkle: a pill a header can hold next to its other pills, so
 * the chat is always one tap from the screen it belongs to.
 *
 * ── WHY A PILL THAT SAYS `AI` ─────────────────────────────────────────────
 *
 * See `AiPill` in `AiOrb.tsx`. In short: a sparkle alone is decoration; the
 * letters are the name. Fixed colours (`ai` in `theme/tokens.ts`) rather than
 * the theme's, so it never blends into the green pills beside it.
 *
 * The target is the pill itself, at least 46 × 46, plus a hit slop — the face
 * decides the width (`AI` and nothing else), never less than its height.
 * Whether a key has passed its test is said twice: the dot for the eye, and the
 * button's `accessibilityValue` for the screen reader. Tapping without a key is
 * still right — the shell's `openAi` sends that tap to the key screen.
 */

import { Animated } from 'react-native';

import { AI_PILL_HEIGHT, AiPill } from './AiOrb';
import { BubblePressable } from './bubbles';
import { usePressScale } from './motion';
import { useT } from '../hooks/useT';
import { ai, radius } from '../theme/tokens';

export function AiChatButton({
  onPress,
  lit = false,
  label,
}: {
  onPress: () => void;
  /** A key has passed its test. */
  lit?: boolean;
  /** Spoken; defaults to `Open AI chat`. */
  label?: string;
}) {
  const t = useT();
  const press = usePressScale(0.94);
  return (
    <BubblePressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={6}
      radius="pill"
      bubbleColor={ai.glyph}
      accessibilityRole="button"
      accessibilityLabel={label ?? t('Open AI chat')}
      accessibilityValue={{ text: lit ? t('Connected') : t('Not connected yet') }}
      // Not clipped: the stars sit a few dp outside the pill.
      style={{ height: AI_PILL_HEIGHT, minWidth: AI_PILL_HEIGHT, borderRadius: radius.pill }}
    >
      <Animated.View style={press.style}>
        <AiPill word={t('AI')} lit={lit} />
      </Animated.View>
    </BubblePressable>
  );
}
