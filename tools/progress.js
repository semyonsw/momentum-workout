#!/usr/bin/env node
/**
 * A one-line progress bar for tools/release-apk.sh.
 *
 *   progress.js bar <percent> <label>            draw the bar once
 *   <cmd> | progress.js pipe <lo> <hi> <label> <log>
 *
 * WHY IT READS GRADLE'S OWN NUMBER. Gradle already knows how far it is — its
 * rich console draws `<===---> 45% EXECUTING` — but only to a terminal, and the
 * release script sends the build to a log so a failure can be read afterwards.
 * Forced into `--console=rich` and piped here, the output still carries that
 * number; this copies every byte to the log and redraws one bar from the latest
 * percentage, mapped into the slice [lo, hi] of the whole release. Rejected:
 * counting `> Task` lines against the previous build's total, which is a guess
 * that is wrong on the first run and after every dependency change.
 */
const fs = require('fs');

const WIDTH = 30;
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const PERCENT = /(\d{1,3})% (INITIALIZING|CONFIGURING|EXECUTING|WAITING)/g;

function draw(percent, label) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const filled = Math.round((clamped / 100) * WIDTH);
  const bar = '#'.repeat(filled) + '-'.repeat(WIDTH - filled);
  process.stdout.write(`\r\x1b[2K[${bar}] ${String(clamped).padStart(3)}%  ${label}`);
}

function pipe(lo, hi, label, logPath) {
  const log = fs.createWriteStream(logPath, { flags: 'a' });
  let inner = 0;
  let tail = '';
  draw(lo, `${label} (starting)`);
  process.stdin.on('data', (chunk) => {
    log.write(chunk);
    // Keep a short tail so a number split across two chunks is still found.
    const text = (tail + chunk.toString('utf8')).replace(ANSI, ' ');
    tail = text.slice(-40);
    for (const match of text.matchAll(PERCENT)) {
      inner = Math.max(inner, Number(match[1]));
    }
    draw(lo + ((hi - lo) * inner) / 100, `${label} (gradle ${inner}%)`);
  });
  process.stdin.on('end', () => {
    log.end();
    process.stdout.write('\n');
  });
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'bar') {
  draw(Number(args[0]), args.slice(1).join(' '));
  process.stdout.write('\n');
} else if (mode === 'pipe') {
  pipe(Number(args[0]), Number(args[1]), args[2], args[3]);
} else {
  process.stderr.write('usage: progress.js bar <percent> <label> | pipe <lo> <hi> <label> <log>\n');
  process.exit(2);
}
