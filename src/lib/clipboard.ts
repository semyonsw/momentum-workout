/**
 * The clipboard, for the one field in the app that is pasted rather than typed —
 * a 39-character API key copied out of Google AI Studio — and copied back out
 * again once it is saved (4.1.2: the key is in the keystore and nowhere else, so
 * a user who wanted it for a second phone or a laptop had no way to get it back).
 *
 * Loaded lazily and defensively, like `lib/ai/secureKey.ts`: `expo-clipboard`
 * is a native module, and a build without it must still open the settings
 * screen — it simply has no `Paste` or `Copy` button, which is what
 * `clipboardAvailable` tells the screen. Nothing here throws.
 *
 * Each call takes the module as an optional last argument, defaulting to the
 * real one: `vi.mock` does not reach a lazy `require`, so that is how the tests
 * hand in a clipboard that fails.
 */

export interface ClipboardModule {
  getStringAsync: () => Promise<string>;
  setStringAsync?: (text: string) => Promise<boolean | void>;
}

let cached: ClipboardModule | null | undefined;

function moduleOrNull(): ClipboardModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require('expo-clipboard') as ClipboardModule;
    cached = typeof loaded?.getStringAsync === 'function' ? loaded : null;
  } catch {
    cached = null;
  }
  return cached;
}

export function clipboardAvailable(): boolean {
  return moduleOrNull() != null;
}

/** The clipboard's text, trimmed, or null when there is none or it cannot be read. */
export async function readClipboard(
  clipboard: ClipboardModule | null = moduleOrNull(),
): Promise<string | null> {
  if (!clipboard) return null;
  try {
    const text = ((await clipboard.getStringAsync()) ?? '').trim();
    return text === '' ? null : text;
  } catch {
    return null;
  }
}

/**
 * Puts `text` on the clipboard. True when it got there.
 *
 * `setStringAsync` resolves `true` on web and nothing at all on Android and iOS,
 * so only an explicit `false` or a throw counts as a failure — reading "no
 * answer" as "no copy" would show `Couldn't copy` on every phone.
 */
export async function writeClipboard(
  text: string,
  clipboard: ClipboardModule | null = moduleOrNull(),
): Promise<boolean> {
  if (!clipboard || typeof clipboard.setStringAsync !== 'function' || text === '') return false;
  try {
    return (await clipboard.setStringAsync(text)) !== false;
  } catch {
    return false;
  }
}

export type CopyOutcome = 'copied' | 'unreadable' | 'failed';

/**
 * Copies a value that has to be FETCHED first — the saved key, out of the
 * keystore, at the moment of the tap rather than from a screen's state — and
 * says which half went wrong, because the two need different words: an
 * `unreadable` key means "paste it again", a `failed` copy means the clipboard
 * said no and the key is fine.
 */
export async function copyStored(
  load: () => Promise<string | null>,
  write: (text: string) => Promise<boolean> = writeClipboard,
): Promise<CopyOutcome> {
  let value: string | null;
  try {
    value = await load();
  } catch {
    value = null;
  }
  const trimmed = value?.trim() ?? '';
  if (trimmed === '') return 'unreadable';
  return (await write(trimmed)) ? 'copied' : 'failed';
}
