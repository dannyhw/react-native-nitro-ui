# FIX43 review — standard and outlined IconButtons follow the theme on Android

**Branch:** `task/FIX43-icon-button-content-color` at `58dadeb7` (base `main` `38c76d33`) ·
**Verdict: MERGE WITH FIXES**

The fix is right and small. The code needs no change. Three cheap items are owed before merge:
the README Android shot the brief asked for, a changeset, and a docs bullet that was spliced into
the middle of another bullet.

## What was checked

- **Gates:** `node scripts/gate.mjs check` passed on this tree (18 of 18, 57.6 s).
  `need --for review` prints "review is satisfied on this code tree" (check, harness:ios and
  harness:android are green on their digests).
- **Material's source:** in the material3 1.5.0-beta02 bytecode, `outlinedIconButtonBorder`,
  `iconToggleButtonColors` and `outlinedIconToggleButtonColors` read `LocalContentColor`. That
  agrees with the report.
- **State matrix:** the control provides `tintColor ?: onSurfaceVariant` only for `standard` and
  `outlined`. That gives:
  - enabled: `onSurfaceVariant`
  - disabled: the same at 38%
  - unchecked toggle: `onSurfaceVariant`
  - checked standard toggle: `primary` (Material's own token)
  - checked outlined toggle: `inverseSurface` / `inverseOnSurface`
  - the ring: the glyph's ink, from the non-vibrant API
  - pressed: Material's state layer over the same content colour

  `filled` and `tonal` pass through the ambient colour untouched.
- **Caches:** the ink is a function of (scheme, variant, tint) alone, which is exactly the
  `VariantColorCache` key. `adopt()` clears the cache on a new `ColorScheme` identity. The only
  other caller is the Stepper, which asks for `Tonal`, and Tonal ignores the ambient colour.
  No stale colour can be shared across schemes. On device, a live dark-to-light switch on the
  mounted screen redraws the glyph `#40434B`, and a light-to-dark switch redraws it `#C9CAD4`.
- **No change for the other variants:** I pixel-diffed main against the fix on the example app's
  Icons screen (150 × 150 px crops of the 1080 px screenshots, fuzz 2%). In light and in dark mode, 0 pixels differ
  for:
  - the filled and tonal Variants buttons
  - the real-input filled, tonal and two disabled buttons
  - the square filled, `#c2185b`-tinted tonal and tonal toggle buttons

  Only standard and outlined changed. The measured glyph colour of the standard button:

  | Mode  | main      | fix       |
  | ----- | --------- | --------- |
  | light | `#000000` | `#40434B` |
  | dark  | `#000000` | `#C9CAD4` |

  In dark mode on main the glyph is invisible: the whole ladder and the standard and outlined
  Variants buttons are blank.
- **Tests:** `IconButtonInk.android.harness.tsx` reads drawn pixels against the tokens the
  device's own scheme names. Matches are exact (`closest` must equal the token) and there are
  hit-count floors. The red proofs in the report are concrete, and the light-mode reading fails
  on main by itself (`#434343` ≠ `#40434B`).
- **The changed `IconButton.harness.tsx` test was not loosened.** Every `expect` is unchanged,
  and only the colour the untinted ring is read against moved, from `#000000` to the scheme's
  token. A black ring now fails where it used to pass.
- **Public API:** `nitroUiCore.materialThemeReport(): string` was already on the public object
  (`etc/react-native-nitro-ui.api.md:652`) and its signature is unchanged. No API report change
  is due, and the typed surface is not widened. Only the test-only string grows, and the JSDoc
  says so. The right shape for this fix is to keep the new fields where they are; see N1 for the
  example string.

## Findings

**M1 — the README Android screenshot is owed.** File:
`docs/images/components/icon-button-android.png`.
- The brief's Out-of-scope clause says to retake the Android shot when the fix changes its
  light-mode look. It does: the standard, outlined and unchecked-toggle glyphs go from `#000000`
  to `onSurfaceVariant`, measured above.
- The report lists the retake as a follow-up "outside this round's budget". It is a brief
  requirement, not a follow-up.
- The current shot also shows a black ring on the *disabled* outlined button and a grey ring on
  the enabled one. It does not match what main draws either, so a retake is due regardless.
- Retake it per CONTRIBUTING "Adding a component" (720 px wide).

**M2 — no changeset.**
- This is a user-visible Android fix (issue #153). CONTRIBUTING "Releasing" step 1 asks for a
  `patch` changeset, as `.changeset/compose-reattach.md` did for the previous fix.
- Add one that says: on Android, standard and outlined IconButtons draw their glyph and ring in
  the theme's colour, so they are visible in dark mode; and a disabled tinted one dims its tint.

**M3 — the new docs bullet is spliced into another bullet.** File:
`docs/components/icon-button.md:54-63`.
- The new bullet (57-60) was inserted between "…and their per-size shapes" and that bullet's own
  parenthetical `(IconButtonDefaults.shapes(shape, pressedShape) and toggleableShapes(…)…)`.
- The page now says that a checked toggle's colour token is
  `IconButtonDefaults.shapes(…)`, and the colour-roles bullet ends without its shapes.
- Move lines 61-63 back to the end of line 56, and put the new bullet after them.

**N1 — the example string in the doc comment is not what the device prints.** File:
`src/NitroUiCore.ts:54`.
- The comment's example is `…other=0;dark=true;primary=D0BCFF`.
- `NitroUiMaterialTheme.report()` prints `…;other=…;created=…;dark=…;onSurfaceVariant=…;primary=…`.
- Either print the full format or drop the example.
- Follow-up, not for this round: move test-only reads from the public `nitroUiCore` to
  `nitroUiNativeCore()` (`@internal`), so that app-facing JSDoc stops describing harness state.

**N2 — the gate exercises light mode only.**
- `harness:android` runs in whatever mode the emulator is in, which is light. The dark half of
  `IconButtonInk` is proven only by the worker's manual dark run.
- The light run alone still fails on main, so the regression is guarded. Note it as a follow-up:
  a dark-mode pass, or a fixture that forces a dark scheme on a host.

**N3 — the theme report can tear.** File:
`android/src/main/java/com/margelo/nitro/nitroui/core/NitroUiMaterialTheme.kt:30-36`.
- `dark`, `onSurfaceVariant` and `primary` are three separate `@Volatile` fields, so a read
  during a live mode switch can pair one scheme's mode with the other's tokens.
- This is test-only and harmless today. One immutable snapshot in a single volatile field would
  close it.

**N4 — the outlined ring uses the non-vibrant colour.** Follow-up already in the report, and I
agree.
- The ring is `onSurfaceVariant`, from Compose's non-vibrant `outlinedIconButtonBorder`.
- The M3 Expressive spec pairs that ink with an `outlineVariant` ring, which is Compose's
  `…VibrantBorder` API.
- The issue asked only that the border follow the scheme, and it does.

## Screenshots

These are kept outside the repo, in `~/.nitro-ui/review-shots/FIX43R/`. All are the example
app's Icons screen on the leased Android 15 emulator (Pixel 9 profile). "main" is the `FIX42`
worktree's build (`b3693055`), whose IconButton and theme Kotlin is identical to `main`.

| Shot | File |
| --- | --- |
| fix, light, top | `fix-light-top.png` |
| fix, light, scrolled | `fix-light-scrolled.png` |
| fix, dark, top (cold launch) | `fix-dark-top.png` |
| fix, dark, scrolled | `fix-dark-scrolled.png` |
| fix, live switch light → dark | `fix-dark-live-switch.png` |
| fix, live switch dark → light | `fix-light-live-switch.png` |
| main, light, top | `main-light-top.png` |
| main, light, scrolled | `main-light-scrolled.png` |
| main, dark, top | `main-dark-top.png` |
| main, dark, scrolled | `main-dark-scrolled.png` |

The emulator was left in light mode and the lease released.
