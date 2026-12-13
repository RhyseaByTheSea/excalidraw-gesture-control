import type { Workspace, View } from "obsidian";
export interface Tool {
  type: string;
  locked?: boolean;
  customType?: string;
}
export interface Engine {
  getAppState(): {
    currentItemStrokeColor: string;
    activeTool: Tool;
    penMode?: boolean;
    scrollX?: number;
    scrollY?: number;
    zoom?: { value: number };
    viewModeEnabled?: boolean;
    editingTextElement?: unknown;
  };
  onScrollChange?: (notify: () => void) => () => void;
  history?: { undo?: () => void; redo?: () => void };
  updateScene?: (change: {
    appState: { currentItemStrokeColor: string };
    captureUpdate: "NEVER";
  }) => void;
  setActiveTool?: (tool: Tool) => void;
}
export function drawing(w: Workspace) {
  const view = w.activeLeaf?.view as
    (View & { excalidrawAPI?: Engine }) | undefined;
  return view?.getViewType() === "excalidraw" ? view : undefined;
}

// Excalidraw may create the API after the leaf opens. Subscribe on the first
// canvas contact. A revision catches movement even when a pan returns to origin.
export function trackNavigation(getEngine: () => Engine | undefined) {
  let engine: Engine | undefined;
  let detach: (() => void) | undefined;
  let revision = 0;
  const read = () => {
    const next = getEngine();
    if (next !== engine) {
      detach?.();
      engine = next;
      revision++;
      detach = engine?.onScrollChange?.(() => {
        revision++;
      });
    }
    const state = engine?.getAppState?.();
    return [revision, state?.scrollX, state?.scrollY, state?.zoom?.value].join(
      "/",
    );
  };
  return { read, stop: () => detach?.() };
}
