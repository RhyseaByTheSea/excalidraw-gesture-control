import { Notice } from "obsidian";
import type { Settings } from "./config";

// Reuse one notice slot. Debug contact transitions go to the local console
// so a stream of pen strokes does not cover the drawing in popups.
export function diagnostics({ practice, debug }: Settings) {
  let visible: Notice | undefined;
  const clear = () => {
    visible?.hide();
    visible = undefined;
  };
  const notify = (message: string, duration = 900) => {
    clear();
    visible = new Notice(message, duration);
  };
  const trace = debug
    ? (message: string) => console.debug("[Gesture Control]", message)
    : undefined;
  const report = (message: string) => {
    trace?.(message);
    notify(
      (practice ? "Practice · " : "Gestures · ") + message,
      practice ? 3500 : 1600,
    );
  };
  return {
    report: practice || debug ? report : undefined,
    trace,
    notify,
    clear,
  };
}
