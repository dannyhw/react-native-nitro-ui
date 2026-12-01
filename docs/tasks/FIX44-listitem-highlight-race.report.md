# FIX44 — the iOS row-highlight check reads its held frame outside XCTest

**Branch:** `task/FIX44-listitem-highlight-race` (from `main` at `38c76d33`) ·
**Round:** 1 of up to 3, fix round 1 appended ·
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
| `check` | **PASS** | 2311 tests / 108 suites | `1fb9fa785f67` | 54.6 s | start 6.4 / med 10.1 / max 11.2 |
| `harness:ios` | **FAIL** (completed: 1 of 32 units re-run, attempt 1) | 1 failed of 27 tests / 1 suites | `1fb9fa785f67` (harness:ios digest) | 33.4 s + full run 14 m 55 s | start 4.8 / med 4.9 / max 5.2 |
| `harness:android` | **PASS** (from `merge/compose-reattach`) | 688 tests / 33 suites + isolated 6 tests / 3 suites | `f03c4b10078e` (harness:android digest) | 19 m 00 s | start 15.5 / med 4.7 / max 18.7 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
| `real-input:ios:--control:form` | **PASS** | — | `1fb9fa785f67` (real-input:ios digest) | 7 m 36 s | start 10.1 / med 8.6 / max 12.5 |
| `real-input:ios:--control:list-item` | **PASS** | — | `1fb9fa785f67` (real-input:ios digest) | 4 m 05 s | start 8.4 / med 8.1 / max 10.6 |

## Red proofs

- `assertRowShowsCellHighlight` → `ios/components/ListItem/HybridNitroUiListItem.swift` `setPressed`:
  `backgroundColor = .clear` instead of `wantsPressed ? Self.pressedColor : .clear` →
  `RealInputTests.swift:5815: error: … the list item with onPress (real-input-listitem) is no darker
  with the finger down than at rest: luminance 0.976470588235294 held against 0.976470588235294 at
  rest, in the darkest of 3 frames taken while the press was held` — its own message, no XCTest
  exception, and the press-count assertion above it stayed green, as expected because
  `highlightPainted` is read by no real-input assertion. Mutation reverted and the app rebuilt, so
  the tree the table shows is the unmutated `f022d1d85792`.
- `testRealInputA11y` → scratch: leave the `hold` marker, wait 3 s, `XCTFail` (reverted after) →
  run red at `RealInputTests.swift:213: error: … SCRATCH mutation: a case that ends with the marker
  standing`, its own message and no XCTest exception, while a one-second sampler of the recorder's
  directory saw 7 frames during those 3 s, the marker gone at the next sample after the failure, and
  no further frame in the 87 s of `testRealInputListItem` that ran after it — an interrupted case
  leaves neither a capture running nor a marker behind. Both highlight checks in that case still
  measured their drop (0.9765 → 0.9338, 0.9451 → 0.8650).
- `ios-held-frames.mjs` → stale-marker branch disabled (`if (false && …)`) →
  `real-input-ios-held-frames.test.js:167` "drops a marker no test still holds, and answers the
  next one" red, because no line ever said the marker was stale and the recorder went on
  photographing a press no test is holding.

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
- Flaky: `bench --dry-run` "says which release tag it picked, and refuses when there is none"
  (`scripts/__tests__/bench-dry-run.test.js:519`), 2026-12-01, `check` started 12:45:19 UTC — seen
  once: `Compare: refused - could not extract v9.9.0: spawnSync tar EPIPE` at 8.98 load over 10
  cores, in a file this task does not touch, green on the next run of the same tree.
- real-input:ios: a highlight measured from no frame inside the press window is still a green — it
  prints UNSAMPLED and passes, while a run that took no frame at all is a red, and `ios-run.mjs`
  surfaces neither. A `ready` file from the recorder, or one more directory read after a grace, would
  settle both halves; the review calls this N2 and it is not this task's fix.

## Questions for orchestrator

- `harness:ios` is red on this tree, twice, at `example/__tests__/Form.harness.tsx` "Form row boxes
  (X29 r2) hands no row back as a loss across 400 pt scrolls (X29 r2, item 1)": the full run of
  12:59:12 UTC
  died waiting for "cycle 4: the list to have scrolled down from 226.67 pt", and the `--rerun-failed`
  completion of 13:14:37 at the same assertion one cycle earlier, "cycle 3", both with every loss and
  give-up counter at 0 — the scroll stopped landing, no row went missing. Two reds is not a flake, so
  it is not recorded as one, and nothing this task touched is in that binary: the change is the
  UI-test bundle, `scripts/real-input/*` and a tooling test, and the harness ran the app
  `build-app.mjs` had just stamped fresh at `1fb9fa785f67`. Either (a) someone runs `harness:ios` on
  `main` to say whether it is already red there - 15 device minutes this task's budget no longer has -
  or (b) the X29 r2 scroll case gets a bug brief with these two logs. Recommend (a) by whoever
  reviews, then (b): this task cannot turn that gate green and should not be held for it.
- The dropped tap at 11:40:52: (a) accept it — this task did not touch that assertion, no marker stood
  while those taps were sent, and `real-input:ios` at merge runs alone and decides it; or (b) a flake
  pass on it (30 minutes, two device runs of reproduction). Recommend (a).

## Fix round 1

M1: a case XCTest ends inside the hold never reached the line that lifted the `hold` marker, and a
standing marker has this machine screenshot every later case of the run. `tearDown` lifts it now,
`ios-held-frames.mjs` drops a marker whose mtime is older than `MARKER_STALE_MS` (15 s) and says so in
the run's log, and `HeldFramesWatch.collect` ends at a 60 s deadline as well as at `stop()`. N1: the
header and the `MARKER` comment describe the file they sit on. N3: `startHeldFrames` takes its capture
command as a parameter and `scripts/__tests__/real-input-ios-held-frames.test.js` covers no capture
without a marker, captures while one stands, a stale marker dropped and the next one answered, and the
directory gone at `stop()`. N4: the 11:40:52 tap and the `check` red are flake lines, N2 is a
follow-up line, the Summary is paragraphs again and the table is regenerated for `1fb9fa785f67`.

The marker protocol is shared, so both controls ran on lease `FIX44-odisr` (released, device left
booted): `--control list-item` 4 m 05 s and `--control form` 7 m 36 s, green, `check` green. Not done:
`harness:ios`, red above at a Form scroll case this task does not touch.
