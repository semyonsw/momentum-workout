/**
 * AiReviewScreen — a suggestion from the AI coach, opened, every number on it
 * editable before anything is written.
 *
 *   ‹ Back
 *   Suggested changes                    5 exercises · 16 sets
 *   Routine name  [ Push                         ]
 *   ╭ Why ─────────────────────────────────────╮
 *   │ You did all 6 reps on every set …        │
 *   ╰──────────────────────────────────────────╯
 *   What stood out   [ 5 exercises ] [ 16 sets ] [ 3 changes ]
 *   Suggested changes
 *   ╭ Bench press                     Changed  ╮
 *   │ Was   3 × 6 · 80 kg                      │
 *   │ New   3 × 5 · 82.5 kg                    │
 *   │ ( Skip )  ( Edit numbers )               │
 *   ╰──────────────────────────────────────────╯
 *   ┆ + Add an exercise ┆        ( Discard suggestion )
 *   [        Apply all suggestions        ]   ← pinned, the one primary
 *
 * ── THE MODEL PROPOSES, THE USER DISPOSES ──────────────────────────────────
 *
 * A suggestion is a draft and this is the screen that makes it the user's:
 * every row's sets, reps and weight, a row skipped or kept, one added from the
 * library, the name retyped. Nothing is written until the pinned button, and
 * it applies the whole suggestion at once — the same single, undoable write it
 * always was (`aiActions.applyProposal`). There is no per-row Apply: a row you
 * do not want is `Skip`ped, which is the same decision said the other way.
 *
 * ── 4.1: WAS AND NEW, IN WORDS ─────────────────────────────────────────────
 *
 * Each row used to be three `− value +` wells under the name — nine glyph
 * buttons per row, the old numbers in faint strikethrough. Now a row reads as
 * a table, `Was` over `New`, and its numbers open under `Edit numbers` as
 * worded steppers (`SettingsKit.LabelledStepper`), each number also a button
 * that types an exact value. The arithmetic of every edit is still
 * `lib/ai/aiProposal.ts`, and every edit is saved to the proposal as it is
 * made, so leaving for the chat and coming back finds it where it was left.
 */

import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { BubblePressable } from '../components/bubbles';
import { Card, DashedAdd } from '../components/primitives';
import { Lamps } from '../components/glass';
import { Icon } from '../components/Icon';
import { pressedStyle } from '../components/motion';
import { NumberSheet } from '../components/NumberSheet';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  GUTTER,
  LabelledStepper,
  PagePill,
  PinnedCta,
  SectionHeading,
  SmallPill,
  usePinnedCtaClearance,
} from '../components/SettingsKit';
import { Sheet } from '../components/Sheet';
import { formatReps, formatRow, movedOnly } from '../components/AiProposalCard';
import { useT } from '../hooks/useT';
import { nextStartWeights } from '../lib/ai/aiContext';
import {
  addRow,
  keepRow,
  proposalTotals,
  removeRow,
  renameProposal,
  rowStatus,
  setRowValue,
  stepRow,
  type ProposalRow,
  type ReviewProposal,
  type RowField,
} from '../lib/ai/aiProposal';
import { tap } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { useAi } from '../state/aiStore';
import { useLibrary } from '../state/libraryStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';
import { card, field, palette, radius } from '../theme/tokens';

export interface AiReviewScreenProps {
  proposalId: string;
  onBack: () => void;
  onAccept: () => void;
  onDiscard: () => void;
}

export function AiReviewScreen({ proposalId, onBack, onAccept, onDiscard }: AiReviewScreenProps) {
  const t = useT();
  const stored = useAi((s) => s.proposals[proposalId]);
  const exercises = useLibrary((s) => s.exercises);
  const workouts = useWorkoutHistory((s) => s.workouts);
  const lastWeights = useMemo(() => nextStartWeights(exercises, workouts), [exercises, workouts]);
  const [picking, setPicking] = useState(false);
  const [typing, setTyping] = useState<{ key: string; field: RowField } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const ctaClearance = usePinnedCtaClearance();

  if (!stored) {
    return (
      <View className="flex-1 bg-bg">
        <ScreenHeader kicker={t('AI suggestion')} onBack={onBack} />
      </View>
    );
  }
  const proposal = stored.proposal;
  const isNew = proposal.kind === 'new';
  const totals = proposalTotals(proposal);
  const update = (next: ReviewProposal) => useAi.getState().updateProposal(proposalId, next);
  const taken = new Set(proposal.rows.map((row) => row.exerciseId).filter(Boolean));
  const typingRow = typing ? proposal.rows.find((r) => r.key === typing.key) : undefined;
  const findings = [
    { value: String(totals.exercises), label: t('Exercises') },
    { value: String(totals.sets), label: t('Sets in total') },
    ...(isNew ? [] : [{ value: String(totals.changes), label: t('Changes') }]),
  ];

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <Lamps section="Workout" />
      <ScreenHeader
        kicker={isNew ? t('New routine') : t('Suggested changes')}
        subtitle={t('From your AI coach · {exercises} exercises · {sets} sets', {
          exercises: totals.exercises,
          sets: totals.sets,
        })}
        onBack={onBack}
      />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: ctaClearance }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginHorizontal: GUTTER, gap: 6 }}>
          <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
            {t('Routine name')}
          </Text>
          <TextInput
            value={proposal.name}
            onChangeText={(name) => update(renameProposal(proposal, name))}
            maxLength={40}
            accessibilityLabel={t('Routine name')}
            placeholder={t('Routine name')}
            placeholderTextColor={palette.inkFaint}
            style={{
              height: 52,
              paddingHorizontal: 16,
              borderRadius: radius.row,
              borderWidth: 1,
              borderColor: palette.hairline,
              backgroundColor: field,
              ...uiFont(500),
              fontSize: 17,
              color: palette.ink,
            }}
          />
          {proposal.focus ? (
            <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
              {proposal.focus}
            </Text>
          ) : null}
        </View>

        {proposal.why ? (
          <View style={{ marginHorizontal: GUTTER, marginTop: 16 }}>
            <Card>
              <View style={{ padding: 18, gap: 6 }}>
                <Text style={{ ...uiFont(600), fontSize: 13, color: palette.greenBright }}>
                  {t('Why')}
                </Text>
                <Text style={{ ...uiFont(400), fontSize: 15, lineHeight: 21, color: palette.ink }}>
                  {proposal.why}
                </Text>
              </View>
            </Card>
          </View>
        ) : null}

        <SectionHeading>{t('What stood out')}</SectionHeading>
        <View className="flex-row" style={{ marginHorizontal: GUTTER, gap: 10 }}>
          {findings.map((finding) => (
            <View
              key={finding.label}
              style={{
                flex: 1,
                padding: 14,
                borderRadius: radius.card,
                borderWidth: 1,
                borderColor: card.border,
                backgroundColor: card.fill,
              }}
            >
              <Text style={{ ...numFont(700), fontSize: 24, lineHeight: 30, color: palette.ink }}>
                {finding.value}
              </Text>
              <Text style={{ ...uiFont(500), fontSize: 14, color: palette.inkSecondary }}>
                {finding.label}
              </Text>
            </View>
          ))}
        </View>

        <SectionHeading>{isNew ? t('Exercises') : t('Suggested changes')}</SectionHeading>
        <Text
          style={{
            ...uiFont(400),
            fontSize: 13,
            lineHeight: 18,
            color: palette.inkMuted,
            marginHorizontal: GUTTER,
            marginBottom: 10,
          }}
        >
          {t(
            'A weight here is where the exercise starts. Once it has been logged, each session opens on what you last lifted.',
          )}
        </Text>

        <View style={{ marginHorizontal: GUTTER, gap: 10 }}>
          {proposal.rows.map((row) => (
            <RowCard
              key={row.key}
              row={row}
              isNew={isNew}
              editing={editing === row.key}
              onEdit={() => setEditing(editing === row.key ? null : row.key)}
              onStep={(field, direction) => {
                tap();
                update(stepRow(proposal, row.key, field, direction));
              }}
              onType={(field) => setTyping({ key: row.key, field })}
              onSkip={() => {
                tap();
                if (editing === row.key) setEditing(null);
                update(removeRow(proposal, row.key));
              }}
              onKeep={() => {
                tap();
                update(keepRow(proposal, row.key));
              }}
            />
          ))}
        </View>

        <View style={{ marginHorizontal: GUTTER, marginTop: 12 }}>
          <DashedAdd label={t('Add an exercise')} onPress={() => setPicking(true)} />
        </View>
        <PagePill label={t('Discard suggestion')} onPress={onDiscard} />
      </KeyboardAwareScrollView>

      <PinnedCta
        label={isNew ? t('Add to routines') : t('Apply all suggestions')}
        onPress={onAccept}
      />

      {picking ? (
        <Sheet title={t('Add an exercise')} onDismiss={() => setPicking(false)}>
          {exercises
            .filter((e) => !e.isArchived && !taken.has(e.id))
            .map((exercise) => (
              <BubblePressable
                key={exercise.id}
                onPress={() => {
                  update(addRow(proposal, exercise, lastWeights));
                  setPicking(false);
                }}
                radius={radius.row}
                accessibilityRole="button"
                accessibilityLabel={exercise.name}
                style={(state) => [
                  pressedStyle(state),
                  { height: 52, flexDirection: 'row', alignItems: 'center' },
                ]}
              >
                <Text numberOfLines={1} className="flex-1 text-body text-ink">
                  {exercise.name}
                </Text>
                <Icon name="plus" size={16} color={palette.greenBright} />
              </BubblePressable>
            ))}
        </Sheet>
      ) : null}

      {typing && typingRow ? (
        <NumberSheet
          title={t(FIELD_LABEL[typing.field])}
          // The exact value: a 62.5 kg row confirmed untouched must stay 62.5.
          initial={
            typing.field === 'weightKg'
              ? Math.round(typingRow.weightKg * 10) / 10
              : Math.round(typingRow[typing.field])
          }
          decimal={typing.field === 'weightKg'}
          min={typing.field === 'weightKg' ? 0 : 1}
          onConfirm={(value) => {
            update(setRowValue(proposal, typing.key, typing.field, value));
            setTyping(null);
          }}
          onCancel={() => setTyping(null)}
        />
      ) : null}
    </View>
  );
}

const FIELD_LABEL: Record<RowField, string> = { sets: 'Sets', reps: 'Reps', weightKg: 'Kg' };

function RowCard({
  row,
  isNew,
  editing,
  onEdit,
  onStep,
  onType,
  onSkip,
  onKeep,
}: {
  row: ProposalRow;
  isNew: boolean;
  editing: boolean;
  onEdit: () => void;
  onStep: (field: RowField, direction: 1 | -1) => void;
  onType: (field: RowField) => void;
  onSkip: () => void;
  onKeep: () => void;
}) {
  const t = useT();
  const state = rowStatus(row);
  const kg = t('kg');
  const bw = t('BW');
  const skipped = state === 'removed';
  // Moved and nothing else: its `was` would repeat its own numbers — `movedOnly`.
  const moved = movedOnly(row);
  const tag =
    row.exerciseId == null
      ? t('New to library')
      : isNew
        ? null
        : state === 'same'
          ? null
          : moved
            ? t('Moved')
            : state === 'removed'
              ? t('Skipped')
              : state === 'new'
                ? t('Added')
                : t('Changed');
  const showWas = row.was != null && ((state === 'changed' && !moved) || skipped);
  const differs = (a: number | undefined, b: number | undefined) => row.was != null && a !== b;

  return (
    <View
      style={{
        padding: 16,
        gap: 10,
        borderRadius: radius.card,
        borderWidth: editing ? 1.5 : 1,
        borderStyle: skipped ? 'dashed' : 'solid',
        borderColor: editing ? palette.green : card.border,
        backgroundColor: card.fill,
        opacity: skipped ? 0.7 : 1,
      }}
    >
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <Text
          numberOfLines={2}
          style={{
            ...uiFont(600),
            flex: 1,
            fontSize: 17,
            lineHeight: 22,
            color: skipped ? palette.inkMuted : palette.ink,
          }}
        >
          {row.name}
        </Text>
        {tag ? (
          <Text
            style={{
              ...uiFont(600),
              fontSize: 13,
              color: skipped ? palette.inkMuted : palette.greenBright,
            }}
          >
            {tag}
          </Text>
        ) : null}
      </View>

      <View
        style={{
          borderRadius: radius.row,
          backgroundColor: 'rgba(236,241,238,0.04)',
          paddingHorizontal: 12,
          paddingVertical: 4,
        }}
      >
        {showWas && row.was ? (
          <TableLine label={t('Was')} value={formatRow(row.was, kg, bw)} />
        ) : null}
        {skipped ? null : (
          <TableLine
            label={showWas ? t('New') : t('Plan')}
            value={formatRow(row, kg, bw)}
            accent={showWas || (!isNew && state === 'new')}
            ruled={showWas}
          />
        )}
      </View>

      {skipped ? (
        <View className="flex-row items-center justify-between">
          <Text style={{ ...uiFont(500), fontSize: 14, color: palette.inkMuted }}>
            {t('Left out when you apply')}
          </Text>
          <SmallPill label={t('Keep')} onPress={onKeep} />
        </View>
      ) : (
        <View className="flex-row" style={{ gap: 8 }}>
          <SmallPill
            label={t('Skip')}
            accessibilityLabel={t('Skip {name}', { name: row.name })}
            onPress={onSkip}
            grow
          />
          <SmallPill
            label={editing ? t('Done editing') : t('Edit numbers')}
            accessibilityLabel={`${editing ? t('Done editing') : t('Edit numbers')}: ${row.name}`}
            onPress={onEdit}
            grow
          />
        </View>
      )}

      {editing && !skipped ? (
        <View style={{ borderTopWidth: 1, borderTopColor: palette.hairline }}>
          <LabelledStepper
            label={t('Sets')}
            value={String(row.sets)}
            lessLabel={t('1 fewer')}
            moreLabel={t('1 more')}
            highlight={differs(row.sets, row.was?.sets)}
            onLess={() => onStep('sets', -1)}
            onMore={() => onStep('sets', 1)}
            onType={() => onType('sets')}
          />
          <LabelledStepper
            label={t('Reps')}
            value={formatReps(row)}
            lessLabel={t('1 fewer')}
            moreLabel={t('1 more')}
            disabled={row.repsLocked}
            note={row.repsLocked ? t('Set by the exercise') : undefined}
            highlight={
              row.was != null &&
              (row.reps !== row.was.reps || (row.repsMin ?? null) !== (row.was.repsMin ?? null))
            }
            onLess={() => onStep('reps', -1)}
            onMore={() => onStep('reps', 1)}
            onType={() => onType('reps')}
          />
          <LabelledStepper
            label={t('Weight')}
            value={row.weightKg > 0 ? `${row.weightKg} ${kg}` : bw}
            lessLabel={t('{amount} less', { amount: `2.5 ${kg}` })}
            moreLabel={t('{amount} more', { amount: `2.5 ${kg}` })}
            disabled={row.weightLocked}
            note={row.weightLocked ? t('Set by the exercise') : undefined}
            highlight={differs(row.weightKg, row.was?.weightKg)}
            onLess={() => onStep('weightKg', -1)}
            onMore={() => onStep('weightKg', 1)}
            onType={() => onType('weightKg')}
          />
        </View>
      ) : null}
    </View>
  );
}

/** One line of a row's Was / New table. */
function TableLine({
  label,
  value,
  accent = false,
  ruled = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
  ruled?: boolean;
}) {
  return (
    <View
      className="flex-row items-center justify-between"
      style={{
        minHeight: 32,
        gap: 10,
        borderTopWidth: ruled ? 1 : 0,
        borderTopColor: palette.hairline,
      }}
    >
      <Text style={{ ...uiFont(400), fontSize: 14, color: palette.inkMuted }}>{label}</Text>
      <Text
        numberOfLines={1}
        style={{
          ...numFont(accent ? 700 : 600),
          fontSize: 14,
          color: accent ? palette.greenBright : palette.inkSecondary,
        }}
      >
        {value}
      </Text>
    </View>
  );
}
