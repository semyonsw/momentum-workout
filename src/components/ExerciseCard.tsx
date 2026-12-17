/**
 * ExerciseCard — one exercise inside the active session (4.1).
 *
 * Collapsed (not the open exercise):
 *   ╭──────────────────────────────────────────────╮
 *   │ Incline dumbbell press                Open › │
 *   │ Next · 0 of 3 sets · last time 30 kg × 8     │
 *   │ ( Move up )( Move down )                     │
 *   ╰──────────────────────────────────────────────╯
 *
 * Open:
 *   ╭──────────────────────────────────────────────╮
 *   │ Bench press                                  │
 *   │ 4 × 6–8 reps · 2 of 4 done · tap a set number to move it
 *   │ SET  LAST      KG    REPS    LOG             │
 *   │ [W]  40 × 10   40     10   Done ✓            │
 *   │ [3]  80 × 6    80      6   ▓ Log ▓           │  ← `SetRow`
 *   │  Set 3  ( Move up )( Move down )( Remove )   │  ← the tapped set's tools
 *   │ (+ Add set)(+ Add warm-up)(Rest 2:30)        │
 *   │ ( Rest, targets and cue › )                  │
 *   │ ( Move up )( Move down )( Remove exercise )  │
 *   ╰──────────────────────────────────────────────╯
 *
 * At most one card is open at a time, and NONE is a legal answer — tapping the
 * open card's name shuts it. That is the whole navigation model of the logging
 * screen: the user moves down the list as they move through the gym.
 *
 * ── OPEN IS NOT THE SAME AS UP NEXT ─────────────────────────────────────────
 *
 * `isExpanded` is "this card is showing its sets". `upNextSetId` is "the one set
 * of the whole session that should happen next is in here" — a fact about the
 * LOG (`lib/upNext.ts`). Opening a card to read it does not move the mark; only a
 * logged set does. The shut card holding the next set is marked in the accent
 * and says `Next ·`; on the open card the mark moves onto the row.
 *
 * ── 4.1: NO EDIT MODE, NO HIDDEN GESTURES ───────────────────────────────────
 *
 * 4.0 put every plan edit behind an `Edit` pill and moved sets with a
 * long-pressed ⋮⋮. The family rules — every control labelled, nothing
 * long-press-only — retire both:
 *
 *   • A SET'S TOOLS open from a visible tap on its number: `Move up`, `Move down`
 *     (inside the unlogged run, `lib/sessionRow.ts`' `setTools`) and `Remove`.
 *     One set's tools are open at a time.
 *   • THE PLAN'S TOOLS sit in the footer, always: `+ Add set`, the warm-up toggle,
 *     `Rest 2:30` (runs a rest now), `Rest, targets and cue ›` (the exercise
 *     editor), and the exercise's own `Move up` / `Move down` / `Remove exercise`.
 *     They are a scroll below the rows, not a thumb's width from `Log`.
 *   • THE LONG-PRESS DRAG on a card stays as a shortcut; the labelled buttons are
 *     the way that is always there.
 *
 * ── ROWS ARRIVE AND LEAVE ───────────────────────────────────────────────────
 *
 * A row added grows in from zero height; a row removed slides right and closes,
 * and only THEN leaves the store (`GrowIn`). The last row of an exercise is the
 * exercise, so removing it goes through `onRemoveExercise` and gets the same
 * `Removed … · Undo` toast. Nothing here asks first: the Undo is the safety net.
 */

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';

import type { DraftEntry, DraftSet } from '../lib/draft';
import { workingSetLabels } from '../lib/draft';
import { exerciseSubline } from '../lib/exerciseCardLine';
import { shouldCloseEditor, visibleEditor } from '../lib/inlineEditor';
import { tap, undo } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { isTimed as isTimedExercise } from '../lib/setTimer';
import { formatClock } from '../lib/units';
import { flushThen } from '../lib/typedFlush';
import { formatLast, lastValuesForRows } from '../lib/sessionLast';
import { cardProgress } from '../lib/sessionCopy';
import {
  buttonsShareRow,
  cardInnerWidth,
  countHeader,
  SESSION_ROW,
  setTools,
  weightHeader,
  countColumnWidth,
} from '../lib/sessionRow';
import { movableRange } from '../lib/setOrder';
import { isMaxTestSet } from '../lib/repLadder';
import { warmupToggleState } from '../lib/warmup';
import type { ID, SetHistory, UnitSystem } from '../types/models';
import { card, palette, radius, tint } from '../theme/tokens';
import { useLanguage, useT } from '../hooks/useT';
import { GrowIn, pressedStyle } from './motion';
import { Pressable } from './Pressable';
import { QuickAdjust } from './QuickAdjust';
import { SessionButton } from './SessionDock';
import { SetRow, type SetField } from './SetRow';

interface ExerciseCardProps {
  entry: DraftEntry;
  /** This card is showing its sets. At most one card in the list is. */
  isExpanded: boolean;
  /** THE session's next set, when it is one of this card's — otherwise null. */
  upNextSetId?: ID | null;
  unitSystem: UnitSystem;
  /** The set in this card whose clock is running, if any. */
  timingSetId?: ID | null;
  /** This card is being dragged: it follows the finger and marks itself. */
  isLifted?: boolean;
  /** Another card is being dragged, so this one is not the subject right now. */
  dimmed?: boolean;
  /**
   * Focus mode is on screen over the list. Every inline editor closes — focus
   * mode writes the numbers past this card. See `lib/inlineEditor.ts`.
   */
  focusModeOpen?: boolean;
  /**
   * This exercise's completed history rows, for the LAST column
   * (`lib/sessionLast.ts`). Absent = every LAST reads `—`.
   */
  history?: readonly SetHistory[];
  /** Tap: open this card, or shut it when it is already the open one. */
  onToggleExpanded: () => void;
  /** Long press — the screen turns this into a drag. A shortcut; Move up/down is the way. */
  onLift?: () => void;
  onToggleSet: (setId: ID) => void;
  onPatchSet: (setId: ID, patch: Partial<DraftSet>) => void;
  onAddSet: () => void;
  /** The warm-up toggle — insert one on top, or take the unlogged one off. */
  onToggleWarmup?: () => void;
  /**
   * Take one row out of the STORE. Called after the row's exit animation, never
   * before — and never for the last row, which goes through `onRemoveExercise`.
   */
  onRemoveSet: (setId: ID) => void;
  /** Put a set at another index (`lib/setOrder.ts`). Absent = no set moves. */
  onMoveSet?: (setId: ID, toIndex: number) => void;
  /** Move this exercise one place up (-1) or down (+1). Absent = no exercise moves. */
  onMoveEntry?: (by: -1 | 1) => void;
  /** Where the exercise can go — the screen knows the list. */
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  /** Start the clock for a set, or stop the one already running on it. */
  onPressTimer: (setId: ID) => void;
  /** The rest the `Rest` pill runs, in seconds — the same number the timer uses. */
  restSeconds?: number;
  /** Start a rest by hand. Absent = no `Rest` pill. */
  onStartRest?: () => void;
  /** Drop this exercise, sets and all. The screen animates it out and offers Undo. */
  onRemoveExercise?: () => void;
  /** Open the exercise editor on THIS movement, mid-workout. */
  onEditExercise?: () => void;
}

function ExerciseCardComponent({
  entry,
  isExpanded,
  upNextSetId = null,
  unitSystem,
  timingSetId = null,
  isLifted = false,
  dimmed = false,
  focusModeOpen = false,
  history,
  onToggleExpanded,
  onLift,
  onToggleSet,
  onPatchSet,
  onAddSet,
  onToggleWarmup,
  onRemoveSet,
  onMoveSet,
  onMoveEntry,
  canMoveUp = false,
  canMoveDown = false,
  onPressTimer,
  restSeconds = 0,
  onStartRest,
  onRemoveExercise,
  onEditExercise,
}: ExerciseCardProps) {
  const t = useT();
  const lang = useLanguage();
  const { width: screenWidth } = useWindowDimensions();
  /** Which set row has the editor open, and on which field. Card-local state. */
  const [openEditor, setFocus] = useState<{ setId: ID; field: SetField } | null>(null);
  /** Which set's tools are open under it. */
  const [toolsSetId, setToolsSetId] = useState<ID | null>(null);
  /*
   * The open editor's "commit what is typed", registered by `QuickAdjust`. Every
   * press on a row that closes the editor calls it FIRST (`flushThen`) — see
   * `lib/typedFlush.ts`.
   */
  const flushEditor = useRef<(() => void) | null>(null);
  const editorContext = { setIds: entry.sets.map((s) => s.localId), focusModeOpen };
  const focus = visibleEditor(openEditor, editorContext);
  const closeEditor = shouldCloseEditor(openEditor, editorContext);
  useEffect(() => {
    if (closeEditor) setFocus(null);
  }, [closeEditor]);
  /** Rows on their way out — still drawn, closing, and not yet out of the store. */
  const [leaving, setLeaving] = useState<ReadonlySet<ID>>(() => new Set());
  /** Rows already drawn, so a new one grows in and opening a card does not. */
  const known = useRef<Set<ID>>(new Set(entry.sets.map((s) => s.localId)));
  useEffect(() => {
    for (const set of entry.sets) known.current.add(set.localId);
  }, [entry.sets]);

  const lastValues = useMemo(
    () => lastValuesForRows(history ?? [], entry.exercise.id, entry.sets),
    [history, entry.exercise.id, entry.sets],
  );

  const completed = entry.sets.filter((s) => s.isCompleted).length;
  const total = entry.sets.length;
  const allDone = completed === total && total > 0;
  const setLabels = workingSetLabels(entry.sets);
  const warmupToggle = onToggleWarmup ? warmupToggleState(entry.sets) : null;
  const isRounds = entry.exercise.countUnit === 'rounds';
  const isTimed = isTimedExercise(entry.exercise);
  const unit = isRounds ? t('round') : t('set');

  /** Remove a row. The LAST row is the exercise, handed to the screen's removal. */
  const removeRow = (setId: ID) => {
    undo();
    flushEditor.current?.();
    setFocus(null);
    setToolsSetId(null);
    const remaining = entry.sets.filter((s) => !leaving.has(s.localId)).length;
    if (remaining <= 1) {
      onRemoveExercise?.();
      return;
    }
    setLeaving((current) => new Set(current).add(setId));
  };

  /*
   * Each row's handlers, made once per set and reading the card's latest state
   * through `live` when pressed. `SetRow` is memoized, and fresh closures per row
   * per render meant every row of the open card repainted on every log.
   */
  const live = useRef({ onPressTimer, onToggleSet });
  live.current = { onPressTimer, onToggleSet };
  const rowHandlers = useRef(new Map<ID, RowHandlers>()).current;
  const handlersFor = (setId: ID): RowHandlers => {
    const existing = rowHandlers.get(setId);
    if (existing) return existing;
    const handlers: RowHandlers = {
      onPressTimer: () =>
        flushThen(flushEditor.current, () => {
          setFocus(null); // the clock and the editor never share the row
          live.current.onPressTimer(setId);
        }),
      onFocusField: (field) =>
        flushThen(flushEditor.current, () =>
          setFocus((current) =>
            // Tapping the open field again closes the panel.
            current?.setId === setId && current.field === field ? null : { setId, field },
          ),
        ),
      onToggleComplete: () =>
        flushThen(flushEditor.current, () => {
          setFocus(null); // committing a set always closes the editor
          live.current.onToggleSet(setId);
        }),
      onPressTag: () => setToolsSetId((current) => (current === setId ? null : setId)),
    };
    rowHandlers.set(setId, handlers);
    return handlers;
  };

  const moveButtons = onMoveEntry ? (
    <>
      <SessionButton
        label={t('Move up')}
        height={48}
        flex
        fontSize={15}
        disabled={!canMoveUp}
        accessibilityLabel={t('Move {name} up', { name: entry.exercise.name })}
        onPress={() => {
          tap();
          onMoveEntry(-1);
        }}
      />
      <SessionButton
        label={t('Move down')}
        height={48}
        flex
        fontSize={15}
        disabled={!canMoveDown}
        accessibilityLabel={t('Move {name} down', { name: entry.exercise.name })}
        onPress={() => {
          tap();
          onMoveEntry(1);
        }}
      />
    </>
  ) : null;

  /* ---------------------------------------------------------------- */
  /* Collapsed                                                         */
  /* ---------------------------------------------------------------- */
  if (!isExpanded) {
    /* Marked only while nothing is being dragged: two signals would fight. */
    const glowing = upNextSetId != null && !isLifted && !dimmed;
    const status = [
      glowing ? t('Next') : null,
      t('{done} of {total} sets', { done: completed, total }),
      entry.lastSessionSummary ? t('last time {what}', { what: entry.lastSessionSummary }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <View
        className="mx-lg mb-sm"
        style={[
          {
            borderRadius: radius.card,
            borderWidth: glowing || isLifted ? 1.5 : 1,
            padding: 14,
            gap: 12,
            backgroundColor: glowing || isLifted ? tint(0.07) : card.fill,
            borderColor: glowing || isLifted ? palette.green : card.border,
          },
          dimmed ? { opacity: 0.4 } : null,
        ]}
      >
        <Pressable
          onPress={onToggleExpanded}
          onLongPress={onLift}
          delayLongPress={280}
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
          accessibilityLabel={`${t('{name}, {done} of {total} sets done', {
            name: entry.exercise.name,
            done: completed,
            total,
          })}${glowing ? `, ${t('your next set is in here')}` : ''}`}
          accessibilityHint={t('Opens its sets')}
          style={(state) => [
            { flexDirection: 'row', alignItems: 'center', gap: 12 },
            pressedStyle(state),
          ]}
        >
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{
                ...numFont(700),
                fontSize: 18,
                lineHeight: 23,
                color: allDone ? palette.inkMuted : palette.ink,
              }}
            >
              {entry.exercise.name}
            </Text>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                ...uiFont(glowing ? 600 : 400),
                fontSize: 14,
                lineHeight: 19,
                color: glowing ? palette.acc : palette.inkSecondary,
              }}
            >
              {status}
            </Text>
          </View>
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}
          >
            {t('Open ›')}
          </Text>
        </Pressable>
        {moveButtons ? <View style={{ flexDirection: 'row', gap: 8 }}>{moveButtons}</View> : null}
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* Expanded                                                          */
  /* ---------------------------------------------------------------- */
  const canMoveSets = onMoveSet != null && movableRange(entry.sets) != null;
  /*
   * ONE LINE ONLY WHEN EVERY LABEL FITS ON IT. The labels are single-line, so a
   * share too narrow drew `Move d…` and `Remove exer…` on a 360–412 dp phone;
   * when they would clip, the removal takes a line of its own (and a set's
   * caption sits above its tools). `lib/sessionRow.ts`' `buttonsShareRow`.
   */
  const inner = cardInnerWidth(screenWidth);
  const moveLabels = [t('Move up'), t('Move down')];
  const footerOneLine = buttonsShareRow(
    [...(moveButtons ? moveLabels : []), ...(onRemoveExercise ? [t('Remove exercise')] : [])],
    15,
    inner,
    { weights: moveButtons ? [1, 1, 1.4] : undefined },
  );
  const subline = [
    `${exerciseSubline(entry, unitSystem, lang)}${entry.exercise.isUnilateral ? ` · ${t('each side')}` : ''}`,
    t(cardProgress(completed, total)),
    canMoveSets ? t('tap a set number to move it') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      className="mx-lg mb-sm mt-xs"
      style={[
        {
          borderRadius: radius.card,
          borderWidth: 1,
          padding: 14,
          backgroundColor: card.fill,
          borderColor: isLifted ? palette.green : card.border,
        },
        dimmed ? { opacity: 0.4 } : null,
      ]}
    >
      {/* The name closes the card; a hold on it lifts the card (a shortcut). */}
      <Pressable
        onPress={onToggleExpanded}
        onLongPress={onLift}
        delayLongPress={280}
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        accessibilityLabel={entry.exercise.name}
        accessibilityHint={t('Closes its sets')}
        style={{ gap: 4 }}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...numFont(700), fontSize: 20, lineHeight: 25, color: palette.ink }}
        >
          {entry.exercise.name}
        </Text>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...uiFont(400), fontSize: 14, lineHeight: 19, color: palette.inkSecondary }}
        >
          {subline}
        </Text>
        {entry.exercise.cue ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}
          >
            {entry.exercise.cue}
          </Text>
        ) : null}
      </Pressable>

      <ColumnHeaders
        hasWeight={entry.exercise.requiresWeight}
        weight={t(weightHeader(unitSystem))}
        count={t(countHeader(entry.exercise.countUnit))}
      />

      <View style={{ marginTop: 4 }}>
        {entry.sets.map((set, index) => {
          const tools = toolsSetId === set.localId ? setTools(entry.sets, set.localId) : null;
          const handlers = handlersFor(set.localId);
          return (
            <GrowIn
              key={set.localId}
              appear={!known.current.has(set.localId)}
              leaving={leaving.has(set.localId)}
              onLeft={() => {
                setLeaving((current) => {
                  const next = new Set(current);
                  next.delete(set.localId);
                  return next;
                });
                onRemoveSet(set.localId);
              }}
            >
              <View style={index > 0 ? { marginTop: 6 } : undefined}>
                {/* The max test says what it is, on the row, until it is done. */}
                {!set.isCompleted && isMaxTestSet(entry, set.localId) ? (
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={{ ...uiFont(600), fontSize: 13, color: palette.acc, marginBottom: 4 }}
                  >
                    {t('Max reps — go all out')}
                  </Text>
                ) : null}
                <SetRow
                  set={set}
                  workingNumber={setLabels[index]}
                  maxTest={isMaxTestSet(entry, set.localId)}
                  exercise={entry.exercise}
                  unitSystem={unitSystem}
                  isUpNext={set.localId === upNextSetId}
                  last={formatLast(lastValues[index] ?? null, entry.exercise, unitSystem)}
                  focusedField={focus?.setId === set.localId ? focus.field : null}
                  isTimed={isTimed}
                  isTiming={timingSetId === set.localId}
                  onPressTimer={handlers.onPressTimer}
                  onFocusField={handlers.onFocusField}
                  onToggleComplete={handlers.onToggleComplete}
                  onPressTag={handlers.onPressTag}
                  toolsOpen={tools != null}
                />
              </View>

              {tools ? (
                <GrowIn duration={200}>
                  <SetToolsPanel
                    caption={
                      setLabels[index] == null
                        ? t('Warm-up')
                        : t('Set {n}', { n: setLabels[index] ?? 0 })
                    }
                    rowWidth={inner}
                    canMoveUp={tools.canMoveUp}
                    canMoveDown={tools.canMoveDown}
                    onMoveUp={onMoveSet ? () => onMoveSet(set.localId, tools.index - 1) : undefined}
                    onMoveDown={
                      onMoveSet ? () => onMoveSet(set.localId, tools.index + 1) : undefined
                    }
                    onRemove={() => removeRow(set.localId)}
                  />
                </GrowIn>
              ) : null}

              {focus?.setId === set.localId ? (
                <GrowIn duration={260}>
                  <QuickAdjust
                    field={focus.field}
                    set={set}
                    exercise={entry.exercise}
                    unitSystem={unitSystem}
                    onChange={(patch) => onPatchSet(set.localId, patch)}
                    onClose={() => setFocus(null)}
                    /* `Log set` is the row's Log: it closes the editor and logs. */
                    onLog={handlers.onToggleComplete}
                    flushRef={flushEditor}
                  />
                </GrowIn>
              ) : null}
            </GrowIn>
          );
        })}
      </View>

      {/* The plan's tools — always here, a scroll below the rows. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
        <SessionButton
          label={`+ ${t('Add {unit}', { unit })}`}
          height={48}
          fontSize={15}
          onPress={() => {
            tap();
            onAddSet();
          }}
        />
        {warmupToggle && onToggleWarmup ? (
          <SessionButton
            label={warmupToggle === 'remove' ? t('Remove warm-up') : `+ ${t('Add warm-up')}`}
            height={48}
            fontSize={15}
            accessibilityLabel={
              warmupToggle === 'remove'
                ? t('Remove the warm-up set')
                : t('Add a warm-up set on top')
            }
            onPress={() => {
              tap();
              onToggleWarmup();
            }}
          />
        ) : null}
        {restSeconds > 0 && onStartRest ? (
          <SessionButton
            label={t('Rest {clock}', { clock: formatClock(restSeconds) })}
            height={48}
            fontSize={15}
            numeric
            accessibilityLabel={t('Start a {clock} rest', { clock: formatClock(restSeconds) })}
            onPress={() => {
              tap();
              onStartRest();
            }}
          />
        ) : null}
        {onEditExercise ? (
          <SessionButton
            label={`${t('Rest, targets and cue')} ›`}
            height={48}
            fontSize={15}
            accessibilityLabel={t('Edit {name}: rest, defaults and targets', {
              name: entry.exercise.name,
            })}
            onPress={() => {
              tap();
              onEditExercise();
            }}
          />
        ) : null}
      </View>

      {moveButtons && !footerOneLine ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>{moveButtons}</View>
      ) : null}
      {(moveButtons && footerOneLine) || onRemoveExercise ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {footerOneLine ? moveButtons : null}
          {onRemoveExercise ? (
            <SessionButton
              label={t('Remove exercise')}
              tone="danger"
              height={48}
              flex={moveButtons && footerOneLine ? 1.4 : true}
              fontSize={15}
              accessibilityHint={t('Remove {name} from this workout', {
                name: entry.exercise.name,
              })}
              onPress={() => {
                undo();
                onRemoveExercise();
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One set's tools: `Move up`, `Move down` (absent = no set moves) and `Remove`,
 * after the set's caption. On one line when every label fits it
 * (`buttonsShareRow`); otherwise the caption sits above, the moves share a line
 * and `Remove` takes the next — the same order, nothing clipped.
 */
function SetToolsPanel({
  caption,
  rowWidth,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  caption: string;
  rowWidth: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove: () => void;
}) {
  const t = useT();
  const moveLabels = [t('Move up'), t('Move down')];
  const removeLabel = t('Remove');
  const hasMoves = onMoveUp != null && onMoveDown != null;
  const oneLine = buttonsShareRow([...(hasMoves ? moveLabels : []), removeLabel], 14, rowWidth, {
    leading: caption,
  });
  const captionText = (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{ ...uiFont(600), fontSize: 13, color: palette.inkSecondary }}
    >
      {caption}
    </Text>
  );
  const moves = hasMoves ? (
    <>
      <SessionButton
        label={moveLabels[0]}
        height={48}
        flex
        fontSize={14}
        disabled={!canMoveUp}
        onPress={onMoveUp}
      />
      <SessionButton
        label={moveLabels[1]}
        height={48}
        flex
        fontSize={14}
        disabled={!canMoveDown}
        onPress={onMoveDown}
      />
    </>
  ) : null;
  const remove = (
    <SessionButton
      label={removeLabel}
      tone="danger"
      height={48}
      flex
      fontSize={14}
      accessibilityLabel={t('Remove this set')}
      onPress={onRemove}
    />
  );
  const line = { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 } as const;

  if (oneLine) {
    return (
      <View style={line}>
        {captionText}
        {moves}
        {remove}
      </View>
    );
  }
  return (
    <View style={{ marginTop: 8 }}>
      {captionText}
      {moves ? <View style={line}>{moves}</View> : null}
      <View style={line}>{remove}</View>
    </View>
  );
}

/** `SET  LAST  KG  REPS  LOG` — the table's one line of units. */
function ColumnHeaders({
  hasWeight,
  weight,
  count,
}: {
  hasWeight: boolean;
  weight: string;
  count: string;
}) {
  const t = useT();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        flexDirection: 'row',
        gap: SESSION_ROW.gap,
        paddingHorizontal: 4,
        marginTop: 14,
      }}
    >
      <Header width={SESSION_ROW.set} text={t('SET')} />
      <Header flex text={t('LAST')} left />
      {hasWeight ? <Header width={SESSION_ROW.kg} text={weight} /> : null}
      <Header width={countColumnWidth(hasWeight)} text={count} />
      <Header width={SESSION_ROW.log} text={t('LOG')} />
    </View>
  );
}

function Header({
  text,
  width,
  flex = false,
  left = false,
}: {
  text: string;
  width?: number;
  flex?: boolean;
  left?: boolean;
}) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.2}
      style={{
        ...uiFont(600),
        fontSize: 12.5,
        letterSpacing: 0.6,
        color: palette.inkMuted,
        width,
        flex: flex ? 1 : undefined,
        textAlign: left ? 'left' : 'center',
      }}
    >
      {text}
    </Text>
  );
}

/** A row's handlers, bound to its set once — see `handlersFor`. */
interface RowHandlers {
  onPressTimer: () => void;
  onFocusField: (field: SetField) => void;
  onToggleComplete: () => void;
  onPressTag: () => void;
}

/**
 * Memoized: the screen re-renders on every rest tick, and a card whose props did
 * not change must not repaint its rows.
 */
export const ExerciseCard = memo(ExerciseCardComponent);
