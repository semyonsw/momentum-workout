import { describe, expect, it } from 'vitest';

import { copyStored, readClipboard, writeClipboard, type ClipboardModule } from './clipboard';

/** A clipboard that remembers what it was given, answering as a phone does. */
function phone(answer: boolean | void = undefined): ClipboardModule & { held: string } {
  const board = {
    held: '',
    getStringAsync: async () => board.held,
    setStringAsync: async (text: string) => {
      board.held = text;
      return answer;
    },
  };
  return board;
}

describe('writeClipboard', () => {
  it('counts Android’s silent resolve as a copy, not a failure', async () => {
    const board = phone(undefined);
    expect(await writeClipboard('AIzaSyKEY', board)).toBe(true);
    expect(board.held).toBe('AIzaSyKEY');
  });

  it('is false on an explicit false, a throw, a missing module, or a reader-only module', async () => {
    expect(await writeClipboard('x', phone(false))).toBe(false);
    const throwing: ClipboardModule = {
      getStringAsync: async () => '',
      setStringAsync: async () => {
        throw new Error('denied');
      },
    };
    expect(await writeClipboard('x', throwing)).toBe(false);
    expect(await writeClipboard('x', null)).toBe(false);
    expect(await writeClipboard('x', { getStringAsync: async () => '' })).toBe(false);
  });

  it('never puts an empty string on the clipboard', async () => {
    const board = phone();
    board.held = 'kept';
    expect(await writeClipboard('', board)).toBe(false);
    expect(board.held).toBe('kept');
  });

  it('round-trips through readClipboard', async () => {
    const board = phone();
    await writeClipboard('AIzaSyROUND', board);
    expect(await readClipboard(board)).toBe('AIzaSyROUND');
  });
});

describe('readClipboard', () => {
  it('is null for an empty or whitespace clipboard, a throw, or no module', async () => {
    const board = phone();
    board.held = '  \n ';
    expect(await readClipboard(board)).toBeNull();
    expect(
      await readClipboard({
        getStringAsync: async () => {
          throw new Error('denied');
        },
      }),
    ).toBeNull();
    expect(await readClipboard(null)).toBeNull();
  });
});

describe('copyStored', () => {
  it('copies the loaded value, trimmed', async () => {
    const board = phone();
    const outcome = await copyStored(
      async () => '  AIzaSyKEY \n',
      (text) => writeClipboard(text, board),
    );
    expect(outcome).toBe('copied');
    expect(board.held).toBe('AIzaSyKEY');
  });

  it('says unreadable — and writes nothing — when the keystore has no key or throws', async () => {
    const board = phone();
    board.held = 'before';
    const write = (text: string) => writeClipboard(text, board);
    expect(await copyStored(async () => null, write)).toBe('unreadable');
    expect(await copyStored(async () => '   ', write)).toBe('unreadable');
    expect(
      await copyStored(async () => {
        throw new Error('keystore locked');
      }, write),
    ).toBe('unreadable');
    expect(board.held).toBe('before');
  });

  it('says failed when the key was read but the clipboard refused it', async () => {
    expect(
      await copyStored(
        async () => 'AIzaSyKEY',
        async () => false,
      ),
    ).toBe('failed');
  });
});
