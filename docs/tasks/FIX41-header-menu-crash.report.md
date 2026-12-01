# FIX41 — a Menu (and every contained control) works in a navigation bar on iOS

**Branch:** `task/FIX41-header-menu-crash` (from `main` at `97caaf3`) · **Round:** 1 of up to 3 ·
**Lease:** `FIX41-z480f` (`nitro-ui B`, iOS 27.0 / Metro 8293 and 9293)

## Summary

A hosted control in a navigation-bar item is now contained in the controller UIKit attributes its
view to, not in whatever the responder chain offers.

`findContainerViewController()` walked the responder chain and returned the first controller that
was no navigation or tab controller. For a header item that is the app's root controller, and
`parent.addChild(hostingController)` then names a parent that contradicts UIKit's own view
ownership: a bar's view belongs to its navigation controller, and UIKit accepts a child only under
the nearest controller that owns the child's view. The probe made that call against the controller the
old walk picks and caught what the library dies of:

> `child view controller:<…> should have parent view controller:<UINavigationController: …> but
> requested parent is:<UIViewController: …>`

The chain there runs `_UITAMICAdaptorView > … > UINavigationBar > UILayoutContainerView >
UINavigationController`; the root controller's view _does_ hold the control, which is why "does it
hold the view" was never the question the old walk asked. UIKit asks for the _nearest_ owner.

Containment now asks that question: the walk returns the nearest responder whose view holds the
host, in the host's window. So containment drops the navigation and tab skip — a navigation
controller that owns the bar is exactly the parent UIKit will take — while a control in a screen
body is unchanged: its own controller owns its view and is nearer in the chain than the navigation
controller above it. The skip survives where it was always sound: the fallback presenter when nothing
owns the view. Presenting cannot contradict the view tree the way `addChild` can, so
the nearest controller in the window answers it.

The proof builds the bar natively (`example/ios/NitroUiExample/NitroUiBarProbe.m`): the example app
gains no navigation library. It hands a mounted control's box to a `UIBarButtonItem`'s custom view
of a real `UINavigationController`, four ways a header item arrives — directly, inside the iOS 26
centring wrapper, adopted during a layout pass, and entering a window for the first time inside the
bar. A `Menu` draws and opens there, a `DatePicker` presents its popover, and an item removed and
re-added works again. The probe anchors on the hosted control, not on a `testID`: React's box
around a control is not what a bar item carries, and a `testID` search finds an empty one — which
let an earlier draft of this test pass on `main` while it moved nothing into the bar.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2307 tests / 107 suites | `493fd8583289` | 56.5 s | start 5.0 / med 9.7 / max 10.5 |
| `harness:ios` | **PASS** | 636 tests / 33 suites + isolated 6 tests / 3 suites | `493fd8583289` (harness:ios digest) | 20 m 52 s | start 12.0 / med 9.4 / max 34.8 |
| `harness:android` | **PASS** | 686 tests / 32 suites + isolated 6 tests / 3 suites | `493fd8583289` (harness:android digest) | 19 m 01 s | start 12.0 / med 9.3 / max 34.8 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
| `harness:ios:NavigationBar` | stale | 0 tests / 1 suites | ea315723c350 (not this tree) | 10.3 s | start 7.5 / med 7.8 / max 8.1 |

`need --for review`: need: review is satisfied on this code tree.

## Red proofs

- `example/__tests__/NavigationBar.ios.harness.tsx` (whole file) -> `ios/core/NitroSwiftUIHost.swift`
  back to `main`'s walk -> `● Test suite failed to run: The app bridge disconnected during test
  execution`; the simulator's crash report ends in `NitroSwiftUIHost.attachToContainerIfNeeded()` ←
  `NitroSwiftUIHost.didMoveToWindow()` ← `-[UIView(Internal) _didMoveFromWindow:toWindow:]`, the
  same three frames as the reports in #145.
- `is contained in the controller that holds it in the bar` -> same mutation -> unreachable on
  `main`, the crash is earlier than the answer; the exception's `requested parent is:<UIViewController:
  …>` is the controller the old walk picked, and the assertion above it is what the fix makes true:
  the probe line now reads `container=UINavigationController containerHolds=1 containerWindowed=1`.
- No mutation was run for a seventh test: `presents a control no view controller holds` was drafted
  and dropped — lifting React's box into the window to get there trips
  `-[RCTViewComponentView unmountChildComponentView:index:]`, which is the probe breaking React's
  tree, not the library. So `findPresentingViewController()` stays untested here; it only answers a
  control no view owns, and a bar item is never one.

## Files changed

- `ios/core/NitroSwiftUIHost.swift` — containment asks which controller owns the view; the
  presentation fallback when none does.
- `example/ios/NitroUiExample/NitroUiBarProbe.m` — the bar probe: real `UINavigationController`, four
  ways in, and what containment the control has once it is there.
- `example/__tests__/NavigationBar.ios.harness.tsx` — the six tests.
- `example/ios/NitroUiExample.xcodeproj/project.pbxproj` — builds the probe into the example
  target.

## Follow-ups

- Header styling: the bar squeezes a 44 pt control box to 36 pt and the Menu inherits no bar tint —
  "draws and works" is met, looking right in a bar is not.
- `NitroUiBarProbe` finds the first hosted control in the window, so one control per test render.
- The re-anchor on a superview change was built and dropped: every move into or out of a bar crosses
  a window boundary here, so `didMoveToWindow` already re-derives containment, and no test could
  reach the case the override covered.
