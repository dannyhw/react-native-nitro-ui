# EX1 — a notes example app, built with nitro-ui, that stays working

**Branch:** `task/EX1-notes-example` (from `main` at `97caaf33`) · **Round:** 1 of up to 3 ·
**Lease:** `EX1-vcygq` (`nitro-ui A` + `emulator-5574` / Metro `8295` + `9295`)

## Summary

`apps/notes` is an Expo SDK 58 notes app that resolves `react-native-nitro-ui` to this repo's
`src/`, is a workspace of the root `package.json`, is typechecked and linted by `gate.mjs check`,
and has a CI job that builds its Android debug APK on the triggers `build-android` uses: pushes to
`main`, pull requests and the merge queue. Folders → notes list → editor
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

The generated table is the one in fix round 1 below. What round one did, written straight:

`check` reached `test:tooling` with every earlier step green — 272 tests over 28 suites,
`test:native` included — and went red there on
`changesets.test.js > ignores every workspace that is not the published package`
(`ENOENT … apps/*/package.json`), which this branch's `apps/*` workspace entry caused. A red test,
not a hang, and the report should have said so at the time. That run also stalled 1208 s inside
`lease.test.js > withLock` before its timeout: the file passes alone, this branch changes nothing
under `scripts/`, and the suite leaves a real `/tmp/x` directory behind, so two `check` runs on one
machine contend on it. Both are dealt with in fix round 1 — the workspace is named exactly, and the
stray `/tmp/x` is gone.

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
## Fix round 1

- **M2** Android now draws official Material Symbols (`@expo/material-symbols`); unpin gets
  `keep_off`; iOS keeps SF Symbols.
- **M1, M3** the workspace names `apps/notes`, which Changesets now ignores — the red
  `changesets.test.js` — and gesture-handler is back to 3.4.0, so no nested copy is left.
- **M5, M6** no theme-attribute string survives, dark starts from `DarkTheme`, and round one's
  not-done list is superseded. Night mode exposed the sheets' own titles carrying no colour — fixed —
  and a library bug: an app-bar control keeps the light palette, recorded.
- **M7, N3–N6** one caret request per compose screen; a compose note closed empty is deleted; a
  folder delete is one transaction; the editor pops before it deletes; header buttons build outside
  render.
- **M4, N1, N2, N7, M8** citations re-pointed, the deferral result moved into finding 1, the spinner
  role recorded as deliberate, four findings link their issues, and the README claims only what a
  device showed — Android needs a restart after any return, iOS dies opening a folder.

Both appearances walked on `emulator-5574` and `nitro-ui A`; screenshots under `/tmp/ex1-shots/`.
`harness:ios` was red until the simulator was set back from dark — the harness reads the default
appearance. Round one's three gates went green on tree `8b1e84209d25`; the ledger table at the end
of this report is the one this round generated.

## Fix round 2

Rebased on `main` (`44abb67`); `STATUS.md` and `FOLLOWUPS.md` took main's text.

For the first time iOS reaches the notes list: it pushes with its sort `Menu` in the bar, the menu
opens, and a note opens in the editor — #150 holds. The night-mode app-bar ink holds too (#154), on
the repro screen and inside the app. **Finding 2 does not hold**: on #151 the `frozen-a` repro still
comes back with its `SearchField` and rows missing from the pixels and from the accessibility tree,
and so does Folders → a folder → a note → back. The findings doc keeps #148 open and the README
still says Android needs a restart.

The app's own faults: a raw `uiautomator dump` closed the `ListItem` double-label entry — a row's
`content-desc` was the label the app itself passed, so that prop is gone — and the editor's header
menu now takes the development-overlay indent too.

iOS draws a screen's own content above the app bar, `Form` screens excepted; one app change made the
notes list readable enough to walk, and the cause is recorded under Unconfirmed rather than guessed
at. Screenshots, both appearances on both devices: `/tmp/ex1r2/shots/`.

Gates:

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2311 tests / 108 suites | `2bf55eadb794` | 1 m 08 s | start 74.4 / med 61.7 / max 74.4 |
| `harness:ios` | **PASS** (completed: 1 of 33 units re-run, attempt 1) | 8 tests / 1 suites | `2bf55eadb794` (harness:ios digest) | 18.4 s + full run 17 m 08 s | start 5.9 / med 6.9 / max 6.9 |
| `harness:android` | **PASS** | 693 tests / 34 suites + isolated 6 tests / 3 suites | `2bf55eadb794` (harness:android digest) | 18 m 57 s | start 4.9 / med 6.4 / max 12.6 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |

## Fix round 3

Rebased on `main` (`bc69ac2`, with the Android pop fix); no conflicts. Both notes apps were rebuilt
from a clean `expo prebuild` after the rebase.

- **Must 1** the doubled overlay bullet is one bullet.
- **Must 2** the iOS overlap moves to "Not library defects" with its cause. The notes list puts its
  search row in the `SectionList` header with `contentInsetAdjustmentBehavior="automatic"`, and
  keeps its large title: the title, search field and rows lay out correctly in both appearances.
  A plain bar does not help on iOS 27 either, so the multi-line repro uses the same inset.
- **Must 3 / #148** finding 2 records why the first fix missed, and that the pop fix holds: on
  Android, `frozen-a`, a note opened and closed, and folders back and forth all return whole, in
  light and dark. The README drops the restart caveat.
- **New finding 6** a multi-line `TextField` with `flex: 1` centres short text on iOS, where RN's
  `TextInput` starts at the top; Android top-aligns but ignores the style's horizontal padding.
- **Round-2 leftovers** iOS long-press menu, move sheet and delete dialog work; Android light shots
  retaken.

Screenshots: `/tmp/claude-501/…/scratchpad/shots/` (local).
