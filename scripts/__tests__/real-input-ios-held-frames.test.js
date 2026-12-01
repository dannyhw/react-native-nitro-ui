import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  MARKER_STALE_MS,
  heldFramesDir,
  startHeldFrames,
} from '../real-input/ios-held-frames.mjs';

/**
 * The file a check leaves in the recorder's directory while its finger is down. Spelled
 * out rather than imported: it is the name the test inside the simulator writes.
 */
const MARKER = 'hold';

/**
 * A stand-in for `xcrun simctl io <udid> screenshot --type png <file>`: the file such a
 * screenshot writes is the last argument it is given, and every call here logs the
 * arguments it got. `seconds` is how long a capture takes - the real one costs this
 * machine about half a second, so a loop that is only right for a capture that lands at
 * once is not right at all.
 *
 * @param {object} options
 * @param {string} options.log where to append what each call was given
 * @param {number} options.seconds how long one capture takes
 * @returns {string} the shell script to run in its place
 */
function captureScript({ log, seconds }) {
  return [
    '#!/bin/sh',
    `sleep ${seconds.toFixed(2)}`,
    `printf 'xcrun %s\\n' "$*" >> '${log}'`,
    'for part; do :; done',
    `printf 'the bytes a screenshot would hold' > "$part"`,
    '',
  ].join('\n');
}

const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** True once `check` has answered true, false once `within` ms have run out. */
async function waitFor(check, { within = 10_000 } = {}) {
  const deadline = Date.now() + within;
  while (Date.now() < deadline) {
    if (check()) return true;
    await settle(25);
  }
  return check();
}

/** A marker that arrived `ageMs` ago, placed by rename so it is never seen younger. */
function leaveMarker(dir, ageMs) {
  const marker = path.join(dir, MARKER);
  const placed = path.join(dir, `${MARKER}.placed`);
  fs.writeFileSync(placed, 'real-input');
  const when = new Date(Date.now() - ageMs);
  fs.utimesSync(placed, when, when);
  fs.renameSync(placed, marker);
}

let root;
let started = 0;
const udids = [];

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nitro-ui-held-frames-'));
});

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
  for (const udid of udids)
    fs.rmSync(heldFramesDir(udid), { recursive: true, force: true });
});

/**
 * A recorder with its screenshot replaced by a stand-in that reports what it was asked
 * for, on a directory of its own - so nothing here waits on a simulator.
 *
 * @param {object} [options]
 * @param {number} [options.seconds] how long one capture takes
 */
function recorder({ seconds = 0.05 } = {}) {
  const udid = `test-${String(process.pid)}-${String((started += 1))}`;
  const log = path.join(root, `${udid}.log`);
  const command = path.join(root, `${udid}.sh`);
  fs.writeFileSync(command, captureScript({ log, seconds }));
  fs.chmodSync(command, 0o755);

  /** @type {string[]} */
  const lines = [];
  const handle = startHeldFrames({
    udid,
    command,
    log: (line) => lines.push(line),
  });
  udids.push(udid);
  const listed = (wanted) =>
    fs.existsSync(handle.dir)
      ? fs
          .readdirSync(handle.dir)
          .filter((name) => name.startsWith('frame-') && wanted(name))
      : [];

  return {
    ...handle,
    lines,
    /** Every frame the recorder finished writing, by name. */
    frames: () => listed((name) => name.endsWith('.png')),
    /** What each finished capture was given, oldest first. */
    captures: () =>
      fs.existsSync(log)
        ? fs
            .readFileSync(log, 'utf8')
            .split('\n')
            .filter((line) => line !== '')
        : [],
    /** Captures that never became a frame. */
    parts: () => listed((name) => name.endsWith('.part')),
  };
}

describe('startHeldFrames', () => {
  it('takes no frame while no check holds the marker', async () => {
    const held = recorder();
    try {
      expect(
        await waitFor(() => held.captures().length > 0, { within: 700 })
      ).toBe(false);
      expect(held.frames()).toEqual([]);
      expect(held.lines).toEqual([]);
    } finally {
      held.stop();
    }
  });

  it('photographs the screen while a marker stands, and stops when it is lifted', async () => {
    const held = recorder({ seconds: 0.45 });
    try {
      fs.writeFileSync(path.join(held.dir, MARKER), 'real-input');
      // Two finished captures: the first frame is what a check reads, the second is what
      // makes this a rate rather than one lucky screenshot.
      expect(await waitFor(() => held.captures().length >= 2)).toBe(true);
      expect(held.frames().length).toBeGreaterThan(0);
      expect(held.parts()).toEqual([]);
      const asked = held.captures().at(-1);
      expect(asked).toContain(held.dir);
      expect(asked.endsWith('.png.part')).toBe(true);

      fs.rmSync(path.join(held.dir, MARKER));
      // A capture already in flight when the marker goes still lands; none starts after.
      await settle(1_200);
      const lifted = held.captures().length;
      await settle(1_000);
      expect(held.captures()).toHaveLength(lifted);
    } finally {
      held.stop();
    }
  });

  it('drops a marker no test still holds, and answers the next one', async () => {
    const held = recorder();
    try {
      leaveMarker(held.dir, MARKER_STALE_MS + 20_000);
      expect(await waitFor(() => held.lines.length > 0)).toBe(true);
      expect(held.lines.join(' ')).toMatch(
        new RegExp(`older than ${String(MARKER_STALE_MS / 1000)}s`)
      );
      // Abandoned, not answered: no frame was taken for a press no test is holding.
      expect(fs.existsSync(path.join(held.dir, MARKER))).toBe(false);
      expect(held.captures()).toEqual([]);
      expect(held.frames()).toEqual([]);

      fs.writeFileSync(path.join(held.dir, MARKER), 'real-input');
      expect(await waitFor(() => held.captures().length > 0)).toBe(true);
    } finally {
      held.stop();
    }
  });

  it('leaves no directory behind when it is stopped', async () => {
    const held = recorder();
    fs.writeFileSync(path.join(held.dir, MARKER), 'real-input');
    expect(await waitFor(() => held.frames().length > 0)).toBe(true);
    const dir = held.dir;
    held.stop();
    expect(await waitFor(() => !fs.existsSync(dir))).toBe(true);
  });
});
