import { TurboModuleRegistry, View } from 'react-native';
import {
  afterEach,
  cleanup,
  describe,
  expect,
  it,
  render,
} from 'react-native-harness';
import { DatePicker, Menu, Picker } from 'react-native-nitro-ui';

/**
 * The example app's test-only probe moves a mounted control into a real `UINavigationBar`'s view
 * tree, which is where react-native-screens puts a header item: in the bar's own tree, not in the
 * pushed controller's view. The app gains no navigation library for it.
 *
 * The flags of `adoptIntoBar` change how the control reaches the bar: 1 puts it in a centring
 * wrapper as iOS 26 does, 2 takes it out of the window first so it enters a window again inside the
 * bar, and 4 has a container adopt it during a layout pass.
 *
 * Every answer says which controller UIKit holds the control's view by (`owner`), which controller
 * the library made a parent of (`container`), and what the probe's own controller holds: a
 * navigation controller's stack and top. Its children *are* its screens, so a control contained in
 * one becomes a screen an app never asked for, and a pop from a pushed screen lands on the control.
 */
type BarProbeModule = {
  adoptIntoBar(via: number): Promise<string>;
  barGeometry(): Promise<string>;
  menuPresenter(): Promise<string>;
  popScreen(): Promise<string>;
  popupRows(): Promise<string>;
  pushScreen(): Promise<string>;
  releaseBar(): Promise<string>;
};
const barProbe = TurboModuleRegistry.getEnforcing(
  'NitroUiBarProbe'
) as unknown as BarProbeModule;

type MenuHandle = {
  nuiTestSelectRow(id: string): void;
  nuiTestMenuProbe(): void;
  nuiTestMenuReport(): string;
};
type DatePickerHandle = {
  nuiTestPresent(): void;
  nuiTestStateReport(): string;
};
type PickerHandle = {
  nuiTestSelect(index: number): void;
};

const handles = new Map<string, MenuHandle | DatePickerHandle | PickerHandle>();
/** Every row the bar's `Menu` reported, in order. */
const picks: string[] = [];
const capture =
  <T extends MenuHandle | DatePickerHandle | PickerHandle>(testId: string) =>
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
        onSelect={(id) => {
          picks.push(id);
        }}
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

/** The options the Picker in the bar is given; a test asserts one of them by name. */
const PICKER_OPTIONS = ['Oldest first', 'By size'];

function renderPicker(): void {
  render(
    <View testID="picker-slot" style={{ width: 140, height: 44 }}>
      <Picker
        options={PICKER_OPTIONS}
        selectedIndex={0}
        hybridRef={capture<PickerHandle>('picker-handle')}
      />
    </View>
  );
}

/** The probe's stack, unchanged and ending on its own screen - what an app's back button needs. */
function expectScreenOnTop(answer: string): void {
  expect(answer).toContain('stack=1 top=NitroUiProbeScreen');
}

afterEach(async () => {
  await barProbe.releaseBar();
  handles.clear();
  picks.length = 0;
  cleanup();
  await sleep(60);
});

describe('a control in a navigation bar', () => {
  it('draws a Menu in the bar and opens its menu', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('inBar=1');
    // The bar's view belongs to its navigation controller, so that is the controller UIKit holds
    // the control's view by - and a stack is not allowed to gain an entry from it.
    expect(adopted).toContain('owner=UINavigationController');
    expectScreenOnTop(adopted);
    expect(await barProbe.barGeometry()).toContain('inside=1');
    expect(await waitDrawnMenu('menu-slot-handle')).toContain(
      'Recently edited'
    );
  });

  it('presents an open bar menu from a controller, not from its host', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('inBar=1');
    expectScreenOnTop(adopted);

    // The probe opens the menu the way the bar item's trigger does, reads the presentation UIKit
    // built for it, and closes it again. The controller hosting the control's content is the one
    // the bar leaves without a parent, and a presentation it starts is one UIKit says it does not
    // support: it belongs to a controller of the window, where the app's own modals come from.
    const opened = await barProbe.menuPresenter();
    expect(opened).toContain('open=1');
    expect(opened).toContain('hostingPresenters=none');
    expect(opened).toContain('rows=Recently edited,Title A-Z');
    expect(opened).toContain('closed=1');

    // The rows a tap shows are the rows the control reports, and the same trigger opens again
    // with the control still lying inside its bar.
    (await handle<MenuHandle>('menu-slot-handle')).nuiTestSelectRow('b');
    await sleep(150);
    expect(picks).toEqual(['b']);
    expect(await barProbe.menuPresenter()).toContain(
      'rows=Recently edited,Title A-Z'
    );
    expect(await barProbe.barGeometry()).toContain('inside=1');
  });

  it('presents a DatePicker popover from the bar', async () => {
    renderDatePicker();
    await handle<DatePickerHandle>('picker-handle');

    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('inBar=1');
    expectScreenOnTop(adopted);
    await waitPresented('picker-handle');
  });

  it('presents a DatePicker that entered the window inside the bar', async () => {
    renderDatePicker();
    await handle<DatePickerHandle>('picker-handle');

    // A header item that is rebuilt - a pushed screen, changed header options - is mounted into a
    // bar that already holds its item, so this is the control's first sight of a window.
    const adopted = await barProbe.adoptIntoBar(2);
    expect(adopted).toContain('inBar=1');
    expectScreenOnTop(adopted);
    await waitPresented('picker-handle');
  });

  it('opens a Picker popup from the bar', async () => {
    renderPicker();
    await handle<PickerHandle>('picker-handle');

    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('inBar=1');
    expectScreenOnTop(adopted);
    // The rows of the popup the bar item's own trigger carries: a `UIButton` whose `menu` SwiftUI
    // filled in and shows as its primary action is a control that opens on a tap.
    expect(await barProbe.popupRows()).toContain(
      `menu=${PICKER_OPTIONS.join(',')}`
    );
  });

  it('adopts a control through the bar item wrapper of iOS 26', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    const adopted = await barProbe.adoptIntoBar(1 | 4);
    expect(adopted).toContain('inBar=1');
    expectScreenOnTop(adopted);
    expect(await waitDrawnMenu('menu-slot-handle')).toContain('Title A-Z');
  });

  it("leaves a bar item out of its controller's content", async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    // A bar's view belongs to its navigation controller, and that controller's children are its
    // screens: naming it as the host's parent would push the control as a screen, so the library
    // leaves the control uncontained and presents from the nearest controller in the window.
    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('owner=UINavigationController');
    expect(adopted).toContain('container=none');
    expectScreenOnTop(adopted);
    expect(await waitDrawnMenu('menu-slot-handle')).toContain(
      'Recently edited'
    );
  });

  it('lands a pop back on the screen a bar item sits in', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    expect(await barProbe.adoptIntoBar(0)).toContain('inBar=1');
    // A screen pushed onto that stack and popped again is the back button's own step, with a bar
    // item mounted in it: where the pop comes to rest is what an app cannot recover from.
    expect(await barProbe.pushScreen()).toContain('top=NitroUiProbeDetail');
    expectScreenOnTop(await barProbe.popScreen());
  });

  it('survives a bar item that is taken away and put back', async () => {
    renderMenu('menu-slot');
    await handle<MenuHandle>('menu-slot-handle');

    await barProbe.adoptIntoBar(0);
    const back = await barProbe.releaseBar();
    expect(back).toContain('inBar=0');
    // Out of the bar and in the screen again, the control is contained as it always was.
    expect(back).toContain('containerHolds=1');

    const adopted = await barProbe.adoptIntoBar(0);
    expect(adopted).toContain('inBar=1');
    expectScreenOnTop(adopted);
    expect(await waitDrawnMenu('menu-slot-handle')).toContain(
      'Recently edited'
    );
  });
});
