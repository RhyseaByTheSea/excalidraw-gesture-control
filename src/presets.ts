import { limits, type Limits } from "./gesture";

interface Preset {
  name: string;
  description: string;
  values: Limits;
}

export const presets: readonly Preset[] = [
  {
    name: "Fast",
    description:
      "No cooldown. Start another pair immediately after the second lift.",
    values: {
      interval: 500,
      duration: 320,
      spread: 200,
      movement: 20,
      cooldown: 0,
      distance: 90,
      overlap: 50,
    },
  },
  {
    name: "Precise",
    description: "Limits finger drift and waits longer after a match.",
    values: {
      interval: 420,
      duration: 260,
      spread: 140,
      movement: 12,
      cooldown: 120,
      distance: 55,
      overlap: 0,
    },
  },
  {
    name: "Balanced",
    description: "For everyday tapping with moderate movement.",
    values: {
      interval: 550,
      duration: 320,
      spread: 180,
      movement: 18,
      cooldown: 60,
      distance: 76,
      overlap: 25,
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
      "For two or three fingers that land at slightly different times. Each tap still needs the full finger count.",
    values: {
      interval: 720,
      duration: 440,
      spread: 320,
      movement: 22,
      cooldown: 50,
      distance: 100,
      overlap: 65,
    },
  },
  {
    name: "Extra relaxed",
    description: "For slower taps and longer pauses between them.",
    values: {
      interval: 900,
      duration: 480,
      spread: 300,
      movement: 26,
      cooldown: 60,
      distance: 120,
      overlap: 80,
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

// Recognise saved 0.2.x presets by all five old values. Leave customised
// timing untouched even when it differs from a preset by only one slider.
const oldProfiles: Record<string, number[]> = {
  Fast: [300, 200, 100, 14, 70],
  Precise: [350, 220, 100, 8, 250],
  Balanced: [400, 250, 120, 15, 110],
  Relaxed: [500, 300, 150, 18, 120],
  Staggered: [550, 360, 220, 18, 140],
  "Extra relaxed": [700, 420, 200, 22, 180],
};
export function upgradePreset(settings: Limits) {
  const old = [
    settings.interval,
    settings.duration,
    settings.spread,
    settings.movement,
    settings.cooldown,
  ];
  for (const [name, values] of Object.entries(oldProfiles)) {
    if (values.every((value, index) => value === old[index]))
      return applyPreset(settings, name);
  }
  return false;
}
