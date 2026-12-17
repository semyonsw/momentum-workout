/**
 * MuscleMapScreen — where the sets landed on a body, and what is left (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                                       │
 *   │ Muscle map                                   │
 *   │ 14–20 Dec · working sets                     │
 *   │ (✓ This week)( Last week )( 4 weeks )        │
 *   │ [ ‹ Earlier week ]                           │
 *   │      Front            Back                   │
 *   │     ▐█▌▐█▌           ▐▀▀▀▌                   │  ← one hue, four steps
 *   │ Sets in the week. Lighter means more.        │
 *   │ ▢ None ▢ 1–4 ▢ 5–9 ▢ 10–14 ▢ 15+             │  ← the legend, in words
 *   │ ╭ Chest · 14 sets               [ Clear ] ╮  │
 *   │ ╰ Push · 31 of 40 sets · 9 to go          ╯  │
 *   │ Sets to go                                   │
 *   │ Push   31 of 40 sets · 9 to go  ━━━━━━━──    │
 *   │ ╭ ✓ Chest                       14 sets   ╮  │  ← selected: outline + ✓
 *   │   Shoulders                      9.5 sets    │
 *   │ Not on the map: boxing rounds and swimming.  │
 *   └──────────────────────────────────────────────┘
 *
 * A COUNT, NOT A VERDICT — `lib/balance.ts`'s rule, one level down. The map is
 * coloured by how many sets a muscle got, on the same four steps as every heat
 * grid in the app, and never by whether that was "enough": no muscle is drawn
 * as neglected, no colour means too little. The legend says so in words.
 *
 * THE TARGET LIVES ON THE CLUSTER. `lib/progressMuscles.ts` has the argument:
 * the user's weekly targets are per cluster, so "of 40 · 9 to go" is the
 * cluster's line in the list and every muscle under it states its own count.
 *
 * 4.1: PERIOD CHIPS AND A LIST. "This week · Last week · 4 weeks" replace the
 * icon-only ‹ › pager (the 4-week view is an average a week, so the targets still
 * mean what they say); an older week is still one labelled "Earlier week" step
 * away, because the 4.0 pager reached any week and that stays. The 48 dp chips
 * under the map became the "Sets to go" list — the same accessible way in for a
 * 14 dp forearm, now with the targets beside it. Selected = 1.5 dp outline + ✓;
 * `Clear` is a labelled button, not an ✕.
 *
 * GEOMETRIC, NOT ANATOMICAL: rounded shapes per region, so it reads at 150 dp
 * and does not pretend to a precision the data does not have. Cardio and
 * calisthenics have no place on a body; they are counted in a line under the
 * list rather than dropped.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { MonthButton } from '../components/DayPicker';
import { ChoiceChips } from '../components/HistoryBits';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { BubblePressable } from '../components/bubbles';
import { pressedStyle } from '../components/motion';
import { Kicker, ProgressBar } from '../components/primitives';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import type { CompletedWorkout } from '../lib/completedWorkout';
import { dayKey, shiftDay, weekStart } from '../lib/days';
import { tap } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { formatWeekRange } from '../lib/historyWeeks';
import { CLUSTER_MUSCLES, clusterLabel, MUSCLE_CLUSTER, muscleLabel } from '../lib/muscles';
import { formatSets, muscleHeat, muscleVolume, OFF_MAP } from '../lib/muscleVolume';
import { averageMuscleVolume, describeSetsToGo, setsToGo } from '../lib/progressMuscles';
import { useSettings } from '../state/settingsStore';
import { card, chip, glass, greenSteps, heat, palette, radius } from '../theme/tokens';
import type { Exercise, ID, MuscleCluster, MuscleGroup } from '../types/models';

type Period = 'this' | 'last' | 'w4';

/** The clusters that have a place on a body, in the list's order. */
const MAP_CLUSTERS: readonly MuscleCluster[] = ['push', 'pull', 'legs', 'core'];

/** The four-week view's span: the target is weekly, so it is an average of four. */
const AVERAGE_WEEKS = 4;

export function MuscleMapScreen({
  workouts,
  exercisesById,
  onBack,
}: {
  workouts: readonly CompletedWorkout[];
  exercisesById: Record<ID, Exercise>;
  onBack: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const targets = useSettings((s) => s.weeklySetTargets);
  const thisWeek = weekStart(today);
  const lastWeek = shiftDay(thisWeek, -7);
  /** The week shown; `null` = the four-week average. */
  const [week, setWeek] = useState<string | null>(thisWeek);
  const [selected, setSelected] = useState<MuscleGroup | null>(null);

  /* Stepping back stops at the first week anything was logged. */
  const firstWeek = useMemo(() => {
    let earliest = thisWeek;
    for (const workout of workouts) {
      const day = dayKey(workout.startedAt);
      if (day !== '' && day < earliest) earliest = day;
    }
    return weekStart(earliest);
  }, [thisWeek, workouts]);

  const volume = useMemo(
    () =>
      week == null
        ? averageMuscleVolume({ workouts, exercisesById, day: today, weeks: AVERAGE_WEEKS })
        : muscleVolume({ workouts, exercisesById, day: week }),
    [exercisesById, today, week, workouts],
  );

  const period: Period | null =
    week == null ? 'w4' : week === thisWeek ? 'this' : week === lastWeek ? 'last' : null;
  const choosePeriod = (next: Period) => {
    setWeek(next === 'w4' ? null : next === 'this' ? thisWeek : lastWeek);
  };

  const steps = greenSteps();
  const fillOf = (muscle: MuscleGroup) => {
    const level = muscleHeat(volume.muscles[muscle]);
    if (level === 0) return selected === muscle ? glass.dash : heat.empty;
    return steps[level - 1];
  };
  const pick = (muscle: MuscleGroup) => {
    tap();
    setSelected((current) => (current === muscle ? null : muscle));
  };
  /** Props for one region: its fill, the outline when picked, the dim when another is. */
  const region = (muscle: MuscleGroup) => ({
    fill: fillOf(muscle),
    stroke: selected === muscle ? palette.ink : 'transparent',
    strokeWidth: selected === muscle ? 2.5 : 0,
    opacity: selected == null || selected === muscle ? 1 : 0.32,
    onPress: () => pick(muscle),
  });

  const range = formatWeekRange(volume.week.from, volume.week.to, today);
  const subtitle =
    week == null ? `${range} · ${t('average a week')}` : `${range} · ${t('working sets')}`;
  const offMap = OFF_MAP.filter((muscle) => volume.muscles[muscle] > 0);
  const canGoBack = week != null && week > firstWeek;
  const canGoForward = week != null && week < lastWeek;

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader
        kicker={t('History')}
        title={t('Muscle map')}
        subtitle={subtitle}
        onBack={onBack}
      />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          // Edge to edge: nothing above a pushed screen clears the system bar.
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ChoiceChips
          options={[
            { value: 'this' as const, label: t('This week') },
            { value: 'last' as const, label: t('Last week') },
            { value: 'w4' as const, label: t('4 weeks') },
          ]}
          value={period}
          onChange={choosePeriod}
        />
        {canGoBack || (canGoForward && period == null) ? (
          <View className="mt-xs flex-row" style={{ gap: 8 }}>
            {canGoBack ? (
              <MonthButton
                label={t('Earlier week')}
                direction="back"
                onPress={() => {
                  tap();
                  setWeek((current) => (current ? shiftDay(current, -7) : current));
                }}
              />
            ) : null}
            {canGoForward && period == null ? (
              <MonthButton
                label={t('Later week')}
                direction="forward"
                onPress={() => {
                  tap();
                  setWeek((current) => (current ? shiftDay(current, 7) : current));
                }}
              />
            ) : null}
          </View>
        ) : null}

        <View
          className="mt-lg flex-row justify-around"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <View className="items-center">
            <Kicker>{t('Front')}</Kicker>
            <Svg width={150} height={330} viewBox="0 0 150 330">
              <Circle cx={75} cy={24} r={16} fill={glass.raised} />
              <Rect x={66} y={40} width={18} height={10} rx={4} {...region('neck')} />
              <Ellipse cx={40} cy={62} rx={14} ry={12} {...region('shoulders')} />
              <Ellipse cx={110} cy={62} rx={14} ry={12} {...region('shoulders')} />
              <Rect x={52} y={54} width={22} height={36} rx={8} {...region('chest')} />
              <Rect x={76} y={54} width={22} height={36} rx={8} {...region('chest')} />
              <Rect x={22} y={78} width={16} height={44} rx={8} {...region('biceps')} />
              <Rect x={112} y={78} width={16} height={44} rx={8} {...region('biceps')} />
              <Rect x={16} y={126} width={14} height={48} rx={7} {...region('forearms')} />
              <Rect x={120} y={126} width={14} height={48} rx={7} {...region('forearms')} />
              <Rect x={58} y={94} width={34} height={58} rx={8} {...region('core')} />
              <Rect x={54} y={156} width={42} height={18} rx={8} fill={glass.raised} />
              <Rect x={50} y={178} width={22} height={70} rx={10} {...region('quads')} />
              <Rect x={78} y={178} width={22} height={70} rx={10} {...region('quads')} />
              <Rect x={52} y={256} width={18} height={60} rx={9} {...region('calves')} />
              <Rect x={80} y={256} width={18} height={60} rx={9} {...region('calves')} />
            </Svg>
          </View>
          <View className="items-center">
            <Kicker>{t('Back view')}</Kicker>
            <Svg width={150} height={330} viewBox="0 0 150 330">
              <Circle cx={75} cy={24} r={16} fill={glass.raised} />
              <Path d="M58 44 L92 44 L104 60 L46 60 Z" {...region('traps')} />
              <Ellipse cx={40} cy={64} rx={13} ry={11} {...region('shoulders')} />
              <Ellipse cx={110} cy={64} rx={13} ry={11} {...region('shoulders')} />
              <Path d="M52 64 L74 64 L74 140 L60 136 Q50 100 52 64 Z" {...region('back')} />
              <Path d="M98 64 L76 64 L76 140 L90 136 Q100 100 98 64 Z" {...region('back')} />
              <Rect x={22} y={78} width={16} height={44} rx={8} {...region('triceps')} />
              <Rect x={112} y={78} width={16} height={44} rx={8} {...region('triceps')} />
              <Rect x={16} y={126} width={14} height={48} rx={7} {...region('forearms')} />
              <Rect x={120} y={126} width={14} height={48} rx={7} {...region('forearms')} />
              <Rect x={52} y={146} width={46} height={30} rx={12} {...region('glutes')} />
              <Rect x={50} y={180} width={22} height={68} rx={10} {...region('hamstrings')} />
              <Rect x={78} y={180} width={22} height={68} rx={10} {...region('hamstrings')} />
              <Rect x={52} y={256} width={18} height={60} rx={9} {...region('calves')} />
              <Rect x={80} y={256} width={18} height={60} rx={9} {...region('calves')} />
            </Svg>
          </View>
        </View>

        <Legend averaged={week == null} />

        {selected ? (
          <Selection
            muscle={selected}
            sets={volume.muscles[selected]}
            clusterSets={volume.clusters[MUSCLE_CLUSTER[selected]]}
            target={targets[MUSCLE_CLUSTER[selected]]}
            onClear={() => {
              tap();
              setSelected(null);
            }}
          />
        ) : (
          <Text maxFontSizeMultiplier={1.3} className="mt-md text-label text-ink-muted">
            {t('Pick a muscle group below, or tap the map, to see its sets.')}
          </Text>
        )}

        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(600), fontSize: 17, color: palette.ink }}
          className="mt-xl"
        >
          {t('Sets to go')}
        </Text>
        {MAP_CLUSTERS.map((cluster) => (
          <ClusterBlock
            key={cluster}
            cluster={cluster}
            sets={volume.clusters[cluster]}
            target={targets[cluster]}
            muscles={volume.muscles}
            selected={selected}
            onPick={pick}
          />
        ))}

        {offMap.length > 0 || volume.unfiled > 0 ? (
          <Text maxFontSizeMultiplier={1.3} className="mt-md text-label text-ink-muted">
            {[
              offMap.length > 0
                ? t('Not on the map: {list}', {
                    list: offMap
                      .map((m) => `${muscleLabel(m, lang)} ${formatSets(volume.muscles[m])}`)
                      .join(' · '),
                  })
                : null,
              volume.unfiled > 0
                ? `${t('Exercise since deleted')} ${formatSets(volume.unfiled)}`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}

        <Text maxFontSizeMultiplier={1.3} className="mt-md text-micro text-ink-faint">
          {t(
            'Working sets, Monday to Sunday; warm-ups are left out. Secondary muscles count half: a set of bench press is 1 for chest and ½ for triceps and shoulders.',
          )}
        </Text>
      </ScrollView>
    </View>
  );
}

/** A cluster's line against its target, then its muscles as selectable rows. */
function ClusterBlock({
  cluster,
  sets,
  target,
  muscles,
  selected,
  onPick,
}: {
  cluster: MuscleCluster;
  sets: number;
  target: number | undefined;
  muscles: Record<MuscleGroup, number>;
  selected: MuscleGroup | null;
  onPick: (muscle: MuscleGroup) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const label = clusterLabel(cluster, lang);
  const togo = setsToGo(sets, target);
  const line = describeSetsToGo(togo);
  return (
    <View className="mt-md">
      <View className="flex-row items-baseline justify-between" style={{ gap: 8 }}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
        >
          {label}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{
            ...numFont(600),
            fontSize: 13,
            color: togo.done ? palette.acc : palette.inkMuted,
          }}
        >
          {line}
        </Text>
      </View>
      {togo.target != null ? (
        <View className="mt-xs">
          <ProgressBar value={togo.fraction} label={label} valueText={line} />
        </View>
      ) : null}
      <View className="mt-xs" style={{ gap: 6 }}>
        {CLUSTER_MUSCLES[cluster].map((muscle: MuscleGroup) => {
          const isPicked = selected === muscle;
          const name = muscleLabel(muscle, lang);
          const count = formatSets(muscles[muscle]);
          return (
            <BubblePressable
              key={muscle}
              onPress={() => onPick(muscle)}
              radius={radius.row}
              accessibilityRole="button"
              accessibilityState={{ selected: isPicked }}
              accessibilityLabel={`${name}, ${count} ${t('sets')}`}
              style={(state) => [
                pressedStyle(state),
                {
                  minHeight: 48,
                  paddingHorizontal: 14,
                  borderRadius: radius.row,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: chip,
                  borderWidth: 1.5,
                  borderColor: isPicked ? palette.acc : 'transparent',
                },
              ]}
            >
              {isPicked ? <Icon name="check" size={14} color={palette.acc} /> : null}
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ ...uiFont(500), fontSize: 14.5, color: palette.ink, flex: 1 }}
              >
                {name}
              </Text>
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ ...numFont(600), fontSize: 14, color: palette.inkSecondary }}
              >
                {`${count} ${t('sets')}`}
              </Text>
            </BubblePressable>
          );
        })}
      </View>
    </View>
  );
}

/** The tapped muscle: its own sets, then its cluster against the user's target. */
function Selection({
  muscle,
  sets,
  clusterSets,
  target,
  onClear,
}: {
  muscle: MuscleGroup;
  sets: number;
  clusterSets: number;
  target: number | undefined;
  onClear: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const cluster = clusterLabel(MUSCLE_CLUSTER[muscle], lang);
  const line = `${cluster} · ${describeSetsToGo(setsToGo(clusterSets, target))}`;

  return (
    <View
      className="mt-md flex-row items-center"
      accessibilityLiveRegion="polite"
      style={{
        gap: 12,
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(600), fontSize: 17, color: palette.ink }}
        >
          {`${muscleLabel(muscle, lang)} · `}
          <Text style={{ ...numFont(700), color: palette.acc }}>{formatSets(sets)}</Text>
          {` ${t('sets')}`}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...numFont(600), fontSize: 13, color: palette.inkMuted }}
        >
          {line}
        </Text>
      </View>
      <BubblePressable
        onPress={onClear}
        radius="pill"
        accessibilityRole="button"
        accessibilityLabel={t('Clear the selection')}
        style={(state) => [
          pressedStyle(state),
          {
            height: 44,
            paddingHorizontal: 16,
            borderRadius: 22,
            backgroundColor: chip,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(500), fontSize: 14, color: palette.ink }}
        >
          {t('Clear')}
        </Text>
      </BubblePressable>
    </View>
  );
}

/** "Lighter means more", then None, 1–4, 5–9, 10–14, 15+ — the five fills. */
function Legend({ averaged }: { averaged: boolean }) {
  const t = useT();
  const steps = greenSteps();
  const keys: { label: string; fill: string }[] = [
    { label: t('None'), fill: heat.empty },
    { label: '1–4', fill: steps[0] },
    { label: '5–9', fill: steps[1] },
    { label: '10–14', fill: steps[2] },
    { label: '15+', fill: steps[3] },
  ];
  return (
    <View className="mt-sm">
      <Text maxFontSizeMultiplier={1.3} className="text-label text-ink-muted">
        {averaged
          ? t('Sets a week, on average. Lighter means more.')
          : t('Sets in the week. Lighter means more.')}
      </Text>
      <View className="mt-xs flex-row flex-wrap items-center" style={{ gap: 12 }}>
        {keys.map((key) => (
          <View key={key.label} className="flex-row items-center" style={{ gap: 4 }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: key.fill }} />
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...numFont(600), fontSize: 12.5, color: palette.inkMuted }}
            >
              {key.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
