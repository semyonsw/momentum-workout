/**
 * AiChatScreen — the conversation with the AI coach.
 *
 *   ‹ Back                          (Past chats) (New chat)
 *   Ask the AI coach
 *   Reads your training log on this phone
 *                          [ Summarize my last 4 weeks ]   ← ink bubble
 *   ╭ AI coach ───────────────────────────────╮
 *   │ 15 workouts and 238 sets. Bench press … │
 *   ╰─────────────────────────────────────────╯
 *   Try asking
 *   (Last 4 weeks) (Squat trend) (New routine idea) →
 *   Message the AI coach
 *   [ Ask, or say what to change          ] ( Send )
 *
 * ── 4.1: EVERY CONTROL HAS A WORD ON IT ───────────────────────────────────
 *
 * The header was three icon circles (‹, a clock, a +) and the composer a
 * placeholder with a ➤. Now Back says "Back", the clock and the plus are
 * `Past chats` and `New chat`, the field has a visible label over it, and the
 * arrow is a `Send` pill. Deleting a past chat is a `Delete` pill, not an ✕.
 *
 * ── ONE CHAT, AND IT SAYS WHAT IT READS ────────────────────────────────────
 *
 * The context sent with a question is the training log alone. The kicker names
 * it and the line under it names what is read, so there is never a question
 * about what the assistant can see.
 *
 * ── THE SCREEN IS COMPOSITION ──────────────────────────────────────────────
 *
 * Every decision is elsewhere: what is sent and what the answer means is
 * `state/aiActions.ts` over `lib/ai/`, and how a block is drawn is
 * `components/AiBlocks.tsx`. This file lays them out, keeps the list scrolled to
 * the newest message (see FOLLOWING THE NEWEST MESSAGE — not while a card is
 * being edited), and owns one piece of state — the draft in the composer.
 *
 * A proposal's `Add to routines` goes to the shell rather than straight to the
 * store, because the toast that says what happened — with its Undo — has to be
 * raised by something that outlives this screen. Deleting a past chat raises
 * the same toast (`onToast`): the ✕ acts at once and Undo puts the chat back
 * where it was, messages and suggestions and all (U14).
 *
 * ── A CARD THAT CAN BE DRAGGED ─────────────────────────────────────────────
 *
 * A suggested reorder draws its rows draggable (`AiOrderList`). While one is in
 * the air the thread stops scrolling — the same rule every drag list keeps —
 * and does not jump to the newest message under the finger; at the edges it
 * scrolls for the user (`useDragAutoScroll`).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Animated, ScrollView, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SparkleCircle } from '../components/AiEntryCard';
import { BackPill, HeaderPill } from '../components/ScreenHeader';
import { SmallPill } from '../components/SettingsKit';
import { ErrorAnswer, SummaryCard, TextAnswer, Typing, UserBubble } from '../components/AiBlocks';
import { AiProposalCard } from '../components/AiProposalCard';
import { AiChangesCard } from '../components/AiChangesCard';
import { AiSequenceCard } from '../components/AiSequenceCard';
import { BubblePressable } from '../components/bubbles';
import { Sheet } from '../components/Sheet';
import { GlassSurface, Lamps, type ToastAction } from '../components/glass';
import { Icon } from '../components/Icon';
import { Stagger, pressedStyle } from '../components/motion';
import { useAiPrompts } from '../hooks/useAiPrompts';
import { useDragAutoScroll } from '../hooks/useDragAutoScroll';
import type { DragAutoScroll } from '../hooks/useDragReorder';
import { useFollow, useKeyboardOverlap } from '../hooks/useKeyboard';
import { useLanguage, usePlural, useT } from '../hooks/useT';
import { dayKey, formatShortDay } from '../lib/days';
import type { AiSection } from '../lib/ai/aiSchema';
import { tap } from '../lib/feedback';
import { liftedBottom } from '../lib/keyboard';
import {
  chatContext,
  discardChanges,
  discardProposal,
  discardSequence,
  editChange,
  removeSequenceStep,
  reorderChange,
  sendMessage,
  setSequenceNext,
  type ChangeEdit,
} from '../state/aiActions';
import { useAi, type AiMessage } from '../state/aiStore';
import { PROVIDER_INFO } from '../lib/ai/providers';
import { uiFont, PAGE_TITLE } from '../lib/fonts';
import { chip, field, motion, onFill, palette, radius } from '../theme/tokens';

/** The composer's line, its resting height, and how many lines it shows before it scrolls. */
const COMPOSER_LINE = 22;
const COMPOSER_MIN = 52;
const COMPOSER_MAX_LINES = 4;
/** The composer's foot above the gesture strip — or above the keyboard. */
const COMPOSER_GAP = 12;

const META = {
  /** Spoken as the conversation's name. */
  kicker: 'AI coach · Workout',
  heading: 'Ask the AI coach',
  line: 'Reads your training log on this phone',
  title: 'Ask about your training',
  body: 'Answers come from your own log on this phone. It can also create, edit, rename, duplicate or delete exercises and routines, log your weight, fix a set that was really a warm-up, or show where anything is in the app. Every suggestion is a card you can edit first; nothing changes until you tap Apply. To talk instead of type, tap the mic on your keyboard.',
  label: 'Message the AI coach',
  placeholder: 'Ask, or say what to change',
};

export interface AiChatScreenProps {
  section: AiSection;
  /** A question to ask on arrival — the chip that opened this chat. */
  prompt?: string;
  /** Called once the arrival question has been sent, so it is not sent again. */
  onPromptSent: () => void;
  onBack: () => void;
  onReview: (proposalId: string) => void;
  onAccept: (proposalId: string) => void;
  /** `Apply loop` on a suggested training loop — the shell shows the Undo. */
  onApplySequence: (messageId: string) => void;
  /** `Apply changes` on a suggested settings card — the shell shows the Undo. */
  onApplyChanges: (messageId: string) => void;
  /** The shell's toast, which outlives this screen — the past-chat delete's Undo. */
  onToast: (text: string, action?: ToastAction) => void;
}

export function AiChatScreen({
  section,
  prompt,
  onPromptSent,
  onBack,
  onReview,
  onAccept,
  onApplySequence,
  onApplyChanges,
  onToast,
}: AiChatScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const plural = usePlural();
  const insets = useSafeAreaInsets();
  const meta = META;
  const messages = useAi((s) => s.chats[section]);
  const proposals = useAi((s) => s.proposals);
  const pending = useAi((s) => s.pending[section]);
  const retrying = useAi((s) => s.retrying[section]);
  const company = useAi((s) => PROVIDER_INFO[s.provider].company);
  const prompts = useAiPrompts();
  /* Filled in by the composer, which owns the draft — see `Composer`. */
  const clearDraft = useRef<() => void>(() => undefined);
  const [showingHistory, setShowingHistory] = useState(false);
  const archived = useAi((s) => s.archive[section]);
  const scrollRef = useRef<ScrollView>(null);
  /* A reorder card's row in the air: the thread holds still under it. */
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  draggingRef.current = dragging;
  const dragScroll = useDragAutoScroll(scrollRef);

  /* The arrival question, exactly once. */
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current) return;
    sent.current = true;
    void sendMessage(section, prompt);
    onPromptSent();
  }, [onPromptSent, prompt, section]);

  /* How much is being read, counted once per question rather than per render. */
  const reading = useMemo(() => {
    if (!pending) return '';
    const count = chatContext().count;
    return t('Reading {count} {noun}…', {
      count,
      noun: plural(count, { one: t('workout'), few: 'тренировки', many: t('workouts') }),
    });
  }, [pending, plural, t]);

  const ask = (text: string) => {
    const question = text.trim();
    if (!question || pending) return;
    tap();
    clearDraft.current();
    void sendMessage(section, question);
  };

  /*
   * `+` files the chat in the history and opens an empty one. It used to delete
   * it — with a confirm, for a suggestion not yet added — and a chat now lives on
   * in the history with its suggestion still there to add, so there is nothing
   * left to confirm.
   */
  const startNew = () => useAi.getState().clearChat(section);

  /** What the pinned foot (chips, label, field) measures, so the thread clears it. */
  const [footDrawn, setFootDrawn] = useState(140);

  /*
   * THE KEYBOARD. Android moves nothing for it (`lib/keyboard.ts`), so the
   * composer and its chips ride it themselves: their foot sits COMPOSER_GAP
   * above the gesture strip at rest and the same gap above the keyboard while
   * it is up. A transform rather than `bottom`, so the bar glides with the
   * IME's slide instead of jumping a frame after it; the resting `bottom` is
   * unchanged. The thread's padding grows by the same lift, in layout, so its
   * newest message ends above the raised composer and not under it.
   */
  const overlap = useKeyboardOverlap();
  const restingFoot = liftedBottom(0, insets.bottom, COMPOSER_GAP);
  const composerFoot = liftedBottom(overlap, insets.bottom, COMPOSER_GAP);
  const lift = useFollow(restingFoot - composerFoot);

  /*
   * FOLLOWING THE NEWEST MESSAGE. The thread used to scroll to its end on every
   * content-size change, and a card being edited changes size: Edit, a ✕, a
   * stepped value on a card above the last one threw the user to the bottom
   * mid-edit. Now it follows only from a new turn — a message added, an answer
   * started or finished — until a finger lands on the thread. Every edit starts
   * with that touch, so a card resizing under it never moves the list, while a
   * new answer's late layout (its text measured a frame after it mounts) still
   * lands in view. Rejected: consuming the follow on the first size change,
   * which stops short when a reply lays out in more than one pass.
   */
  const following = useRef(true);
  useEffect(() => {
    following.current = true;
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages.length, pending]);

  /* The keyboard opening FOR THE COMPOSER is the moment the newest answer must
     be in view. Not for a card's rename sheet, whose field also raises it: the
     chat jumping to its end under that sheet lost the card being edited. */
  const composerFocused = useRef(false);
  useEffect(() => {
    if (overlap > 0 && composerFocused.current) scrollRef.current?.scrollToEnd({ animated: true });
  }, [overlap]);

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <Lamps section={section} />

      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
          <BackPill onPress={onBack} label={t('Back')} />
          <View className="flex-row" style={{ gap: 8 }}>
            {/* Not while an answer is on its way: it would arrive into the new,
                empty chat with no question above it. */}
            {archived.length > 0 && !pending ? (
              <HeaderPill label={t('Past chats')} onPress={() => setShowingHistory(true)} />
            ) : null}
            {messages.length > 0 && !pending ? (
              <HeaderPill
                label={t('New chat')}
                accessibilityLabel={t('Start a new chat')}
                onPress={startNew}
              />
            ) : null}
          </View>
        </View>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{ ...PAGE_TITLE, color: palette.ink, marginTop: 12 }}
        >
          {t(meta.heading)}
        </Text>
        <Text
          numberOfLines={1}
          style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
        >
          {t(meta.line)}
        </Text>
      </View>

      <View ref={dragScroll.viewportRef} collapsable={false} style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEnabled={!dragging}
          onScroll={dragScroll.onScroll}
          scrollEventThrottle={16}
          onTouchStart={() => {
            following.current = false;
          }}
          onContentSizeChange={(width, height) => {
            dragScroll.onContentSizeChange(width, height);
            if (following.current && !draggingRef.current) {
              scrollRef.current?.scrollToEnd({ animated: true });
            }
          }}
          accessibilityLabel={t(meta.kicker)}
          contentContainerStyle={{
            paddingTop: 12,
            paddingBottom: composerFoot + footDrawn + 16,
            paddingHorizontal: 20,
            gap: 12,
          }}
        >
          {messages.length === 0 && !pending ? (
            <EmptyChat
              title={t(meta.title)}
              body={t(meta.body)}
              prompts={prompts.map((p) => ({ key: p.key, label: p.label, hint: p.hint }))}
              onAsk={ask}
            />
          ) : null}

          {messages.map((message, index) => (
            <Stagger key={message.id} duration={motion.enter}>
              <Message
                message={message}
                proposals={proposals}
                // Only the LAST error retries: an older one's question has later
                // turns after it, and its answer would land at the bottom with no
                // question beside it.
                onRetry={
                  index === messages.length - 1
                    ? (m) => void sendMessage(section, m.retry, m.id)
                    : undefined
                }
                onReview={onReview}
                onAccept={onAccept}
                onApplySequence={() => onApplySequence(message.id)}
                onDiscardSequence={() => discardSequence(section, message.id)}
                onApplyChanges={() => onApplyChanges(message.id)}
                onDiscardChanges={() => discardChanges(section, message.id)}
                onReorder={(changeIndex, order) =>
                  reorderChange(section, message.id, changeIndex, order)
                }
                onEditChange={(at, edit) => editChange(section, message.id, at, edit)}
                onRemoveStep={(at) => removeSequenceStep(section, message.id, at)}
                onSetNextStep={(at) => setSequenceNext(section, message.id, at)}
                onDragging={setDragging}
                autoScroll={dragScroll.autoScroll}
              />
            </Stagger>
          ))}

          {pending ? (
            <Typing
              caption={retrying ? t('{company} is busy — asking again…', { company }) : reading}
            />
          ) : null}
        </ScrollView>
      </View>

      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: restingFoot,
          paddingHorizontal: 20,
          paddingTop: 10,
          backgroundColor: palette.bg,
          transform: [{ translateY: lift }],
        }}
        onLayout={(e) => setFootDrawn(Math.round(e.nativeEvent.layout.height))}
        pointerEvents="box-none"
      >
        {messages.length > 0 ? (
          <>
            <Text
              style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted, marginBottom: 8 }}
            >
              {t('Try asking')}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
            >
              {prompts.map((p) => (
                <BubblePressable
                  key={p.key}
                  onPress={() => ask(p.label)}
                  radius="pill"
                  accessibilityRole="button"
                  accessibilityLabel={p.label}
                  style={(state) => [
                    pressedStyle(state),
                    {
                      height: 44,
                      justifyContent: 'center',
                      paddingHorizontal: 16,
                      borderRadius: radius.pill,
                      backgroundColor: chip,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{ ...uiFont(500), fontSize: 14, color: palette.ink }}
                  >
                    {p.chip}
                  </Text>
                </BubblePressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        <Composer
          label={t(meta.label)}
          placeholder={t(meta.placeholder)}
          pending={pending}
          onAsk={ask}
          clearRef={clearDraft}
          focusedRef={composerFocused}
        />
      </Animated.View>

      {showingHistory ? (
        <Sheet title={t('Past chats')} onDismiss={() => setShowingHistory(false)}>
          {archived.length === 0 ? (
            <Text className="text-body text-ink-muted">{t('No past chats yet.')}</Text>
          ) : null}
          {archived.map((chat, index) => (
            <View
              key={chat.id}
              className={`flex-row items-center ${index > 0 ? 'border-t border-t-hairline' : ''}`}
              style={{ minHeight: 60 }}
            >
              <BubblePressable
                onPress={() => {
                  useAi.getState().openArchived(section, chat.id);
                  setShowingHistory(false);
                }}
                radius={radius.row}
                accessibilityRole="button"
                accessibilityLabel={chat.title}
                style={(state) => [pressedStyle(state), { flex: 1, paddingVertical: 10 }]}
              >
                <Text numberOfLines={1} className="text-body text-ink">
                  {chat.title}
                </Text>
                <Text className="mt-[2px] text-label text-ink-faint">
                  {`${formatShortDay(dayKey(chat.updatedAt), lang)} · ${t('{count} messages', {
                    count: chat.messages.length,
                  })}`}
                </Text>
              </BubblePressable>
              <SmallPill
                label={t('Delete')}
                accessibilityLabel={t('Delete chat')}
                onPress={() => {
                  // One tap, and the Undo puts it back exactly (U14) — see
                  // `lib/ai/chatArchive.ts` for why not a confirm.
                  const deleted = useAi.getState().deleteArchived(section, chat.id);
                  if (!deleted) return;
                  onToast(t('Chat deleted'), {
                    label: t('Undo'),
                    onPress: () => useAi.getState().restoreArchived(deleted),
                  });
                }}
              />
            </View>
          ))}
          <Text className="mt-md text-label text-ink-faint">
            {t(
              'Past chats are kept on this phone and in your backups. Opening one puts the chat you have open now into this list.',
            )}
          </Text>
        </Sheet>
      ) : null}
    </View>
  );
}

function Message({
  message,
  proposals,
  onRetry,
  onReview,
  onAccept,
  onApplySequence,
  onDiscardSequence,
  onApplyChanges,
  onDiscardChanges,
  onReorder,
  onEditChange,
  onRemoveStep,
  onSetNextStep,
  onDragging,
  autoScroll,
}: {
  message: AiMessage;
  proposals: ReturnType<typeof useAi.getState>['proposals'];
  onRetry?: (message: Extract<AiMessage, { role: 'error' }>) => void;
  onReview: (proposalId: string) => void;
  onAccept: (proposalId: string) => void;
  onApplySequence: () => void;
  onDiscardSequence: () => void;
  onApplyChanges: () => void;
  onDiscardChanges: () => void;
  onReorder: (changeIndex: number, order: string[]) => void;
  onEditChange: (at: number, edit: ChangeEdit) => void;
  onRemoveStep: (at: number) => void;
  onSetNextStep: (at: number) => void;
  onDragging: (dragging: boolean) => void;
  autoScroll: DragAutoScroll;
}) {
  if (message.role === 'user') return <UserBubble text={message.text} />;
  if (message.role === 'error') {
    return (
      <ErrorAnswer
        text={message.text}
        onRetry={message.retry && onRetry ? () => onRetry(message) : undefined}
      />
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {message.blocks.map((block, index) => {
        if (block.type === 'text') return <TextAnswer key={index} text={block.text} />;
        if (block.type === 'summary') return <SummaryCard key={index} block={block} />;
        if (block.type === 'sequence') {
          return (
            <AiSequenceCard
              key={index}
              block={block}
              onApply={onApplySequence}
              onDiscard={onDiscardSequence}
              onRemoveStep={onRemoveStep}
              onSetNext={onSetNextStep}
            />
          );
        }
        if (block.type === 'changes') {
          return (
            <AiChangesCard
              key={index}
              block={block}
              onApply={onApplyChanges}
              onDiscard={onDiscardChanges}
              onReorder={onReorder}
              onEdit={onEditChange}
              onDragging={onDragging}
              autoScroll={autoScroll}
            />
          );
        }
        const stored = proposals[block.proposalId];
        if (!stored) return null;
        return (
          <AiProposalCard
            key={block.proposalId}
            stored={stored}
            onReview={() => onReview(block.proposalId)}
            onAccept={() => onAccept(block.proposalId)}
            onDiscard={() => discardProposal(block.proposalId)}
          />
        );
      })}
    </View>
  );
}

function EmptyChat({
  title,
  body,
  prompts,
  onAsk,
}: {
  title: string;
  body: string;
  prompts: { key: string; label: string; hint: string }[];
  onAsk: (text: string) => void;
}) {
  return (
    <View className="pt-xl">
      <SparkleCircle size={56} />
      <Text
        style={{ fontSize: 30, lineHeight: 34, letterSpacing: -0.9 }}
        className="mt-lg font-semibold text-ink"
      >
        {title}
      </Text>
      <Text className="mt-sm text-body text-ink-muted">{body}</Text>
      <View className="mt-xl" style={{ gap: 8 }}>
        {prompts.map((prompt) => (
          <GlassSurface key={prompt.key} tier="card" radius={radius.row} shadow="e1" flat>
            <BubblePressable
              onPress={() => onAsk(prompt.label)}
              radius={radius.row}
              accessibilityRole="button"
              accessibilityLabel={prompt.label}
              style={(state) => [
                pressedStyle(state),
                { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
              ]}
            >
              <Text numberOfLines={1} className="flex-1 text-body text-ink">
                {prompt.label}
              </Text>
              <Text className="mx-sm text-label text-ink-faint">{prompt.hint}</Text>
              <Icon name="chevron-right" size={16} color={palette.greenBright} />
            </BubblePressable>
          </GlassSurface>
        ))}
      </View>
    </View>
  );
}

/**
 * The labelled field and `Send`, and the one piece of state that changes on
 * every keystroke.
 *
 * Its own component so that typing re-renders the composer and nothing else:
 * with the draft in the screen, every character re-rendered the whole
 * conversation. `clearRef` is how the screen empties it when a chip asks.
 *
 * ── IT GROWS TO FOUR LINES, AND RETURN IS A NEW LINE (U26) ────────────────
 *
 * A question about a training block is often two sentences. The field grows
 * 1 → 4 lines and then scrolls inside itself; `Send` stays at its foot, where
 * the thumb already is. Return inserts a line break: a multi-line field whose
 * return sends cannot hold a second line, and `Send` is right there.
 */
function Composer({
  label,
  placeholder,
  pending,
  onAsk,
  clearRef,
  focusedRef,
}: {
  label: string;
  placeholder: string;
  pending: boolean;
  onAsk: (text: string) => void;
  clearRef: MutableRefObject<() => void>;
  /** Whether the field has focus — so the screen knows whose keyboard opened. */
  focusedRef: MutableRefObject<boolean>;
}) {
  const t = useT();
  const [draft, setDraft] = useState('');
  const clear = useCallback(() => setDraft(''), []);
  clearRef.current = clear;
  const live = draft.trim() !== '' && !pending;
  /* One 22 line centred in a 52 field; four of them at most. */
  const padY = (COMPOSER_MIN - COMPOSER_LINE) / 2;
  return (
    <View>
      <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted, marginBottom: 6 }}>
        {label}
      </Text>
      <View className="flex-row items-end" style={{ gap: 8 }}>
        {/*
          No keyboard padding on the field: the screen lifts the whole foot
          above the keyboard (see THE KEYBOARD in `AiChatScreen`).
        */}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={palette.inkFaint}
          multiline
          scrollEnabled
          onFocus={() => {
            focusedRef.current = true;
          }}
          onBlur={() => {
            focusedRef.current = false;
          }}
          accessibilityLabel={label}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: COMPOSER_MIN,
            ...uiFont(400),
            fontSize: 15,
            lineHeight: COMPOSER_LINE,
            color: palette.ink,
            paddingHorizontal: 16,
            paddingTop: padY,
            paddingBottom: padY,
            borderRadius: radius.row,
            borderWidth: 1,
            borderColor: palette.hairline,
            backgroundColor: field,
            // Grows with its text to four lines, then scrolls inside.
            maxHeight: COMPOSER_LINE * COMPOSER_MAX_LINES + padY * 2,
            textAlignVertical: 'top',
          }}
        />
        <BubblePressable
          onPress={() => onAsk(draft)}
          disabled={!live}
          radius="pill"
          accessibilityRole="button"
          accessibilityLabel={t('Send')}
          accessibilityState={{ disabled: !live }}
          style={(state) => [
            pressedStyle(state),
            {
              height: COMPOSER_MIN,
              paddingHorizontal: 18,
              borderRadius: radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: live ? palette.ink : chip,
            },
          ]}
        >
          <Text style={{ ...uiFont(700), fontSize: 15, color: live ? onFill : palette.inkMuted }}>
            {t('Send')}
          </Text>
        </BubblePressable>
      </View>
    </View>
  );
}
