# Excalidraw Gesture Control

Keep your favourite pens on the drawing canvas. Tap the floating pen button to change ink or drag it out of the way. Double-tap with one, two or three fingers to switch tools, cycle pens or undo.

[Download v0.3.2](https://github.com/RhyseaByTheSea/excalidraw-gesture-control/raw/refs/heads/main/downloads/excalidraw-gesture-control-0.3.2.zip) · [Device checklist](MOBILE-TESTS.md) · [Roll back to v0.3.1](https://github.com/RhyseaByTheSea/excalidraw-gesture-control/raw/refs/heads/main/downloads/excalidraw-gesture-control-0.3.1.zip)

**Seeing “Wide contact” on ordinary taps?** Update the same plugin in place. Version 0.3.2 raises the default contact limit from 48 to 120 CSS pixels and lets you [adjust it for your device](#practice-and-troubleshooting). Your timing, gesture assignments, pen protection, saved pens and button position stay intact.

**Keep one-finger panning on.** In Settings → Excalidraw, leave **Enable single-finger panning in pen mode** on and turn **Enable double-tap eraser in pen mode** off. The plugin leaves those settings under your control. Open a spare drawing with pen mode enabled. Physical iPad and Windows touchscreen behaviour still needs testing.

| Input | Default behaviour |
| --- | --- |
| Tap the pen button | Open the preset grid |
| Drag the pen button | Reposition it within the drawing |
| Drag one finger on the canvas | Pan using Excalidraw |
| Double-tap with one finger | Switch between pen and eraser in pen mode |
| Double-tap with two fingers | Apply the next saved pen |
| Double-tap with three fingers | Undo once |
| Pinch | Zoom using Excalidraw |

Tap twice with the same number of fingers. One-finger actions require the pen or eraser in pen mode. Moving the canvas cancels a one-finger double tap. Set each binding independently in **Settings → Excalidraw Gesture Control**. You can also choose redo, cycle colours alone, move backwards, return to the first preset or disable a binding.

## Use the floating pens

Select the **freehand pen** in an editable drawing. The button starts near the top left, previews the current colour, width, opacity and pressure mode, and stays available in Zen mode, fullscreen and Palm Guard. Drag it with a finger, Pencil or mouse. The plugin remembers its position relative to the canvas and keeps it within reach when the view changes. Use plugin settings to reset the position or reorder your pens.

1. Tap the button, then a preset in the grid. It becomes the active pen and its controls appear. To make another pen, tap **+** to start from the current style.
2. Give it a name. Pick a colour or enter a six-digit hex value such as `#012F7B`. Choose Extra thin, Thin, Medium, Bold or Extra bold. Set opacity from 0–100% and turn pressure sensitivity on or off.
3. Tap **Save preset** to keep the changes. Edits apply to your next stroke immediately. If you dismiss with **×** or tap outside, the preview remains active for drawing, but the saved preset stays unchanged.
4. Reorder presets with the arrows, or choose **Delete** and confirm. Keep at least one pen.

The small badge shows three rising bars for pressure sensitivity and a flat line for constant pressure. For predictable results, use the standard freehand pen. Excalidraw can activate its own pressure curve when it detects a stylus for the first time or restores a custom brush after erasing.

Try two navy pens, one thin for equations and one bold for headings. Cycling **pens** applies all the saved properties. Cycling **colours** changes just the ink. Neither operation edits existing strokes or adds an undo step.

## Install or upgrade on Windows

1. Install and enable Excalidraw. This version targets Excalidraw 2.30.0 with Obsidian 1.8.7 or later.
2. Close Obsidian. If upgrading, keep a backup of the existing plugin folder outside the vault.
3. Extract the download and copy **main.js**, **manifest.json** and **styles.css** directly into `.obsidian/plugins/excalidraw-gesture-control/` in your vault. Create the folder for a new installation. Replace the shipped files in place for an upgrade. Leave **data.json** intact and avoid a second nested plugin folder. Use your custom configuration folder if you changed it.
4. Reopen Obsidian and enable Excalidraw Gesture Control under Community plugins. Check the two Excalidraw switches above. Confirm the plugin version is 0.3.2.

When upgrading from v0.2.2, open a drawing to initialise the presets. Your colours keep their order and start with the active pen's width, opacity and pressure setting. Existing colour-cycling bindings become whole-pen bindings. Choose the colour-only actions in settings if you prefer the old behaviour. Timing settings stay intact. To roll back, close Obsidian and restore the backup, including its `data.json`. The previous ZIP is also available above.

## Install on iPad

For a vault shared through [Obsidian Sync](https://obsidian.md/help/sync/settings), enable **Installed community plugin list** and **Active community plugin list** under Settings → Sync → Vault configuration sync on both devices. Finish the Windows upgrade and sync first. Open the same vault on iPad, let downloads finish, fully quit and reopen Obsidian. Check both plugins, the version, bindings and pen-mode switches on the iPad. Sync can affect other community plugins as well.

For an iCloud Drive vault, use a computer that can show hidden folders to copy the same three files into the iPad vault's configuration folder. Avoid using two sync services on the same vault.

## Timing presets

Choose **Settings → Excalidraw Gesture Control → Timing preset**. Select **Fast** for quick repeats. The window sets the deadline for starting the second tap. The plugin recognises a match on the final lift and dispatches the action after native pointer handling. It never waits for the window to expire. Fast has no cooldown, so the next pair can start immediately.

| Preset | Gap (ms) | Tap (ms) | Arrival spread (ms) | Movement (px) | Cooldown (ms) | Offset (px) | Overlap (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fast | 0–500 | 320 | 200 | 20 | 0 | 90 | 50 |
| Precise | 0–420 | 260 | 140 | 12 | 120 | 55 | 0 |
| Balanced | 0–550 | 320 | 180 | 18 | 60 | 76 | 25 |
| Relaxed (default) | 0–650 | 360 | 220 | 22 | 40 | 88 | 40 |
| Staggered | 0–720 | 440 | 320 | 22 | 50 | 100 | 65 |
| Extra relaxed | 0–900 | 480 | 300 | 26 | 60 | 120 | 80 |

- **Gap** runs from the last lift to the next touchdown. **Overlap** allows all fingers of the second tap to land while the first tap finishes lifting. Both taps must reach the same count, and the first must finish lifting before the second starts lifting. Set overlap to zero to require a complete lift.
- **Tap** measures first touchdown to last lift. **Arrival spread** measures how far apart in time fingers land within one tap. **Cooldown** starts after a match.
- **Movement** limits each finger’s travel within a tap. **Offset** allows the second tap to land in a slightly different place. Both use CSS pixels. One-finger panning still takes priority.

Try **Staggered** if your third finger lands late or **Precise** if taps trigger too easily. Adjust sliders under **Advanced** to fine-tune a preset. The menu shows **Custom** whenever your values differ from all six presets. Choosing another preset replaces manual timing values. Leave **Ignore gestures while a pen is down** enabled when handwriting. The plugin only counts reported touch pointers. Some third-party styluses identify as fingers.

## Practice and troubleshooting

Enable **Practice mode** and try each double tap. A notice shows the observed counts, duration, arrival spread, gap or overlap, position offset and result. Gesture actions pause. Native canvas behaviour, including panning, stays active. Switch practice off to use the bindings again.

**Wide contact** means a finger's reported width or height exceeded the palm filter limit. The plugin checks each finger separately in CSS pixels. Practice and debug messages show the peak reading for the tap alongside the limit.

Try several natural taps. If they still exceed the default of 120, set **Advanced → Maximum finger contact (CSS px)** just above your usual peak. The slider runs from 32 to 240 in steps of 1. A reading exactly at the limit passes this check. Lower the limit if resting your palm starts triggering gestures. Changing this setting leaves your timing preset intact.

- If taps stop working after a missed lift, the plugin discards the interrupted gesture when it detects another release signal. If needed, lift your hand and Pencil and run **Reset gesture detection** from the command palette with the drawing open.
- **Canvas moved** means the one-finger gesture was cancelled to protect panning. Keep the finger still while tapping.
- **Finger count mismatch** means the two taps had different counts. The plugin discards both.
- **2 + 2** when attempting three fingers means only two contacts reached the plugin on both taps. There is no minimum spacing check. Try slightly separating fingers or reassigning the three-finger binding. Accessibility Zoom can also intercept this gesture.
- If fast multi-finger taps still switch tools, verify that Excalidraw's own double-tap eraser is off on that device.
- Turn on **Advanced → Debug mode** to check active finger and pen counts, rejected taps, automatic recovery and whether a recognised gesture sent a command to Excalidraw. A dispatched undo still needs a history entry. Debugging is off by default and stays local. No coordinates, file names or drawings are logged.

## Development

Use Node 22+ and npm. Run `npm ci` and `npm run release` to run the automated tests, type-check, bundle, test the bundle against a simulated workspace and verify the ZIP. Use `npm test` or `npm run build` separately during development. Obsidian provides the runtime API. See [design](DESIGN.md) and [changes](CHANGELOG.md).

Run `npm run test:panel` to exercise the bundle in a disposable browser against a simulated drawing. It uses Edge on Windows and Chrome elsewhere. Set `CHROMIUM_PATH` to point at another Chromium executable. To save layout previews, set `SCREENSHOT_DIR` to a directory outside the repository.
