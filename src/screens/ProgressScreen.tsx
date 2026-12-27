/**
 * ProgressScreen — one chart, the question picked in words (4.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ History                                      │
 *   │ [ Log | Calendar | ✓ Progress ]              │
 *   │ (✓ Best set)( Volume )( Reps )( Workouts per │
 *   │ week )( Body weight )                        │  ← what the chart shows
 *   │ Exercise  (✓ Bench press)( Squat )…          │  ← Best set only
 *   │ All its history ›                            │
 *   │ (✓ 4 weeks)( 12 weeks )( Year )              │  ← how far back
 *   │ ╭ Best set · Bench press                   ╮ │
 *   │ │ 82.5 kg                                  │ │
 *   │ │ Up 2.5 kg on the 4 weeks before (80 kg)  │ │  ← the comparison, in words
 *   │ ╰ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~●  ╯ │
 *   │ Records                       Newest first   │
 *   │ PR  Bench press                          ›   │
 *   │     Heaviest · 82.5 × 5 · Mon 14 Dec         │
 *   └──────────────────────────────────────────────┘
 *
 * ── ONE CHART, NOT THREE STACKED ───────────────────────────────────────────
 *
 * 4.0 drew every series at once, a column of charts each with a kicker. The
 * family design picks ONE with labelled chips — Best set · Volume · Workouts per
 * week · Body weight — because a screen of four charts is read as "lines go up",
 * and one chart with its number and a sentence under it is read. Reps per workout
 * keeps its chip (it was the first chart this screen ever drew, and for bodyweight
 * training it is the progress line); the design's four plus that one.
 *
 * ── THE COMPARISON IS A SENTENCE ───────────────────────────────────────────
 *
 * "Up 2.5 kg on the 4 weeks before (80 kg)" — `lib/progressPeriods.ts` has how
 * each metric reduces a period to one number (best = the max, volume and workouts
 * = per week, body weight = the latest) and why the equal span before is the
 * baseline rather than the first point ever logged.
 *
 * ── BODY WEIGHT STAYS HERE ─────────────────────────────────────────────────
 *
 * It is load-bearing: `effectiveLoadKg` adds it to every pull-up and dip, so a
 * lifter who gained 4 kg holding `+20 × 8` added 4 kg to the bar. Its chip offers
 * the log itself ("Body weight ›"), because the first weigh-in is typed there.
 *
 * ── RECORDS, NEWEST FIRST ──────────────────────────────────────────────────
 *
 * Across every exercise, `prTimeline`'s entries — strict improvements only, the
 * first session sets the bar — one row per exercise per session (the fact, not
 * the estimate: "Heaviest · 82.5 × 5"), newest first, each opening that
 * exercise's history when the shell offers it.
 */

import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { BodyDoor, DoorPill } from '../components/BodyDoor';
import { ChoiceChips, OpenRow, RecordBadge, SectionHead } from '../components/HistoryBits';
import { ScreenHeader } from '../components/ScreenHeader';
import { TrendChart } from '../components/TrendChart';
import { bodyweightAt, bodyweightSeries } from '../lib/bodyweightLog';
import type { CompletedWorkout } from '../lib/completedWorkout';
import { numFont, uiFont } from '../lib/fonts';
import { formatRowDate } from '../lib/historyWeeks';
import {
  comparePeriods,
  describeComparison,
  periodWindow,
  pointsIn,
  PROGRESS_PERIODS,
  weeklyTotals,
  type PeriodReduce,
  type ProgressPeriod,
} from '../lib/progressPeriods';
import { prTimeline, recordLabel, recordSet, type TimelineEntry } from '../lib/records';
import {
  exerciseCountSeries,
  exerciseTopWeightSeries,
  workoutRepsSeries,
  workoutVolumeSeries,
  type TrendPoint,
} from '../lib/trends';
import { formatClock, formatVolumeKg, formatWeight, unitLabel } from '../lib/units';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import { useSettings } from '../state/settingsStore';
import { card, palette, radius } from '../theme/tokens';
import type { Exercise, ID, SetHistory } from '../types/models';

type Metric = 'best' | 'volume' | 'reps' | 'workouts' | 'body';

/** How many records the list shows: the recent ones are the news. */
const RECORDS_SHOWN = 8;

interface ProgressScreenProps {
  workouts: CompletedWorkout[];
  /** Every logged set, keyed by exercise — the same map the nudges read. */
  historyByExerciseId: Record<ID, SetHistory[]>;
  exercisesById: Record<ID, Exercise>;
  /** The `Log | Calendar | Progress` switch, rendered under the header by its owner. */
  toolbar?: ReactNode;
  /** The scroll's foot: clear of the nav pill, since this is a root (4.0). */
  footInset?: number;
  /** `Body weight ›` — the bodyweight log. */
  onOpenBody?: () => void;
  /** `All its history ›` and the records rows. Absent = plain rows, no ›. */
  onOpenExercise?: (exerciseId: ID) => void;
}

interface Chart {
  title: string;
  points: TrendPoint[];
  format: (value: number) => string;
  reduce: PeriodReduce;
  /** The comparison as a percentage of the period before. */
  percent?: boolean;
  /** The series the comparison reads — raw, not bucketed by week. */
  source: TrendPoint[];
  /** What the number on the card is: the period's best, latest, or a weekly mean. */
  headline: number | null;
}

export function ProgressScreen({
  workouts,
  historyByExerciseId,
  exercisesById,
  toolbar,
  footInset = 40,
  onOpenBody,
  onOpenExercise,
}: ProgressScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const unitSystem = useSettings((s) => s.unitSystem);
  /* A setting, charted only here — read rather than threaded through the shell. */
  const bodyweightLog = useSettings((s) => s.bodyweightLog);

  const [metric, setMetric] = useState<Metric>('best');
  const [period, setPeriod] = useState<ProgressPeriod>('w12');
  const [picked, setPicked] = useState<ID | null>(null);

  /**
   * Exercises worth offering: trained at least twice, most recently trained
   * first — the thing you want to look at is almost always the thing you just did.
   */
  const options = useMemo(() => {
    const seen: ID[] = [];
    const sessions = new Map<ID, Set<ID>>();
    for (const workout of workouts) {
      for (const row of workout.sets) {
        if (!seen.includes(row.exerciseId)) seen.push(row.exerciseId);
        const bucket = sessions.get(row.exerciseId) ?? new Set<ID>();
        bucket.add(row.sessionId);
        sessions.set(row.exerciseId, bucket);
      }
    }
    return seen
      .filter((id) => (sessions.get(id)?.size ?? 0) >= 2 && exercisesById[id])
      .map((id) => exercisesById[id]);
  }, [exercisesById, workouts]);

  /* A pick whose exercise was deleted falls back to the most recent one. */
  const exercise = (picked ? exercisesById[picked] : undefined) ?? options[0];
  const window = periodWindow(period, today);
  const weight = (kg: number) => `${formatWeight(kg, unitSystem)} ${unitLabel(unitSystem, lang)}`;

  const chart = useMemo<Chart | null>(() => {
    const perWeek = (source: TrendPoint[], title: string, format: (v: number) => string) => {
      const comparison = comparePeriods(source, period, today, 'perWeek');
      return {
        title,
        points: weeklyTotals(source, window.from, window.to),
        format,
        reduce: 'perWeek' as const,
        percent: true,
        source,
        headline: comparison?.current ?? null,
      };
    };
    if (metric === 'best') {
      if (!exercise) return null;
      const history = historyByExerciseId[exercise.id] ?? [];
      const weighted = exerciseTopWeightSeries(history, exercise.id);
      const timed = exercise.countUnit === 'seconds' || exercise.countUnit === 'rounds';
      /* Unweighted work has no "best set" in kilograms: its best is the count. */
      const source = weighted.some((p) => p.value > 0)
        ? weighted
        : exerciseCountSeries(history, exercise.id);
      const format =
        source === weighted ? weight : timed ? formatClock : (v: number) => String(Math.round(v));
      const points = pointsIn(source, window.from, window.to);
      return {
        title: `${t('Best set')} · ${exercise.name}`,
        points,
        format,
        reduce: 'max',
        source,
        headline: points.length ? Math.max(...points.map((p) => p.value)) : null,
      };
    }
    if (metric === 'volume') {
      return perWeek(workoutVolumeSeries(workouts), t('Volume a week'), (v) =>
        formatVolumeKg(Math.round(v), lang),
      );
    }
    if (metric === 'reps') {
      return perWeek(workoutRepsSeries(workouts), t('Reps a week'), (v) =>
        t('{count} reps', { count: Math.round(v) }),
      );
    }
    if (metric === 'workouts') {
      const source = workouts.map((w) => ({ at: w.startedAt, value: 1 }));
      return {
        ...perWeek(source, t('Workouts per week'), (v) => (Math.round(v * 10) / 10).toString()),
        percent: false,
      };
    }
    const source = bodyweightSeries(bodyweightLog);
    const points = pointsIn(source, window.from, window.to);
    return {
      title: t('Body weight'),
      points,
      format: weight,
      reduce: 'latest',
      source,
      headline: points.length ? points[points.length - 1].value : null,
    };
    // `weight` and the window follow unitSystem/lang/period/today, all listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bodyweightLog,
    exercise,
    historyByExerciseId,
    lang,
    metric,
    period,
    t,
    today,
    unitSystem,
    workouts,
  ]);

  const records = useMemo(() => {
    const lookup = (at: string) => bodyweightAt(bodyweightLog, at);
    const rows: { exercise: Exercise; entry: TimelineEntry }[] = [];
    for (const [id, history] of Object.entries(historyByExerciseId)) {
      const known = exercisesById[id];
      if (!known) continue;
      const seen = new Set<ID>();
      for (const entry of prTimeline(history, id, lookup)) {
        // One row per session: the fact (heaviest / most) before the estimate.
        if (entry.kind === 'e1rm' || seen.has(entry.sessionId)) continue;
        seen.add(entry.sessionId);
        rows.push({ exercise: known, entry });
      }
    }
    return rows.sort((a, b) => b.entry.at.localeCompare(a.entry.at)).slice(0, RECORDS_SHOWN);
  }, [bodyweightLog, exercisesById, historyByExerciseId]);

  const comparison = chart ? comparePeriods(chart.source, period, today, chart.reduce) : null;
  const metrics: { value: Metric; label: string }[] = [
    { value: 'best', label: t('Best set') },
    { value: 'volume', label: t('Volume') },
    { value: 'reps', label: t('Reps') },
    { value: 'workouts', label: t('Workouts per week') },
    { value: 'body', label: t('Body weight') },
  ];

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader kicker={t('History')} bordered={false}>
        {toolbar ? <View className="mt-lg">{toolbar}</View> : null}
      </ScreenHeader>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: footInset }}
        showsVerticalScrollIndicator={false}
      >
        <ChoiceChips options={metrics} value={metric} onChange={setMetric} />

        {metric === 'best' && options.length > 0 ? (
          <View className="mt-md">
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ ...uiFont(500), fontSize: 13, color: palette.inkMuted }}
            >
              {t('Exercise')}
            </Text>
            <View className="mt-xs">
              <ChoiceChips
                scroll
                options={options.map((o) => ({ value: o.id, label: o.name }))}
                value={exercise?.id ?? null}
                onChange={setPicked}
              />
            </View>
            {exercise && onOpenExercise ? (
              <View className="mt-xs flex-row">
                <DoorPill
                  label={t('All its history')}
                  accessibilityLabel={t('All the history of {name}', { name: exercise.name })}
                  onPress={() => onOpenExercise(exercise.id)}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {metric === 'body' && onOpenBody ? (
          <View className="mt-md flex-row">
            <BodyDoor onPress={onOpenBody} />
          </View>
        ) : null}

        <View className="mt-md">
          <ChoiceChips
            options={PROGRESS_PERIODS.map((p) => ({ value: p.value, label: t(p.label) }))}
            value={period}
            onChange={setPeriod}
          />
        </View>

        <View
          className="mt-md"
          style={{
            padding: 16,
            borderRadius: radius.card,
            borderWidth: 1,
            borderColor: card.border,
            backgroundColor: card.fill,
          }}
        >
          {chart && chart.headline != null && chart.points.length >= 2 ? (
            <>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={{ ...uiFont(500), fontSize: 14, color: palette.inkSecondary }}
              >
                {chart.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ ...numFont(700), fontSize: 30, color: palette.ink, marginTop: 2 }}
              >
                {chart.format(chart.headline)}
              </Text>
              {comparison ? (
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{
                    ...uiFont(400),
                    fontSize: 14,
                    color: palette.inkSecondary,
                    marginTop: 2,
                  }}
                >
                  {describeComparison(comparison, period, chart.format, chart.percent)}
                </Text>
              ) : null}
              <View className="mt-md">
                <TrendChart points={chart.points} formatValue={chart.format} />
              </View>
            </>
          ) : (
            <Empty metric={metric} hasWorkouts={workouts.length > 0} />
          )}
        </View>

        {records.length > 0 ? (
          <View className="mt-xl">
            <SectionHead title={t('Records')} meta={t('Newest first')} />
            {records.map(({ exercise: subject, entry }) => {
              const meta = [
                recordLabel(entry.kind, entry.countUnit, lang),
                recordSet(entry, unitSystem),
                formatRowDate(entry.at, today),
              ].join(' · ');
              return (
                <OpenRow
                  key={`${subject.id}-${entry.sessionId}`}
                  lead={<RecordBadge label={t('PR')} />}
                  title={subject.name}
                  meta={meta}
                  accessibilityLabel={`${t('Record')}: ${subject.name}, ${meta}`}
                  onPress={onOpenExercise ? () => onOpenExercise(subject.id) : undefined}
                />
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

function Empty({ metric, hasWorkouts }: { metric: Metric; hasWorkouts: boolean }) {
  const t = useT();
  const text = !hasWorkouts
    ? t('Finish two workouts and the chart draws itself, session by session.')
    : metric === 'body'
      ? t('Log your weight on two days in this period and its line appears here.')
      : metric === 'best'
        ? t(
            'A line needs two sessions in this period. Train an exercise twice and it appears here.',
          )
        : t('A line needs two points in this period. Pick a longer one, or train once more.');
  return (
    <View style={{ paddingVertical: 8, gap: 6 }}>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
      >
        {t('Not enough yet')}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(400), fontSize: 14, color: palette.inkMuted }}
      >
        {text}
      </Text>
    </View>
  );
}
