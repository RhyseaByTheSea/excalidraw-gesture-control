import type { Settings } from "./config";
import type { Engine } from "./integration";

export const widthKeys = [
  "extraThin",
  "thin",
  "medium",
  "bold",
  "extraBold",
] as const;
export type WidthKey = (typeof widthKeys)[number];
export interface PenStyle {
  colour: string;
  width: WidthKey;
  opacity: number;
  pressure: boolean;
}
export interface PenPreset extends PenStyle {
  id: string;
  name: string;
}

export const hex = /^#[a-f0-9]{6}$/i;
const widths = [0.25, 0.5, 1, 2, 4]; // Excalidraw's freedraw widths.
const selected = new WeakMap<Engine, string>();

function isWidth(key: unknown): key is WidthKey {
  return widthKeys.some((width) => width === key);
}
function opacity(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.max(0, Math.min(100, value)))
    : 100;
}

// Older scripts can leave a numeric width which takes precedence over the key.
function readWidth(key: unknown, legacy?: number | null): WidthKey {
  if (legacy && legacy > 0 && Number.isFinite(legacy)) {
    const nearest = widths.reduce(
      (best, width, i) =>
        Math.abs(width - legacy) < Math.abs(widths[best] - legacy) ? i : best,
      0,
    );
    return widthKeys[nearest];
  }
  return isWidth(key) ? key : "medium";
}

export function strokeColour(value: string): string {
  const colour = value?.toLowerCase() || "#1e1e1e";
  return /^#[a-f0-9]{3}$/.test(colour)
    ? colour.replace(/[a-f0-9]/g, (digit) => digit + digit)
    : colour;
}

export function readPen(api: Engine): PenStyle {
  const state = api.getAppState();
  const custom = state.currentStrokeOptions?.constantPressure;
  return {
    colour: strokeColour(state.currentItemStrokeColor),
    width: readWidth(
      state.currentItemStrokeWidthKey,
      state.currentItemStrokeWidth,
    ),
    opacity: opacity(state.currentItemOpacity),
    pressure:
      typeof custom === "boolean"
        ? !custom
        : state.currentItemStrokeVariability === "variable",
  };
}

function validStyle(pen: PenStyle) {
  return (
    typeof pen.colour === "string" &&
    hex.test(pen.colour) &&
    isWidth(pen.width) &&
    Number.isFinite(pen.opacity) &&
    typeof pen.pressure === "boolean"
  );
}

export function applyPen(api: Engine, pen: PenStyle | PenPreset): boolean {
  if (api.isDestroyed || !api.updateScene || !validStyle(pen)) return false;
  const state = api.getAppState();
  if (state.viewModeEnabled || state.editingTextElement) return false;
  // Remember before dispatch, since native subscribers may run synchronously.
  if ("id" in pen) selected.set(api, pen.id);
  api.updateScene({
    appState: {
      currentItemStrokeColor: pen.colour.toLowerCase(),
      currentItemStrokeWidthKey: pen.width,
      currentItemStrokeWidth: null,
      currentItemOpacity: opacity(pen.opacity),
      currentItemStrokeVariability: pen.pressure ? "variable" : "constant",
      // The host's custom pressure curve otherwise overrides the native pen mode.
      ...(state.currentStrokeOptions ? { currentStrokeOptions: null } : {}),
    },
    captureUpdate: "NEVER",
  });
  return true;
}

export function activePenId(
  api: Engine,
  pens: PenPreset[],
): string | undefined {
  const style = readPen(api);
  const remembered = selected.get(api);
  const sameColour = pens.filter((pen) => pen.colour === style.colour);
  const exact = sameColour.filter(
    (pen) =>
      pen.width === style.width &&
      pen.opacity === style.opacity &&
      pen.pressure === style.pressure,
  );
  const candidates = exact.length ? exact : sameColour;
  return (candidates.find((pen) => pen.id === remembered) ?? candidates[0])?.id;
}

let counter = 0;
function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    "pen-" + Date.now().toString(36) + "-" + ++counter
  );
}
export function createPen(style: PenStyle, name: string): PenPreset {
  return normalise({ ...style, id: newId(), name });
}

function normalise(pen: PenPreset): PenPreset {
  return {
    id: pen.id,
    name: pen.name.trim(),
    colour: pen.colour.toLowerCase(),
    width: pen.width,
    opacity: opacity(pen.opacity),
    pressure: pen.pressure,
  };
}

export function readPresets(value: unknown): PenPreset[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const result: PenPreset[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object" || !validStyle(candidate))
      continue;
    const rawId = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const id = rawId && !ids.has(rawId) ? rawId : newId();
    const name =
      typeof candidate.name === "string" && candidate.name.trim()
        ? candidate.name
        : "Pen " + (result.length + 1);
    ids.add(id);
    result.push(normalise({ ...candidate, id, name }));
  }
  return result;
}

export function colours(s: Settings): string[] {
  return s.pens.length
    ? [...new Set(s.pens.map((pen) => pen.colour))]
    : [...s.palette];
}
function replace(s: Settings, pens: PenPreset[]) {
  s.pens = pens;
  s.palette = colours(s);
  return true;
}

// Wait for a live drawing. Never replace the user's width with a startup default.
export function initPens(s: Settings, api: Engine): boolean {
  if (s.pens.length || !s.palette.length || api.isDestroyed || !api.getAppState)
    return false;
  const style = readPen(api);
  return replace(
    s,
    s.palette.map((colour, index) =>
      createPen({ ...style, colour }, "Pen " + (index + 1)),
    ),
  );
}

export function savePen(s: Settings, pen: PenPreset): boolean {
  if (!pen.id || !pen.name.trim() || !validStyle(pen)) return false;
  const next = [...s.pens];
  const index = next.findIndex((item) => item.id === pen.id);
  next[index < 0 ? next.length : index] = normalise(pen);
  return replace(s, next);
}

export function movePen(s: Settings, id: string, delta: -1 | 1): boolean {
  const index = s.pens.findIndex((pen) => pen.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= s.pens.length) return false;
  const next = [...s.pens];
  [next[index], next[target]] = [next[target], next[index]];
  return replace(s, next);
}

export function deletePen(s: Settings, id: string): boolean {
  if (s.pens.length < 2 || !s.pens.some((pen) => pen.id === id)) return false;
  return replace(
    s,
    s.pens.filter((pen) => pen.id !== id),
  );
}
