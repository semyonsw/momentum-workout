/**
 * AiSequenceCard — a suggested TRAINING LOOP, in the chat, waiting for a tap.
 *
 *   ╭────────────────────────────────────────────╮
 *   │ SUGGESTED LOOP                     Applied │
 *   │ 1 Push   2 Pull   3 Legs ▸next   4 Push    │
 *   │ was: Push · Pull · Legs                    │
 *   │ Legs was trained half as often as Push…    │
 *   │ (  Not now  )        (  Apply loop  )      │
 *   ╰────────────────────────────────────────────╯
 *
 * The same contract as `AiProposalCard`: the model SUGGESTS, nothing is written
 * until `Apply loop`, and the shell's toast carries an Undo.
 *
 * `Edit` in the corner makes the card the small editor it used to refuse to be
 * — every other suggestion card can be corrected before Apply, and "almost
 * right, but without that second Push" should not mean Apply-then-fix in the
 * Sequence screen. Two edits, the two a loop suggestion gets wrong: a step taken
 * out (its ✕), and which step is up next (tap it). Adding routines or reordering
 * stays with the Sequence screen, which already is that editor.
 *
 * The steps are numbered and the same routine may appear at several of them —
 * Push at 1 and 4 is exactly what a loop is for. The current loop is drawn
 * underneath as `was`, so the change can be read without leaving the chat.
 */

import { useState } from 'react';
import { Text, View } from 'react-native';

import { BubblePressable } from './bubbles';
import { GlassSurface } from './glass';
import { Icon } from './Icon';
import { pressedStyle } from './motion';
import { SmallPill } from './SettingsKit';
import { useT } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import type { SequenceChatBlock } from '../state/aiStore';
import { useLibrary } from '../state/libraryStore';
import { chip, palette, radius, tint } from '../theme/tokens';

export function AiSequenceCard({
  block,
  onApply,
  onDiscard,
  onRemoveStep,
  onSetNext,
}: {
  block: SequenceChatBlock;
  onApply: () => void;
  onDiscard: () => void;
  /** Edit mode: take the step at `index` out. Absent (with `onSetNext`): no `Edit`. */
  onRemoveStep?: (index: number) => void;
  /** Edit mode: the step at `index` is up next. */
  onSetNext?: (index: number) => void;
}) {
  const t = useT();
  const routines = useLibrary((s) => s.routines);
  const current = useLibrary((s) => s.sequence);
  const nameOf = new Map(routines.map((r) => [r.id, r.name]));
  const steps = block.routineIds.map((id) => nameOf.get(id) ?? t('Deleted routine'));
  const pending = block.status === 'pending';
  const was = current.routineIds.map((id) => nameOf.get(id)).filter(Boolean);
  const [editingOn, setEditing] = useState(false);
  const editable = pending && onRemoveStep != null && onSetNext != null;
  const editing = editable && editingOn;

  return (
    <View style={block.status === 'discarded' ? { opacity: 0.6 } : undefined}>
      <GlassSurface
        tier={block.status === 'discarded' ? 'well' : 'lit'}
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
              {t('Suggested training loop')}
            </Text>
            {block.status === 'accepted' ? (
              <View className="flex-row items-center">
                <Icon name="check" size={13} color={palette.greenBright} />
                <Text className="ml-xs text-label font-semibold text-green-bright">
                  {t('Applied')}
                </Text>
              </View>
            ) : block.status === 'discarded' ? (
              <Text className="text-label font-medium text-ink-faint">{t('Discarded')}</Text>
            ) : editable ? (
              <BubblePressable
                onPress={() => setEditing((on) => !on)}
                radius="pill"
                hitSlop={8}
                accessibilityRole="button"
                accessibilityState={{ expanded: editing }}
                accessibilityLabel={editing ? t('Done editing') : t('Edit this suggestion')}
                style={(state) => [
                  pressedStyle(state),
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    height: 32,
                    paddingHorizontal: 12,
                    borderRadius: radius.pill,
                    backgroundColor: editing ? tint(0.16) : chip,
                  },
                ]}
              >
                {editing ? null : <Icon name="edit" size={12} color={palette.inkMuted} />}
                <Text
                  className={
                    editing
                      ? 'text-label font-semibold text-green-bright'
                      : 'ml-xs text-label font-semibold text-ink-muted'
                  }
                >
                  {editing ? t('Done') : t('Edit')}
                </Text>
              </BubblePressable>
            ) : null}
          </View>

          {editing ? (
            <Text className="mt-sm text-micro text-ink-faint">
              {t('Tap a step to train it next; the cross takes it out.')}
            </Text>
          ) : null}

          <View className="mt-md flex-row flex-wrap" style={{ gap: 8 }}>
            {steps.map((name, index) => {
              const next = index === block.next;
              const chipBody = (
                <>
                  <Text
                    style={{ fontSize: 12.5 }}
                    className="mr-xs font-semibold tabular-nums text-ink-faint"
                  >
                    {index + 1}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                    className="text-label font-medium text-ink"
                  >
                    {name}
                  </Text>
                  {next ? (
                    <Text
                      style={{ fontSize: 12.5, letterSpacing: 0.9 }}
                      className="ml-xs font-semibold uppercase text-green-bright"
                    >
                      {t('next')}
                    </Text>
                  ) : null}
                </>
              );
              if (editing) {
                return (
                  <View
                    key={`${index}-${name}-edit`}
                    style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 4 }}
                  >
                    <BubblePressable
                      onPress={() => onSetNext?.(index)}
                      radius="pill"
                      accessibilityRole="button"
                      accessibilityState={{ selected: next }}
                      accessibilityLabel={t('Train {name} next', { name })}
                      style={(state) => [
                        pressedStyle(state),
                        {
                          flexDirection: 'row',
                          alignItems: 'center',
                          flexShrink: 1,
                          height: 36,
                          paddingHorizontal: 10,
                          borderRadius: radius.pill,
                          borderWidth: 1,
                          borderColor: next ? tint(0.6) : 'rgba(236,241,238,0.16)',
                          backgroundColor: next ? tint(0.18) : 'rgba(6,8,7,0.35)',
                        },
                      ]}
                    >
                      {chipBody}
                    </BubblePressable>
                    {steps.length > 1 ? (
                      <BubblePressable
                        onPress={() => onRemoveStep?.(index)}
                        radius="pill"
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={t('Take out step {n}: {name}', { n: index + 1, name })}
                        style={(state) => [
                          pressedStyle(state),
                          {
                            height: 32,
                            width: 32,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: radius.pill,
                            backgroundColor: chip,
                          },
                        ]}
                      >
                        <Icon name="x" size={12} color={palette.inkMuted} />
                      </BubblePressable>
                    ) : null}
                  </View>
                );
              }
              return (
                <View
                  key={`${index}-${name}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    // A routine name has no length limit: cap the chip at its
                    // row so a long one is cut with an ellipsis, not run out of
                    // the card.
                    maxWidth: '100%',
                    height: 32,
                    paddingHorizontal: 10,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: next ? tint(0.6) : 'rgba(236,241,238,0.08)',
                    backgroundColor: next ? tint(0.18) : 'rgba(6,8,7,0.35)',
                  }}
                >
                  {chipBody}
                </View>
              );
            })}
          </View>

          {pending && was.length > 0 ? (
            <Text numberOfLines={2} className="mt-sm text-label text-ink-faint">
              {t('Now: {loop}', { loop: was.join(' · ') })}
            </Text>
          ) : null}

          {block.why ? (
            <Text className="mt-md text-label text-ink-muted" style={{ lineHeight: 19 }}>
              {block.why}
            </Text>
          ) : null}

          {pending ? (
            <View className="mt-md flex-row" style={{ gap: 8 }}>
              <SmallPill label={t('Not now')} onPress={onDiscard} grow />
              <SmallPill label={t('Apply loop')} tone="success" onPress={onApply} grow />
            </View>
          ) : null}
        </View>
      </GlassSurface>
    </View>
  );
}
