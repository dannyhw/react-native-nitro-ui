# FIX44 — the iOS row-highlight check reads its held frame without racing XCTest

**Kind:** bugfix (test) · **Devices:** ios ·
**Budget:** 2 h for round one (a single test helper; smaller than the median test fix)

## Goal

`real-input:ios` stops failing `testRealInputListItem` with an XCTest exception, so iOS merges are
not blocked by the test's own race, while the check still proves a held press draws the cell
highlight on a `ListItem` and a `Form` row.

## Why

Two merge runs on 2026-12-01 (both changing Android code only) failed
`testRealInputListItem` with
`RealInputTests.swift:5724: error: … Activity cannot be used after its scope has completed.
(NSInternalInconsistencyException)`; the second also failed its `--rerun-failed` completion.
`assertRowShowsCellHighlight` (`example/ios/NitroUiExampleUITests/RealInputTests.swift` ~5700)
takes `element.screenshot()` on a global queue 0.8 s into a 2.5 s `press(forDuration:)`. Under
machine load the closure can run after the press's XCTest activity has ended, and XCTest raises.
It is the test's race, not the library's.

## Behaviour

1. The held-frame read happens while the finger is down, by a means XCTest supports from the test
   (no `XCUIElement` / `XCUIScreen` call from a background queue), so no XCTest exception is
   possible however late the sample lands.
2. The check still fails when the row draws no highlight while held, and still checks the press
   fires exactly once after release.
3. All three call sites (`form-row`, `real-input-listitem`, the third at ~5498) keep their meaning.

## Proof

- `node scripts/gate.mjs real-input:ios -- --control list-item` (and the Form control if it is a
  separate unit) green twice in a row, once while another simulator or build loads the machine.
- Red proof: suppress the row's highlight (e.g. a scratch change that disables the cell's
  highlighted background, reverted after) and show the check goes red with its own message, not
  an exception. One line in the report.
- `node scripts/gate.mjs check` passes; `node scripts/gate.mjs need --for review` prints nothing
  missing.

## Out of scope

- Any library code. Other real-input tests. Adding an iOS quarantine mechanism (tooling).
- Raising a timeout or adding a retry: not a fix.

## Decided already

- Possible shapes (pick from evidence, say why): sample from the main test thread with a
  `press(forDuration:thenDragTo:…)` / `XCUICoordinate` press driven in pieces; or an app-side
  echo of the row's highlighted state read over the accessibility tree while held; or a
  `XCTContext.runActivity` scope that spans both press and sample. The pixel proof of the drawn
  highlight should stay if at all possible.

## Context

- `example/ios/NitroUiExampleUITests/RealInputTests.swift` ~5345, ~5460, ~5498, ~5700-5760.
- `docs/agents/gates.md` for `--control` filters and `--rerun-failed`.
