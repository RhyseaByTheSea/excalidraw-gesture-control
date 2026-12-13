# Excalidraw Gesture Control

Assign one-, two- and three-finger double taps to handwriting actions in an active Obsidian Excalidraw drawing.

[Download v0.2.1](https://github.com/RhyseaByTheSea/excalidraw-gesture-control/raw/refs/heads/main/downloads/excalidraw-gesture-control-0.2.1.zip) · [Device checklist](MOBILE-TESTS.md) · [Previous version](https://github.com/RhyseaByTheSea/excalidraw-gesture-control/raw/refs/heads/main/downloads/excalidraw-gesture-control-0.2.0.zip)

**Keep one-finger panning on.** In Settings → Excalidraw, leave **Enable single-finger panning in pen mode** on and turn **Enable double-tap eraser in pen mode** off. The plugin leaves those settings under your control. Open a spare drawing with pen mode enabled. Physical iPad and Windows touchscreen behaviour still needs testing.

| Input | Default behaviour |
| --- | --- |
| Drag one finger | Pan using Excalidraw |
| Double-tap with one finger | Switch between pen and eraser in pen mode |
| Double-tap with two fingers | Advance through the stroke palette |
| Double-tap with three fingers | Undo once |
| Pinch | Zoom using Excalidraw |

Lift all fingers between taps. A single tap alone does nothing in this plugin. Existing two- and three-finger bindings are preserved on upgrade. Use **Settings → Excalidraw Gesture Control** to set each binding independently. Choose pen/eraser, undo, redo, next colour, previous colour, return to first colour or disabled. One-finger bindings only run with the pen or eraser active in pen mode. Any detected pan cancels a one-finger double tap.

## Install or upgrade on Windows

1. Install and enable Excalidraw. This version targets Excalidraw 2.30.0 with Obsidian 1.8.7 or later.
2. Close Obsidian. If upgrading, keep a backup of the existing plugin folder outside the vault.
3. Extract the download and copy **main.js**, **manifest.json** and **styles.css** directly into `.obsidian/plugins/excalidraw-gesture-control/` in your vault. Create the folder for a new installation. Replace the shipped files in place for an upgrade. Leave **data.json** intact and avoid a second nested plugin folder. Use your custom configuration folder if you changed it.
4. Reopen Obsidian and enable Excalidraw Gesture Control under Community plugins. Check the two Excalidraw switches above. Confirm the plugin version is 0.2.1.

Upgrading from 0.2.0 keeps your current settings, including any customised timing. On a first upgrade from 0.1.0 the two existing colours become the first two palette entries and timing switches to Relaxed once. To roll back, close Obsidian and restore your backup or use the previous ZIP.

## Install on iPad

For a vault shared through [Obsidian Sync](https://obsidian.md/help/sync/settings), enable **Installed community plugin list** and **Active community plugin list** under Settings → Sync → Vault configuration sync on both devices. Finish the Windows upgrade and sync first. Open the same vault on iPad, let downloads finish, fully quit and reopen Obsidian. Check both plugins, the version, bindings and pen-mode switches on the iPad. Sync can affect other community plugins as well.

For an iCloud Drive vault, use a computer that can show hidden folders to copy the same three files into the iPad vault's configuration folder. Avoid using two sync services on the same vault.

## Colours and timing

Under **Stroke colours**, tap **Add colour** for an editable swatch. The first suggestions after black and navy are red, green and purple. Use the picker or enter a six-digit hex value such as `#E03131`. Move colours with the arrows and remove them with the bin. Keep at least two distinct colours. There is no fixed list length.

Next and previous wrap around the list and follow the current native stroke colour. An unlisted colour returns to the first entry. The colour change affects subsequent strokes. Existing objects and selected elements are left alone.

### Timing presets

Choose **Settings → Excalidraw Gesture Control → Timing preset**. Each option adjusts the five controls below without changing your colours, gesture bindings or pen filtering. One-finger panning takes priority with every preset.

| Preset | Gap (ms) | Tap (ms) | Arrival spread (ms) | Movement (px) | Cooldown (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fast | 300 | 200 | 100 | 14 | 70 |
| Precise | 350 | 220 | 100 | 8 | 250 |
| Balanced | 400 | 250 | 120 | 15 | 110 |
| Relaxed (default) | 500 | 300 | 150 | 18 | 120 |
| Staggered | 550 | 360 | 220 | 18 | 140 |
| Extra relaxed | 700 | 420 | 200 | 22 | 180 |

The gap runs from the last lift to the next touchdown. Tap duration runs from first contact to last lift. Arrival spread measures how far apart in time fingers land. Movement is per finger in CSS pixels. Cooldown starts after a match.

Try **Staggered** if your third finger lands late or **Precise** if taps trigger too easily. Adjust sliders under **Advanced** to fine-tune a preset. The menu shows **Custom** whenever your values differ from all six presets. Choosing another preset replaces manual timing values. Leave **Ignore gestures while a pen is down** enabled when handwriting. The plugin only counts reported touch pointers. Some third-party styluses identify as fingers.

## Practice and troubleshooting

Enable **Practice mode** and try each double tap. A notice shows the observed counts, duration, arrival spread, gap and result. Plugin actions pause. Native canvas behaviour, including panning, stays active. Switch practice off to use the bindings again.

- **Canvas moved** means the one-finger gesture was cancelled to protect panning. Keep the finger still while tapping.
- **Finger count mismatch** means the two taps had different counts. The plugin discards both.
- **2 + 2** when attempting three fingers means only two contacts reached the plugin on both taps. There is no minimum spacing check. Try slightly separating fingers or reassigning the three-finger binding. Accessibility Zoom can also intercept this gesture.
- If fast multi-finger taps still switch tools, verify that Excalidraw's own double-tap eraser is off on that device.
- Debug mode also logs recognition summaries locally. No coordinates, file names or drawings are logged. Action notices indicate dispatch. Undo still needs a history entry.

## Development

Use Node 22+ and npm. Run `npm ci` and `npm run release` to run the automated tests, type-check, bundle, test the bundle against a simulated workspace and verify the ZIP. Use `npm test` or `npm run build` separately during development. Obsidian provides the runtime API. See [design](DESIGN.md) and [changes](CHANGELOG.md).
