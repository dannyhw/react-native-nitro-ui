# EX1 — a notes example app, built with nitro-ui, that stays working

**Kind:** docs (example app) · **Devices:** both ·
**Budget:** 6 h for round one (no finished task of this kind yet; a component task's median, since
this is about as much code with no native work)

## Goal

Someone evaluating nitro-ui can open `apps/notes`, run a complete, realistic Expo notes app
(folders → notes list → editor, search, pin, move, delete) on iOS and Android, and see every control
nitro-ui offers doing real work; and the app cannot silently break, because the repo's checks cover it.

## Why

Owner request: real-world example apps (a notes app first; a messages app and a stays-booking app
later) in this monorepo, kept working, and used to find nitro-ui defects that real apps hit.

## Behaviour

1. `apps/notes` is an Expo SDK 58 app (expo-router native stack, TypeScript strict, `expo-sqlite`,
   seeded folders and notes on first launch), a workspace of the root `package.json`, that resolves
   `react-native-nitro-ui` to this repo's `src/` (the `react-native-nitro-ui-source` condition, as
   `example/` does), so it always runs against the current library, never a copy.
2. Screens: Folders (grouped list with counts, new / rename / delete folder); Notes list (pinned
   section first, title + date + first line per row, live search, sort menu, compose button,
   long-press menu with Pin / Move / Delete and a confirmation before delete); Editor (multi-line,
   first line is the title, debounced autosave, header menu with pin / move / delete / share);
   Move-to-folder sheet. Every control with a nitro-ui equivalent (`Form`, `ListItem`,
   `SearchField`, `IconButton`, `Menu`, `ContextMenu`, `ConfirmationDialog`, `AlertDialog`,
   `TextField`, `BottomSheet`, `Switch`, `Button`) is the nitro-ui one.
3. The app is original: a generic name, no Apple or Google names, logos, icons or artwork. Platform
   conventions (large titles and a bottom toolbar on iOS, Material 3 on Android) are the point.
4. `node scripts/gate.mjs check` typechecks and lints `apps/notes`; a type error put in the app
   makes `check` fail.
5. CI builds the notes app's Android debug APK on every push, so a library change that breaks its
   native build goes red on CI.
6. `docs/examples/notes-findings.md` lists each nitro-ui defect found while building the app (see
   Decided already); the README gets one short "Examples" section linking to `apps/notes`.

## Proof

- `node scripts/gate.mjs check` passes, and fails with a deliberate type error in `apps/notes`
  (red proof line in the report).
- The app builds and runs from a dev build on a leased iOS simulator and Android emulator. With
  agent-device, walk on each platform: create folder, create note, type, back (title shows), search
  finds it, pin it (moves to pinned), move it, delete it. Screenshots of every screen on both
  platforms, plus the notes list in dark mode, saved outside the repo; paths in the final message.
- The new CI job's steps, run locally (the same commands), produce an APK.
- `node scripts/gate.mjs need --for review` prints nothing missing.

## Out of scope

- Any change to the library (`src/`, `ios/`, `android/`, `cpp/`). A defect is a finding, not a fix.
- The messages and stays apps; Expo server, SQLite backend and Better Auth belong to those.
- Gate, lease or digest tooling. If the app's files change device-gate digests in a way that costs
  merges, that is a follow-up line, not a fix.
- An iOS CI build of the app (follow-up), app icons and splash beyond Expo defaults.

## Decided already

- Location `apps/notes`; later apps go beside it in `apps/`. Add `apps/*` to the root workspaces.
- Local-first: no backend, no auth. Lists of many rows use `FlatList` with `ListItem` rows.
- Workarounds in app code are allowed; each one is a finding. Never patch nitro-ui in the app or in
  `node_modules`.
- Findings entry: title, component, platform(s), kind (bug / missing feature / docs / papercut);
  the smallest repro, also as a screen at `apps/notes/app/repro/<slug>.tsx` behind a dev-only
  route; expected vs actual; screenshots (local paths, not committed); and why it is nitro-ui, not
  the app: it reproduces with no app styling, and where possible the platform control or RN core
  behaves correctly in the same situation. Cite the library source line when the cause is found.
  What would not reproduce in isolation goes under "Unconfirmed". The orchestrator files issues;
  never write to GitHub.
- The README section is for app developers: what the app shows and how to run it, nothing internal.

## Context

- `example/metro.config.js`, `example/package.json` and `scripts/check-steps.mjs` (the typecheck
  step's includes) show how a workspace app consumes the library from source.
- `.github/workflows/ci.yml` `build-android` is the pattern for the new job.
- `README.md` "Usage" and `docs/components/*.md` for each component's API.

## Fix round 2 (last round)

Main now carries the fixes for findings 1 (#145, iOS header `Menu` crash), 2 (#148, Android
controls blank on return) and the Android app-bar icons in night mode (#153, IconButton content
colour; the "Unconfirmed" app-bar entry). Scope:

1. Rebase on `main` (use `refs/heads/main`). Resolve conflicts in `docs/tasks/STATUS.md` and
   `FOLLOWUPS.md` by taking main's text; this branch adds nothing to them.
2. Walk the app on both platforms, light and dark: folders list, a folder's notes, compose, edit,
   pin/unpin, move, delete, search, sort menu, header buttons, back navigation. With the iOS crash
   fixed, iOS gets its first full walk. Fix whatever is the app's own fault, including any text or
   surface that is unreadable in dark mode (body text on the compose/editor and repro screens drew
   dark on dark in round one's shots).
3. Update `docs/examples/notes-findings.md`: findings 1 and 2 and the app-bar entry say fixed on
   main with the pull request (#150, #151, #154) and what the walk showed; remove any workaround the
   app kept for them. Anything new the walk finds is a finding entry as before, with a repro screen.
   Settle the `ListItem` double-label entry with a raw `uiautomator dump` (file it as confirmed or
   drop it).
4. The README section says what the app does on each platform now, from the walk; no "needs a
   restart" or "dies" claims that are no longer true.

Proof: screenshots of each screen in both appearances on both platforms (local only, listed by
path in the report); `check` green; `need --for review` prints nothing missing. Budget 4 h.

## Fix round 3 (extra round, approved by the owner)

Main now also carries the Android pop fix (#148 closed again). Scope, from `docs/tasks/EX1.review-2.md`:

1. Rebase on `refs/heads/main`; STATUS/FOLLOWUPS conflicts take main's text.
2. The review's three Must items: the doubled "Development client overlay" bullet; the iOS
   content-under-the-bar entry moves to "Not library defects" with its cause (no
   `contentInsetAdjustmentBehavior="automatic"` on the list under a large-title header) and the
   app gets that real fix (search row in the list header, large title back) instead of the plain
   bar; the #148 retest text states it is fixed on main by the pop fix, with what the walk shows.
3. A new finding, with its repro screen (`apps/notes/app/repro/multi-line-editor.tsx`): on iOS a
   multi-line `TextField` with `flex: 1` centres its text vertically; on Android it starts at the
   top. Confirm against a plain RN `TextInput multiline` in the same layout.
4. Walk Android on the fix: a note opened and closed, folders back and forth, both appearances.
   The README drops the "restart after going back" caveat if the walk shows it is gone. Finish the
   uncovered items from round 2 if the budget allows: iOS long-press/sheet/delete on the notes
   list, and the three Android light retakes.

Proof: screenshots per screen and appearance (local paths in the report); `check` green;
`need --for review` prints nothing missing. Budget 3 h.
