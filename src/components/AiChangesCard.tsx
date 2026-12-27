/**
 * AiChangesCard — suggested SETTINGS changes, in the chat, waiting for a tap.
 *
 *   ╭────────────────────────────────────────────╮
 *   │ SUGGESTED CHANGES                  Applied │
 *   │ Pull-up                                    │
 *   │ Rep ladder max            ~~12~~ → 14      │
 *   │ Settings                                   │
 *   │ Rest between sets       ~~2:00~~ → 1:30    │
 *   │ You hit 12 on every set for two weeks…     │
 *   │ (  Not now  )      (  Apply changes  )     │
 *   ╰────────────────────────────────────────────╯
 *
 * The same contract as `AiSequenceCard`: the model SUGGESTS, nothing is written
 * until `Apply changes`, and the shell's toast carries an Undo. Applied whole —
 * the fields each have their own editor already, and a card that let rows be
 * ticked off one by one would be a second, worse editor for all of them.
 *
 * The rows are the ones STORED with the message (`describeChanges` ran when the
 * answer arrived), not recomputed here: after Apply the stores hold the new
 * values, and a `from` read now would say `1:30 → 1:30`. An empty `from` — a new
 * routine, a first weigh-in — draws only the new value rather than a struck-out blank.
 *
 * A row that TAKES SOMETHING AWAY — a routine, an exercise, a workout, a set —
 * is drawn in the danger hue with a "Removes" line above the buttons: Apply is
 * the only confirm such a delete gets, so it has to read as one. Items the
 * model wrote that could not be applied are counted under the card rather than
 * silently missing.
 *
 * A row that is a WHOLE NEW ORDER (`row.reorder`, `lib/ai/aiOrder.ts`) draws the
 * order itself instead of `from → to` — as rows the user can still drag before
 * Apply (`AiOrderList` says why the order was the first editable field).
 *
 * ── EDIT, THEN APPLY ───────────────────────────────────────────────────────
 *
 * It used to be applied whole. Since the card can create, rename and delete
 * things, `Edit` in the corner turns each row into what changes it: a ✕ to take
 * that change out (and whatever leans on it), − / + on a number, a tap on a name
 * to retype it in a sheet, a tap on a choice to switch it. Every edit goes
 * through `aiActions.editChange`, which re-checks it with the validator the
 * model's answer met and redraws the rows — `lib/ai/aiChangeEdits.ts` says why —
 * so what the card shows is still exactly what Apply will write. A retyped name
 * goes through a sheet rather than a field in the card because the sheet rides
 * the keyboard; a field down in the chat would sit under it. The sheet is
 * portalled to the screen's `SheetHost`, not drawn in the card: a sheet fills
 * its parent, and here the parent is one message in a scroll.
 */

import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { AiOrderList } from './AiOrderList';
import { BubblePressable } from './bubbles';
import { GlassSurface } from './glass';
import { Icon } from './Icon';
import { KeyboardAwareScrollView } from './KeyboardAware';
import { pressedStyle } from './motion';
import { FieldWell, PrimaryButton } from './primitives';
import { SmallPill } from './SettingsKit';
import { SheetCancel, SheetFrame, SheetTitle } from './Sheet';
import { SheetPortal } from './SheetPortal';
import { useT } from '../hooks/useT';
import { uiFont } from '../lib/fonts';
import { changeEditor, type ChangeEdit, type ChangeEditor } from '../lib/ai/aiChangeEdits';
import type { ChangeRow } from '../lib/ai/aiChanges';
import type { DragAutoScroll } from '../hooks/useDragReorder';
import type { ChangesChatBlock } from '../state/aiStore';
import { chip, danger, palette, radius, tint } from '../theme/tokens';

export function AiChangesCard({
  block,
  onApply,
  onDiscard,
  onReorder,
  onEdit,
  onDragging,
  autoScroll,
}: {
  block: ChangesChatBlock;
  onApply: () => void;
  onDiscard: () => void;
  /** A drag on a reorder row: change `changeIndex`'s pending order. */
  onReorder?: (changeIndex: number, order: string[]) => void;
  /** One edit to the change at `at` (`aiActions.editChange`). Absent: no `Edit`. */
  onEdit?: (at: number, edit: ChangeEdit) => void;
  /** A reorder row is in the air — the chat stops scrolling. */
  onDragging?: (dragging: boolean) => void;
  autoScroll?: DragAutoScroll;
}) {
  const t = useT();
  const pending = block.status === 'pending';
  const removes = block.rows.filter((row) => row.destructive).length;
  const [editingOn, setEditing] = useState(false);
  const [texting, setTexting] = useState<{
    at: number;
    label: string;
    editor: Extract<ChangeEditor, { kind: 'text' }>;
  } | null>(null);
  // Only rows that know their change can be edited — a card stored by 4.1.1 has none.
  const editable = pending && onEdit != null && block.rows.some((row) => row.at != null);
  const editing = editable && editingOn;
  const edit = (at: number, change: ChangeEdit) => onEdit?.(at, change);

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
              {t('Suggested changes')}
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
              {t('Take a change out with the cross, or tap a value to change it.')}
            </Text>
          ) : null}

          <View className="mt-md" style={{ gap: 10 }}>
            {block.rows.map((row, index) => {
              const change = row.reorder != null ? block.changes[row.reorder] : undefined;
              if (change?.target === 'order') {
                const changeIndex = row.reorder as number;
                return (
                  <View key={`${index}-order`}>
                    <SubjectLine
                      row={row}
                      onRemove={editing && row.at != null ? () => edit(changeIndex, REMOVE) : null}
                    />
                    <Text numberOfLines={1} className="mb-xs text-label font-medium text-ink">
                      {row.label}
                    </Text>
                    <AiOrderList
                      rows={change.rows}
                      order={change.order}
                      editable={pending && onReorder != null}
                      onReorder={(order) => onReorder?.(changeIndex, order)}
                      onDragging={onDragging}
                      autoScroll={autoScroll}
                    />
                  </View>
                );
              }
              const target = row.at != null ? block.changes[row.at] : undefined;
              if (editing && target && row.at != null) {
                const at = row.at;
                return (
                  <EditRow
                    key={`${index}-${at}-edit`}
                    row={row}
                    editor={changeEditor(target)}
                    onEdit={(e) => edit(at, e)}
                    onText={(editor) => setTexting({ at, label: row.label, editor })}
                  />
                );
              }
              return (
                <View key={`${index}-${row.subject}-${row.label}`}>
                  <Text numberOfLines={1} className="text-micro text-ink-faint">
                    {row.subject}
                  </Text>
                  <View className="flex-row items-center" style={{ gap: 8 }}>
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-label font-medium text-ink"
                      style={row.destructive ? { color: danger } : undefined}
                    >
                      {row.label}
                    </Text>
                    <View className="flex-row items-center" style={{ flexShrink: 1 }}>
                      {row.from ? (
                        <>
                          <Text
                            numberOfLines={1}
                            style={{ textDecorationLine: 'line-through', flexShrink: 1 }}
                            className="text-label tabular-nums text-ink-faint"
                          >
                            {row.from}
                          </Text>
                          <Text className="mx-xs text-label text-ink-faint">→</Text>
                        </>
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={[{ flexShrink: 1 }, row.destructive ? { color: danger } : null]}
                        className="text-label font-semibold tabular-nums text-green-bright"
                      >
                        {row.to}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>

          {block.why ? (
            <Text className="mt-md text-label text-ink-muted" style={{ lineHeight: 19 }}>
              {block.why}
            </Text>
          ) : null}

          {block.dropped ? (
            <Text className="mt-sm text-micro text-ink-faint">
              {t('{n} suggested changes could not be applied and were left out.', {
                n: block.dropped,
              })}
            </Text>
          ) : null}

          {pending && removes > 0 ? (
            <Text className="mt-md text-label font-medium" style={{ color: danger }}>
              {t('Applying removes {n} — Undo is offered right after.', { n: removes })}
            </Text>
          ) : null}

          {pending ? (
            <View className="mt-md flex-row" style={{ gap: 8 }}>
              <SmallPill label={t('Not now')} onPress={onDiscard} grow />
              <SmallPill label={t('Apply changes')} tone="success" onPress={onApply} grow />
            </View>
          ) : null}
        </View>
      </GlassSurface>
      {/* Portalled to the screen's layer (`SheetPortal.tsx`): drawn here, the
          sheet's `absolute inset-0` filled only this card — inside a staggered
          message inside the thread's scroll — so it spilled past the card where
          Android takes no touches, later messages painted over it, and the
          keyboard's scroll-to-end carried it away. */}
      {texting ? (
        <SheetPortal>
          <TextSheet
            title={texting.label}
            initial={texting.editor.value}
            max={texting.editor.max}
            allowEmpty={texting.editor.allowEmpty === true}
            onConfirm={(text) => {
              edit(texting.at, { kind: 'text', text });
              setTexting(null);
            }}
            onCancel={() => setTexting(null)}
          />
        </SheetPortal>
      ) : null}
    </View>
  );
}

const REMOVE: ChangeEdit = { kind: 'remove' };

/** A row's subject, with the ✕ that takes its change out while editing. */
function SubjectLine({ row, onRemove }: { row: ChangeRow; onRemove: (() => void) | null }) {
  const t = useT();
  return (
    <View className="flex-row items-center" style={{ gap: 8 }}>
      <Text numberOfLines={1} className="flex-1 text-micro text-ink-faint">
        {row.subject}
      </Text>
      {onRemove ? (
        <RoundButton
          onPress={onRemove}
          accessibilityLabel={t('Take out: {label}', { label: `${row.subject} ${row.label}` })}
        >
          <Icon name="x" size={12} color={palette.inkMuted} />
        </RoundButton>
      ) : null}
    </View>
  );
}

/**
 * One row in Edit mode. The value keeps its place on the right with its control
 * around it, so the card does not jump between the two modes.
 */
function EditRow({
  row,
  editor,
  onEdit,
  onText,
}: {
  row: ChangeRow;
  editor: ChangeEditor;
  onEdit: (edit: ChangeEdit) => void;
  onText: (editor: Extract<ChangeEditor, { kind: 'text' }>) => void;
}) {
  const t = useT();
  const valueText = (
    <Text
      numberOfLines={1}
      style={[{ flexShrink: 1 }, row.destructive ? { color: danger } : null]}
      className="text-label font-semibold tabular-nums text-green-bright"
    >
      {row.to}
    </Text>
  );
  return (
    <View>
      <SubjectLine row={row} onRemove={() => onEdit(REMOVE)} />
      <View className="mt-xs flex-row items-center" style={{ gap: 8 }}>
        <Text
          numberOfLines={1}
          className="flex-1 text-label font-medium text-ink"
          style={row.destructive ? { color: danger } : undefined}
        >
          {row.label}
        </Text>
        {editor?.kind === 'number' ? (
          <View className="flex-row items-center" style={{ gap: 8, flexShrink: 1 }}>
            <RoundButton
              onPress={() => onEdit({ kind: 'step', direction: -1 })}
              accessibilityLabel={t('Less: {label}', { label: row.label })}
            >
              <Icon name="minus" size={14} color={palette.inkMuted} />
            </RoundButton>
            {valueText}
            <RoundButton
              tone="plus"
              onPress={() => onEdit({ kind: 'step', direction: 1 })}
              accessibilityLabel={t('More: {label}', { label: row.label })}
            >
              <Icon name="plus" size={14} color={palette.greenBright} />
            </RoundButton>
          </View>
        ) : editor?.kind === 'text' || editor?.kind === 'cycle' ? (
          <BubblePressable
            onPress={() => (editor.kind === 'text' ? onText(editor) : onEdit({ kind: 'cycle' }))}
            radius="pill"
            accessibilityRole="button"
            accessibilityLabel={
              editor.kind === 'text'
                ? t('Change: {label}', { label: row.label })
                : t('Switch: {label}', { label: row.label })
            }
            style={(state) => [
              pressedStyle(state),
              {
                flexDirection: 'row',
                alignItems: 'center',
                flexShrink: 1,
                minHeight: 32,
                paddingHorizontal: 12,
                borderRadius: radius.pill,
                backgroundColor: tint(0.12),
              },
            ]}
          >
            {valueText}
            <View style={{ marginLeft: 6 }}>
              <Icon
                name={editor.kind === 'text' ? 'edit' : 'chevron-down'}
                size={12}
                color={palette.greenBright}
              />
            </View>
          </BubblePressable>
        ) : (
          valueText
        )}
      </View>
    </View>
  );
}

function RoundButton({
  onPress,
  accessibilityLabel,
  tone = 'plain',
  children,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  tone?: 'plain' | 'plus';
  children: ReactNode;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [
        pressedStyle(state),
        {
          height: 32,
          width: 32,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: radius.pill,
          backgroundColor: tone === 'plus' ? tint(0.16) : chip,
        },
      ]}
    >
      {children}
    </BubblePressable>
  );
}

/** A name retyped — in a sheet, because a sheet rides the keyboard and the chat does not. */
function TextSheet({
  title,
  initial,
  max,
  allowEmpty,
  onConfirm,
  onCancel,
}: {
  title: string;
  initial: string;
  max: number;
  allowEmpty: boolean;
  onConfirm: (text: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [text, setText] = useState(initial);
  const valid = allowEmpty || text.trim() !== '';
  const submit = () => {
    if (valid) onConfirm(text.slice(0, max));
  };
  return (
    <SheetFrame onDismiss={onCancel} dismissLabel={t('Cancel')}>
      <SheetTitle>{title}</SheetTitle>
      <KeyboardAwareScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 1, marginHorizontal: -4 }}
        contentContainerStyle={{ paddingHorizontal: 4 }}
      >
        <View className="mt-lg">
          <FieldWell
            value={text}
            onChangeText={(next) => setText(next.slice(0, max))}
            autoFocus
            selectAllOnFocus
            lit
            onSubmitEditing={submit}
            accessibilityLabel={title}
          />
        </View>
        <View className="mt-xl">
          <PrimaryButton label={t('Save')} variant={valid ? 'primary' : 'ghost'} onPress={submit} />
          <View className="h-sm" />
          <SheetCancel label={t('Cancel')} onDismiss={onCancel} variant="ghost" />
        </View>
      </KeyboardAwareScrollView>
    </SheetFrame>
  );
}
