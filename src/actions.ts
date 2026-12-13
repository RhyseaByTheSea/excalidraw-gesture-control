import type { Engine } from "./integration";
export const actions = {
  undo: "Undo",
  redo: "Redo",
  colour: "Toggle stroke colours",
  eraser: "Toggle eraser",
  off: "Disabled",
};
export type Action = keyof typeof actions;
const previous = new WeakMap<Engine, { type: string; locked?: boolean }>();
export function execute(
  api: Engine | undefined,
  action: Action,
  settings: { primary: string; secondary: string },
) {
  if (!api?.getAppState || action === "off") return false;
  const state = api.getAppState();
  if (state.viewModeEnabled || state.editingTextElement) return false;
  switch (action) {
    case "undo":
    case "redo":
      if (!api.history?.[action]) return false;
      api.history[action]();
      break;
    case "colour": {
      if (!api.updateScene) return false;
      const current = state.currentItemStrokeColor.toLowerCase();
      const next =
        current === settings.primary.toLowerCase()
          ? settings.secondary
          : settings.primary;
      api.updateScene({
        appState: { currentItemStrokeColor: next },
        captureUpdate: "NEVER",
      });
      break;
    }
    case "eraser": {
      if (!api.setActiveTool) return false;
      const { type, locked } = state.activeTool;
      if (type === "eraser")
        api.setActiveTool(previous.get(api) ?? { type: "freedraw" });
      else {
        previous.set(api, {
          type: type === "custom" ? "freedraw" : type,
          ...(locked === undefined ? {} : { locked }),
        });
        api.setActiveTool({ type: "eraser" });
      }
      break;
    }
  }
  return true;
}
