# Design and investigation

## Upstream baseline

Reviewed [Obsidian Excalidraw 2.30.0](https://github.com/zsviczian/obsidian-excalidraw-plugin/releases/tag/2.30.0), master 1313ba2, and the [pinned drawing engine](https://www.npmjs.com/package/@zsviczian/excalidraw/v/0.18.153) declarations and source maps. [ExcalidrawAutomate.getExcalidrawAPI](https://github.com/zsviczian/obsidian-excalidraw-plugin/blob/1313ba2/src/shared/ExcalidrawAutomate.ts) returns targetView.excalidrawAPI. Read that same public field from the active workspace leaf with view type excalidraw, verify the API at use time and leave shared Automate targeting alone. No fork or script injection required. This bridge and the interactive canvas class are version-sensitive.

In the engine's App.tsx, history.undo and history.redo dispatch native actions. Issue one call with no keyboard fallback or history replacement. Read currentItemStrokeColor on every toggle. Send only that app-state key to updateScene with captureUpdate NEVER. No element payload, selection mutation or stroke reconstruction. Selected-object swatches may still show their own colours. Use setActiveTool for the optional eraser.

## Input constraints

[Obsidian mobile](https://docs.obsidian.md/plugins/mobile) runs plugins in a webview. [WebKit Pointer Events](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/) expose pen and touch identities. [Swipe Navigation](https://github.com/liamcain/obsidian-swipe-navigation/blob/main/src/utils.ts) tracks two contacts with Touch Events. Excalidraw itself mixes pointer drawing with touchstart handling for Pencil Scribble and double taps. Use only pointer events for recognition to avoid duplicate streams. Observe passively in capture phase, never prevent default, capture pointers or change touch-action. Ignore unsupported hardware.

[Apple Zoom](https://support.apple.com/en-gb/guide/ipad/ipad9a245e3e/ipados) can consume the three-finger double tap. Editing gestures, other plugins and native canvas handlers can also act first. A passive observer cannot guarantee suppression of native effects, including stray dots or text editing. Prefer pen mode. A stylus reported as touch, an unreported palm or movement below threshold is inherently ambiguous. Real iPad testing is required.

## Recognition and lifecycle

[Mobile Pinch Zoom](https://github.com/hata-suriiken/obsidian-mobile-pinch-zoom/blob/29a59ee/main.js) uses a two-touch distance ratio and excludes views with their own zoom. Here each finger has its own movement budget, so a pan, a pinch with a stationary midpoint or an excursion followed by a return can invalidate a tap. Coalesced samples are considered when available. Reject contacts wider or taller than 48 CSS pixels as possible palms. Fingers must overlap and arrive within the configured spread. Both groups must have the same size and centres within the larger of 42 CSS pixels or twice the movement budget. The gap starts at final release. A match consumes both taps before dispatch.

Listen on the active view's window to catch release outside the canvas. Check every origin against the interactive canvas and view container. Reset on cancellation, blur, visibility change, file or leaf switch and settings edits. Schedule the action for the next event loop turn so the drawing engine can finish pointer-up processing first. Verify the active view again and cancel pending callbacks on teardown. No polling or persistent drawing references. Settings writes are serialized.

The recognizer emits a finger count. Extend the count filter, binding schema and settings to add another gesture. New actions belong in the action registry and executor. The bundle smoke test uses an Obsidian stub to check repeated view switches and teardown. It cannot validate WebKit event delivery, native history contents, or actual Pencil interaction.
