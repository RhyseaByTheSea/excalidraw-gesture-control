# Excalidraw Gesture Control

An experimental companion for handwriting in an active Obsidian Excalidraw drawing. Version 0.1.0 targets Excalidraw 2.30.0 and Obsidian 1.8.7 or newer. Physical iPad and Windows touch behaviour remain unverified. Start with a spare drawing and enable Excalidraw pen mode.

| Double tap | Default |
| --- | --- |
| Two fingers | Undo once |
| Three fingers | Switch the next stroke between #1e1e1e and #e03131 |

Lift all fingers between taps. If the current colour is neither configured colour, the first switch chooses primary. The plugin does not change existing elements. Embedded previews, PDFs, toolbars and inactive panes are outside its scope.

[Download the 0.1.0 plugin ZIP](https://github.com/RhyseaByTheSea/excalidraw-gesture-control/raw/refs/heads/main/downloads/excalidraw-gesture-control-0.1.0.zip) · [Device checklist](MOBILE-TESTS.md)

## Install on Windows

1. Install and enable Excalidraw through Settings → Community plugins.
2. Extract the release ZIP. Copy the entire **excalidraw-gesture-control** folder into your vault's `.obsidian/plugins/` directory. Use the vault's custom configuration folder if you changed it. Check that `.obsidian/plugins/excalidraw-gesture-control/main.js` and `manifest.json` are siblings. No CSS file is needed.
3. Restart Obsidian. Enable **Excalidraw Gesture Control** under Community plugins. A mouse or ordinary trackpad will not supply multiple touch contacts.

## Install on iPad

Use the Windows steps in a vault shared with the iPad. With Obsidian Sync, enable syncing for installed and active community plugins on both devices. Allow sync to finish and restart Obsidian on iPad. With iCloud Drive, copy the extracted plugin folder into the iCloud vault's configuration folder from a computer that can show hidden folders. Files on iPad may hide .obsidian. Confirm the iPad uses the same configuration folder and enable both plugins there. Do not copy the entire desktop configuration over a different mobile setup.

## Adjust or troubleshoot

Open Settings → Excalidraw Gesture Control. Each gesture can undo, redo, switch colours, toggle eraser or be disabled. Use two distinct six-digit hex values or the pickers. Changes save automatically. Reset restores all defaults.

The default gap is 350 ms from last lift to next contact. Each tap must finish within 185 ms, with all fingers arriving within 85 ms and moving at most 12 CSS pixels each. Wait 400 ms after recognition. Increase arrival spread for uneven taps or reduce movement tolerance for unintended triggers. Keep pen filtering enabled while writing.

Debug mode shows rate-limited notices for tap detection and action requests. Notices indicate dispatch, not whether history had an entry. No coordinates, file names or drawings are logged. If iPad Accessibility Zoom intercepts three-finger taps, assign colour switching to two fingers. If you see stray marks, text boxes or duplicate undo, turn off the binding and record details in the [device checklist](MOBILE-TESTS.md). Disable the plugin to remove its listeners.

## Development

With Node 22+ and npm, run `npm ci`, `npm test`, then `npm run build`. Run `npm run release` to test, type-check, bundle and verify an installable ZIP. Obsidian supplies the runtime API. Build tools are development dependencies only. The automated suite uses synthetic inputs and mock APIs. See [design](DESIGN.md) and [changes](CHANGELOG.md).
