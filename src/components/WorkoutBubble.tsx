/**
 * WorkoutBubble — Home's Next up card at a tenth of its size, once it has
 * scrolled away, and the progress ring it shares with the resume card.
 *
 * Split out of `screens/HomeScreen.tsx` (4.1) so the screen stays composition;
 * the capsule shell itself is `FloatingBubble`. Mid-workout the same capsule
 * changes on the fly: the badge becomes the share done with a ring filling
 * around it, the kicker ticks the elapsed clock, and `Start` becomes `Resume`.
 * Both are words since 4.1 — the bare ▶ was the screen's last icon-only button.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';

import { FloatingBubble } from './FloatingBubble';
import { usePressScale } from './motion';
import { Pressable } from './Pressable';
import { RollingNumber, RollingPhrase } from './RollingNumber';
import { RunningText } from './RunningText';
import { useMotionScale } from '../hooks/useMotionScale';
import { useT } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import { formatElapsed } from '../lib/units';
import { curve, gradientFill, motion, onFill, palette, tint } from '../theme/tokens';
import type { RoutineChoice, WorkoutInProgress } from '../screens/HomeScreen';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * A progress ring whose arc TRAVELS to its share (`motion.ring`), for the
 * in-progress card and the bubble's badge. JS-driven: `strokeDashoffset` is an
 * SVG prop, not a transform.
 */
export function ProgressDial({
  fraction,
  size,
  stroke,
  track = palette.greenDim,
  children,
}: {
  fraction: number;
  size: number;
  stroke: number;
  /** Null for no track at all — the bubble's badge draws only the arc. */
  track?: string | null;
  children?: ReactNode;
}) {
  const scale = useMotionScale();
  const clamped = Math.max(0, Math.min(1, fraction));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const v = useRef(new Animated.Value(clamped)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: clamped,
      duration: motion.ring * scale,
      easing: curve(motion.ease),
      useNativeDriver: false,
    }).start();
  }, [clamped, scale, v]);
  const ringOffset = useMemo(
    () => v.interpolate({ inputRange: [0, 1], outputRange: [length, 0] }),
    [length, v],
  );
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg
        width={size}
        height={size}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        {track ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={track}
            strokeWidth={stroke}
          />
        ) : null}
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={palette.greenBright}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={ringOffset}
        />
      </Svg>
      {children}
    </View>
  );
}

/**
 * THE WORKOUT BUBBLE — the hero at a tenth of its size.
 *
 *   ╭──────────────────────────────────────────╮
 *   │ ( #92 )  UP NEXT · WORKOUT      ( Start ) │
 *   │          Pull + swimming (tensi░          │
 *   │          5 exercises · 17 sets            │
 *   ╰──────────────────────────────────────────╯
 *
 * Mid-workout the same capsule changes on the fly: the badge becomes the share
 * done with a ring filling around it, the kicker ticks the elapsed clock, the
 * line counts sets as they are logged, and ▶ goes back to the session. The badge
 * and the text scroll back up to the hero they stand in for.
 */
export function WorkoutBubble({
  visible,
  inProgress,
  plan,
  number,
  onTop,
  onPlay,
}: {
  visible: boolean;
  inProgress: WorkoutInProgress | null;
  plan: RoutineChoice | null;
  number: number;
  onTop: () => void;
  onPlay: () => void;
}) {
  const t = useT();
  const fraction = inProgress && inProgress.total > 0 ? inProgress.done / inProgress.total : 0;
  const name = inProgress ? inProgress.title : (plan?.name ?? '');
  const spoken = inProgress
    ? `${t('In progress')}: ${name}, ${t('{done} of {total} sets', {
        done: inProgress.done,
        total: inProgress.total,
      })}. ${t('Back to the workout')}.`
    : `${t('Workout {number}', { number })}, ${name}, ${t('{exercises} exercises · {sets} sets', {
        exercises: plan?.exerciseCount ?? 0,
        sets: plan?.setCount ?? 0,
      })}. ${t('Start')}.`;

  return (
    <FloatingBubble
      visible={visible}
      width={338}
      /* The name column takes what the badge and the pill leave: a fixed 150
         clipped `Resume` off the capsule's end on a 360 dp phone. */
      fill={1}
      contentStyle={{ gap: 10 }}
      accessibilityLabel={spoken}
    >
      <Pressable
        onPress={onTop}
        accessibilityRole="button"
        accessibilityLabel={t('Back to the top')}
        style={{
          width: 50,
          height: 50,
          borderRadius: 9999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tint(0.2),
          borderWidth: 1,
          borderColor: tint(0.38),
        }}
      >
        {inProgress ? (
          <View style={{ position: 'absolute', top: -1, left: -1 }}>
            <ProgressDial fraction={fraction} size={50} stroke={2.5} track={null} />
          </View>
        ) : null}
        <RollingNumber
          value={inProgress ? `${Math.round(fraction * 100)}%` : `#${number}`}
          lineHeight={18}
          duration={inProgress ? 600 : 800}
          style={{ fontSize: 14 }}
          className="font-bold text-green-bright"
        />
      </Pressable>

      <Pressable
        onPress={onTop}
        accessibilityRole="button"
        accessibilityLabel={t('Back to the top')}
      >
        <View className="flex-row items-center">
          <Text
            maxFontSizeMultiplier={1.3}
            numberOfLines={1}
            /* Gives way before the clock: an hour-long workout's clock ran out
               of the column onto the Start pill. */
            style={{ fontSize: 12.5, letterSpacing: 1.1, flexShrink: 1 }}
            className="font-semibold uppercase text-acc"
          >
            {inProgress ? `${t('In progress')} · ` : `${t('Up next')} · ${t('Workout')}`}
          </Text>
          {inProgress ? <TickingClockSmall startedAt={inProgress.startedAt} /> : null}
        </View>
        <RunningText
          text={name}
          fadeColor="#171C1A"
          containerStyle={{ marginTop: 2 }}
          maxFontSizeMultiplier={1.3}
          style={{ fontSize: 16, lineHeight: 20 }}
          className="font-semibold text-ink"
        />
        {inProgress ? (
          <RollingPhrase
            template={t('{done} of {total} sets', { total: inProgress.total })}
            values={{ done: inProgress.done }}
            lineHeight={16}
            duration={500}
            containerStyle={{ marginTop: 1 }}
            style={{ fontSize: 12.5 }}
            className="text-ink-muted"
          />
        ) : (
          <RollingPhrase
            template={t('{exercises} exercises · {sets} sets')}
            values={{ exercises: plan?.exerciseCount ?? 0, sets: plan?.setCount ?? 0 }}
            lineHeight={16}
            duration={500}
            containerStyle={{ marginTop: 1 }}
            style={{ fontSize: 12.5 }}
            className="text-ink-muted"
          />
        )}
      </Pressable>

      <BubbleStart
        onPress={onPlay}
        label={inProgress ? t('Resume') : t('Start')}
        spoken={inProgress ? t('Back to the workout') : t('Start {name}', { name })}
      />
    </FloatingBubble>
  );
}

/** The bubble's kicker clock: 10.5 px, in the accent, ticking. */
function TickingClockSmall({ startedAt }: { startedAt: string }) {
  const startMs = useMemo(() => new Date(startedAt).getTime(), [startedAt]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{ fontSize: 12.5, letterSpacing: 1.1 }}
      className="font-semibold tabular-nums text-acc"
    >
      {formatElapsed(Number.isFinite(startMs) ? now - startMs : 0)}
    </Text>
  );
}

/**
 * The bubble's `Start` (or `Resume`): a 44 dp gradient pill with the word in
 * it. It was a bare ▶ in a circle until 4.1 — the one icon-only button left on
 * this screen. Sinks to 0.94.
 */
function BubbleStart({
  onPress,
  label,
  spoken,
}: {
  onPress: () => void;
  label: string;
  spoken: string;
}) {
  const press = usePressScale(0.94);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={spoken}
    >
      <Animated.View
        style={{
          height: 44,
          borderRadius: 9999,
          overflow: 'hidden',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingLeft: 10,
          paddingRight: 14,
          transform: press.style.transform,
        }}
      >
        <LinearGradient
          {...gradientFill()}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <SolidPlay size={14} color={onFill} />
        <Text maxFontSizeMultiplier={1.3} style={{ ...uiFont(700), fontSize: 14, color: onFill }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * The repo's ▶, FILLED, as the floating action draws it. `Icon` strokes only,
 * and an outlined triangle at 15–18 dp reads as a hollow glyph on a pill that
 * is otherwise solid. Nudged 2 dp right onto the circle's optical centre.
 */
function SolidPlay({ size, color }: { size: number; color: string }) {
  return (
    <View style={{ marginLeft: 2 }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d="M8 5.5l11 6.5-11 6.5z"
          fill={color}
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
