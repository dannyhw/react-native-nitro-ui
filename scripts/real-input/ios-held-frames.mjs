/**
 * Frames of a simulator's screen, taken by the machine that drives it.
 *
 * A check that needs a frame from while a finger is down cannot ask XCTest for one.
 * An `XCUIElement` call from a thread other than the test's joins the activity stack
 * of the interaction that is in flight, and when its record outlives the press's own
 * record XCTest raises `Activity cannot be used after its scope has completed`
 * (`-[XCActivityRecord _synchronized_ensureValid]`). So the held frame comes from
 * outside the test process, the way Android's `screencap` frames do
 * (`held-frames.mjs`), and what says when it was taken is the frame file's own
 * modification time - the moment this machine had the bytes - not the moment the
 * check got round to reading them.
 *
 * The channel is a directory, because a process inside the simulator sees this
 * machine's `/tmp`. A check that is about to hold leaves a `hold` marker here and
 * removes it when the finger comes up; while a marker stands, every screenshot this
 * machine can take is written here as `frame-<epoch ms>.png`, each renamed into place
 * so a reader never sees half a PNG. A frame leaves with the `FRAME_TTL_MS` prune or
 * when the recorder stops, and a marker older than `MARKER_STALE_MS` is taken for one
 * whose test is gone, so neither outlives the check that made it.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

/** The name the test runner is given this directory under. */
export const HELD_FRAMES_DIR_ENV = 'TEST_RUNNER_NITRO_UI_HELD_FRAMES_DIR';

/** How long a frame stays where a check can still find it. */
const FRAME_TTL_MS = 8_000;

/** The file a check leaves in the directory while its finger is down. */
const MARKER = 'hold';

/** How often to look for a marker while nothing is held. */
const POLL_MS = 40;

/**
 * How long a `hold` marker may stand before it is taken for one no test still holds.
 * A press takes about 2.5 s, and the machine's own screenshot costs land on top of
 * that, so anything past this bound was left behind by a check that never came back.
 */
export const MARKER_STALE_MS = 15_000;

/** How many failed captures in a row end the recorder - a device that has gone. */
const CAPTURE_FAILURES = 20;

/**
 * The directory one simulator's held frames land in.
 *
 * @param {string} udid the simulator's identifier
 * @returns {string}
 */
export function heldFramesDir(udid) {
  return path.join('/tmp', 'nitro-ui-held-frames', udid);
}

/**
 * Answer `hold` markers for one simulator until told to stop.
 *
 * Nothing is captured while no marker stands, so the run pays for the frames it is
 * asked for and nothing else: a screenshot of a simulator costs about half a second
 * of this machine.
 *
 * @param {object} options
 * @param {string} options.udid the simulator to take its screen from
 * @param {(line: string) => void} [options.log] where to say what went wrong
 * @param {string} [options.command] what takes one frame; the file to write is the last
 *   argument it is given
 * @returns {{dir: string, stop: () => void}} the directory to name to the test, and how to end the recorder
 */
export function startHeldFrames({ udid, log = () => {}, command = 'xcrun' }) {
  const dir = heldFramesDir(udid);
  const marker = path.join(dir, MARKER);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  /** @type {import('node:child_process').ChildProcess | null} */
  let capture = null;
  let stopped = false;

  const takeFrame = () =>
    new Promise((resolve) => {
      const final = path.join(dir, `frame-${String(Date.now())}.png`);
      const part = `${final}.part`;
      const child = spawn(
        command,
        ['simctl', 'io', udid, 'screenshot', '--type', 'png', part],
        { stdio: 'ignore' }
      );
      capture = child;
      child.once('error', (error) => {
        capture = null;
        log(`held frames: ${String(error.message)}`);
        resolve(false);
      });
      child.once('close', (code) => {
        capture = null;
        if (code === 0 && fs.existsSync(part)) {
          // Renaming leaves the write's own mtime on the frame, which is what a
          // check compares against the moment its finger came up.
          fs.renameSync(part, final);
          resolve(true);
          return;
        }
        fs.rmSync(part, { force: true });
        resolve(false);
      });
    });

  const prune = () => {
    const cutoff = Date.now() - FRAME_TTL_MS;
    for (const name of fs.readdirSync(dir)) {
      if (!name.startsWith('frame-') || name.endsWith('.part')) continue;
      const frame = path.join(dir, name);
      if (
        (fs.statSync(frame, { throwIfNoEntry: false })?.mtimeMs ?? 0) < cutoff
      ) {
        fs.rmSync(frame, { force: true });
      }
    }
  };

  const done = (async () => {
    let failures = 0;
    while (!stopped) {
      const held = fs.statSync(marker, { throwIfNoEntry: false });
      if (held === undefined) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        continue;
      }
      if (Date.now() - held.mtimeMs > MARKER_STALE_MS) {
        // A check that XCTest ends mid-press never lifts its own marker. Left alone it
        // would have this machine screenshot the screen, about half a second at a time,
        // for every later case of the run.
        fs.rmSync(marker, { force: true });
        log(
          `held frames: a marker older than ${String(MARKER_STALE_MS / 1000)}s was left ` +
            `behind in ${dir}, so it was removed and nothing more is taken for it.`
        );
        continue;
      }
      if (await takeFrame()) {
        failures = 0;
      } else {
        failures += 1;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS * 5));
      }
      prune();
      if (failures >= CAPTURE_FAILURES) {
        log(
          `held frames: ${String(CAPTURE_FAILURES)} captures in a row failed, so ` +
            `nothing more is taken into ${dir}. Checks that need a held frame will say so.`
        );
        return;
      }
    }
  })().catch((error) => {
    log(`held frames: ${String(error?.message ?? error)}`);
  });

  return {
    dir,
    stop: () => {
      stopped = true;
      capture?.kill();
      done
        .catch(() => {})
        .then(() => fs.rmSync(dir, { recursive: true, force: true }));
    },
  };
}
