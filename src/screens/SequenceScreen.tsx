/**
 * SequenceScreen — "Routine order": the order you train in, if you train in one.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ( ‹ Back )                                   │
 *   │ Routine order                                │
 *   │ ╭ Use this order                  ( ✓ On ) ╮ │
 *   │ │ Home shows the next routine from this list.│
 *   │ THE ORDER                 4 steps, then back │
 *   │ ⋮⋮ (1) Push day A                 ( ✓ Next up )│
 *   │    ( Move up ) ( Move down ) ( Remove )  Open ›│
 *   │ ⋮⋮ (2) Pull day A                ( Make next ) │
 *   │    Same routine as step 1.  Make a separate copy│
 *   │ ( + Add a step )  ( Start again from step 1 ) │
 *   │ ╭────────────── ✓ Save order ──────────────╮ │  ← pinned
 *   └──────────────────────────────────────────────┘
 *
 * OFF AND EMPTY BY DEFAULT. This screen exists for the person who does follow a
 * fixed order — push, pull, push, boxing — and it stays out of the way of the
 * person who decides in the changing room. With it off, Home simply lists every
 * routine.
 *
 * The decisions worth keeping:
 *
 *  • A STEP IS A ROUTINE, AND REPEATS ARE THE POINT. `push → pull → push` is
 *    three steps, two of them the same routine, identified by position and never
 *    deduplicated.
 *  • THE ORDER IS A QUEUE, NOT A CALENDAR. `Next up` marks the step whose turn it
 *    is and advances when a workout from it is finished; `Make next` moves the
 *    mark by hand ("actually, I did pull yesterday").
 *  • EVERY ACTION IS A LABELLED BUTTON (4.1). The row used to open its routine on
 *    a tap of its body, reorder by a hold on a ⋮⋮ grip and remove by a bare ✕.
 *    Now each step has a second row of words: `Move up`, `Move down`, `Remove`,
 *    `Open ›`. The grip's hold-and-slide stays as a shortcut for a long move —
 *    the same `useDragReorder` as the routine editor — but nothing needs it. The
 *    store still moves one place at a time; a drag is a run of those
 *    (`lib/sequenceSteps.ts`), and a button is exactly one.
 *  • A REPEATED ROUTINE IS STILL ONE ROUTINE, until you say otherwise. `Make a
 *    separate copy` (4.0's lowercase "make it different") gives THIS step its own
 *    copy and leaves every other step on the original, and the line says which
 *    step it repeats, so the reason for the button is on screen beside it.
 *  • `Add a step` IS ONE BUTTON under the list, opening a sheet of routines. The
 *    header no longer carries it: the family design gives a screen one primary
 *    action at the bottom, and here that is `Save order`.
 *  • `Save order` SAVES NOTHING NEW. Every change on this screen is written as it
 *    is made (the props go straight to the store), as before; the pinned button
 *    is the screen's "done", and it goes back. REJECTED: a draft held here and
 *    committed on Save — Back would then have to ask about discarding, and a
 *    queue edited in the changing room is edited to be used now.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubblePressable } from '../components/bubbles';
import { Icon } from '../components/Icon';
import { Pressable } from '../components/Pressable';
import { ReorderRow, RowPill } from '../components/ReorderRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet, SheetCancel } from '../components/Sheet';
import { pressedStyle } from '../components/motion';
import { Card, GradientFill, PrimaryButton, Separator } from '../components/primitives';
import { useDragAutoScroll } from '../hooks/useDragAutoScroll';
import { useDragReorder, type CardLayout } from '../hooks/useDragReorder';
import { usePlural, useT } from '../hooks/useT';
import { commit, tap, undo } from '../lib/feedback';
import { numFont, uiFont } from '../lib/fonts';
import { moveAvailability } from '../lib/routineMoves';
import { stepIndexOf, stepKey, swapsToMove } from '../lib/sequenceSteps';
import { useLeaveGuard } from '../navigation/leaveGuard';
import { chip, ctaSlot, onFill, palette } from '../theme/tokens';
import type { ID, Routine, TrainingSequence } from '../types/models';

interface SequenceScreenProps {
  sequence: TrainingSequence;
  /** Every routine, for the add-a-step sheet. */
  routines: Routine[];
  onBack: () => void;
  onSetActive: (isActive: boolean) => void;
  onAddStep: (routineId: ID) => void;
  onRemoveStep: (index: number) => void;
  onMoveStep: (index: number, direction: -1 | 1) => void;
  onSetCursor: (index: number) => void;
  /** Open a step's routine in the editor — the step's `Open ›`. */
  onEditStep: (routineId: ID) => void;
  /**
   * Give this step its own copy of its routine, and open it. By INDEX, not by
   * routine id: the same routine at steps 2 and 7 is two steps, and varying the
   * first must leave the second exactly where it was.
   */
  onVaryStep: (index: number) => void;
}

export function SequenceScreen({
  sequence,
  routines,
  onBack,
  onSetActive,
  onAddStep,
  onRemoveStep,
  onMoveStep,
  onSetCursor,
  onEditStep,
  onVaryStep,
}: SequenceScreenProps) {
  const t = useT();
  const counted = usePlural();
  const insets = useSafeAreaInsets();
  const byId = new Map(routines.map((r) => [r.id, r]));
  const steps = sequence.routineIds;
  /** The add-a-step sheet. */
  const [adding, setAdding] = useState(false);
  const stepCount = t('{count} {steps}', {
    count: steps.length,
    steps: counted(steps.length, { one: t('step'), many: t('steps') }),
  });

  /* THE DRAG — `useDragReorder`, keyed by position (`lib/sequenceSteps.ts`). */
  const rowLayouts = useRef<Record<string, CardLayout>>({});
  const keys = useMemo(() => steps.map((_id, index) => stepKey(index)), [steps]);
  const move = useCallback(
    (key: string, toIndex: number) => {
      const swaps = swapsToMove(stepIndexOf(key), toIndex, keys.length);
      for (const swap of swaps) onMoveStep(swap.index, swap.direction);
    },
    [keys.length, onMoveStep],
  );
  /* A sequence longer than the screen scrolls itself while a step is held at an edge. */
  const dragScroll = useDragAutoScroll();
  const { lifted, dragY, targetIndex, panHandlers, listRef, lift, drop, shiftFor } = useDragReorder(
    keys,
    rowLayouts,
    move,
    dragScroll.autoScroll,
  );
  const liftedIndex = lifted ? stepIndexOf(lifted) : -1;
  const liftedName =
    liftedIndex >= 0 ? (byId.get(steps[liftedIndex])?.name ?? t('Deleted routine')) : '';
  /* Back while a row is in the air puts it down, as `Drop` does. */
  useLeaveGuard(lifted != null, drop);

  const ctaBottom = insets.bottom + ctaSlot.bottomPushed;

  return (
    <View className="flex-1 bg-bg">
      <ScreenHeader
        kicker={lifted ? `${t('Moving')} · ${liftedName}` : t('Routine order')}
        kickerTone={lifted ? 'green' : 'faint'}
        subtitle={
          lifted
            ? t('Slide to move it · position {at} of {of}', {
                at: targetIndex + 1,
                of: steps.length,
              })
            : undefined
        }
        onBack={lifted ? undefined : onBack}
        action={lifted ? { label: t('Drop'), onPress: drop } : undefined}
      />

      <View ref={dragScroll.viewportRef} collapsable={false} style={{ flex: 1 }}>
        <ScrollView
          ref={dragScroll.scrollRef}
          className="flex-1"
          contentContainerStyle={{
            paddingTop: 4,
            paddingHorizontal: 20,
            paddingBottom: ctaBottom + ctaSlot.height + 32,
          }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!lifted}
          onScroll={dragScroll.onScroll}
          scrollEventThrottle={16}
          onContentSizeChange={dragScroll.onContentSizeChange}
        >
          <Card>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}
              className="pl-lg"
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ ...uiFont(600), fontSize: 15, lineHeight: 20, color: palette.ink }}>
                  {t('Use this order')}
                </Text>
                <Text
                  style={{
                    ...uiFont(400),
                    fontSize: 13,
                    lineHeight: 18,
                    marginTop: 2,
                    color: palette.inkMuted,
                  }}
                >
                  {steps.length === 0
                    ? t('Add at least one step to turn it on')
                    : t('Home shows the next routine from this list.')}
                </Text>
              </View>
              <OnOffPill
                value={sequence.isActive}
                label={t('Use this order')}
                onChange={(value) => {
                  tap();
                  onSetActive(value);
                }}
              />
            </View>
          </Card>

          {steps.length > 0 ? (
            <View
              style={{
                marginTop: 18,
                marginBottom: 2,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'baseline',
              }}
            >
              <Text
                accessibilityRole="header"
                style={{ ...uiFont(600), fontSize: 17, lineHeight: 22, color: palette.ink }}
              >
                {t('The order')}
              </Text>
              <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
                {steps.length > 1 ? t('{steps}, then back to 1', { steps: stepCount }) : stepCount}
              </Text>
            </View>
          ) : null}

          {/* The drag surface. It claims a touch only while a row is lifted. */}
          <View ref={listRef} collapsable={false} {...panHandlers}>
            {steps.map((routineId, index) => {
              const routine = byId.get(routineId);
              const key = stepKey(index);
              const firstUse = steps.indexOf(routineId);
              const { canMoveUp, canMoveDown } = moveAvailability(index, steps.length);
              return (
                <ReorderRow
                  key={`${routineId}-${index}`}
                  lifted={lifted === key}
                  dragging={lifted != null}
                  dragY={dragY}
                  shift={shiftFor(key)}
                  onLayout={(e) => {
                    const { y, height } = e.nativeEvent.layout;
                    rowLayouts.current[key] = { y, height };
                  }}
                >
                  <StepRow
                    position={index + 1}
                    name={routine?.name ?? t('Deleted routine')}
                    detail={
                      routine
                        ? t('{exercises} exercises · {sets} sets', {
                            exercises: routine.items.length,
                            sets: routine.items.reduce((n, item) => n + item.targetSets, 0),
                          })
                        : undefined
                    }
                    isNext={index === sequence.cursor}
                    isLifted={lifted === key}
                    dimmed={lifted != null && lifted !== key}
                    /* Both need a routine that still exists: a step whose routine
                       was deleted has nothing to open or copy. */
                    onOpen={routine ? () => onEditStep(routineId) : undefined}
                    /* The copy is offered on the REPEAT, which names the step it
                       repeats; the first use is the original. */
                    repeatOf={routine && firstUse < index ? firstUse + 1 : null}
                    onVary={() => {
                      commit();
                      onVaryStep(index);
                    }}
                    onLift={steps.length > 1 ? () => lift(key) : undefined}
                    onMoveUp={
                      canMoveUp
                        ? () => {
                            commit();
                            onMoveStep(index, -1);
                          }
                        : null
                    }
                    onMoveDown={
                      canMoveDown
                        ? () => {
                            commit();
                            onMoveStep(index, 1);
                          }
                        : null
                    }
                    onMakeNext={() => {
                      tap();
                      onSetCursor(index);
                    }}
                    onRemove={() => {
                      undo();
                      onRemoveStep(index);
                    }}
                  />
                </ReorderRow>
              );
            })}
          </View>

          {routines.length === 0 ? (
            <Text
              style={{
                ...uiFont(400),
                fontSize: 15,
                lineHeight: 21,
                marginTop: 18,
                color: palette.inkMuted,
              }}
            >
              {t('There are no routines to put in order yet. Make one in Routines first.')}
            </Text>
          ) : null}

          {/* Gone while a step is up, but still taking its room: unmounting it
              shrank the content, and a list scrolled to its end was clamped back
              by the platform — the list jumping under the lifted step. */}
          <View
            style={[
              { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
              lifted ? { opacity: 0 } : null,
            ]}
            pointerEvents={lifted ? 'none' : 'auto'}
            accessibilityElementsHidden={lifted != null}
            importantForAccessibility={lifted ? 'no-hide-descendants' : 'auto'}
          >
            {routines.length > 0 ? (
              <View>
                <PrimaryButton
                  label={t('Add a step')}
                  icon="plus"
                  variant="secondary"
                  onPress={() => setAdding(true)}
                />
              </View>
            ) : null}
            {steps.length > 1 && sequence.cursor > 0 ? (
              <View style={{ flexGrow: 1 }}>
                <PrimaryButton
                  label={t('Start again from step 1')}
                  variant="secondary"
                  onPress={() => {
                    undo();
                    onSetCursor(0);
                  }}
                />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>

      {/* THE ONE PRIMARY ACTION, pinned. Edits are already written (see the file
          header), so it is the screen's "done". Hidden while a step is in the air:
          the header's `Drop` is the only way out of a drag. */}
      {lifted ? null : (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(6,8,7,0)', palette.bg, palette.bg]}
            locations={[0, 0.3, 1]}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: ctaBottom + ctaSlot.height + 26,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: ctaSlot.side,
              right: ctaSlot.side,
              bottom: ctaBottom,
            }}
          >
            <PrimaryButton label={t('Save order')} icon="check" onPress={onBack} />
          </View>
        </>
      )}

      {adding ? (
        <Sheet title={t('Add a step')} onDismiss={() => setAdding(false)}>
          <Card>
            {routines.map((routine, index) => (
              <View key={routine.id}>
                {index > 0 ? <Separator inset={40} /> : null}
                <Pressable
                  onPress={() => {
                    commit();
                    onAddStep(routine.id);
                    setAdding(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('Add {name} to the order', { name: routine.name })}
                  style={pressedStyle}
                  className="h-row flex-row items-center px-lg"
                >
                  <Icon name="plus" size={14} color={palette.greenBright} />
                  <Text numberOfLines={1} className="ml-md flex-1 text-body font-medium text-ink">
                    {routine.name}
                  </Text>
                </Pressable>
              </View>
            ))}
          </Card>
          <SheetCancel label={t('Cancel')} onDismiss={() => setAdding(false)} />
        </Sheet>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

/**
 * The switch as words: `✓ On` on an ink fill, or `Off` in an outline. A knob
 * position is the one state a glance across the room cannot read; a word can.
 */
function OnOffPill({
  value,
  label,
  onChange,
}: {
  value: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  const t = useT();
  return (
    <BubblePressable
      onPress={() => onChange(!value)}
      hitSlop={4}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      style={(state) => [
        pressedStyle(state),
        {
          height: 44,
          borderRadius: 22,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingLeft: value ? 12 : 16,
          paddingRight: 16,
          backgroundColor: value ? palette.ink : undefined,
          borderWidth: value ? 0 : 1,
          borderColor: 'rgba(236,241,238,0.16)',
        },
      ]}
    >
      {value ? <Icon name="check" size={16} color={onFill} /> : null}
      <Text
        style={{
          ...uiFont(value ? 600 : 500),
          fontSize: 14,
          lineHeight: 18,
          color: value ? onFill : palette.inkSecondary,
        }}
      >
        {value ? t('On') : t('Off')}
      </Text>
    </BubblePressable>
  );
}

/**
 * One step: grip, number, routine, then `✓ Next up` or `Make next`; under it the
 * row's labelled controls; under those, on a repeat, the copy offer.
 *
 * `Next up` is a tag, ink-filled with a ✓ — it is already next, so it is not a
 * button. The number badge carries the gradient on the same step, so the mark is
 * a fill, a word and a tick rather than a colour.
 */
function StepRow({
  position,
  name,
  detail,
  isNext,
  isLifted,
  dimmed,
  onOpen,
  repeatOf,
  onVary,
  onLift,
  onMoveUp,
  onMoveDown,
  onMakeNext,
  onRemove,
}: {
  position: number;
  name: string;
  /** "5 exercises · 15 sets". Absent when the routine is gone. */
  detail?: string;
  isNext: boolean;
  /** THIS row is in the air. */
  isLifted: boolean;
  /** Another row is in the air. */
  dimmed: boolean;
  /** Open this step's routine. Absent when the routine is gone. */
  onOpen?: () => void;
  /** The step number this one repeats, or null when it is the first (or only) use. */
  repeatOf: number | null;
  onVary: () => void;
  /** Lift the row for a drag. Absent on a one-step list. */
  onLift?: () => void;
  /** Null at the end the step cannot move past. */
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onMakeNext: () => void;
  onRemove: () => void;
}) {
  const t = useT();
  const calm = !dimmed && !isLifted;

  return (
    <View
      style={[
        {
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: palette.hairline,
          backgroundColor: isLifted ? palette.bg : undefined,
        },
        dimmed ? { opacity: 0.5 } : null,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 10 }}>
        {/* THE GRIP: hold and slide, a shortcut for a long move. The buttons
            below do the same one place at a time. */}
        <Pressable
          onLongPress={onLift}
          delayLongPress={150}
          disabled={!onLift}
          accessibilityRole="button"
          accessibilityLabel={t('Drag {name}', { name })}
          accessibilityHint={onLift ? t('Long press, then slide to reorder') : undefined}
          style={{ width: 28, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon
            name="grip"
            size={16}
            color={isLifted ? palette.greenBright : onLift ? palette.inkFaint : palette.hairline}
          />
        </Pressable>

        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            backgroundColor: isNext ? undefined : chip,
          }}
        >
          {isNext ? <GradientFill /> : null}
          <Text
            style={{
              ...numFont(700),
              fontSize: 15,
              color: isNext ? onFill : palette.inkSecondary,
            }}
          >
            {position}
          </Text>
        </View>

        <View
          style={{ flex: 1, minWidth: 0 }}
          accessible
          accessibilityLabel={[
            t('Step {position}', { position }),
            name,
            detail ?? '',
            isNext ? t('Next up') : '',
          ]
            .filter(Boolean)
            .join(', ')}
        >
          <Text
            numberOfLines={1}
            style={{
              ...uiFont(600),
              fontSize: 15,
              lineHeight: 20,
              color: isLifted ? palette.greenBright : palette.ink,
            }}
          >
            {name}
          </Text>
          {detail ? (
            <Text
              numberOfLines={1}
              style={{
                ...uiFont(400),
                fontSize: 13,
                lineHeight: 18,
                marginTop: 2,
                color: palette.inkMuted,
              }}
            >
              {detail}
            </Text>
          ) : null}
        </View>

        {isNext ? (
          <View
            style={{
              height: 32,
              borderRadius: 16,
              paddingLeft: 10,
              paddingRight: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: palette.ink,
            }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Icon name="check" size={14} color={onFill} />
            <Text style={{ ...uiFont(600), fontSize: 13, color: onFill }}>{t('Next up')}</Text>
          </View>
        ) : (
          <RowPill
            label={t('Make next')}
            spoken={t('Make {name} the next step', { name })}
            onPress={onMakeNext}
          />
        )}
      </View>

      {calm ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 6,
            marginTop: 4,
          }}
        >
          <RowPill label={t('Move up')} spoken={t('Move {name} up', { name })} onPress={onMoveUp} />
          <RowPill
            label={t('Move down')}
            spoken={t('Move {name} down', { name })}
            onPress={onMoveDown}
          />
          <RowPill
            label={t('Remove')}
            spoken={t('Remove {name} from the order', { name })}
            onPress={onRemove}
            tone="danger"
          />
          <View style={{ flex: 1 }} />
          {onOpen ? (
            <BubblePressable
              onPress={() => {
                tap();
                onOpen();
              }}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t('Open {name}', { name })}
              style={(state) => [
                pressedStyle(state),
                { height: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
              ]}
            >
              <Text style={{ ...uiFont(600), fontSize: 14, color: palette.ink }}>{t('Open')}</Text>
              <Icon name="chevron-right" size={16} color={palette.inkFaint} />
            </BubblePressable>
          ) : null}
        </View>
      ) : null}

      {calm && repeatOf != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
            {t('Same routine as step {position}.', { position: repeatOf })}
          </Text>
          <BubblePressable
            onPress={onVary}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t(
              'Give this step its own copy of {name}, so it can hold different exercises',
              { name },
            )}
            style={(state) => [pressedStyle(state), { height: 44, justifyContent: 'center' }]}
          >
            <Text style={{ ...uiFont(600), fontSize: 14 }} className="text-acc">
              {t('Make a separate copy')}
            </Text>
          </BubblePressable>
        </View>
      ) : null}
    </View>
  );
}
