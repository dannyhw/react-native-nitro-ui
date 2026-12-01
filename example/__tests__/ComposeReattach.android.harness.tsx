import {
  PixelRatio,
  processColor,
  TurboModuleRegistry,
  View,
} from "react-native";
import {
  afterEach,
  cleanup,
  describe,
  expect,
  it,
  render,
} from "react-native-harness";
import { Button, nitroUiCore } from "react-native-nitro-ui";

/**
 * A control on a screen that a native stack covers and then uncovers.
 *
 * react-native-screens removes the covered screen's fragment, and the fragment's view
 * `LifecycleOwner` — the owner the hosted control resolves, and the one the recomposer that runs
 * its composition belongs to — goes to DESTROYED. The screen comes back with the same view
 * instances under a new fragment view owner. `NitroUiProbe.popToNewFragment` repeats that with
 * real Android classes.
 */

const TINT_CSS = "#FF00A0";
const TINT = processColor(TINT_CSS) as number;

/** The least ink a filled Button's box must hold to count as drawn. */
const MINIMUM_INK = 500;

type ViewInfo = { x: number; y: number; width: number; height: number };
type HarnessUiModule = {
  queryByTestId(testId: string): ViewInfo | null;
};
const harnessUi = TurboModuleRegistry.getEnforcing(
  "HarnessUI",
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
    tolerance: number,
  ): Promise<Ink>;
  /** The box the moved control now occupies: its fragment container. */
  fragmentInk(colorArgb: number, tolerance: number): Promise<Ink>;
  pushUnderFragment(testTag: string): Promise<string>;
  popToNewFragment(testTag: string): Promise<string>;
  leaveFragment(testTag: string): Promise<string>;
};

let probe: ProbeModule | null = null;
async function probeModule(): Promise<ProbeModule> {
  if (probe == null) {
    probe = TurboModuleRegistry.getEnforcing(
      "NitroUiProbe",
    ) as unknown as ProbeModule;
  }
  return probe;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForBox(
  testId: string,
  timeoutMs = 10000,
): Promise<ViewInfo> {
  const deadline = nitroUiCore.now() + timeoutMs;
  for (;;) {
    const box = harnessUi.queryByTestId(testId);
    if (box != null) {
      return box;
    }
    if (nitroUiCore.now() > deadline) {
      throw new Error(
        `No element with testID "${testId}" within ${timeoutMs}ms.`,
      );
    }
    await sleep(50);
  }
}

/**
 * Ink of the moved control's own box, once the window has had frames to draw it. A control whose
 * composition died paints nothing there, so the count is the test's answer to "did it come back".
 */
async function probeSceneInk(): Promise<Ink> {
  const inkModule = await probeModule();
  await sleep(350);
  return inkModule.fragmentInk(TINT, 26);
}

function describeInk(what: string, ink: Ink): string {
  return (
    `${what}: box=${ink.width}x${ink.height}px ink=${ink.inkCount} ` +
    `opaque=${ink.opaqueCount} top=#${(ink.topColor >>> 0)
      .toString(16)
      .padStart(8, "0")}x${ink.topColorCount}`
  );
}

function expectDrawn(what: string, ink: Ink, atLeast: number): void {
  if (ink.inkCount < atLeast) {
    throw new Error(
      `${describeInk(what, ink)} - expected at least ${atLeast} pixels of ` +
        `${TINT_CSS}.`,
    );
  }
}

describe("ComposeReattach", () => {
  afterEach(() => {
    cleanup();
  });

  it("draws a control again after a stack pop destroys the owner it composed under", async () => {
    const testId = "pop-button";
    const { unmount } = await render(
      <View style={{ padding: 24 }}>
        <Button
          title="Save"
          variant="filled"
          tintColor={TINT_CSS}
          testID={testId}
        />
      </View>,
    );
    const inkModule = await probeModule();
    let moved = false;
    try {
      const box = await waitForBox(testId);
      await sleep(250);
      const before = await inkModule.paintedInk(testId, TINT, 26);
      console.log(describeInk("mounted", before));
      expectDrawn("mounted", before, MINIMUM_INK);

      // Cover the screen: the control now composes under an owner of its own, the way it does
      // inside a fragment's view. It must still draw there, or the rest proves nothing.
      const pushed = await inkModule.pushUnderFragment(testId);
      moved = true;
      console.log(`pushUnderFragment: ${pushed}`);
      const underFragment = await probeSceneInk();
      console.log(describeInk("under a fragment owner", underFragment));
      const px = PixelRatio.get();
      expect(
        Math.abs(underFragment.width - box.width * px),
        `the fragment container is ${underFragment.width}px wide and the control ` +
          `was ${box.width}dp at ${px}px/dp`,
      ).toBeLessThanOrEqual(2);
      expectDrawn("under a fragment owner", underFragment, MINIMUM_INK);

      // Uncover it: the old owner is destroyed while the control is detached, and the same view
      // re-attaches under a new one.
      const popped = await inkModule.popToNewFragment(testId);
      console.log(`popToNewFragment: ${popped}`);
      // The fixture has to reach the broken state, or a green here means nothing.
      expect(popped).toContain("afterDestroy={");
      expect(popped).toMatch(/afterDestroy=\{[^}]*disposed=true/);
      const after = await probeSceneInk();
      console.log(describeInk("after the pop", after));
      expectDrawn(
        "after the pop",
        after,
        Math.min(underFragment.inkCount, MINIMUM_INK),
      );
      expect(
        after.inkCount,
        `the pop left ${after.inkCount} of the ${underFragment.inkCount} ink pixels ` +
          `the control drew on the covered screen`,
      ).toBeGreaterThanOrEqual(underFragment.inkCount * 0.5);
    } finally {
      if (moved) {
        console.log(`leaveFragment: ${await inkModule.leaveFragment(testId)}`);
      }
      unmount();
    }
  });
});
