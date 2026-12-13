import { hex, readPresets, colours, type PenPreset } from "./pens";
import { upgradePreset } from "./presets";
import { contactLimits, limits } from "./gesture";
import { actions, type Action } from "./actions";

export { hex };
export const defaults = {
  schemaVersion: 4 as const,
  ...limits,
  enabled: true,
  ignorePen: true,
  maxContact: contactLimits.default,
  feedback: false,
  debug: false,
  practice: false,
  one: "eraser" as Action,
  two: "nextPen" as Action,
  three: "undo" as Action,
  palette: ["#1e1e1e", "#012f7b"],
  pens: [] as PenPreset[],
};
export type Settings = typeof defaults & {
  position?: { x: number; y: number };
};
export const ranges = {
  interval: ["Maximum gap between taps (ms)", 100, 1200],
  duration: ["Tap duration (ms)", 50, 500],
  movement: ["Finger movement (CSS px)", 2, 40],
  spread: ["Finger arrival spread (ms)", 10, 400],
  distance: ["Distance between taps (CSS px)", 10, 200],
  overlap: ["Multi-finger overlap (ms)", 0, 100],
  cooldown: ["Cooldown (ms)", 0, 1500],
} as const;

// v1 saved both colours and all five timing fields on every settings edit.
export function isLegacy(data: unknown): boolean {
  return (
    !!data &&
    typeof data === "object" &&
    !("schemaVersion" in data) &&
    !("palette" in data) &&
    ("primary" in data || "secondary" in data)
  );
}

export function needsUpgrade(data: unknown) {
  return (
    isLegacy(data) ||
    (!!data &&
      typeof data === "object" &&
      "schemaVersion" in data &&
      (data.schemaVersion === 2 || data.schemaVersion === 3))
  );
}

function readPalette(values: unknown[]) {
  const result = new Set<string>();
  for (const value of values) {
    if (typeof value === "string" && hex.test(value))
      result.add(value.toLowerCase());
  }
  for (const colour of defaults.palette) {
    if (result.size >= 2) break;
    result.add(colour);
  }
  return [...result];
}

export function load(data: unknown): Settings {
  const values = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const s: Settings = {
    ...defaults,
    pens: readPresets(values.pens),
    palette: readPalette(
      Array.isArray(values.palette)
        ? values.palette
        : [values.primary, values.secondary],
    ),
  };
  if (s.pens.length) s.palette = colours(s);
  const maxContact = values.maxContact;
  if (typeof maxContact === "number" && Number.isFinite(maxContact))
    s.maxContact = Math.min(
      contactLimits.max,
      Math.max(contactLimits.min, Math.round(maxContact)),
    );
  const point = values.position;
  if (
    point &&
    typeof point === "object" &&
    "x" in point &&
    "y" in point &&
    typeof point.x === "number" &&
    Number.isFinite(point.x) &&
    typeof point.y === "number" &&
    Number.isFinite(point.y)
  ) {
    s.position = {
      x: Math.min(1, Math.max(0, point.x)),
      y: Math.min(1, Math.max(0, point.y)),
    };
  }
  for (const k of [
    "enabled",
    "ignorePen",
    "feedback",
    "debug",
    "practice",
  ] as const) {
    const value = values[k];
    if (typeof value === "boolean") s[k] = value;
  }
  for (const k of ["one", "two", "three"] as const) {
    const value = values[k];
    if (
      typeof value === "string" &&
      Object.prototype.hasOwnProperty.call(actions, value)
    )
      s[k] = value as Action;
  }
  if (needsUpgrade(data)) {
    for (const key of ["one", "two", "three"] as const) {
      if (s[key] === "colour") s[key] = "nextPen";
      else if (s[key] === "previous") s[key] = "previousPen";
      else if (s[key] === "first") s[key] = "firstPen";
    }
  }
  // Apply the relaxed preset exactly once when upgrading an existing v1 vault.
  if (!isLegacy(data)) {
    for (const k of Object.keys(ranges) as (keyof typeof ranges)[]) {
      const value = values[k];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      const [, min, max] = ranges[k];
      s[k] = Math.max(min, Math.min(max, Math.round(value)));
    }
  }
  if (values.schemaVersion === 2) upgradePreset(s);
  return s;
}

// Keep the first two colours readable by v1 if the user rolls back.
export function snapshot(s: Settings) {
  const palette = colours(s);
  return {
    ...s,
    ...(s.position ? { position: { ...s.position } } : {}),
    pens: s.pens.map((p) => ({ ...p })),
    palette,
    primary: palette[0],
    secondary: palette[1] ?? palette[0],
  };
}
