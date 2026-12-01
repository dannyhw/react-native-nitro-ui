// Test-only: moves a mounted React subtree into a real navigation bar's view tree, the way
// react-native-screens puts a header item there, so a harness test can mount a control in a bar.
// The example app has no navigation library, and this one is not added to it.

#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

/** The bar the probe built, kept alive between calls: UIKit holds bar items weakly. */
@interface NitroUiBarProbeBar : NSObject
@property(nonatomic, strong) UINavigationController *controller;
@property(nonatomic, strong) UIView *slot;
@property(nonatomic, weak) UIView *slotSuperview;
@end

static NitroUiBarProbeBar *_bar = nil;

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

/** One responder or controller, as a class name and an address. */
static NSString *NitroUiHop(UIResponder *responder) {
  return [NSString stringWithFormat:@"%@@%p", NSStringFromClass([responder class]), responder];
}

/** The nearest view whose `accessibilityIdentifier` is `identifier`, from `root` down. */
static UIView *NitroUiFindByIdentifier(UIView *root, NSString *identifier) {
  if ([root.accessibilityIdentifier isEqualToString:identifier]) {
    return root;
  }
  for (UIView *child in root.subviews) {
    UIView *found = NitroUiFindByIdentifier(child, identifier);
    if (found != nil) {
      return found;
    }
  }
  return nil;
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

/** The first controller in `chain` that a control may be contained in. */
static UIViewController *NitroUiWalkPick(NSArray<UIResponder *> *chain) {
  for (UIResponder *responder in chain) {
    UIViewController *controller = nil;
    if (![responder isKindOfClass:[UIViewController class]]) {
      continue;
    }
    controller = (UIViewController *)responder;
    if ([controller isKindOfClass:[UINavigationController class]] ||
        [controller isKindOfClass:[UITabBarController class]]) {
      continue;
    }
    return controller;
  }
  return nil;
}

/**
 * What the containment walk answers about `view`: the chain, the controller it picks, whether that
 * controller's view is an ancestor of `view`, and the window each of the three lives in. A pick
 * that is no ancestor, or lives in another window, cannot hold this view.
 */
static NSString *NitroUiDescribe(UIView *view) {
  if (view == nil) {
    return @"slot=none";
  }
  NSArray<UIResponder *> *chain = NitroUiResponderChain(view);
  NSMutableArray<NSString *> *hops = [NSMutableArray array];
  for (NSUInteger index = 0; index < chain.count && index < 12; index += 1) {
    [hops addObject:NitroUiHop(chain[index])];
  }
  UIViewController *picked = NitroUiWalkPick(chain);
  BOOL ancestor = NO;
  for (UIView *current = view; current != nil; current = current.superview) {
    ancestor = current == picked.view;
    if (ancestor) {
      break;
    }
  }
  return [NSString stringWithFormat:
      @"inBar=%d chain=[%@] pick=%@ pickIsAncestor=%d slotWindow=%@ pickWindow=%@",
      NitroUiBarOf(view) != nil, [hops componentsJoinedByString:@" -> "],
      picked == nil ? @"none" : NitroUiHop(picked), ancestor,
      view.window == nil ? @"none" : NitroUiHop(view.window),
      picked.view.window == nil ? @"none" : NitroUiHop(picked.view.window)];
}

@implementation NitroUiBarProbe

- (dispatch_queue_t)methodQueue {
  return dispatch_get_main_queue();
}

RCT_EXPORT_MODULE()

/** What the containment walk sees where the mounted view tagged `identifier` sits now. */
RCT_EXPORT_METHOD(describe:(NSString *)identifier
                  resolve:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  resolve(NitroUiDescribe(NitroUiFindByIdentifier(NitroUiKeyWindow(), identifier)));
}

/**
 * Moves the mounted view tagged `identifier` into a `UIBarButtonItem` of a
 * `UINavigationController`'s bar, and answers what the containment walk sees there.
 * `parented` adds the navigation controller to the root controller; react-native-screens does not
 * do that - its stack has no parent controller.
 */
RCT_EXPORT_METHOD(adoptIntoBar:(NSString *)identifier
                  parented:(BOOL)parented
                  resolve:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  UIWindow *window = NitroUiKeyWindow();
  UIViewController *root = window.rootViewController;
  UIView *slot = NitroUiFindByIdentifier(window, identifier);
  if (slot == nil || root == nil) {
    reject(@"no_slot", @"no mounted view carries this testID", nil);
    return;
  }
  if (_bar != nil) {
    reject(@"busy", @"the probe already holds a navigation bar; release it first", nil);
    return;
  }

  UIViewController *screen = [[UIViewController alloc] init];
  screen.view.backgroundColor = UIColor.systemBackgroundColor;
  UINavigationController *controller = [[UINavigationController alloc] initWithRootViewController:screen];
  // A header item's content goes into the bar's own subtree, not the pushed controller's view:
  // the bar adopts the item's view, and that view is a sibling of the pushed controller's view.
  UIViewController *pushed = controller.viewControllers.firstObject;

  _bar = [[NitroUiBarProbeBar alloc] init];
  _bar.controller = controller;
  _bar.slot = slot;
  _bar.slotSuperview = slot.superview;

  controller.view.frame = CGRectMake(0, 0, window.bounds.size.width, 120);
  controller.view.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleBottomMargin;
  if (parented) {
    [root addChildViewController:controller];
    [window addSubview:controller.view];
    [controller didMoveToParentViewController:root];
  } else {
    [window addSubview:controller.view];
  }
  // The bar adopts the item's view during its own layout, which is the move that carries the
  // control into a bar and out of the tree React mounted it in. An exception raised on the way
  // is named here: UIKit usually dies on it, and the reason is the evidence a fix needs.
  NSString *raised = nil;
  @try {
    pushed.navigationItem.rightBarButtonItem = [[UIBarButtonItem alloc] initWithCustomView:slot];
    [controller.view layoutIfNeeded];
  } @catch (NSException *exception) {
    raised = [NSString stringWithFormat:@"%@: %@", [exception name], [exception reason]];
  }

  NSString *description = NitroUiDescribe(slot);
  resolve(raised == nil ? description
                        : [NSString stringWithFormat:@"%@ exception=%@", description, raised]);
}

/** The slot's box in the window, and whether it lies inside its bar's box. */
RCT_EXPORT_METHOD(barGeometry:(NSString *)identifier
                  resolve:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  UIWindow *window = NitroUiKeyWindow();
  UIView *slot = NitroUiFindByIdentifier(window, identifier);
  UINavigationBar *bar = NitroUiBarOf(slot);
  if (bar == nil) {
    resolve(@"inBar=0");
    return;
  }
  CGRect slotBox = [slot convertRect:slot.bounds toView:window];
  CGRect barBox = [bar convertRect:bar.bounds toView:window];
  BOOL inside = CGRectContainsRect(CGRectInset(barBox, 2, 2), slotBox);
  resolve([NSString stringWithFormat:
      @"inBar=1 inside=%d slot=%.0f,%.0f,%.0f,%.0f bar=%.0f,%.0f,%.0f,%.0f",
      inside, CGRectGetMinX(slotBox), CGRectGetMinY(slotBox), CGRectGetWidth(slotBox),
      CGRectGetHeight(slotBox), CGRectGetMinX(barBox), CGRectGetMinY(barBox),
      CGRectGetWidth(barBox), CGRectGetHeight(barBox)]);
}

/** Takes the bar down and puts the mounted view back where it came from. */
RCT_EXPORT_METHOD(releaseBar:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  if (_bar == nil) {
    resolve(@"none");
    return;
  }
  UIView *slot = _bar.slot;
  UIViewController *controller = _bar.controller;
  [controller.topItem setRightBarButtonItem:nil animated:NO];
  [slot removeFromSuperview];
  [controller willMoveToParentViewController:nil];
  [controller.view removeFromSuperview];
  [controller removeFromParentViewController];
  NSString *after = NitroUiDescribe(slot);
  [_bar.slotSuperview setNeedsLayout];
  _bar = nil;
  resolve(after);
}

@end
