# Device checklist for v0.2.2

**Physical verification pending.** Use a disposable drawing. Record device, OS, Obsidian and Excalidraw versions, pen model and timing settings. Compare against the same drawing with the companion disabled. The defaults below assume a new install. Check your bindings after upgrading.

## Panning and practice

- [ ] Enable pen mode and **Enable single-finger panning in pen mode**. Turn off **Enable double-tap eraser in pen mode** in Excalidraw. Keep pen filtering enabled in Gesture Control.
- [ ] Enable Practice mode. Try each pair slowly and quickly. Expect matched counts of 1 + 1, 2 + 2 and 3 + 3, with timing and no plugin action. Try a mismatched pair and a long hold. Check the reasons.
- [ ] Try close and staggered three-finger taps. Note whether the iPad delivers all three contacts. Check Accessibility Zoom if already enabled.
- [ ] Disable practice. Drag one finger a few pixels, pan a full page, pan back, pan twice quickly and mix a tap with a short drag. Check both axes and repeat with eraser active. The canvas should move normally without a tool change, colour change, stroke or undo.
- [ ] Pinch, pan with two fingers, rotate and rest the palm during handwriting. Check for accidental actions, dots, selection changes and text boxes.

- [ ] Switch through all six timing presets. Check that the seven Advanced sliders update and one-finger panning stays available. For Staggered, try landing the third finger a little later while the other two are still touching.
- [ ] Adjust one slider by 1 ms, confirm Custom appears, then restart and verify the value. Reapply Relaxed and check the original timings return without changing colours or bindings.

- [ ] Choose Fast. Try two double taps in rapid succession. Expect two actions. A third tap by itself must not repeat the action. Try a slow second tap just inside the half-second window.
- [ ] In practice mode, try two- and three-finger taps with one finger landing as another lifts. Check the displayed overlap and offset. Try incomplete groups and drags and confirm they do not match.

## Writing and commands

- [ ] Write with Apple Pencil. Double-tap the screen with the pen and tap with fingers while the tip is down. No plugin gesture should fire. Repeat with a third-party pen if available.
- [ ] Double-tap with one finger while stationary. Erase a mark, then double-tap again to restore the pen. Verify width, opacity and colour. Try in selection mode and while editing text. Check that normal editing still works.
- [ ] Add red, green and purple, edit by hex and picker, reorder and remove entries. Check rejection of duplicates and the two-colour minimum. Restart and confirm the order.
- [ ] Double-tap with two fingers repeatedly. Check wraparound and a native colour change mid-cycle. Select an object and check existing colours stay unchanged. Undo should skip palette changes.
- [ ] Draw A, B and C. Double-tap with three fingers. Only C should disappear. Native redo should restore C. Repeat ten times. Check that fast multi-finger taps never engage the eraser.
- [ ] Reassign each dropdown. Check previous colour, first colour, redo and disabled. Test feedback, Advanced timing, preset and reset. Check persistence after a full restart.

## Isolation

- [ ] Switch drawings ten times. Change files or background the app between taps. Check for duplicate actions or recurring console errors. Verify that toolbars, PDFs, markdown, embedded previews and inactive panes do not dispatch actions.
- [ ] Disable the master switch, then unload the plugin. Confirm the original canvas controls still work. Repeat on Windows touch hardware if available. Mouse-only use should remain unaffected.

For failures, record the step, expected and actual result, frequency and last practice message. Omit private drawing content.
