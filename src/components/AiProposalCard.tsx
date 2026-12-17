/**
 * AiProposalCard — a suggested routine, in the chat, waiting for a tap.
 *
 *   SUGGESTED EDIT · PUSH                       ✓ Applied
 *   Push
 *   4 changes · 5 exercises · 16 sets
 *   ┌───────────────────────────────────────────┐
 *   │ Bench press      4 × 8 · 60 kg  4 × 6 · 65 kg  CHANGED │
 *   │ Cable fly (struck)                        REMOVED │
 *   └───────────────────────────────────────────┘
 *   ( Not now )  ( Edit numbers )  ( Apply changes )
 *
 * 4.1: three worded pills. `Edit numbers` opens the review screen (it was
 * `Edit numbers`), `Not now` discards the suggestion from the card itself
 * (until 4.0 only the review screen could), and the apply pill is the
 * success-outlined one — the gradient belongs to a screen's one primary action,
 * and a chat can hold several of these cards.
 *
 * ── THE OLD VALUE IS ON THE CARD ───────────────────────────────────────────
 *
 * An edit that only showed the new numbers would ask the user to remember the
 * routine to know what is changing. So a changed row shows what it was, struck
 * through, beside what it would become — the diff is the card. Statuses come from
 * `rowStatus`, which compares numbers, never from the model's own labels.
 *
 * Pending is the lit pane with the hero bloom; once decided it keeps its place in
 * the chat as a record — `✓ Added`, or `Discarded` at 60% on a well — and loses
 * its buttons, because a decision in a chat history is not a control.
 */

import { Text, View, useWindowDimensions } from 'react-native';

import { GlassSurface } from './glass';
import { Icon } from './Icon';
import { SmallPill } from './SettingsKit';
import { useT } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import { proposalNumbersFitBesideName, proposalRowWidth } from '../lib/proposalRow';
import {
  proposalTotals,
  rowStatus,
  valuesDiffer,
  type ProposalRow,
  type RowValues,
} from '../lib/ai/aiProposal';
import type { StoredProposal } from '../state/aiStore';
import { palette, radius } from '../theme/tokens';

/** `8`, or `8–10` for a range — the bottom first, as the user would say it. */
export function formatReps(values: RowValues): string {
  return values.repsMin != null && values.repsMin < values.reps
    ? `${values.repsMin}–${values.reps}`
    : String(values.reps);
}

/** `4 × 8–10 · 60 kg`, or `BW` for no weight. */
export function formatRow(values: RowValues, kg: string, bw: string): string {
  const load = values.weightKg > 0 ? `${values.weightKg} ${kg}` : bw;
  return `${values.sets} × ${formatReps(values)} · ${load}`;
}

/**
 * A row that is `changed` ONLY because the model put it elsewhere: its numbers
 * are the ones it had. Striking those through beside themselves would read as a
 * change that is not there, so such a row says `moved` instead.
 */
export function movedOnly(row: ProposalRow): boolean {
  return row.moved === true && row.was != null && !row.removed && !valuesDiffer(row, row.was);
}

export function AiProposalCard({
  stored,
  onReview,
  onAccept,
  onDiscard,
}: {
  stored: StoredProposal;
  onReview: () => void;
  onAccept: () => void;
  /** `Not now` — the suggestion stays in the chat, marked Discarded. */
  onDiscard?: () => void;
}) {
  const t = useT();
  const { proposal, status } = stored;
  const isNew = proposal.kind === 'new';
  const totals = proposalTotals(proposal);
  const pending = status === 'pending';
  const rowWidth = proposalRowWidth(useWindowDimensions().width);
  const applyLabel = isNew
    ? t('Add to routines')
    : totals.changes === 1
      ? t('Apply change')
      : t('Apply changes');

  const meta = [
    isNew
      ? proposal.focus
      : t(totals.changes === 1 ? '{count} change' : '{count} changes', { count: totals.changes }),
    t('{exercises} exercises · {sets} sets', { exercises: totals.exercises, sets: totals.sets }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={status === 'discarded' ? { opacity: 0.6 } : undefined}>
      <GlassSurface
        tier={status === 'discarded' ? 'well' : 'lit'}
        radius={radius.card}
        glow={pending ? 'hero' : 'none'}
        shadow={pending ? 'e2' : 'none'}
        flat
      >
        <View style={{ padding: 16 }}>
          <View className="flex-row items-center">
            <Text
              numberOfLines={1}
              style={{ ...uiFont(600), fontSize: 13, lineHeight: 18 }}
              className="flex-1 text-green-bright"
            >
              {isNew
                ? t('Suggested routine')
                : t('Suggested edit · {name}', { name: proposal.name })}
            </Text>
            {status === 'accepted' ? (
              <View className="flex-row items-center">
                <Icon name="check" size={13} color={palette.greenBright} />
                <Text className="ml-xs text-label font-semibold text-green-bright">
                  {isNew ? t('Added') : t('Applied')}
                </Text>
              </View>
            ) : status === 'discarded' ? (
              <Text className="text-label font-medium text-ink-faint">{t('Discarded')}</Text>
            ) : null}
          </View>

          <Text
            numberOfLines={2}
            style={{ fontSize: 22, lineHeight: 27 }}
            className="mt-xs font-semibold text-ink"
          >
            {proposal.name}
          </Text>
          <Text
            numberOfLines={2}
            style={{ fontSize: 13 }}
            className="mt-[2px] tabular-nums text-ink-muted"
          >
            {meta}
          </Text>

          <View
            style={{
              marginTop: 12,
              borderRadius: 14,
              overflow: 'hidden',
              backgroundColor: 'rgba(6,8,7,0.35)',
              borderWidth: 1,
              borderColor: 'rgba(236,241,238,0.045)',
            }}
          >
            {proposal.rows.map((row, index) => (
              <RowLine
                key={row.key}
                row={row}
                isNew={isNew}
                first={index === 0}
                rowWidth={rowWidth}
              />
            ))}
          </View>

          {/* Two rows, not three pills in one: in a chat card on a 360–412 dp
              phone a third of the width leaves 58–76 dp for a label, and
              "Edit numbers" / "Add to routines" were cut off. The commit
              gets the full width under the two quieter answers. */}
          {pending ? (
            <View className="mt-md" style={{ gap: 8 }}>
              <View className="flex-row" style={{ gap: 8 }}>
                {onDiscard ? <SmallPill label={t('Not now')} onPress={onDiscard} grow /> : null}
                <SmallPill label={t('Edit numbers')} onPress={onReview} grow />
              </View>
              <View className="flex-row">
                <SmallPill label={applyLabel} tone="success" onPress={onAccept} grow />
              </View>
            </View>
          ) : null}
        </View>
      </GlassSurface>
    </View>
  );
}

/**
 * One exercise: its name, then the numbers and the tag — beside the name where
 * all of it fits, on a line of their own under it where it does not, so the
 * name keeps the full width and nothing is cut (`lib/proposalRow.ts`).
 */
function RowLine({
  row,
  isNew,
  first,
  rowWidth,
}: {
  row: ProposalRow;
  isNew: boolean;
  first: boolean;
  rowWidth: number;
}) {
  const t = useT();
  const kg = t('kg');
  const bw = t('BW');
  const state = rowStatus(row);
  const moved = movedOnly(row);
  const was = state === 'changed' && row.was && !moved ? formatRow(row.was, kg, bw) : undefined;
  const now = formatRow(row, kg, bw);
  const tag = !isNew && state !== 'same' ? (moved ? t('moved') : t(state)) : undefined;
  const oneLine = proposalNumbersFitBesideName({ name: row.name, was, now, tag }, rowWidth);
  const struck = state === 'removed' ? 'line-through' : 'none';

  const name = (
    <Text
      numberOfLines={1}
      style={{ fontSize: 14, textDecorationLine: struck }}
      className={[
        oneLine ? 'flex-1 pr-sm' : '',
        state === 'removed' ? 'text-ink-faint' : 'text-ink',
      ].join(' ')}
    >
      {row.name}
    </Text>
  );
  const numbers = (
    <>
      {was ? (
        <Text
          numberOfLines={1}
          style={{ fontSize: 12.5, textDecorationLine: 'line-through', marginRight: 6 }}
          className="tabular-nums text-ink-faint"
        >
          {was}
        </Text>
      ) : null}
      <Text
        numberOfLines={1}
        style={{ fontSize: 13, textDecorationLine: struck }}
        className={[
          'font-semibold tabular-nums',
          state === 'removed'
            ? 'text-ink-faint'
            : state === 'same' || moved
              ? 'text-ink-muted'
              : 'text-green-bright',
        ].join(' ')}
      >
        {now}
      </Text>
      {tag ? (
        <Text
          style={{ fontSize: 12.5, letterSpacing: 0.9, marginLeft: 8 }}
          className={[
            'font-semibold uppercase',
            state === 'removed' ? 'text-ink-muted' : 'text-green-bright',
          ].join(' ')}
        >
          {tag}
        </Text>
      ) : null}
    </>
  );

  return (
    <View
      style={{
        flexDirection: oneLine ? 'row' : 'column',
        alignItems: oneLine ? 'center' : 'stretch',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: 'rgba(30,37,35,0.8)',
      }}
    >
      {name}
      {oneLine ? (
        numbers
      ) : (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 2 }}
        >
          {numbers}
        </View>
      )}
    </View>
  );
}
