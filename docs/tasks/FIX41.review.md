# FIX41 review — a Menu in a navigation bar on iOS

**Head reviewed:** `ec477b62` on `task/FIX41-header-menu-crash` (base `main` `97caaf33`)

## Verdict: FIX ROUND

The crash is gone and the diagnosis is right. UIKit accepts a child controller only under the
nearest controller whose view holds the child's view, and the old walk skipped past the navigation
controller to the root controller. But the fix makes the navigation controller the parent, and
for a `UINavigationController` `addChild` *is* a push. With a Menu in `headerRight`, the hosting
controller becomes a second entry on the app's navigation stack and its `topViewController`. A
`UITabBarController` gains a tab the same way. No test looks at the stack, so all six bar tests
pass with the stack broken.

Gates here: `node scripts/gate.mjs check` PASS (18 passed, 54.9 s). `need --for review`: "review is
satisfied on this code tree" (check, harness:ios and harness:android green on this tree).

## Findings

### Must

**M1. Containment in a navigation or tab controller changes that controller's content.**
`ios/core/NitroSwiftUIHost.swift:500-509` (and `:472`, where `parent.addChild` runs).

For a bar item, the new walk returns the `UINavigationController`, and
`attachToContainerIfNeeded()` calls `navigationController.addChild(hostingController)`. I checked
this with standalone UIKit programs spawned on the leased iOS 27.0 simulator (the same results
came from the Mac Catalyst build of UIKit). Each one builds `UINavigationController(rootViewController:
screen)`, puts a `UIHostingController`'s view in a `UIBarButtonItem(customView:)` of `screen`, then
does what the host does:

| Step | Result |
| --- | --- |
| before `addChild` | `viewControllers=1` |
| `nav.addChild(hosting); hosting.didMove(toParent: nav)` | `viewControllers=2`, `topViewController === hosting`, `visibleViewController === hosting`, `hosting.navigationController === nav` |
| `pushViewController(detail)` | stack `[screen, HOSTING, detail]` |
| `popViewController` (the back button) | `top=HOSTING`: back from a detail screen lands on the hosting controller, not the screen |
| `popViewController` again | pops `HOSTING` |
| `willMove(toParent: nil); removeFromParent()` | `viewControllers=1`: detach does restore the stack |
| `UITabBarController` with 2 tabs, `addChild` | `viewControllers=3` (detach restores 2) |
| `UISplitViewController(.doubleColumn)`, `addChild` | `viewControllers` stays 2, `children` 0 → 1 |

In an app, react-native-screens reads that stack and acts on it (read from its 4.30.1 sources):

- `RNSNavigationController` only sends header-height updates and the iOS 27 bar-minimisation
  layout when `topViewController` is an `RNSScreen` (`ios/RNSScreenStack.mm:91`, `:183`). With
  the hosting controller on top, both stop.
- `setPushViewControllers` treats a top that is not an `RNSScreen` as the first push
  (`RNSScreenStack.mm:705`) and calls `setViewControllers:`. I ran that re-sync on the simulator
  too. It removes the hosting controller from the stack and leaves `hosting.parent == nil`, while
  the host still holds `containerViewController = nav`. The containment the fix sets up is lost
  without any error on the next stack update.
- A control in a tab bar's bottom accessory sits in `RNSTabBarController`'s own tree (a
  `UITabBarController` subclass; `ios/tabs/host/RNSTabsHostComponentView.mm:453`). The new walk
  returns that tab controller and adds a tab.

No other parent works for a bar item. The nearest owner is the only controller UIKit accepts.
Any other one hits the exception from #145. That includes the screen controller whose
`navigationItem` carries the item, since the screen's view does not hold the bar (the fix round
should confirm this). So the right answer is no containment:

- When the nearest owning controller is a `UINavigationController` or a `UITabBarController`,
  and `UISplitViewController` too since its children are its columns, skip `addChild` and leave
  the hosting controller uncontained.
- Presentations go through `findPresentingViewController()`. `containingViewController` already
  falls back to it, and DatePicker (`HybridNitroUiDatePicker.swift:633`) is its only reader.
  Presenting from the navigation controller itself would also be fine.
- Menu and Picker open through SwiftUI. The existing bar tests are what show they still work
  uncontained.

Rewrite the doc comment at `NitroSwiftUIHost.swift:496-499` and the report's "a navigation
controller that owns the bar is exactly the parent UIKit will take" to match. UIKit takes that
parent, but taking it is a push.

**M2. No test asserts that the navigation stack is unchanged.**
`example/ios/NitroUiExample/NitroUiBarProbe.m:153-166`, `example/__tests__/NavigationBar.ios.harness.tsx:145-211`.

`NitroUiDescribe` reports the container class and whether it holds the view, but not the stack.
The test at `:153` asserts `container=UINavigationController`, which is the M1 bug stated as the
expected result. What to add:

- The probe reports `stack=<viewControllers.count> top=<class of topViewController>`.
- Every bar test asserts `stack=1` and the probe's screen on top, after the first adoption and
  after the re-adoption at `:207`.
- One test pushes and pops a plain controller after the Menu mounts and checks that the pop ends
  on the screen.
- One variant hangs the control in a `UITabBarController`'s own view tree and asserts its
  `viewControllers.count` is unchanged.
- Red proof: today's head (`ec477b62`) fails these with `stack=2`. Keep the existing red proof
  against `main`'s walk.

### Nice

**N1. The probe's navigation controller is not contained.** `NitroUiBarProbe.m:293`, `:351-353`.
react-native-screens makes its navigation controller a child of the screen that hosts the stack.
The probe only adds `controller.view` to `root.view`, and `releaseBar` then calls
`removeFromParentViewController` on a controller with no parent. The responder chain comes out
the same either way (`nav.next` is `root.view`, then `root`), so no answer is wrong today. But the
M2 tests should build the parent relationship the way the library meets it in an app.

**N2. Stale container record.** `NitroSwiftUIHost.swift:477-484`. `detachFromContainer()` trusts
its weak `containerViewController` even when that container has already dropped the child (shown
above for a navigation re-sync). After M1 this case should not come up for the navigation
controller. A `hostingController.parent === containerViewController` check before relying on the
record is cheap insurance for other containers.

### Checked, no finding

- **Body controls keep their parent.** The two walks differ only when the nearest controller in
  the chain is a navigation or tab controller that owns the view (the M1 case), or when the
  nearest non-container controller is in another window or does not hold the view. In a pushed
  screen, a `Form`, a `BottomSheet`, a `Popover` or an RN `Modal`, the nearest controller is the
  screen, sheet, popover or modal controller, its view holds the control, and both walks pick it.
  harness:ios is green on this tree (636 tests + 6 isolated).
- **`containingViewController` fallback.** DatePicker is its only reader. The fallback is used
  only when no controller owns the view. Before the fix the popover then did not open at all; now
  it presents from the nearest controller in the window. That is a fine change, but no test covers
  it yet, as the report says. After M1 it becomes the bar path for DatePicker, and the two bar
  DatePicker tests will then cover it.
- **Bar fidelity.** `NitroUiCentringWrapper` (`NitroUiBarProbe.m:188-240`) matches
  react-native-screens' iOS 26 wrapper in `RNSScreenStackHeaderSubview getUIBarButtonItem`: the
  same centre constraints, width and height at `DefaultHigh`, and required hugging and compression
  resistance. A plain `initWithCustomView:` covers earlier versions.
- **Red proof.** It is credible: the crash frames match #145, and the exception string was caught
  in the run. I did not repeat the revert run. A headless reproduction is not possible because a
  bar outside a window never installs its items.
- **Test-only probe.** `NitroUiBarProbe.m` is built only into the example app target
  (`project.pbxproj`). Nothing in `ios/` or the package depends on it.
