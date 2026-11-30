# nitro-ui findings from the notes example app

Found while building `apps/notes`. One entry per defect: what it is, the smallest repro, expected
against actual, and why it belongs to the library rather than to the app. Each repro is also a
screen under `apps/notes/app/repro/<slug>.tsx`, reachable from the flask button on the Folders
screen in a development build. Screenshots stay local and are not committed.

## 1. A `Menu` used as a header button crashes the app on iOS

- **Component:** `Menu`
- **Platform:** iOS
- **Kind:** bug (crash)

**Repro.** `apps/notes/app/repro/header-menu.tsx` — one `Menu` and nothing else on the screen:

```tsx
<Stack.Screen
  options={{ title: 'Menu only', headerRight: () => <Menu title="Sort" variant="text" group={group} /> }}
/>
```

Push that screen from any other and the process dies as the screen appears. Replacing the header's
own button on the Folders screen (a root screen, never pushed) crashes it at launch too, so it is
not about pushing. The app bar is what matters.

**Expected.** The menu button appears in the app bar and opens on press.
**Actual.** The app terminates: `EXC_BREAKPOINT (SIGTRAP)` from an Objective-C exception raised
inside `NitroSwiftUIHost.attachToContainerIfNeeded()` called from `didMoveToWindow()`. Three
crash reports, same first frames.

**Why it is nitro-ui.** Every frame above UIKit is the library's: the host runs
`parent.addChild(hostingController)` from `didMoveToWindow`
(`ios/core/NitroSwiftUIHost.swift:465`), which is while UIKit is still moving the view hierarchy —
the crash log's own frames are `_didMoveFromWindow:toWindow:` inside `_postMovedFromSuperview:`.
In the same build, the same `Menu` in the **body** of the same pushed screen works
(`apps/notes/app/repro/body-menu.tsx`), a `Menu` with no app styling behaves the same as one with
it, and React Native's own `Pressable` in the same `headerRight` is fine. `headerLargeTitle: false`
does not change it. The example app cannot show a sort or more menu in any app bar on iOS because
of this, which is the reason its list and editor screens are missing from iOS.

## 2. A screen comes back with its controls blank (Android)

- **Component:** every hosted control — seen on `ListItem`, `SearchField`, `IconButton`, `Menu`
- **Platform:** Android
- **Kind:** bug

**Repro.** `apps/notes/app/repro/frozen-a.tsx`: two React Native `Text` lines, a `SearchField`,
three `ListItem` rows, then a link to a second screen. Push the second screen and pop back.

**Expected.** The screen returns exactly as it was left.
**Actual.** The React Native text is still there and the app bar still draws. Everything hosted is
invisible — not laid out wrong, simply not drawn, and the space it occupied is empty. Scrolling the
screen does not bring it back, and it never comes back on its own: only a remount of the screen
fixes it. In the app this makes the notes list unreadable after opening and leaving a note, which
is the everyday path in a notes app.

**Why it is nitro-ui.** It is not React Native losing the screen: plain `Text` in the same view
tree survives the same pop in the same screenshot. It is not `freezeOnBlur` either — the app set
`freezeOnBlur: false` on the stack and it made no difference, so the app dropped that again. The
host keeps its composition across a detach/attach cycle and does not restart it
(`android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt:441` disposes the
composition with the lifecycle it is armed with); the cause inside the host was not identified.

## 3. No way to focus a field when it appears

- **Component:** `TextField`, `SearchField`
- **Platform:** both
- **Kind:** missing feature

**Repro.** `apps/notes/app/repro/text-field-auto-focus.tsx`: a `TextField` focused on mount against
a React Native `TextInput` with `autoFocus`. The React Native one holds the caret; the library one
does not, and there is no `autoFocus` prop or documented way to get it.

**Expected.** A field that opens with the screen, or in a sheet that just opened, takes focus.
**Actual.** `focus()` has to be called by hand, and only works some time after presentation, so the
app guesses a delay (`useFocusWhenPresented` in `apps/notes/src/sheets.tsx`, and the editor's
150 ms effect). Too short and the caret is lost; too long and the caret arrives after the user has
already tapped elsewhere. `docs/components/text-field.md` lists the limitation under Limits.

## 4. `ListItem` slots never wrap

- **Component:** `ListItem`
- **Platform:** both
- **Kind:** missing feature

**Repro.** `apps/notes/app/repro/list-item-row-height.tsx`: one `ListItem` with a long `subtitle`
above a React Native `Text numberOfLines={3}` with the same string. The `Text` wraps to three
lines; the item stays on one and truncates.

**Expected.** A row grows to fit its text, or takes a documented line count.
**Actual.** Each slot is a single line. A notes list therefore shows one line of each note's body —
notes apps show two or three, which is the whole point of the row.

## 5. `Menu`'s trigger announces as a spinner (Android)

- **Component:** `Menu`
- **Platform:** Android
- **Kind:** papercut (accessibility)

**Repro.** Any `Menu`, e.g. the notes list's sort menu
(`apps/notes/app/notes/[folderId].tsx`). An accessibility tree dump reports the trigger as
`[spinner] "Sort"`; the same control on iOS reports `[popupbutton] "Sort"`. A spinner is neither
tappable information nor what VoiceOver/TalkBack should read.

## Not library defects

These cost the app time and are recorded so nobody re-investigates them here.

- **Android, dark mode:** the app cannot load while the system is in dark mode. Cold start in
  night mode, and a live light→night switch, both end on the development error screen with
  `JSApplicationCausedNativeException: ColorValue: None of the paths in the resource_paths array
  resolved to a color resource.` for `?attr/colorSurface`, from `ColorPropConverter.getColor` under
  `RNSScreenStackManagerDelegate`. No nitro-ui frame appears, and the app passes no attribute
  strings as colors — only hexes. This is why there are no Android screenshots in dark mode.
- **Development client overlay:** the Expo development client's floating tools button sits over the
  right end of the app bar and swallows header taps. The app indents its own header buttons by
  `paddingEnd: __DEV__ ? 60 : 0` (`apps/notes/src/theme.ts`).

## Unconfirmed

Things that looked like defects and were not pinned down. Each needs one focused session.

- `ListItem`'s accessibility label on Android reads its slots twice: the notes list row reports
  `"Groceries, Olive oil, rye flour, coffee, lemons, feta, Groceries, 43m, Olive oil, …"`. It may
  be the reading tool concatenating the row's descendants rather than the row claiming a doubled
  label; confirm against a raw `uiautomator dump` before filing.
- Deferring the control does not dodge it. Wrapping the app bar's `Menu` in a component that
  mounts it 250 ms, then 700 ms, after the screen arrives still crashed on the same frames, so the
  crash is not only about attaching containment in the middle of the transition.
- `apps/notes/app/repro/context-menu-in-list.tsx`, `context-menu-in-form.tsx` and
  `multi-line-editor.tsx` exist as probes and were not exercised. Long-press rows with a
  `ContextMenu` work on Android in the real screens (Pin / Move / Delete all reach their actions).
