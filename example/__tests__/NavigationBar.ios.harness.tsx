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
 * The example app's test-only probe moves a mounted control into a real `UINavigationBar`'s view
 * tree, which is where react-native-screens puts a header item: in the bar's own tree, not in the
 * pushed controller's view. The app gains no navigation library for it.
 *
 * The flags of `adoptIntoBar` change how the control reaches the bar: 1 puts it in a centring
 * wrapper as iOS 26 does, 2 takes it out of the window first so it enters a window again inside the
 * bar, and 4 has a container adopt it during a layout pass.
 */
type BarProbeModule = {
  adoptIntoBar(via: number): Promise<string>;
  barGeometry(): Promise<string>;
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

function handle<T>(testId: string): Promise<T> {
  return pollUntil(
    () => (handles.get(testId) as T | undefined) ?? null,
    () => new Error(`"${testId}" never handed back a hybrid handle.`)
  );
}

/** The menu the system built for the trigger, or `null` while opening it has produced nothing. */
function drawnMenu(menu: MenuHandle): string | null {
  menu.nuiTestMenuProbe();
  const field = /drawn=([^;]*)/.exec(menu.nuiTestMenuReport())?.[1] ?? '-1';
  return field === '-1' ? null : field;
}

async function waitDrawnMenu(testId: string): Promise<string> {
  const menu = await handle<MenuHandle>(testId);
  return await pollUntil(
    () => drawnMenu(menu),
    () =>
      new Error(
        `"${testId}" opened no menu in the bar; its report is ` +
          `"${menu.nuiTestMenuReport()}".`
      )
  );
}

/** Opens the field's popover and waits for it: `presented` is field 1 of its report. */
async function waitPresented(testId: string): Promise<void> {
  const field = await handle<DatePickerHandle>(testId);
  field.nuiTestPresent();
  await pollUntil(
    () => (field.nuiTestStateReport().split('|')[1] === '1' ? true : null),
    () =>
      new Error(
        `"${testId}" never presented in the bar; its report is ` +
          `"${field.nuiTestStateReport()}".`
      )
  );
}

function renderMenu(testId: string): void {
  render(
    <View testID={testId} style={{ width: 120, height: 44 }}>
      <Menu
        title="Sort"
        variant="text"
        hybridRef={capture<MenuHandle>(`${testId}-handle`)}
        group={{
          actions: [
            { id: 'a', title: 'Recently edited' },
            { id: 'b', title: 'Title A-Z' },
          ],
        }}
      />
    </View>
  );
}

function renderDatePicker(): void {
  render(
    <View testID="picker-slot" style={{ width: 140, height: 44 }}>
      <DatePicker
        value={new Date(2027, 0, 15)}
        hybridRef={capture<DatePickerHandle>('picker-handle')}
      />
    </View>
  );
}

afterEach(async () => {
  await barProbe.releaseBar();
  handles.clear();
  cleanup();
  await sleep(60);
});

describe('a control in a navigation bar', () => {
  it('draws a Menu in the bar and opens its menu', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('inBar=1');
    // The bar's view belongs to its navigation controller, so that is the controller UIKit will
    // accept as the parent of the control's hosting controller.
    expect(adopted).toContain('container=UINavigationController');
    expect(await barProbe.barGeometry()).toContain('inside=1');
    expect(await waitDrawnMenu('menu-slot-handle')).toContain(
      'Recently edited'
    );
  });

  it('presents a DatePicker popover from the bar', async () => {
    renderDatePicker();
    await handle<DatePickerHandle>('picker-handle');

    expect(await barProbe.adoptIntoBar(0)).toContain('inBar=1');
    await waitPresented('picker-handle');
  });

  it('presents a DatePicker that entered the window inside the bar', async () => {
    renderDatePicker();
    await handle<DatePickerHandle>('picker-handle');

    // A header item that is rebuilt - a pushed screen, changed header options - is mounted into a
    // bar that already holds its item, so this is the control's first sight of a window.
    expect(await barProbe.adoptIntoBar(2)).toContain('inBar=1');
    await waitPresented('picker-handle');
  });

  it('adopts a control through the bar item wrapper of iOS 26', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    expect(await barProbe.adoptIntoBar(1 | 4)).toContain('inBar=1');
    expect(await waitDrawnMenu('menu-slot-handle')).toContain('Title A-Z');
  });

  it('is contained in the controller that holds it in the bar', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    // A bar's view belongs to its navigation controller, so that is the controller UIKit lets the
    // control be contained in. Anything else is a contradiction it raises on `addChild` for.
    const contained = await barProbe.adoptIntoBar(0);
    expect(contained).toContain('containerHolds=1');
    expect(contained).toContain('containerWindowed=1');
    expect(contained).not.toContain('container=none');
  });

  it('survives a bar item that is taken away and put back', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    await barProbe.adoptIntoBar(0);
    const back = await barProbe.releaseBar();
    expect(back).toContain('inBar=0');
    expect(back).toContain('containerHolds=1');

    expect(await barProbe.adoptIntoBar(0)).toContain('inBar=1');
    expect(await waitDrawnMenu('menu-slot-handle')).toContain(
      'Recently edited'
    );
  });
});
