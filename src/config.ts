import { upgradePreset } from "./presets";
import { limits } from "./gesture";
import { actions, type Action } from "./actions";

export const defaults = {
  schemaVersion: 3 as const,
  ...limits,
  enabled: true,
  ignorePen: true,
  feedback: false,
  debug: false,
  practice: false,
  one: "eraser" as Action,
  two: "colour" as Action,
  three: "undo" as Action,
  palette: ["#1e1e1e", "#012f7b"],
};
export type Settings = typeof defaults;
export const ranges = {
  interval: ["Maximum gap between taps (ms)", 100, 1200],
  duration: ["Tap duration (ms)", 50, 500],
  movement: ["Finger movement (CSS px)", 2, 40],
  spread: ["Finger arrival spread (ms)", 10, 400],
  distance: ["Distance between taps (CSS px)", 10, 200],
  overlap: ["Multi-finger overlap (ms)", 0, 100],
  cooldown: ["Cooldown (ms)", 0, 1500],
} as const;
export const hex = /^#[a-f0-9]{6}$/i;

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
      data.schemaVersion === 2)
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
  const s = {
    ...defaults,
    palette: readPalette(
      Array.isArray(values.palette)
        ? values.palette
        : [values.primary, values.secondary],
    ),
  };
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
  return {
    ...s,
    palette: [...s.palette],
    primary: s.palette[0],
    secondary: s.palette[1],
  };
}
