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
