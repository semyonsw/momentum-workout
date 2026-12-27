/**
 * AiSettingsScreen — `Settings → AI coach settings`: the key, the model, the test.
 *
 *   ‹ Back
 *   AI coach                    Uses Google Gemini with your own key
 *   [ Connected and working · model · tested 18:44 · 0.8 s  (Disconnect) ]
 *   Google AI API key
 *   [ ••••••••••••••••••••                         Show ]
 *   ( Paste )  ( Clear key )
 *   Model
 *   [ gemini-…   Fast · recommended          ✓ Selected ]
 *   [ gemini-…-pro                                     ]
 *   What the AI coach can see
 *   [        Test & connect        ]   ← pinned, the one primary
 *
 * 4.1: every control is worded — the key's ✕ is `Clear key`, the key is
 * masked with a `Show` / `Hide` text button, the model is a visible list with
 * a ✓ on the chosen one instead of a sheet behind a ⌄, and the test is the
 * screen's pinned primary rather than a floating pill.
 *
 * ── THE KEY IS TESTED BEFORE IT IS KEPT ────────────────────────────────────
 *
 * What is typed lives in this screen's own state and nowhere else until the
 * test passes; only then does `aiActions.testKey` put it in the keystore. So a
 * mistyped key is never stored, never half-connected, and never in any store a
 * backup could read — and on a failed test the field still holds what was typed,
 * with Google's own reason under it, so fixing one character is one character.
 *
 * ── REACHED FROM THE CHAT, IT GOES BACK TO THE CHAT ────────────────────────
 *
 * Tapping the sparkle on the Workout screen without a key lands here with a
 * line saying what the key is for, and the ready screen's button opens the
 * chat, asking the chip's question if a chip was what was tapped. Connecting a
 * key is a detour on the way to a question, not a destination. Reached from
 * Settings instead, the button opens the same chat.
 *
 * ── THE SAVED KEY CAN BE COPIED BACK OUT (4.1.2) ──────────────────────────
 *
 * The connected card shows the key in use, masked, with a `Copy` beside it. The
 * keystore is the only place the key lives once it passes, so without this the
 * way to use the same key on a second phone was to go back to AI Studio and make
 * another one. Copy reads the keystore at the moment of the tap (`copyStored`)
 * rather than holding the key in this screen's state — the masked line is all
 * the screen keeps — and an unreadable key or a refusing clipboard says so in
 * words instead of copying nothing in silence. `Paste` on an empty clipboard
 * says so too; it used to be a button that did nothing.
 *
 * Only Google is live, so there is no provider row. It used to draw OpenAI and
 * Claude beside Gemini, disabled, marked `soon`: a control with one live option is
 * a label, and two greyed-out promises are clutter on the one screen a first-time
 * user must get through. The key's help line already names Google AI Studio. If a
 * second provider ships, the row comes back with two real choices in it.
 */

import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { AiTestOverlay } from '../components/AiTestOverlay';
import { BubblePressable } from '../components/bubbles';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Lamps } from '../components/glass';
import { Icon } from '../components/Icon';
import { pressedStyle } from '../components/motion';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  GUTTER,
  Note,
  PinnedCta,
  SectionHeading,
  SmallPill,
  usePinnedCtaClearance,
} from '../components/SettingsKit';
import { useLanguage, useT } from '../hooks/useT';
import { DEFAULT_MODEL, checkKeyShape, maskKey } from '../lib/ai/gemini';
import { getKey } from '../lib/ai/secureKey';
import type { AiSection } from '../lib/ai/aiSchema';
import { clipboardAvailable, copyStored, readClipboard, writeClipboard } from '../lib/clipboard';
import { formatClockTime } from '../lib/days';
import { tap } from '../lib/feedback';
import { disconnect, listModels, testKey } from '../state/aiActions';
import { useAi } from '../state/aiStore';
import { uiFont } from '../lib/fonts';
import { card, danger, field, glass, palette, radius, success } from '../theme/tokens';

/** How long the testing overlay stays up at the least, so its steps can be read. */
const MIN_TEST_MS = 2500;
/** The pause on the last ✓ before the ready screen replaces it. */
const SETTLE_MS = 450;
/** How long `Copied` stays on the button before it says `Copy` again. */
const COPIED_MS = 1800;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What the assistant is told it may read, said to the user in the same terms. */
const READS =
  'Only your training — workouts, routines, exercises and the answers after a workout — summarised on the phone first. Nothing is changed until you press Add or Apply.';

export interface AiSettingsScreenProps {
  /** The chat whose sparkle or chip brought the user here, if one did. */
  from?: AiSection;
  onBack: () => void;
  /** The ready screen's button: the chat, and the question, if any. */
  onOpenChat: (section: AiSection) => void;
}

export function AiSettingsScreen({ from, onBack, onOpenChat }: AiSettingsScreenProps) {
  const t = useT();
  const lang = useLanguage();
  const status = useAi((s) => s.status);
  const model = useAi((s) => s.model);
  const lastError = useAi((s) => s.lastError);
  const lastTestedAt = useAi((s) => s.lastTestedAt);
  const latencyMs = useAi((s) => s.latencyMs);
  const ready = status === 'ready';

  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState<string | null>(status === 'error' ? lastError : null);
  const [phase, setPhase] = useState<'form' | 'testing' | 'ready'>('form');
  const [step, setStep] = useState(0);
  const [tested, setTested] = useState<{ masked: string; latencyMs: number | null }>({
    masked: '',
    latencyMs: null,
  });
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [models, setModels] = useState<string[] | null>(null);
  const [showingKey, setShowingKey] = useState(false);
  const canPaste = clipboardAvailable();
  const ctaClearance = usePinnedCtaClearance();
  /** The key in use, MASKED, for the connected card — the key itself is never kept here. */
  const [savedMasked, setSavedMasked] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'unreadable' | 'failed'>('idle');
  const [pasteEmpty, setPasteEmpty] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* Set synchronously on the first tap: `phase` only changes after the keystore
     read, so two quick taps on `Test again` used to start two tests. */
  const running = useRef(false);

  /* The test outlives nothing: leaving mid-test must not set state on a dead screen. */
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  /* Re-read whenever the connection changes: a new key passing replaces the
     masked one, a disconnect clears it. */
  useEffect(() => {
    if (!ready) {
      setSavedMasked(null);
      setCopyState('idle');
      return;
    }
    let current = true;
    void getKey()
      .catch(() => null)
      .then((key) => {
        if (current) setSavedMasked(key ? maskKey(key) : null);
      });
    return () => {
      current = false;
    };
  }, [ready, lastTestedAt]);

  /* Which models this key can use, asked once the key works — the list is on the page now. */
  useEffect(() => {
    if (!ready || models != null) return;
    void listModels().then((found) => {
      if (alive.current) setModels(found);
    });
  }, [models, ready]);

  const typed = keyInput.trim();
  const canTest = typed !== '' || ready;

  async function runTest() {
    if (phase !== 'form' || running.current) return;
    running.current = true;
    try {
      await testOnce();
    } finally {
      running.current = false;
    }
  }

  async function testOnce() {
    const key = typed !== '' ? typed : ready ? await getKey().catch(() => null) : null;
    if (!key) {
      // `Test again` with a key the keystore will not give back: say so, rather
      // than a button that does nothing.
      if (typed === '' && ready && alive.current) {
        setError(t('The saved key could not be read. Paste it again to reconnect.'));
      }
      return;
    }
    // A key of the wrong shape never reaches Google, or the overlay.
    const shape = checkKeyShape(key, lang);
    if (shape) {
      setError(shape);
      return;
    }
    tap();
    setError(null);
    setStep(0);
    setTested({ masked: maskKey(key), latencyMs: null });
    setPhase('testing');
    /*
     * What to fall back to when the test fails for a reason that is not the
     * stored key's fault. A NEW key that fails was never stored (`testKey` only
     * stores a pass), so the old one still works; and "offline" says nothing
     * about any key. Turning a working connection off for either would make every
     * chat say "connect a key first" to somebody whose key is fine.
     */
    const wasReady = useAi.getState().status === 'ready';
    const typedNew = typed !== '';
    const verdict = (failed: { error: string; transient?: boolean }) => {
      // Back to exactly what it was — the last verified test still stands.
      if (wasReady && (typedNew || failed.transient)) useAi.setState({ status: 'ready' });
      else useAi.getState().markError(failed.error);
    };
    useAi.getState().markTesting();

    const started = Date.now();
    const result = await testKey(key, (done) => {
      if (alive.current) setStep(done);
    });
    const left = MIN_TEST_MS - (Date.now() - started);
    if (left > 0) await sleep(left);
    if (!alive.current) {
      // Gone mid-test: record the verdict, show nothing.
      if (result.ok) useAi.getState().markReady(result.latencyMs);
      else verdict(result);
      return;
    }

    if (result.ok) {
      setStep(3);
      await sleep(SETTLE_MS);
      useAi.getState().markReady(result.latencyMs);
      if (!alive.current) return;
      setTested({ masked: maskKey(key), latencyMs: result.latencyMs });
      setKeyInput('');
      setPhase('ready');
    } else {
      verdict(result);
      setError(result.error);
      setPhase('form');
    }
  }

  async function paste() {
    const text = await readClipboard();
    if (!alive.current) return;
    if (text) {
      setKeyInput(text);
      setError(null);
      setPasteEmpty(false);
    } else {
      // An empty clipboard used to make `Paste` a button that did nothing.
      setPasteEmpty(true);
    }
  }

  async function copyKey() {
    const outcome = await copyStored(getKey, writeClipboard);
    if (!alive.current) return;
    if (outcome === 'copied') tap();
    setCopyState(outcome);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = null;
    if (outcome === 'copied') {
      copyTimer.current = setTimeout(() => {
        if (alive.current) setCopyState('idle');
      }, COPIED_MS);
    }
  }

  const testedLine = [
    model,
    lastTestedAt
      ? t('tested {time}', {
          time: formatClockTime(
            new Date(lastTestedAt).getHours(),
            new Date(lastTestedAt).getMinutes(),
          ),
        })
      : null,
    latencyMs != null ? t('{s} s', { s: (latencyMs / 1000).toFixed(1) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const wellBorder = error
    ? 'rgba(224,115,95,0.55)'
    : typed !== ''
      ? glass.greenEdge
      : palette.hairline;
  const modelList = (models && models.length > 0 ? models : [model, DEFAULT_MODEL]).filter(
    (id, index, all) => all.indexOf(id) === index,
  );

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <Lamps section="Settings" />
      <ScreenHeader
        kicker={t('AI coach')}
        subtitle={t('Uses Google Gemini with your own key')}
        onBack={onBack}
      />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: ctaClearance }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {from && !ready ? (
          <View
            style={{
              ...BOX,
              marginBottom: 16,
              backgroundColor: card.fill,
              borderColor: card.border,
            }}
          >
            <Text style={{ ...uiFont(500), fontSize: 15, lineHeight: 21, color: palette.ink }}>
              {t('Connect a Google AI key to use AI in your workouts.')}
            </Text>
          </View>
        ) : null}

        {ready ? (
          <View
            style={{
              ...BOX,
              marginBottom: 16,
              gap: 12,
              backgroundColor: success.fill,
              borderColor: success.border,
            }}
          >
            <View>
              <Text style={{ ...uiFont(600), fontSize: 15, color: palette.ink }}>
                {t('Connected and working')}
              </Text>
              <Text
                numberOfLines={2}
                style={{
                  ...uiFont(400),
                  fontSize: 13,
                  lineHeight: 18,
                  color: palette.inkSecondary,
                }}
              >
                {testedLine}
              </Text>
            </View>
            {savedMasked ? (
              <View className="flex-row items-center" style={{ gap: 8 }}>
                <Text
                  numberOfLines={1}
                  accessibilityLabel={t('Key in use: {key}', { key: savedMasked })}
                  style={{ flex: 1, fontFamily: 'monospace', fontSize: 13, color: palette.ink }}
                >
                  {savedMasked}
                </Text>
                {canPaste ? (
                  <BubblePressable
                    onPress={() => void copyKey()}
                    radius="pill"
                    accessibilityRole="button"
                    accessibilityLabel={t('Copy the key')}
                    accessibilityValue={
                      copyState === 'copied' ? { text: t('Copied to the clipboard') } : undefined
                    }
                    style={(state) => [
                      pressedStyle(state),
                      {
                        minHeight: 46,
                        minWidth: 92,
                        paddingHorizontal: 16,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        borderRadius: radius.pill,
                        borderWidth: 1,
                        borderColor: success.border,
                      },
                    ]}
                  >
                    {copyState === 'copied' ? (
                      <Icon name="check" size={14} color={palette.greenBright} />
                    ) : null}
                    <Text style={{ ...uiFont(600), fontSize: 14, color: palette.greenBright }}>
                      {copyState === 'copied' ? t('Copied') : t('Copy')}
                    </Text>
                  </BubblePressable>
                ) : null}
              </View>
            ) : null}
            {copyState === 'unreadable' || copyState === 'failed' ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.ink }}
              >
                {copyState === 'unreadable'
                  ? t('The saved key could not be read. Paste it again to reconnect.')
                  : t('The clipboard did not accept the key. Try again.')}
              </Text>
            ) : null}
            {/* A chip, not coral, like every way into a destructive confirm
                (U19); the coral is on the sheet it opens. */}
            <View style={{ alignSelf: 'flex-start' }}>
              <SmallPill label={t('Disconnect')} onPress={() => setConfirmingDisconnect(true)} />
            </View>
          </View>
        ) : null}

        <View style={{ marginHorizontal: GUTTER, gap: 6 }}>
          <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
            {t('Google AI API key')}
          </Text>
          <View
            style={{
              minHeight: 52,
              borderRadius: radius.row,
              borderWidth: 1,
              borderColor: wellBorder,
              backgroundColor: field,
            }}
            className="flex-row items-center pl-lg pr-xs"
          >
            <TextInput
              value={keyInput}
              onChangeText={(value) => {
                setKeyInput(value);
                setError(null);
                setPasteEmpty(false);
              }}
              placeholder={ready ? t('A new key replaces the one in use') : 'AIza…'}
              placeholderTextColor={palette.inkFaint}
              secureTextEntry={!showingKey}
              autoCorrect={false}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              importantForAutofill="no"
              accessibilityLabel={t('Google AI API key')}
              style={{
                flex: 1,
                fontFamily: 'monospace',
                fontSize: 14,
                color: palette.ink,
                padding: 0,
              }}
            />
            {keyInput !== '' ? (
              <BubblePressable
                onPress={() => setShowingKey(!showingKey)}
                radius={12}
                accessibilityRole="button"
                accessibilityLabel={showingKey ? t('Hide the key') : t('Show the key')}
                style={(state) => [
                  pressedStyle(state),
                  { height: 44, paddingHorizontal: 14, justifyContent: 'center' },
                ]}
              >
                <Text style={{ ...uiFont(600), fontSize: 14, color: palette.greenBright }}>
                  {showingKey ? t('Hide') : t('Show')}
                </Text>
              </BubblePressable>
            ) : null}
          </View>
          {canPaste || keyInput !== '' ? (
            <View className="flex-row" style={{ gap: 8, paddingTop: 4 }}>
              {canPaste ? <SmallPill label={t('Paste')} onPress={() => void paste()} /> : null}
              {keyInput !== '' ? (
                <SmallPill
                  label={t('Clear key')}
                  accessibilityLabel={t('Clear the key')}
                  onPress={() => {
                    setKeyInput('');
                    setError(null);
                    setPasteEmpty(false);
                  }}
                />
              ) : null}
            </View>
          ) : null}

          {pasteEmpty && !error ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.ink }}
            >
              {t('The clipboard is empty. Copy the key in Google AI Studio first.')}
            </Text>
          ) : null}

          {error ? (
            <View className="flex-row" style={{ marginTop: 4 }}>
              <View style={{ marginTop: 2 }}>
                <Icon name="x" size={14} color={danger} />
              </View>
              <View className="ml-sm flex-1">
                <Text style={{ ...uiFont(600), fontSize: 14, color: palette.ink }}>
                  {t('That key didn’t work.')}
                </Text>
                <Text
                  style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}
                >
                  {error}
                </Text>
              </View>
            </View>
          ) : null}

          <Text style={{ ...uiFont(400), fontSize: 13, lineHeight: 18, color: palette.inkMuted }}>
            {t(
              'Create one in Google AI Studio → Get API key. It is stored on this phone only and sent to nobody but Google.',
            )}
          </Text>
        </View>

        <SectionHeading>{t('Model')}</SectionHeading>
        <View accessibilityRole="radiogroup" style={{ marginHorizontal: GUTTER, gap: 8 }}>
          {modelList.map((id) => {
            const selected = id === model;
            return (
              <BubblePressable
                key={id}
                onPress={() => {
                  tap();
                  useAi.getState().setModel(id);
                }}
                radius={radius.row}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={id}
                style={(state) => [
                  pressedStyle(state),
                  {
                    minHeight: 64,
                    paddingVertical: 10,
                    paddingHorizontal: 16,
                    borderRadius: radius.row,
                    borderWidth: selected ? 1.5 : 1,
                    borderColor: selected ? palette.green : card.border,
                    backgroundColor: card.fill,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: 'monospace', fontSize: 14, color: palette.ink }}
                  >
                    {id}
                  </Text>
                  {id === DEFAULT_MODEL ? (
                    <Text style={{ ...uiFont(400), fontSize: 13, color: palette.inkMuted }}>
                      {t('Fast · recommended')}
                    </Text>
                  ) : null}
                </View>
                {selected ? (
                  <View className="flex-row items-center" style={{ gap: 4 }}>
                    <Icon name="check" size={15} color={palette.greenBright} />
                    <Text style={{ ...uiFont(600), fontSize: 13, color: palette.greenBright }}>
                      {t('Selected')}
                    </Text>
                  </View>
                ) : null}
              </BubblePressable>
            );
          })}
        </View>
        <Note>
          {ready
            ? models == null
              ? t('Asking Google which models this key can use…')
              : t('Changing the model is tested on your next question.')
            : t('Connect a key to see every model it can use.')}
        </Note>

        <SectionHeading>{t('What the AI coach can see')}</SectionHeading>
        <View style={{ ...BOX, backgroundColor: card.fill, borderColor: card.border }}>
          <Text style={{ ...uiFont(400), fontSize: 14, lineHeight: 20, color: palette.ink }}>
            {t(READS)}
          </Text>
          <Text
            style={{
              ...uiFont(400),
              fontSize: 14,
              lineHeight: 20,
              color: palette.inkSecondary,
              marginTop: 10,
            }}
          >
            {t(
              'Never shared: your name, contacts, location or photos. Your questions go straight from this phone to Google.',
            )}
          </Text>
        </View>
      </KeyboardAwareScrollView>

      <PinnedCta
        label={ready && typed === '' ? t('Test again') : t('Test & connect')}
        disabled={!canTest}
        onPress={() => void runTest()}
      />

      {confirmingDisconnect ? (
        <ConfirmSheet
          tone="danger"
          title={t('Disconnect the AI?')}
          body={t(
            'The key is removed from this phone. Your chats stay, and nothing in your log changes.',
          )}
          confirmLabel={t('Disconnect')}
          onConfirm={() => {
            setConfirmingDisconnect(false);
            void disconnect();
          }}
          onCancel={() => setConfirmingDisconnect(false)}
        />
      ) : null}

      {phase !== 'form' ? (
        <AiTestOverlay
          phase={phase}
          step={step}
          maskedKey={tested.masked}
          model={model}
          latencyMs={tested.latencyMs}
          ctaLabel={t('Try it on your workouts')}
          onCta={() => onOpenChat(from ?? 'Workout')}
          onDismiss={() => setPhase('form')}
        />
      ) : null}
    </View>
  );
}

/** A padded card box at the page gutter. */
const BOX = {
  marginHorizontal: GUTTER,
  padding: 16,
  borderRadius: radius.card,
  borderWidth: 1,
} as const;
