# EX1 review — fix round 2

**Branch:** `task/EX1-notes-example` at `acd29c18`, base `main` `44abb674` · **Scope:** the
round-two diff (`apps`, `docs/examples`, `README.md`), the report's "Fix round 2", and two device
claims re-run independently: #148 on Android and the iOS app-bar overlap.

## Verdict

The app-side work in this round is sound, and the report's central device claim holds: **#148
still reproduces on `main`'s fix, from a clean build.** The cause is in the library, not the app,
and it is found below. The iOS app-bar overlap is the app's own fault, not nitro-ui's, and the
plain-bar workaround does not fix it. The findings doc needs the corrections listed under Must.

## Must

1. `docs/examples/notes-findings.md:196` — the "Development client overlay" bullet is pasted
   twice into one line (`- **Development client overlay:**- **Development client overlay:** …`).
2. `docs/examples/notes-findings.md:204-211` (Unconfirmed, iOS) — the entry's reasoning is
   contradicted on device, and it mixes two unrelated symptoms:
   - The overlap is the app's own layout (see "iOS app bar" below). Move it to "Not library
     defects" with the cause. The fix that works is to put the search row in the list's
     `ListHeaderComponent` and give the `SectionList` `contentInsetAdjustmentBehavior="automatic"`.
     Then the notes list can keep its large title, and `headerLargeTitle: false` at
     `apps/notes/app/_layout.tsx:40` can go.
   - "Plain bar … reads correctly" is false on this run: with the branch exactly as committed, the
     notes list draws its search field under the status bar and its first row under the bar
     (`i1-list-plainbar.png`). The workaround hides nothing and fixes nothing, so remove it or
     replace it with the real fix.
   - The editor body "starting far below the top of its own box" is not an inset at all. A
     `multiline` `TextField` given `flex: 1` (`apps/notes/src/theme.ts:84`) draws its text
     vertically centred in the box on iOS (`i5-editor.png`: text at mid-screen, the header and
     the Pin row in place). On Android the field sizes to its text and starts at the top. That is a
     probable library defect, or at least a platform difference that
     `docs/components/text-field.md:31` ("Grows with its text") does not describe. Give it its own
     finding entry, using the existing `apps/notes/app/repro/multi-line-editor.tsx` as the repro,
     rather than leaving it under the app-bar entry.
3. `docs/examples/notes-findings.md:96-103` (finding 2, "Retest on `main`") — add the cause found
   here, so the issue can be reopened with evidence: the fix's dispose-on-attach is skipped because
   the new fragment's view owner is still `INITIALIZED` when the screen re-attaches (below). Also
   drop "One pop back to the Folders screen did draw its rows, so #151 changed something here".
   In two runs here the Folders screen came back blank too (`e4-folders-return.xml`: only the
   title node `Notes` and the Tools button remain).

## Nit

- `apps/notes/README.md:41` says "iOS gets large titles". Only the Folders screen has one; the
  notes list, the editor and the repro index turn it off. The line is true again once Must 2 lands.
- `README.md:1437-1443`: the Android bullet is accurate for today's `main`. Once the library fix
  below merges it becomes false, and it must change in the same PR.

## #148 on Android — still reproduces; cause found

**Build provenance.** Ran `expo prebuild --clean --platform android` and then `assembleDebug` from
`apps/notes`. Prebuild deletes `android/`, so this is a full rebuild: BUILD SUCCESSFUL 03:54Z,
`:react-native-nitro-ui:compileDebugKotlin` ran, and `NitroComposeHost.class` was written 03:52
and contains `compositionOwnerDestroyed` (the #151 field). APK sha1 `be0f6d52…`, installed on
leased `emulator-5570` at 04:36. JS was served from this worktree by Metro.

**Repro, clean build.**
- `nitrouinotes://repro/frozen-a` → tap "Open screen B" → back. Before the push, `uiautomator dump`
  lists the `EditText 'still here'` and rows `Row one`, `Row two` and `Open screen B`. After the
  pop it lists only the two React Native `TextView`s and the app bar (`b3-frozen-a-return.png`,
  `.xml`). The screenshot is empty below the text.
- Folders → Personal → Groceries → back: the list keeps `PINNED` and `NOTES` (React Native
  `Text`) and loses the search field, every row, Sort and New note (`e3-list-return.png`). One
  more back shows the Folders screen with no rows (`e4-folders-return.xml`).

**Cause.** A scratch build added logs to `NitroComposeHost.onAttachedToWindow` and to the owner
observer (patch `instrument.patch`, source reverted afterwards, `git status` clean). On the push,
every host on screen A logs `ON_DESTROY … owner=FragmentViewLifecycleOwner@185541736`. On the pop:

```
attach host=SearchFieldHost@251952011 hosted=false tree=FragmentViewLifecycleOwner@117418185
  state=INITIALIZED watched=185541736 destroyed=true composesUnder=false
attach host=ListItemHost@258239861 … state=INITIALIZED … destroyed=true composesUnder=false
```

So the view is re-attached, a new owner is seen, and the destroyed-owner flag is set. But
`composesUnder(treeOwner)` (`NitroComposeHost.kt:417`) requires `isAtLeast(CREATED)`. A
fragment's view `LifecycleOwner` is still `INITIALIZED` when FragmentManager adds the view to its
container, because it is moved to CREATED later, in the fragment's activity-created step. So
`disposeComposition()` at `NitroComposeHost.kt:506` is skipped every time on a real
react-native-screens pop. Then `compositionOwnerDestroyed` is cleared, and the dead composition
stays. Nothing is recomposed, and nothing ever will be.

**Fix, verified.** The same scratch build, with the condition widened to "not DESTROYED" behind a
flag file, logs `dispose-on-attach` for each host on the pop. Then frozen-a comes back whole (the
`EditText` and all three rows are in the dump, `g3-fix-return.xml`). The notes list after a note,
and the Folders screen after the list, both come back with every row, the search field and both
app-bar buttons (`cmp-list.png`: clean build left, fix right). Compose itself defers
`setContent` until an `INITIALIZED` owner reaches CREATED, so composing under one is safe. Only
`DESTROYED` must be excluded, which is what the guard exists for. Suggested change:
`owner == null || owner.lifecycle.currentState != Lifecycle.State.DESTROYED`.

**Why the harness test passes.** `ComposeReattach.android.harness.tsx` drives
`NitroUiProbe.popToNewFragment`. Its `attachToFragment`
(`example/android/app/src/main/java/nitroui/example/NitroUiProbePackage.kt:719-726`) moves the new
owner to CREATED → STARTED → RESUMED *before* `container.addView(host)`. So at attach the owner is
`RESUMED`, `composesUnder` is true, and the dispose runs. A real fragment attaches under an
`INITIALIZED` owner. The fixture models the owner switch but not this state. The fixture should
attach under an `INITIALIZED` owner and move it to RESUMED afterwards. Then the test goes red on
today's `main` and green with the change above.

## iOS app bar — the app's fault, not nitro-ui's

Device: leased "nitro-ui B" (iOS 27.0), the existing `Notes.app` debug build (02:43). JS came
from this worktree.

- Plain React Native `Text` is affected exactly like the library's controls. On
  `repro/frozen-a`, the two RN text lines draw at y≈0 under the status bar, and the bar's large
  title draws over `Row one` (`i4-top.png`). No nitro-ui code places the screen's content.
- Why: with `headerLargeTitle` on iOS, expo-router's native stack makes the header `translucent`
  (`node_modules/expo-router/build/react-navigation/native-stack/views/useHeaderConfigProps.js:235`).
  On iOS 26+, react-native-screens applies no top safe-area edge for a translucent header
  (`react-native-screens/src/components/ScreenStackItem.tsx:328-329`). The content is then
  expected to scroll under the bar through a `ScrollView` with
  `contentInsetAdjustmentBehavior="automatic"` (react-native-screens README). React Native's
  scroll views default to `Never`
  (`react-native/React/Fabric/Mounting/ComponentViews/ScrollView/RCTEnhancedScrollView.mm:37`).
  The app sets that prop nowhere (`grep` of `apps/notes/app` and `src`: no hit). `Form` screens
  look right because SwiftUI's `List` takes the safe area itself.
- Tried on device (temporary edits, reverted): with the large title back on the notes list, the
  search row and first row sit under the bar (`i2-list-largetitle.png`). With the search row moved
  into `ListHeaderComponent` and `contentInsetAdjustmentBehavior="automatic"` on the
  `SectionList`, the large title, the search field and every row lay out correctly
  (`i3-list-largetitle-inset.png`; the three side by side in `cmp-ios.png`).

## Diff review, other

- App fixes in scope look correct. `note-row.tsx` drops the `accessibilityLabel` that repeated the
  slots. The settled double-label entry matches a raw dump (each row's `content-desc` is the
  library's own joined slots, e.g. `Groceries, Olive oil, …, 3h`). The editor's header menu takes
  the overlay indent. The repro screens' text colours are readable in dark mode on Android.
- No workaround is left that hides a library bug without a finding, apart from the iOS
  plain-bar one, which hides nothing (Must 2).

## Evidence location

Screenshots, `uiautomator` dumps, the instrumentation patch and the two APKs are in a local
scratch directory (`ex1v/shots/`, `ex1v/instrument.patch`, `ex1v/notes-{clean,instr}.apk`). They
are not committed.

## Follow-ups

- Library: fix `composesUnder` as above. Change the `ComposeReattach` fixture to attach under an
  `INITIALIZED` owner, and show it red on today's `main` first.
- Library: decide whether a `multiline` `TextField` taller than its text should top-align on iOS
  as it does on Android (Must 2, third point).
