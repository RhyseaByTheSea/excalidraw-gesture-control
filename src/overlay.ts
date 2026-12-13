import type { Settings } from "./config";
import type { drawing, Engine } from "./integration";
import { createPanel } from "./penPanel";
import { initPens } from "./pens";
import { placeControls } from "./position";

const watched = [
  "activeTool",
  "editingTextElement",
  "viewModeEnabled",
  "zenModeEnabled",
  "isLoading",
  "currentItemStrokeColor",
  "currentItemStrokeWidthKey",
  "currentItemStrokeWidth",
  "currentItemOpacity",
  "currentItemStrokeVariability",
  "currentStrokeOptions",
];

type Drawing = NonNullable<ReturnType<typeof drawing>>;

// The React canvas and the drawing API can arrive in either order. The layer
// lives outside the toolbar subtree, which Zen mode and Palm Guard can hide.
export function attachOverlay(
  view: Drawing,
  s: Settings,
  persist: () => void,
  onReplace: () => void,
) {
  const root = view.containerEl,
    doc = root.ownerDocument,
    win = doc.defaultView!;
  let engine: Engine | undefined,
    canvas: HTMLElement | null = null;
  let detach: (() => void) | undefined;
  let frame: number | undefined;
  let stopped = false;

  function mount(surface: HTMLElement, api: Engine) {
    const layer = doc.createElement("div");
    layer.className = "ecg-overlay";
    const fullscreen = () => {
      const full = doc.fullscreenElement;
      const parent = full?.contains(surface) ? full : doc.body;
      if (layer.parentElement !== parent) parent.appendChild(layer);
    };
    fullscreen();
    doc.addEventListener("fullscreenchange", fullscreen);
    const ui = createPanel(layer, api, s, persist, () => placement.refresh());
    const placement = placeControls(
      surface,
      ui.trigger,
      ui.panel,
      s.position,
      (p) => {
        s.position = p;
        persist();
      },
      ui.toggle,
    );
    let hidden = false;
    function sync() {
      if (stopped || api.isDestroyed || api !== engine) return;
      const state = api.getAppState();
      const hide = !!(
        state.isLoading ||
        state.viewModeEnabled ||
        state.editingTextElement ||
        state.activeTool?.type !== "freedraw"
      );
      if (hide !== hidden) {
        hidden = hide;
        layer.hidden = hide;
        if (hide) ui.close();
      }
      if (!state.isLoading && initPens(s, api)) persist();
      if (!hide) {
        ui.sync();
        placement.refresh();
      }
    }
    const unsubscribe = api.onStateChange
      ? api.onStateChange(watched, sync)
      : api.onChange?.(sync);
    sync();
    return () => {
      unsubscribe?.();
      doc.removeEventListener("fullscreenchange", fullscreen);
      placement.destroy();
      ui.destroy();
      layer.remove();
    };
  }

  function connect() {
    if (stopped) return;
    const api = view.excalidrawAPI;
    const next = api?.isDestroyed ? undefined : api;
    const surface = root.querySelector<HTMLElement>(
      "canvas.excalidraw__canvas.interactive",
    );
    if (canvas === surface && engine === next) return;
    if (canvas || engine) onReplace();
    detach?.();
    detach = undefined;
    engine = next;
    canvas = surface;
    if (engine && canvas) detach = mount(canvas, engine);
  }
  // React commits the canvas before its ref callback on some builds.
  const schedule = () => {
    if (frame === undefined)
      frame = win.requestAnimationFrame(() => {
        frame = undefined;
        connect();
      });
  };
  const mutations = new win.MutationObserver(() => {
    if (
      !canvas ||
      !root.contains(canvas) ||
      !engine ||
      engine !== view.excalidrawAPI ||
      engine.isDestroyed
    )
      schedule();
  });
  mutations.observe(root, { childList: true, subtree: true });
  // Check at window capture before the recogniser consumes the first touch
  // on a remounted canvas, even if the animation frame has not run yet.
  const checkSurface = () => {
    if (
      !canvas ||
      !root.contains(canvas) ||
      engine !== view.excalidrawAPI ||
      engine?.isDestroyed
    )
      connect();
  };
  connect();
  if (!detach) schedule();
  return {
    checkSurface,
    destroy() {
      stopped = true;
      mutations.disconnect();
      if (frame !== undefined) win.cancelAnimationFrame(frame);
      detach?.();
    },
  };
}
