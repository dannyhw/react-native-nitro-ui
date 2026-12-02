# FIX45 — Android controls redraw after a real native-stack pop

**Branch:** `task/FIX45-compose-reattach-pop` (from `main` at `67263fdb`) · **Round:** 1 of up to 3 ·
**Lease:** `FIX45-2fmus` (`nitroui_a` / `iPhone 17`, Metro `8295` / `9295`)

## Summary

On a real react-native-screens pop, a returning screen's hosts re-attach while the new fragment
view's `LifecycleOwner` is still `INITIALIZED`. `NitroComposeHost.composesUnder` required
`CREATED`, so the rebuild of the composition the old owner's destruction had disposed was
skipped and every hosted control on the screen stayed blank. `composesUnder` now accepts any
owner that is not `DESTROYED` (null owner unchanged). A host under a `DESTROYED` owner still
does not rebuild, so behaviour 2 holds; nothing else in `NitroComposeHost` changed.

The harness probe (`NitroUiProbePackage.kt`) gains `popToUncreatedFragment`: the same pop as
`popToNewFragment`, but the new owner is left `INITIALIZED` while the host re-attaches and is
moved to `RESUMED` only after, the order a real pop uses. The probe reports the owner's state at
re-attach and the test asserts it was `INITIALIZED`, so the fixture cannot silently drift back to
the old order. `ComposeReattach.android.harness.tsx` adds a Button test and a Host-group test
using it; the two existing tests are unchanged.

Notes-app check: a temporary detached worktree of `task/EX1-notes-example` (477c19bc) with only
this library change applied, built with `build:android`, run on the leased emulator against its
own Metro on the lease's Android port. `nitrouinotes://repro/frozen-a` → "Open screen B" → back,
twice: SearchField ("still here", "Probe field") and all three ListItem rows are present after
each pop in both the screenshot and the uiautomator tree. Screenshots stayed local. The
temporary worktree, its Metro and its Gradle daemon were removed afterwards; the EX1 worktree was
not touched.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2311 tests / 108 suites | `52d303f85f35` | 1 m 02 s | start 13.2 / med 47.5 / max 55.4 |
| `harness:ios` | **PASS** | 638 tests / 33 suites + isolated 6 tests / 3 suites | `52d303f85f35` (harness:ios digest) | 15 m 18 s | start 13.2 / med 6.3 / max 55.4 |
| `harness:android` | **PASS** | 695 tests / 34 suites + isolated 6 tests / 3 suites | `52d303f85f35` (harness:android digest) | 19 m 02 s | start 4.6 / med 6.1 / max 55.4 |
| `real-input:ios` | **PASS** (completed: 2 of 53 units re-run, attempt 1; from `merge/fix41`) | — | `24fd764c3353` (real-input:ios digest) | 6 m 07 s + full run 56 m 21 s | start 58.8 / med 31.0 / max 58.8 |
| `real-input:android` | missing | — | — | — | — |
| `harness:android:ComposeReattach` | **PASS** | 4 tests / 1 suites | `52d303f85f35` (harness:android digest) | 12.2 s | start 10.8 / med 10.3 / max 10.8 |

`need --for review`: `need: review is satisfied on this code tree.`

## Red proofs

- `ComposeReattach › draws a control again when it re-attaches before its new owner is created` and `… draws a Host group again …` -> run on the library without the fix (`composesUnder` at `isAtLeast(CREATED)`, i.e. `main`) -> `after the pop: box=164x126px ink=0 … expected at least 500 pixels of #FF00A0` (Host: `box=840x126px ink=0`); 2 failed, 2 passed. With the fix: 4 passed.

## Files changed

- `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`: `composesUnder` accepts any non-`DESTROYED` owner.
- `example/android/app/src/main/java/nitroui/example/NitroUiProbePackage.kt`: `popToUncreatedFragment`; owner state at re-attach in the pop's answer.
- `example/__tests__/ComposeReattach.android.harness.tsx`: two tests for the real pop order.

## Follow-ups

- None.
