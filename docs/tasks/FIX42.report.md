# FIX42 — controls survive a native stack push and pop on Android

**Branch:** `task/FIX42-compose-reattach` (from `main` at `97caaf33`) · **Round:** 1 of up to 3 ·
**Lease:** `FIX42-zgqgh` (`emulator-5574` / iOS `49D5024D-967B-4B93-ACF6-F73BA0A19E9F` / Metro `9295` Android, `8295` iOS)

## Summary

**Cause, confirmed against the code.** Compose runs a host's composition on a recomposer that
cancels when the view-tree `LifecycleOwner` present at creation is destroyed. A
react-native-screens pop destroys exactly that owner — the removed fragment's view owner — while
the covered screen's views sit detached. `AbstractComposeView` keeps the composition the owner
took, so `hasComposition` stays true and no later attach composes anything: the control keeps its
box, paints nothing, takes no touches and answers no accessibility. The
`DisposeOnLifecycleDestroyed` strategy armed on the activity never fires, because the activity
survives the pop.

**Fix.** `NitroComposeHost` now watches the owner it composed under: `ON_DESTROY` sets a flag, and
the next attach under a live owner drops what is left so `super.onAttachedToWindow()` composes the
control's current props from scratch. The watch is by owner identity, so re-attaching under the
owner already watched — the ordinary RN detach/attach churn — costs nothing and keeps the
composition. The observer is removed in `drop()` and `releaseOwnCompositionGuards()`, so no watch
outlives the composition it reports on. Every host shares this path: single-control hosts, `Host`
groups and their one shared composition, popups and `BottomSheet`.

**Why a device harness test with a native probe.** The broken state needs a real
`AbstractComposeView` in a window, a real view-tree owner to destroy, and pixels to count; the JVM
has none of them. `ComposeReattach.android.harness.tsx` asks `NitroUiProbe.popToNewFragment` to
move a mounted host into a container that carries its own `LifecycleRegistry` — a direct child of
`android.R.id.content`, which is where Compose takes a window's recomposer from the tree owner —
destroy that owner while the host is detached, and re-attach it under a new one. Assertions are
made on ink counted from the control's box, so "it came back" means it paints. One fixture note
for the reviewer: the probe calls `host.drop()`, the library's own unmount step, to get the
composition launched under the fake owner; the owner is the only synthetic part.

Behaviour 3 (a benign re-attach under a live owner keeps its composition) is guarded by the
identity check and by the existing `Recycling`, `Popover` lifetime and `MountChurn` suites, which
`harness:android` runs; no test was added for it.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2307 tests / 107 suites | `5881b9af7a00` | 1 m 00 s | start 6.5 / med 15.7 / max 20.6 |
| `harness:ios` | **PASS** | 630 tests / 32 suites + isolated 6 tests / 3 suites | `5881b9af7a00` (harness:ios digest) | 14 m 55 s | start 5.9 / med 9.3 / max 21.9 |
| `harness:android` | **PASS** | 688 tests / 33 suites + isolated 6 tests / 3 suites | `5881b9af7a00` (harness:android digest) | 19 m 09 s | start 15.9 / med 9.5 / max 23.0 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
| `harness:android:ComposeReattach` | **PASS** | 2 tests / 1 suites | `5881b9af7a00` (harness:android digest) | 11.3 s | start 5.1 / med 6.0 / max 7.0 |

`need --for review`: `need: review is satisfied on this code tree.`

## Red proofs

- `ComposeReattach > draws a control again after a stack pop destroys the owner it composed under`
  -> `git checkout 050b94d0 -- android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`
  (the host without the owner watch) -> `after the pop: box=164x126px ink=0 opaque=20664
  top=#ff0a1628x20664 - expected at least 500 pixels of #FF00A0.`
- `ComposeReattach > draws a Host group again after the same pop` -> the same revert ->
  `after the pop: box=840x126px ink=0 opaque=105840 top=#ff0a1628x105840 - expected at least 500
  pixels of #FF00A0.`
- Both cases also assert the pop left the fixture in the broken state itself
  (`afterDestroy={… hasComposition=true|disposed=true`), and that the ink after the pop is at
  least half of the ink the same composition drew a step earlier — neither holds vacuously on
  either tree.

## Files changed

- `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`: watch the owner a
  composition was created under; drop a composition whose owner died before the next attach.
- `example/android/app/src/main/java/nitroui/example/NitroUiProbePackage.kt`: the fragment-owner
  sequence (`pushUnderFragment`, `popToNewFragment`, `leaveFragment`) and the ink read of the
  container a control was moved into.
- `example/__tests__/ComposeReattach.android.harness.tsx`: the two device tests, a single
  `Button` and a `Host` group.
- `docs/DESIGN.md`: §3.2 records that a composition belongs to the owner it was created under.

## Follow-ups

- `example/android/app/src/main/java/nitroui/example/NitroUiProbePackage.kt`: the composition's
  disposed state is read off `AbstractComposeView` by reflection, which fails silently if the
  field is renamed.
- `scripts/lease.mjs`: `acquire --boot` hung on this machine; `--no-boot` against an already
  booted pool device is the working form.
- Nothing asserts that a benign re-attach keeps the *same* composition object, only that it stays
  drawn; the probe could report a composition identity to make that assertable.
- `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`: an attach under an
  already-dead owner clears the pending dispose instead of carrying it to the next attach, where
  the composition would then be dropped.
