# FIX44 review — the iOS row-highlight check reads its held frame outside XCTest

**Branch:** `task/FIX44-listitem-highlight-race` at `0135ed8f`, base `main` `38c76d33`.

## Verdict: FIX ROUND

The approach is right and the evidence holds up. Moving the held frame out of XCTest removes
the race for good: the only XCTest call left on the second thread is gone, and `FileManager`
work cannot join an activity. The red proof is real. On the mutated tree the check failed at
`RealInputTests.swift:5815` with its own message: three frames inside the press, held 0.97647
against 0.97647 at rest, and no exception. Nothing was loosened. The 0.01 threshold, the 2.5 s
hold and the 10 s group wait are unchanged, the UNSAMPLED path behaves as it did on main, and a
run with no frames is now a failure where it used to be a silent skip.

One must-fix remains. A press that XCTest interrupts leaves the `hold` marker standing, and the
recorder then takes screenshots for the rest of the run (M1).

## What I checked

- `node scripts/gate.mjs check`: PASS, 18 of 18 steps, 55.2 s.
- `node scripts/gate.mjs need --for review`: satisfied on `f022d1d85792`.
- **The `form-row` call site (`testRealInputForm`, line 5351) was never run by the task.** All of
  the task's device runs were `--control list-item`, which runs `testRealInputA11y` and
  `testRealInputListItem` only. The report's "Form.Row" numbers come from the third call site,
  `real-input-listitem-in-form`. I ran `real-input:ios -- --control form` once under lease
  `FIX44R` on the same iPhone 17 / iOS 27.0 simulator, at load 3.6 to 7.2. It passed in 465 s
  and printed `form-row luminance rest=0.9412 held=0.8571 over 3 frame(s) taken 1.45, 1.92,
  2.38s into a 2.5s press`. All three call sites now have device evidence.
- **Process and directory hygiene.** After my run there was no `simctl io` process, and the
  udid directory was gone. The gate runner kills the whole process group on stop, so an in-flight
  `xcrun simctl` cannot outlive a killed gate. `runXcodebuild` cannot throw synchronously, so
  `.finally(stop)` always attaches, and no poll loop can keep node alive. `--rerun-failed` and
  `--control` take the same code path in `ios.mjs`. CI runs no iOS real-input. The directory is
  keyed by simulator udid, and the lease gives each concurrent run its own simulator, so two
  branches never collide. The empty parent `/tmp/nitro-ui-held-frames` is left behind, which is
  harmless.
- **`/tmp` visibility.** Simulator processes run on the host kernel without a chroot. Every gate
  device is a local iPhone simulator, and the reads worked in all five recorded runs on this
  machine. No other setup runs this gate.
- **Clock.** The simulator shares the host kernel's clock, so there is no skew between `Date()`
  in the runner and the frame's mtime. The mtime marks the end of the PNG write, so a frame's
  pixels are slightly older than its label. Near the release, that error moves frames further
  inside the hold. Near the start, it can admit a frame from before touch-down, but such a frame
  shows rest luminance and the check keeps the darkest frame, so it cannot make a false green. A
  false red would need every frame in the window to miss the hold, and the frames arrive about
  every 0.45 s inside a window of about 1.2 s.
- **`rowRegion` scale.** `app.frame.width` is the window in points. Both the `XCUIScreen`
  screenshot and the `simctl` frame come at the display's native pixels. Every simulator in the
  pool is an iPhone running portrait, so the scale is right. `meanLuminance` draws into an sRGB
  context, which converts any difference in colour space between the two sources. The mutation
  run measured exactly equal rest and held values from the two sources.
- **The 11:40:52 red** (`RealInputTests.swift:5616`, tap 5 of 5 on
  `real-input-listitem-in-form`) is unrelated to the change. It comes after the plain-row
  highlight check had passed, which removes the marker, and after more than 20 further synthetic
  taps. No marker stood and the recorder was only polling `existsSync`. The flake rule applies.
  It was green on the next run of the same tree, so it is a recorded flake (N4).

## Findings

**M1 — An interrupted press leaves the `hold` marker standing, and every later case in the run
is screenshotted.** At `RealInputTests.swift:5749` the marker is written. It is removed at :5757,
after `element.press(forDuration:)` at :5755 returns. With `continueAfterFailure = false`
(line 176), a failure that XCTest raises inside `press`, such as the element not resolving under
load, ends the test before :5757 runs. The recorder (`ios-held-frames.mjs:118`) then runs
`simctl io screenshot` back to back for the rest of the `xcodebuild` invocation. That is every
later method of a full `real-input:ios` run, at about half a second of host work each. The
`HeldFramesWatch.collect` thread (:6513) also spins until the process dies. This turns one red
into load that can redden the cases after it, and those are exactly the dropped-tap checks this
suite is sensitive to.

Fix both sides, so the fix does not rely on Swift unwinding:
- In `tearDown`, remove the marker when `NITRO_UI_HELD_FRAMES_DIR` is set. A `defer` alone may
  not run when XCTest interrupts with an Objective-C exception.
- In the recorder, treat a marker older than a bound, for example 15 s, as stale: remove it and
  log a line.
- Bound `collect` with a deadline as well.

Proof: `--control list-item` and `--control form` green again, both of them, because this
changes the shared helper.

**N1 — Comments in `ios-held-frames.mjs` that are not true.** The doc comment on `MARKER`
(:32) reads "The most frames one check can be waiting for at once". It names the marker file.
The header (lines 18-19) says "a check consumes what it measures", but no code deletes a
measured frame. Frames go only by the 8 s prune and by `stop()`.

**N2 — Zero frames and no frame in the window are treated differently.** No frame at all
(:5770) is an `XCTFail`. Frames that are all outside the window (:5782) print UNSAMPLED and pass.
Under heavy load, a first capture that finishes after `watched.stop()` gives zero frames, which
is a red. A slightly faster capture that lands outside the window is a green. Either take one
more directory read after a short grace before giving up, or keep the hard failure only for "the
recorder never answered" (for example a `ready` file the recorder writes). Relatedly, UNSAMPLED
is not surfaced by `ios-run.mjs`, so a green run can hide an unmeasured highlight. That was
already true on main, so it is a follow-up line, not part of this task.

**N3 — No vitest for the recorder.** `scripts/__tests__` tests its siblings
(`real-input-ios-xcodebuild.test.js`, `real-input-held-frames.test.js`). `check` covers this file
for lint and format only; it is not type-checked, which matches the other scripts. Take the
command as a parameter, as `runXcodebuild` already does, and add a test that uses a fake command
to cover three things: no capture without a marker, one capture per marker, and `stop()`
removing the directory. Without this, M1's stale-marker bound has no test.

**N4 — Report hygiene.**
- The 11:40:52 red should be a flake line in the skill's shape:
  `Flaky: testRealInputListItem (tap 5 of 5 on real-input-listitem-in-form), 2026-12-01,
  real-input:ios --control list-item started 11:40:52 UTC`. `docs/tasks/FOLLOWUPS.md` already has
  one `testRealInputListItem` sighting from a merge run at 07:13 UTC with no cause named. If that
  sighting was the same dropped tap, this is the second, and under the flake skill the
  orchestrator decides whether to quarantine it.
- The Summary has a blank line after every line, so each wrapped line renders as its own
  paragraph.
- The gate table should be regenerated so it includes the `--control form` run above.
