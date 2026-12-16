import { afterEach, describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS, useSettings } from './settingsStore';

/**
 * `Reset every setting`: every duration, switch and target goes back; the
 * language, the bodyweight and the backup folder — not settings in the
 * sense the button means — stay exactly as they were.
 */

afterEach(() => {
  useSettings.getState().importSettings(DEFAULT_SETTINGS);
});

describe('the reset', () => {
  it('puts the durations back, leaves the app in English, and keeps the bodyweight', () => {
    const s = useSettings.getState();
    s.setNumber('restSecondsBetweenSets', 60);
    useSettings.setState({ language: 'ru' as unknown as 'en' }); // a stale 4.0 value
    s.setBodyweightKg(80);
    s.setAutoBackupFolder('content://tree/Download');

    useSettings.getState().resetToDefaults();
    const after = useSettings.getState();
    expect(after.restSecondsBetweenSets).toBe(DEFAULT_SETTINGS.restSecondsBetweenSets);
    expect(after.language).toBe('en');
    expect(after.bodyweightKg).toBe(80);
    expect(after.autoBackupFolderUri).toBe('content://tree/Download');
  });
});
