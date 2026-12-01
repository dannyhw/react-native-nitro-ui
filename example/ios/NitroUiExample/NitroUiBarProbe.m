// Test-only: moves a mounted nitro-ui control into a real navigation bar's view tree, the way
// react-native-screens puts a header item there, so a harness test can mount a control in a bar.
// The example app has no navigation library, and this one is not added to it. Its stack is pushed
// and popped here too: a navigation controller's children *are* its screens, so what a control
// contained in one breaks is where the back button comes to rest.

#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>
#import <objc/runtime.h>

/** How the control reaches the bar. Composable flags of `adoptIntoBar`. */
enum {
  /** The bar item's custom view is a centring wrapper around the control, as iOS 26 builds one. */
  NitroUiAdoptWrapper = 1,
  /** The control leaves the window first, so it enters a window again inside the bar. */
  NitroUiAdoptOrphan = 2,
  /** A container adopts the control during its own layout, inside the bar's layout pass. */
  NitroUiAdoptLayout = 4,
};

/** The probe's screen, named so a test can read the stack's top as a class it knows. */
@interface NitroUiProbeScreen : UIViewController
@end

@implementation NitroUiProbeScreen
@end

/** A screen the probe pushes onto its own stack, so a test can watch a pop come back to rest. */
@interface NitroUiProbeDetail : UIViewController
@end

@implementation NitroUiProbeDetail
@end

/** The controller the probe built, kept alive between calls: UIKit holds bar items weakly. */
@interface NitroUiBarProbeBar : NSObject
@property(nonatomic, strong) UINavigationController *controller;
@property(nonatomic, weak) UINavigationItem *item;
/// The item's custom view: the control's box, or a container or wrapper holding it.
@property(nonatomic, strong) UIView *itemView;
@property(nonatomic, weak) UIView *slot;
@property(nonatomic, weak) UIView *slotSuperview;
/// Where the slot sat in React's tree, so taking it back out of the bar puts it back there: React
/// asserts when it unmounts a child that is no longer in the parent it mounted it in.
@property(nonatomic, assign) NSInteger slotIndex;
@end

@implementation NitroUiBarProbeBar
@end

static NitroUiBarProbeBar *_bar = nil;

/// A view that is never in a window: it holds a stashed control, so a control can leave the window
/// and come back inside the bar, which is where containment is set up. Moved between two places in
/// the same window, a control is never asked again.
static UIView *_orphan = nil;

/// Puts a box back in the view React mounted it in, where React must find it to unmount it. A bar
/// item or a popup that took the box leaves it elsewhere.
static void NitroUiRestoreHome(UIView *box, UIView *home, NSInteger index) {
  if (box == nil || home == nil || box.superview == home) {
    return;
  }
  [box removeFromSuperview];
  [home insertSubview:box atIndex:MIN(index, (NSInteger)home.subviews.count)];
}

static void NitroUiHomeSlot(void) {
  NitroUiRestoreHome(_bar.slot, _bar.slotSuperview, _bar.slotIndex);
}

/**
 * Runs `block` on the main queue, inline when the caller is already there. React hands a module
 * method to the queue the module names, and everything below is UIKit: a `UINavigationController`
 * built off the main thread dies in its own initialiser.
 */
static void NitroUiOnMain(void (^block)(void)) {
  if (NSThread.isMainThread) {
    block();
  } else {
    dispatch_sync(dispatch_get_main_queue(), block);
  }
}

static UIWindow *NitroUiKeyWindow(void) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      if (window.isKeyWindow) {
        return window;
      }
    }
  }
  return nil;
}

/** One object as a short class name. */
static NSString *NitroUiName(id object) {
  NSString *name = NSStringFromClass([object class]) ?: @"?";
  NSRange module = [name rangeOfString:@"."];
  return module.location == NSNotFound ? name : [name substringFromIndex:module.location + 1];
}

/** The hosted view of a nitro-ui control under `root`. A testID is no use for this: what carries a
 * header item into the bar is React's box around the control, not the view the test tagged. */
static UIView *NitroUiFindHost(UIView *root) {
  if ([NSStringFromClass([root class]) containsString:@"NitroSwiftUIHost"]) {
    return root;
  }
  for (UIView *child in root.subviews) {
    UIView *found = NitroUiFindHost(child);
    if (found != nil) {
      return found;
    }
  }
  return nil;
}

/** The mounted control's box: the view the bar item takes, which holds the hosted view. */
static UIView *NitroUiFindSlot(void) {
  UIView *host = NitroUiFindHost(NitroUiKeyWindow());
  if (host == nil) {
    host = NitroUiFindHost(_orphan);
  }
  return host.superview != nil ? host.superview : host;
}

/**
 * The controller the library made a parent of, read where UIKit keeps it: the controller above the
 * control that has a child whose view is the hosted view. `containerHolds` is the question this
 * answers - a parent whose view no longer holds the control is one UIKit will raise for.
 */
static UIViewController *NitroUiContainerOf(UIView *host, NSArray<UIResponder *> *chain) {
  UIView *hosted = host.subviews.firstObject;
  if (hosted == nil) {
    return nil;
  }
  for (UIResponder *responder in chain) {
    if (![responder isKindOfClass:[UIViewController class]]) {
      continue;
    }
    for (UIViewController *child in ((UIViewController *)responder).childViewControllers) {
      // `viewIfLoaded`, never `view`: loading a UIKit-internal controller's view from a probe
      // would build views inside someone else's hierarchy.
      if (child.viewIfLoaded == hosted) {
        return (UIViewController *)responder;
      }
    }
  }
  return nil;
}

/** Whether `controller.view` holds `view`. */
static BOOL NitroUiHolds(UIViewController *controller, UIView *view) {
  if (controller.viewIfLoaded == nil) {
    return NO;
  }
  return [view isDescendantOfView:controller.view];
}

/** The controller UIKit attributes `view` to: the nearest in the responder chain whose view holds
 * it. This is the question a container answers with its content - a navigation controller's stack,
 * a tab controller's tabs - so it is asked here rather than read off the library's answer. */
static UIViewController *NitroUiOwnerOf(UIView *view) {
  for (UIResponder *responder = view.nextResponder; responder != nil;
       responder = responder.nextResponder) {
    if ([responder isKindOfClass:[UIViewController class]] &&
        NitroUiHolds((UIViewController *)responder, view)) {
      return (UIViewController *)responder;
    }
  }
  return nil;
}

/** What the probe's navigation controller holds. Its children are its screens, so a control
 * contained in one becomes a screen an app never asked for, and the back button lands on it. */
static NSString *NitroUiStackOf(UINavigationController *controller) {
  return [NSString stringWithFormat:@" stack=%lu top=%@",
                                    (unsigned long)controller.viewControllers.count,
                                    NitroUiName(controller.topViewController)];
}

/** The bar `view` hangs in, or nil when it is not in one. */
static UINavigationBar *NitroUiBarOf(UIView *view) {
  for (UIView *current = view.superview; current != nil; current = current.superview) {
    if ([current isKindOfClass:[UINavigationBar class]]) {
      return (UINavigationBar *)current;
    }
  }
  return nil;
}

/** The responder chain above `view`, nearest hop first. */
static NSArray<UIResponder *> *NitroUiResponderChain(UIView *view) {
  NSMutableArray<UIResponder *> *chain = [NSMutableArray array];
  for (UIResponder *responder = view.nextResponder; responder != nil;
       responder = responder.nextResponder) {
    [chain addObject:responder];
  }
  return chain;
}

/** What the library sees where the control sits now: its bar, the controller UIKit owns the
 * control's view by, and the controller the library chose as the hosting controller's parent. */
static NSString *NitroUiDescribe(UIView *slot) {
  if (slot == nil) {
    return @"slot=none";
  }
  UIView *host = NitroUiFindHost(slot);
  NSArray<UIResponder *> *chain =
      NitroUiResponderChain(host != nil ? host : slot);
  UIViewController *owner = host == nil ? nil : NitroUiOwnerOf(host);
  UIViewController *container = NitroUiContainerOf(host, chain);
  return [NSString stringWithFormat:
      @"inBar=%d host=%@ owner=%@ container=%@ containerHolds=%d containerWindowed=%d "
      @"inWindow=%d%@",
      NitroUiBarOf(slot) != nil, host == nil ? @"none" : NitroUiName(host),
      owner == nil ? @"none" : NitroUiName(owner),
      container == nil ? @"none" : NitroUiName(container),
      NitroUiHolds(container, host), container.view.window != nil, slot.window != nil,
      NitroUiStackOf(_bar.controller)];
}

/**
 * A bar item's container that adopts the control during its own layout, so the control's way into a
 * window happens inside the bar's layout pass - where a header item's Fabric mount lands.
 */
@interface NitroUiAdoptingContainer : UIView
@property(nonatomic, strong) UIView *pending;
@end

@implementation NitroUiAdoptingContainer
- (void)layoutSubviews {
  [super layoutSubviews];
  UIView *pending = self.pending;
  if (pending != nil) {
    self.pending = nil;
    [self addSubview:pending];
  }
}
@end

/** The centring wrapper react-native-screens gives a header item on iOS 26, constraints and all. */
static UIView *NitroUiCentringWrapper(UIView *content) {
  UIView *wrapper = [[UIView alloc] init];
  wrapper.translatesAutoresizingMaskIntoConstraints = NO;
  content.translatesAutoresizingMaskIntoConstraints = NO;
  [wrapper addSubview:content];
  NSLayoutConstraint *centerX =
      [NSLayoutConstraint constraintWithItem:content
                                   attribute:NSLayoutAttributeCenterX
                                   relatedBy:NSLayoutRelationEqual
                                      toItem:wrapper
                                   attribute:NSLayoutAttributeCenterX
                                  multiplier:1.0
                                    constant:0.0];
  NSLayoutConstraint *centerY =
      [NSLayoutConstraint constraintWithItem:content
                                   attribute:NSLayoutAttributeCenterY
                                   relatedBy:NSLayoutRelationEqual
                                      toItem:wrapper
                                   attribute:NSLayoutAttributeCenterY
                                  multiplier:1.0
                                    constant:0.0];
  NSLayoutConstraint *width =
      [NSLayoutConstraint constraintWithItem:wrapper
                                   attribute:NSLayoutAttributeWidth
                                   relatedBy:NSLayoutRelationEqual
                                      toItem:content
                                   attribute:NSLayoutAttributeWidth
                                  multiplier:1.0
                                    constant:0.0];
  NSLayoutConstraint *height =
      [NSLayoutConstraint constraintWithItem:wrapper
                                   attribute:NSLayoutAttributeHeight
                                   relatedBy:NSLayoutRelationEqual
                                      toItem:content
                                   attribute:NSLayoutAttributeHeight
                                  multiplier:1.0
                                    constant:0.0];
  width.priority = UILayoutPriorityDefaultHigh;
  height.priority = UILayoutPriorityDefaultHigh;
  centerX.active = YES;
  centerY.active = YES;
  width.active = YES;
  height.active = YES;
  [content setContentHuggingPriority:UILayoutPriorityRequired
                           forAxis:UILayoutConstraintAxisHorizontal];
  [content setContentHuggingPriority:UILayoutPriorityRequired
                           forAxis:UILayoutConstraintAxisVertical];
  [content setContentCompressionResistancePriority:UILayoutPriorityRequired
                                          forAxis:UILayoutConstraintAxisHorizontal];
  [content setContentCompressionResistancePriority:UILayoutPriorityRequired
                                          forAxis:UILayoutConstraintAxisVertical];
  return wrapper;
}

/** The control's own trigger, matched by public API (a `UIButton` whose `menu` is set) rather than
 * by SwiftUI's private class name: a Menu's popup and a menu-style Picker are both handed over as a
 * button's menu. */
static UIButton *NitroUiMenuButtonInView(UIView *root) {
  if ([root isKindOfClass:[UIButton class]] && ((UIButton *)root).menu != nil) {
    return (UIButton *)root;
  }
  for (UIView *child in root.subviews) {
    UIButton *found = NitroUiMenuButtonInView(child);
    if (found != nil) {
      return found;
    }
  }
  return nil;
}

/** The titles UIKit was given for the popup's rows, in menu order. */
static NSString *NitroUiDescribeMenu(NSArray<UIMenuElement *> *elements) {
  NSMutableArray<NSString *> *parts = [NSMutableArray array];
  for (UIMenuElement *element in elements) {
    if ([element isKindOfClass:[UIMenu class]]) {
      [parts addObject:[NSString stringWithFormat:@"(%@:%@)", ((UIMenu *)element).title,
                                                  NitroUiDescribeMenu(((UIMenu *)element).children)]];
    } else {
      [parts addObject:element.title ?: @"?"];
    }
  }
  return [parts componentsJoinedByString:@","];
}

/// The `UIControl` class names under `root`, nearest first, few enough to read in a failure.
static void NitroUiCollectControls(UIView *root, NSMutableArray<NSString *> *names) {
  if ([root isKindOfClass:[UIControl class]]) {
    [names addObject:NitroUiName(root)];
  }
  for (UIView *child in root.subviews) {
    if (names.count < 4) {
      NitroUiCollectControls(child, names);
    }
  }
}

/** The navigation controller the probe holds, or nil when it holds another kind. */
static UINavigationController *NitroUiProbeNavigation(void) {
  return [_bar.controller isKindOfClass:[UINavigationController class]]
             ? (UINavigationController *)_bar.controller
             : nil;
}

/** Whether `object` is one of the SwiftUI hosting controllers, by its class chain: a generic
 * Swift class answers `NSClassFromString` with nothing, and a live controller's class can be one
 * UIKit swapped in. */
static BOOL NitroUiIsHostingController(id object) {
  for (Class cls = object == nil ? Nil : object_getClass(object); cls != Nil;
       cls = class_getSuperclass(cls)) {
    if ([NSStringFromClass(cls) containsString:@"UIHostingController"]) {
      return YES;
    }
  }
  return NO;
}

/** The controller that hosts a mounted control's SwiftUI content: the hosted view's own
 * controller, which is the first controller above the hosted view's responder chain. */
static UIViewController *NitroUiHostingOf(UIView *host) {
  UIView *hosted = host == nil ? nil : host.subviews.firstObject;
  for (UIResponder *responder = hosted.nextResponder; responder != nil && responder != host;
       responder = responder.nextResponder) {
    if (NitroUiIsHostingController(responder)) {
      return (UIViewController *)responder;
    }
  }
  return nil;
}

/** The `presentedViewController` edges below `controller`, and the presenters among them that are
 * SwiftUI hosting controllers. */
static void NitroUiCollectPresentations(UIViewController *controller,
                                        NSMutableArray<NSString *> *edges,
                                        NSMutableArray<NSString *> *hostingPresenters) {
  for (UIViewController *presented = controller.presentedViewController; presented != nil;
       presented = presented.presentedViewController) {
    [edges addObject:[NSString stringWithFormat:@"%@|%@", NitroUiName(controller),
                                                 NitroUiName(presented)]];
    if (NitroUiIsHostingController(controller)) {
      [hostingPresenters addObject:NitroUiName(controller)];
    }
  }
}

/**
 * Who is presenting what right now: every `presentedViewController` edge of this process, walked
 * from each window's root controller and from the control's own hosting controller. A control the
 * bar leaves without a parent presents through its hosting controller, which is in neither
 * window's controller tree, so both ends are needed to see the presentation it starts.
 */
static void NitroUiPresentations(UIViewController *hosting, NSMutableArray<NSString *> *edges,
                                 NSMutableArray<NSString *> *hostingPresenters) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      NitroUiCollectPresentations(window.rootViewController, edges, hostingPresenters);
    }
  }
  NitroUiCollectPresentations(hosting, edges, hostingPresenters);
}

/** Waits on the main queue, `stepMs` at a time, until `ready` holds or `timeoutMs` runs out, and
 * then answers on the same queue. A presentation UIKit starts on an action is not there yet on
 * that action's own turn. */
static void NitroUiAwaitOnMain(NSTimeInterval stepMs, NSTimeInterval timeoutMs,
                               BOOL (^ready)(void), void (^done)(BOOL satisfied)) {
  __block NSTimeInterval waited = 0;
  __block void (^step)(void) = nil;
  step = ^{
    if (ready()) {
      step = nil;
      done(YES);
      return;
    }
    if (waited >= timeoutMs) {
      step = nil;
      done(NO);
      return;
    }
    waited += stepMs;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(stepMs * NSEC_PER_MSEC)),
                   dispatch_get_main_queue(), step);
  };
  step();
}

@interface NitroUiBarProbe : NSObject <RCTBridgeModule>
@end

@implementation NitroUiBarProbe

RCT_EXPORT_MODULE()

/**
 * Moves the mounted control into a `UIBarButtonItem` of a `UINavigationController`'s bar and answers
 * what containment it has there.
 */
RCT_EXPORT_METHOD(adoptIntoBar:(NSNumber *)via
                  resolve:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    UIWindow *window = NitroUiKeyWindow();
    UIViewController *root = window.rootViewController;
    UIView *slot = NitroUiFindSlot();
    if (slot == nil || root == nil) {
      reject(@"no_control", @"no mounted nitro-ui control is in the window", nil);
      return;
    }
    if (_bar != nil) {
      reject(@"busy", @"the probe already holds a navigation bar; release it first", nil);
      return;
    }
    NSInteger flags = via.integerValue;

    UIViewController *screen = [[NitroUiProbeScreen alloc] init];
    screen.view.backgroundColor = UIColor.systemBackgroundColor;
    UINavigationController *controller =
        [[UINavigationController alloc] initWithRootViewController:screen];

    _bar = [[NitroUiBarProbeBar alloc] init];
    _bar.controller = controller;
    _bar.item = screen.navigationItem;
    _bar.slot = slot;
    _bar.slotSuperview = slot.superview;
    _bar.slotIndex = [slot.superview.subviews indexOfObject:slot];

    if ((flags & NitroUiAdoptOrphan) != 0) {
      // Out of the window first: leaving a window detaches a control from its container, so the
      // return to a window - this time inside the bar - is what sets containment up.
      _orphan = [[UIView alloc] init];
      [_orphan addSubview:slot];
    }

    controller.view.frame = CGRectMake(0, 0, window.bounds.size.width, 120);
    controller.view.autoresizingMask =
        UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleBottomMargin;
    // Contained as a navigation library leaves its stack: a child controller of the controller
    // whose view holds the stack, so the responder chain above the bar matches an app's.
    [root addChildViewController:controller];
    [root.view addSubview:controller.view];
    [controller didMoveToParentViewController:root];

    UIView *itemView = slot;
    if ((flags & NitroUiAdoptWrapper) != 0) {
      itemView = NitroUiCentringWrapper(slot);
    }
    if ((flags & NitroUiAdoptLayout) != 0) {
      NitroUiAdoptingContainer *container =
          [[NitroUiAdoptingContainer alloc] initWithFrame:CGRectMake(0, 0, 120, 44)];
      container.pending = slot;
      itemView = container;
    }
    _bar.itemView = itemView;
    _bar.item.rightBarButtonItem = [[UIBarButtonItem alloc] initWithCustomView:itemView];
    [controller.view layoutIfNeeded];

    resolve(NitroUiDescribe(slot));
  });
}

/**
 * Answers what the hosted control's popup would show, as its own trigger holds them. The popup is
 * not opened from here: opening one takes the control's box out of the bar and hands it back on a
 * later turn, a turn too late for React's tree to survive the move. The trigger is public API - a
 * `UIButton` whose `menu` SwiftUI filled in and shows as its primary action - so its rows are the
 * rows a tap shows.
 */
RCT_EXPORT_METHOD(popupRows:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    UIView *host = NitroUiFindHost(NitroUiKeyWindow());
    if (host == nil) {
      reject(@"no_control", @"no mounted nitro-ui control is in the window", nil);
      return;
    }
    UIButton *button = NitroUiMenuButtonInView(host);
    NSString *menu = button == nil || button.menu == nil
                         ? @"-"
                         : NitroUiDescribeMenu(button.menu.children);
    NSMutableArray<NSString *> *controls = [NSMutableArray array];
    NitroUiCollectControls(host, controls);
    resolve([NSString stringWithFormat:@"trigger=%@ primary=%d menu=%@ controls=%@",
                                             button == nil ? @"none" : NitroUiName(button),
                                             button.showsMenuAsPrimaryAction, menu,
                                             [controls componentsJoinedByString:@","]]);
  });
}

/** Pushes a plain screen onto the probe's stack, the way an app's own navigation does. */
RCT_EXPORT_METHOD(pushScreen:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    UINavigationController *controller = NitroUiProbeNavigation();
    if (controller == nil) {
      reject(@"no_bar", @"the probe holds no navigation bar", nil);
      return;
    }
    NitroUiProbeDetail *detail = [[NitroUiProbeDetail alloc] init];
    detail.title = @"Detail";
    [controller pushViewController:detail animated:NO];
    resolve(NitroUiDescribe(_bar.slot));
  });
}

/**
 * Opens the mounted control's menu the way its trigger does, answers who presents it while it is
 * open, and closes it again before answering. A menu SwiftUI asks for is presented by the
 * controller hosting its content; a hosting controller with no parent is a detached presenter, and
 * UIKit says it will not support that presentation. The rows are read from the trigger while the
 * menu is up, so the answer names what a tap shows.
 */
RCT_EXPORT_METHOD(menuPresenter:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    UIView *host = NitroUiFindHost(NitroUiKeyWindow());
    UIButton *button = host == nil ? nil : NitroUiMenuButtonInView(host);
    UIViewController *hosting = NitroUiHostingOf(host);
    if (button == nil || button.menu == nil || hosting == nil) {
      reject(@"no_control", @"no mounted nitro-ui control with a menu is in the window", nil);
      return;
    }

    NSMutableArray<NSString *> *edges = [NSMutableArray array];
    NSMutableArray<NSString *> *hostingPresenters = [NSMutableArray array];
    [button performPrimaryAction];
    NitroUiAwaitOnMain(25, 2000, ^BOOL{
      [edges removeAllObjects];
      [hostingPresenters removeAllObjects];
      NitroUiPresentations(hosting, edges, hostingPresenters);
      return edges.count > 0;
    }, ^(BOOL opened){
      NSString *answer =
          [NSString stringWithFormat:@"open=%d hostingPresenters=%@ edges=%@ rows=%@", opened,
                           hostingPresenters.count == 0 ? @"none"
                                                        : [hostingPresenters componentsJoinedByString:@","],
                           opened ? [edges componentsJoinedByString:@","] : @"-",
                           NitroUiDescribeMenu(button.menu.children)];

      UIContextMenuInteraction *interaction = button.contextMenuInteraction;
      if (interaction != nil) {
        [interaction dismissMenu];
      } else {
        UIViewController *presented = hosting.presentedViewController
            ?: NitroUiKeyWindow().rootViewController.presentedViewController;
        [presented.presentingViewController dismissViewControllerAnimated:NO completion:nil];
      }
      NitroUiAwaitOnMain(25, 2000, ^BOOL{
        [edges removeAllObjects];
        [hostingPresenters removeAllObjects];
        NitroUiPresentations(hosting, edges, hostingPresenters);
        return edges.count == 0;
      }, ^(BOOL closed){
        resolve([answer stringByAppendingFormat:@" closed=%d", closed]);
      });
    });
  });
}

/** Pops it again, which is the back button's own step. */
RCT_EXPORT_METHOD(popScreen:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    UINavigationController *controller = NitroUiProbeNavigation();
    if (controller == nil) {
      reject(@"no_bar", @"the probe holds no navigation bar", nil);
      return;
    }
    [controller popViewControllerAnimated:NO];
    resolve(NitroUiDescribe(_bar.slot));
  });
}

/** The control's box in the window, and whether it lies inside its bar's box. */
RCT_EXPORT_METHOD(barGeometry:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    UIWindow *window = NitroUiKeyWindow();
    UIView *slot = NitroUiFindSlot();
    UINavigationBar *bar = NitroUiBarOf(slot);
    if (bar == nil) {
      resolve(@"inBar=0");
      return;
    }
    CGRect slotBox = [slot convertRect:slot.bounds toView:window];
    CGRect barBox = [bar convertRect:bar.bounds toView:window];
    BOOL inside = CGRectContainsRect(CGRectInset(barBox, 2, 2), slotBox);
    resolve([NSString stringWithFormat:@"inBar=1 inside=%d width=%.0f", inside,
             CGRectGetWidth(slotBox)]);
  });
}

/** Takes the bar down and puts the control back where React mounted it. */
RCT_EXPORT_METHOD(releaseBar:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  NitroUiOnMain(^{
    if (_bar == nil) {
      resolve(@"none");
      return;
    }
    UIView *slot = _bar.slot;
    UINavigationController *controller = _bar.controller;
    // A screen pushed on top leaves the bar item, and the box inside it, off the window.
    [controller popToRootViewControllerAnimated:NO];
    // Out of the bar first - the box *is* the item's view for an item built from it - and only then
    // back into the tree React mounted it in.
    [_bar.item setRightBarButtonItem:nil animated:NO];
    [_bar.itemView removeFromSuperview];
    NitroUiHomeSlot();
    [controller willMoveToParentViewController:nil];
    [controller.view removeFromSuperview];
    [controller removeFromParentViewController];
    _orphan = nil;
    NSString *after = NitroUiDescribe(slot);
    [slot.superview setNeedsLayout];
    _bar = nil;
    resolve(after);
  });
}

@end
