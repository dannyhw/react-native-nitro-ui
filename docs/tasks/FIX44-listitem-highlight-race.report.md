# FIX44 — the iOS row-highlight check reads its held frame outside XCTest

**Branch:** `task/FIX44-listitem-highlight-race` (from `main` at `38c76d33`) · **Round:** 1 of up to 3 ·
**Lease:** `FIX44-m7ubs` (`nitro-ui A` / Metro `8295`) — released, device left booted

## Summary

The check's own race, confirmed from the two 2026-12-01 logs rather than reproduced: in both, the
background `element.screenshot()`'s steps are printed *nested inside* the press's activity, and the
run dies in `-[XCActivityRecord _synchronized_ensureValid]`, `XCActivityRecord.m:335`. The activity
stack is one stack per test, not per thread, so an `XCUIElement` call from another queue joins the
press that is in flight; when its record outlives the press's record, XCTest raises.

The held frame therefore stops coming from XCTest. `scripts/real-input/ios-held-frames.mjs` answers
a `hold` marker with frames of the simulator's screen taken by this machine (`simctl io screenshot`)
into a directory both processes can see (the simulator sees the host `/tmp`) and names it to the
test through `TEST_RUNNER_NITRO_UI_HELD_FRAMES_DIR`, the mechanism `NITRO_UI_A11Y_CASES` already
uses. `assertRowShowsCellHighlight` keeps its signature and all three call sites; it now watches the
directory with `FileManager` alone on the second thread, and a frame counts only when the *host's*
clock puts it between 1.2 s after the press call began and 0.6 s before it returned. Two shapes were
rejected from the same evidence: an `XCTContext.runActivity` around a background screenshot only
moves which line throws, and no public XCUITest in Xcode 27 splits touch-down from touch-up.

Provisioned here: `pod install` and the first build, 118 s together. `rowRegion` took its scale from
`XCUIScreen.main.frame`, which has no `frame` in this SDK, so the UI-test bundle never compiled; it
takes it from `app.frame.width` now, the space row frames are already in. The control is then green
twice (`--control list-item`, which also runs its `a11y` case), the second with `check`'s 2307 Jest
tests beside it, and the pixel proof held every time: rest 0.9765 against held 0.9338 on the plain
row, 0.9451 against 0.8650 on the `Form.Row`, frames taken 1.4–2.3 s into the press, never
UNSAMPLED. A run between the two greens went red at the older 5-tap assertion
(`RealInputTests.swift:5616`) — the first sighting of that dropped in-form tap, at 15.4 load, with
no `hold` marker standing; recorded under Follow-ups. The mutation turns this check red with its own
line, not an exception.

Round one's review found one gap of the check's own: a press XCTest ends inside the hold left the
marker standing, and the machine behind it then screenshotted every later case. `tearDown` lifts the
marker, the recorder drops one older than 15 s, the frame-watching thread has a deadline, and the
marker protocol has a vitest with the capture injected.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2307 tests / 107 suites | `f022d1d85792` | 57.4 s | start 9.7 / med 11.1 / max 15.9 |
| `harness:ios` | **PASS** | 630 tests / 32 suites + isolated 6 tests / 3 suites | `f022d1d85792` (harness:ios digest) | 14 m 54 s | start 5.7 / med 5.2 / max 9.2 |
| `harness:android` | **PASS** (from `merge/compose-reattach`) | 688 tests / 33 suites + isolated 6 tests / 3 suites | `f03c4b10078e` (harness:android digest) | 19 m 00 s | start 15.5 / med 4.7 / max 18.7 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
| `real-input:ios:--control:list-item` | **PASS** | — | `f022d1d85792` (real-input:ios digest) | 3 m 58 s | start 14.5 / med 7.7 / max 14.5 |


## Red proofs

- `assertRowShowsCellHighlight` → `ios/components/ListItem/HybridNitroUiListItem.swift` `setPressed`:
  `backgroundColor = .clear` instead of `wantsPressed ? Self.pressedColor : .clear` →
  `RealInputTests.swift:5815: error: … the list item with onPress (real-input-listitem) is no darker
  with the finger down than at rest: luminance 0.976470588235294 held against 0.976470588235294 at
  rest, in the darkest of 3 frames taken while the press was held` — its own message, no XCTest
  exception, and the press-count assertion above it stayed green, as expected because
  `highlightPainted` is read by no real-input assertion. Mutation reverted and the app rebuilt, so
  the tree the table shows is the unmutated `f022d1d85792`.

## Files changed

- `scripts/real-input/ios-held-frames.mjs` — the held-frame recorder, the marker protocol, the shared directory.
- `scripts/real-input/ios.mjs` — run the recorder for the case run and name the directory to the test runner.
- `example/ios/NitroUiExampleUITests/RealInputTests.swift` — `assertRowShowsCellHighlight` reads the held frames, `rowRegion` crops a full-screen frame to the row, `HeldFramesWatch` collects them off-thread. `rowRegion`'s point-to-pixel scale comes from `app.frame.width`: `XCUIScreen` has no `frame` in Xcode 27, and without that the test bundle does not compile.

## Follow-ups

- Flaky: `testRealInputListItem` (tap 5 of 5 on `real-input-listitem-in-form` dropped by
  `assertOnePressPerTap`), 2026-12-01, `real-input:ios --control list-item` started 11:40:52 UTC —
  seen once. Green on the runs on either side of it, one of those with `check`'s Jest suite loading
  the machine beside it; at 15.4 load, with no other run of this clone in that window and no `hold`
  marker standing. This is the first sighting of that dropped in-form tap, not the second line for
  `testRealInputListItem`: the 07:13 UTC merge run in `docs/tasks/FOLLOWUPS.md` died on the
  `Activity cannot be used after its scope has completed` exception this task exists to remove, and
  named no cause.
- worktrees: `build-app.mjs` installs missing `Pods` itself, and a cold install plus first build cost
  118 s here with ccache and prebuilt React Native core; a fresh worktree's missing `node_modules` is
  still the part that fails late and unrelated-looking.
- gates: `need --for review` treats `scripts/real-input/*` as both platforms, so a test-only iOS fix is
  asked for `harness:ios` as well.

## Questions for orchestrator

- The dropped tap at 11:40:52: (a) accept it — this task did not touch that assertion, no marker stood
  while those taps were sent, and `real-input:ios` at merge runs alone and decides it; or (b) a flake
  pass on it (30 minutes, two device runs of reproduction). Recommend (a).
