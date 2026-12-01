# FIX41 — a Menu (and every contained control) works in a navigation bar on iOS

**Kind:** bugfix · **Devices:** ios ·
**Budget:** 4 h for round one (median of the recent single-platform native bugfixes)

## Goal

An app can put a `Menu`, `Picker`, `DatePicker` or `ButtonGroup` in a react-native-screens /
expo-router `headerRight` or `headerLeft` on iOS and it draws and works there, instead of
crashing the app.

## Why

Issue #145: a `Menu` in `headerRight` crashes the notes example app (`EXC_BREAKPOINT`, an
Objective-C exception in `NitroSwiftUIHost.attachToContainerIfNeeded()` called from
`didMoveToWindow()`). Seven crash reports, on pushed and root screens.

## Behaviour

1. A `Menu` hosted inside a `UINavigationBar` (as react-native-screens places header items) mounts
   without an exception, draws, and opens its menu on tap.
2. The same holds for every control with `needsContainment` (`Picker`, `DatePicker`,
   `ButtonGroup`), and for a header item that is removed and re-added (screen pop/push, header
   options change).
3. A contained control anywhere else (screen body, `Form`, `BottomSheet`, `Popover`) still gets the
   containment it gets today: presentations from it still work.

## Proof

- A new test fails on `main` with the crash (or the exception UIKit raises) and passes with the
  fix. It mounts a containment control the way a navigation bar does: in the bar's view tree of a
  `UINavigationController`, not in the pushed controller's view. The device harness or the native
  tests, whichever can build that tree; say why in the report. Red proof line in the report.
- The cause is named in the report from evidence: the exception's reason string (catch it in the
  red run) and which controller the responder walk returned.
- `node scripts/gate.mjs check` passes; `node scripts/gate.mjs need --for review` prints nothing
  missing.

## Out of scope

- The Android blank-controls-on-return bug, autofocus (#146), ListItem line count (#147).
- The notes example app itself (branch `task/EX1-notes-example`); you may read its
  `apps/notes/app/repro/header-menu.tsx` for the repro.
- Navigation-bar styling of the control (tint, size in the bar) beyond "draws and works": a
  follow-up line if it looks wrong.

## Decided already

- No new public prop: the fix is inside the host. If a correct parent cannot be found, the control
  must still draw and work; a presentation may use the nearest presenting controller instead.
- `example/` has no navigation library. Do not add react-navigation/expo-router to it for this
  test; build the bar's view tree natively in the test if needed.

## Context

- `ios/core/NitroSwiftUIHost.swift`: `attachToContainerIfNeeded()`, `detachFromContainer()`,
  `findContainerViewController()` (skips `UINavigationController`/`UITabBarController`, so from a
  bar item it walks past the navigation controller to whatever is above it).
- `docs/DESIGN.md` on iOS hosting and containment.

## Round three (extra round, approved by the owner)

Only the test is in scope. The host change (`ios/core/NitroSwiftUIHost.swift` as on this branch) is
what a real app showed to mount, open, select and pop cleanly; change it only if the evidence below
names it as the cause.

1. Rebase this branch on `main` first (main gained the Android reattach fix, the IconButton colour
   fix and the iOS held-frame recorder since).
2. `example/__tests__/NavigationBar.ios.harness.tsx` passes alone but the example app crashes during
   it, or after it, in a full `harness:ios` run (seen locally and on CI run 46583826361). Find why
   from the evidence: the crash report (`~/Library/Logs/DiagnosticReports`, the simulator's
   reports), the harness log, which test was running. Likely candidates, unverified: state the bar
   probe leaves behind (a pushed controller, an adopted view, a presented menu, a second
   `UINavigationController` over the app root) that a later file trips on.
3. Fix it so the file leaves the app as it found it, or fix the host if the crash is the library's.
   The tests keep what they assert today.

Proof: a full `node scripts/gate.mjs harness:ios` run green with the file in it, twice in a row
(second may be `--rerun-failed` only if the first's red is a test listed in
`docs/tasks/FOLLOWUPS.md` as a flake). One red-proof line: the change you made reverted -> the full
run's crash or red line. `check` green, `need --for review` prints nothing missing. Budget 3 h.
