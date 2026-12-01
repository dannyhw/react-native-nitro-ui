# FIX43 — standard and outlined IconButtons follow the theme on Android

**Branch:** `task/FIX43-icon-button-content-color` (from `main` at `38c76d3`) ·
**Round:** 1 of up to 3 · **Lease:** `FIX43-fo4we` (`emulator-5574` / Metro `9295`)

## Summary

Issue #153: on Android a `standard` or `outlined` `IconButton` drew its glyph in `#000000` in
both modes. The bytecode of material3 1.5.0-beta02 says why:
`IconButtonDefaults.iconButtonColors()`, `outlinedIconButtonColors()` and
`outlinedIconButtonBorder()` all build their colour from `LocalContentColor`, and neither
`MaterialTheme` nor `MaterialExpressiveTheme` provides one — an app inherits it from a `Surface`.
A hosted control composes with nothing above it, so the ambient colour stayed Compose's default
black. `filled` and `tonal` name their own container roles, and `Menu`, `Chip` and `ListItem`
glyphs sit inside a Material container that provides one — so only these two variants went black.

The control now supplies that colour: `HybridNitroUiIconButton` provides `tintColor` when given,
otherwise `ColorScheme.onSurfaceVariant` — Material's own icon-button token — and Material
computes the rest: the enabled ink, the 38%-dimmed disabled ink, an unchecked toggle's ink, the
checked state's `primary`, and an outlined ring in its glyph's own ink. The Stepper, which shares
`iconButtonColors()`, asks only for `tonal`, whose colours ignore the ambient value. One change
follows, inside the two variants: a disabled button with a `tintColor` now dims that tint, not
black.

Not a `LocalContentColor` provider in `NitroUiTheme`, and the reason is a role: that colour is a
screen's body ink (`onSurface`), not the icon button's token, so a shared provider would leave
these two variants one role off the spec; `onSurfaceVariant` app-wide would make every control's
unroled content the icon-button colour. It would also change nothing today — no other glyph reads
the ambient colour, each sitting in a container that supplies its own — so it stays a follow-up
rather than a decision made here.

The caches stay sound: the ink is a function of (scheme, variant, tint) alone, so
`PressColors`/`ToggleColors` keep their key, and a scheme swap is a new `ColorScheme` identity,
which `adopt()` already clears on.

`IconButton.harness.tsx` had the bug baked in: its untinted outlined-border test seeded the probe
with black and called that "the content colour the host leaves it with". It seeds with the
scheme's token now. Both harness files map to both platforms, so both suites were run.

The suite asks the device for the right colour: `materialThemeReport()` now names the scheme's
mode and its `onSurfaceVariant` and `primary` tokens, so no palette is hard-coded — `#40434B` in
light on this emulator, `#C9CAD4` in dark.

## Gates

| Gate | Result | Counts | Code tree | Duration | Load |
| --- | --- | --- | --- | --- | --- |
| `check` | **PASS** | 2307 tests / 107 suites | `1163c280fb29` | 55.0 s | start 1.9 / med 8.0 / max 9.4 |
| `harness:ios` | **PASS** (completed: 1 of 32 units re-run, attempt 1) | 27 tests / 1 suites | `1163c280fb29` (harness:ios digest) | 23.0 s + full run 15 m 07 s | start 4.1 / med 4.8 / max 5.1 |
| `harness:android` | **PASS** | 693 tests / 34 suites + isolated 6 tests / 3 suites | `1163c280fb29` (harness:android digest) | 18 m 56 s | start 2.6 / med 3.5 / max 11.8 |
| `real-input:ios` | missing | — | — | — | — |
| `real-input:android` | missing | — | — | — | — |
| `harness:android:IconButtonInk` | stale | 4 failed of 5 tests / 1 suites | fbf9d1f0b2dc (not this tree) | 14.2 s | start 5.1 / med 4.8 / max 5.1 |

`need --for review`: satisfied on this code tree — `check`, `harness:ios` and `harness:android` green; the two harness files count as both platforms. The `harness:ios` completion re-ran the one red unit of the full run (see Follow-ups). The `real-input` rows are merge-time gates and were not run.

## Red proofs

- `IconButtonInk › draws the glyph in the scheme, in the mode the device is in` ->
  `git checkout 43c1f0da -- android/src/main/java/com/margelo/nitro/nitroui/HybridNitroUiIconButton.kt`
  (the control provides no ink of its own again) -> dark: `expected '#808080' to be '#C9CAD4'`, light:
  `expected '#434343' to be '#40434B'`
- `… draws the outlined ring in the same ink as its glyph` -> same -> dark:
  `expected '#808080' to be '#C9CAD4'`, light: `expected '#434343' to be '#40434B'`
- `… dims the disabled glyph by Material's own alpha` -> same -> dark:
  `expected 0 to be greater than or equal to 300`, light:
  `expected 96 to be greater than or equal to 300`
- `… gives a toggle each state its own token colour` -> same -> dark:
  `expected '#808080' to be '#C9CAD4'`, light: `expected '#434343' to be '#40434B'`
- `IconButton · G23 › draws a tinted outlined border in the tint, dimmed while disabled, and
  not at all when checked` -> the fix, before its own test was updated ->
  `an enabled outlined button with no tint has no ring in its content colour (#000000) …
  want=#000000 hits=0 … closest=#40434B: expected 0 to be greater than 0` — that assertion said
  the ring must be black, which is the bug, so the test moved to the scheme's token.
- `… keeps a 'tintColor' ahead of the scheme, and a container its own ink` -> same -> stayed
  green, as it must: `tintColor`, `filled` and `tonal` look as they did. Green numbers from the
  same probes: glyph 671 px (light) / 652 px (dark), the ring's own ink +774 / +731, tinted
  controls `#FF00A0` with 642 / 1353 px, checked toggle `#2A4174` / `#B7CAFF`.

## Files changed

- `android/src/main/java/com/margelo/nitro/nitroui/HybridNitroUiIconButton.kt`: the variant's ink,
  provided where Material reads the ambient content colour.
- `android/src/main/java/com/margelo/nitro/nitroui/core/NitroUiMaterialTheme.kt`,
  `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`: the theme names its
  mode and two scheme tokens, for tests.
- `src/MaterialTheme.ts`, `src/NitroUiCore.ts`: the documented shape of that report.
- `example/__tests__/IconButtonInk.android.harness.tsx`: the five probes.
- `example/__tests__/IconButton.harness.tsx`: the untinted ring is read against the scheme
  instead of against black.
- `docs/components/icon-button.md`: where the Android ink comes from.

## Follow-ups

- core: no hosted control reads the ambient content colour today; a `NitroUiTheme` provider would
  fix that missing colour for the next one that does.
- icon-button: Material's `…Vibrant…` colour APIs pair `onSurfaceVariant` ink with an
  `outlineVariant` ring; these variants read one colour for both, as the non-vibrant API does.
- Flaky: `Form.harness.tsx` "hands no row back as a loss across 400 pt scrolls" (X29 r2, item 1), 2026-12-01, `harness:ios` started 09:26 UTC, seen once. It passed alone on the same tree in 21 s; the machine ran three other booted simulators and a load of 4.1 at the failure, and the list never moved off 226.67 pt while every integrity counter in the Form report stayed clean.
- README: `docs/images/components/icon-button-android.png` is the light-mode shot the fix
  changes (the bare glyph and ring are no longer pure black). Retaken shots were outside this
  round's budget.
- CONTRIBUTING, "README screenshots": the `initialSelection` example is wrong for a camelCase
  story file — the id is `toId` of the file name, which keeps its capitals folded but adds no
  separator, so `IconButton.stories.tsx` is `iconbutton--variants` and the kebab form the
  parenthetical describes answers `NoStoryMatchError`.

## Fix round 1

**M1 is done** — `docs/images/components/icon-button-android.png` is retaken from this branch's
build, whose stamp was fresh. Light mode, the lease's API 35 emulator (`emulator-5574`),
Storybook cold-launched into the `IconButton` `Variants` story by a scratch
`initialSelection`, since restored; the app pointed at Metro on 9295 by the `debug_http_host`
preference and `adb reverse`, both removed afterwards.

Same framing: `magick -crop 1080x1510+0+190 +repage -resize 720x`, the offset for which every
pixel the fix does not touch is bit-identical to the shot it replaces.

Beside the old file 5,913 of 725,040 pixels differ, and they are exactly the two variants' ink.
The bare standard and outlined glyphs go from `#000000` to the scheme's slate
`onSurfaceVariant` (`#3A3E46` here), the outlined ring from a neutral grey (`#9C9C9C`) to its own
glyph's ink, and a disabled outlined button's full-strength black ring is the dimmed token
(`#B4B5B9`) — the tone its disabled glyph already wears, and now the unchecked outlined toggle's
too. A disabled standard glyph went from dimmed black to the dimmed slate. Filled, tonal, every
caption and the checked toggles: no changed pixels.

`check` re-run green (55.0 s) and `need --for review` is satisfied; no other gate moved.
