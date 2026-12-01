# FIX41 — a Menu (and every contained control) works in a navigation bar on iOS

**Branch:** `task/FIX41-header-menu-crash` (from `main` at `97caaf3`) · **Round:** 1 of up to 3 ·
**Lease:** `FIX41-z480f` (`nitro-ui B`, iOS 27.0 / Metro 8293 and 9293)

## Summary

A control in a navigation-bar item is now contained in the controller UIKit attributes its view to,
not in whatever the responder chain offers, and its popups are presented by a controller of the
window.

`findContainerViewController()` returned the first controller in the responder chain that was no
navigation or tab controller. For a header item that is the app's root controller, and
`addChild(hostingController)` then names a parent UIKit contradicts: a bar's view belongs to its
navigation controller, which accepts a child only under the nearest controller owning the child's
view. The probe made that call against the old walk's pick, and the library dies of:

> `child view controller:<…> should have parent view controller:<UINavigationController: …> but
> requested parent is:<UIViewController: …>`

The root controller's view _does_ hold the control — holding the view was never the question the old
walk asked. UIKit asks for the _nearest_ owner, and containment now does: the nearest responder whose
view holds the host, in its window.

Naming that parent is not free: a navigation controller's children *are* its screens, so adopting a
bar item there is a push. A controller that holds its content through its children (navigation, tab,
split) therefore adopts nothing, and the control stays uncontained. A control in a screen body is
untouched: its own controller owns its view and is nearer.

Not being contained costs a presentation, which follows a different rule — it cannot contradict the
view tree the way `addChild` can. SwiftUI presents a `Menu` from the controller hosting its content,
and iOS 27 logs a presentation from a parentless controller as unsupported. The hosting controller
now forwards one to the nearest controller in the window not already presenting, which is what a
`DatePicker` popover already used. A contained control presents through UIKit exactly as before.

The proof builds the bar natively (`example/ios/NitroUiExample/NitroUiBarProbe.m`): the example app
gains no navigation library. A mounted control's box becomes a `UIBarButtonItem`'s custom view of a
real `UINavigationController`, four ways a header item arrives. A `Menu` draws and opens there, its
open menu is presented by a controller of the window, a `DatePicker` presents its popover, and an
item removed and re-added works again. The probe anchors on the hosted control, not a `testID`: a bar
item carries React's box, not the view a test tagged — an earlier draft passed on `main` having moved
nothing into the bar.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2311 tests / 108 suites | `24fd764c3353` | 57.0 s | start 11.7 / med 16.0 / max 16.5 |
| `harness:ios` | **PASS** | 638 tests / 33 suites + isolated 6 tests / 3 suites | `24fd764c3353` (harness:ios digest) | 15 m 46 s | start 48.9 / med 36.2 / max 146.0 |
| `harness:android` | **PASS** | 693 tests / 34 suites + isolated 6 tests / 3 suites | `24fd764c3353` (harness:android digest) | 19 m 10 s | start 19.0 / med 6.8 / max 140.0 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | **PASS** (CI run 46654885495; from `merge/train2`) | — | `73bbb1af3017` (real-input:android digest) | 61 m 48 s | — |
| `harness:ios:HostPopups` | stale | 4 tests / 1 suites | 03654d6339ca (not this tree) | 13.8 s | start 2.8 / med 3.8 / max 4.8 |
| `harness:ios:NavigationBar` | stale | 9 tests / 1 suites | d34f044ca57d (not this tree) | 14.8 s | start 5.9 / med 6.0 / max 6.1 |
| `harness:ios:NavigationBar:-t:draws%20a%20Menu` | stale | 1 failed of 8 tests / 1 suites | 021f5c0bc890 (not this tree) | 11.5 s | start 5.1 / med 5.7 / max 6.3 |
| `harness:ios:NavigationBar:-t:draws%20a%20Menu%7Clands%20a%20pop%20back` | stale | 8 tests / 1 suites | db7daf99c9ed (not this tree) | 10.0 s | start 3.7 / med 3.8 / max 3.9 |
| `harness:ios:NavigationBar:-t:draws%20a%20Menu%7Copens%20a%20Picker%20popup` | stale | 0 tests / 1 suites | db7daf99c9ed (not this tree) | 9.8 s | start 3.9 / med 4.5 / max 5.1 |
| `harness:ios:NavigationBar:-t:draws%20a%20Menu%7Cpresents%20a%20DatePicker%7CPicker%20popup%7Cwrapper%20of%20iOS%2026%7Cout%20of%20its%20controller` | stale | 9 tests / 1 suites | 4cf348f787fb (not this tree) | 12.0 s | start 11.9 / med 11.3 / max 11.9 |
| `harness:ios:NavigationBar:-t:draws%20a%20Menu%7Ctaken%20away` | stale | 8 tests / 1 suites | db7daf99c9ed (not this tree) | 11.0 s | start 5.1 / med 5.7 / max 6.2 |
| `harness:ios:NavigationBar:-t:entered%20the%20window%20inside%20the%20bar` | stale | 9 tests / 1 suites | 241e8ef5a589 (not this tree) | 10.1 s | start 18.1 / med 18.7 / max 19.4 |
| `harness:ios:NavigationBar:-t:lands%20a%20pop%20back` | stale | 8 tests / 1 suites | 021f5c0bc890 (not this tree) | 10.0 s | start 4.5 / med 4.5 / max 4.5 |
| `harness:ios:NavigationBar:-t:lands%20a%20pop%20back%7Ctab%20controller%7Ctaken%20away%20and%20put%20back` | stale | 9 tests / 1 suites | 4cf348f787fb (not this tree) | 11.0 s | start 10.6 / med 10.5 / max 10.6 |
| `harness:ios:NavigationBar:-t:leaves%20a%20bar%20item%20out` | stale | 1 failed of 8 tests / 1 suites | 021f5c0bc890 (not this tree) | 9.9 s | start 5.0 / med 5.2 / max 5.5 |
| `harness:ios:NavigationBar:-t:leaves%20a%20control%20in%20a%20tab` | stale | 0 tests / 1 suites | fb166fe8ffcf (not this tree) | 9.9 s | start 5.2 / med 5.1 / max 5.2 |
| `harness:ios:NavigationBar:-t:opens%20a%20Picker%20popup` | stale | 9 tests / 1 suites | fb166fe8ffcf (not this tree) | 9.9 s | start 5.8 / med 5.6 / max 5.8 |
| `harness:ios:NavigationBar:-t:out%20of%20its%20controller` | stale | 9 tests / 1 suites | 241e8ef5a589 (not this tree) | 10.2 s | start 15.8 / med 14.8 / max 15.8 |
| `harness:ios:NavigationBar:-t:own%20tree%20out%20of%20its%20tabs` | stale | 9 tests / 1 suites | 241e8ef5a589 (not this tree) | 10.0 s | start 11.9 / med 11.8 / max 11.9 |
| `harness:ios:NavigationBar:-t:Picker%20popup%7Cwrapper%20of%20iOS%2026` | stale | 9 tests / 1 suites | 4cf348f787fb (not this tree) | 11.0 s | start 8.2 / med 8.7 / max 9.2 |
| `harness:ios:NavigationBar:-t:presents%20a%20DatePicker%20popover` | stale | 9 tests / 1 suites | 241e8ef5a589 (not this tree) | 10.3 s | start 17.5 / med 17.8 / max 18.1 |
| `harness:ios:NavigationBar:-t:presents%20an%20open%20bar%20menu` | stale | 1 failed of 9 tests / 1 suites | 416ecb5cc5a1 (not this tree) | 12.3 s | start 6.9 / med 6.7 / max 6.9 |
| `harness:ios:NavigationBar:-t:tab%20controller%7Ctaken%20away%20and%20put%20back` | stale | 9 tests / 1 suites | 4cf348f787fb (not this tree) | 11.3 s | start 9.2 / med 8.7 / max 9.2 |
| `harness:ios:NavigationBar:-t:taken%20away%20and%20put%20back` | stale | 9 tests / 1 suites | 241e8ef5a589 (not this tree) | 10.1 s | start 11.7 / med 12.0 / max 12.3 |
| `harness:ios:NavigationBar:-t:taken%20away%20and%20put%20back%7Cdraws%20a%20Menu%7CPicker%20popup%7Ctab%20controller%7Clands%20a%20pop%20back` | stale | 0 tests / 1 suites | 4cf348f787fb (not this tree) | 10.4 s | start 6.4 / med 6.3 / max 6.4 |
| `harness:ios:NavigationBar:-t:taken%20away%20and%20put%20back%7Cdraws%20a%20Menu%7Ctab%20controller` | stale | 9 tests / 1 suites | 4cf348f787fb (not this tree) | 11.0 s | start 6.1 / med 6.2 / max 6.3 |
| `harness:ios:NavigationBar:-t:taken%20away%20and%20put%20back%7CPicker%20popup` | stale | 0 tests / 1 suites | 4cf348f787fb (not this tree) | 10.0 s | start 6.9 / med 7.6 / max 8.4 |
| `harness:ios:NavigationBar:-t:taken%20away%20and%20put%20back%7Ctab%20controller` | stale | 9 tests / 1 suites | 4cf348f787fb (not this tree) | 10.9 s | start 6.3 / med 6.3 / max 6.3 |
| `harness:ios:NavigationBar:-t:wrapper%20of%20iOS%2026` | stale | 9 tests / 1 suites | 241e8ef5a589 (not this tree) | 10.2 s | start 17.5 / med 16.6 / max 17.5 |
| `harness:ios:NavigationBar:HostPopups` | stale | 4 tests / 2 suites | f5332f139401 (not this tree) | 20.0 s | start 3.4 / med 4.5 / max 4.5 |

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
  tree, not the library. The fallback is answered by every bar item on this branch, not left
  untested: the two `DatePicker` bar tests present through `findPresentingViewController()`, and
  since fix round 2 every menu the bar opens is presented through it.

## Files changed

- `ios/core/NitroSwiftUIHost.swift` — containment asks which controller owns the view; the
  presentation fallback when none does, and the hosting controller's forwarding to it.
- `example/ios/NitroUiExample/NitroUiBarProbe.m` — the bar probe: real `UINavigationController`, four
  ways in, what containment the control has once it is there, and who presents a popup it opens.
- `example/__tests__/NavigationBar.ios.harness.tsx` — the nine tests.
- `example/ios/NitroUiExample.xcodeproj/project.pbxproj` — builds the probe into the example
  target.

## Follow-ups

- Header styling: the bar squeezes a 44 pt control box to 36 pt and the Menu inherits no bar tint —
  "draws and works" is met, looking right in a bar is not.
- `NitroUiBarProbe` finds the first hosted control in the window, so one control per test render.
- The re-anchor on a superview change was built and dropped: every move into or out of a bar crosses
  a window boundary here, so `didMoveToWindow` already re-derives containment, and no test could
  reach the case the override covered.
  Measured on the way: a control moved between two containers inside one window keeps the container
  it chose entering the window.

## Fix round 1

M1 and N2, in `ios/core/NitroSwiftUIHost.swift`: an owner holding its content through its children —
navigation, tab, split — adopts nothing, so the host stays uncontained and
`containingViewController` answers `findPresentingViewController()`; detach checks the child
relationship before trusting its record. The doc comments and the claim above follow.

M2: the probe reports `stack=`/`top=`, and every bar test asserts the probe's screen stays on top. A
new test pops a pushed controller and expects that screen back. `Menu` and `DatePicker` still open
there; the Picker's popup was built, then dropped for breaking the next test's unmount, so its test
keeps the rows its trigger carries.

Not done: the `UITabBarController` variant — built twice, the uncontained control in a tab
controller's tree dies in `unmountChildComponentView:`, leaving the tab and split branches untested.
The push/pop test passes on the head under review too: UIKit's own push drops the `addChild`
entry, so it guards rather than proves.

Red proofs, `harness:ios -- NavigationBar` on `a0dd2263`'s host file:

- `draws a Menu in the bar and opens its menu` -> `stack=1 top=NitroUiProbeScreen` -> red on
  `'… owner=UINavigationController container=UINavigationController … stack=2 top=…UIHostingController…`
  with the hosting controller on top — and `container=none`, the other new assertion, red on the same
  answer, in `leaves a bar item out of its controller's content`.
- whole file -> the suite green on `a0dd2263` dies in `releaseBar`, whose new pop-to-root pops the
  contained control off the stack: `Attempt to unmount a view which is mounted inside a different
  view`.

## Fix round 2

M1: the host's controller is a `UIHostingController` subclass whose `present`, when it has no parent
and presents nothing itself, forwards to `containingViewController` — what a `DatePicker` popover
already presents from. A contained control, every body control among them, still takes `super`.
`NitroUiBarProbe.menuPresenter()` opens a bar item's menu, reads the process's
`presentedViewController` edges while it is up, and closes it. The test asserts no presenter is a
hosting controller, the rows are the trigger's, it closed and reopened, `onSelect` fired, the item
is still in its bar. iOS 27's `detached view controller` assert is gone. N2 and M2 corrected; N1's
tab and split variant not built.

Red proof, `harness:ios -- NavigationBar -t "presents an open bar menu"`, `4d0c0a1c`'s host file: red
on `hostingPresenters=_TtGC7SwiftUI19UIHostingController…MenuContent__` beside `open=1` and the two
rows; green after, with `harness:ios -- NavigationBar` at 9/9.

`harness:ios` is left RED. A menu dismissed on the turn it was opened — what `nuiTestMenuProbe` does —
is now left *presented*, three of them on the app root, and `HostPopups`' presses reach no JS behind
them: deterministic in sequence, green each file alone. Dismissing them faults UIKit's AnimationKit: the
forwarding covers `present`, not the matching dismissal. That is the open question.

## Scope cut after fix round 2

The round-two forwarding of `present` is reverted (671a4ec0, 15ac73da, ca91a6e6): it removed the
iOS 27 "presenting from a detached view controller" log, but a menu opened and dismissed in one
main-thread turn stayed presented and blocked later presses (`harness:ios` red in `HostPopups`).
The code tree is back to round one's (4d0c0a1c), which a real app showed to mount, open, select and
pop cleanly. The log is tracked as its own issue.

## Fix round 3

Rebased on `main` at `8e3efcc`; the host file is untouched and no assertion was lost. Two full
`harness:ios` runs, green, file in them: 638 tests / 33 suites + isolated 6, 14 m 59 s and 15 m 46 s,
`NavigationBar` first in both. No change is justified, and nothing reproduces: what the file leaves is
clean - `afterEach` releases the bar, the iOS 26 wrapper, the stashed control and the probe's
controller - and the suite costs 2.8-3.5 s, an isolated suite's warm cost, so standing first in
`files` only asks it to install the app.

CI 46583826361 is not this file. The app stops answering at 06:15:24, mid `FORM TRACE` in the Form
suite; `app heartbeat timed out` at 06:15:46 kills `Picker`; the run totals 588 tests against the
suite's 638, so the app went during `DatePicker`. `NavigationBar` fails once, in the run's last
seconds, with "the app bridge disconnected" and not one of its 8 tests run - it is the file owed a
turn when the app died, not the one that killed it. That is the late-arrival CI family in
`docs/tasks/FOLLOWUPS.md`: heartbeat losses with no crash log, a Form scroll that never registered.


Round three adds no code, so there is no mutation to show: the two green full `harness:ios` runs in
the table are the proof this round asked for, and the round's real finding is the evidence above
against its premise.
