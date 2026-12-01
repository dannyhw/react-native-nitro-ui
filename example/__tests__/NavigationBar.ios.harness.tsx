import { TurboModuleRegistry, View } from 'react-native';
import {
  afterEach,
  cleanup,
  describe,
  expect,
  it,
  render,
} from 'react-native-harness';
import { DatePicker, Menu } from 'react-native-nitro-ui';

/**
 * The example app's test-only probe: it moves a mounted view into a `UIBarButtonItem` of a real
 * `UINavigationController`, which is where react-native-screens puts a header item — in the bar's
 * own view tree, not the pushed controller's view. The app gains no navigation library for it.
 */
type BarProbeModule = {
  /** What the containment walk answers where this view sits now. */
  describe(testId: string): Promise<string>;
  adoptIntoBar(testId: string, parented: boolean): Promise<string>;
  barGeometry(testId: string): Promise<string>;
  releaseBar(): Promise<string>;
};
const barProbe = TurboModuleRegistry.getEnforcing(
  'NitroUiBarProbe'
) as unknown as BarProbeModule;

type MenuHandle = {
  nuiTestMenuProbe(): void;
  nuiTestMenuReport(): string;
};
type DatePickerHandle = {
  nuiTestPresent(): void;
  nuiTestStateReport(): string;
};

const handles = new Map<string, MenuHandle | DatePickerHandle>();
const capture =
  <T extends MenuHandle | DatePickerHandle>(testId: string) =>
  (view: T): void => {
    handles.set(testId, view);
  };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollUntil<T>(
  read: () => T | null,
  failure: () => Error,
  timeoutMs = 8000
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value != null) {
      return value;
    }
    if (Date.now() > deadline) {
      throw failure();
    }
    await sleep(50);
  }
}

async function menuHandle(testId: string): Promise<MenuHandle> {
  return await pollUntil(
    () => (handles.get(testId) as MenuHandle | undefined) ?? null,
    () => new Error(`"${testId}" never handed back a hybrid handle.`)
  );
}

/** The menu the system built for the trigger, or `-1` when opening it produced nothing. */
function drawnMenu(handle: MenuHandle): string | null {
  handle.nuiTestMenuProbe();
  const field = /drawn=([^;]*)/.exec(handle.nuiTestMenuReport())?.[1] ?? '-1';
  return field === '-1' ? null : field;
}

/** `presented` of `millis|presented|…`. */
async function waitPresented(testId: string): Promise<void> {
  const handle = (await pollUntil(
    () => (handles.get(testId) as DatePickerHandle | undefined) ?? null,
    () => new Error(`"${testId}" never handed back a hybrid handle.`)
  )) as DatePickerHandle;
  handle.nuiTestPresent();
  await pollUntil(
    () => (handle.nuiTestStateReport().split('|')[1] === '1' ? true : null),
    () =>
      new Error(
        `"${testId}" never presented; its report is ` +
          `"${handle.nuiTestStateReport()}".`
      )
  );
}

/** Adopts the mounted view tagged `testId` into a navigation bar and returns the walk. */
async function adopt(testId: string, parented = false): Promise<string> {
  const walked = await barProbe.adoptIntoBar(testId, parented);
  // Printed before anything else can go wrong, so a crash leaves the walk in the log.
  console.log(`nitro-ui bar containment: ${testId} -> ${walked}`);
  await sleep(120);
  return walked;
}

afterEach(async () => {
  await barProbe.releaseBar();
  handles.clear();
  cleanup();
  await sleep(60);
});

describe('a control in a navigation bar', () => {
  it('draws a Menu in the bar and opens its menu', async () => {
    render(
      <View testID="menu-slot" style={{ width: 120, height: 44 }}>
        <Menu
          title="Sort"
          variant="text"
          hybridRef={capture<MenuHandle>('bar-menu')}
          group={{
            actions: [
              { id: 'a', title: 'Recently edited' },
              { id: 'b', title: 'Title A-Z' },
            ],
          }}
        />
      </View>
    );
    await menuHandle('bar-menu');

    const walked = await adopt('menu-slot');
    expect(walked).toContain('inBar=1');

    const geometry = await barProbe.barGeometry('menu-slot');
    console.log(`nitro-ui bar containment: menu geometry ${geometry}`);
    expect(geometry).toContain('inBar=1');
    expect(geometry).toContain('inside=1');

    const handle = await menuHandle('bar-menu');
    const drawn = await pollUntil(
      () => drawnMenu(handle),
      () =>
        new Error(
          'the Menu in the bar never drew a menu when opened; last report ' +
            `"${handle.nuiTestMenuReport()}".`
        )
    );
    expect(drawn).toContain('Recently edited');
  });

  it('presents a DatePicker popover from the bar', async () => {
    render(
      <View testID="picker-slot" style={{ width: 140, height: 44 }}>
        <DatePicker
          value={new Date(2027, 0, 15)}
          hybridRef={capture<DatePickerHandle>('bar-picker')}
        />
      </View>
    );

    await adopt('picker-slot');
    expect(await barProbe.barGeometry('picker-slot')).toContain('inBar=1');
    await waitPresented('bar-picker');
  });

  it('survives a bar item that is taken away and put back', async () => {
    render(
      <View testID="again-slot" style={{ width: 120, height: 44 }}>
        <Menu
          title="Sort"
          variant="text"
          hybridRef={capture<MenuHandle>('again-menu')}
          group={{ actions: [{ id: 'a', title: 'Recently edited' }] }}
        />
      </View>
    );
    const handle = await menuHandle('again-menu');

    await adopt('again-slot');
    console.log(
      `nitro-ui bar containment: released -> ${await barProbe.releaseBar()}`
    );
    await adopt('again-slot');

    const drawn = await pollUntil(
      () => drawnMenu(handle),
      () =>
        new Error(
          'the Menu that came back into the bar never drew a menu; last report ' +
            `"${handle.nuiTestMenuReport()}".`
        )
    );
    expect(drawn).toContain('Recently edited');
  });
});
