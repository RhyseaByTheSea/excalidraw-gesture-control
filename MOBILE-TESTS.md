# Device acceptance checklist

**Pending physical testing.** Use an expendable drawing. Record device, OS, Obsidian and Excalidraw versions, pen model, pen mode, accessibility gestures and timing settings. Compare baseline behaviour with this plugin disabled.

- [ ] Draw A, B and C with Pencil. Double-tap with two fingers once. Only C should disappear. Native redo must restore C. Repeat ten times and check for dots, text boxes or duplicate undo.
- [ ] Choose primary, draw, then double-tap with three fingers. Check the native swatch and draw in secondary. Repeat after cooldown and verify primary. Confirm existing strokes, tool, width and opacity are unchanged.
- [ ] Select an object and repeat. Verify its colour and geometry remain unchanged. Deselect and check the next stroke. Check undo skips the colour change.
- [ ] Try single taps, slow taps, pans, pinches, rotation, a resting palm, rapid handwriting and fingers during pen contact. No plugin action should fire. Repeat with a third-party pen if available.
- [ ] Test the toolbar, PDF, markdown, inactive split pane and embedded previews. Switch drawings ten times and check one action per double tap. Interrupt between taps by changing apps or files.
- [ ] Check each binding including redo, eraser return and disabled. Test picker, hex, feedback and debug. Restart and verify persistence, then reset defaults.
- [ ] Check Accessibility Zoom conflicts if already enabled. Disable the master switch, then unload the plugin and compare with baseline. Check for recurring errors if a console is available.
- [ ] Repeat on a Windows touchscreen. Confirm mouse-only use remains unaffected.

For each failure note the step, expected and actual result, frequency and last debug notice. Omit private drawing content.
