import { limits, type Limits } from "./gesture";

interface Preset {
  name: string;
  description: string;
  values: Limits;
}

export const presets: readonly Preset[] = [
  {
    name: "Fast",
    description: "For quick taps and rapid repeats.",
    values: {
      interval: 300,
      duration: 200,
      spread: 100,
      movement: 14,
      cooldown: 70,
    },
  },
  {
    name: "Precise",
    description: "Limits finger drift and waits longer after a match.",
    values: {
      interval: 350,
      duration: 220,
      spread: 100,
      movement: 8,
      cooldown: 250,
    },
  },
  {
    name: "Balanced",
    description: "For everyday tapping with moderate movement.",
    values: {
      interval: 400,
      duration: 250,
      spread: 120,
      movement: 15,
      cooldown: 110,
    },
  },
  {
    name: "Relaxed",
    description: "The default. Allows a little more time and movement.",
    values: limits,
  },
  {
    name: "Staggered",
    description:
      "For two or three fingers that land at slightly different times. All fingers must still overlap.",
    values: {
      interval: 550,
      duration: 360,
      spread: 220,
      movement: 18,
      cooldown: 140,
    },
  },
  {
    name: "Extra relaxed",
    description: "For slower taps and longer pauses between them.",
    values: {
      interval: 700,
      duration: 420,
      spread: 200,
      movement: 22,
      cooldown: 180,
    },
  },
];

// Derive the label so existing saved slider values always remain authoritative.
const keys = Object.keys(limits) as (keyof Limits)[];
export function matchingPreset(settings: Limits) {
  return presets.find(({ values }) =>
    keys.every((key) => values[key] === settings[key]),
  );
}

export function applyPreset(settings: Limits, name: string) {
  const selected = presets.find((p) => p.name === name);
  if (!selected) return false;
  Object.assign(settings, selected.values);
  return true;
}
