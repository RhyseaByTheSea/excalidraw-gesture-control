import { Notice } from "obsidian";
// Limit notices during handwriting. Never log coordinates or drawing data.
export function diagnostics(enabled: boolean) {
  let last = -Infinity;
  return (message: string) => {
    if (!enabled) return;
    const now = Date.now();
    if (now - last < 500) return;
    last = now;
    console.debug("[Gesture Control]", message);
    new Notice("Gestures • " + message, 1000);
  };
}
