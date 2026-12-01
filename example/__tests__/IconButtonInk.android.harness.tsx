import type { ReactNode } from 'react';
import {
  Appearance,
  TurboModuleRegistry,
  View,
  processColor,
} from 'react-native';
import {
  afterEach,
  cleanup,
  describe,
  expect,
  it,
  render,
} from 'react-native-harness';
import { IconButton, nitroUiCore } from 'react-native-nitro-ui';

/**
 * What colour a `standard` or `outlined` IconButton draws its glyph in.
 *
 * Neither variant has a container, so Material reads their ink - and an outlined
 * one's ring - out of the ambient content colour, and a hosted composition has no
 * `Surface` above the control to fill that in. Left unset it is `Color.Black`,
 * which is invisible on a dark screen and the wrong token on a light one, so the
 * scheme's own icon-button colour has to reach the control.
 *
 * The colour it should be is the device's, not a constant: the harness reads it
 * out of the theme (`materialThemeReport`) and then asks whether the pixels say the
 * same. Run the suite in light and in dark mode - the device decides which token is
 * expected, and both are wrong in the same way when the ink is black.
 */

/** A glyph the example app ships in `res/drawable/`. */
const SHIPPED = 'nitroui_test_star';

const TINT_CSS = '#FF00A0';

/** The probe's own backdrop, over which a translucent glyph is composited. */
const BACKDROP = '#808080';

/** Material's own disabled content alpha. */
const DISABLED_ALPHA = 0.38;

/** The least ink a 24 dp glyph must leave on screen to count as drawn. */
const MIN_GLYPH_INK = 300;

/** At least this many more pixels come from the outlined button's ring. */
const MIN_RING_INK = 40;

/** How far a drawn blend may sit from the value computed for it. */
const BLEND_SLACK = 12;

type ViewInfo = { x: number; y: number; width: number; height: number };
type HarnessUiModule = {
  queryByTestId(testId: string): ViewInfo | null;
};
const harnessUi = TurboModuleRegistry.getEnforcing(
  'HarnessUI'
) as unknown as HarnessUiModule;

type Handle = {
  nuiTestPixelProbe(color: number): void;
  nuiTestPixelReport(): string;
};

const handles = new Map<string, Handle>();
const capture =
  (testId: string) =>
  (handle: Handle): void => {
    handles.set(testId, handle);
  };

const rowStyle = { flexDirection: 'row', flexWrap: 'wrap' } as const;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function pollUntil<T>(
  read: () => T | null,
  failure: () => Error,
  timeoutMs = 8000
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value != null) return value;
    if (Date.now() > deadline) throw failure();
    await sleep(25);
  }
}

function handleOf(testId: string): Handle {
  const handle = handles.get(testId);
  if (handle == null) {
    throw new Error(`"${testId}" never handed back a hybridRef handle.`);
  }
  return handle;
}

async function laidOut(testId: string): Promise<void> {
  await pollUntil(
    () => (harnessUi.queryByTestId(testId) == null ? null : true),
    () => new Error(`testID "${testId}" was never laid out.`)
  );
  // Two frames more: the probe draws the view as it stands.
  await sleep(120);
}

async function show(buttons: ReactNode): Promise<void> {
  await render(<View style={rowStyle}>{buttons}</View>);
}

/** Probes `testId` for `color` and waits for this probe's own answer. */
async function probe(testId: string, color: number): Promise<string> {
  const handle = handleOf(testId);
  const before = handle.nuiTestPixelReport();
  handle.nuiTestPixelProbe(color);
  return pollUntil(
    () => {
      const next = handle.nuiTestPixelReport();
      return next === '' || next === before ? null : next;
    },
    () =>
      new Error(
        `the pixel probe for "${testId}" never reported. Last report: ` +
          `"${handle.nuiTestPixelReport()}".`
      ),
    8000
  );
}

function hitsOf(report: string): number {
  const hits = / hits=(\d+)/.exec(report);
  return hits == null ? 0 : Number(hits[1]);
}

/** The one pixel on screen nearest the colour asked for. */
function closestOf(report: string): string {
  return / closest=(#[0-9A-Fa-f]{6})/.exec(report)?.[1]?.toUpperCase() ?? '';
}

/** The probe line without its box, for a log or a failure message. */
function probeNote(report: string): string {
  return report.replace(/^n=\d+ size=\d+x\d+ /u, '');
}

function channelsOf(hex: string): number[] {
  const digits = hex.replace('#', '');
  return [
    parseInt(digits.slice(0, 2), 16),
    parseInt(digits.slice(2, 4), 16),
    parseInt(digits.slice(4, 6), 16),
  ];
}

/** The probe's own scale: the summed per-channel difference. */
function colourDistance(a: string, b: string): number {
  const left = channelsOf(a);
  const right = channelsOf(b);
  return left.reduce(
    (total, channel, index) =>
      total + Math.abs(channel - (right[index] ?? channel)),
    0
  );
}

/** `top` drawn at `alpha` over `bottom`, as the sampler will see it. */
function blendOf(top: string, bottom: string, alpha: number): string {
  const topChannels = channelsOf(top);
  const bottomChannels = channelsOf(bottom);
  const mixed = topChannels.map((channel, index) =>
    Math.round(channel * alpha + (bottomChannels[index] ?? 0) * (1 - alpha))
  );
  return `#${mixed
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

/** How light a colour is: 0 for black, 1 for white. */
function luminanceOf(hex: string): number {
  const [red, green, blue] = channelsOf(hex);
  return ((red ?? 0) + (green ?? 0) + (blue ?? 0)) / (3 * 255);
}

type Theme = { dark: boolean; onSurfaceVariant: string; primary: string };

/**
 * The scheme the last theme root composed: which way round it is, and the two
 * tokens this suite reads a control's ink against.
 */
async function themeReport(what: string): Promise<Theme> {
  return pollUntil(
    () => {
      const fields = new Map<string, string>();
      for (const pair of nitroUiCore.materialThemeReport().split(';')) {
        const at = pair.indexOf('=');
        if (at > 0) fields.set(pair.slice(0, at), pair.slice(at + 1));
      }
      const token = fields.get('onSurfaceVariant') ?? 'none';
      const primary = fields.get('primary') ?? 'none';
      if (token === 'none' || primary === 'none') return null;
      return {
        dark: fields.get('dark') === 'true',
        onSurfaceVariant: `#${token}`.toUpperCase(),
        primary: `#${primary}`.toUpperCase(),
      };
    },
    () =>
      new Error(
        `${what}: the theme never reported its colour scheme - ` +
          `"${nitroUiCore.materialThemeReport()}". A control must have composed ` +
          'first, and the scheme must name both tokens.'
      )
  );
}

function inkOf(token: string): number {
  return processColor(token) as number;
}

async function inkReadAs(
  testId: string,
  token: string
): Promise<{ closest: string; hits: number; report: string }> {
  const report = await probe(testId, inkOf(token));
  return { closest: closestOf(report), hits: hitsOf(report), report };
}

const buttons: ReactNode = (
  <>
    <IconButton
      accessibilityLabel="standard"
      androidIcon={SHIPPED}
      systemImage="star"
      testID="ink-standard"
      hybridRef={capture('ink-standard')}
    />
    <IconButton
      accessibilityLabel="outlined"
      androidIcon={SHIPPED}
      systemImage="star"
      testID="ink-outlined"
      variant="outlined"
      hybridRef={capture('ink-outlined')}
    />
    <IconButton
      accessibilityLabel="disabled standard"
      androidIcon={SHIPPED}
      disabled
      systemImage="star"
      testID="ink-disabled"
      hybridRef={capture('ink-disabled')}
    />
    <IconButton
      accessibilityLabel="filled"
      androidIcon={SHIPPED}
      systemImage="star"
      testID="ink-filled"
      variant="filled"
      hybridRef={capture('ink-filled')}
    />
    <IconButton
      accessibilityLabel="tonal"
      androidIcon={SHIPPED}
      systemImage="star"
      testID="ink-tonal"
      variant="tonal"
      hybridRef={capture('ink-tonal')}
    />
    <IconButton
      accessibilityLabel="tinted standard"
      androidIcon={SHIPPED}
      systemImage="star"
      testID="ink-tint-standard"
      tintColor={TINT_CSS}
      hybridRef={capture('ink-tint-standard')}
    />
    <IconButton
      accessibilityLabel="tinted outlined"
      androidIcon={SHIPPED}
      systemImage="star"
      testID="ink-tint-outlined"
      tintColor={TINT_CSS}
      variant="outlined"
      hybridRef={capture('ink-tint-outlined')}
    />
    <IconButton
      accessibilityLabel="toggle off"
      androidIcon={SHIPPED}
      checked={false}
      onCheckedChange={() => {}}
      systemImage="star"
      testID="ink-toggle-off"
      hybridRef={capture('ink-toggle-off')}
    />
    <IconButton
      accessibilityLabel="toggle on"
      androidIcon={SHIPPED}
      checked
      onCheckedChange={() => {}}
      systemImage="star"
      testID="ink-toggle-on"
      hybridRef={capture('ink-toggle-on')}
    />
  </>
);

const ids = [
  'ink-standard',
  'ink-outlined',
  'ink-disabled',
  'ink-filled',
  'ink-tonal',
  'ink-tint-standard',
  'ink-tint-outlined',
  'ink-toggle-off',
  'ink-toggle-on',
];

afterEach(() => {
  cleanup();
  handles.clear();
});

describe('IconButtonInk', () => {
  it('draws the glyph in the scheme, in the mode the device is in', async () => {
    await show(buttons);
    for (const testId of ids) {
      await laidOut(testId);
    }
    const theme = await themeReport('after the first controls composed');

    // The premise: the app really is in the mode the theme believes, and that
    // mode's icon-button colour is on the right side of grey. Black, which is
    // what an unset content colour draws, is on the wrong side in dark mode and
    // the wrong token in light mode - so this fails either way.
    const scheme = Appearance.getColorScheme() ?? 'light';
    expect(theme.dark).toBe(scheme === 'dark');
    const ink = theme.onSurfaceVariant;
    const light = luminanceOf(ink) > 0.5;
    expect(theme.dark).toBe(light);

    for (const testId of ['ink-standard', 'ink-outlined']) {
      const drawn = await inkReadAs(testId, ink);
      console.log(
        `icon-button ink: mode=${scheme} token=${ink} ${testId} ` +
          `${probeNote(drawn.report)}`
      );
      expect(drawn.closest).toBe(ink);
      expect(drawn.hits).toBeGreaterThanOrEqual(MIN_GLYPH_INK);
    }
  });

  it('draws the outlined ring in the same ink as its glyph', async () => {
    await show(buttons);
    for (const testId of ids) {
      await laidOut(testId);
    }
    const { onSurfaceVariant: ink } = await themeReport('before the ring read');
    const standard = await inkReadAs('ink-standard', ink);
    const outlined = await inkReadAs('ink-outlined', ink);

    // Both draw the same glyph in the same colour, so everything the ring adds is
    // ink the standard control does not have.
    const ring = outlined.hits - standard.hits;
    console.log(
      `outlined ring ink: token=${ink} standard=${String(
        standard.hits
      )} outlined=${String(outlined.hits)} ring=${String(ring)}`
    );
    expect(outlined.closest).toBe(ink);
    expect(ring).toBeGreaterThanOrEqual(MIN_RING_INK);
  });

  it('dims the disabled glyph by Material’s own alpha', async () => {
    await show(buttons);
    for (const testId of ids) {
      await laidOut(testId);
    }
    const { onSurfaceVariant: ink } = await themeReport(
      'before the disabled read'
    );
    const dim = blendOf(ink, BACKDROP, DISABLED_ALPHA);
    const drawn = await inkReadAs('ink-disabled', dim);
    console.log(
      `disabled ink: token=${ink} expected=${dim} ` + probeNote(drawn.report)
    );
    expect(drawn.hits).toBeGreaterThanOrEqual(MIN_GLYPH_INK);
    expect(colourDistance(drawn.closest, dim)).toBeLessThanOrEqual(BLEND_SLACK);
    // The enabled colour, not a dimmed one, is what must be missing.
    expect(colourDistance(drawn.closest, ink)).toBeGreaterThanOrEqual(60);
  });

  it('keeps a `tintColor` ahead of the scheme, and a container its own ink', async () => {
    await show(buttons);
    for (const testId of ids) {
      await laidOut(testId);
    }
    const { onSurfaceVariant: ink } = await themeReport('before the tint read');

    for (const testId of ['ink-tint-standard', 'ink-tint-outlined']) {
      const drawn = await inkReadAs(testId, TINT_CSS);
      console.log(`tinted ink: ${testId} ${probeNote(drawn.report)}`);
      expect(drawn.closest).toBe(TINT_CSS);
      expect(drawn.hits).toBeGreaterThanOrEqual(MIN_GLYPH_INK);
    }

    // A `filled` or `tonal` control takes its ink from its container's role, so
    // not one pixel of it is drawn in the icon-button token.
    for (const testId of ['ink-filled', 'ink-tonal']) {
      const drawn = await inkReadAs(testId, ink);
      console.log(
        `container variant: ${testId} token=${ink} ` + probeNote(drawn.report)
      );
      expect(drawn.closest).not.toBe(ink);
    }
  });

  it('gives a toggle each state its own token colour', async () => {
    await show(buttons);
    for (const testId of ids) {
      await laidOut(testId);
    }
    const { onSurfaceVariant: ink, primary } = await themeReport(
      'before the toggle read'
    );

    const off = await inkReadAs('ink-toggle-off', ink);
    const on = await inkReadAs('ink-toggle-on', primary);
    console.log(
      `toggle ink: off token=${ink} ${probeNote(off.report)} / on ` +
        `primary=${primary} ${probeNote(on.report)}`
    );
    expect(off.closest).toBe(ink);
    expect(off.hits).toBeGreaterThanOrEqual(MIN_GLYPH_INK);
    expect(on.closest).toBe(primary);
    expect(on.hits).toBeGreaterThanOrEqual(MIN_GLYPH_INK);
    // The two states are not drawn in the same colour.
    expect(off.closest).not.toBe(on.closest);
  });
});
