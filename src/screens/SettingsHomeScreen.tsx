/**
 * SettingsHomeScreen — every setting in the app, on one pushed page (4.1).
 *
 *   ‹ Back
 *   Settings                      Changes save as you go.
 *   Training                  units · rests · weekly goals · ladder
 *   Timers and sound          timer step · get ready · beeps · switches
 *   Bodyweight and reminders  the number · its log · weigh-in reminder
 *   Data and backup           last backup · automatic · save · restore
 *   AI coach                  settings · ask · weekly review
 *   About                     the version
 *   Start over                delete all history · reset settings
 *
 * ── PUSHED FROM HOME, NOT A TAB (4.1) ─────────────────────────────────────
 *
 * Until 4.0 Settings was the fourth nav item. 4.1's nav is three items, and a
 * page opened a few times a month does not earn a slot beside the ones opened
 * every session, so it is pushed from the `Settings` pill in the Workout
 * screen's header and starts with the same labelled `‹ Back` as every other
 * pushed screen (`ScreenHeader`).
 *
 * ── ONE PAGE, IN SECTIONS ─────────────────────────────────────────────────
 *
 * One scroll with a heading per section, what shapes a workout first and what
 * you touch once last. The three training sections are
 * `components/TrainingSettings.tsx`; the data, the AI coach and the two
 * irreversible actions are here. Numbers are rows that open a sheet with worded
 * buttons, switches say On or Off (`components/SettingsKit.tsx`). Rejected:
 * collapsible sections (a setting behind a section you must open is an extra
 * tap) and a search box (thirty rows do not need one).
 *
 * ── ONE OF EACH, FOR THE DATA ─────────────────────────────────────────────
 *
 * One file holds the log and the settings. `Save a backup file` writes it,
 * `Restore from a backup file` reads it back, and `Reset settings` puts the
 * preferences back WITHOUT touching a logged row. The automatic backup sits
 * above them because it is what makes remembering to save optional, and its
 * age is the first thing in the section. The two irreversible actions are
 * labelled danger pills under `Start over`, and each asks in the danger sheet
 * first; what each does is said ONCE, in the sheet it opens.
 *
 * English only since 4.1: there is no Language section.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmSheet } from '../components/ConfirmSheet';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  BodyweightSection,
  TimersSoundSection,
  TrainingSection,
} from '../components/TrainingSettings';
import { ListRow, SettingRow } from '../components/primitives';
import {
  GUTTER,
  Note,
  OnOffRow,
  PagePill,
  RowDivider,
  SectionHeading,
  SettingsCard,
} from '../components/SettingsKit';
import { Lamps } from '../components/glass';
import { useAi } from '../state/aiStore';
import { PROVIDER_INFO } from '../lib/ai/providers';
import { requestBackup, runBackupNow, type BackupRun } from '../hooks/useAutoBackup';
import { describeBackupAge, failureNeedsFolder } from '../lib/autoBackup';
import {
  countPayload,
  describeCounts,
  parseBackup,
  type BackupCounts,
  type BackupEnvelope,
} from '../lib/backup';
import {
  describeError,
  folderLabel,
  pickFolder,
  pickJsonFile,
  readTextFile,
} from '../lib/backupFile';
import { useLanguage, useT } from '../hooks/useT';
import { commit, tap } from '../lib/feedback';
import { uiFont } from '../lib/fonts';
import { versionLine } from '../lib/settingsDisplay';
import { applyBackup, currentSnapshot, restorableCounts } from '../state/dataTransfer';
import { SuccessPopup } from '../components/SuccessPopup';
import { useSettings } from '../state/settingsStore';
import { useWorkoutHistory } from '../state/workoutHistoryStore';
import { palette, radius, success } from '../theme/tokens';
import appConfig from '../../app.json';

/** A file that has been read and understood, waiting for a yes. */
interface PendingImport {
  file: string;
  envelope: BackupEnvelope;
  counts: BackupCounts;
}

/** The one line under the rows. `quiet` is "nothing happened", not an alarm. */
interface Status {
  tone: 'ok' | 'quiet';
  text: string;
}

/**
 * What is on this phone right now, counted the same way a file is. Read when it
 * is needed rather than subscribed to: it is only used inside a sentence about
 * something the user just did.
 */
function onThisPhone(): BackupCounts {
  return countPayload(currentSnapshot());
}

/** What a backup holds, said under the backup rows. */
const BACKUP_HOLDS =
  'A backup is plain JSON, so you can read it, keep it anywhere, and move it to another phone. It holds your training and every setting.';

/** What `Weekly review` asks the AI coach. */
const WEEKLY_REVIEW_PROMPT =
  'Review my last week: what went well, what fell behind, and what should I change?';

interface SettingsHomeScreenProps {
  /** `‹ Back` — Settings is pushed from the Workout screen's header. */
  onBack: () => void;
  /** `AI coach settings` — the key, the model, the test. */
  onOpenAiSettings: () => void;
  /**
   * `Ask the AI coach` and `Weekly review`: the chat, with an optional
   * question to ask on arrival (the shell's `openAi`, which goes to AI coach
   * settings first when no key works). Without it those two rows are hidden.
   */
  onOpenAi?: (prompt?: string) => void;
  /** The Bodyweight screen, from `Bodyweight log`. */
  onOpenBody: () => void;
}

export function SettingsHomeScreen({
  onBack,
  onOpenAiSettings,
  onOpenAi,
  onOpenBody,
}: SettingsHomeScreenProps) {
  const settings = useSettings();
  const t = useT();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const aiStatus = useAi((s) => s.status);
  const aiProvider = useAi((s) => s.provider);
  const clearHistory = useWorkoutHistory((s) => s.clearHistory);
  const workouts = useWorkoutHistory((s) => s.workouts);
  const workoutCount = workouts.length;
  /*
   * Counted from the DATABASE rather than from the array above — the whole point
   * is to be able to disagree with it. Once per change of the log, not once per
   * render: this root is pre-built while idle and re-renders with every
   * setting, and a write to the table is always a write to `workouts` too.
   */
  const countOnDisk = useWorkoutHistory((s) => s.countOnDisk);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `workouts` is the signal to recount
  const onDisk = useMemo(() => countOnDisk(), [countOnDisk, workouts]);
  const [confirmingHistory, setConfirmingHistory] = useState(false);

  const [status, setStatus] = useState<Status | null>(null);
  /**
   * The same news as `status`, in the middle of the screen for three seconds.
   * The status line sits at the foot of the scroll, under the reset box, and an
   * export that landed while the button's owner was looking at the top of the
   * screen was an export they did again. See `components/SuccessPopup.tsx`.
   */
  const [popup, setPopup] = useState<{ title: string; detail: string } | null>(null);
  const succeed = (title: string, text: string) => {
    setStatus({ tone: 'ok', text });
    setPopup({ title, detail: text });
  };
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  /** A picker is open or a file is being read. Stops a second tap racing it. */
  const [busy, setBusy] = useState(false);

  /**
   * EXPORT and `Back up now` — the same write, into the folder granted ONCE.
   *
   * Both used to be different: the export opened the folder picker on every tap
   * and wrote a new timestamped file each time. Now there is one backup file
   * (`momentum-backup-<day>.json`, `lib/autoBackup.ts`) and one place it goes, so
   * both buttons write that file straight away through `runBackupNow`, the path
   * the automatic backup uses.
   *
   * THE PICKER OPENS ONLY WHEN IT CAN FIX SOMETHING: no folder has been granted
   * yet, or Android says the grant is gone (`failureNeedsFolder`). A launch still
   * loading its data, or a history that could not be read, is not fixed by a
   * folder, and asking for one the app already has is the app not paying
   * attention. A folder picked here becomes the automatic backup's folder; the
   * switch is left as the user set it.
   */
  const saveBackup = async (successTitle: string) => {
    if (busy) return;
    tap();
    setBusy(true);
    setStatus(null);
    try {
      let result: BackupRun = await runBackupNow(true);
      let adopted = false;
      if (!result.ok && failureNeedsFolder(result.reason)) {
        const picked = await pickFolder();
        if (!picked) {
          setStatus({
            tone: 'quiet',
            text:
              result.reason === 'access'
                ? t('Could not write to that folder. Pick it again to re-grant access.')
                : t('No folder picked, so nothing was saved.'),
          });
          return;
        }
        adopted = useSettings.getState().autoBackupFolderUri == null;
        useSettings.getState().setAutoBackupFolder(picked);
        result = await runBackupNow(true);
      }
      if (!result.ok) {
        setStatus({ tone: 'quiet', text: describeFailure(result) });
        return;
      }
      commit();
      const automatic = adopted && useSettings.getState().autoBackupEnabled;
      succeed(
        successTitle,
        `${t('Backed up {name} to {folder} — {counts}.', {
          name: result.name,
          folder: folderLabel(result.folderUri, language),
          counts: describeCounts(onThisPhone(), language),
        })}${automatic ? ` ${t('Automatic backups will go to that folder from now on.')}` : ''}`,
      );
    } finally {
      setBusy(false);
    }
  };

  /** A failed run, as the one sentence that says what would fix it. */
  const describeFailure = (result: Extract<BackupRun, { ok: false }>): string => {
    switch (result.reason) {
      case 'not-ready':
        return t('Your data is still loading. Try again in a moment.');
      case 'access':
        return t('Could not write to that folder. Pick it again to re-grant access.');
      case 'no-folder':
        return t('No folder picked, so nothing was saved.');
      default:
        // `unreadable-log` carries its own sentence (`UnreadableLogError`).
        return describeError(result.error, language);
    }
  };

  /**
   * The switch. Turned ON with no folder, it asks for one right then — the single
   * moment the app asks for access, so turning it on is never a promise with
   * nowhere to keep it. Turned on with a folder, it writes soon, so the file
   * exists from that moment rather than from the next change.
   */
  const setAutomatic = async (next: boolean) => {
    tap();
    settings.setAutoBackupEnabled(next);
    if (!next) return;
    if (useSettings.getState().autoBackupFolderUri) {
      requestBackup();
      return;
    }
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const picked = await pickFolder();
      if (!picked) {
        setStatus({ tone: 'quiet', text: t('No folder picked, so nothing was saved.') });
        return;
      }
      useSettings.getState().setAutoBackupFolder(picked);
      requestBackup();
    } finally {
      setBusy(false);
    }
  };

  /**
   * IMPORT — the phone's own file browser, then a question.
   *
   * Reading the file and APPLYING it are deliberately two steps: this is the only
   * irreversible action in the app that isn't a delete, so the sheet gets to state
   * what is in the file and what is on the phone before anything is replaced.
   */
  const importEverything = async () => {
    if (busy) return;
    tap();
    setBusy(true);
    setStatus(null);
    try {
      const file = await pickJsonFile();
      if (!file) {
        setStatus({ tone: 'quiet', text: t('No file picked.') });
        return;
      }
      const result = parseBackup(await readTextFile(file.uri), language);
      if (!result.ok) {
        setStatus({ tone: 'quiet', text: `${file.name}: ${result.error}` });
        return;
      }
      setPending({ file: file.name, envelope: result.envelope, counts: result.counts });
    } catch (error) {
      setStatus({ tone: 'quiet', text: describeError(error, language) });
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    let applied: ReturnType<typeof applyBackup>;
    try {
      applied = applyBackup(pending.envelope);
    } catch (error) {
      // A throw out of a press handler is a crash in a release build; this says
      // what went wrong instead, and the log step runs first so nothing changed.
      setPending(null);
      setStatus({ tone: 'quiet', text: describeError(error, language) });
      return;
    }
    commit();
    setPending(null);
    succeed(
      t('Import successful'),
      // What LANDED, not what the file claimed: rows that fail validation are
      // dropped on the way in, and a restore that reports the file's own numbers
      // is how someone learns not to trust the feature.
      applied.settingsApplied
        ? t('Restored {counts}, and your settings.', { counts: describeCounts(applied, language) })
        : t('Restored {counts}.', { counts: describeCounts(applied, language) }),
    );
  };

  const asking = pending != null || confirmingReset || confirmingHistory;
  const aiLine =
    aiStatus === 'ready'
      ? t('{provider} · connected', { provider: PROVIDER_INFO[aiProvider].title })
      : aiStatus === 'error'
        ? t('Key failed the test')
        : t('Not connected');
  const automaticLine = !settings.autoBackupEnabled
    ? t('Automatic backups are off')
    : settings.autoBackupFolderUri == null
      ? t('Needs a folder')
      : t('After every change · {folder}', {
          folder: folderLabel(settings.autoBackupFolderUri, language),
        });

  return (
    <View className="flex-1 bg-bg">
      <Lamps section="Settings" />
      <View className="flex-1" style={asking ? { opacity: 0.28 } : undefined}>
        <StatusBar style="light" />
        <ScreenHeader
          kicker={t('Settings')}
          subtitle={t('Changes save as you go.')}
          onBack={onBack}
        />

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!asking}
        >
          <TrainingSection />
          <TimersSoundSection />
          <BodyweightSection onOpenBody={onOpenBody} />

          <SectionHeading>{t('Data and backup')}</SectionHeading>
          <SettingsCard>
            {/* THE RECEIPT. How old the last copy is — the one fact anybody
                opens this section to check — in words, because "Never" and
                "Today" are both answers and neither is a number. */}
            <View
              style={{
                margin: 14,
                paddingVertical: 12,
                paddingHorizontal: 14,
                borderRadius: radius.row,
                borderWidth: 1,
                backgroundColor: success.fill,
                borderColor: success.border,
              }}
            >
              <Text style={{ ...uiFont(600), fontSize: 15, lineHeight: 20, color: palette.ink }}>
                {t('Last backup: {age}', {
                  age: describeBackupAge(settings.lastBackupAt, undefined, language),
                })}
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
                {automaticLine}
              </Text>
            </View>
            <RowDivider />
            {/* It cannot be on without a folder: the app's own sandbox dies with
                the app, one of the exact events a backup exists to survive. So
                turning it on with no folder asks for one, right then. */}
            <OnOffRow
              label={t('Back up automatically')}
              hint={t('The day’s file is rewritten after every change.')}
              value={settings.autoBackupEnabled}
              onChange={(next) => void setAutomatic(next)}
            />
            <RowDivider />
            <ListRow
              label={t('Save a backup file')}
              meta={t('Everything, as one file you can keep')}
              onPress={() => void saveBackup(t('Backup saved'))}
            />
            <RowDivider />
            <ListRow
              label={t('Restore from a backup file')}
              meta={t('Replaces all data on this phone')}
              onPress={() => void importEverything()}
            />
            {/* WHAT IS ON DISK, only when it disagrees with what is loaded: a
                failed read leaves the copy empty while the file is untouched,
                and that looks exactly like a year of training deleted. */}
            {onDisk == null || onDisk !== workoutCount ? (
              <>
                <RowDivider />
                <SettingRow
                  label={t('Workouts on disk')}
                  value={
                    onDisk == null
                      ? t('Cannot read the log')
                      : t('{onDisk} on disk · {loaded} loaded', { onDisk, loaded: workoutCount })
                  }
                />
              </>
            ) : null}
          </SettingsCard>
          {status ? (
            <Text
              style={{
                ...uiFont(500),
                fontSize: 13,
                lineHeight: 18,
                marginHorizontal: GUTTER,
                marginTop: 10,
                color: status.tone === 'ok' ? palette.greenBright : palette.inkMuted,
              }}
            >
              {status.text}
            </Text>
          ) : null}
          <Note>
            {`${t(BACKUP_HOLDS)} ${t('Your AI chats and past chats travel with it too; the AI key never does.')}`}
          </Note>

          <SectionHeading>{t('AI coach')}</SectionHeading>
          <SettingsCard>
            <ListRow label={t('AI coach settings')} meta={aiLine} onPress={onOpenAiSettings} />
            {onOpenAi ? (
              <>
                <RowDivider />
                <ListRow
                  label={t('Ask the AI coach')}
                  meta={t('Questions about your training')}
                  onPress={() => onOpenAi()}
                />
                <RowDivider />
                <ListRow
                  label={t('Weekly review')}
                  meta={t('The AI coach looks over your last week')}
                  onPress={() => onOpenAi(t(WEEKLY_REVIEW_PROMPT))}
                />
              </>
            ) : null}
          </SettingsCard>

          <SectionHeading>{t('About')}</SectionHeading>
          <SettingsCard>
            <SettingRow
              label={t('Momentum Workout')}
              value={versionLine(appConfig.expo.version, t)}
            />
          </SettingsCard>

          <SectionHeading>{t('Start over')}</SectionHeading>
          <Note>
            {t('Each asks you to confirm first. Nothing you have logged is touched by a reset.')}
          </Note>
          {workoutCount > 0 ? (
            <PagePill
              variant="danger"
              label={t('Delete all workout history')}
              onPress={() => setConfirmingHistory(true)}
            />
          ) : null}
          <PagePill
            variant="danger"
            label={t('Reset settings')}
            onPress={() => setConfirmingReset(true)}
          />
        </ScrollView>
      </View>

      {pending ? (
        <ConfirmSheet
          tone="danger"
          title={t('Replace everything with this file?')}
          body={[
            t('{file} holds {counts}.', {
              file: pending.file,
              counts: describeCounts(pending.counts, language),
            }),
            t('This phone has {counts}, and all of it goes.', {
              counts: describeCounts(restorableCounts(), language),
            }),
            t('This cannot be undone.'),
          ].join(' ')}
          confirmLabel={t('Import it')}
          cancelLabel={t('Keep what I have')}
          onConfirm={confirmImport}
          onCancel={() => setPending(null)}
        />
      ) : null}

      {confirmingReset ? (
        <ConfirmSheet
          tone="danger"
          title={t('Reset every setting?')}
          body={t(
            'Every duration, switch, target and default in this app goes back to how it shipped. Your exercises, routines, history and bodyweight are untouched.',
          )}
          confirmLabel={t('Reset settings')}
          cancelLabel={t('Keep mine')}
          onConfirm={() => {
            settings.resetToDefaults();
            setConfirmingReset(false);
            setStatus({ tone: 'ok', text: t('Every setting is back to its default.') });
          }}
          onCancel={() => setConfirmingReset(false)}
        />
      ) : null}

      {confirmingHistory ? (
        <ConfirmSheet
          tone="danger"
          title={t('Delete all workout history?')}
          body={t(
            'All {count} finished {workouts} go, and so do the sets in them — which is what the prefills and the records read. This cannot be undone.',
            { count: workoutCount, workouts: workoutCount === 1 ? t('workout') : t('workouts') },
          )}
          confirmLabel={t('Delete everything')}
          cancelLabel={t('Keep my history')}
          onConfirm={() => {
            clearHistory();
            setConfirmingHistory(false);
          }}
          onCancel={() => setConfirmingHistory(false)}
        />
      ) : null}

      {popup ? (
        <SuccessPopup title={popup.title} detail={popup.detail} onDone={() => setPopup(null)} />
      ) : null}
    </View>
  );
}
