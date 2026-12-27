/**
 * ExerciseHistoryScreen — has this actually been going up.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                       Edit exercise   │
 *   │ Bench press                                  │
 *   │ 18 sessions · top 80 kg · same weight 16 days│
 *   │ ╭ Best set       ╮ ╭ Estimated max (e1RM) ╮  │
 *   │ │ 82.5 kg × 5    │ │ 96 kg                │  │
 *   │ ╰ Mon 14 Dec     ╯ ╰ for one rep          ╯  │
 *   │ (✓ Estimated max)( Top weight )              │
 *   │ Up 7.5 kg since 21 Sep, to 96 kg.            │
 *   │   ╱╲ chart ╱╲                                │
 *   │ An estimate, from your best set each session.│
 *   │ Records                                      │
 *   │ [PR] Heaviest 87.5 kg                     ›  │
 *   │      87.5 × 2 · Mon 14 Sep                   │
 *   │ Past sessions                 Newest first   │
 *   │ Mon 14 Dec  [PR]                          ›  │
 *   │ 82.5 kg · 5 5 4                              │
 *   └──────────────────────────────────────────────┘
 *
 * 4.1: two tiles say the standing bests in words — "Best set" and "Estimated
 * max (e1RM)", the abbreviation spelled out once — and ONE chart with two
 * labelled chips replaces the two stacked charts. Records and past sessions are
 * rows that end in ›, because each opens its session in the log; a record carries
 * the family's gradient `PR` mark, and so does a past session that set one.
 *
 * The screen answers one question. Top working weight per session, the sessions
 * that produced it and how long it has been stuck lead nothing but themselves: no
 * volume totals, no badge.
 *
 * ── THE 1RM, REVISITED ─────────────────────────────────────────────────────
 *
 * This header used to refuse an estimated 1RM outright: a number that goes up on
 * its own and tells you nothing about whether to add a plate. Roadmap W5 (T-02)
 * reversed that, for the one thing top weight cannot show — `100 × 3` becoming
 * `100 × 5` is progress the weight line draws flat. It came back on the terms
 * that answered the old objection: one point per session from its best set, a
 * written conclusion above it, and the word "estimate" printed under it every
 * time (`lib/records.ts` has the rules). It is NOT stored on `SetHistory` again
 * — derived on read, so a change of formula never leaves old numbers on disk.
 *
 * The records are the bests told as a history, newest first, each with the set
 * that did it and a tap through to that session. The `PR` badge is the one mark
 * on them: a count of facts, not a medal.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoiceChips, OpenRow, RecordBadge, SectionHead } from '../components/HistoryBits';
import { ScreenHeader } from '../components/ScreenHeader';
import { Kicker } from '../components/primitives';
import { TrendChart } from '../components/TrendChart';
import { describeHistory, plateauDays, sessionRows, topWeightSeries } from '../lib/history';
import { formatRowDate } from '../lib/historyWeeks';
import {
  LADDER_SETS,
  describeLadder,
  isAwaitingMax,
  ladderOf,
  ladderTargets,
  ladderTotal,
  sessionsToNextMax,
} from '../lib/repLadder';
import {
  describeBests,
  describeE1rmTrend,
  e1rmSeries,
  exerciseBests,
  formatBestLoad,
  prTimeline,
  recordLabel,
  recordSet,
  recordValue,
  type RecordSet,
} from '../lib/records';
import { bodyweightAt } from '../lib/bodyweightLog';
import { numFont, uiFont } from '../lib/fonts';
import { formatClock, formatCount, formatWeight, kgToLb, unitLabel } from '../lib/units';
import { term } from '../lib/i18n';
import { useSettings } from '../state/settingsStore';
import { card, chartWash, palette, radius } from '../theme/tokens';
import { useLanguage, useT } from '../hooks/useT';
import { useToday } from '../hooks/useToday';
import type { CountUnit, Exercise, ID, SetHistory, UnitSystem } from '../types/models';

type ChartKind = 'e1rm' | 'weight';

interface ExerciseHistoryScreenProps {
  exercise: Exercise;
  history: SetHistory[];
  onBack: () => void;
  /**
   * Open this exercise in the editor.
   *
   * This screen is where the header action belongs: tapping an exercise anywhere in
   * the app lands here, so it is the one place that is always "about" one exercise —
   * and looking at a wrong name or a wrong starting weight is exactly when you want
   * to fix it.
   */
  onEdit?: () => void;
  onOpenSession?: (sessionId: ID) => void;
}

export function ExerciseHistoryScreen({
  exercise,
  history,
  onBack,
  onEdit,
  onOpenSession,
}: ExerciseHistoryScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const insets = useSafeAreaInsets();
  /* Memoized: the chart replays its entrance for every new `series`, so a series
     rebuilt on each render of this screen redrew the line from nothing on every
     unrelated settings write. */
  const rows = useMemo(() => sessionRows(history, exercise, lang), [exercise, history, lang]);
  const series = useMemo(() => topWeightSeries(rows), [rows]);
  const plateau = useMemo(() => plateauDays(rows), [rows]);
  const loadPrefix = exercise.loadMode === 'added_bodyweight' ? '+' : '';
  /*
   * The ladder, if this exercise runs one. Shown at five sets — the scheme's own
   * shape — because this screen is about the exercise and not about any one
   * routine's set count.
   */
  const ladder = ladderOf(exercise);
  const ladderPlan = ladder ? ladderTargets(ladder, LADDER_SETS) : null;
  const untilPR = ladder ? sessionsToNextMax(ladder, LADDER_SETS) : 0;

  /*
   * THE STANDING BESTS, compared on EFFECTIVE load — so a pull-up at `+20 kg`
   * last year when the lifter weighed 78 does not out-rank the same set at 82
   * today. `lib/records.ts` has the argument for these numbers, and for why the
   * e1RM is only ever an estimate that says so. One bodyweight lookup for the
   * bests, the e1RM line and the records, so they never disagree about what a
   * `+20` set weighed.
   */
  const bodyweightLog = useSettings((s) => s.bodyweightLog);
  const unitSystem = useSettings((s) => s.unitSystem);
  const lookup = useMemo(() => (at: string) => bodyweightAt(bodyweightLog, at), [bodyweightLog]);
  const bests = useMemo(
    () => exerciseBests(history, exercise, lookup),
    [exercise, history, lookup],
  );
  const e1rmPoints = useMemo(
    () => e1rmSeries(history, exercise.id, lookup),
    [exercise.id, history, lookup],
  );
  const timeline = useMemo(
    () => prTimeline(history, exercise.id, lookup),
    [exercise.id, history, lookup],
  );
  const recordSessions = useMemo(() => new Set(timeline.map((e) => e.sessionId)), [timeline]);
  const trend = describeE1rmTrend(e1rmPoints, unitSystem, lang);
  /*
   * NOTHING LOGGED YET: one sentence, not three stacked empty states. The
   * sections arrive with the first session. Timed, distance and round work has
   * no e1RM to estimate; its tile and chip are not drawn.
   */
  const hasSessions = rows.length > 0;
  const estimates = exercise.countUnit === 'reps' && hasSessions;
  const bestsLine = describeBests(
    bests,
    exercise.countUnit,
    // Bests are on-body totals, so no `+` even on added-bodyweight work.
    (kg) => formatBestLoad(kg, unitSystem),
    (count) => formatCount(count, exercise.countUnit),
    lang,
  );
  const bestSet = bests.bestSetLoad ?? bests.heaviest ?? bests.mostCount;
  const topE1rm = e1rmPoints.length ? Math.max(...e1rmPoints.map((p) => p.value)) : null;

  const chartOptions: { value: ChartKind; label: string }[] = [
    ...(estimates && e1rmPoints.length >= 2
      ? [{ value: 'e1rm' as const, label: t('Estimated max') }]
      : []),
    ...(series.length >= 2 ? [{ value: 'weight' as const, label: t('Top weight') }] : []),
  ];
  const [chartPick, setChartPick] = useState<ChartKind>('e1rm');
  const chartKind = chartOptions.some((o) => o.value === chartPick)
    ? chartPick
    : chartOptions[0]?.value;
  const toUnit = (kg: number) => String(Math.round(unitSystem === 'imperial' ? kgToLb(kg) : kg));

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader
        kicker={t('History')}
        title={exercise.name}
        subtitle={describeHistory(rows, plateau, loadPrefix, lang)}
        onBack={onBack}
        /* `Edit exercise`, not `Edit` (#17): on a history screen a bare `Edit`
           reads as editing the HISTORY. */
        action={onEdit ? { label: t('Edit exercise'), tone: 'muted', onPress: onEdit } : undefined}
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          // Edge to edge: nothing above a pushed screen clears the system bar.
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        {hasSessions && (bestSet || topE1rm != null) ? (
          <View className="flex-row" style={{ gap: 10 }}>
            {bestSet ? (
              <Tile
                label={t('Best set')}
                value={describeBestSet(bestSet, exercise.countUnit, unitSystem, lang)}
                note={formatRowDate(bestSet.at, today)}
              />
            ) : null}
            {estimates && topE1rm != null ? (
              <Tile
                label={t('Estimated max (e1RM)')}
                value={`${formatWeight(topE1rm, unitSystem)} ${unitLabel(unitSystem, lang)}`}
                note={t('for one rep')}
              />
            ) : null}
          </View>
        ) : null}

        {/* Every best in one quiet line — the tiles hold two of them. */}
        {bestsLine ? (
          <Text maxFontSizeMultiplier={1.3} className="mt-sm text-label text-ink-faint">
            {t('Best')} {bestsLine}
          </Text>
        ) : null}

        {/*
          THE LADDER, above the chart, because it is the only thing on this screen
          that says what to do NEXT. It answers "how far to the next max" in
          sessions rather than weeks: a ladder moves when you meet it.
        */}
        {ladder && isAwaitingMax(ladder) ? (
          <>
            <Kicker tone="green" className="mt-xl">
              {t('Waiting for your max')}
            </Kicker>
            <Text className="mt-xs text-label text-ink-muted">
              {t('Your max is found in the next workout: set 1 is all-out')}
            </Text>
          </>
        ) : ladder && ladderPlan ? (
          <>
            <Kicker tone="green" className="mt-xl">
              {t('Ladder · max {max}', { max: ladder.max })}
            </Kicker>
            <Text style={numFont(600)} className="mt-sm text-title text-ink">
              {describeLadder(ladderPlan)}
            </Text>
            <Text style={numFont(600)} className="mt-xs text-label text-ink-muted">
              {t('{count} {unit}', {
                count: ladderTotal(ladderPlan),
                unit: term('unit', 'reps', lang),
              })}{' '}
              ·{' '}
              {untilPR === 1
                ? t('meet it and the max becomes {max}', { max: ladder.max + 1 })
                : t('{count} met sessions to a max of {max}', {
                    count: untilPR,
                    max: ladder.max + 1,
                  })}
            </Text>
          </>
        ) : null}

        {/*
          ONE CHART. The estimate leads, its conclusion written ABOVE the line so
          the chart is the evidence for a sentence; one hue, an even wash, and the
          word "estimate" under it every time. Top weight is the other chip.
        */}
        {chartKind ? (
          <View className="mt-xl">
            {chartOptions.length > 1 ? (
              <ChoiceChips options={chartOptions} value={chartKind} onChange={setChartPick} />
            ) : null}
            {chartKind === 'e1rm' ? (
              <>
                {trend ? (
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
                    className="mt-sm"
                  >
                    {trend.text}
                  </Text>
                ) : null}
                <View className="mt-md">
                  <TrendChart points={e1rmPoints} flatWash={chartWash.flat} formatValue={toUnit} />
                </View>
                <Text className="mt-xs text-label text-ink-faint">
                  {t('An estimate, from your best set each session.')}
                </Text>
              </>
            ) : (
              <>
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
                  className="mt-sm"
                >
                  {t('Top working weight')}
                </Text>
                <View className="mt-md">
                  <TrendChart points={series} formatValue={toUnit} />
                </View>
              </>
            )}
          </View>
        ) : estimates ? (
          <Text className="mt-xl text-label text-ink-muted">
            {t(
              'Your estimated 1-rep max is drawn here from your second session with a weighted set of reps.',
            )}
          </Text>
        ) : null}

        {hasSessions ? (
          <View className="mt-xl">
            <SectionHead title={t('Records')} />
            {timeline.length > 0 ? (
              timeline.map((entry) => {
                const label = recordLabel(entry.kind, entry.countUnit, lang);
                const date = formatRowDate(entry.at, today);
                const value = recordValue(entry, unitSystem, lang);
                const theSet = recordSet(entry, unitSystem);
                return (
                  <OpenRow
                    key={`${entry.sessionId}-${entry.kind}`}
                    lead={<RecordBadge label={t('PR')} />}
                    title={`${label} ${value}`}
                    meta={`${theSet} · ${date}`}
                    accessibilityLabel={`${label}, ${date}: ${value}, ${t('the set: {set}', { set: theSet })}`}
                    onPress={onOpenSession ? () => onOpenSession(entry.sessionId) : undefined}
                  />
                );
              })
            ) : (
              <Text className="text-label text-ink-muted">
                {t(
                  'A record appears here when a session beats your best so far: the heaviest set, the most reps, or the best e1RM. Your first session sets the bar.',
                )}
              </Text>
            )}
          </View>
        ) : null}

        {hasSessions ? (
          <View className="mt-xl">
            <SectionHead title={t('Past sessions')} meta={t('Newest first')} />
            {rows.map((row) => (
              <OpenRow
                key={row.sessionId}
                title={formatRowDate(row.performedAt, today)}
                badge={
                  recordSessions.has(row.sessionId) ? <RecordBadge label={t('PR')} /> : undefined
                }
                meta={`${row.lead}${row.drops ?? ''}`}
                accessibilityLabel={`${formatRowDate(row.performedAt, today)}: ${row.lead}${row.drops ?? ''}`}
                onPress={onOpenSession ? () => onOpenSession(row.sessionId) : undefined}
              />
            ))}
          </View>
        ) : (
          <Text className="mt-xl text-body text-ink-muted">
            {t(
              'Nothing logged yet. Your sessions, records and progress show up here after your first workout with this exercise.',
            )}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

/** "82.5 kg × 5" / "+20 kg × 8" / "15 reps" / "3:10" — the best set as one line. */
function describeBestSet(
  best: RecordSet,
  countUnit: CountUnit,
  unitSystem: UnitSystem,
  lang: ReturnType<typeof useLanguage>,
): string {
  const count =
    countUnit === 'seconds' || countUnit === 'rounds'
      ? formatClock(best.count)
      : formatCount(best.count, countUnit);
  if (best.weightKg == null || best.weightKg === 0) return count;
  return `${formatWeight(best.weightKg, unitSystem)} ${unitLabel(unitSystem, lang)} × ${best.count}`;
}

/** One standing best: label, the number, a dim note under it. */
function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}, ${note}`}
      style={{
        flex: 1,
        padding: 14,
        gap: 4,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: card.border,
        backgroundColor: card.fill,
      }}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(500), fontSize: 13, color: palette.inkMuted }}
      >
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        maxFontSizeMultiplier={1.3}
        style={{ ...numFont(700), fontSize: 20, color: palette.ink }}
      >
        {value}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ ...uiFont(400), fontSize: 12.5, color: palette.inkFaint }}
      >
        {note}
      </Text>
    </View>
  );
}
