# FIX41 review, fix round 1 — a Menu in a navigation bar on iOS

**Head reviewed:** `4d0c0a1c` on `task/FIX41-header-menu-crash` (round one ended at `a0dd2263`,
base `main` `97caaf33`)

## Verdict: FIX ROUND

M1, M2, N1 and N2 from the first review are fixed. In a real expo-router app the fix does what the
brief asks: a `Menu`, `Picker`, `DatePicker` and `ButtonGroup` in a header mount, open, act and
unmount with no crash and no leak. A `Picker` and `Menu` in a native-tabs bottom accessory do too.
On `main` both places crash. One defect is left, and the fix introduces it: every SwiftUI popup
from an uncontained control presents from a detached `UIHostingController`. iOS 27 asserts on that
and says it "will become a hard exception in a future release". The host can forward the
presentation, and a standalone program shows that removes the warning (M1).

Gates here: `node scripts/gate.mjs check` PASS (18 passed, 54.6 s). `need --for review`: "review is
satisfied on this code tree" (check, harness:ios and harness:android green on their digests).

## How this was checked

- **Real app.** I made an APFS copy of the notes example app (`task/EX1-notes-example`, whose
  `ios/` is identical to `main`) with only `ios/core/NitroSwiftUIHost.swift` swapped for this
  head's, and built it. I added repro routes in the copy: a header `Picker` and `DatePicker`, a header
  `ButtonGroup` with overflow, and an `expo-router/native-tabs` layout whose `BottomAccessory`
  holds a `Picker` and a `Menu`. I drove it on the leased iOS 27.0 simulator and kept a `log stream`
  on the process. For comparison I ran EX1's existing build, which uses `main`'s host. Nothing from
  this was committed.
- **Standalone UIKit/SwiftUI app.** A `UINavigationController` inside a root controller, as
  react-native-screens leaves it, with `UIHostingController` views as `UIBarButtonItem` custom
  views and no parent. One is plain, and one is a subclass that forwards `present(_:animated:completion:)`.

## Findings

### Must

**M1. Popups from an uncontained control present from a detached controller.**
`ios/core/NitroSwiftUIHost.swift:123` (the plain `UIHostingController`) and `:474` (the guard that
leaves it without a parent).

What logs it, on this head, in the real app: every popup opened from a header or accessory
control.

> `[com.apple.UIKit:Assert] Presenting view controller <_UIContextMenuActionsOnlyViewController>
> from detached view controller <UIHostingController<NitroUiRoot<MenuContent>>> is not supported,
> and may result in incorrect safe area insets and a corrupt root presentation …`

It was logged for `MenuContent` (header Menu, accessory Menu), `PickerContent` (header Picker,
accessory Picker) and `ButtonGroupContent` (the header group's "More" menu). The presented
controller is UIKit's own context-menu controller, presented by the SwiftUI `Menu`/menu `Picker`.
The detached controller is the library's hosting controller, which the fix now leaves without a
parent. `DatePicker` logs nothing. It presents through `containingViewController` →
`findPresentingViewController()`, which from a header item returns the attached controller that
holds the stack. So the fallback presenter is already correct, and only the SwiftUI-driven
presentations go wrong.

No parent removes the warning. Inside a bar's or a tab controller's tree, UIKit accepts only the
container as a parent, and that parent changes its content (M1 of the first review). The
presentation can be redirected instead. The standalone app checked whether UIKit's context-menu
presentation goes through the hosting controller's `present(_:animated:completion:)`. It does:

| Hosting controller in a bar item | Log on opening its Menu |
| --- | --- |
| plain `UIHostingController`, no parent | the same `detached view controller` assert |
| subclass whose `present` forwards when `parent == nil` to the window's top-most presented controller | `present intercepted: _UIContextMenuActionsOnlyViewController detached=true`, `forwarding to Root`, **no assert** |
| plain, menu-style `Picker` | the assert |

With forwarding the menu still opens anchored at its bar item. Both rows fire their actions
(`Fwd row one`, `Fwd row two`), and it opens and dismisses again on a second tap.

Fix: create the hosting controller as a small `UIHostingController` subclass. Its `present`
override checks `parent == nil && presentingViewController == nil`. When both hold, it presents
from `containingViewController`, after climbing that controller's `presentedViewController` chain
past anything not being dismissed, so a controller that is already presenting is never asked. In
every other case it calls `super`. Body controls stay contained and keep `super`. Test: the probe reports who
presented the open menu (`presentedViewController.presentingViewController`, reached from the
window's root) and the Menu bar test asserts it is not a `UIHostingController`. Red proof: the same
test on `4d0c0a1c`'s host.

**M2. The report states two things that are no longer true.**
`docs/tasks/FIX41-header-menu-crash.report.md:94-95` says `findPresentingViewController()` "stays
untested here; it only answers a control no view owns, and a bar item is never one". After the fix
round, every bar item is one, and the two `DatePicker` bar tests go through it. `:118-121` leaves
"a container that can adopt a bar item" as the open question. The answer is that no such container
exists, and the presentation is redirected instead (M1). Fix both lines.

### Nice

**N1. The tab and split branches of `ownsContentThroughChildren` are untested.**
`ios/core/NitroSwiftUIHost.swift:509-512`. A mutation that drops `|| controller is
UITabBarController` keeps every test green. It is a real path: in the real app on this head, a
native-tabs bottom accessory mounts, opens, and unmounts cleanly (below), and on `main` it crashes.
The worker's tab probe died because of the probe, not the library (question 1). A tab variant needs
the same order `releaseBar` already uses for the bar: take the item's view out of the tab
controller's tree, then put the box back with `NitroUiHomeSlot()`, and do both before `cleanup()`.
It should assert `tabBarController.viewControllers.count` is unchanged. Optional, since the real-app
run covers it once.

**N2. A stale doc comment.** `ios/core/NitroSwiftUIHost.swift:530-531` says
`findPresentingViewController()` is "for a control nothing owns - content laid straight into a
window". It is now the presenter for every control in a bar or a tab bar's accessory.

## The three things the worker reported

**1. "An uncontained control inside a tab controller's own tree kills the app in
`unmountChildComponentView:`".** The probe causes this, not the library's host. In the real app on
this head, a `Picker` and a `Menu` in `NativeTabs.BottomAccessory` (inside
`RNSTabBarController`'s tree) mount without a crash. Both open, and a selection lands (Picker
"One" → "Two", the Menu's action runs). The accessory survives a switch to the other tab and back.
The tabs then unmount by popping their screen, three times, with no crash and no `unmount` or
`should have parent` message in the log. The tab bar keeps exactly its two tabs. `heap` counts of
`NitroSwiftUIHost<MenuContent>` (3) and `<PickerContent>` (2) are the same before and after two
more cycles: no leak, and what remains is the recycle pool plus the header screen still mounted. On
`main` the same screen **crashes on mount**: `EXC_BREAKPOINT` in
`NitroSwiftUIHost.attachToContainerIfNeeded()` ← `didMoveToWindow()` ←
`-[RNSTabsHostComponentView didMoveToWindow]`, the frames of #145. React's assert, "Attempt to
unmount a view which is mounted inside a different view", fires when a box is not in the parent
React mounted it in. Only the probe moves React's box, and `addChild` moves no views. The fix also
closes a second crash of #145's kind (tab accessories), which the PR can say.

**2. "Opening the Picker's popup … breaks the next test's unmount."** Not in a real app. On this
head a header `Picker` opens, a row selects (`index=0` → `1`), and the screen pops. Three
push/open/select/pop cycles show no crash, and `heap` shows the Picker and DatePicker host count
held at 1 (the recycle pool) throughout. A header `DatePicker` popover opens, a day selects
("2 Jan 2027"), and a back swipe with the popover up pops the screen cleanly. A header
`ButtonGroup` presses ("last=a"), and its "More" menu selects ("last=c") before the pop. For
comparison, `main` with a body Picker opens, selects and pops cleanly too. `main` with the header
Picker crashes on mount (same frames as above, from `swiftui_insertManagedSubview`). The probe's
own comment explains the harness symptom: an open popup moves the probe's box, which is React's
box, and the restore comes a turn late.

**3. The iOS 27 "detached view controller" assert.** See M1. The detached controller is the
library's `UIHostingController`. The presentation is UIKit's context-menu controller, presented by
SwiftUI's `Menu`/menu `Picker`. The correct presenter is the one `containingViewController` already
returns (it is the one `DatePicker` uses without a warning), reached by overriding `present`.
Must-fix.

## Earlier findings and red proofs

- **M1 (first review): fixed.** `:474` skips `addChild` for navigation, tab and split owners. In
  the real app, a pop from the header-Picker screen lands on the previous screen, and the tab bar
  keeps its two tabs.
- **M2: fixed.** The probe reports `stack=`/`top=`, every bar test calls `expectScreenOnTop`, and
  `lands a pop back on the screen a bar item sits in` exists. The tab variant is missing (N1).
- **N1: fixed.** `NitroUiBarProbe.m:400` makes the navigation controller a child of the root, and
  `releaseBar` takes it out of that parent.
- **N2: fixed.** `NitroSwiftUIHost.swift:488` checks `hostingController.parent === parent` before
  removing.
- **Red proofs.** The crash against `main`'s walk reproduces in a real app today, with the same
  frames. The round-1 proofs (`stack=1 top=NitroUiProbeScreen` and `container=none` red on
  `a0dd2263`'s host) were not re-run here. The ledger holds a failed run of each filter
  (`draws a Menu`, `leaves a bar item out`: "1 failed of 8"). That failure is the one the first
  review's standalone run predicts: `addChild` under a navigation controller makes `stack=2`. The
  worker states plainly that the push/pop test passes on `a0dd2263` as well.

## Follow-ups

- The notes app's dev-client floating button sits over the rightmost header item on iOS 27, so a
  `headerRight` Menu cannot be tapped in a dev build. This is the app's issue, not the library's.
