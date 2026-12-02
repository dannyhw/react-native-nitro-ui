# FIX45 — Android controls redraw after a real native-stack pop

**Kind:** bugfix · **Devices:** android · **Budget:** 3 h

## Goal

On Android, a screen's hosted controls draw again when the app pops back to it through
react-native-screens' native stack, as they do after the harness's simulated return.

## Why

Issue #148, reopened. The merged fix (#151) rebuilds a composition whose `LifecycleOwner` was
destroyed, but only when the new owner `composesUnder` it: `isAtLeast(CREATED)`
(`android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`). On a real pop the
host re-attaches while the new fragment view's owner is still `INITIALIZED`, so the rebuild is
skipped and the disposed composition stays: every control on the returning screen is missing from
pixels and the accessibility tree. A reviewer changed the check to "owner not `DESTROYED`" on a
device and the notes example's screens came back whole. `ComposeReattach.android.harness.tsx`
passes on main because its probe (`example/android/app/src/main/java/nitroui/example/NitroUiProbePackage.kt`,
around lines 719-726) moves the new owner to `RESUMED` before re-attaching.

## Behaviour

1. A host re-attached under a new owner that is `INITIALIZED` (or any state but `DESTROYED`)
   after its old owner was destroyed composes its current props and draws.
2. A host under a `DESTROYED` owner still composes nothing.
3. Everything `ComposeReattach.android.harness.tsx` asserts today still holds.

## Proof

- The harness probe gains a re-attach under a new owner left at `INITIALIZED` (the real pop's
  order); a test using it is red on `main` and green with the fix. Red-proof line in the report.
- On the notes example (`apps/notes`, on `refs/heads/main` it does not exist yet — use branch
  `task/EX1-notes-example` read-only, or build `nitrouinotes://repro/frozen-a`'s equivalent in a
  scratch app only if that branch cannot run against your tree; say which), push and pop and
  confirm the controls draw. Screenshot paths in the report (local only).
- `node scripts/gate.mjs check` green; `need --for review` prints nothing missing.

## Out of scope

The notes app itself (another task owns its branch), iOS, anything else in `NitroComposeHost`.

## Context

- `docs/DESIGN.md` on Android hosting and composition lifetime.
- The reviewer's evidence for the cause is in issue #148's latest comment.
