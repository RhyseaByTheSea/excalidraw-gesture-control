import { PluginSettingTab, Setting } from "obsidian";
import type Control from "./main";
import { actions, type Action } from "./actions";
import { defaults, ranges, hex } from "./config";
export class Controls extends PluginSettingTab {
  constructor(private host: Control) {
    super(host.app, host);
  }
  display() {
    const el = this.containerEl,
      h = this.host,
      s = h.options;
    el.empty();
    const row = (name: string) => new Setting(el).setName(name);
    const toggle = (
      key: "enabled" | "ignorePen" | "feedback" | "debug",
      name: string,
    ) =>
      row(name).addToggle((t) =>
        t.setValue(s[key]).onChange((v) => {
          s[key] = v;
          h.changed();
        }),
      );
    toggle("enabled", "Enable gestures");
    for (const k of ["two", "three"] as const)
      row(
        k === "two" ? "Two-finger double tap" : "Three-finger double tap",
      ).addDropdown((d) =>
        d
          .addOptions(actions)
          .setValue(s[k])
          .onChange((v) => {
            s[k] = v as Action;
            h.changed();
          }),
      );
    for (const k of ["primary", "secondary"] as const) {
      const r = row(
        k === "primary" ? "Primary colour" : "Secondary colour",
      ).setDesc("Use #RRGGBB.");
      r.addText((t) => {
        t.setValue(s[k]);
        t.inputEl.maxLength = 7;
        t.inputEl.onblur = () => t.setValue(s[k]);
        r.addColorPicker((c) => {
          c.setValue(s[k]).onChange((v) => {
            s[k] = v;
            t.setValue(v);
            h.changed();
          });
          t.onChange((v) => {
            if (hex.test(v)) {
              s[k] = v;
              c.setValue(v);
              h.changed();
            }
          });
        });
      });
    }
    for (const k of Object.keys(ranges) as (keyof typeof ranges)[]) {
      const [name, min, max] = ranges[k],
        r = row(name).setDesc(String(s[k]));
      r.addSlider((t) =>
        t
          .setLimits(min, max, 1)
          .setValue(s[k])
          .setDynamicTooltip()
          .onChange((v) => {
            s[k] = v;
            r.setDesc(String(v));
            h.changed();
          }),
      );
    }
    toggle("ignorePen", "Ignore gestures while a pen is down");
    toggle("feedback", "Show action notices");
    toggle("debug", "Debug mode");
    row("Restore defaults").addButton((b) =>
      b.setButtonText("Reset").onClick(() => {
        h.options = { ...defaults };
        h.changed();
        this.display();
      }),
    );
  }
}
