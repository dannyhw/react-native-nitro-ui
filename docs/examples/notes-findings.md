# nitro-ui findings from the notes example app

Found while building `apps/notes`. One entry per defect: what it is, the smallest repro, expected
against actual, and why it belongs to the library rather than to the app. Each repro is also a
screen under `apps/notes/app/repro/<slug>.tsx`, reachable from the flask button on the Folders
screen in a development build. Screenshots stay local and are not committed. Five are filed, two
of them fixed on `main` and marked as such; the rest is what was ruled out here, so the next person
does not repeat it.

## 1. A `Menu` used as a header button crashes the app on iOS

- **Component:** `Menu`
- **Platform:** iOS
- **Kind:** bug (crash)
- **Filed:** [#145](https://github.com/dannyhw/react-native-nitro-ui/issues/145)
- **Fixed:** [#150](https://github.com/dannyhw/react-native-nitro-ui/pull/150), on `main`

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

**Why it is nitro-ui.** Every frame above UIKit is the library's: the host asked for view
controller containment from `didMoveToWindow` (`ios/core/NitroSwiftUIHost.swift:167`), which is
while UIKit is still moving the view hierarchy — the crash log's own frames are
`_didMoveFromWindow:toWindow:` inside `_postMovedFromSuperview:`. In the same build, the same
`Menu` in the **body** of the same pushed screen works
(`apps/notes/app/repro/body-menu.tsx`), a `Menu` with no app styling behaves the same as one with
it, and React Native's own `Pressable` in the same `headerRight` is fine. `headerLargeTitle: false`
does not change it, and neither does mounting the control later: wrapping the app bar's `Menu` so
it is added 250 ms, then 700 ms, after the screen arrives still crashed on the same frames. The
crash is in the app bar's own hosting path, not a race with the transition. The example app could
not show a sort or more menu in any app bar on iOS because of it.

**Cause, and what the fix does.** A control in a bar item sits in the navigation controller's own
view tree, and `addChild` is accepted only under the controller that owns the host's view. The
host's walk up the responder chain stopped at the first controller that was neither a navigation nor
a tab controller — the app's root controller — and UIKit refuses a child whose view belongs to
another controller. Containment now names the nearest controller whose view holds the host
(`ios/core/NitroSwiftUIHost.swift:519`), and takes no parent at all where a controller holds its
content through its children, since adopting a bar item there would read as a push.

**Verified on `main`.** Pushing a screen whose bar holds a `Menu` no longer crashes. The app's own
notes list — a sort `Menu` and a compose `IconButton` in the bar of a pushed screen, with no repro
screen involved — pushes, draws both buttons, and opens the menu on iOS 27, where it lands as a
pull-down with the current sort checked. The same path on a build from before the fix crashed on
every try; with the fix compiled in it did not crash once, including the Folders → notes → back
round trip.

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
host keeps its composition across a detach/attach cycle on purpose
(`android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt:359`), and
`onDetachedFromWindow` (`…/NitroComposeHost.kt:517`) only re-applies the hosted-draw flag, so
nothing on the detach path explained the blank screen.

**Cause, and what the fix does.** The composition strategy is `DisposeOnLifecycleDestroyed`, and
the lifecycle owner a screen's views are composed under is react-native-screens' fragment, not the
activity. That fragment is destroyed while the screen is in the background, which disposes the
composition behind the host's back, while `AbstractComposeView` keeps holding the disposed one —
so the screen that comes back has a host, a frame and nothing to draw. The host now watches the
owner it composed under and drops a composition whose owner died
(`…/NitroComposeHost.kt:398`), which lets the next attach compose the control's current props from
scratch.

**Retest on `main`.** #151 is in this tree and in the installed build — its Kotlin classes are in
the APK — and the repro screen still comes back blank: the two React Native `Text` lines and the
app bar draw, and the `SearchField` and the three `ListItem` rows are missing from the pixels and
from the accessibility tree, with the space they held empty. The everyday path does the same:
Folders → a folder → open a note → back leaves the rows, the search field and the bar's Sort and
New note buttons gone while the app's own "Pinned" and "Notes" headings are still there. One pop
back to the Folders screen did draw its rows, so #151 changed something here; the screen a note
returns to is still blank.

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

## 5. An app-bar `IconButton` paints its glyph with the light palette (Android)

- **Component:** `IconButton` (`standard`, `outlined`)
- **Platform:** Android
- **Kind:** bug
- **Filed:** [#153](https://github.com/dannyhw/react-native-nitro-ui/issues/153)
- **Fixed:** [#154](https://github.com/dannyhw/react-native-nitro-ui/pull/154), on `main`

**Repro.** `nitrouinotes://repro/header-controls`: a `Menu` and two `IconButton`s in the app bar of
a screen of their own, beside a React Native `Pressable`.

**Expected.** In night mode the bar's buttons draw in the night scheme's icon colour, like the same
control anywhere else.
**Actual.** They drew dark grey on the dark bar and were close to unreadable, while the same
`IconButton` artwork in the body of the same screen was light — a list row's leading icon next to
the bar's buttons, in one screenshot.

**Why it is nitro-ui.** The glyph is the library's artwork and the library tints it: a cached vector
keeps the tint of the first theme that parsed it, so it is always tinted by the control
(`android/src/main/java/com/margelo/nitro/nitroui/core/NitroUiIcons.kt:11-13`). The colour is
therefore the control's own Compose theme's, and the app passes no colour to these buttons.

**Cause, and what the fix does.** The press-colour sets for `standard` and `outlined` were cached
process-wide against the variant alone, so whichever scheme built one first — the light palette,
on those screens — answered for every later button, including one under the night scheme. The
cache belongs to the scheme it was built for now
(`android/src/main/java/com/margelo/nitro/nitroui/HybridNitroUiIconButton.kt:319`).

**Verified on `main`.** In night mode `nitrouinotes://repro/header-controls` now draws its bar's
`Menu` and both `IconButton`s in the night scheme's ink, readable against the dark bar, and the
same buttons in the app's own screens match them.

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
- **`ListItem`'s label on Android read its slots twice** was the app's own prop, not the row's.
  A raw `uiautomator dump` of the notes list gives each row `content-desc` equal to exactly the
  `accessibilityLabel` the app passed, `"Groceries, Olive oil, rye flour, coffee, lemons, feta"`,
  with `TextView` children `Groceries`, `40m` and the preview underneath it: the library reported
  the label once, and a reader that also walks the children hears the title and preview a second
  time. An app's label that repeats its own slots is the half worth removing, so the notes row no
  longer passes one.
- **Development client overlay:**- **Development client overlay:** the Expo development client's floating tools button sits over the
  right end of the app bar and swallows header taps. The app indents its own header buttons by
  `paddingEnd: __DEV__ ? 60 : 0` (`apps/notes/src/theme.ts`).

## Unconfirmed

Things that looked like defects and were not pinned down. Each needs one focused session.

- iOS lays a screen's own content above the app bar. On the notes list the search row drew under
  the status bar and the bar drew over the rows; on the editor the body started far below the top
  of its own box. It is iOS-only — the same screens on Android are inset correctly — and it is not
  the large title, because the notes list reads correctly under a plain bar and still starts at the
  top of the screen
  (`headerLargeTitle: false` for that screen in `apps/notes/app/_layout.tsx`). Only screens whose
  whole content is a scrolling `Form` are inset, so the app's `SafeAreaProvider`, the stack's
  content inset and a plain `flex: 1` root need one session each before this is anyone's defect.
  The notes list keeps the plain bar for now, which is what made it readable enough to walk.
- `apps/notes/app/repro/context-menu-in-list.tsx`, `context-menu-in-form.tsx` and
  `multi-line-editor.tsx` exist as probes and were not exercised. Long-press rows with a
  `ContextMenu` work on Android in the real screens (Pin / Move / Delete all reach their actions).
