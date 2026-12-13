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
  private writes = Promise.resolve();

  async onload() {
    const saved = await this.loadData();
    this.options = load(saved);
    if (needsUpgrade(saved)) this.persist();
    this.addSettingTab(new Controls(this));
    const w = this.app.workspace;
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
    const { report, clear } = diagnostics(s);
    const removeOverlay = attachOverlay(view, s, () => this.persist());
    const navigation = trackNavigation(() => view.excalidrawAPI);
    const pending = new Set<ReturnType<typeof setTimeout>>();
    const detach = listen(
      view.containerEl,
      s,
      (n) => {
        const action = s[bindings[n]];
        if (action === "off" && !s.practice) return;
        const viewport = n === 1 ? navigation.read() : undefined;
        // Allow the engine's pointer-up handlers to finish before dispatch.
        const timer = setTimeout(() => {
          pending.delete(timer);
          if (drawing(w) !== view) return;
          try {
            // The last pan step may be flushed by Excalidraw on pointer-up.
            if (n === 1 && viewport !== navigation.read()) {
              report?.("Canvas moved · one-finger gesture cancelled");
              return;
            }
            if (s.practice) return;
            const api = view.excalidrawAPI;
            if (
              api &&
              !api.isDestroyed &&
              !api.getAppState().isLoading &&
              initPens(s, api)
            )
              this.persist();
            const ok = execute(api, n, s);
            if (s.feedback || s.debug)
              new Notice(ok ? actions[action] : "Gesture unavailable", 900);
          } catch {
            report?.("Excalidraw action failed");
          }
        }, 0);
        pending.add(timer);
      },
      report,
      navigation.read,
    );
    this.stop = () => {
      detach();
      removeOverlay();
      navigation.stop();
      pending.forEach((timer) => clearTimeout(timer));
      clear();
    };
  };
}
