# nitro-ui findings from the notes example app

Found while building `apps/notes`. One entry per defect: what it is, the smallest repro, expected
against actual, and why it belongs to the library rather than to the app. Each repro is also a
screen under `apps/notes/app/repro/<slug>.tsx`, reachable from the flask button on the Folders
screen in a development build. Screenshots stay local and are not committed. The first four are
filed; the rest is what was ruled out here, so the next person does not repeat it.

## 1. A `Menu` used as a header button crashes the app on iOS

- **Component:** `Menu`
- **Platform:** iOS
- **Kind:** bug (crash)
- **Filed:** [#145](https://github.com/dannyhw/react-native-nitro-ui/issues/145)

**Repro.** `apps/notes/app/repro/header-menu.tsx` — one `Menu` and nothing else on the screen:

```tsx
const headerRight = <Menu title="Sort" variant="text" group={group} />;

<Stack.Screen options={{ title: 'Menu only', headerRight: () => headerRight }} />
```

Push that screen from any other and the process dies as the screen appears. Replacing the header's
own button on the Folders screen (a root screen, never pushed) crashes it at launch too, so it is
not about pushing. The app bar is what matters.

**Expected.** The menu button appears in the app bar and opens on press.
**Actual.** The app terminates: `EXC_BREAKPOINT (SIGTRAP)` from an Objective-C exception raised
inside `NitroSwiftUIHost.attachToContainerIfNeeded()` called from `didMoveToWindow()`
(`ios/core/NitroSwiftUIHost.swift:167`). Three crash reports, same first frames.

**Why it is nitro-ui.** Every frame above UIKit is the library's: the host runs
`parent.addChild(hostingController)` from `didMoveToWindow`
(`ios/core/NitroSwiftUIHost.swift:472`), which is while UIKit is still moving the view hierarchy —
the crash log's own frames are `_didMoveFromWindow:toWindow:` inside `_postMovedFromSuperview:`.
In the same build, the same `Menu` in the **body** of the same pushed screen works
(`apps/notes/app/repro/body-menu.tsx`), a `Menu` with no app styling behaves the same as one with
it, and React Native's own `Pressable` in the same `headerRight` is fine. `headerLargeTitle: false`
does not change it, and neither does mounting the control later: wrapping the app bar's `Menu` so
it is added 250 ms, then 700 ms, after the screen arrives still crashed on the same frames. The
crash is in the app bar's own hosting path, not a race with the transition. The example app cannot
show a sort or more menu in any app bar on iOS because of this, which is the reason its list and
editor screens are missing from iOS.

## 2. A screen comes back with its controls blank (Android)

- **Component:** every hosted control — seen on `ListItem`, `SearchField`, `IconButton`, `Menu`
- **Platform:** Android
- **Kind:** bug
- **Filed:** [#148](https://github.com/dannyhw/react-native-nitro-ui/issues/148)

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
host keeps its composition across a detach/attach cycle: `armCompositionStrategy`
(`android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt:341`) arms a strategy
that disposes with the lifecycle owner rather than on detach, and `onDetachedFromWindow`
(`android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt:463`) only re-applies the
hosted-draw flag; the cause inside the host was not identified.

## 3. No way to focus a field when it appears

- **Component:** `TextField`, `SearchField`
- **Platform:** both
- **Kind:** missing feature
- **Filed:** [#146](https://github.com/dannyhw/react-native-nitro-ui/issues/146)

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
- **Filed:** [#147](https://github.com/dannyhw/react-native-nitro-ui/issues/147)

**Repro.** `apps/notes/app/repro/list-item-row-height.tsx`: one `ListItem` with a long `subtitle`
above a React Native `Text numberOfLines={3}` with the same string. The `Text` wraps to three
lines; the item stays on one and truncates.

**Expected.** A row grows to fit its text, or takes a documented line count.
**Actual.** Each slot is a single line. A notes list therefore shows one line of each note's body —
notes apps show two or three, which is the whole point of the row.

## Not library defects

These cost the app time and are recorded so nobody re-investigates them here.

- **Android, dark mode:** an app bug, not a library one, and it is fixed. The app's theme passed
  `PlatformColor('?attr/colorSurface')` and `?attr/colorSurfaceContainerHigh`, and handed one of
  them to react-native-screens as the screen background. Cold start in night mode, and a live
  light→night switch, both ended on the development error screen with
  `JSApplicationCausedNativeException: ColorValue: None of the paths in the resource_paths array
  resolved to a color resource.` for `?attr/colorSurface`, from `ColorPropConverter.getColor` under
  `RNSScreenStackManagerDelegate`. No nitro-ui frame appears: the generated Android theme is an
  AppCompat one and defines neither attribute, and the screen stack resolves a colour with no
  activity theme to resolve it against. The app now picks its palette by platform and appearance,
  and night mode is an ordinary screen.
- **`Menu`'s trigger reads as a spinner on Android:** the role is chosen, not accidental. The
  trigger is one node built with `role = Role.DropdownList`
  (`android/src/main/java/com/margelo/nitro/nitroui/HybridNitroUiMenu.kt:582`), which is what
  Android reports as a spinner; `docs/components/menu.md` ("Accessibility") records that role, and
  the `menu` case of the real-input accessibility suite grades the trigger as one named, tappable
  element. An app that wants its own wording sets `accessibilityLabel`.
- **Development client overlay:** the Expo development client's floating tools button sits over the
  right end of the app bar and swallows header taps. The app indents its own header buttons by
  `paddingEnd: __DEV__ ? 60 : 0` (`apps/notes/src/theme.ts`).

## Unconfirmed

Things that looked like defects and were not pinned down. Each needs one focused session.

- **Android, night mode: a control in the app bar paints the light palette.** On every screen the
  app bar's own icon buttons (New folder, Sort's glyph, compose) draw dark grey on the dark bar and
  are close to unreadable, while the same `IconButton` artwork in the body of the same screen is
  light — see a list row's leading icon beside the bar's buttons in one screenshot. The library
  tints every glyph itself (`android/src/main/java/com/margelo/nitro/nitroui/core/NitroUiIcons.kt:13-14`),
  so the colour is the control's own Compose theme's, not the drawable's: what differs between the
  app bar's host and the body's was not pinned down. `nitrouinotes://repro/header-controls` shows
  the bar's buttons next to a React Native one, in both appearances.
- `ListItem`'s accessibility label on Android reads its slots twice: the notes list row reports
  `"Groceries, Olive oil, rye flour, coffee, lemons, feta, Groceries, 43m, Olive oil, …"`. It may
  be the reading tool concatenating the row's descendants rather than the row claiming a doubled
  label; confirm against a raw `uiautomator dump` before filing.
- `apps/notes/app/repro/context-menu-in-list.tsx`, `context-menu-in-form.tsx` and
  `multi-line-editor.tsx` exist as probes and were not exercised. Long-press rows with a
  `ContextMenu` work on Android in the real screens (Pin / Move / Delete all reach their actions).
