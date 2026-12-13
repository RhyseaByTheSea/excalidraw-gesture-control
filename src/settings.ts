import { PluginSettingTab, Setting } from "obsidian";
import type Control from "./main";
import { actions, type Action } from "./actions";
import { load, ranges, hex } from "./config";
import { applyPreset, matchingPreset, presets } from "./presets";

const bindings = {
  one: "One-finger double tap",
  two: "Two-finger double tap",
  three: "Three-finger double tap",
};

// Start with useful pen colours, then offer a fresh editable value on every add.
function suggestedColour(palette: string[]) {
  const used = new Set(palette.map((colour) => colour.toLowerCase()));
  for (const colour of [
    "#e03131",
    "#2f9e44",
    "#9c36b5",
    "#1971c2",
    "#f08c00",
  ]) {
    if (!used.has(colour)) return colour;
  }
  for (let i = 0; i <= used.size; i++) {
    const colour =
      "#" + ((i * 0x9e3779) % 0x1000000).toString(16).padStart(6, "0");
    if (!used.has(colour)) return colour;
  }
}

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

    toggle("enabled", "Enable gestures");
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

    new Setting(el).setName("Stroke colours").setHeading();
    el.createEl("p", {
      cls: "setting-item-description",
      text: "Pick a colour or enter #RRGGBB. Keep at least two different colours. The list wraps back to the first colour.",
    });
    this.renderPalette(el.createDiv({ cls: "ecg-palette" }));

    const advanced = el.createEl("details", { cls: "ecg-advanced" });
    advanced.createEl("summary", { text: "Advanced" });
    const timing = advanced.createDiv();
    this.renderTiming(timing, presetRow);
    toggle("debug", "Debug mode", advanced).setDesc(
      "Show diagnostic messages and log them in the console.",
    );
    new Setting(advanced)
      .setName("Restore defaults")
      .setDesc("Reset gesture assignments, colours and all preferences.")
      .addButton((b) =>
        b.setButtonText("Reset").onClick(() => {
          h.options = load(null);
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

  private renderPalette(el: HTMLElement) {
    const s = this.host.options;
    el.empty();
    const replace = (next: string[]) => {
      s.palette = next;
      this.host.changed();
      this.renderPalette(el);
    };
    s.palette.forEach((colour, index) => {
      const label = "Colour " + (index + 1);
      const row = new Setting(el).setName(label);
      row.descEl.setAttribute("aria-live", "polite");
      row.addColorPicker((picker) => {
        picker.setValue(colour);
        row.controlEl
          .querySelector("input")
          ?.setAttribute("aria-label", "Pick " + label.toLowerCase());
        row.addText((text) => {
          const input = text.inputEl;
          input.setAttribute("aria-label", label + " hex value");
          input.spellcheck = false;
          input.maxLength = 7;
          text.setValue(colour);
          const showError = (message = "") => {
            row.setDesc(message);
            input.setAttribute("aria-invalid", String(Boolean(message)));
          };
          const edit = (value: string) => {
            const v = value.toLowerCase();
            if (!hex.test(v)) return showError("Use #RRGGBB.");
            if (
              s.palette.some((c, i) => i !== index && c.toLowerCase() === v)
            ) {
              showError("Colour already in use.");
              return;
            }
            showError();
            if (picker.getValue() !== v) picker.setValue(v);
            if (s.palette[index] === v) return;
            s.palette = s.palette.map((c, i) => (i === index ? v : c));
            this.host.changed();
          };
          text.onChange(edit);
          input.onblur = () => {
            text.setValue(s.palette[index]);
            showError();
          };
          picker.onChange((value) => {
            edit(value);
            text.setValue(s.palette[index]);
            if (picker.getValue() !== s.palette[index])
              picker.setValue(s.palette[index]);
          });
        });
      });
      const icon = (
        id: string,
        name: string,
        disabled: boolean,
        onClick: () => void,
      ) =>
        row.addButton((b) => {
          b.setIcon(id).setTooltip(name).setDisabled(disabled).onClick(onClick);
          b.buttonEl.setAttribute("aria-label", name);
        });
      const move = (offset: number) => {
        const next = [...s.palette];
        [next[index], next[index + offset]] = [
          next[index + offset],
          next[index],
        ];
        replace(next);
      };
      icon(
        "chevron-up",
        "Move " + label.toLowerCase() + " up",
        index === 0,
        () => move(-1),
      );
      icon(
        "chevron-down",
        "Move " + label.toLowerCase() + " down",
        index === s.palette.length - 1,
        () => move(1),
      );
      icon(
        "trash-2",
        "Remove " + label.toLowerCase(),
        s.palette.length <= 2,
        () => {
          if (s.palette.length > 2)
            replace(s.palette.filter((_, i) => i !== index));
        },
      );
    });
    new Setting(el).addButton((b) =>
      b.setButtonText("Add colour").onClick(() => {
        const colour = suggestedColour(s.palette);
        if (!colour) return;
        replace([...s.palette, colour]);
        const inputs =
          el.querySelectorAll<HTMLInputElement>('input[type="text"]');
        inputs[inputs.length - 1]?.select();
      }),
    );
  }
}
