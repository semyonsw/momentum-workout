/**
 * Focus mode while a rest runs — the countdown, and the set it is counting for.
 *
 *                         ╭─────────╮
 *                      ╭──           ──╮
 *                     │      1:28       │   ← a 280 dp ring draining, 88 dp digits
 *                     │  BETWEEN SETS   │
 *                      ╰──           ──╯
 *                         ╰─────────╯
 *                  (−15) (+15) (⏸) ( Skip )
 *
 *                    ╭ UP NEXT · NEW MACHINE ─╮   ← rises from the bottom
 *                    │ Barbell row            │
 *                    │ 60 kg × 8 reps         │
 *                    ╰────────────────────────╯
 *
 * ── THE MOTION PASS MADE THE CLOCK A RING ─────────────────────────────────
 *
 * A 280 dp ring (stroke 10, `green-dim` track, `green-bright` fill with a soft
 * underlay glow) drains linearly over exactly the time left — re-anchored on
 * every `±15`, pause and resume — with the digits rolling in the middle. It
 * arrives by cross-fading and rising over the numbers DONE just logged, and the
 * Up-next card rises from the bottom a beat later, so the eye lands on the clock
 * first and on where to walk second.
 *
 * Three of focus mode's six states live here, and all three are the same layout:
 *
 *   • RUNNING — the countdown owns the screen.
 *   • FINAL TEN SECONDS — the ring's fill turns `ink`, the digits turn
 *     `green-bright`, and the ring PULSES once a second like the session pill.
 *     Colour, contrast and motion all change at once; nothing else on the screen
 *     does, because what you are about to do has not changed.
 *   • PAUSED — three signals, none of them colour alone. The label reads
 *     `between sets · paused` in green, the digits desaturate to `ink-muted`, the
 *     ring stops, and the pause control is a ▶.
 *
 * ── THE LABEL AND THE BLOCK ANSWER TWO DIFFERENT QUESTIONS ──────────────────
 *
 * The clock's label says WHICH REST IS RUNNING — `between sets` or `next exercise`,
 * the two lengths the user sets separately — because a countdown that does not say
 * which one it is is a setting you cannot check. That comes from `restLabel`, the
 * same function the session pill uses.
 *
 * The up-next block says WHERE YOU ARE GOING, and it is green and louder when that
 * is a different machine. That comes from `focusPlan.isNewExercise`, which is
 * derived from the two sets rather than from the rest's source — see that file for
 * why the two can disagree. In the ordinary case they agree and the screen says the
 * same thing twice, quietly, in two places.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, Text, View } from 'react-native';
import Reanimated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Pressable } from './Pressable';

import type { SetPatch } from '../lib/setNudge';
import type { FocusPlan, FocusTarget } from '../lib/focusPlan';
import { tap } from '../lib/feedback';
import { maxLabel, showsMaxLabel } from '../lib/maxReps';
import {
  countUnitLabel,
  formatCount,
  formatCountdown,
  formatWeight,
  unitLabel,
} from '../lib/units';
import type { RestTimerApi } from '../hooks/useRestTimer';
import { useMotionScale } from '../hooks/useMotionScale';
import { LinearGradient } from 'expo-linear-gradient';
import { numFont, uiFont } from '../lib/fonts';
import { restNote } from '../lib/sessionCopy';
import { useSettings } from '../state/settingsStore';
import { chip, curve, gradientFill, motion, onFill, palette, radius } from '../theme/tokens';
import { FocusNudge } from './FocusNudge';
import { SecondPulse, Stagger, usePressScale } from './motion';
import { RollingNumber } from './RollingNumber';
import { RunningText } from './RunningText';
import { FINAL_SECONDS } from './TimerPill';
import { restLabel } from './RestTimerPill';
import { useLanguage, useT } from '../hooks/useT';
import type { UnitSystem } from '../types/models';

export function FocusRest({
  rest,
  plan,
  unitSystem,
  onPatch,
}: {
  rest: RestTimerApi;
  plan: FocusPlan;
  unitSystem: UnitSystem;
  /**
   * Change the set the countdown is counting towards.
   *
   * ── WHY REST IS AN EDITING SCREEN NOW ──────────────────────────────────
   *
   * It used to be the one state of focus mode with no controls over the WORK in
   * it: the clock, and a block stating what was coming. That reads as a design
   * decision and it was an omission, because the minute between two sets is
   * exactly when the decision about the next one gets made — the last set was
   * heavy, the next one is coming down 10 kg, and the user is holding the phone
   * with nothing else to do. Before this they had to leave focus mode, find the
   * row, open its editor, and come back, all against a clock.
   *
   * So the up-next block is a button, and it opens the same ± `Lift` opens. Absent
   * = the block is a statement again, which is what a caller with no session to
   * patch should get rather than a control that does nothing.
   */
  onPatch?: (patch: SetPatch) => void;
}) {
  /*
   * Screen-local, and reset by the block disappearing — a panel is open because
   * the user opened it a moment ago, and that is not a fact worth surviving the
   * rest it was opened during.
   */
  const t = useT();
  const [nudgeOpen, setNudgeOpen] = useState(false);
  /*
   * THE REST SCREEN SCROLLS. Ring, controls, the up-next card and — once the
   * card is opened — BOTH ± pills (weight, then count) are taller than a 6.5"
   * phone: the count pill landed under the screen's bottom edge, so only the
   * weight of the next set could be changed. Opening the panel scrolls it into
   * view once its height has arrived; after that the scroll is the user's.
   */
  const scroll = useRef<ScrollView>(null);
  const revealPanel = useRef(false);
  /*
   * The request to reveal lapses on its own. When the opened panel still fits
   * (a tall phone), the content never changes size — the screen grows to fill
   * the view — so the flag would sit armed and yank the screen to the bottom on
   * the next unrelated size change, long after the tap.
   */
  useEffect(() => {
    if (!revealPanel.current) return;
    const lapse = setTimeout(() => {
      revealPanel.current = false;
    }, REVEAL_WINDOW_MS);
    return () => clearTimeout(lapse);
  }, [nudgeOpen]);
  const motionScale = useMotionScale();
  const {
    remaining,
    isPaused,
    isRunning,
    source,
    totalSeconds,
    stepSeconds,
    endsAt,
    add,
    pause,
    resume,
    skip,
  } = rest;

  const finalTen = !isPaused && remaining <= FINAL_SECONDS;
  const secondsLeft = Math.ceil(remaining);

  /*
   * THE CLOCK ARRIVES where the numbers DONE just logged were: a cross-fade and a
   * 10 dp rise over 360 ms. On a ref, not in state: this component re-renders four
   * times a second, and an entrance that restarted on every tick would be a clock
   * that never stops arriving.
   */
  const arrive = useRef(new Animated.Value(motionScale === 0 ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(arrive, {
      toValue: 1,
      duration: 360 * motionScale,
      easing: curve(motion.ease),
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrive]);

  const beepSeconds = useSettings((st) => st.beepSeconds);
  const clockColor = isPaused ? palette.inkMuted : finalTen ? palette.greenBright : palette.ink;
  /* Memoized, both: this re-renders on every second of the rest, and a fresh
     interpolation or style is a fresh prop for the native node or the memoized
     clock under it. */
  const arriveStyle = useMemo(
    () => ({
      marginTop: 16,
      alignItems: 'center' as const,
      opacity: arrive,
      transform: [{ translateY: arrive.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
    }),
    [arrive],
  );
  const clockStyle = useMemo(
    () => ({ ...numFont(800), fontSize: 100, letterSpacing: -3, color: clockColor }),
    [clockColor],
  );

  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      onContentSizeChange={() => {
        if (!revealPanel.current) return;
        revealPanel.current = false;
        scroll.current?.scrollToEnd({ animated: motionScale > 0 });
      }}
    >
      <Animated.View style={arriveStyle}>
        <SecondPulse active={finalTen && isRunning}>
          <RestRing
            fraction={totalSeconds > 0 ? remaining / totalSeconds : 0}
            drainMs={isRunning ? remaining * 1000 : null}
            drainKey={isPaused ? 'paused' : endsAt}
            color={finalTen ? palette.ink : palette.greenBright}
          >
            <RollingNumber
              value={formatCountdown(remaining)}
              lineHeight={108}
              duration={320}
              accessibilityLabel={
                isPaused
                  ? t('Rest paused with {seconds} seconds left', { seconds: secondsLeft })
                  : t('{seconds} seconds of rest left', { seconds: secondsLeft })
              }
              style={clockStyle}
            />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ color: isPaused ? palette.greenBright : palette.inkFaint }}
              className="mt-xs text-micro font-semibold uppercase"
            >
              {restLabel(source, isPaused, t)}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 15, color: palette.inkSecondary, marginTop: 2 }}
            >
              {t('of {clock}', { clock: formatCountdown(totalSeconds) })}
            </Text>
          </RestRing>
        </SecondPulse>

        {/* Under the ring, 72 high and every one a word (4.1): minus before plus,
            the order every other ± in the app uses, and `Skip rest` filled
            because it is the one that ends it. `Pause` sits under them. */}
        <View className="mt-[20px] flex-row self-stretch px-lg" style={{ gap: 10 }}>
          <RestControl
            label={`−${t('{seconds} s', { seconds: stepSeconds })}`}
            onPress={() => add(-stepSeconds)}
            accessibilityLabel={t('Shorten {what} by {seconds} seconds', {
              what: restLabel(source, false, t),
              seconds: stepSeconds,
            })}
          />
          <RestControl
            label={`+${t('{seconds} s', { seconds: stepSeconds })}`}
            onPress={() => add(stepSeconds)}
            accessibilityLabel={t('Lengthen {what} by {seconds} seconds', {
              what: restLabel(source, false, t),
              seconds: stepSeconds,
            })}
          />
          <RestControl
            label={t('Skip rest')}
            lit
            flex={1.4}
            onPress={skip}
            accessibilityLabel={t('Skip rest')}
          />
        </View>
        <View className="mt-[10px]">
          <RestControl
            label={isPaused ? t('Resume') : t('Pause')}
            height={56}
            flex={0}
            onPress={isPaused ? resume : pause}
            accessibilityLabel={isPaused ? t('Resume rest') : t('Pause rest')}
          />
        </View>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(400), fontSize: 14, color: palette.inkMuted, marginTop: 10 }}
        >
          {t(restNote(beepSeconds))}
        </Text>
      </Animated.View>

      {/* The clock is at the top and the work is at the bottom, with the free
          space between them: pressing DONE cleared the bottom of the screen, and
          this is what fills it — the thing your thumb was resting on is now the
          thing you read. */}
      <View className="flex-1" />

      {plan.current ? (
        <Stagger delay={120} duration={480} rise={24} style={{ marginTop: 16, marginBottom: 20 }}>
          <UpNextCard
            target={plan.current}
            unitSystem={unitSystem}
            isNewExercise={plan.isNewExercise}
            isOpen={nudgeOpen}
            onPress={
              onPatch
                ? () => {
                    tap();
                    revealPanel.current = !nudgeOpen;
                    setNudgeOpen((open) => !open);
                  }
                : undefined
            }
          />
          {/* Under the card rather than over the clock: the thing being changed
              stays visible while the chips move it, exactly as `QuickAdjust` sits
              under the row it edits. */}
          {onPatch && nudgeOpen ? (
            <FocusNudge
              set={plan.current.set}
              exercise={plan.current.entry.exercise}
              unitSystem={unitSystem}
              onChange={onPatch}
            />
          ) : null}
        </Stagger>
      ) : (
        /*
         * A COUNTDOWN WITH NOTHING AFTER IT.
         *
         * Reachable, and worth saying out loud rather than leaving as empty space:
         * the last set of the session does not start a rest, but a rest started by
         * hand (the `Rest 2:00` row) or one already running when the last ✓ landed
         * is still ticking with no work behind it. The clock stays — it is real, and
         * hiding a running timer is worse than admitting it is pointless — and this
         * says what `Skip` will get you.
         */
        <View className="mx-lg mb-xl rounded-surface border border-hairline px-lg py-lg">
          <Text className="text-micro font-semibold uppercase text-ink-faint">
            {t('every set logged')}
          </Text>
          <Text className="mt-xs text-title font-medium text-ink">
            {t('Nothing left to rest for')}
          </Text>
          <Text className="mt-xs text-label text-ink-faint">
            {t('skip the clock to finish the workout')}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);
/** How long a tap on the card may wait for the panel's height to arrive. */
const REVEAL_WINDOW_MS = 500;

const RING = 280;
const RING_STROKE = 10;
const RING_R = (RING - RING_STROKE) / 2 - 3;
const RING_LENGTH = 2 * Math.PI * RING_R;

/**
 * The 280 dp ring, draining.
 *
 * The same idea as `TimerPill`'s drain line: jump to where the clock is on every
 * new deadline, then run linearly to empty over exactly the time left. It is an
 * SVG `strokeDashoffset`, which is not a transform, so the classic Animated could
 * only run it on the JS driver — a number computed and pushed from JS on every
 * frame of a two-minute rest, at 120 Hz, competing with every tick and ✓. It is a
 * Reanimated shared value now: the same linear run, computed on the UI thread.
 *
 * The glow is a second, wider arc under the first at low alpha: an SVG filter
 * would be the literal translation, and `react-native-svg` does not draw one
 * reliably on Android. A wider arc also follows the drain, which a halo around
 * the whole ring would not.
 */
function RestRing({
  fraction,
  drainMs,
  drainKey,
  color,
  children,
}: {
  fraction: number;
  drainMs: number | null;
  drainKey: string | number | null;
  color: string;
  children: ReactNode;
}) {
  const motionScale = useMotionScale();
  const clamped = Math.min(1, Math.max(0, fraction));
  const v = useSharedValue(clamped);
  const latest = useRef(clamped);
  latest.current = clamped;

  useEffect(() => {
    cancelAnimation(v);
    v.value = latest.current;
    if (motionScale === 0 || drainMs == null) return undefined;
    v.value = withTiming(0, {
      duration: Math.max(0, drainMs),
      easing: Easing.linear,
      // Reanimated would skip it under Android's "Remove animations"; RN Animated,
      // which this replaced, never did — see `ProgressRing`.
      reduceMotion: ReduceMotion.Never,
    });
    return () => cancelAnimation(v);
    // Keyed on the deadline — see `TimerPill`'s `DrainLine`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drainKey, drainMs == null, motionScale]);

  useEffect(() => {
    if (motionScale === 0 || drainMs == null) v.value = clamped;
  }, [clamped, drainMs, motionScale, v]);

  /* One per arc: the glow and the stroke are two native views. */
  const glowProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - v.value) }));
  const strokeProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_LENGTH * (1 - v.value),
  }));

  return (
    <View style={{ width: RING, height: RING }} className="items-center justify-center">
      <Svg
        width={RING}
        height={RING}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={RING_R}
          fill="none"
          stroke={palette.greenDim}
          strokeWidth={RING_STROKE}
        />
        <AnimatedCircle
          cx={RING / 2}
          cy={RING / 2}
          r={RING_R}
          fill="none"
          stroke={color}
          strokeOpacity={0.16}
          strokeWidth={RING_STROKE + 12}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          animatedProps={glowProps}
        />
        <AnimatedCircle
          cx={RING / 2}
          cy={RING / 2}
          r={RING_R}
          fill="none"
          stroke={color}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          animatedProps={strokeProps}
        />
      </Svg>
      <View className="items-center">{children}</View>
    </View>
  );
}

/**
 * One of the four controls under the ring: 48 high, outlined, and `Skip` lit.
 * Sinks to 0.9 under the finger.
 */
function RestControl({
  label,
  lit = false,
  flex = 1,
  height = 72,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  lit?: boolean;
  flex?: number;
  height?: number;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const press = usePressScale(0.9);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={flex > 0 ? { flex } : undefined}
    >
      <Animated.View
        style={{
          height,
          paddingHorizontal: 22,
          borderRadius: 22,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: lit ? undefined : chip,
          transform: press.style.transform,
        }}
      >
        {lit ? (
          <LinearGradient
            {...gradientFill()}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
        ) : null}
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          style={{
            ...(lit ? uiFont(700) : numFont(700)),
            fontSize: 18,
            color: lit ? onFill : palette.ink,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Up next — where you are walking to, and what you will do when you get there.
 *
 * A glass card that rises from the bottom a beat after the ring. The kicker says
 * `UP NEXT · NEW MACHINE` when the next set is in a different exercise — derived
 * from the two sets themselves (`focusPlan.isNewExercise`), so it is true
 * whenever it is on screen. The name RUNS; the numbers are one line, `60 kg × 8
 * reps`, at 44 dp — still a statement rather than the instruction, but one you
 * can read from the bench.
 * Tapping it opens the same ± the work view has, on the set it describes.
 */
function UpNextCard({
  target,
  unitSystem,
  isNewExercise,
  isOpen,
  onPress,
}: {
  target: FocusTarget;
  unitSystem: UnitSystem;
  isNewExercise: boolean;
  isOpen: boolean;
  onPress?: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const { exercise } = target.entry;
  const count = showsMaxLabel(exercise, target.set, target.isMaxTest)
    ? maxLabel(lang)
    : `${formatCount(target.set.count, exercise.countUnit)} ${countUnitLabel(exercise.countUnit, lang).toLowerCase()}`;
  const numbers = exercise.requiresWeight
    ? `${formatWeight(target.set.weightKg, unitSystem, exercise.loadMode)} ${unitLabel(unitSystem, lang)} × ${count}`
    : count;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { expanded: isOpen } : undefined}
      accessibilityLabel={`${isNewExercise ? t('Up next, new machine') : t('Up next')}: ${exercise.name}, ${numbers}`}
      style={{
        marginHorizontal: 16,
        paddingVertical: 18,
        paddingHorizontal: 20,
        borderRadius: radius.hero,
        backgroundColor: 'rgba(236,241,238,0.055)',
        borderWidth: 1,
        borderColor: 'rgba(236,241,238,0.06)',
      }}
    >
      <View className="flex-row items-center">
        <Text
          numberOfLines={1}
          className="flex-1 text-micro font-semibold uppercase text-green-bright"
        >
          {isNewExercise ? `${t('Next')} · ${t('new machine')}` : t('Next')}
        </Text>
        {onPress ? (
          <View
            style={{
              height: 44,
              paddingHorizontal: 16,
              borderRadius: 9999,
              backgroundColor: chip,
              justifyContent: 'center',
            }}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
            >
              {isOpen ? t('Close') : t('Change')}
            </Text>
          </View>
        ) : null}
      </View>
      <RunningText
        text={exercise.name}
        fadeColor="#121615"
        containerStyle={{ marginTop: 6 }}
        maxFontSizeMultiplier={1.3}
        style={{ fontSize: 20, lineHeight: 26 }}
        className="font-medium text-ink"
      />
      {/* 44 dp, not the 28 it was: this is the set you are about to load, read
          across the room while the clock runs. One line always — a long
          `102.5 kg × 1000 reps` shrinks rather than wrapping under the card. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        maxFontSizeMultiplier={1.2}
        style={{ ...numFont(800), fontSize: 44, lineHeight: 52, letterSpacing: -1 }}
        className="mt-xs tabular-nums text-ink"
      >
        {numbers}
      </Text>
    </Pressable>
  );
}
