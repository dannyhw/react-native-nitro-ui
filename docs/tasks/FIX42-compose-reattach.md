# FIX42 — controls survive a native-stack push and pop on Android

**Kind:** bugfix · **Devices:** android ·
**Budget:** 4 h for round one (median of the recent single-platform native bugfixes)

## Goal

On Android, an app using a react-native-screens native stack (react-navigation, expo-router) gets
its nitro-ui controls back, drawn and working, on a screen it returns to.

## Why

Issue #148, confirmed 5 of 5 on an emulator. Push a screen, go back: every hosted control on the
covered screen is blank, not tappable, missing from the accessibility tree; RN `Text` survives.

## Behaviour

1. A hosted view whose composition was disposed while it was detached (its view-tree
   `LifecycleOwner` was destroyed, as a removed fragment's view lifecycle is) composes again when it
   re-attaches, with its current props, and draws, takes touches and appears in the accessibility
   tree.
2. Covered by this: every host (single-control hosts, `Host` groups, the popups and `BottomSheet`),
   and the one-shared-composition path inside `Host`.
3. No regression for the cases the host handles today: a view detached and re-attached under a live
   owner keeps its composition (no recompose from scratch, no state reset); recycling and
   `onDropView` still dispose; the activity's destruction still disposes.

## Proof

- A new test reproduces the sequence with real Android classes: a hosted control under a view-tree
  owner that is destroyed while the view is detached, then re-attached under a new owner. It fails
  on `main` (blank / disposed composition) and passes with the fix. Device harness or the
  JVM/instrumented native tests, whichever can drive a real `LifecycleOwner`; say why in the report.
  Red proof line in the report.
- `node scripts/gate.mjs check` passes; `node scripts/gate.mjs need --for review` prints nothing
  missing.

## Out of scope

- The iOS header crash (#145, another task), autofocus (#146), ListItem lines (#147).
- The notes example app (branch `task/EX1-notes-example`): read its
  `apps/notes/app/repro/frozen-a.tsx` / `frozen-b.tsx` for the repro, change nothing there.
- Adding a navigation library to `example/`.

## Decided already

- The fix is inside the host; no new public prop and no app-side call.
- The cause is established (see the issue and `docs/tasks/FIX42/probe.diff`, a temporary probe that
  logged `compDisposed=false` at detach, `true` at re-attach, with only the old fragment view owner's
  ON_DESTROY between). Re-check it, but do not re-investigate from scratch.

## Context

- `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`: the
  `DisposeOnLifecycleDestroyed` strategy armed against the activity (~341-366) and the re-attach path
  (~444-461).
- `docs/DESIGN.md` on Android hosting, composition lifetime and recycling.
