/**
 * The shared vocabulary every screen outside the session is assembled from.
 *
 *   Kicker      an uppercase Micro section label
 *   ListCard    a `surface` card that clips its children's hairlines
 *   GlassCard   the same card as translucent ink over the page
 *   StatTile    a 96-high fact: kicker, one number, what it is out of
 *   DashedAdd   a dashed slot that adds one of whatever the list holds
 *   Separator   a 1px rule, inset past whatever column it must clear
 *   SettingRow  56 high: label left, value right
 *   SwitchRow   label, optional hint, and the app's one switch
 *   FieldWell   a 56-high text field with a green caret
 *   NumericWell a 96-high labelled number
 *   Segmented   a 52-high track of equal segments under one sliding lit pane
 *   SelectChip  a 36-high pill that is on or off, for sets of options
 *   Toggle      52 × 32, the only switch in the app
 *   PrimaryButton — 56 high, full width: gradient, ghost, or danger
 *
 * These exist so a new screen is a composition rather than a new set of
 * spacing decisions. Every value here is from the design; none of them are
 * parameterised beyond what the design actually varies.
 *
 * ── EVERY TAPPABLE THING HERE IS A `BubblePressable` ──────────────────────
 *
 * Which is what makes the app's press feedback one decision rather than forty.
 * A ring opens from the point of contact and leaves; `pressedStyle` still does
 * the dim-and-shrink underneath, because the two say different things — one is
 * "under your finger now", the other is "that landed". `components/bubbles.tsx`
 * has the whole argument and the reason it costs nothing at rest.
 *
 * The `radius` each one passes is its own corner, so a ring cannot escape a pill
 * button with square corners. That is the one thing to remember when adding a
 * control here.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable } from './Pressable';
import { useRevealOnFocus } from './KeyboardAware';

import { useT } from '../hooks/useT';
import { tap } from '../lib/feedback';
import { segmentFontSize } from '../lib/stepperFont';
import { TOUCH_MIN_WORKOUT, slopInsets } from '../lib/hitTarget';
import { useMotionScale } from '../hooks/useMotionScale';
import {
  card,
  chip,
  curve,
  danger,
  dangerTint,
  glass,
  gradientBar,
  gradientFill,
  motion,
  onFill,
  palette,
  tint,
} from '../theme/tokens';
import { uiFont } from '../lib/fonts';
import { BubblePressable } from './bubbles';
import { Icon, type IconName } from './Icon';
import { pressedStyle } from './motion';
import { FADE_ON, RunningText } from './RunningText';
import { SlidingThumb } from './SlidingThumb';

/* ------------------------------------------------------------------ */
/* Structure                                                           */
/* ------------------------------------------------------------------ */

/**
 * Section label. Uppercase, wide-tracked, faint.
 *
 * `green` marks a section whose contents just changed under the user (the set
 * inputs a toggle added). `dim` is for a label on a target rather than on
 * content — the "DROP HERE" in a reorder gap.
 */
export function Kicker({
  children,
  tone = 'faint',
  className = '',
}: {
  children: ReactNode;
  tone?: 'faint' | 'green' | 'dim';
  className?: string;
}) {
  // v3 drew the kicker in #6B766F, one step above the old `ink-faint` (#57615C),
  // which was below what reads over the lamps at 12.5 dp. U3 raised `ink-faint`
  // past both (#7D8882, 5.5:1), so the kicker is the token again. Margins stay
  // the caller's — the section rhythm is `mt-kicker mb-kicker-gap` (22 / 10).
  const toneClass =
    tone === 'green' ? 'text-acc' : tone === 'dim' ? 'text-green-dim' : 'text-ink-faint';
  return (
    <Text
      className={['text-micro font-semibold uppercase tabular-nums', toneClass, className].join(
        ' ',
      )}
    >
      {children}
    </Text>
  );
}

/**
 * A card of rows — THE card (4.1): radius 20, ink at 4.5 % on an 8 % edge, the
 * family design's `card`. `overflow-hidden` is load-bearing: it is what lets a
 * row's own background and its hairlines stop cleanly at the corner. `Card` is
 * the same component under the name new code should use.
 */
export function ListCard({
  children,
  className = '',
  clip = true,
}: {
  children: ReactNode;
  className?: string;
  /**
   * Clip children to the card's rounded box. On by default, and off for exactly one
   * reason: a row lifted out of the list for reordering is translated past the
   * card's own edges, and a clipped card cuts it in half on the way. Nothing else
   * here overflows, so turning it off costs nothing while a drag is in flight.
   */
  clip?: boolean;
}) {
  return (
    <View
      style={{ backgroundColor: card.fill, borderColor: card.border }}
      className={[
        clip ? 'overflow-hidden' : 'overflow-visible',
        'rounded-card border',
        className,
      ].join(' ')}
    >
      {children}
    </View>
  );
}

/** The 4.1 name for `ListCard`. */
export const Card = ListCard;

/**
 * A raised GLASS surface: a few percent of ink over the page, held by the same
 * hairline every other edge in the app is drawn with.
 *
 * `ListCard` is the opaque one and still owns the training section. This is what
 * the redesigned sections are built from, and the difference is not decoration:
 * both tasks and expenses carry a green glow behind their content, and an opaque
 * card sitting on one punches a black hole in it. Glass lets the glow through.
 *
 * `tone` is which of the three steps in `glass` it is — `raised` for a card,
 * `sunken` for a well inside one, `green` for a surface that is currently the
 * answer (the day's balance, a done task). `radius` is the card's own corner,
 * which is also what a `BubblePressable` inside it has to clip its ring to.
 */
export function GlassCard({
  children,
  tone = 'raised',
  radius = 'surface',
  className = '',
}: {
  children: ReactNode;
  tone?: 'raised' | 'sunken' | 'green';
  radius?: 'surface' | 'card' | 'sheet';
  className?: string;
}) {
  const green = tone === 'green';
  return (
    <View
      style={{
        backgroundColor: green ? glass.green : tone === 'sunken' ? glass.sunken : glass.raised,
        borderColor: green
          ? glass.greenEdge
          : tone === 'raised'
            ? glass.raisedEdge
            : palette.hairline,
      }}
      className={[
        'overflow-hidden border',
        radius === 'sheet'
          ? 'rounded-sheet'
          : radius === 'card'
            ? 'rounded-card'
            : 'rounded-surface',
        className,
      ].join(' ')}
    >
      {children}
    </View>
  );
}

/**
 * A 96-high fact: a kicker pinned to the top, one number pinned to the bottom,
 * and the unit it is out of beside it.
 *
 * Two of these side by side are how every section states its summary — done and
 * full days, streak and this month. `green` marks the one that is the ANSWER
 * rather than the context: a streak is the fact the task detail screen is about,
 * and the month beside it is what makes the streak mean something.
 *
 * It is `NumericWell`'s geometry with a second line and no affordance. The wells
 * are inputs; these are never tappable, which is why they do not share a
 * component — a well that can be pressed and one that cannot look identical, and
 * that was already one bug.
 */
export function StatTile({
  label,
  value,
  unit,
  tone = 'plain',
}: {
  label: string;
  value: string;
  /** What the value is out of — "of 112", "days". */
  unit?: string;
  tone?: 'plain' | 'green';
}) {
  const green = tone === 'green';
  return (
    <GlassCard tone={green ? 'green' : 'raised'} className="h-well flex-1 justify-between p-lg">
      <Kicker tone={green ? 'green' : 'faint'}>{label}</Kicker>
      <View className="flex-row items-baseline">
        <Text
          className={[
            'text-title-lg font-semibold tabular-nums',
            green ? 'text-green-bright' : 'text-ink',
          ].join(' ')}
        >
          {value}
        </Text>
        {unit ? <Text className="ml-xs text-label text-ink-muted">{unit}</Text> : null}
      </View>
    </GlassCard>
  );
}

/**
 * A 1px rule. `inset` is how far past the left edge it starts — 16 to clear the
 * gutter, 40 to clear a drag handle, 0 to full-bleed under a footer row.
 */
export function Separator({ inset = 16 }: { inset?: 0 | 16 | 40 }) {
  const insetClass = inset === 40 ? 'ml-[40px]' : inset === 16 ? 'ml-lg' : '';
  return <View className={`h-hairline bg-hairline ${insetClass}`} />;
}

/* ------------------------------------------------------------------ */
/* Rows                                                                */
/* ------------------------------------------------------------------ */

/** 56 high: label left in ink, value right in ink-muted. A fact, or a link to one. */
export function SettingRow({
  label,
  value,
  valueTone = 'muted',
  onPress,
}: {
  label: string;
  value?: string;
  /** `faint` states a value the user cannot change and shouldn't chase. */
  valueTone?: 'muted' | 'faint';
  onPress?: () => void;
}) {
  const body =
    (
      /*
       * `min-h` rather than a fixed 56, and both halves clamped.
       *
       * `Back up automatically` against `After every change · Downloads` is the worst
       * case and it used to break the label mid-word and then clip it: the label
       * had `flex-1` and the value had nothing, so a long value took whatever it
       * wanted and the label wrapped into a box that could not grow. The value is
       * the one that should give way — it is a fact, and the label is what the
       * row IS — so it ellipsises at half the row and the row grows if the label
       * still needs two lines.
       */
      <View className="min-h-[56px] flex-row items-center px-lg py-sm">
        <Text numberOfLines={2} className="flex-1 pr-md text-body font-medium text-ink">
          {label}
        </Text>
        {value ? (
          /* The value RUNS inside its half of the row rather than ellipsising:
             `After every change · Downloads/Backups` is two facts, and the second one is
             the half that gets cut. */
          <RunningText
            text={value}
            fadeColor={FADE_ON.card}
            containerStyle={{ maxWidth: '52%' }}
            className={[
              'text-body font-medium tabular-nums',
              valueTone === 'faint' ? 'text-ink-faint' : 'text-ink-muted',
            ].join(' ')}
          />
        ) : null}
      </View>
    );

  if (!onPress) return body;
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={pressedStyle}
    >
      {body}
    </BubblePressable>
  );
}

/** Label, optional hint, and the app's one switch. */
export function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View className="min-h-[56px] flex-row items-center px-lg py-md">
      <View className="flex-1 pr-md">
        <Text className="text-body font-medium text-ink">{label}</Text>
        {hint ? <Text className="mt-[2px] text-label text-ink-faint">{hint}</Text> : null}
      </View>
      <Toggle
        value={value}
        onChange={(next) => {
          tap();
          onChange(next);
        }}
        accessibilityLabel={label}
      />
    </View>
  );
}

/**
 * A number with a `−` and a `+`.
 *
 * The value sits between the label and the chips rather than next to them, so a
 * column of these rows has its numbers in one vertical line — you can see what
 * every duration is set to without reading a single label twice.
 */
export function StepperRow({
  label,
  hint,
  value,
  onDecrease,
  onIncrease,
}: {
  label: string;
  hint?: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const t = useT();
  return (
    <View className="min-h-[56px] flex-row items-center py-md pl-lg pr-sm">
      <View className="flex-1 pr-md">
        <Text className="text-body font-medium text-ink">{label}</Text>
        {hint ? <Text className="mt-[2px] text-label text-ink-faint">{hint}</Text> : null}
      </View>

      <Text className="mr-sm text-body font-semibold tabular-nums text-ink-muted">{value}</Text>

      <StepButton icon="minus" label={t('Decrease {label}', { label })} onPress={onDecrease} />
      <View className="w-xs" />
      <StepButton icon="plus" label={t('Increase {label}', { label })} onPress={onIncrease} />
    </View>
  );
}

/**
 * The `−` and the `+` of a `StepperRow`, and nothing else in the app draws one.
 *
 * Not exported: a 36 dp circle with a glyph in it is a shape three other
 * controls could plausibly want, and every one of them would want it at a
 * different size. It stays the stepper's own part until a second caller exists.
 *
 * Its slop reaches 48 (U28; History's steppers edit a workout's day and time
 * with the session still in your hands), except on the side facing the other
 * button: they are `w-xs` apart, so each gives the other half of that gap and
 * a press aimed at `+` can never land on `−`. See `lib/hitTarget`.
 */
const MINUS_SLOP = slopInsets(36, TOUCH_MIN_WORKOUT, { right: 2 });
const PLUS_SLOP = slopInsets(36, TOUCH_MIN_WORKOUT, { left: 2 });

function StepButton({
  icon,
  label,
  onPress,
}: {
  icon: 'plus' | 'minus';
  label: string;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={icon === 'minus' ? MINUS_SLOP : PLUS_SLOP}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={label}
      style={pressedStyle}
      className="h-[36px] w-[36px] items-center justify-center rounded-pill border border-hairline bg-surface-alt"
    >
      <Icon name={icon} size={14} color={palette.ink} />
    </BubblePressable>
  );
}

/**
 * The footer row of a card: a plus and a verb. Green when it adds something the
 * user chose to add, faint when it is just the next slot in a list.
 */
export function AddRow({
  label,
  tone = 'green',
  onPress,
}: {
  label: string;
  tone?: 'green' | 'faint';
  onPress: () => void;
}) {
  const green = tone === 'green';
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={pressedStyle}
      className="h-row flex-row items-center justify-center"
    >
      <Icon name="plus" size={14} color={green ? palette.greenBright : palette.inkFaint} />
      <Text
        className={`ml-sm text-label font-medium ${green ? 'text-green-bright' : 'text-ink-muted'}`}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * The same verb as `AddRow`, as a target of its own rather than the last row of
 * a card.
 *
 * The redesigned lists are separate cards with 8px of air between them, so there
 * is no card footer left to put `AddRow` in. A dashed outline is what says "a
 * slot, not a thing" without inventing a colour: it is the hairline, drawn as a
 * line you can see through.
 */
export function DashedAdd({
  label,
  onPress,
  height = 52,
  radius = 'surface',
}: {
  label: string;
  onPress: () => void;
  /** 52 for a row at the foot of a list, 150 for a tile in a grid. */
  height?: number;
  /** The corner of whatever it is an empty slot FOR. */
  radius?: 'surface' | 'card';
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius={radius === 'card' ? 18 : 14}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [pressedStyle(state), { height, backgroundColor: glass.ghost }]}
      className={[
        'flex-row items-center justify-center border border-dashed border-hairline',
        radius === 'card' ? 'rounded-card' : 'rounded-surface',
      ].join(' ')}
    >
      <Icon name="plus" size={14} color={palette.inkFaint} />
      <Text className="ml-sm text-label font-medium text-ink-muted">{label}</Text>
    </BubblePressable>
  );
}

/* ------------------------------------------------------------------ */
/* Fields                                                              */
/* ------------------------------------------------------------------ */

/**
 * A text field. Plain — nothing clever.
 *
 * With `onChangeText` it is a real `TextInput` whose caret is tinted
 * `green-bright`, which is exactly what the design draws: a 2px green bar after
 * the value. With no `onChangeText` it renders the same thing statically and
 * draws that bar itself, for the read-only case.
 *
 * Both paths are the same 56-high box so a field never changes size or position
 * when it gains focus.
 *
 * Focus asks the scroll it sits in to bring it above the keyboard
 * (`useRevealOnFocus`) — what matters when the keyboard is already up and the
 * thumb moves to the next field, since nothing else would scroll for it. Whatever
 * must clear the keyboard WITH the field (a sheet's Save) is the sheet's job now,
 * by rising, not the field's: the padding trick that used to stretch this field's
 * rect down over the button only ever existed to steer Android's `pan`.
 */
export function FieldWell({
  value,
  size = 'title',
  shape = 'surface',
  placeholder,
  onChangeText,
  onPress,
  autoFocus = false,
  selectAllOnFocus = false,
  keyboardType = 'default',
  onBlur,
  onSubmitEditing,
  lit = false,
  accessibilityLabel,
}: {
  value: string;
  /** `title` for names, `body` for a search query. */
  size?: 'title' | 'body';
  /** `pill` for search, `surface` for form fields. */
  shape?: 'surface' | 'pill';
  placeholder?: string;
  /** Present = editable. Absent = a drawn, read-only field. */
  onChangeText?: (value: string) => void;
  onPress?: () => void;
  /** Open the keyboard on mount. For a field that exists to be filled in. */
  autoFocus?: boolean;
  /**
   * Select the whole value on focus, so the first keystroke replaces a
   * placeholder name instead of appending to it.
   */
  selectAllOnFocus?: boolean;
  /** `number-pad` for a field that only ever holds digits. */
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad';
  /**
   * Fired when the field loses focus — the moment to COMMIT a value whose write is
   * expensive.
   *
   * `onChangeText` fires per keystroke, which is right for a search query and wrong
   * for anything that rebuilds a list: renaming a finished workout recomputes the
   * record and re-sorts the log, and doing that eleven times while somebody types
   * `Pull, short` would rebuild the screen under the keyboard. See `HistoryScreen`.
   */
  onBlur?: () => void;
  /**
   * The keyboard's ✓ ("done"). Present = return SAVES, under the same rule as
   * the sheet's button (`lib/sheetSubmit.ts`); the field keeps focus, so an
   * unsavable value leaves the keyboard up instead of closing it for nothing.
   * Absent = return just closes the keyboard, as before.
   */
  onSubmitEditing?: () => void;
  /**
   * The v3 sheet field: an 18 corner, a c2 edge and a 4 dp glow ring round it,
   * 17 / 500 text. For the one field a sheet exists to fill — a new task's name.
   */
  lit?: boolean;
  accessibilityLabel: string;
}) {
  const reveal = useRevealOnFocus();
  const box = lit
    ? 'h-row flex-row items-center rounded-[18px] border px-lg'
    : [
        'h-row flex-row items-center border border-hairline bg-surface-alt',
        shape === 'pill' ? 'rounded-pill px-[20px]' : 'rounded-surface px-lg',
      ].join(' ');
  const litStyle = lit
    ? {
        borderColor: tint(0.34),
        backgroundColor: 'rgba(236,241,238,0.04)',
        boxShadow: [
          { offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: 4, color: tint(0.09) },
        ],
      }
    : undefined;
  const textClass = lit
    ? 'text-[17px] font-medium text-ink'
    : size === 'title'
      ? 'text-title font-medium text-ink'
      : 'text-body text-ink';

  if (onChangeText) {
    return (
      <View className={box} style={litStyle}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.inkFaint}
          // The caret IS the green bar in the design. Android honours
          // `cursorColor`, iOS `selectionColor`; both are set so the field looks
          // the same either way.
          cursorColor={palette.greenBright}
          selectionColor={palette.greenBright}
          autoFocus={autoFocus}
          selectTextOnFocus={selectAllOnFocus}
          keyboardType={keyboardType}
          onFocus={reveal}
          onBlur={onBlur}
          onSubmitEditing={onSubmitEditing}
          submitBehavior={onSubmitEditing ? 'submit' : 'blurAndSubmit'}
          accessibilityLabel={accessibilityLabel}
          returnKeyType="done"
          className={`flex-1 ${textClass}`}
        />
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={pressedStyle}
      className={box}
    >
      <Text className={textClass}>{value}</Text>
      <View
        className="ml-[2px] w-[2px] bg-green-bright"
        style={{ height: size === 'title' ? 26 : 20 }}
      />
    </Pressable>
  );
}

/**
 * A 96-high well: micro label pinned top, the number pinned bottom at Display
 * size. Two of these side by side ARE the set-input preview — which is why they
 * are this big. You should be able to see what the exercise will ask you for.
 *
 * A well with an `onPress` says so, with a `±` beside its label. It used to look
 * exactly like one without: the create screen's two wells were tappable-looking
 * and inert, which is the worst of both — the affordance is the promise, so it only
 * appears when there is something behind it. `selected` marks the one an open
 * editor is pointing at, in the same green the rest of the app uses for "this is
 * the live thing".
 */
export function NumericWell({
  label,
  value,
  unit,
  onPress,
  selected = false,
}: {
  label: string;
  value: string;
  unit?: string;
  onPress?: () => void;
  selected?: boolean;
}) {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={
        onPress
          ? `${label} ${value} ${unit ?? ''}, ${t('adjust')}`.replace(/\s+/g, ' ').trim()
          : `${label} ${value} ${unit ?? ''}`.replace(/\s+/g, ' ').trim()
      }
      style={onPress ? pressedStyle : undefined}
      className={[
        'h-well flex-1 justify-between rounded-surface border bg-surface-alt px-lg py-md',
        selected ? 'border-green-bright' : 'border-hairline',
      ].join(' ')}
    >
      <View className="flex-row items-center justify-between">
        <Kicker tone={selected ? 'green' : 'faint'}>{label}</Kicker>
        {onPress ? (
          <Text
            className={[
              'text-micro font-semibold',
              selected ? 'text-green-bright' : 'text-ink-faint',
            ].join(' ')}
          >
            ±
          </Text>
        ) : null}
      </View>
      <View className="flex-row items-baseline">
        <Text className="text-display font-semibold tabular-nums text-ink">{value}</Text>
        {unit ? (
          <Text className="ml-xs text-micro font-semibold uppercase text-ink-faint">{unit}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */

/**
 * Segmented control. Two to four options, equal width, ONE pane under the
 * chosen one that slides between them (`SlidingThumb`).
 *
 * 4.1: SELECTED IS FILLED AND TICKED. The pane is `ink` with the label in
 * `onFill` and a ✓ before it — the family design's rule that a selection is
 * said by a fill AND a mark, never by colour alone. 4.0's lit tint with an
 * `acc` label was a hue change on a dark track, which is the one signal a
 * colour-blind eye and gym glare both lose. The track is the chip colour.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const index = options.findIndex((option) => option.value === value);
  /* The track's padding (4 each side), each cell's own `px-xs`, and the ✓. */
  const cellWidth = width > 0 ? (width - 8) / options.length - 8 - CHECK_ROOM : 0;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: chip }}
    >
      <SlidingThumb
        index={index < 0 ? null : index}
        count={options.length}
        trackWidth={width}
        duration={380}
        bezier={SEGMENT_CURVE}
        style={{ borderRadius: 11, backgroundColor: palette.ink }}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <BubblePressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={pressedStyle}
            className="h-[44px] flex-1 flex-row items-center justify-center rounded-[11px] px-xs"
          >
            {selected ? (
              <View style={{ marginRight: 4 }}>
                <Icon name="check" size={15} color={onFill} />
              </View>
            ) : null}
            <Text
              /* A segment is a fixed-height cell in a fixed-width row: it
                 shrinks a little, then clips, rather than wrap past 44. The size
                 comes from the label — see `lib/stepperFont.segmentFontSize`. */
              numberOfLines={1}
              style={{
                ...uiFont(600),
                fontSize: segmentFontSize(option.label, cellWidth),
                color: selected ? onFill : palette.inkSecondary,
              }}
            >
              {option.label}
            </Text>
          </BubblePressable>
        );
      })}
    </View>
  );
}

/** The ✓ and its gap, taken out of a segment's room for the label. */
const CHECK_ROOM = 19;

/** `(.34,1.3,.64,1)` — the thumb's landing, from the design's `schedThumb`. */
const SEGMENT_CURVE = [0.34, 1.3, 0.64, 1] as const;

/**
 * A chip that is on or off.
 *
 * `Segmented` is for two to four mutually-exclusive options that must ALL be
 * visible without a tap. Chips are for the other shape: a SET of options — the
 * fourteen muscle groups, the five movement clusters — often more than one
 * selected at a time.
 *
 * 4.1: the same rule as `Segmented` — selected is `ink`-filled with `onFill`
 * text and a ✓; unselected is the chip colour with `ink` text. 44 tall, the
 * design's chip, so the target is legal without leaning on slop.
 */
export function SelectChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      hitSlop={2}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={(state) => [pressedStyle(state), { backgroundColor: selected ? palette.ink : chip }]}
      className="mb-sm mr-sm h-[44px] flex-row items-center justify-center rounded-pill px-lg"
    >
      {selected ? (
        <View style={{ marginRight: 4, marginLeft: -2 }}>
          <Icon name="check" size={15} color={onFill} />
        </View>
      ) : null}
      <Text
        style={{
          ...uiFont(selected ? 600 : 500),
          fontSize: 14.5,
          lineHeight: 20,
          color: selected ? onFill : palette.ink,
        }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/** `(.34,1.56,.64,1)` over 320 ms — the design's `remKnob`. */
const KNOB_MS = 320;

/**
 * The only switch in the app, and it earns it: `Requires weight` visibly adds
 * or removes the inputs below it, so the control needs to read as a hard on/off
 * rather than a preference.
 */
export function Toggle({
  value,
  onChange,
  accessibilityLabel,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  accessibilityLabel: string;
}) {
  /*
   * THE KNOB SLIDES, 20 dp on the overshoot curve over 320 ms, while the track
   * cross-fades from the off wash to the theme's c1 → c2 gradient. The write
   * happens on the press; the slide follows it — the switch is never the thing
   * holding up the setting it controls.
   *
   * The gradient is a stacked layer whose OPACITY animates, because a colour
   * cannot animate on the native driver and an opacity can; the whole switch
   * stays off the JS thread.
   */
  const scale = useMotionScale();
  const on = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(on, {
      toValue: value ? 1 : 0,
      duration: KNOB_MS * scale,
      easing: curve(motion.pop),
      useNativeDriver: true,
    }).start();
  }, [on, scale, value]);
  // Built once: a fresh interpolation node per render makes each Animated.View
  // detach and re-attach its native animation graph.
  const fade = useMemo(
    () => on.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    [on],
  );
  const knobX = useMemo(() => on.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }), [on]);
  const fill = gradientFill();

  return (
    <Pressable
      onPress={() => {
        tap();
        onChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={pressedStyle}
      className="h-[32px] w-[52px] justify-center overflow-hidden rounded-pill"
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: 9999,
          backgroundColor: 'rgba(236,241,238,0.1)',
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: 9999,
          overflow: 'hidden',
          opacity: fade,
        }}
      >
        <LinearGradient
          colors={[fill.colors[0], fill.colors[1]]}
          start={fill.start}
          end={fill.end}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={{
          width: 26,
          height: 26,
          marginLeft: 3,
          borderRadius: 9999,
          backgroundColor: palette.ink,
          transform: [{ translateX: knobX }],
        }}
      />
    </Pressable>
  );
}

/**
 * THE BUTTON, in the family design (4.1). Full width, pill-shaped, labelled.
 *
 *   primary    60 tall, the theme gradient, `onFill` text at 17/700 — the ONE
 *              primary action a screen has, pinned in the same place on every
 *              screen (`ctaSlot` in `theme/tokens.ts`)
 *   secondary  48 tall, the chip colour, `ink` text — every other action
 *   ghost      4.0's name for secondary; drawn the same, kept so callers compile
 *   danger     48 tall, coral text on coral at 14 % — labelled with what it
 *              loses ("Delete routine"), never a bare "Delete"
 *
 * `icon` goes BEFORE the label and never instead of it.
 */
export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
}) {
  const primary = variant === 'primary';
  const isDanger = variant === 'danger';
  const textColor = primary ? onFill : isDanger ? danger : palette.ink;
  return (
    <BubblePressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={disabled ? { disabled } : undefined}
      accessibilityLabel={label}
      style={(state) => [
        pressedStyle(state),
        {
          height: primary ? 60 : 48,
          opacity: disabled ? 0.45 : 1,
          backgroundColor: primary ? undefined : isDanger ? dangerTint.fill : chip,
        },
      ]}
      className="flex-row items-center justify-center overflow-hidden rounded-pill px-lg"
    >
      {primary ? <GradientFill /> : null}
      {icon ? (
        <View style={{ marginRight: 8 }}>
          <Icon name={icon} size={primary ? 20 : 18} color={textColor} />
        </View>
      ) : null}
      <Text
        // The label carries a routine name; the button is a fixed height.
        numberOfLines={1}
        style={{
          ...uiFont(primary ? 700 : 600),
          color: textColor,
          fontSize: primary ? 17 : 15,
        }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * A row that OPENS something (4.1): label, an optional meta line under it, an
 * optional value at the right, and the › chevron in `inkFaint` — the family
 * design's rule that a row which navigates says so at its end. At least 60
 * tall. For a row that only states a fact, use `SettingRow`.
 */
export function ListRow({
  label,
  meta,
  value,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  meta?: string;
  value?: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={pressedStyle}
    >
      <View className="min-h-[60px] flex-row items-center px-lg py-sm" style={{ gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={2}
            style={{ ...uiFont(500), fontSize: 15, lineHeight: 20, color: palette.ink }}
          >
            {label}
          </Text>
          {meta ? (
            <Text
              numberOfLines={2}
              style={{
                ...uiFont(400),
                fontSize: 13,
                lineHeight: 18,
                marginTop: 2,
                color: palette.inkMuted,
              }}
            >
              {meta}
            </Text>
          ) : null}
        </View>
        {value ? (
          <Text
            numberOfLines={1}
            style={{
              ...uiFont(600),
              fontSize: 14,
              maxWidth: '45%',
              color: palette.inkSecondary,
              fontVariant: ['tabular-nums'],
            }}
          >
            {value}
          </Text>
        ) : null}
        <Icon name="chevron-right" size={16} color={palette.inkFaint} />
      </View>
    </BubblePressable>
  );
}

/**
 * A progress bar (4.1): the theme gradient filling a chip-coloured track.
 * `label` is what it measures ("Sets done") and is spoken with the value, so a
 * screen reader hears "Sets done, 11 of 18" rather than a bare percentage.
 */
export function ProgressBar({
  value,
  label,
  valueText,
  height = 6,
}: {
  /** 0–1; clamped. */
  value: number;
  label: string;
  /** How the value is said, e.g. "11 of 18". Defaults to a percentage. */
  valueText?: string;
  height?: number;
}) {
  const fraction = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = Math.round(fraction * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent, text: valueText ?? `${percent}%` }}
      style={{ height, borderRadius: height / 2, backgroundColor: chip, overflow: 'hidden' }}
    >
      {fraction > 0 ? (
        <View style={{ width: `${percent}%`, height: '100%', borderRadius: height / 2 }}>
          <LinearGradient {...gradientBar()} style={{ flex: 1, borderRadius: height / 2 }} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The theme gradient as the background of a pill. Absolutely positioned — the
 * first child of whatever it fills.
 */
export function GradientFill({ radius = 9999 }: { radius?: number }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: radius,
        overflow: 'hidden',
      }}
    >
      <LinearGradient {...gradientFill()} style={{ flex: 1 }} />
    </View>
  );
}

/**
 * A 56-high borderless text action. Used for `Delete routine` — no red, no fuss.
 *
 * `green` marks a row that DOES something for you rather than undoing something:
 * `Export data` and `Delete all workout history` sit in the same card at the bottom
 * of Settings, and only one of them should look like the thing to reach for. Same
 * green every other primary action in the app uses; the quiet rows stay ink-muted.
 */
export function TextButton({
  label,
  tone = 'muted',
  onPress,
}: {
  label: string;
  tone?: 'muted' | 'green';
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={pressedStyle}
      className="h-row items-center justify-center"
    >
      <Text
        className={[
          'text-label font-medium',
          tone === 'green' ? 'text-green-bright' : 'text-ink-muted',
        ].join(' ')}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * THE ONE WAY INTO A DESTRUCTIVE CONFIRM (U19): muted text at the foot of the
 * screen — `Archive this task…`, `Reset every setting…`, `Delete this workout…`.
 *
 * Muted and not coral, because the colour belongs to the confirm it opens
 * (`ConfirmSheet tone="danger"`), where it means "last chance"; on the control
 * it only meant "scary word", and three screens had three versions of it (coral
 * text, a dashed box, a centred muted row). Left-aligned at 48 dp so it reads as
 * a sentence at the end of the page and not as a button competing with the
 * floating commit. The `…` is added here: it is the promise that a question
 * comes next, so every caller makes it, and the spoken label leaves it out.
 */
export function DangerFootAction({
  label,
  onPress,
  hint,
  accessibilityLabel,
  accessibilityHint,
  className = '',
}: {
  label: string;
  onPress: () => void;
  /** A faint line under the label — what the action leaves alone. */
  hint?: string;
  /** Defaults to `label` — for one that names its subject out loud. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius={14}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint ?? hint}
      style={(state) => [
        pressedStyle(state),
        { alignSelf: 'flex-start', minHeight: 48, paddingHorizontal: 4, justifyContent: 'center' },
      ]}
      className={className}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ fontSize: 14.5 }}
        className="font-medium text-ink-muted"
      >
        {`${label}…`}
      </Text>
      {hint ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ fontSize: 13.5, lineHeight: 18 }}
          className="text-ink-faint"
        >
          {hint}
        </Text>
      ) : null}
    </BubblePressable>
  );
}

/* ------------------------------------------------------------------ */
/* Findability (the 2.9 redesign)                                       */
/* ------------------------------------------------------------------ */

/**
 * THE WELL — the one look of "a value you can tap to change" (redesign §1). A
 * number drawn plain is a fact; a number in a well is a control, and the
 * difference used to be invisible: the set number, the weight and the reps were
 * all bare text, and two of the three did something.
 *
 * 40 dp, a sunken fill, a 1 dp hairline, radius 11. `lit` is the open editor's
 * well (the accent outline); `emphasis` is the up-next row's, one step brighter.
 * The hit area reaches 44 dp through `hitSlop`, so the row stays 56.
 */
export function ValueWell({
  children,
  onPress,
  lit = false,
  emphasis = false,
  width,
  accessibilityLabel,
  accessibilityHint,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  lit?: boolean;
  emphasis?: boolean;
  /** A fixed width (the set well's 44); absent, the well takes `flex: 1`. */
  width?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: object;
}) {
  const box = {
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: lit ? tint(0.45) : emphasis ? tint(0.22) : palette.hairline,
    backgroundColor: emphasis ? glass.raised : glass.sunken,
    paddingHorizontal: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    ...(width != null ? { width } : { flex: 1, minWidth: 0 }),
    ...style,
  };
  if (!onPress) return <View style={box}>{children}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={(state) => [pressedStyle(state), box]}
    >
      {children}
    </Pressable>
  );
}

/**
 * A 46 dp icon circle WITH ITS NAME under it (redesign §1, #9): every icon that
 * goes somewhere says where. The caption is micro and muted; the spoken label is
 * the caption unless the caller says more.
 */
export function CaptionedIconButton({
  icon,
  caption,
  onPress,
  accessibilityLabel,
  lit = false,
}: {
  /** The glyph, already sized and coloured — an `Icon`, an orb, a symbol. */
  icon: ReactNode;
  caption: string;
  onPress: () => void;
  accessibilityLabel?: string;
  lit?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? caption}
      style={(state) => [pressedStyle(state), { alignItems: 'center', minWidth: 52 }]}
    >
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: 23,
          borderWidth: 1,
          borderColor: lit ? tint(0.45) : glass.raisedEdge,
          backgroundColor: lit ? tint(0.14) : glass.raised,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </View>
      <Text
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        className="mt-[3px] text-micro font-semibold text-ink-muted"
        style={{ letterSpacing: 0 }}
      >
        {caption}
      </Text>
    </Pressable>
  );
}

/**
 * A full-width button in the danger style — `Remove exercise` at the foot of an
 * exercise in edit mode (redesign #3). The hue lives HERE so screens never import
 * it (`lib/destructive.ts` holds the rest of the app to that).
 */
export function DangerButton({
  label,
  onPress,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={(state) => [
        pressedStyle(state),
        {
          minHeight: 48,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: dangerTint.outline,
          backgroundColor: dangerTint.wash,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 16,
        },
      ]}
    >
      <Text maxFontSizeMultiplier={1.3} style={{ color: danger, fontSize: 15, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The `−` that removes ONE set row in edit mode: a 44 dp danger-soft circle
 * (redesign #3). Here for the same reason `DangerButton` is.
 */
export function RemoveRowButton({
  onPress,
  accessibilityLabel,
}: {
  onPress: () => void;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [
        pressedStyle(state),
        {
          width: 44,
          height: 44,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: dangerTint.outline,
          backgroundColor: dangerTint.wash,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <Icon name="minus" size={18} color={danger} />
    </Pressable>
  );
}

/**
 * DANGER ZONE — the same block, in the same place, on every item's own screen
 * (redesign §6): the exercise editor, the task detail, an account. Last on the
 * page, under its label, in a group with a danger-tinted hairline.
 *
 *   Archive  Hide it. History stays.
 *   Delete   Gone, with all its history.     ← red
 *
 * Either row may be absent (a thing that cannot be archived simply has no
 * Archive). Both still open the screen's own `ConfirmSheet tone="danger"` — the
 * block is the way IN to the last-chance question, not a replacement for it.
 */
export function DangerZone({
  onArchive,
  onDelete,
  archiveLabel,
  deleteLabel,
  archiveHint,
  deleteHint,
}: {
  onArchive?: () => void;
  onDelete?: () => void;
  /** Defaults to "Archive" / "Delete". */
  archiveLabel?: string;
  deleteLabel?: string;
  /**
   * The line under each, when the default is not TRUE for this thing: deleting an
   * exercise keeps the sets already logged, and the hint must not say otherwise.
   */
  archiveHint?: string;
  deleteHint?: string;
}) {
  const t = useT();
  const rows: { key: string; label: string; hint: string; red: boolean; onPress: () => void }[] =
    [];
  if (onArchive) {
    rows.push({
      key: 'archive',
      label: archiveLabel ?? t('Archive'),
      hint: archiveHint ?? t('Hide it. History stays.'),
      red: false,
      onPress: onArchive,
    });
  }
  if (onDelete) {
    rows.push({
      key: 'delete',
      label: deleteLabel ?? t('Delete'),
      hint: deleteHint ?? t('Gone, with all its history.'),
      red: true,
      onPress: onDelete,
    });
  }
  if (rows.length === 0) return null;
  return (
    <View>
      <Kicker tone="faint">{t('Danger zone')}</Kicker>
      <View
        style={{
          marginTop: 8,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: dangerTint.edge,
          overflow: 'hidden',
        }}
      >
        {rows.map((row, i) => (
          <Pressable
            key={row.key}
            onPress={() => {
              tap();
              row.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={row.label}
            accessibilityHint={row.hint}
            style={(state) => [
              pressedStyle(state),
              {
                minHeight: 56,
                paddingHorizontal: 16,
                paddingVertical: 10,
                justifyContent: 'center',
                borderTopWidth: i > 0 ? 1 : 0,
                borderTopColor: dangerTint.edge,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ fontSize: 15, fontWeight: '600', color: row.red ? danger : palette.ink }}
            >
              {row.label}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-[2px] text-micro text-ink-faint">
              {row.hint}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
