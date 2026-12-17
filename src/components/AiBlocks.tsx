/**
 * AiBlocks — how each kind of chat message is drawn.
 *
 *   UserBubble    what was asked, right-aligned, an ink bubble (4.1)
 *   TextAnswer    a card bubble: "AI coach", then a short paragraph
 *   SummaryCard   up to three stats, bars, rows in a well, notes
 *   Typing        three dots, and how much of the log is being read
 *   ErrorAnswer   one sentence, and `Try again`
 *
 * ── A SUMMARY IS DRAWN IN THE APP'S OWN VOCABULARY ─────────────────────────
 *
 * The stats are the hero's `HeroStat` at a smaller step, the bars are the one
 * gradient the ✓ marks use (the tallest bar only, because one lit thing per card
 * is the rule), and the rows sit in a `well` the way the home screen's Recent
 * list does. An answer from the assistant should read as another screen of this
 * app rather than as a pasted web page — which is also why every value is
 * tabular and nothing here carries a colour the palette does not have.
 *
 * `trend: down` is `ink-muted` and not red, for the reason `trending-down` is:
 * green means progress in this app, and its absence is not an alarm.
 */

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { BubblePressable } from './bubbles';
import { GlassSurface } from './glass';
import { Icon } from './Icon';
import { pressedStyle } from './motion';
import { useMotionScale } from '../hooks/useMotionScale';
import { useT } from '../hooks/useT';
import type { SummaryBlock } from '../lib/ai/aiSchema';
import { uiFont } from '../lib/fonts';
import { statFontSize } from '../lib/stepperFont';
import {
  card,
  chip,
  glassTier,
  gradientFill,
  greenSteps,
  onFill,
  palette,
  radius,
} from '../theme/tokens';

/** "AI coach" in the accent — the name every answer opens with (4.1: words, not caps). */
function AnswerKicker({ children }: { children: string }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{ ...uiFont(600), fontSize: 13, lineHeight: 18, marginBottom: 4 }}
      className="text-green-bright"
    >
      {children}
    </Text>
  );
}

/** The answer's bubble: the card, with the corner nearest the speaker tucked in. */
function AnswerBubble({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        maxWidth: '94%',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 20,
        borderBottomLeftRadius: 6,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      {children}
    </View>
  );
}

export function UserBubble({ text }: { text: string }) {
  return (
    <View
      style={{
        alignSelf: 'flex-end',
        maxWidth: '82%',
        backgroundColor: palette.ink,
        borderRadius: 20,
        borderBottomRightRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <Text style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: onFill }}>{text}</Text>
    </View>
  );
}

export function TextAnswer({ text }: { text: string }) {
  const t = useT();
  return (
    <AnswerBubble>
      <AnswerKicker>{t('AI coach')}</AnswerKicker>
      <Text style={{ ...uiFont(400), fontSize: 15, lineHeight: 21, color: palette.ink }}>
        {text}
      </Text>
    </AnswerBubble>
  );
}

/** `187 400` → `187k`: a bar's label has room for four characters. */
function compact(value: number): string {
  if (value >= 10_000) return `${Math.round(value / 1000)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(value * 10) / 10);
}

const BAR_HEIGHT = 58;

export function SummaryCard({ block }: { block: SummaryBlock }) {
  /* Scaled to the tallest bar, whatever its size: the floor of 1 drew rates and
     fractions (0.2, 0.4) at a fifth of the height and lit none of them as top. */
  const peak = block.bars ? Math.max(0, ...block.bars.map((b) => b.value)) : 0;
  const max = peak > 0 ? peak : 1;
  return (
    <GlassSurface tier="card" radius={radius.card} shadow="e1" flat>
      <View style={{ padding: 16 }}>
        {block.title ? <AnswerKicker>{block.title}</AnswerKicker> : null}

        {block.stats ? (
          <View className="mt-sm flex-row">
            {block.stats.map((stat) => (
              <View key={stat.label} className="flex-1 pr-sm">
                <Text
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  style={{ fontSize: 12.5, letterSpacing: 1 }}
                  className="font-semibold uppercase text-ink-faint"
                >
                  {stat.label}
                </Text>
                <Text
                  numberOfLines={1}
                  /* Sized from the value, not `adjustsFontSizeToFit`: in a
                     flex-1 cell Android fits it before the row has a width,
                     and the number opened at its smallest. */
                  style={{ fontSize: statFontSize(stat.value), lineHeight: 24 }}
                  className="mt-[2px] font-semibold tabular-nums text-ink"
                >
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {block.bars ? (
          <View className="mt-lg flex-row items-end" style={{ gap: 6 }}>
            {block.bars.map((bar, index) => {
              const top = bar.value === max;
              return (
                <View key={`${bar.label}-${index}`} className="flex-1 items-center">
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 12.5 }}
                    className={[
                      'mb-xs tabular-nums',
                      top ? 'text-green-bright' : 'text-ink-faint',
                    ].join(' ')}
                  >
                    {compact(bar.value)}
                  </Text>
                  <View
                    style={{
                      width: '100%',
                      height: Math.max(3, Math.round((bar.value / max) * BAR_HEIGHT)),
                      borderRadius: 6,
                      overflow: 'hidden',
                      backgroundColor: top ? undefined : greenSteps()[0],
                    }}
                  >
                    {top ? (
                      <LinearGradient
                        {...gradientFill()}
                        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                      />
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 12.5 }}
                    className="mt-xs text-ink-faint"
                  >
                    {bar.label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        {block.rows ? (
          <GlassSurface tier="well" radius={14} flat className="mt-lg">
            {block.rows.map((row, index) => (
              <View
                key={`${row.label}-${index}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderTopWidth: index > 0 ? 1 : 0,
                  borderTopColor: palette.hairline,
                }}
              >
                <View className="flex-1 pr-sm">
                  <Text numberOfLines={1} style={{ fontSize: 14 }} className="text-ink">
                    {row.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="mt-[1px] text-[12.5px] tabular-nums text-ink-faint"
                  >
                    {row.value}
                  </Text>
                </View>
                {row.trend === 'up' || row.trend === 'down' ? (
                  <View style={{ marginRight: 6 }}>
                    <Icon
                      name={row.trend === 'up' ? 'trending-up' : 'trending-down'}
                      size={14}
                      color={row.trend === 'up' ? palette.greenBright : palette.inkMuted}
                    />
                  </View>
                ) : null}
                {row.delta ? (
                  <Text
                    numberOfLines={1}
                    style={{ minWidth: 48, textAlign: 'right', fontSize: 13 }}
                    className={[
                      'font-semibold tabular-nums',
                      row.trend === 'up' ? 'text-green-bright' : 'text-ink-muted',
                    ].join(' ')}
                  >
                    {row.delta}
                  </Text>
                ) : null}
              </View>
            ))}
          </GlassSurface>
        ) : null}

        {block.notes ? (
          <View className="mt-md">
            {block.notes.map((note, index) => (
              <View key={index} className="mt-sm flex-row">
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    marginTop: 8,
                    marginRight: 10,
                    backgroundColor: palette.greenBright,
                  }}
                />
                <Text style={{ fontSize: 14, lineHeight: 20 }} className="flex-1 text-ink-muted">
                  {note}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </GlassSurface>
  );
}

/** One dot, lifting on a 1.2 s cycle a third of a beat after the one before it. */
function Dot({ delay }: { delay: number }) {
  const scale = useMotionScale();
  const v = useRef(new Animated.Value(scale === 0 ? 1 : 0)).current;
  useEffect(() => {
    if (scale === 0) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: 240,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(720 - delay),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, scale, v]);
  // Built once: the chat re-renders while it streams, and a fresh interpolation
  // node per render makes the dot detach and re-attach its native graph.
  const nodes = useMemo(
    () => ({
      opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
      rise: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }),
    }),
    [v],
  );
  return (
    <Animated.View
      style={{
        width: 6,
        height: 6,
        marginHorizontal: 2.5,
        borderRadius: 3,
        backgroundColor: palette.greenBright,
        opacity: nodes.opacity,
        transform: [{ translateY: nodes.rise }],
      }}
    />
  );
}

export function Typing({ caption }: { caption: string }) {
  return (
    <View className="flex-row items-center">
      <View
        style={{
          height: 36,
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: glassTier.card.border,
          backgroundColor: glassTier.card.tint,
        }}
        className="flex-row items-center"
      >
        <Dot delay={0} />
        <Dot delay={160} />
        <Dot delay={320} />
      </View>
      <Text className="ml-md text-label text-ink-faint">{caption}</Text>
    </View>
  );
}

export function ErrorAnswer({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <AnswerBubble>
      <AnswerKicker>{t('AI coach')}</AnswerKicker>
      <Text style={{ ...uiFont(400), fontSize: 15, lineHeight: 21, color: palette.inkSecondary }}>
        {text}
      </Text>
      {onRetry ? (
        <BubblePressable
          onPress={onRetry}
          radius="pill"
          accessibilityRole="button"
          accessibilityLabel={t('Try again')}
          style={(state) => [
            pressedStyle(state),
            {
              marginTop: 10,
              height: 44,
              paddingHorizontal: 18,
              borderRadius: radius.pill,
              justifyContent: 'center',
              alignSelf: 'flex-start',
              backgroundColor: chip,
            },
          ]}
        >
          <Text style={{ ...uiFont(600), fontSize: 14, color: palette.ink }}>{t('Try again')}</Text>
        </BubblePressable>
      ) : null}
    </AnswerBubble>
  );
}
