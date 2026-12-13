import { Notice } from "obsidian";
import type { Settings } from "./config";

// The second tap can arrive while the first notice is still visible.
// Replace the first reading so even very fast pairs show their final outcome.
export function diagnostics({ practice, debug }: Settings) {
  let visible: Notice | undefined;
  const clear = () => {
    visible?.hide();
    visible = undefined;
  };
  const report = (message: string) => {
    if (debug) console.debug("[Gesture Control]", message);
    clear();
    visible = new Notice(
      (practice ? "Practice · " : "Gestures · ") + message,
      practice ? 3500 : 1600,
    );
  };
  return { report: practice || debug ? report : undefined, clear };
}
