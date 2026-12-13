# Changelog

## 0.3.2 — 2026-12-13

- Raise the default maximum finger contact from 48 to 120 CSS pixels to reduce false **Wide contact** rejections. Adjust it under **Advanced** without changing gesture timing or pen protection.
- Show the peak contact size and configured limit in practice and debug messages.
- Allow all fingers of the second tap to land during a brief overlap. Keep the existing overlap window, matching finger counts and lift order checks.

## 0.3.1 — 2026-12-13

- Recover from a missed finger, palm or Pencil lift when another input event confirms release. Discard interrupted gestures when the canvas changes or Obsidian resumes.
- Add **Reset gesture detection** to the command palette for the active drawing.
- Show active contact counts, rejection and recovery reasons, gesture matches and command dispatch in local debug mode.
- Keep v0.3.0 assignments, timing, pens and button position unchanged.

## 0.3.0 — 2026-12-13

- Add a draggable pen button for normal, Zen, fullscreen and Palm Guard layouts. Save its position relative to the drawing.
- Tap a pen to use and edit it, or tap **+** to make a new one. Preview ink changes immediately and save presets explicitly.
- Store names, colours, five native widths, pressure mode and opacity. Allow several pens with the same colour.
- Convert the old palette to ordered pen presets. Cycle complete pens or choose colour-only bindings. Preserve gesture timing and one-finger panning.

## 0.2.2 — 2026-12-13

- Widen the double-tap windows and adjust all six presets. Fast accepts a gap of 0–500 ms with zero cooldown.
- Recognise brief overlap between two complete multi-finger taps. Give the second tap its own position tolerance.
- Show overlap and offset in practice mode. Keep one-finger panning priority and preserve customised timing on upgrade.

## 0.2.1 — 2026-12-13

- Add Fast, Precise, Balanced, Staggered and Extra relaxed alongside Relaxed in the Timing preset menu.
- Keep existing timing on upgrade. Advanced slider edits show as Custom until they match a preset.

## 0.2.0 — 2026-12-13

- Assign each of three double taps independently. The default actions are pen/eraser, next colour and undo.
- Keep single-finger panning available. Cancel one-finger actions if Excalidraw scrolls or zooms.
- Allow 500 ms between taps and 150 ms for fingers to land. Check final contact counts and reject mismatches.
- Add practice notices for tap counts, timing and rejection reasons.
- Cycle an ordered list of colours in either direction or jump to the first. Edit, reorder and remove colours in settings.
- Migrate existing bindings and colours. Apply relaxed timing once on upgrade. Include styles.css for the mobile controls.
- Automated tests use synthetic pointer events and a simulated Obsidian host. Physical iPad verification is still open.

## 0.1.0 — 2026-12-13

- Initial experimental release with configurable two- and three-finger double taps.
- Native history, next-stroke colour switching, eraser toggle and optional diagnostics.
- Synthetic input tests and verified release packaging. Device acceptance pending.
