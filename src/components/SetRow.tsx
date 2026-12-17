/**
 * SetRow — the most important 64 dp in the app (4.1).
 *
 *   ┌ 40 ┬─── 1fr ───┬── 62 ──┬─ 52 ─┬──── 72 ────┐
 *   │[W] │ 40 × 10   │   40   │  10  │  Done ✓    │  ← logged warm-up: amber W, tinted row
 *   │[3] │ 80 × 6    │   80   │   6  │ ▓▓ Log ▓▓  │  ← up next: c2 ring, gradient Log
 *   │[4] │ 80 × 5    │   80   │   6  │    Log     │  ← later: chip Log, still one tap
 *   │[1] │ (Start)   │        │ 1:00 │    Log     │  ← a timed set: the clock is a word
 *   └────┴───────────┴────────┴──────┴────────────┘
 *
 * The grid and the three Log states are `lib/sessionRow.ts`; LAST is
 * `lib/sessionLast.ts`. What the row itself decides:
 *
 *   • LOG IS ONE TAP, AND A WORD. The wells are prefilled from last session, so a
 *     set that repeats it is exactly one press of `Log` — never slower than the
 *     4.0 ✓ it replaced, and now 72 × 52 with its name on it. Pressed again on a
 *     logged row (`Done ✓`) it takes the set back, as the ✓ did.
 *   • THE SET TAG IS THE DOOR TO THE SET'S TOOLS. A visible tap on `3` opens
 *     `Move up · Move down · Remove` under the row (the card draws them). 4.0 hid
 *     reordering behind edit mode's long-pressed ⋮⋮; nothing here needs a hold.
 *   • A WARM-UP IS AMBER, NOT GREY. `W` in the warm-up colour inside a 1.5 dp
 *     warm-up edge — the 4.0 muted `W` read as "disabled".
 *   • DONE IS TINT PLUS WORDS. A logged row takes the success tint and its Log cell
 *     says `Done ✓`: state is never colour alone.
 *   • THE WELLS DROP THEIR UNITS. The column headers say KG and REPS once; the
 *     wells carry only numerals, at 21 px Manrope, which is what lets the weight
 *     well be a fixed 62. The SPOKEN labels keep the unit (`Weight 80 kg`,
 *     `1:30 min`) — a screen reader has no column header to lean on.
 *   • A TIMED SET'S CLOCK TAKES THE LAST CELL as a labelled `Start` / `Stop` while
 *     the set is open, and LAST comes back once it is logged. `Log` stays: a hold
 *     done away from the phone still logs in one tap.
 *   • THE LOG IS CAUGHT, AND THE ROW FLASHES — on the transition only, so opening a
 *     finished card is not a light show.
 */

import { memo, useEffect, useRef, useState } from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { commit, tap, undo } from '../lib/feedback';
import type { DraftSet } from '../lib/draft';
import type { Exercise, UnitSystem } from '../types/models';
import { numFont, uiFont } from '../lib/fonts';
import { maxLabel, showsMaxLabel } from '../lib/maxReps';
import { countColumnWidth, logCell, SESSION_ROW, setTag } from '../lib/sessionRow';
import { countUnitLabel, formatCount, formatWeight, unitLabel } from '../lib/units';
import { useLanguage, useT } from '../hooks/useT';

import { chip, field, onFill, palette, radius, success, tint, warmup } from '../theme/tokens';
import { Flash, Pop, pressedStyle } from './motion';
import { GradientFill, ValueWell } from './primitives';
import { Pressable } from './Pressable';

export type SetField = 'weight' | 'count';

interface SetRowProps {
  set: DraftSet;
  /**
   * The WORKING-set number (1-based), or null for a warm-up, which reads `W`.
   * Computed by the card (`workingSetLabels`): it depends on the rows above.
   */
  workingNumber: number | null;
  /**
   * The all-out test of a ladder waiting for its max (`isMaxTestSet`): its count
   * reads `MAX` until reps are entered, exactly like a `MAX` exercise's row.
   */
  maxTest?: boolean;
  exercise: Exercise;
  unitSystem: UnitSystem;
  /** THE next set of the whole session. Rings the row and fills its Log. */
  isUpNext?: boolean;
  /** What this row did last session (`formatLast`), or `—`. */
  last?: string;
  /** Which field (if any) is open in the inline editor: its well gets the outline. */
  focusedField: SetField | null;
  /** This exercise is clock-driven: the LAST cell becomes `Start`. */
  isTimed?: boolean;
  /** The clock is running for THIS set: `Start` reads `Stop`. */
  isTiming?: boolean;
  onFocusField: (field: SetField) => void;
  onToggleComplete: () => void;
  /** Start the clock, or — while it runs — stop it and log what it read. */
  onPressTimer?: () => void;
  /** The set tag was tapped: open or close this set's tools. */
  onPressTag?: () => void;
  /** This set's tools are open under it — the tag shows it is the selected one. */
  toolsOpen?: boolean;
}

function SetRowComponent({
  set,
  workingNumber,
  maxTest = false,
  exercise,
  unitSystem,
  isUpNext = false,
  last = '—',
  focusedField,
  isTimed = false,
  isTiming = false,
  onFocusField,
  onToggleComplete,
  onPressTimer,
  onPressTag,
  toolsOpen = false,
}: SetRowProps) {
  const t = useT();
  const lang = useLanguage();
  const done = set.isCompleted;
  /*
   * THE MOMENT A SET IS LOGGED, as opposed to the fact that it is: the pop and the
   * flash are keyed on the transition, so a row that mounts logged renders at rest.
   */
  const wasDone = useRef(done);
  const [loggedAt, setLoggedAt] = useState<number | null>(null);
  useEffect(() => {
    if (done && !wasDone.current) setLoggedAt(Date.now());
    if (!done) setLoggedAt(null);
    wasDone.current = done;
  }, [done]);
  const cell = logCell(set, isUpNext);
  const lit = cell === 'next';
  const countsMax = showsMaxLabel(exercise, set, maxTest);
  /*
   * Logged and lit read full ink; an unlogged row reads secondary — except a value
   * the user has already changed from the carried one, which is a fact now.
   */
  const valueColor = done || lit || !set.isPrefilled ? palette.ink : palette.inkSecondary;

  const handleLog = () => {
    // Medium impact on completion, light on undo — the hand can tell them apart.
    if (done) undo();
    else commit();
    onToggleComplete();
  };

  const weightText = formatWeight(set.weightKg, unitSystem, exercise.loadMode);
  const weightUnit = unitLabel(unitSystem, lang);
  const countText = countsMax
    ? maxLabel(lang).toUpperCase()
    : formatCount(set.count, exercise.countUnit);
  const countUnit = countsMax ? '' : countUnitLabel(exercise.countUnit, lang);
  const showsClock = isTimed && !done;

  const rowStyle: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    height: SESSION_ROW.height,
    gap: SESSION_ROW.gap,
    paddingHorizontal: 4,
    borderRadius: ROW_RADIUS,
    borderWidth: lit ? 1.5 : 0,
    borderColor: lit ? palette.green : 'transparent',
    backgroundColor: done ? DONE_ROW : lit ? LIT_ROW : 'transparent',
  };

  return (
    <View style={rowStyle}>
      {/* The flash. First child so everything paints over it; it takes nothing. */}
      {loggedAt != null ? <Flash key={loggedAt} radius={ROW_RADIUS} /> : null}

      <SetTag
        warmup={set.isWarmup}
        workingNumber={workingNumber}
        selected={toolsOpen}
        onPress={onPressTag}
      />

      {/* LAST — or, on an open timed set, the clock's own button. */}
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>
        {showsClock ? (
          <Pressable
            onPress={() => {
              tap();
              onPressTimer?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={
              isTiming
                ? t('Stop the timer and log this set')
                : t('Start the {count} timer', {
                    count: formatCount(set.count, exercise.countUnit),
                  })
            }
            style={(state) => [
              {
                height: 52,
                borderRadius: radius.row,
                backgroundColor: isTiming ? palette.ink : chip,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressedStyle(state),
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              style={{ ...uiFont(700), fontSize: 15, color: isTiming ? onFill : palette.ink }}
            >
              {isTiming ? t('Stop') : t('Start')}
            </Text>
          </Pressable>
        ) : (
          <Text
            accessibilityLabel={t('Last time {last}', { last })}
            maxFontSizeMultiplier={1.2}
            numberOfLines={2}
            style={{
              ...numFont(600),
              fontSize: SESSION_ROW.lastFont,
              lineHeight: 18,
              color: palette.inkMuted,
            }}
          >
            {last}
          </Text>
        )}
      </View>

      {exercise.requiresWeight ? (
        <ValueWell
          onPress={() => onFocusField('weight')}
          lit={focusedField === 'weight'}
          width={SESSION_ROW.kg}
          style={WELL_STYLE}
          accessibilityLabel={t('Weight {weight} {unit}', {
            weight: weightText,
            unit: weightUnit,
          })}
        >
          <WellValue value={weightText} color={valueColor} />
        </ValueWell>
      ) : null}

      {/* Reps / rounds / minutes / metres. With no weight it takes both columns. */}
      <ValueWell
        onPress={() => onFocusField('count')}
        lit={focusedField === 'count'}
        width={countColumnWidth(exercise.requiresWeight)}
        style={WELL_STYLE}
        // `countText`, not the raw count: a timed set's count is seconds, and
        // "90 min" read aloud for a 1:30 hold is a different set.
        accessibilityLabel={countsMax ? maxLabel(lang) : `${countText} ${countUnit}`}
      >
        <WellValue value={countText} color={valueColor} />
      </ValueWell>

      <LogButton cell={cell} loggedAt={loggedAt} onPress={handleLog} />
    </View>
  );
}

/**
 * The Log cell: 72 × 52, one tap in every state — see `lib/sessionRow.ts`.
 * Spoken as a checkbox, as the ✓ was, so `Complete set` / `Undo set` and the
 * checked state still reach a screen reader.
 */
function LogButton({
  cell,
  loggedAt,
  onPress,
}: {
  cell: ReturnType<typeof logCell>;
  loggedAt: number | null;
  onPress: () => void;
}) {
  const t = useT();
  const done = cell === 'done';
  const label = (
    <Text
      maxFontSizeMultiplier={1.2}
      numberOfLines={1}
      style={{
        ...uiFont(700),
        fontSize: done ? 14 : 16,
        color: cell === 'next' ? onFill : done ? palette.acc : palette.ink,
      }}
    >
      {done ? t('Done ✓') : t('Log')}
    </Text>
  );
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={done ? t('Undo set') : t('Complete set')}
      style={(state) => [
        {
          width: SESSION_ROW.log,
          height: 52,
          borderRadius: radius.row,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: done ? success.fill : cell === 'open' ? chip : undefined,
          borderWidth: done ? 1 : 0,
          borderColor: success.border,
        },
        pressedStyle(state),
      ]}
    >
      {cell === 'next' ? <GradientFill radius={radius.row} /> : null}
      {/* The word pops in when THIS tap logged it. */}
      {done && loggedAt != null ? (
        <Pop key={loggedAt} duration={360}>
          {label}
        </Pop>
      ) : (
        label
      )}
    </Pressable>
  );
}

/**
 * The set tag: a 32 dp rounded square with the working number, or an amber `W`.
 * Tapping it opens the set's tools; selected = filled with ink and outlined, so
 * the open row is marked by more than a colour.
 */
function SetTag({
  warmup: isWarmup,
  workingNumber,
  selected,
  onPress,
}: {
  warmup: boolean;
  workingNumber: number | null;
  selected: boolean;
  onPress?: () => void;
}) {
  const t = useT();
  const name =
    isWarmup || workingNumber == null ? t('Warm-up') : t('Set {n}', { n: workingNumber });
  const box: ViewStyle = {
    width: SESSION_ROW.tag,
    height: SESSION_ROW.tag,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: isWarmup ? warmup : selected ? palette.ink : palette.hairline,
    backgroundColor: selected ? field : 'transparent',
  };
  const text = (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      className={isWarmup ? 'text-warmup' : undefined}
      style={{
        ...numFont(700),
        fontSize: 15,
        ...(isWarmup ? null : { color: selected ? palette.ink : palette.inkSecondary }),
      }}
    >
      {setTag(isWarmup, workingNumber)}
    </Text>
  );
  return (
    <View style={{ width: SESSION_ROW.set, alignItems: 'center' }}>
      {onPress ? (
        <Pressable
          onPress={() => {
            tap();
            onPress();
          }}
          hitSlop={{ top: 16, bottom: 16, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={name}
          accessibilityHint={t('Opens Move up, Move down and Remove for this set')}
          accessibilityState={{ expanded: selected }}
          style={(state) => [box, pressedStyle(state)]}
        >
          {text}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={name} style={box}>
          {text}
        </View>
      )}
    </View>
  );
}

/** A numeral that shrinks to fit before anything is cropped. */
function WellValue({ value, color }: { value: string; color: string }) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      style={{ ...numFont(700), fontSize: 21, color, flexShrink: 1 }}
    >
      {value}
    </Text>
  );
}

/** A set row's corner — the design's 16. */
const ROW_RADIUS = 16;
/** A logged row: c2 at 8 %. */
const DONE_ROW = 'rgba(61,220,132,0.08)';
/** The up-next row, inside its c2 ring. */
const LIT_ROW = tint(0.07);

/** The wells: 52 tall, the design's 14 corner, tight padding for 102.5. */
const WELL_STYLE = { height: 52, borderRadius: radius.row, paddingHorizontal: 4 };

/**
 * Memoized: an 18-set session renders ~35 rows, and every tick of the rest timer
 * re-renders the screen. Rows must not repaint for someone else's state.
 */
export const SetRow = memo(SetRowComponent);
