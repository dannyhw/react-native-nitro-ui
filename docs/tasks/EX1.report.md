# EX1 — a notes example app, built with nitro-ui, that stays working

**Branch:** `task/EX1-notes-example` (from `main` at `97caaf33`) · **Round:** 1 of up to 3 ·
**Lease:** `EX1-vcygq` (`nitro-ui A` + `emulator-5574` / Metro `8295` + `9295`)

## Summary

`apps/notes` is an Expo SDK 58 notes app that resolves `react-native-nitro-ui` to this repo's
`src/`, is a workspace of the root `package.json`, is typechecked and linted by `gate.mjs check`,
and has a CI job that builds its Android debug APK on every push. Folders → notes list → editor
work on Android, with every control the brief named taken from the library: `Form`, `ListItem`,
`SearchField`, `IconButton`, `Menu`, `ContextMenu`, `ConfirmationDialog`, `AlertDialog`,
`TextField`, `BottomSheet`, `Switch`, `Button`. Notes live in `expo-sqlite`, seeded on first launch;
autosave is debounced and flushed on blur and unmount. Two decisions a reviewer needs:

- **Versions are pinned, not floating.** The app depends on the exact `expo`/`react-native`/
  `react-native-screens` versions this repository already hoists. A patch-level skew
  (`expo-sqlite` 58.0.18 against core 58.0.24) produced `Failed to materialize module
  'ExpoSQLite': Shared class NativeDatabase (id 3) is not registered` at launch, so the pins are
  load-bearing and `expo.install.exclude` keeps `expo prebuild` from floating them back. Native
  projects are CNG-generated and gitignored, as in `bench/`.
- **The app is not finished on iOS.** `docs/examples/notes-findings.md` finding 1 is a crash: a
  `Menu` in a screen's app bar kills the process as the screen appears, on a root screen and a
  pushed one alike. The notes list and the editor both have one, so on iOS the app reaches the
  Folders screen and no further. Three crash reports agree on `NitroSwiftUIHost
  .attachToContainerIfNeeded()` called from `didMoveToWindow()`. The same `Menu` in the body of the
  same screen is fine, and mounting it 250 ms or 700 ms after the screen arrives still crashes, so
  the trigger is the app bar itself, not the transition. No library change was attempted; the app
  has no workaround either, because none was found.

Done: the whole Android walk (create folder, create note, type, back, search, pin, move, delete,
long-press menu), screenshots, findings, CI job proven locally end to end (its commands produced
`app-debug.apk`), `check` covering the app with a red proof. Not done, all of it budget: iOS
screens past Folders (blocked by finding 1), Android screenshots in dark mode (blocked by the
`?attr/colorSurface` load failure recorded under "Not library defects"), and the two device harness
gates that `need --for review` asks for — see the table and the follow-up about `apps/**` counting
as both platforms.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **FAIL** | 272 tests / 28 suites | `fb3413cc7e45` | 21 m 45 s | start 2.5 / med 3.0 / max 7.3 |
| `harness:ios` | missing | — | — | — | — |
| `harness:android` | missing | — | — | — | — |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
`need --for review`: **3 gate(s) missing for review: check, harness:ios, harness:android**.

The `check` row is a run I stopped, not a suite that failed. Every step before `test:tooling`
finished green — 272 tests over 28 suites, `test:native` included — and the vitest run inside
`test:tooling` then made no progress for 20 minutes while another task's `xcodebuild` test run and a
Gradle daemon were live on this machine. It was killed rather than left holding the `check` lock, so
this tree has no green `check` row yet, and the two harness gates were not reached inside the budget.


`need --for review`: <!-- need -->

## Red proofs

- `gate.mjs check` -> `export const gateRedProof: number = 'notes';` appended to
  `apps/notes/src/theme.ts` (a format-clean mutation, so it is the typechecker that fails) ->
  `apps/notes/src/theme.ts(72,14): error TS2322: Type 'string' is not assignable to type 'number'`,
  `gate: check FAIL`.
- No test file was added, so the CI job `build-notes-android` has no mutation record: its commands
  were run locally and ended with `assembleDebug` writing its debug APK, and its red state was
  not demonstrated. Its proof is that the build fails if the app's native build breaks, which is the
  same mechanism `build-android` already relies on.
- The findings' probes are repro screens rather than assertions: `apps/notes/app/repro/header-menu.tsx` kills the
  iOS process (three crash reports on one stack), `apps/notes/app/repro/body-menu.tsx` does not, and
  `apps/notes/app/repro/frozen-a.tsx` draws its React Native text and none of its hosted controls after a push and
  a pop. Screenshots are local.

## Files changed

- `apps/notes/`: the app — `app/` routes (Folders, notes list, editor, `repro/` probes), `src/`
  (store, db, sheets, rows, theme, icons), `assets/icons/`, config, README.
- `package.json`, `tsconfig.json`, `.gitignore`: the workspace entry, the app's place in
  typechecking, generated native projects ignored.
- `.github/workflows/ci.yml`, `.github/actions/setup/action.yml`: `build-notes-android`, and the
  setup cache key now hashes `apps/*/package.json`.
- `docs/examples/notes-findings.md`, `README.md`: findings, and one "Examples" section.

## Follow-ups

- `apps/**`: outside the path prefixes in `scripts/gate-core.mjs`, so any change under `apps/`
  counts as both platforms and asks for both harness gates on every merge.
- CI: no iOS build of the app, as the brief said; the Android job's red state is unproven.
- `apps/notes/app/repro/` is a development-only route map; if an example app ever ships, it and the
  flask button leave with it.
- The app pins Expo versions exactly; a bump to the repo's Expo SDK has to move them together.

## Questions for orchestrator

- Findings 1 (a `Menu` in an app bar crashes iOS) and 2 (a screen returns with its controls blank on
  Android) both stop the example app being usable, and neither has an app-side fix. Recommendation:
  file these two first, and treat the rest of the findings list as ordinary queue.
- The Android harness gates could not run inside this budget because `apps/**` asks for both
  platforms. Recommendation: leave them for the review round rather than narrow the path mapping in
  this pull request.
