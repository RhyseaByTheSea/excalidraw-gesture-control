import { limits } from "./gesture";
import { actions, type Action } from "./actions";
export const defaults = {
  ...limits,
  enabled: true,
  ignorePen: true,
  feedback: false,
  debug: false,
  two: "undo" as Action,
  three: "colour" as Action,
  primary: "#1e1e1e",
  secondary: "#e03131",
};
export const ranges = {
  interval: ["Double-tap interval (ms)", 100, 900],
  duration: ["Tap duration (ms)", 50, 500],
  movement: ["Finger movement (CSS px)", 2, 40],
  spread: ["Finger arrival spread (ms)", 10, 250],
  cooldown: ["Cooldown (ms)", 0, 1500],
} as const;
export const hex = /^#[a-f0-9]{6}$/i;
export function load(data: unknown) {
  const s = { ...defaults };
  if (!data || typeof data !== "object") return s;
  for (const k of Object.keys(s) as (keyof typeof s)[]) {
    const v = (data as Record<string, unknown>)[k];
    if (k === "two" || k === "three") {
      if (
        typeof v === "string" &&
        Object.prototype.hasOwnProperty.call(actions, v)
      )
        s[k] = v as Action;
    } else if (k === "primary" || k === "secondary") {
      if (typeof v === "string" && hex.test(v)) s[k] = v;
    } else if (
      k === "debug" ||
      k === "enabled" ||
      k === "ignorePen" ||
      k === "feedback"
    ) {
      if (typeof v === "boolean") s[k] = v;
    } else if (typeof v === "number" && Number.isFinite(v)) {
      const [, min, max] = ranges[k];
      s[k] = Math.max(min, Math.min(max, Math.round(v)));
    }
  }
  return s;
}
