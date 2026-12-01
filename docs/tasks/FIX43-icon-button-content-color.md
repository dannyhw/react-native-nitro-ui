# FIX43 — standard and outlined IconButtons follow the theme on Android

**Kind:** bugfix · **Devices:** android ·
**Budget:** 3 h for round one (median of the recent single-platform native bugfixes, minus the
investigation, which is done)

## Goal

On Android, a standard or outlined `IconButton` draws its glyph (and an outlined one its border) in
the Material 3 colours of the current scheme, so it is visible in dark mode and correct in light.

## Why

Issue #153: the glyph is `#000000` in both modes, invisible on dark backgrounds, because the hosted
composition provides no `LocalContentColor` and `iconButtonColors()` / `outlinedIconButtonColors()`
read it.

## Behaviour

1. In dark mode a standard and an outlined `IconButton` draw their glyph in the dark scheme's
   standard icon-button content colour (`onSurfaceVariant`); in light mode the light scheme's. The
   toggle forms (checked and unchecked) and the disabled state use Material's token colours for
   their state.
2. `filled` and `tonal` IconButtons, `tintColor`, and every other control look exactly as before
   (no visible change in light mode for anything but the two affected variants).
3. Two hosts in different schemes (or a scheme change while mounted) do not share a stale colour
   through the press/toggle colour caches.

## Proof

- A harness pixel test reads a standard and an outlined IconButton's glyph colour in dark and in
  light mode and fails on `main` (`#000000`) and passes with the fix. Red-proof line in the report.
- `node scripts/gate.mjs check` passes; `node scripts/gate.mjs need --for review` prints nothing
  missing.
- Light and dark screenshots of the example app's IconButton screen on Android, kept outside the
  repo, paths in the final message.

## Out of scope

- iOS. Any other control's colours. The README IconButton screenshots, unless the fix changes the
  light-mode look of the shot (then retake the Android one).
- The notes example app (branch `task/EX1-notes-example`).

## Decided already

- Fix it where the content colour is missing for every hosted control, if that is clean (for example
  a `LocalContentColor` provider in `NitroUiTheme`), or by passing the token colours for these two
  variants; say in the report which and why, and what else the shared provider changes.

## Context

- `android/src/main/java/com/margelo/nitro/nitroui/HybridNitroUiIconButton.kt` (colours ~313-395,
  glyph tint ~627), `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt`
  (`NitroUiTheme` ~807-821).
- `docs/components/icon-button.md`, `docs/DESIGN.md` on the Android theme.
