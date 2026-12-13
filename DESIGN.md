# Design and investigation

## Upstream baseline

Reviewed [Obsidian Excalidraw 2.30.0](https://github.com/zsviczian/obsidian-excalidraw-plugin/releases/tag/2.30.0), master 1313ba2, and the [pinned drawing engine](https://www.npmjs.com/package/@zsviczian/excalidraw/v/0.18.153) declarations and source maps. [ExcalidrawAutomate.getExcalidrawAPI](https://github.com/zsviczian/obsidian-excalidraw-plugin/blob/1313ba2/src/shared/ExcalidrawAutomate.ts) returns targetView.excalidrawAPI. Read that same public field from the active workspace leaf with view type excalidraw, verify the API at use time and leave shared Automate targeting alone. No fork or script injection required. This bridge and the interactive canvas class are version-sensitive.

In the engine's App.tsx, history.undo and history.redo dispatch native actions. Issue one call with no keyboard fallback or history replacement. Colour-only commands update just currentItemStrokeColor. Pen commands update the combination described under v0.3.0. Use updateScene with captureUpdate NEVER for both. No element payload, selection mutation or stroke reconstruction. Selected-object swatches may still show their own colours. Use setActiveTool for the optional eraser.

## Input constraints

[Obsidian mobile](https://docs.obsidian.md/plugins/mobile) runs plugins in a webview. [WebKit Pointer Events](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/) expose pen and touch identities. [Swipe Navigation](https://github.com/liamcain/obsidian-swipe-navigation/blob/main/src/utils.ts) tracks two contacts with Touch Events. Excalidraw itself mixes pointer drawing with touchstart handling for Pencil Scribble and double taps. Use only pointer events for recognition to avoid duplicate streams. Observe canvas gestures passively in capture phase. Limit drag handling to the floating button. Ignore unsupported hardware.

[Apple Zoom](https://support.apple.com/en-gb/guide/ipad/ipad9a245e3e/ipados) can consume the three-finger double tap. Editing gestures, other plugins and native canvas handlers can also act first. A passive observer cannot guarantee suppression of native effects, including stray dots or text editing. Prefer pen mode. A stylus reported as touch, an unreported palm or movement below threshold is inherently ambiguous. Real iPad testing is required.

## Recognition and lifecycle

[Mobile Pinch Zoom](https://github.com/hata-suriiken/obsidian-mobile-pinch-zoom/blob/29a59ee/main.js) uses a two-touch distance ratio and excludes views with their own zoom. Here each finger has its own movement budget, so a pan, a pinch with a stationary midpoint or an excursion followed by a return can invalidate a tap. Coalesced samples are considered when available. Reject contacts wider or taller than the configured limit as possible palms. Fingers must overlap and arrive within the configured spread. Both groups must have the same size and centres within the configured distance. The gap starts at final release. A match consumes both taps before dispatch.

Listen on the active view's window to catch release outside the canvas. Check every origin against the interactive canvas and view container. Reset on cancellation, blur, visibility change, file or leaf switch and settings edits. Schedule the action for the next event loop turn so the drawing engine can finish pointer-up processing first. Verify the active view again and cancel pending callbacks on teardown. No polling or persistent drawing references. Settings writes are serialized.

The recogniser emits a finger count. Extend the count filter, binding schema and settings to add another gesture. New actions belong in the action registry and executor. The bundle smoke test uses an Obsidian stub to check repeated view switches and teardown. It cannot validate WebKit event delivery, native history contents, or actual Pencil interaction.

## Version 0.2.0

The native touchstart path in the 2.30.0 drawing engine can evaluate a second tap before the remaining fingers arrive. Leave native settings alone and ask users to disable the double-tap eraser in Excalidraw. The companion waits for the final lift. Finger count is the peak number of simultaneous touch IDs. Version 0.2.0 rejected any new finger after partial release. See below for the current overlap rule. Consume mismatches in full so a 3 + 2 + 2 sequence cannot accidentally execute the two-finger action. A fresh tap after the interval starts another pair. There is no minimum spacing threshold. If the device reports two contacts twice, the only observable pair is 2 + 2.

### One-finger navigation

Keep Excalidraw's single-finger panning enabled. Its touch handler can start a pan even before movement, so treating pointer-down as an active drag would discard legitimate taps. On the first canvas contact, subscribe to the engine's onScrollChange when available. A local revision records any pan or zoom, including a return to the starting position. Also compare scrollX, scrollY and zoom.value as a fallback. Reject one-finger gestures when the viewport moves during either tap, between taps or during the engine's final pointer-up processing. This takes priority over the general movement budget. Dispose the subscription on engine replacement and listener teardown.

Only fire a one-finger action in pen mode with freedraw or eraser active. Never count pen or mouse pointers. By default pen contact also invalidates ongoing tap detection. Practice uses the same recogniser and suppresses plugin dispatch. It cannot suppress gestures handled independently by iPadOS or Excalidraw.

### Settings and tools

Version 2 of the saved settings schema stores three bindings and an ordered palette. Retain the original colour action identifier for forward cycling. Migrate old primary and secondary colours, bindings and toggles, applying relaxed thresholds once. Save immutable snapshots in sequence and retain the first two colours as legacy fields for rollback. Validate distinct six-digit colours on load and edit. Follow the native stroke colour rather than a separate cursor so native picks and drawing switches do not leave a stale index.

Keep tool type, lock and applicable custom type in a weak map per drawing engine. A one-finger return from eraser always selects freehand, restoring the remembered pen lock when available. The other bindings can restore a previously active drawing tool. No drawing data or settings are transmitted by the companion.

## Version 0.2.2

After the first full tap, the next first contact must be inside the inclusive gap window. Its remaining contacts and final lift can occur beyond that deadline. A match consumes both taps and dispatches on the next event-loop turn after pointer-up. Cooldown only affects the start of another pair. No timer waits for an exact cadence.

For rapid multi-finger pairs, the first contact after a partial lift can begin a second group. Track the trailing IDs separately until release. Reject a third group, too many simultaneous contacts, a second group lifting before the first finishes, excessive overlap, or unequal final counts. Apply movement, pen and cancellation checks to both groups throughout. A one-finger gesture can never use this handoff. Practice mode shows measured gap or overlap and the distance between tap centres.

Schema 3 adds independent limits for multi-finger overlap and between-tap distance. Map exact schema 2 profiles to their new presets. Keep existing custom values, with the new fields initially taken from Relaxed.

## Version 0.3.0

### Floating controls

Excalidraw owns the drawing view's React root. [Palm Guard](https://github.com/zsviczian/obsidian-excalidraw-plugin/blob/master/ea-scripts/Palm%20Guard.md) hides native toolbars and plugin panels and places its own floating controls near the upper left. Mount an independent overlay in the active drawing's document, outside those hidden containers. Only the 52 px button and the open panel accept pointer input. Leave the surrounding canvas available for handwriting and panning.

Store the button position as fractions of the available horizontal and vertical travel. Recalculate from the visible canvas bounds after layout changes and avoid occupied toolbar space. A drag moves the button without opening the panel. A tap opens the preset grid. Remove the controls and subscriptions with the drawing binding.

### Pen state

Subscribe to the drawing API's `onStateChange` to track the active tool and pen style. The indicator follows the active freehand pen. A separate draft holds unsaved edits. Selecting a preset or previewing its properties updates the next stroke. Only an explicit save commits the draft to settings.

Pass `currentItemStrokeColor`, `currentItemStrokeWidthKey`, `currentItemStrokeVariability` and `currentItemOpacity` to `updateScene` together. Clear the legacy numeric override `currentItemStrokeWidth` so it cannot take precedence. Width keys are extraThin, thin, medium, bold and extraBold. Pressure uses Excalidraw's variable or constant mode. Actual pressure input depends on the stylus and device. Omit the elements array and set `captureUpdate` to `NEVER`.

### Migration and cycling

Schema 4 stores ordered pens with stable IDs. Defer building the first list until the drawing API can supply the existing pen style. Seed each old colour in order and retain bindings and timing, mapping colour cycling to whole-pen cycling. Duplicate colours are valid. Track pen identity per drawing so pens sharing a colour can be cycled independently. Separate colour-only actions preserve width, pressure and opacity.

## Version 0.3.1

A missing pointer release can leave a touch group open or keep the pen filter engaged. This can block all three gestures. Keep Pointer Events as the sole source of taps. Use passive `touchend` and `touchcancel` events with no remaining touches to cross-check incomplete touch groups. Preserve a valid first tap on ordinary release. Pen hover with no buttons pressed, terminal events and a new primary pointer of the same type can also provide evidence that an earlier contact ended. A timeout alone cannot distinguish a lost release from a held palm or Pencil.

Discard interrupted input without generating a tap. Reset recognition on canvas replacement, app resume or the **Reset gesture detection** command. Keep this state separate from saved pens, timing and bindings. Local debug output distinguishes recognition from dispatch and reports active contact counts, rejection and recovery.

Exercise 10,000 mixed writing and gesture sequences, including missing lifts, panning and zooming. Check for extra actions during recovery, missed clean pairs and listeners left behind after teardown. Test actual iPad event delivery separately using the [device checklist](MOBILE-TESTS.md).

## Version 0.3.2

The fixed 48 CSS pixel cutoff could reject ordinary finger taps. New installs and upgrades default to 120. Keep this setting independent of timing presets and pen filtering. For each finger compare the larger of the reported width and height against the limit, including coalesced samples. Reject only values above the limit. Practice and debug messages show the peak across the tap and the configured limit.

After a partial lift, count the two tap groups separately. All fingers of tap two may land before the final release of tap one. Still require matching counts, overlap within the configured window and all releases from tap one before any release from tap two. Four contacts in a single group still fail.
