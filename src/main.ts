import { initPens } from "./pens";
import { attachOverlay } from "./overlay";
import { Plugin, Notice } from "obsidian";
import { diagnostics } from "./debug";
import { Controls } from "./settings";
import { needsUpgrade, load, snapshot } from "./config";
import { listen } from "./input";
import { drawing, trackNavigation } from "./integration";
import { actions, bindings, execute } from "./actions";

export default class Control extends Plugin {
  options = load(null);
  private disposed = false;
  private stop?: () => void;
  private resetGesture?: () => void;
  private writes = Promise.resolve();

  async onload() {
    const saved = await this.loadData();
    this.options = load(saved);
    if (needsUpgrade(saved)) this.persist();
    this.addSettingTab(new Controls(this));
    const w = this.app.workspace;
    this.addCommand({
      id: "reset-gesture-detection",
      name: "Reset gesture detection",
      checkCallback: (checking) => {
        if (!this.resetGesture || !drawing(w)) return false;
        if (!checking) this.resetGesture();
        return true;
      },
    });
    this.register(() => {
      this.disposed = true;
      this.stop?.();
    });
    this.registerEvent(w.on("active-leaf-change", this.bind));
    this.registerEvent(w.on("file-open", this.bind));
    w.onLayoutReady(this.bind);
  }

  changed() {
    this.bind();
    this.persist();
  }

  private persist() {
    const data = snapshot(this.options);
    this.writes = this.writes
      .then(() => this.saveData(data))
      .catch(() => {
        new Notice("Gesture settings could not be saved.");
      });
  }

  private bind = () => {
    this.stop?.();
    this.stop = undefined;
    const s = this.options,
      w = this.app.workspace,
      view = drawing(w);
    if (this.disposed || !s.enabled || !view) return;
    const { report, clear, trace, notify } = diagnostics(s);
    const navigation = trackNavigation(() => view.excalidrawAPI);
    const pending = new Set<ReturnType<typeof setTimeout>>();
    const invalidate = () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
      navigation.stop();
    };
    const overlay = attachOverlay(
      view,
      s,
      () => this.persist(),
      () => input.reset("Drawing canvas replaced"),
    );
    const input = listen(
      view.containerEl,
      s,
      (n, canvas) => {
        const action = s[bindings[n]];
        if (action === "off" && !s.practice) {
          if (trace) report?.("Matched · no action assigned");
          return;
        }
        const api = view.excalidrawAPI;
        const viewport = n === 1 ? navigation.read() : undefined;
        // Allow the engine's pointer-up handlers to finish before dispatch.
        const timer = setTimeout(() => {
          pending.delete(timer);
          if (
            drawing(w) !== view ||
            api !== view.excalidrawAPI ||
            !view.containerEl.contains(canvas)
          ) {
            trace?.("Dispatch cancelled · drawing changed");
            return;
          }
          try {
            // The last pan step may be flushed by Excalidraw on pointer-up.
            if (n === 1 && viewport !== navigation.read()) {
              report?.("Canvas moved · one-finger gesture cancelled");
              return;
            }
            if (s.practice) {
              trace?.("Matched · practice only");
              return;
            }
            const ready =
              !!api && !api.isDestroyed && !api.getAppState().isLoading;
            if (ready && initPens(s, api)) this.persist();
            const ok = ready && execute(api, n, s);
            if (trace)
              report?.(
                (ok ? "Matched · dispatched " : "Matched · unavailable · ") +
                  actions[action],
              );
            else if (s.feedback)
              notify(ok ? actions[action] : "Gesture unavailable");
          } catch {
            report?.("Excalidraw action failed");
          }
        }, 0);
        pending.add(timer);
      },
      report,
      navigation.read,
      { beforeDown: overlay.checkSurface, invalidate, trace },
    );
    this.resetGesture = () => {
      input.reset("Manual reset");
      notify("Gesture detection reset", 1400);
    };
    this.stop = () => {
      this.resetGesture = undefined;
      input();
      overlay.destroy();
      invalidate();
      clear();
    };
  };
}
