import { PluginSettingTab, Setting } from "obsidian";
import type Control from "./main";
import { actions, type Action } from "./actions";
import { load, ranges } from "./config";
import { contactLimits } from "./gesture";
import { movePen } from "./pens";
import { widthNames } from "./penPanel";
import { applyPreset, matchingPreset, presets } from "./presets";

const bindings = {
  one: "One-finger double tap",
  two: "Two-finger double tap",
  three: "Three-finger double tap",
};

export class Controls extends PluginSettingTab {
  constructor(private host: Control) {
    super(host.app, host);
  }

  display() {
    const el = this.containerEl,
      h = this.host,
      s = h.options;
    el.empty();
    const toggle = (
      key: "enabled" | "ignorePen" | "feedback" | "debug" | "practice",
      name: string,
      parent = el,
    ) =>
      new Setting(parent).setName(name).addToggle((t) => {
        t.toggleEl.setAttribute("aria-label", name);
        t.setValue(s[key]).onChange((v) => {
          s[key] = v;
          h.changed();
        });
      });

    toggle("enabled", "Enable gestures and pen presets");
    new Setting(el).setName("Double taps").setHeading();
    new Setting(el)
      .setName("Before using gestures")
      .setDesc(
        "In Excalidraw settings, turn off “Enable double-tap eraser in pen mode” to prevent accidental tool changes.",
      );
    for (const k of Object.keys(bindings) as (keyof typeof bindings)[]) {
      const r = new Setting(el).setName(bindings[k]);
      if (k === "one")
        r.setDesc(
          "Only while using the pen or eraser in pen mode. Keep single-finger panning enabled. Dragging the canvas cancels the tap.",
        );
      r.addDropdown((d) => {
        d.selectEl.setAttribute("aria-label", bindings[k]);
        d.addOptions(actions)
          .setValue(s[k])
          .onChange((v) => {
            s[k] = v as Action;
            h.changed();
          });
      });
    }
    const presetRow = new Setting(el).setName("Timing preset");
    toggle("practice", "Practice mode").setDesc(
      "Shows finger counts and timing on the canvas. Plugin actions pause while Excalidraw’s own gestures still work. Turn this off to resume actions.",
    );
    toggle("ignorePen", "Ignore gestures while a pen is down");
    toggle("feedback", "Show action notices");

    new Setting(el).setName("Pen presets").setHeading();
    new Setting(el)
      .setName("Floating pen button")
      .setDesc(
        "Select the freehand pen in a drawing. Tap its colour button to add or edit pens, or drag it to move it.",
      )
      .addButton((b) =>
        b.setButtonText("Reset position").onClick(() => {
          delete s.position;
          h.changed();
        }),
      );
    this.renderPens(el.createDiv({ cls: "ecg-pens" }));

    const advanced = el.createEl("details", { cls: "ecg-advanced" });
    advanced.createEl("summary", { text: "Advanced" });
    const contactLabel = "Maximum finger contact (CSS px)";
    const hint = () =>
      s.maxContact +
      " px per finger. Raise this if Practice mode reports “Wide contact” for your fingertips. Lower it if your palm triggers gestures.";
    const contactRow = new Setting(advanced)
      .setName(contactLabel)
      .setDesc(hint());
    contactRow.addSlider((slider) => {
      slider.sliderEl.setAttribute("aria-label", contactLabel);
      slider
        .setLimits(contactLimits.min, contactLimits.max, 1)
        .setValue(s.maxContact)
        .setDynamicTooltip()
        .onChange((value) => {
          if (s.maxContact === value) return;
          s.maxContact = value;
          contactRow.setDesc(hint());
          h.changed();
        });
    });
    const timing = advanced.createDiv();
    this.renderTiming(timing, presetRow);
    toggle("debug", "Debug mode", advanced).setDesc(
      "Show rejected taps, recovery and action results. Log contact counts in the local console.",
    );
    new Setting(advanced)
      .setName("Restore defaults")
      .setDesc(
        "Reset gestures, contact size and timing. Keep saved pens and the button position.",
      )
      .addButton((b) =>
        b.setButtonText("Reset").onClick(() => {
          h.options = {
            ...load(null),
            pens: s.pens,
            palette: s.palette,
            position: s.position,
          };
          h.changed();
          this.display();
        }),
      );
  }

  private renderTiming(el: HTMLElement, presetRow: Setting) {
    const s = this.host.options;
    presetRow.addDropdown((menu) => {
      menu.selectEl.setAttribute("aria-label", "Timing preset");
      for (const preset of presets)
        menu.addOption(
          preset.name,
          preset.name + " · 0–" + preset.values.interval + " ms",
        );
      menu.addOption("custom", "Custom");
      const custom = menu.selectEl.options[menu.selectEl.options.length - 1];
      custom.disabled = true;
      const refresh = () => {
        const selected = matchingPreset(s);
        menu.setValue(selected?.name ?? "custom");
        const hint =
          selected?.description ??
          "Your manual settings. Choose a preset to replace them.";
        presetRow.setDesc(
          hint +
            " Accepted gap 0–" +
            s.interval +
            " ms. No waiting for the window to close.",
        );
      };

      const updateSliders: Array<() => void> = [];
      new Setting(el)
        .setName("Timing and movement")
        .setDesc(
          "The gap runs from the last lift to the next touchdown. Overlap allows a new multi-finger tap to start just before the previous fingers finish lifting. Distance measures how far apart you can land the two taps.",
        );
      for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
        const [name, min, max] = ranges[key];
        const row = new Setting(el).setName(name).setDesc(String(s[key]));
        row.addSlider((slider) => {
          slider.sliderEl.setAttribute("aria-label", name);
          slider
            .setLimits(min, max, 1)
            .setValue(s[key])
            .setDynamicTooltip()
            .onChange((value) => {
              if (s[key] === value) return;
              s[key] = value;
              row.setDesc(String(value));
              refresh();
              this.host.changed();
            });
          updateSliders.push(() => {
            slider.setValue(s[key]);
            row.setDesc(String(s[key]));
          });
        });
      }
      refresh();
      menu.onChange((name) => {
        if (!applyPreset(s, name)) return;
        for (const update of updateSliders) update();
        refresh();
        this.host.changed();
      });
    });
  }

  private renderPens(el: HTMLElement) {
    const s = this.host.options;
    el.empty();
    if (!s.pens.length) {
      el.createEl("p", {
        cls: "setting-item-description",
        text: "Open a drawing to turn your colours into presets using your current pen settings.",
      });
      return;
    }
    s.pens.forEach((pen, index) => {
      const row = new Setting(el)
        .setName(pen.name)
        .setDesc(
          [
            pen.colour.toUpperCase(),
            widthNames[pen.width],
            pen.opacity + "%",
            pen.pressure ? "Variable pressure" : "Constant pressure",
          ].join(" · "),
        );
      const dot = row.nameEl.createSpan({ cls: "ecg-setting-dot" });
      dot.style.backgroundColor = pen.colour;
      row.nameEl.prepend(dot);
      for (const direction of [-1, 1] as const) {
        const earlier = direction === -1;
        const name = "Move " + pen.name + (earlier ? " up" : " down");
        row.addButton((b) => {
          b.setIcon(earlier ? "chevron-up" : "chevron-down")
            .setTooltip(name)
            .setDisabled(
              index + direction < 0 || index + direction >= s.pens.length,
            )
            .onClick(() => {
              if (movePen(s, pen.id, direction)) {
                this.host.changed();
                this.renderPens(el);
              }
            });
          b.buttonEl.setAttribute("aria-label", name);
        });
      }
    });
  }
}
