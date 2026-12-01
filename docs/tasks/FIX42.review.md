# FIX42 review — controls survive a native-stack push and pop on Android

**Head reviewed:** `63016bf0` on `task/FIX42-compose-reattach` (base `main` `97caaf33`)

## Verdict: MERGE WITH FIXES

The fix is correct and does what the brief asks. The host watches the owner it composed under. If
that owner is destroyed, the host drops the stale composition at the next attach under a live
owner, and the attach composes again from the current model. An ordinary detach and attach under
the same owner is a no-op, so the composition and its state survive. `drop()` and
`releaseOwnCompositionGuards()` remove the observer, and so does every switch to another owner.
Everything runs on the main thread. The red proof is real: on the reverted host the box holds
`ink=0`. The fixture also asserts that it reached `disposed=true` before the re-attach, so it
cannot pass by accident. The probe is example-only and calls only the public `drop()`.

The one must-fix is the stated cause in the design doc and in comments. It does not match what
Compose does in an app, and the design doc is the record. That is a text fix and needs no gate
re-run beyond `check`.

Gates here: `node scripts/gate.mjs check` PASS (18/18, 56.5 s). `need --for review`: "review is
satisfied on this code tree."

## Findings

### Must

**M1. The stated mechanism is wrong for a real app.**
`docs/DESIGN.md:92-97`, `android/src/main/java/com/margelo/nitro/nitroui/core/NitroComposeHost.kt:108-111`,
`example/__tests__/ComposeReattach.android.harness.tsx:21-27`,
`example/android/app/src/main/java/nitroui/example/NitroUiProbePackage.kt` (KDoc of `pushUnderFragment`).

All four say the composition dies because "Compose runs it on a recomposer that cancels when that
owner is destroyed". Checked against the Compose UI 1.12.1 classes in the Gradle cache:

- The window recomposer is installed on the content child, the direct child of
  `android.R.id.content` (`getContentChild` compares against id `16908290`). It takes its
  lifecycle from that view's tree owner. In a React Native app that view is the root view, and its
  owner is the activity, so a fragment's death does not cancel it.
- What kills the composition is `WrappedComposition`. It adds itself as an observer of the
  view-tree owner it was set up under (`addedToLifecycle`). Its `onStateChanged` calls `dispose()`
  on `ON_DESTROY`.

The fix is right either way, because it does not depend on which of the two ran. But the design
doc will mislead the next reader. It points them at recomposers when the cause is the
composition's own observer on its owner. Suggested wording: "Compose disposes a composition when
the view-tree `LifecycleOwner` it was set up under is destroyed (the composition observes that
owner), and `AbstractComposeView` keeps the disposed composition…".

The fixture works because of this. It hangs its container off `android.R.id.content`, so
destroying the fake owner kills both the recomposer and the composition, while an app loses only
the composition. That still reaches the broken state, and the `disposed=true` assertion proves it.
The comments should still say the recomposer's death is extra, not the reason the fixture is
faithful.

### Nice

**N1. Only one pop cycle is tested.**
`example/__tests__/ComposeReattach.android.harness.tsx:121-174`

The owner-identity logic decides what happens on the second push and pop. There the watch has to
have moved to the second owner, the one the recomposed composition belongs to. Nothing exercises
that. Running cover and uncover twice in `popBackToTheControl`, with an ink assertion after each
pop, would guard it.

**N2. An attach under an already-destroyed owner clears the pending dispose.**
`NitroComposeHost.kt:503-512`

When `compositionOwnerDestroyed` is set and the tree owner is already `DESTROYED`, the dispose is
skipped. The flag is still cleared, and the watch moves onto the dead owner without observing it.
The next attach under a live owner then finds no flag and keeps the dead composition, so the
control stays blank.

This is not reachable with react-native-screens as written, because a fragment removes its view
before it destroys the view owner. Hosted views therefore never attach under a dead owner. That
makes this nice, not must. It is a small fix: clear the flag only in the branch that disposes, and
leave the watch where it is when `composesUnder(treeOwner)` is false. The report lists this as a
follow-up.

**N3. Each host adds one more lifecycle observer.**
`NitroComposeHost.kt:399-409`, `:512`

In an app with no fragments, the tree owner is the activity. Each host then adds a second observer
to the activity's lifecycle, beside the one the `DisposeOnLifecycleDestroyed` strategy already
added, which covers the activity's death. A hosted child adds the watch at the host's attach, and
the child's attach removes it straight away.

Skipping the watch when the tree owner is the activity the strategy guards, or when the view is
hosted by its parent, would avoid both. This is not measured and gates nothing. It is worth a look
at the next release benchmark (mount churn).

## Checked and fine

- An ordinary detach and attach under a live owner: same owner identity, no flag, no dispose. The
  composition is kept.
- Recycling: `drop()` removes the watch before `prepareForRecycle`, and the next attach watches
  again.
- `Host` groups: a hosted child's watch goes at its own attach. The group's single composition is
  rebuilt from the children's models, as the second test shows.
- Popups and `BottomSheet`: these are sub-compositions of the host's composition (`AlertDialog`,
  `Popup`), so they are rebuilt with it.
- Leaks: the observer is removed on every exit path. While covered, the host keeps a strong
  reference to the dead fragment view owner, whose fragment react-native-screens keeps alive
  anyway.
- Sizing: the new composition measures through `NitroUiMeasuredRoot` again. The `lastReportedSize`
  dedupe sends nothing for an unchanged size. A size that changed while the screen was covered is
  reported.
- The design doc text has no task ids and no history. M1 is about its accuracy only.
