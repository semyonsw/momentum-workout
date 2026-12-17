/**
 * SessionHeader — the top of a workout (4.1), in two parts.
 *
 *   ( ‹ Back )                         ( ≡ Options )   ← `SessionHeader`: pinned
 *   Push day A                                         ← `SessionSummary`: scrolls
 *   Workout 92 · Wednesday 16 December                     with the list
 *   ╭────────────────────────────────────────────╮
 *   │ Time        Volume        Sets              │
 *   │ 42:10       6,240 kg      7 of 18           │   ← 30 px Manrope numerals
 *   │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░ │   ← the share of sets done
 *   ╰────────────────────────────────────────────╯
 *
 * It replaced the 4.0 instrument bar — a 46 dp chevron circle, the routine name as
 * a 13 px kicker, "3 of 17 sets · 12:04" at 14.5 px, and a captioned ⋮ — which
 * the audit found unreadable at arm's length and the one back control in the app
 * without its word.
 *
 *   • BACK SAYS BACK. The family pill (`BackPill`): chevron plus the word. While
 *     the workout runs, its spoken label adds that the workout keeps running —
 *     "back" out of a session used to read as "end it" (2.9 #7).
 *   • OPTIONS SAYS OPTIONS. Behind it: add an exercise, the auto-rest switch, and
 *     `Stop and exit…` — the screen owns the sheet; the bar only offers the door.
 *   • THE THREE NUMBERS ARE BIG. Time, volume and sets at 30 px in Manrope, so a
 *     glance from the bench answers "how long, how much, how far through" without
 *     reading. Only the clock ticks, in its own leaf, once a second.
 *   • THE BAR IS PINNED, THE SUMMARY SCROLLS. A 200 dp block pinned over the
 *     list would leave a 360 × 800 phone a third of its height for sets, with the
 *     rest bar and `Finish workout` docked at the foot. The way out stays under
 *     the thumb; the numbers scroll away once the work starts.
 *
 * The moving-a-card state keeps its words: `Moving · Bench press` and the
 * position where the bar's buttons were, with `Drop` beside them.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMotionScale } from '../hooks/useMotionScale';
import { useT } from '../hooks/useT';
import { numFont, PAGE_TITLE, uiFont } from '../lib/fonts';
import { sessionMetaLine, sessionStats } from '../lib/sessionCopy';
import { formatElapsed } from '../lib/units';
import type { UnitSystem } from '../types/models';
import { card, chip, curve, gradientBar, motion, palette, radius } from '../theme/tokens';
import { Icon } from './Icon';
import { pressedStyle } from './motion';
import { Pressable } from './Pressable';
import { HeaderPill } from './ScreenHeader';

export function SessionHeader({
  onBack,
  backLabel,
  onMenu,
  moving,
}: {
  onBack?: () => void;
  /** The back pill's spoken label. Defaults to "Back". */
  backLabel?: string;
  /** The session's Options — what it opens is the screen's. Hidden mid-move. */
  onMenu?: () => void;
  /** A card is in the air: what to say instead, and the way to put it down. */
  moving?: { kicker: string; subtitle: string; onDrop: () => void; dropLabel: string };
}) {
  const t = useT();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{ paddingTop: insets.top + 12, backgroundColor: palette.bg }}
      className="flex-row items-center px-[20px] pb-sm"
    >
      {moving ? (
        <>
          <View className="flex-1" style={{ minWidth: 0 }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), color: palette.acc }}
              className="text-ui"
            >
              {moving.kicker}
            </Text>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ color: palette.inkSecondary }}
              className="mt-[2px] text-meta"
            >
              {moving.subtitle}
            </Text>
          </View>
          <HeaderPill label={moving.dropLabel} tone="gradient" onPress={moving.onDrop} />
        </>
      ) : (
        <>
          {onBack ? <SessionBack onPress={onBack} hint={backLabel} /> : <View className="h-back" />}
          <View className="flex-1" />
          {onMenu ? (
            <HeaderPill
              label={t('Options')}
              icon="more"
              accessibilityLabel={t('Session options')}
              onPress={onMenu}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

/**
 * The family's `‹ Back` pill — `ScreenHeader`'s `BackPill`, drawn here because
 * this one also says, to a screen reader, what Back does to a running workout
 * (it keeps running). The visible word stays the family's one word.
 */
function SessionBack({ onPress, hint }: { onPress: () => void; hint?: string }) {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t('Back')}
      accessibilityHint={hint}
      style={(state) => [
        pressedStyle(state),
        {
          height: 40,
          borderRadius: radius.pill,
          backgroundColor: chip,
          paddingLeft: 10,
          paddingRight: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        },
      ]}
    >
      <Icon name="chevron-left" size={18} color={palette.inkSecondary} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 14, lineHeight: 18, color: palette.ink }}
      >
        {t('Back')}
      </Text>
    </Pressable>
  );
}

/**
 * The scrolling half: the title, the meta line, and the Time · Volume · Sets
 * card with the session's progress under it. See the file header.
 */
export function SessionSummary({
  title,
  done,
  total,
  startedAt,
  workoutNumber,
  volumeKg,
  unitSystem,
}: {
  title: string;
  done: number;
  total: number;
  /** ISO start, or null while the workout has not been started. */
  startedAt: string | null;
  workoutNumber: number | null;
  volumeKg: number;
  unitSystem: UnitSystem;
}) {
  const t = useT();
  const fraction = total > 0 ? done / total : 0;
  const stats = sessionStats({ clock: null, volumeKg, unitSystem, done, total });

  return (
    <View className="px-[20px]" style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          style={{ ...PAGE_TITLE, color: palette.ink }}
        >
          {title}
        </Text>
        <Text maxFontSizeMultiplier={1.3} style={{ color: palette.inkMuted }} className="text-meta">
          {t(sessionMetaLine({ workoutNumber, startedAt, total }))}
        </Text>
      </View>

      <View
        style={{
          paddingVertical: 14,
          paddingHorizontal: 16,
          borderRadius: radius.card,
          backgroundColor: card.fill,
          borderWidth: 1,
          borderColor: card.border,
          gap: 10,
        }}
      >
        <View className="flex-row" style={{ gap: 8 }}>
          {stats.map((stat) =>
            stat.label === 'Time' && startedAt ? (
              <Stat key={stat.label} label={t('Time')}>
                <ElapsedClock startedAt={startedAt} />
              </Stat>
            ) : (
              <Stat key={stat.label} label={t(stat.label)} value={stat.value} unit={stat.unit} />
            ),
          )}
        </View>
        <ProgressBar fraction={fraction} />
      </View>
    </View>
  );
}

/** One of the three numbers: a 13 px label over a 30 px numeral. */
function Stat({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value?: string;
  unit?: string;
  children?: ReactNode;
}) {
  return (
    <View
      accessible
      accessibilityLabel={value != null ? `${label} ${value}${unit ?? ''}` : undefined}
      style={{ flex: 1, minWidth: 0, gap: 2 }}
    >
      <Text maxFontSizeMultiplier={1.3} style={{ color: palette.inkMuted }} className="text-meta">
        {label}
      </Text>
      {children ?? (
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={NUMERAL}>
          {value}
          {unit ? <Text style={UNIT}>{unit}</Text> : null}
        </Text>
      )}
    </View>
  );
}

const NUMERAL = {
  ...numFont(700),
  fontSize: 30,
  lineHeight: 34,
  letterSpacing: -0.5,
  color: palette.ink,
} as const;
const UNIT = { ...uiFont(600), fontSize: 14, letterSpacing: 0, color: palette.inkSecondary };

/**
 * The share of sets done: a 4 dp gradient bar, SCALED from its left edge rather
 * than a width animated — width is layout, which runs on the JS thread and re-lays
 * the card out on every frame of the glide after each `Log`.
 */
function ProgressBar({ fraction }: { fraction: number }) {
  const scale = useMotionScale();
  const clamped = Math.max(0, Math.min(1, fraction));
  const progress = useRef(new Animated.Value(clamped)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: clamped,
      duration: 600 * scale,
      easing: curve(motion.ease),
      useNativeDriver: true,
    }).start();
  }, [clamped, scale, progress]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        height: 4,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: 'rgba(236,241,238,0.08)',
      }}
    >
      <Animated.View
        style={{
          height: 4,
          width: '100%',
          transformOrigin: 'left',
          transform: [{ scaleX: progress }],
        }}
      >
        <LinearGradient {...gradientBar()} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/** `42:10`, or `1:12:04` past an hour. Ticks once a second, and only itself. */
function ElapsedClock({ startedAt }: { startedAt: string }) {
  const t = useT();
  const startMs = useMemo(() => new Date(startedAt).getTime(), [startedAt]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const clock = formatElapsed(Number.isFinite(startMs) ? now - startMs : 0);
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      accessibilityLabel={t('Time {clock}', { clock })}
      style={NUMERAL}
    >
      {clock}
    </Text>
  );
}
