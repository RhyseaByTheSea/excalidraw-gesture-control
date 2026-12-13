import type { WidthKey } from "./pens";
import type { Workspace, View } from "obsidian";
export interface Tool {
  type: string;
  locked?: boolean;
  customType?: string;
}
interface PenState {
  currentItemStrokeColor: string;
  currentItemStrokeWidthKey?: WidthKey | null;
  currentItemStrokeWidth?: number | null;
  currentItemOpacity?: number;
  currentItemStrokeVariability?: "constant" | "variable";
  currentStrokeOptions?: { constantPressure?: boolean } | null;
}
export interface Engine {
  isDestroyed?: boolean;
  onStateChange?: (keys: string[], callback: () => void) => () => void;
  onChange?: (callback: () => void) => () => void;
  getAppState(): PenState & {
    zenModeEnabled?: boolean;
    isLoading?: boolean;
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
    appState: PenState;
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
    const candidate = getEngine();
    const next = candidate?.isDestroyed ? undefined : candidate;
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
  return {
    read,
    stop: () => {
      detach?.();
      detach = undefined;
      engine = undefined;
    },
  };
}
