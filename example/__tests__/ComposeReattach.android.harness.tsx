import type { ReactElement } from 'react';
import {
  PixelRatio,
  processColor,
  TurboModuleRegistry,
  View,
} from 'react-native';
import {
  afterEach,
  cleanup,
  describe,
  expect,
  it,
  render,
} from 'react-native-harness';
import { Button, Host, nitroUiCore } from 'react-native-nitro-ui';

/**
 * A control on a screen that a native stack covers and then uncovers.
 *
 * react-native-screens removes the covered screen's fragment, and the fragment's view
 * `LifecycleOwner` goes to DESTROYED with it. That owner is the one the hosted control's
 * composition observes, and the composition disposes itself on its destruction while the control
 * is detached; the same view instances come back under a new owner. What `main` does then
 * is draw nothing, take no touches and answer no accessibility, because the view still holds the
 * composition that died. `NitroUiProbe.popToNewFragment` repeats the sequence with real Android
 * classes.
 */

const TINT_CSS = '#FF00A0';
const TINT = processColor(TINT_CSS) as number;

/** The least ink a filled Button's box must hold to count as drawn. */
const MINIMUM_INK = 500;

type ViewInfo = { x: number; y: number; width: number; height: number };
type HarnessUiModule = {
  queryByTestId(testId: string): ViewInfo | null;
};
const harnessUi = TurboModuleRegistry.getEnforcing(
  'HarnessUI'
) as unknown as HarnessUiModule;

type Ink = {
  width: number;
  height: number;
  inkCount: number;
  opaqueCount: number;
  topColor: number;
  topColorCount: number;
};
type ProbeModule = {
  paintedInk(
    testTag: string,
    colorArgb: number,
    tolerance: number
  ): Promise<Ink>;
  /** The box the moved control now occupies: the container that owns its composition. */
  fragmentInk(colorArgb: number, tolerance: number): Promise<Ink>;
  pushUnderFragment(testTag: string): Promise<string>;
  popToNewFragment(testTag: string): Promise<string>;
  /** The pop in react-native-screens' order: the new owner is INITIALIZED at re-attach. */
  popToUncreatedFragment(testTag: string): Promise<string>;
  leaveFragment(testTag: string): Promise<string>;
};

let probe: ProbeModule | null = null;
async function probeModule(): Promise<ProbeModule> {
  if (probe == null) {
    probe = TurboModuleRegistry.getEnforcing(
      'NitroUiProbe'
    ) as unknown as ProbeModule;
  }
  return probe;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForBox(
  testId: string,
  timeoutMs = 10000
): Promise<ViewInfo> {
  const deadline = nitroUiCore.now() + timeoutMs;
  for (;;) {
    const box = harnessUi.queryByTestId(testId);
    if (box != null) {
      return box;
    }
    if (nitroUiCore.now() > deadline) {
      throw new Error(
        `No element with testID "${testId}" within ${timeoutMs}ms.`
      );
    }
    await sleep(50);
  }
}

function describeInk(what: string, ink: Ink): string {
  return (
    `${what}: box=${ink.width}x${ink.height}px ink=${ink.inkCount} ` +
    `opaque=${ink.opaqueCount} top=#${(ink.topColor >>> 0)
      .toString(16)
      .padStart(8, '0')}x${ink.topColorCount}`
  );
}

function expectDrawn(what: string, ink: Ink, atLeast: number): void {
  if (ink.inkCount < atLeast) {
    throw new Error(
      `${describeInk(what, ink)} - expected at least ${atLeast} pixels of ` +
        `${TINT_CSS}.`
    );
  }
}

/**
 * Cover the screen the control is on and uncover it again, insisting it is drawn at every step.
 * The ink counts are the answer to "did it come back": the container that holds the control now
 * is the control's own box, and a control whose composition died paints nothing there.
 */
type Pop = 'live owner' | 'uncreated owner';

async function popBackToTheControl(
  testId: string,
  renderControl: () => ReactElement,
  pop: Pop = 'live owner'
): Promise<void> {
  const inkModule = await probeModule();
  const { unmount } = await render(renderControl());
  let moved = false;
  try {
    const box = await waitForBox(testId);
    await sleep(250);
    const mounted = await inkModule.paintedInk(testId, TINT, 26);
    console.log(describeInk('mounted', mounted));
    expectDrawn('mounted', mounted, MINIMUM_INK);

    // Cover it: the control composes under an owner of its own, the way it does inside a
    // fragment's view. It has to draw there, or the pop below moves nothing that matters.
    const pushed = await inkModule.pushUnderFragment(testId);
    moved = true;
    console.log(`pushUnderFragment: ${pushed}`);
    const underFragment = await fragmentInk(inkModule);
    console.log(describeInk('under a fragment owner', underFragment));
    const px = PixelRatio.get();
    expect(
      Math.abs(underFragment.width - box.width * px),
      `the container is ${underFragment.width}px wide and "${testId}" is ` +
        `${box.width}dp at ${px}px/dp`
    ).toBeLessThanOrEqual(2);
    expectDrawn('under a fragment owner', underFragment, MINIMUM_INK);

    // Uncover it: the owner the composition belongs to is destroyed while the control is
    // detached, and the same view re-attaches under a new one.
    const popped =
      pop === 'live owner'
        ? await inkModule.popToNewFragment(testId)
        : await inkModule.popToUncreatedFragment(testId);
    console.log(`${pop} pop: ${popped}`);
    if (pop === 'uncreated owner') {
      expect(
        popped,
        'the host must re-attach before its new owner is created, as on a real pop'
      ).toMatch(/afterReattach=\{[^}]*ownerState=INITIALIZED\}/);
    }
    // The fixture has to reach the broken state, or a green below would prove nothing: the
    // view must still be holding a composition that its owner's death has already disposed.
    expect(
      popped,
      'destroying the owner left the control in this state, which is not the broken one'
    ).toMatch(/afterDestroy=\{[^}]*hasComposition=true\|disposed=true/);
    const after = await fragmentInk(inkModule);
    console.log(describeInk('after the pop', after));
    expectDrawn('after the pop', after, MINIMUM_INK);
    expect(
      after.inkCount,
      `the pop left ${after.inkCount} of the ${underFragment.inkCount} ink pixels the ` +
        `control drew on the covered screen (${describeInk('after', after)})`
    ).toBeGreaterThanOrEqual(underFragment.inkCount * 0.5);
  } finally {
    if (moved) {
      console.log(`leaveFragment: ${await inkModule.leaveFragment(testId)}`);
    }
    unmount();
  }
}

async function fragmentInk(probe: ProbeModule): Promise<Ink> {
  await sleep(350);
  return probe.fragmentInk(TINT, 26);
}

describe('ComposeReattach', () => {
  afterEach(() => {
    cleanup();
  });

  it('draws a control again after a stack pop destroys the owner it composed under', async () => {
    await popBackToTheControl('pop-button', () => (
      <View style={{ padding: 24 }}>
        <Button
          title="Save"
          variant="filled"
          tintColor={TINT_CSS}
          testID="pop-button"
        />
      </View>
    ));
  });

  it('draws a Host group again after the same pop', async () => {
    await popBackToTheControl('pop-host', () => (
      <View style={{ padding: 24 }}>
        <Host testID="pop-host" style={{ width: 320 }}>
          <Button title="Save" variant="filled" tintColor={TINT_CSS} />
        </Host>
      </View>
    ));
  });

  it('draws a control again when it re-attaches before its new owner is created', async () => {
    await popBackToTheControl(
      'pop-uncreated-button',
      () => (
        <View style={{ padding: 24 }}>
          <Button
            title="Save"
            variant="filled"
            tintColor={TINT_CSS}
            testID="pop-uncreated-button"
          />
        </View>
      ),
      'uncreated owner'
    );
  });

  it('draws a Host group again when it re-attaches before its new owner is created', async () => {
    await popBackToTheControl(
      'pop-uncreated-host',
      () => (
        <View style={{ padding: 24 }}>
          <Host testID="pop-uncreated-host" style={{ width: 320 }}>
            <Button title="Save" variant="filled" tintColor={TINT_CSS} />
          </Host>
        </View>
      ),
      'uncreated owner'
    );
  });
});
