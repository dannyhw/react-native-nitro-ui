# EX1 review — notes example app

**Branch:** `task/EX1-notes-example` at `3ac70f18`, base `main` `97caaf33` · **Round:** review of
round one · **Scope:** the diff, the report, the brief. Findings are checked against the code only;
the device claims in `docs/examples/notes-findings.md` are not re-run here.

## Verdict: FIX ROUND

The app is well built and most of the wiring is right: the library resolves from source, the
published package is untouched (`files` and `tsconfig.build.json` exclude `apps/`), `lock:check`
passes, the CI job copies `build-android`'s setup, and every repro screen is behind `DevOnly`.
But `check` is red on this tree because of a test the report does not name, and the change alters
the library example app's dependency tree. The Android icons also break the real-icons rule.

## `check` on this tree

One foreground run of `node scripts/gate.mjs check` on `3ac70f18` (code tree `fb3413cc7e45`):
**FAIL** after 1216 s. Every step through `test:native` passed, and `test:tooling` failed with two
files red:

- `changesets.test.js > ignores every workspace that is not the published package`: `ENOENT …
  apps/*/package.json`. This failure is caused by the branch (M3). It is also in the implementer's own
  killed run (`check-2026-11-30T23-53-58`), but the report leaves it out and describes that run as
  "no progress".
- `lease.test.js > withLock`: four tests, one of which ran for 1208 s before its timeout. That is the
  "hang". It is not caused by this branch. The branch changes nothing under `scripts/`, the file
  passes alone in 6 s, and my run overlapped a second `check` in another worktree. The test leaves a
  real `/tmp/x` directory behind, so two concurrent suites appear to contend on it (see Follow-ups).

After the other run had finished, I ran `vitest run` once with nothing else running. It took 48 s,
with 2034 tests passing and exactly one failure, the `changesets` test. Once M3 is fixed, a `check`
run with no other `check` beside it should be green.

## Findings

### Must

**M1. Pinning `react-native-gesture-handler` to 3.3.0 splits the example app's copy.**
`apps/notes/package.json:28`. `main` hoists 3.4.0, the version `example/package.json:27` asks for.
This pin makes bun hoist 3.3.0 at the root and move the example's 3.4.0 into
`example/node_modules` (`bun.lock`: the new `react-native-nitro-ui-example/react-native-gesture-handler`
entry). After that, `@gorhom/bottom-sheet` and `@storybook/react-native`, both hoisted, resolve the
root's 3.3.0 (checked with `require.resolve` from `node_modules/@gorhom/bottom-sheet`). The example
app natively links its own 3.4.0, so Storybook, where the README screenshots come from, runs the
3.3.0 JS against 3.4.0 native code. CI makes it worse: the setup action caches only the root
`node_modules` (`.github/actions/setup/action.yml:37`), so on a cache hit the nested 3.4.0 is
missing and the example builds against 3.3.0. The report's claim that the pins are "the versions
this repository already hoists" is false for this one. `expo-router` takes
`react-native-gesture-handler: "*"` as a peer. Fix: pin `3.4.0` and confirm that the lockfile ends
up with no `react-native-nitro-ui-example/...` entry.

**M2. All twelve Android icons are hand-drawn paths.** `apps/notes/assets/icons/*.xml` (add, check,
compose, flask, folder, more, move, pin, search, share, sort, trash). The project uses official
platform icons only. iOS already uses SF Symbols (`apps/notes/src/icons.ts:7-31`), so Android should
get the official Material Symbols files, through `scripts/icons/fetch-material-symbols.mjs` and its
lock, or through `@expo/material-symbols` as `docs/components/button.md:145-147` tells Expo apps to
do. The XML comment "Original geometric artwork" is wrong as a design premise. Also,
`unpin` reuses `pin.xml` (`icons.ts:15`), where Material Symbols has `keep_off`. Brief item 3 ("no
Google … icons") seems to say the opposite. Read it as "no Google branding": Material Symbols is
Android's platform icon set in the same way SF Symbols is iOS's.

**M3. `check` fails at `changesets.test.js`.** Root `package.json:168` adds the workspace `"apps/*"`.
The test reads each workspace entry as a directory (`scripts/__tests__/changesets.test.js:174-185`),
so the literal `apps/*` cannot match. `.changeset/config.json:7-11` would also need
`nitro-ui-notes-example` in `ignore`, or Changesets versions the example app. Fix without touching
tooling: list `"apps/notes"` explicitly, and add `nitro-ui-notes-example` to the changeset
`ignore`.

**M4. The report misdescribes its `check` run.** `docs/tasks/EX1.report.md`, Gates section. It says
the Vitest run "made no progress" because of machine load. The run's log shows the `changesets`
failure (M3) as well as the `lease.test.js` stall. Report a red test as red, and do not describe it as
a hang. The fix round needs one green `check`, with no other `check` running beside it.

**M5. The Android dark-mode entry blames the platform, but the app passes the attribute.**
`docs/examples/notes-findings.md` "Not library defects" says the app "passes no attribute strings as
colors — only hexes". The code says otherwise: `apps/notes/src/theme.ts:18` is
`PlatformColor('?attr/colorSurface')`, and `apps/notes/app/_layout.tsx:31` passes it to
react-native-screens as `contentStyle.backgroundColor` (and `:16` to the navigation theme). That is
the reported path, `ColorPropConverter.getColor` under `RNSScreenStackManagerDelegate`. This is an
app bug, and it is why the report has no Android dark screenshots. Fix the app: no theme-attribute
`PlatformColor` where react-native-screens converts colours, or a scheme-resolved value instead. Then
correct the entry.

**M6. Dark mode on iOS keeps the light navigation theme.** `apps/notes/app/_layout.tsx:12-18`. In dark
mode only `colors.background` is swapped into `DefaultTheme`, so `card`, `text`, `border` and
`primary` stay light, and the native-stack header is drawn from them. Start from `DarkTheme` when
`scheme === 'dark'`. The README sells "light and dark appearance".

**M7. The editor grabs focus again after every autosave and every pin toggle.**
`apps/notes/app/editor/[noteId].tsx:81-85`. The effect depends on `note`, and that object changes
whenever `saveNoteBody` (it stamps `updatedAt`) or `setPinned` runs. So 150 ms after each save, or
after the `Switch` is flipped, `focus()` fires again. The keyboard reopens after the user dismissed
it, and flipping the switch brings the keyboard up. The effect also focuses every existing note it
opens, though its comment says compose screens. Fix: key it on `field` and `note?.id`, or run it once.

**M8. The README claims both platforms, and iOS crashes past Folders.** `README.md:1429-1430` says
"the whole set doing ordinary work on both platforms, in light and dark appearance". Finding 1 means
an iOS user cannot open a folder, and dark appearance is broken on Android (M5). Until finding 1 is
fixed in the library, make the claim true or narrow it, for example by keeping the iOS header
without a `Menu`. The orchestrator decides which. The section is otherwise right for app developers,
with no internals and no task IDs.

### Nice

**N1. Two library citations in the findings point at the wrong lines.** `notes-findings.md`, finding
1, cites `ios/core/NitroSwiftUIHost.swift:465`, which is the `attachToContainerIfNeeded()`
declaration. `parent.addChild(hostingController)` is at `:472`, and `didMoveToWindow` at `:167`.
Finding 2 cites `NitroComposeHost.kt:441`, which is a `// MARK: - View lifecycle` comment. The
detach-strategy note is at `:341`, and `onDetachedFromWindow` at `:463`.

**N2. The deferral result is filed under Unconfirmed, and it contradicts finding 1.** The second
Unconfirmed bullet in `notes-findings.md` ("Deferring the control does not dodge it") belongs to
finding 1. It weakens that finding's "Why", which blames containment during the window move, while
the report states the same result as settled. Move it into finding 1 and make the two agree.

**N3. Deleting a folder is two statements with no transaction.** `apps/notes/src/db.ts:176-179`.
Wrap them in `withTransactionAsync`. `ON DELETE CASCADE` with `foreign_keys = ON` already removes the
notes.

**N4. Compose leaves an empty note behind.** `apps/notes/app/notes/[folderId].tsx:85-90` inserts the
row before anything is typed. Back out without typing and a blank "New note" stays. Notes apps throw
empty notes away when the editor closes.

**N5. Deleting from the editor briefly shows "This note is gone".**
`apps/notes/app/editor/[noteId].tsx:215-220`. The optimistic delete re-renders the screen before
`router.back()` pops it, and the unmount flush then sends an `UPDATE` for the deleted id. Pop first,
or skip the flush once the note is deleted.

**N6. Three header buttons are defined inside render.** These produce the
`react(no-unstable-nested-components)` lint warnings at `apps/notes/app/editor/[noteId].tsx:145`,
`app/repro/header-menu.tsx:25` and `app/repro/header-controls.tsx:26`. Memoize them as the notes
list does (`[folderId].tsx:92-112`).

**N7. Report wording.** `docs/tasks/EX1.report.md` still has the `` `need --for review`: <!-- need --> ``
placeholder line. The CI job runs on pushes to `main`, on pull requests and in the merge queue, the
same triggers as `build-android`, not on every push of every branch. Say that.

## Checked and fine

- Published package: `files` excludes `apps/`, `tsconfig.build.json` includes only `src`, and
  `prepare`/publint/manifest read the package root. Nothing in `apps/` reaches the tarball.
- `lock:check` passed. Apart from M1, the Expo pins match versions already in `main`'s lock (`expo`
  58.0.17, `react` 19.3.0, `react-native` 0.88.0, `reanimated` 4.7.1, `worklets` 0.13.0,
  `safe-area-context` 5.10.1). `react-native-screens`, `expo-router` and `expo-sqlite` are new, not
  hoisted.
- The CI job mirrors `build-android`'s setup (pinned action SHAs, JDK 17, license accept, basic
  Gradle cache), and the APK upload has `if-no-files-found: error`.
- All twelve repro screens render through `DevOnly`. In a release build the routes still exist and
  can be deep-linked, but they show only the placeholder. The flask button is behind `__DEV__`.
- Every nitro-ui prop passed type-checks against the public API. The public components take optional
  props, so `T | null` applies to Hybrid View specs, not to this app.

## Follow-ups (not for this round)

- `scripts/__tests__/android-icons.test.js` guards only `example/` icon folders, so `apps/*` icons are
  outside the real-icon guard. That is tooling, owned by the audit thread.
- `scripts/__tests__/lease.test.js` `withLock` appears to touch the real `/tmp/x` despite its fake
  fs. Two `check` runs on one machine then stall it for about 20 minutes and fail four tests. It
  passes alone. That is tooling, for the audit thread.
- `apps/**` sits outside the digest path prefixes and counts as both platforms (the report already
  raises this).
