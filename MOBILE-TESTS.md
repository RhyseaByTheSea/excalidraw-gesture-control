# Device checklist for v0.3.2

**Physical verification pending.** Use a disposable drawing. Record device, OS, Obsidian and Excalidraw versions, pen model and timing settings. Compare against the same drawing with the companion disabled. The defaults below assume a new install. Check your bindings after upgrading.

## Contact size and overlapping taps

- [ ] Upgrade from v0.3.1. Verify **Advanced → Maximum finger contact (CSS px)** starts at 120. Check that the previous bindings, timing, pen protection, pens and button position remain intact.
- [ ] In Practice mode, try light and firm taps with one, two and three fingers. Compare the peak reading and limit. Check **Wide contact** only occurs above the limit. Repeat with debugging enabled.
- [ ] Check the slider endpoints of 32 and 240 and a single step of 1. Set a comfortable limit, switch timing presets and restart. Confirm the limit persists. Try resting your palm while writing and check for unexpected actions.
- [ ] Try quick two- and three-finger pairs where one finger lifts late. Within the overlap window, expect one match for equal counts if the first tap finishes lifting before the second starts lifting. Check that unequal counts and four fingers in one tap still fail.

## Recovery during handwriting

- [ ] In one long session, alternate writing, resting and lifting your palm, panning, pinching and all three double taps. Repeat on a drawing with many strokes. Each clean pair should trigger its assigned action once.
- [ ] With pen filtering enabled, hold the Pencil down for several seconds and try tapping. No gesture should fire. Lift everything and try a fresh pair. Repeat with a palm covering part of the screen.
- [ ] Background Obsidian midway through a gesture and resume. Also switch drawings between taps. Neither interruption should trigger an action. A fresh double tap should work in the active drawing.
- [ ] Lift all contacts and run **Reset gesture detection** from the command palette. Keep the drawing open. Check that nothing changes on the canvas and all three gestures work again.
- [ ] Enable **Advanced → Debug mode**. Check contact counts, rejection reasons, matches and command dispatch. If a missed lift occurs, note any recovery message and whether the next pair works. Turn debugging off afterwards.

## Floating pen button

- [ ] Upgrade a test vault from v0.2.2 with a customised palette and timing. Open a drawing. Check colour order, initial width, opacity, pressure and gesture assignments. Confirm that timing is unchanged.
- [ ] Choose freehand. Check the button near the top left, then change colour, width, opacity and pressure in the native toolbar. The preview should follow. Switch to eraser and back to check visibility.
- [ ] Repeat in Zen, Palm Guard and fullscreen, including Palm Guard with its controls moved. Verify both controls remain accessible. Check a light and a dark canvas.
- [ ] Drag the button to each corner using a finger, Pencil and mouse if available. No drawing, panning, panel opening or gesture should occur. Tap to open. Rotate the iPad, resize a split view, restart Obsidian and check that it stays reachable. Reset its position in settings.
- [ ] Tap **+**, enter a name and hex colour, change width and opacity, then dismiss without saving. Verify the next stroke uses the preview but the saved list is unchanged. Repeat with the colour picker and **Save preset**.
- [ ] Save two matching colours with different widths. Cycle both ways, jump to the first pen and try colour-only cycling. Reorder and delete a preset, check deletion confirmation and the one-pen minimum, then restart.
- [ ] Draw with all five widths. Test opacity at 0%, 35% and 100%. Use Apple Pencil with light and firm pressure in variable and constant modes. Compare with the native toolbar. Check the first Pencil stroke after opening a drawing and switching back from an eraser. Repeat with an Excalidraw custom brush.
- [ ] Add enough pens to scroll. Check the panel with the keyboard open, tap outside and close with **×**. Verify taps, drags and slider edits on the controls never trigger a canvas command.

## Panning and practice

- [ ] Enable pen mode and **Enable single-finger panning in pen mode**. Turn off **Enable double-tap eraser in pen mode** in Excalidraw. Keep pen filtering enabled in Gesture Control.
- [ ] Enable Practice mode. Try each pair slowly and quickly. Expect matched counts of 1 + 1, 2 + 2 and 3 + 3, with timing and no plugin action. Try a mismatched pair and a long hold. Check the reasons.
- [ ] Try close and staggered three-finger taps. Note whether the iPad delivers all three contacts. Check Accessibility Zoom if already enabled.
- [ ] Disable practice. Drag one finger a few pixels, pan a full page, pan back, pan twice quickly and mix a tap with a short drag. Check both axes and repeat with eraser active. The canvas should move normally without a tool change, colour change, stroke or undo.
- [ ] Pinch, pan with two fingers, rotate and rest the palm during handwriting. Check for accidental actions, dots, selection changes and text boxes.

- [ ] Switch through all six timing presets. Check that the seven timing and movement sliders update and one-finger panning stays available. For Staggered, try landing the third finger a little later while the other two are still touching.
- [ ] Adjust one slider by 1 ms, confirm Custom appears, then restart and verify the value. Reapply Relaxed and check the original timings return without changing colours or bindings.

- [ ] Choose Fast. Try two double taps in rapid succession. Expect two actions. A third tap by itself must not repeat the action. Try a slow second tap just inside the half-second window.
- [ ] In practice mode, try two- and three-finger taps with one finger landing as another lifts. Check the displayed overlap and offset. Try incomplete groups and drags and confirm they do not match.

## Writing and commands

- [ ] Write with Apple Pencil. Double-tap the screen with the pen and tap with fingers while the tip is down. No plugin gesture should fire. Repeat with a third-party pen if available.
- [ ] Double-tap with one finger while stationary. Erase a mark, then double-tap again to restore the pen. Verify width, opacity and colour. Try in selection mode and while editing text. Check that normal editing still works.
- [ ] Double-tap with two fingers repeatedly. Check preset wraparound and a native pen change mid-cycle. Check that existing strokes and selected objects stay unchanged. Undo should skip pen changes.
- [ ] Draw A, B and C. Double-tap with three fingers. Only C should disappear. Native redo should restore C. Repeat ten times. Check that fast multi-finger taps never engage the eraser.
- [ ] Reassign each dropdown. Check previous colour, first colour, redo and disabled. Test feedback, Advanced timing, preset and reset. Check persistence after a full restart.

## Isolation

- [ ] Switch drawings ten times. Change files or background the app between taps. Check for duplicate actions or recurring console errors. Verify that toolbars, PDFs, markdown, embedded previews and inactive panes do not dispatch actions.
- [ ] Disable the master switch, then unload the plugin. Confirm the floating controls disappear and the original canvas controls still work. Repeat on Windows touch hardware if available. Mouse-only use should remain unaffected.

For failures, record the step, expected and actual result, frequency and last practice message. Omit private drawing content.
