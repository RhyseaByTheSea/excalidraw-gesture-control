import type { Engine, Tool } from "./integration";
import type { FingerCount } from "./gesture";
import type { Settings } from "./config";

export const actions = {
  eraser: "Toggle pen/eraser",
  undo: "Undo",
  redo: "Redo",
  colour: "Next colour",
  previous: "Previous colour",
  first: "Return to first colour",
  off: "Disabled",
};
export type Action = keyof typeof actions;
export const bindings = { 1: "one", 2: "two", 3: "three" } as const;

const previous = new WeakMap<Engine, Tool>();

function toggleEraser(api: Engine, current: Tool, fingers: FingerCount) {
  if (!api.setActiveTool) return false;
  if (current.type === "eraser") {
    const tool = previous.get(api);
    // A single finger always returns to handwriting, even after a tool change.
    api.setActiveTool(
      tool && (fingers !== 1 || tool.type === "freedraw")
        ? tool
        : { type: "freedraw" },
    );
    previous.delete(api);
  } else {
    const { type, locked, customType } = current;
    previous.set(api, {
      type,
      ...(locked === undefined ? {} : { locked }),
      ...(type === "custom" && customType ? { customType } : {}),
    });
    api.setActiveTool({ type: "eraser" });
  }
  return true;
}

function colourFor(
  action: "colour" | "previous" | "first",
  current: string,
  palette: string[],
) {
  const index = palette.indexOf(current.toLowerCase());
  if (index < 0 || action === "first") return palette[0];
  const direction = action === "previous" ? -1 : 1;
  return palette[(index + direction + palette.length) % palette.length];
}

export function execute(
  api: Engine | undefined,
  fingers: FingerCount,
  settings: Settings,
) {
  const action = settings[bindings[fingers]];
  if (
    !settings.enabled ||
    settings.practice ||
    action === "off" ||
    !api?.getAppState
  )
    return false;
  const state = api.getAppState();
  if (state.viewModeEnabled || state.editingTextElement) return false;
  if (
    fingers === 1 &&
    (!state.penMode || !["freedraw", "eraser"].includes(state.activeTool?.type))
  )
    return false;
  switch (action) {
    case "undo":
    case "redo":
      if (!api.history?.[action]) return false;
      api.history[action]();
      return true;
    case "colour":
    case "previous":
    case "first": {
      if (!api.updateScene || !settings.palette.length) return false;
      const next = colourFor(
        action,
        state.currentItemStrokeColor,
        settings.palette,
      );
      if (next !== state.currentItemStrokeColor.toLowerCase()) {
        api.updateScene({
          appState: { currentItemStrokeColor: next },
          captureUpdate: "NEVER",
        });
      }
      return true;
    }
    case "eraser":
      return toggleEraser(api, state.activeTool, fingers);
  }
}
