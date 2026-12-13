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
    viewModeEnabled?: boolean;
    editingTextElement?: unknown;
  };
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
