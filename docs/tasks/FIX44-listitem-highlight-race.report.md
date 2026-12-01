# FIX44 — the iOS row-highlight check reads its held frame outside XCTest

**Branch:** `task/FIX44-listitem-highlight-race` (from `main` at `38c76d33`) · **Round:** 1 of up to 3 ·
**Lease:** `FIX44-loq3i` (`nitro-ui A` / Metro `8295`) — released, device left booted

## Summary

The check's own race, confirmed from the two 2026-12-01 logs rather than reproduced: in both, the
background `element.screenshot()`'s steps are printed *nested inside* the press's activity, and the
run dies in `-[XCActivityRecord _synchronized_ensureValid]`, `XCActivityRecord.m:335`, blamed on the
`element.press(forDuration:)` line. The activity stack is one stack per test, not per thread, so an
`XCUIElement` call from another queue joins the press that is in flight; when its record outlives the
press's record, XCTest raises. The margin is thin and visible: the one sample that landed in the
completion run came back 1.37 s into a 2.5 s press, having cost about 0.5 s of transfer, with
`sampleAt` already late.

The held frame therefore stops coming from XCTest. `scripts/real-input/ios-held-frames.mjs` answers
a `hold` marker with frames of the simulator's screen taken by this machine (`simctl io screenshot`)
into a directory both processes can see — a process inside the simulator sees the host `/tmp`, which
the check already relies on to write a PNG — and names it to the test through
`TEST_RUNNER_NITRO_UI_HELD_FRAMES_DIR`, the mechanism `NITRO_UI_A11Y_CASES` already uses. Nothing is
captured while no marker stands. `assertRowShowsCellHighlight` keeps its signature and all three call
sites; it now watches the directory with `FileManager` alone on the second thread, and a frame counts
only when the *host's* clock puts it between 1.2 s after the press call began and 0.6 s before it
returned — the first margin covers XCTest's own wait-for-idle-and-find before the touch goes down
(observed 0.18–0.73 s), the second the idle wait after the release. The at-rest frame is taken the
same way it measures the held one, so both are the same pixels of the same band of the same row. This
is the evidence shape `held-frames.mjs` already gives Android: frames read from outside the driver,
counted only if taken before the lift.

Two other shapes were rejected from the same evidence: a background `XCUIScreen.screenshot()` wrapped
in `XCTContext.runActivity` cannot fix a child record that outlives its parent — it only moves which
line throws; and no public XCUITest in Xcode 27 splits touch-down from touch-up, so a frame from
*while the finger is down* cannot be read from the main test thread at all.

**Not done: no device run.** This worktree had no `node_modules` and no `example/ios/Pods`, so both
filtered runs died at Metro and at the build before starting a case; a cold Pods install plus native
build plus three runs did not fit the budget. See Questions.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2307 tests / 107 suites | `f5fbfc6e23c3` | 55.3 s | start 4.0 / med 7.9 / max 9.9 |
| `harness:ios` | missing | — | — | — | — |
| `harness:android` | **PASS** (from `merge/compose-reattach`) | 688 tests / 33 suites + isolated 6 tests / 3 suites | `f03c4b10078e` (harness:android digest) | 19 m 00 s | start 15.5 / med 4.7 / max 18.7 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
| `real-input:ios:--control:list-item` | stale | — | 233dbe2a02f9 (not this tree) | 5.1 s | start 4.7 / med 4.9 / max 5.2 |

`need --for review`: `1 gate(s) missing for review: harness:ios`.

The two `--control list-item` runs recorded against the earlier tree are not test results: one died
with `react-native: command not found` (no `node_modules`) and one at
`Unable to open base configuration reference file 'Pods/…/Pods-NitroUiExample.debug.xcconfig'`.
Neither ran a case.

## Red proofs

- Not run — no device run was possible (above). When one is, the mutation is
  `ios/components/ListItem/HybridNitroUiListItem.swift` → `setPressed`: `backgroundColor = .clear`
  instead of `wantsPressed ? Self.pressedColor : .clear`. The press still fires, so the expected red
  line is the check's own: `… is no darker with the finger down than at rest: luminance … in the
  darkest of N frames taken while the press was held`. `highlightPainted` is read by no real-input
  assertion, so nothing else can go red first.

## Files changed

- `scripts/real-input/ios-held-frames.mjs` — the held-frame recorder, the marker protocol, the shared directory.
- `scripts/real-input/ios.mjs` — run the recorder for the case run and name the directory to the test runner.
- `example/ios/NitroUiExampleUITests/RealInputTests.swift` — `assertRowShowsCellHighlight` reads the held frames, `rowRegion` crops a full-screen frame to the row, `HeldFramesWatch` collects them off-thread.

## Follow-ups

- worktrees: a fresh worktree has no `node_modules` and no `example/ios/Pods`, and `real-input:ios` reports both as late, unrelated-looking failures; provisioning them (or refusing early) would save a worker a device lease.
- gates: `need --for review` treats `scripts/real-input/*` as both platforms, so a test-only iOS fix is asked for `harness:ios` as well.

## Questions for orchestrator

- The proof the brief names needs `pod install` in this worktree and then a cold native build: about 5 min provisioning, 10–15 min build, then `--control list-item` twice (one under load), the red-proof run, and `harness:ios`. Recommend I run provisioning and the build now in the background and keep the lease — the runs themselves are short once the stamp is fresh — rather than hand a fix to review with no device evidence at all.
