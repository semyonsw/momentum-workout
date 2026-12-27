/**
 * HomeScreen — what do I train today. Direction "A · Next up" (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ Workout                 ( Routines )(Settings)│  ← 30 px title, labelled pills
 *   │ This week                        2 workouts  │
 *   │ Mon Tue Wed Thu Fri Sat Sun                  │  ← ✓ trained, ring = today
 *   │ ( Routine order · step 3 of 4 · then Push › )│  ← only while it is on
 *   │ ╭ Next up                          View › ─╮ │
 *   │ │ Push day A                              │ │
 *   │ │ 6 exercises · 18 sets · workout #92 · … │ │
 *   │ │ Bench press                 80 kg × 6   │ │  ← last top sets
 *   │ │ + 3 more · numbers are your last top set│ │
 *   │ │ ( ▶ Start Push day A )   60 dp gradient │ │  ← THE button
 *   │ ╰─────────────────────────────────────────╯ │
 *   │ Or pick another                              │
 *   │ Pull day A   6 exercises · …      Start  ›  │
 *   │ Progress · Recent · AI coach                 │
 *   └──────────────────────────────────────────────┘
 *
 * THE USER PICKS THE WORKOUT. Every routine is on this screen and every one of
 * them is one tap from starting, because "the queue says pull but the pull-up
 * bar is taken" is a normal Tuesday. The card only suggests — the sequence's
 * turn, or the routine after the one trained last (`lib/workoutHome
 * .suggestedRoutine` says why that and not another rule).
 *
 * ── WHAT 4.1 CHANGED ──────────────────────────────────────────────────────
 *
 *   • The header is the title and two LABELLED pills, `Routines` and
 *     `Settings` — both are pushed screens since the nav went to three items.
 *     The assistant stays one tap away in the `AI coach` card lower down; a
 *     third pill would not fit beside a 30 px title on a 360 dp phone.
 *   • A WEEK STRIP: what you have done this week, at a glance, before what you
 *     will do next (`lib/homeNextUp.weekStrip` says why no "of 4").
 *   • The suggestion became a `Next up` card that says WHAT you will do: its
 *     first exercises with the last top set of each (`nextUpLines`), so the
 *     weight to load is on screen before the workout starts. Its button names
 *     the routine — `Start Push day A` — so it reads on its own.
 *   • Rows that open something end with ›, everything that acts is a word:
 *     `View ›` opens the routine unstarted (it was the whole card, which a tap
 *     aimed at the button could hit), a row's `Start` starts it, and the
 *     bubble's ▶ is a `Start` pill.
 *
 * Starting STARTS — opens the session and begins the clock
 * (`navigation/sessionRoute.startsAfterOpen`), because a button that says Start
 * and lands on a second Start lied once. While a workout is running there is no
 * Next up: the resume card is the one thing to press, and a `Start` for another
 * routine would only lead back to the running one (a live session is never
 * clobbered).
 *
 * NOTHING TO OPEN offers the three ways forward: `Create a routine`, `Set up a
 * routine order`, `Start an empty workout`.
 *
 * Kept from 4.0's motion pass: the SKELETON while the log is read, the routine
 * rows arriving 70 ms apart, the ring on the running workout, the sparks and the
 * row growing into Recent after a save, and THE BUBBLE — scroll the card away
 * and it follows as a capsule at the top (`components/FloatingBubble.tsx`).
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { AiChatButton } from '../components/AiChatButton';
import { AiEntryCard } from '../components/AiEntryCard';
import { Icon } from '../components/Icon';
import { HeaderPill } from '../components/ScreenHeader';
import { SparkBurst, SPARK_MS } from '../components/SparkBurst';
import { BubblePressable } from '../components/bubbles';
import { useHeroRecede } from '../components/FloatingBubble';
import { ProgressDial, WorkoutBubble } from '../components/WorkoutBubble';
import { useBarInsets } from '../components/glass';
import { GrowIn, Stagger, pressedStyle, usePressScale } from '../components/motion';
import { Card, ListRow, PrimaryButton } from '../components/primitives';
import { Sparkline } from '../components/Sparkline';
import { Pressable } from '../components/Pressable';
import { RollingPhrase } from '../components/RollingNumber';
import { RunningText } from '../components/RunningText';
import { useBubbleOnScroll } from '../hooks/useBubbleOnScroll';
import { useArrived } from '../hooks/useArrived';
import { useMotionScale } from '../hooks/useMotionScale';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import { PAGE_TITLE, numFont, uiFont } from '../lib/fonts';
import { lastDoneWords, nextUpLines, weekStrip, type NextUpLines } from '../lib/homeNextUp';
import { lastTopSets } from '../lib/libraryList';
import { formatElapsed, formatShortDate, formatVolumeKg } from '../lib/units';
import { progressSpark, suggestedRoutine } from '../lib/workoutHome';
import { isResting, useActiveWorkout, useSessionProgress } from '../state/activeWorkoutStore';
import { useLibrary } from '../state/libraryStore';
import { useSettings } from '../state/settingsStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';
import { chip, onFill, palette, radius, tint } from '../theme/tokens';
import type { ID, RecentSessionSummary } from '../types/models';

/** One routine, described well enough to choose it without opening it. */
export interface RoutineChoice {
  routineId: ID;
  name: string;
  /**
   * "Pull · back, biceps" — which movement family it is, derived from the
   * exercises rather than from the routine's name. Null when nothing is filed.
   */
  focus: string | null;
  exerciseCount: number;
  setCount: number;
  /** When it was last trained, for "last done Friday". Null if never. */
  lastTrainedAt: string | null;
  /** Made by the assistant and not opened yet — the row's `AI` pill. */
  isAi?: boolean;
}

export type NextUpPlan = RoutineChoice;

/** The sequence as this screen needs it. Absent whenever it is off or empty. */
export interface SequenceView {
  /** Every step in order, the current one marked. Repeats are normal. */
  steps: { key: string; name: string; isCurrent: boolean }[];
  /** The routine whose turn it is, or null if that step no longer resolves. */
  next: NextUpPlan | null;
}

/** A workout that has been started and not finished, if there is one. */
export interface WorkoutInProgress {
  title: string;
  /** When it started — the resume card and the bubble tick from it. */
  startedAt: string;
  done: number;
  total: number;
}

/**
 * What the shell hands down about the running workout: which one, and since when.
 *
 * NOT its set counts. Those move on every ✓, and the shell reading them meant
 * every set logged re-rendered the whole shell — every route, every memo check —
 * in the same frame as the tick's flash and the rest starting. This screen reads
 * them itself (`useSessionProgress`), so a ✓ repaints the card that shows them.
 */
export type RunningWorkout = Pick<WorkoutInProgress, 'title' | 'startedAt'>;

interface HomeScreenProps {
  /**
   * The workout already running, if any. It gets the top of the screen and the
   * bubble, because while one exists every routine row leads back to IT rather
   * than to the routine that was tapped — a live session is never clobbered,
   * and the user has to be able to see why.
   */
  inProgress: RunningWorkout | null;
  sequence: SequenceView | null;
  /** Every routine, in list order. */
  choices: RoutineChoice[];
  recent: RecentSessionSummary[];
  /**
   * Workout ordinals, keyed by session id — the same numbers History shows, so
   * "workout 92" means one thing everywhere. See `workoutNumbers`.
   */
  numbers: Record<ID, number>;
  /** Open the routine WITHOUT starting it — `View ›`, a row's body. */
  onOpen: (routineId: ID) => void;
  /** Open the routine and start it — every `Start` on this screen. */
  onStart: (routineId: ID) => void;
  /** Back to the logging screen of the workout in progress. */
  onResume: () => void;
  /** The `Routine order` row, and the empty state's `Set up a routine order`. */
  onOpenSequence: () => void;
  onOpenSession: (sessionId: string) => void;
  /** Make an empty routine and open its editor — the empty screen's way forward. */
  onNewRoutine: () => void;
  /** The Progress card's `Graphs ›`: the History tab, on its Graphs view. */
  onOpenGraphs: () => void;
  /** The Progress card's `Muscle map ›`. */
  onOpenMuscles: () => void;
  /** The Progress card's `Body ›` — the bodyweight log. */
  onOpenBody: () => void;
  /**
   * `Start an empty workout`, from the empty state (#18): a session with no
   * routine behind it, filled from the picker. See `lib/workoutHome.ts`.
   */
  onStartEmpty: () => void;
  /** The week strip: every month trained, one scroll (4.1.2: a pushed screen). */
  onOpenCalendar?: () => void;
  /** The header's `Routines` pill (4.1: a pushed screen). */
  onOpenRoutines?: () => void;
  /** The header's `Settings` pill (4.1: a pushed screen). */
  onOpenSettings?: () => void;
  /** A key has passed its test: the sparkle is lit. See `components/AiEntryCard.tsx`. */
  aiReady: boolean;
  /** The training chat, asking `prompt` if a chip was tapped. */
  onOpenAi: (prompt?: string) => void;
  /**
   * The workout that was just saved, if this screen is what the save came back
   * to: the card throws its sparks and the new row grows into Recent. Cleared
   * through `onCelebrated` once it has played.
   */
  justSaved?: { id: ID; at: number } | null;
  onCelebrated?: () => void;
}

export function HomeScreen({
  inProgress: running,
  sequence,
  choices,
  recent,
  numbers,
  onOpen,
  onStart,
  onResume,
  onOpenSequence,
  onOpenSession,
  onNewRoutine,
  onOpenGraphs,
  onOpenMuscles,
  onOpenBody,
  onStartEmpty,
  onOpenCalendar,
  onOpenRoutines,
  onOpenSettings,
  aiReady,
  onOpenAi,
  justSaved = null,
  onCelebrated,
}: HomeScreenProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const progress = useSessionProgress();
  const inProgress = useMemo<WorkoutInProgress | null>(
    () => (running ? { ...running, done: progress.done, total: progress.total } : null),
    [progress.done, progress.total, running],
  );
  const bars = useBarInsets();
  /*
   * NEXT UP: the sequence's turn, or the routine after the one trained last.
   * None while a workout runs — the resume card is the thing to press.
   */
  const suggested = useMemo(
    () => suggestedRoutine(choices, sequence?.next ?? null),
    [choices, sequence?.next],
  );
  const next = inProgress ? null : suggested;
  /*
   * An empty routine has nothing to start — a Start that lands on an editor is a
   * button that lies. Empty ones live in Routines, which is where they get filled.
   */
  const others = useMemo(
    () =>
      choices.filter((choice) => choice.routineId !== next?.routineId && choice.exerciseCount > 0),
    [choices, next?.routineId],
  );

  /*
   * What the workout about to be logged will be numbered — one `max` off the
   * numbers Recent is already drawn from, so it cannot disagree with History.
   */
  const ordinals = Object.values(numbers);
  const nextNumber = ordinals.length > 0 ? Math.max(...ordinals) + 1 : 1;

  /* The log has been read — until then, the skeleton. */
  const ready = useWorkoutHistory((s) => s.ready);
  const workouts = useWorkoutHistory((s) => s.workouts);

  /*
   * THE CARD'S EXERCISE LINES. The shell hands down counts, not items, so the
   * routine itself comes from the library store (read-only, as AiReview does);
   * the top sets are the same `lastTopSets` the exercise library prints.
   */
  const routines = useLibrary((s) => s.routines);
  const exercises = useLibrary((s) => s.exercises);
  const unitSystem = useSettings((s) => s.unitSystem);
  const topSets = useMemo(() => lastTopSets(workouts), [workouts]);
  const lines = useMemo<NextUpLines | null>(() => {
    const routine = next ? routines.find((r) => r.id === next.routineId) : undefined;
    if (!routine) return null;
    const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
    return nextUpLines(routine, byId, topSets, unitSystem);
  }, [exercises, next, routines, topSets, unitSystem]);

  /* The week strip: this week's finished workouts, by local day. */
  const today = useToday();
  const week = useMemo(
    () =>
      weekStrip(
        today,
        workouts.map((w) => w.startedAt),
      ),
    [today, workouts],
  );

  /*
   * 300 up, 250 down: the card is ~330 tall under the strip, so the capsule
   * arrives as its last row leaves, and the 50 of hysteresis keeps a thumb
   * resting near the line from making it flicker.
   */
  const { visible: bubbleUp, onScroll, scrollRef, scrollToTop } = useBubbleOnScroll(300, 250);
  const heroRecede = useHeroRecede(bubbleUp);

  /*
   * THE CELEBRATION, once, on the mount a save came back to. Read on ARRIVAL
   * (`hooks/useArrived.ts`): a section built ahead would otherwise have read the
   * save from before it happened, or thrown the sparks where nobody could see
   * them. `undefined` is "not read yet".
   */
  const arrived = useArrived();
  const saveNow = () =>
    justSaved != null && Date.now() - justSaved.at < 4000 ? justSaved.id : null;
  const [celebrating, setCelebrating] = useState<ID | null | undefined>(() =>
    arrived ? saveNow() : undefined,
  );
  if (arrived && celebrating === undefined) setCelebrating(saveNow());
  const [sparksDone, setSparksDone] = useState(false);
  const sparks = celebrating != null && !sparksDone;
  useEffect(() => {
    if (celebrating == null) return undefined;
    onCelebrated?.();
    const timer = setTimeout(() => setSparksDone(true), SPARK_MS);
    return () => clearTimeout(timer);
    // Once: `celebrating` is set a single time, and this is about the save that
    // brought the screen here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrating]);

  /*
   * THE LIST, MEMOIZED ON EVERYTHING BUT THE BUBBLE. The bubble's flag flips
   * mid-fling, twice per trip down the page; as plain JSX each flip re-rendered
   * every row under the thumb in the frame the bubble's entrance starts.
   */
  const list = useMemo(
    () =>
      !ready ? (
        <Skeleton />
      ) : (
        <View style={{ gap: 18 }}>
          <WeekStripView
            days={week.days}
            workouts={week.workouts}
            onOpenCalendar={onOpenCalendar}
          />

          {inProgress ? (
            <Animated.View style={heroRecede}>
              <InProgressCard progress={inProgress} onPress={onResume} />
            </Animated.View>
          ) : null}

          {sequence ? <SequenceRow sequence={sequence} onPress={onOpenSequence} /> : null}

          {next ? (
            <Animated.View style={heroRecede}>
              <NextUpCard
                plan={next}
                number={nextNumber}
                lines={lines}
                lastDone={lastDoneWords(next.lastTrainedAt, today)}
                onOpen={() => onOpen(next.routineId)}
                onStart={() => onStart(next.routineId)}
              />
            </Animated.View>
          ) : null}

          {others.length > 0 ? (
            <View>
              <SectionTitle>
                {next ? t('Or pick another') : inProgress ? t('Routines') : t('Start a workout')}
              </SectionTitle>
              {others.map((choice, index) => (
                <Stagger key={choice.routineId} delay={120 + index * 70}>
                  <ChoiceRow
                    choice={choice}
                    lastDone={lastDoneWords(choice.lastTrainedAt, today)}
                    onPress={() => onOpen(choice.routineId)}
                    /* Mid-workout a row leads back to the running one, so it
                       offers no `Start` of its own. */
                    onStart={inProgress ? null : () => onStart(choice.routineId)}
                  />
                </Stagger>
              ))}
            </View>
          ) : null}

          {others.length === 0 && !next ? (
            <Empty
              first={choices.length === 0}
              onNewRoutine={onNewRoutine}
              onOpenSequence={onOpenSequence}
              onStartEmpty={inProgress ? null : onStartEmpty}
            />
          ) : null}

          {/* Progress BEFORE Recent: graphs, the muscle map and the body log are
              three places to go; Recent is context, and History has it all. */}
          <ProgressCard
            onOpenGraphs={onOpenGraphs}
            onOpenMuscles={onOpenMuscles}
            onOpenBody={onOpenBody}
          />

          {recent.length > 0 ? (
            <View>
              <SectionTitle>{t('Recent')}</SectionTitle>
              <Card>
                {recent.map((session, index) => (
                  /* Keyed on the celebration too: `appear` is latched when a row
                     mounts, and in a section built ahead the saved row can mount
                     before the arrival that decides it is the one to grow. */
                  <GrowIn
                    key={`${session.id}:${session.id === celebrating}`}
                    appear={session.id === celebrating}
                    duration={500}
                  >
                    <RecentRow
                      session={session}
                      number={numbers[session.id]}
                      divided={index > 0}
                      onPress={() => onOpenSession(session.id)}
                    />
                  </GrowIn>
                ))}
              </Card>
            </View>
          ) : null}

          {/* The card carries its own 16 dp inset and top margin from 4.0's
              edge-to-edge list; this screen pads its scroll instead, so they
              are taken back here rather than doubled. */}
          <View style={{ marginHorizontal: -16, marginTop: -16 }}>
            <AiEntryCard section="Workout" ready={aiReady} onOpen={onOpenAi} />
          </View>
        </View>
      ),
    [
      aiReady,
      celebrating,
      choices.length,
      heroRecede,
      inProgress,
      lines,
      next,
      nextNumber,
      numbers,
      onNewRoutine,
      onOpen,
      onOpenAi,
      onOpenBody,
      onOpenCalendar,
      onOpenGraphs,
      onOpenMuscles,
      onOpenSequence,
      onOpenSession,
      onResume,
      onStart,
      onStartEmpty,
      others,
      ready,
      recent,
      sequence,
      t,
      today,
      week,
    ],
  );

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <PageGlow />

      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        className="flex-1"
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 20,
          paddingBottom: bars.bottom,
        }}
        showsVerticalScrollIndicator={false}
      >
        <HomeHeader
          onOpenRoutines={onOpenRoutines}
          onOpenSettings={onOpenSettings}
          onOpenAi={() => onOpenAi()}
          aiReady={aiReady}
        />
        {list}
      </ScrollView>

      {/* The workout just saved, celebrated from the card's band. */}
      {sparks ? <SparkBurst y={insets.top + 220} /> : null}

      {/* THE BUBBLE — the card, carried along once it has scrolled away. */}
      {ready && (inProgress || next) ? (
        <WorkoutBubble
          visible={bubbleUp}
          inProgress={inProgress}
          plan={next}
          number={nextNumber}
          onTop={scrollToTop}
          onPlay={inProgress ? onResume : () => next && onStart(next.routineId)}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * The artboard's one light: a soft c2 glow off the top-left corner, behind
 * everything. It replaces 4.0's section lamps on this screen.
 */
function PageGlow() {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: -90, top: -130, width: 420, height: 420 }}
    >
      <Svg width={420} height={420}>
        <Circle cx={210} cy={210} r={210} fill={tint(0.08)} />
        <Circle cx={210} cy={210} r={140} fill={tint(0.05)} />
      </Svg>
    </View>
  );
}

/**
 * `Workout` and the three places it leads: the AI chat, Routines and Settings.
 * A pill is left out only while the shell has not wired it, so a pill never
 * does nothing.
 *
 * 4.1.2: the chat gets its own pill (`AiChatButton`). 4.1 left the `AI coach`
 * card as the only way in, and that card hides itself for good after the first
 * chat — from then on the chat was two screens deep in Settings. Three labelled
 * pills do not fit beside a 30 px title on a 360 dp phone, so Settings becomes
 * the gear alone (still spoken as "Settings"), and below `LABELLED_ROUTINES_MIN`
 * Routines does too — the arithmetic: 320 dp of row, AI ≈ 76, a labelled
 * Routines ≈ 110, the gear 40, gaps 24, leaves ~62 dp for a ~120 dp title. With
 * both glyphs alone the title keeps ~140. It may still shrink to 75% (a large
 * system font) before it would ever truncate.
 */
const LABELLED_ROUTINES_MIN = 412;

function HomeHeader({
  onOpenRoutines,
  onOpenSettings,
  onOpenAi,
  aiReady = false,
}: {
  onOpenRoutines?: () => void;
  onOpenSettings?: () => void;
  onOpenAi?: () => void;
  aiReady?: boolean;
}) {
  const t = useT();
  const { width } = useWindowDimensions();
  const roomy = width >= LABELLED_ROUTINES_MIN;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 18,
      }}
    >
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        maxFontSizeMultiplier={1.3}
        style={{ ...PAGE_TITLE, color: palette.ink, flexShrink: 1 }}
      >
        {t('Workout')}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {onOpenAi ? <AiChatButton onPress={onOpenAi} lit={aiReady} /> : null}
        {onOpenRoutines ? (
          <HeaderPill
            label={t('Routines')}
            icon="routines"
            iconOnly={!roomy}
            onPress={onOpenRoutines}
          />
        ) : null}
        {onOpenSettings ? (
          <HeaderPill label={t('Settings')} icon="settings" iconOnly onPress={onOpenSettings} />
        ) : null}
      </View>
    </View>
  );
}

/** A 17 px section heading, as the artboard's h2. */
function SectionTitle({ children, right }: { children: ReactNode; right?: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginBottom: 4,
      }}
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 17, lineHeight: 24, color: palette.ink }}
      >
        {children}
      </Text>
      {right ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
        >
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * THIS WEEK — Monday to Sunday, a ✓ on every day trained, a ring on today.
 * Trained is said by a fill AND a ✓, today by a ring AND a bold label, so
 * neither is colour alone. See `lib/homeNextUp.weekStrip`.
 *
 * 4.1.2: the whole strip is a button that opens the calendar — every month,
 * one scroll (`screens/TrainingCalendarScreen.tsx`). The whole strip rather
 * than a day, because a 36 dp disc per day is seven small targets for one
 * destination; and it says so in words (`Calendar ›` beside the count), since
 * a row of ticks does not look like something you can press.
 */
function WeekStripView({
  days,
  workouts,
  onOpenCalendar,
}: {
  days: readonly { day: string; label: string; trained: boolean; isToday: boolean }[];
  workouts: number;
  onOpenCalendar?: () => void;
}) {
  const t = useT();
  const count = workouts === 1 ? t('1 workout') : t('{count} workouts', { count: workouts });
  const trainedOn = days.filter((d) => d.trained).map((d) => d.label);
  const strip = (
    <View style={{ gap: 8 }}>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
        >
          {t('This week')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
          >
            {count}
          </Text>
          {onOpenCalendar ? (
            <>
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ ...uiFont(600), fontSize: 13, color: palette.acc }}
              >
                {t('Calendar')}
              </Text>
              <Icon name="chevron-right" size={14} color={palette.acc} />
            </>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {days.map((d) => (
          <View
            key={d.day}
            accessible
            accessibilityLabel={[
              d.label,
              d.isToday ? t('today') : null,
              d.trained ? t('trained') : null,
            ]
              .filter(Boolean)
              .join(', ')}
            style={{ alignItems: 'center', gap: 5, flex: 1 }}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                ...uiFont(d.isToday ? 700 : 400),
                fontSize: 12.5,
                color: d.isToday ? palette.acc : palette.inkMuted,
              }}
            >
              {d.label}
            </Text>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: d.trained ? palette.green : 'transparent',
                borderWidth: d.isToday && !d.trained ? 2 : 1.5,
                borderColor: d.trained
                  ? palette.green
                  : d.isToday
                    ? palette.acc
                    : 'rgba(236,241,238,0.16)',
              }}
            >
              {d.trained ? <Icon name="check" size={16} color={onFill} /> : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
  if (!onOpenCalendar) return strip;
  return (
    <BubblePressable
      testID="home-week-strip"
      onPress={onOpenCalendar}
      accessibilityRole="button"
      accessibilityLabel={[
        t('This week'),
        count,
        trainedOn.length > 0 ? t('trained {days}', { days: trainedOn.join(', ') }) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={t('Opens the calendar of every month')}
      style={pressedStyle}
    >
      {strip}
    </BubblePressable>
  );
}

/**
 * The routine order, while it is on: one row, `Routine order` with where you
 * are and what comes after today, ending in › — a tap opens the order to change
 * it. Today itself is the Next up card under it, so it is not named twice.
 */
function SequenceRow({ sequence, onPress }: { sequence: SequenceView; onPress: () => void }) {
  const t = useT();
  const { steps } = sequence;
  const currentIndex = steps.findIndex((step) => step.isCurrent);
  // The cursor wraps (`advanceSequence`), so after the last step comes the first.
  const after =
    currentIndex >= 0 && steps.length > 1 ? steps[(currentIndex + 1) % steps.length] : null;
  const meta = [
    currentIndex >= 0
      ? t('Step {step} of {count}', { step: currentIndex + 1, count: steps.length })
      : null,
    after ? t('then {name}', { name: after.name }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card>
      <ListRow label={t('Routine order')} meta={meta} onPress={onPress} />
    </Card>
  );
}

/**
 * The shape of the screen, before the log has been read: a hero block, a label,
 * two rows, a label and a well, each with a light sweeping over it. Nothing in it
 * is a number that could be mistaken for data.
 */
function Skeleton() {
  const t = useT();
  return (
    <View accessible accessibilityLabel={t('Loading your training log')}>
      <Shimmer height={196} radius={radius.hero} marginTop={10} delay={0} />
      <View
        style={{ marginTop: 22, marginBottom: 10, width: 110, height: 10 }}
        className="rounded-[6px] bg-ink/5"
      />
      <Shimmer height={68} radius={radius.row} delay={100} />
      <Shimmer height={68} radius={radius.row} marginTop={8} delay={100} />
      <View
        style={{ marginTop: 22, marginBottom: 10, width: 70, height: 10 }}
        className="rounded-[6px] bg-ink/5"
      />
      <Shimmer height={180} radius={radius.row} delay={200} faint />
    </View>
  );
}

/**
 * One skeleton block, and the light across it: a gradient strip translated from
 * off the left edge to off the right over 1.3 s, looped, native-driven. Still,
 * with reduced motion on — the block is the information; the sweep is not.
 */
function Shimmer({
  height,
  radius: corner,
  marginTop = 0,
  delay,
  faint = false,
}: {
  height: number;
  radius: number;
  marginTop?: number;
  delay: number;
  faint?: boolean;
}) {
  const { width } = useWindowDimensions();
  const scale = useMotionScale();
  const sweep = useRef(new Animated.Value(0)).current;
  const arrived = useArrived();
  useEffect(() => {
    if (scale === 0 || !arrived) return undefined;
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: 1300,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const start = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(start);
      loop.stop();
    };
  }, [arrived, delay, scale, sweep]);

  const strip = 300;
  const sweepX = useMemo(
    () => sweep.interpolate({ inputRange: [0, 1], outputRange: [-strip, width] }),
    [strip, sweep, width],
  );
  return (
    <View
      style={{
        marginTop,
        height,
        borderRadius: corner,
        overflow: 'hidden',
        backgroundColor: faint ? 'rgba(236,241,238,0.025)' : 'rgba(236,241,238,0.035)',
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: strip,
          transform: [
            {
              translateX: sweepX,
            },
          ],
        }}
      >
        <LinearGradient
          colors={[
            'rgba(236,241,238,0)',
            faint ? 'rgba(236,241,238,0.06)' : 'rgba(236,241,238,0.08)',
            'rgba(236,241,238,0)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}

/**
 * The workout already running: where it is up to, and one labelled way back.
 *
 *   ╭──────────────────────────────────────╮
 *   │ In progress · 12:04          ╭──╮    │
 *   │ Pull + swimming              │42│    │  ← the ring: the share of sets done
 *   │ 3 of 17 sets · resting       ╰──╯    │
 *   │ ( ▶ Back to the workout )            │  ← 60 dp gradient
 *   ╰──────────────────────────────────────╯
 *
 * The whole card still resumes (people press a card that says "in progress"),
 * and the button says so in words.
 */
function InProgressCard({
  progress,
  onPress,
}: {
  progress: WorkoutInProgress;
  onPress: () => void;
}) {
  const t = useT();
  const resting = useActiveWorkout((s) => isResting(s.rest));
  const fraction = progress.total > 0 ? progress.done / progress.total : 0;
  const sets = t('{done} of {total} sets', { done: progress.done, total: progress.total });

  return (
    <View
      style={{
        borderRadius: radius.hero,
        borderWidth: 1.5,
        borderColor: palette.green,
        backgroundColor: 'rgba(236,241,238,0.045)',
        padding: 18,
        gap: 14,
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${t('In progress')}: ${progress.title}. ${sets}. ${t('Back to the workout')}`}
        style={{ flexDirection: 'row', alignItems: 'center' }}
      >
        <View style={{ flex: 1, minWidth: 0, marginRight: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 13, color: palette.acc }}
            >
              {`${t('In progress')} · `}
            </Text>
            <TickingClock startedAt={progress.startedAt} />
          </View>
          <RunningText
            text={progress.title}
            fadeColor={palette.bg}
            containerStyle={{ marginTop: 4 }}
            maxFontSizeMultiplier={1.3}
            style={{ ...numFont(700), fontSize: 24, lineHeight: 30, color: palette.ink }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            <RollingPhrase
              template={t('{done} of {total} sets', { total: progress.total })}
              values={{ done: progress.done }}
              lineHeight={20}
              style={{ ...uiFont(400), fontSize: 14, color: palette.inkMuted }}
            />
            {resting ? (
              <Text style={{ ...uiFont(400), fontSize: 14, color: palette.inkMuted }}>
                {` · ${t('resting')}`}
              </Text>
            ) : null}
          </View>
        </View>
        <ProgressDial fraction={fraction} size={52} stroke={4}>
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...numFont(700), fontSize: 12.5, color: palette.acc }}
          >
            {`${Math.round(fraction * 100)}%`}
          </Text>
        </ProgressDial>
      </Pressable>
      <PrimaryButton label={t('Back to the workout')} icon="play" onPress={onPress} />
    </View>
  );
}

/** A clock counting up from `startedAt`, ticking once a second and only itself. */
function TickingClock({ startedAt }: { startedAt: string }) {
  const startMs = useMemo(() => new Date(startedAt).getTime(), [startedAt]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return (
    <Text maxFontSizeMultiplier={1.3} style={{ ...numFont(700), fontSize: 13, color: palette.acc }}>
      {formatElapsed(Number.isFinite(startMs) ? now - startMs : 0)}
    </Text>
  );
}

/**
 * NEXT UP — the routine whose turn it is, and what it will ask of you.
 *
 * `Next up` in the accent, the name at 26 px Manrope, one meta line (size,
 * the workout number it will be, when it was last done), the first exercises
 * with their last top sets (`lib/homeNextUp.nextUpLines`), and the screen's one
 * primary: a full-width 60 dp `Start Push day A`. `View ›` at the top opens the
 * routine WITHOUT starting it, for a look first — it was the whole card in 4.0,
 * which a thumb aimed at Start could hit.
 */
function NextUpCard({
  plan,
  number,
  lines,
  lastDone,
  onOpen,
  onStart,
}: {
  plan: NextUpPlan;
  number: number;
  lines: NextUpLines | null;
  lastDone: string | null;
  onOpen: () => void;
  onStart: () => void;
}) {
  const t = useT();
  const kicker = plan.focus ? `${t('Next up')} · ${plan.focus}` : t('Next up');
  const meta = [
    t('{exercises} exercises · {sets} sets', {
      exercises: plan.exerciseCount,
      sets: plan.setCount,
    }),
    t('workout #{number}', { number }),
    lastDone ? t('last done {when}', { when: lastDone }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card>
      <View style={{ padding: 18, gap: 14 }}>
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 13, color: palette.acc, flex: 1 }}
            >
              {kicker}
            </Text>
            <LinkPill
              label={t('View')}
              spoken={t('Open {name} without starting', { name: plan.name })}
              onPress={onOpen}
            />
          </View>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            maxFontSizeMultiplier={1.3}
            style={{
              ...numFont(700),
              fontSize: 26,
              lineHeight: 30,
              letterSpacing: -0.4,
              color: palette.ink,
            }}
          >
            {plan.name}
          </Text>
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(400), fontSize: 14, lineHeight: 20, color: palette.inkMuted }}
          >
            {meta}
          </Text>
        </View>

        {lines && lines.lines.length > 0 ? (
          <View>
            {lines.lines.map((line) => (
              <View
                key={line.exerciseId}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  minHeight: 40,
                  gap: 12,
                  borderTopWidth: 1,
                  borderTopColor: palette.hairline,
                }}
              >
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{ ...uiFont(400), fontSize: 15, color: palette.ink, flexShrink: 1 }}
                >
                  {line.name}
                </Text>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    ...numFont(600),
                    fontSize: 15,
                    color: line.last ? palette.inkSecondary : palette.inkFaint,
                  }}
                >
                  {line.last ?? t('Not done yet')}
                </Text>
              </View>
            ))}
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(400), fontSize: 13, color: palette.inkFaint, paddingTop: 6 }}
            >
              {lines.more > 0
                ? t('+ {count} more · numbers are your last top set', { count: lines.more })
                : t('Numbers are your last top set')}
            </Text>
          </View>
        ) : null}

        <PrimaryButton
          label={t('Start {name}', { name: plan.name })}
          icon="play"
          onPress={onStart}
        />
      </View>
    </Card>
  );
}

/**
 * A text link with a ›: `View ›`, `Graphs ›`. 44 dp tall, no fill — it sits in
 * a card's corner, where a chip would compete with the card's own button.
 */
function LinkPill({
  label,
  spoken,
  onPress,
  tone = 'ink',
}: {
  label: string;
  spoken?: string;
  onPress: () => void;
  tone?: 'ink' | 'accent';
}) {
  const colour = tone === 'accent' ? palette.acc : palette.ink;
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      style={(state) => [
        pressedStyle(state),
        { height: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 8 },
      ]}
    >
      <Text maxFontSizeMultiplier={1.3} style={{ ...uiFont(600), fontSize: 14, color: colour }}>
        {label}
      </Text>
      <Icon name="chevron-right" size={16} color={palette.inkFaint} />
    </BubblePressable>
  );
}

/**
 * One more startable routine: a 60 dp row, the name and one meta line, then a
 * `Start` that starts it and a › — the row's body opens it unstarted. `Start`
 * is its own 44 dp target inside the row. `onStart` null (a workout is
 * running) leaves the row a plain way to look.
 */
function ChoiceRow({
  choice,
  lastDone,
  onPress,
  onStart,
}: {
  choice: RoutineChoice;
  lastDone: string | null;
  onPress: () => void;
  onStart: (() => void) | null;
}) {
  const t = useT();
  const press = usePressScale(0.98);
  const detail = [
    t('{count} exercises', { count: choice.exerciseCount }),
    lastDone ? t('last {when}', { when: lastDone }) : choice.focus,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Animated.View style={{ transform: press.style.transform }}>
      <BubblePressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${t('Open {name}', { name: choice.name })}. ${detail}`}
        style={(state) => [
          pressedStyle(state),
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            minHeight: 60,
            borderBottomWidth: 1,
            borderBottomColor: palette.hairline,
          },
        ]}
      >
        {/* Both lines RUN rather than ellipsise — two routines whose names
            differ only at the end are two routines. */}
        <View style={{ flex: 1, minWidth: 0, paddingVertical: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <RunningText
              text={choice.name}
              fadeColor={palette.bg}
              containerStyle={{ flexShrink: 1 }}
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: palette.ink }}
            />
            {choice.isAi ? <AiPill /> : null}
          </View>
          <RunningText
            text={detail}
            fadeColor={palette.bg}
            containerStyle={{ marginTop: 2 }}
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
          />
        </View>
        {onStart ? (
          <BubblePressable
            onPress={onStart}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t('Start {name}', { name: choice.name })}
            style={(state) => [
              pressedStyle(state),
              { height: 44, justifyContent: 'center', paddingHorizontal: 8 },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(600), fontSize: 14, color: palette.acc }}
            >
              {t('Start')}
            </Text>
          </BubblePressable>
        ) : null}
        <Icon name="chevron-right" size={16} color={palette.inkFaint} />
      </BubblePressable>
    </Animated.View>
  );
}

/**
 * A past workout: `#91 Push` over `15 Aug · 51 min · 17 sets · 8.2 t`, ending
 * in › — it opens in History. The set count and volume are the reason to look
 * at a past session at all; the date and duration only say it happened.
 */
function RecentRow({
  session,
  number,
  divided,
  onPress,
}: {
  session: RecentSessionSummary;
  /** Its ordinal, when the numbering gives it one. */
  number?: number;
  /** A hairline above it — every row but the first. */
  divided: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const numbered = number != null && number >= 1;
  const detail = [
    formatShortDate(session.performedAt, lang),
    t('{minutes} min', { minutes: session.durationMinutes }),
    t('{count} sets', { count: session.setCount }),
    // A volume built from sets that carried no weight is a floor, not a total,
    // so it is left off rather than stated wrongly.
    session.totalVolumeKg > 0 && !session.volumeIsPartial
      ? formatVolumeKg(session.totalVolumeKg, lang)
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const title = numbered ? `#${number} ${session.title}` : session.title;

  return (
    <View>
      {divided ? (
        <View style={{ height: 1, marginLeft: 16, backgroundColor: palette.hairline }} />
      ) : null}
      <ListRow
        label={title}
        meta={detail}
        onPress={onPress}
        accessibilityLabel={[
          numbered ? `${t('Workout {number}', { number })},` : '',
          session.title,
          detail,
        ]
          .filter(Boolean)
          .join(' ')}
      />
    </View>
  );
}

/**
 * Nothing to open: there are no routines, or every one of them is empty. Three
 * ways forward, strongest first (#18): `Create a routine` (the primary),
 * `Set up a routine order`, and `Start an empty workout` — absent while a
 * workout is already running, since that one would have to be thrown away.
 */
function Empty({
  first,
  onNewRoutine,
  onOpenSequence,
  onStartEmpty,
}: {
  first: boolean;
  onNewRoutine: () => void;
  onOpenSequence: () => void;
  onStartEmpty: (() => void) | null;
}) {
  const t = useT();
  return (
    <Card>
      <View style={{ padding: 18, gap: 8 }}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(600), fontSize: 13, color: palette.acc }}
        >
          {first ? t('No routines yet') : t('Nothing to open')}
        </Text>
        {first ? (
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...numFont(700), fontSize: 24, lineHeight: 30, color: palette.ink }}
          >
            {t('Make your first routine')}
          </Text>
        ) : null}
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(400), fontSize: 15, lineHeight: 21, color: palette.inkMuted }}
        >
          {first
            ? t('It appears here, one tap from starting.')
            : t('Put some exercises in one of your routines and it shows up here, ready to open.')}
        </Text>
        <View style={{ gap: 8, marginTop: 8 }}>
          <PrimaryButton label={t('Create a routine')} icon="plus" onPress={onNewRoutine} />
          <PrimaryButton
            label={t('Set up a routine order')}
            variant="secondary"
            onPress={onOpenSequence}
          />
          {onStartEmpty ? (
            <PrimaryButton
              label={t('Start an empty workout')}
              variant="secondary"
              onPress={onStartEmpty}
            />
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/**
 * PROGRESS, one tap from the section (#11): `Progress` and `Graphs ›`, the
 * volume of the last ten workouts as an axisless line (a shape, not a reading —
 * `lib/workoutHome.progressSpark`), and two places to go, `Muscle map ›` and
 * `Body ›`, as labelled chips.
 */
function ProgressCard({
  onOpenGraphs,
  onOpenMuscles,
  onOpenBody,
}: {
  onOpenGraphs: () => void;
  onOpenMuscles: () => void;
  onOpenBody: () => void;
}) {
  const t = useT();
  const workouts = useWorkoutHistory((s) => s.workouts);
  const spark = useMemo(() => progressSpark(workouts), [workouts]);
  return (
    <Card>
      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(600), fontSize: 17, color: palette.ink, flex: 1 }}
          >
            {t('Progress')}
          </Text>
          <LinkPill
            label={t('Graphs')}
            spoken={t('Open the graphs')}
            tone="accent"
            onPress={onOpenGraphs}
          />
        </View>
        {spark ? (
          <Sparkline values={spark.values} min={spark.min} max={spark.max} height={40} />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          <ChipLink label={t('Muscle map')} onPress={onOpenMuscles} />
          <ChipLink label={t('Body')} onPress={onOpenBody} />
        </View>
      </View>
    </Card>
  );
}

/** A 44 dp chip-coloured pill that goes somewhere: a label and a ›. */
function ChipLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [
        pressedStyle(state),
        {
          height: 44,
          paddingLeft: 14,
          paddingRight: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 2,
          borderRadius: radius.pill,
          backgroundColor: chip,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 14, color: palette.ink }}
      >
        {label}
      </Text>
      <Icon name="chevron-right" size={16} color={palette.inkFaint} />
    </BubblePressable>
  );
}

/**
 * `AI`, beside a routine the assistant made, until it is first opened — a
 * statement of where the row came from. In the assistant's OWN fixed violet →
 * pink rather than the theme: it says who made the row, and the one colour pair
 * no theme can wear is the one that always means the assistant.
 */
function AiPill() {
  return (
    <View
      style={{
        marginLeft: 8,
        height: 20,
        paddingHorizontal: 7,
        justifyContent: 'center',
        borderRadius: radius.pill,
        overflow: 'hidden',
      }}
    >
      <LinearGradient
        colors={['#8B5CF6', '#EC4899']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ fontSize: 12.5, letterSpacing: 0.9, color: '#FFFFFF' }}
        className="font-bold uppercase"
      >
        AI
      </Text>
    </View>
  );
}
