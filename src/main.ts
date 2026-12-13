import { diagnostics } from "./debug";
import { Plugin, Notice } from "obsidian";
import { Controls } from "./settings";
import { load } from "./config";
import { listen } from "./input";
import { drawing } from "./integration";
import { execute, actions } from "./actions";
export default class Control extends Plugin {
  options = load(null);
  private stop?: () => void;
  private writes = Promise.resolve();
  async onload() {
    this.options = load(await this.loadData());
    this.addSettingTab(new Controls(this));
    const w = this.app.workspace;
    this.register(() => this.stop?.());
    this.registerEvent(w.on("active-leaf-change", this.bind));
    this.registerEvent(w.on("file-open", this.bind));
    w.onLayoutReady(this.bind);
  }
  changed() {
    this.bind();
    const snapshot = { ...this.options };
    this.writes = this.writes
      .then(() => this.saveData(snapshot))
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
    if (!s.enabled || !view) return;
    const report = diagnostics(s.debug);
    this.stop = listen(
      view.containerEl,
      s,
      (n) => {
        if (drawing(w) !== view) return;
        const action = n === 2 ? s.two : s.three;
        if (action === "off") return;
        try {
          const ok = execute(view.excalidrawAPI, action, s);
          if (s.feedback || s.debug)
            new Notice(ok ? actions[action] : "Gesture unavailable", 750);
        } catch {
          if (s.debug) new Notice("Excalidraw action failed");
        }
      },
      report,
    );
  };
}
