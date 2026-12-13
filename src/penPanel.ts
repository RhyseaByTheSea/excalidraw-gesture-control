import type { Settings } from "./config";
import { hex } from "./config";
import type { Engine } from "./integration";
import {
  activePenId,
  applyPen,
  createPen,
  deletePen,
  movePen,
  readPen,
  savePen,
  widthKeys,
  type PenPreset,
  type PenStyle,
  type WidthKey,
} from "./pens";

export const widthNames: Record<WidthKey, string> = {
  extraThin: "Extra thin",
  thin: "Thin",
  medium: "Medium",
  bold: "Bold",
  extraBold: "Extra bold",
};
const weights: Record<WidthKey, number> = {
  extraThin: 1.25,
  thin: 2,
  medium: 3.5,
  bold: 5.5,
  extraBold: 9,
};
const svgNS = "http://www.w3.org/2000/svg";

function element<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  cls: string,
  text?: string,
) {
  const el = parent.ownerDocument.createElement(tag);
  el.className = "ecg-" + cls;
  if (text !== undefined) el.textContent = text;
  parent.appendChild(el);
  return el;
}
function label(el: HTMLElement, name: string) {
  el.setAttribute("aria-label", name);
  el.title = name;
}
function button(
  parent: HTMLElement,
  cls: string,
  name: string,
  click?: () => void,
) {
  const b = element(parent, "button", cls);
  b.type = "button";
  label(b, name);
  if (click) b.addEventListener("click", click);
  return b;
}
function line(parent: HTMLElement, viewBox: string, path: string, width = 2) {
  const svg = parent.ownerDocument.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  const shape = parent.ownerDocument.createElementNS(svgNS, "path");
  shape.setAttribute("d", path);
  shape.setAttribute("stroke-linecap", "round");
  shape.setAttribute("stroke-linejoin", "round");
  shape.setAttribute("stroke", "currentColor");
  shape.setAttribute("stroke-width", String(width));
  svg.appendChild(shape);
  parent.appendChild(svg);
  return shape;
}
const icons = {
  close: "M6 6l12 12M6 18L18 6",
  add: "M4 12h16M12 4v16",
  earlier: "M15 5l-7 7 7 7",
  later: "M9 5l7 7-7 7",
  check: "M5 12l5 5L20 7",
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
};
function icon(parent: HTMLElement, key: keyof typeof icons) {
  line(parent, "0 0 24 24", icons[key], 1.9);
}
function isBright(hexCode: string) {
  const n = parseInt(hexCode.slice(1), 16);
  return (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 156;
}
function describe(p: PenStyle) {
  return [
    p.colour,
    widthNames[p.width],
    p.opacity + "%",
    p.pressure ? "variable pressure" : "constant pressure",
  ].join(", ");
}

// Solid colour stays legible at zero opacity. The inset stroke and pressure
// badge show how that colour will be used.
function paint(host: HTMLElement, p: PenStyle) {
  host.replaceChildren();
  const dot = element(host, "span", "swatch");
  dot.style.backgroundColor = p.colour;
  dot.style.color = isBright(p.colour) ? "#101524" : "#fff";
  const mark = line(
    dot,
    "0 0 36 36",
    "M9 24 Q15 8 18 18 T27 12",
    weights[p.width],
  );
  mark.setAttribute("opacity", String(0.2 + (0.8 * p.opacity) / 100));
  const badge = element(host, "span", "pressure-badge");
  badge.dataset.on = String(p.pressure);
  line(
    badge,
    "0 0 16 16",
    p.pressure ? "M3 10v2M8 6v6M13 3v9" : "M3 8h10",
    2.2,
  );
}
function fingerprint(p: PenStyle) {
  return [p.colour, p.opacity, p.width, p.pressure].join("/");
}

export function createPanel(
  layer: HTMLElement,
  api: Engine,
  s: Settings,
  persist: () => void,
  layout: () => void,
) {
  const doc = layer.ownerDocument;
  const trigger = button(layer, "trigger", "Pen presets");
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  const panel = element(layer, "section", "panel");
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Pen presets");
  const header = element(panel, "header", "header");
  element(header, "strong", "heading", "Pen presets");
  const closeButton = button(header, "icon", "Close pen presets", () =>
    close(true),
  );
  icon(closeButton, "close");
  const grid = element(panel, "div", "grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Saved pens");
  const editor = element(panel, "div", "editor");
  editor.hidden = true;
  let draft: PenPreset | undefined;
  let dirty = false;
  let lastInk = "";
  let pendingDelete = false;
  let currentId: string | undefined;

  function drawGrid() {
    const scroll = grid.scrollTop;
    grid.replaceChildren();
    for (const pen of s.pens) {
      const tile = button(grid, "tile", pen.name + ", " + describe(pen), () =>
        select(pen),
      );
      tile.dataset.pen = pen.id;
      tile.setAttribute("aria-pressed", String(pen.id === currentId));
      const mark = element(tile, "span", "mark");
      paint(mark, pen);
      element(tile, "span", "tile-name", pen.name);
    }
    const add = button(grid, "tile", "Add pen preset", () => {
      const newPen = createPen(readPen(api), "Pen " + (s.pens.length + 1));
      edit(newPen, true);
    });
    add.classList.add("ecg-add");
    icon(element(add, "span", "add-mark"), "add");
    element(add, "span", "tile-name", "New");
    grid.scrollTop = scroll;
  }

  function setSelected(id: string | undefined) {
    currentId = id;
    for (const tile of Array.from(
      grid.querySelectorAll<HTMLElement>("[data-pen]"),
    ))
      tile.setAttribute("aria-pressed", String(tile.dataset.pen === id));
  }

  function sync() {
    const style = readPen(api);
    const key = fingerprint(style);
    if (key !== lastInk) {
      paint(trigger, style);
      label(trigger, "Pen presets · " + describe(style) + ". Drag to move.");
      lastInk = key;
      // Native toolbar and gesture changes supersede an earlier unsaved preview.
      if (draft && fingerprint(draft) !== key) {
        draft = undefined;
        dirty = false;
        editor.hidden = true;
        editor.replaceChildren();
        layout();
      }
    }
    if (!panel.hidden) setSelected(draft?.id ?? activePenId(api, s.pens));
  }

  function close(focus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (dirty && pendingDelete && draft) edit(draft, false, true);
    if (!dirty) {
      draft = undefined;
      editor.replaceChildren();
      editor.hidden = true;
    }
    if (focus) trigger.focus({ preventScroll: true });
    layout();
  }
  function toggle() {
    if (!panel.hidden) {
      close();
      return;
    }
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    sync();
    drawGrid();
    if (!draft) editor.hidden = true;
    grid
      .querySelector<HTMLElement>("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest" });
    layout();
  }
  function select(pen: PenPreset) {
    edit({ ...pen }, false);
    applyPen(api, pen);
  }
  function edit(pen: PenPreset, isNew: boolean, unsaved = isNew) {
    draft = pen;
    dirty = unsaved;
    pendingDelete = false;
    setSelected(pen.id);
    editor.hidden = false;
    editor.replaceChildren();
    const row = element(editor, "div", "name-row");
    const name = element(row, "input", "name");
    name.type = "text";
    name.maxLength = 60;
    name.value = pen.name;
    name.placeholder = "Pen name";
    label(name, "Pen name");
    const order = s.pens.findIndex((item) => item.id === pen.id);
    for (const dir of [-1, 1] as const) {
      const earlier = dir === -1;
      const arrow = button(
        row,
        "icon",
        earlier ? "Move pen earlier" : "Move pen later",
        () => {
          if (!movePen(s, pen.id, dir)) return;
          persist();
          drawGrid();
          edit(pen, false, dirty);
          const next = grid.querySelector<HTMLElement>("[aria-pressed=true]");
          next?.scrollIntoView({ block: "nearest" });
        },
      );
      icon(arrow, earlier ? "earlier" : "later");
      arrow.disabled = isNew || order + dir < 0 || order + dir >= s.pens.length;
    }
    const preview = element(editor, "div", "sample");
    preview.setAttribute("aria-hidden", "true");
    const ink = line(
      preview,
      "0 0 280 44",
      "M14 28 C42 30 56 8 66 12 S62 38 86 29 S130 4 141 14 S128 39 161 27 S201 10 213 21 S244 29 266 17",
      3,
    );
    const colourLine = element(editor, "div", "row");
    element(colourLine, "span", "label", "Colour");
    const colourTools = element(colourLine, "div", "colour-tools");
    const picker = element(colourTools, "input", "picker");
    picker.type = "color";
    picker.value = pen.colour;
    label(picker, "Choose colour");
    const colour = element(colourTools, "input", "hex");
    colour.type = "text";
    colour.value = pen.colour.toUpperCase();
    colour.spellcheck = false;
    colour.autocapitalize = "characters";
    colour.setAttribute("autocorrect", "off");
    colour.maxLength = 7;
    colour.autocomplete = "off";
    colour.placeholder = "#RRGGBB";
    label(colour, "Hex colour");
    const widthLine = element(editor, "div", "row");
    element(widthLine, "span", "label", "Stroke width");
    const widthText = element(widthLine, "span", "value");
    const choices = element(editor, "div", "widths");
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-label", "Stroke width");
    const widths = widthKeys.map((width) => {
      const b = button(choices, "width", widthNames[width], () => {
        pen.width = width;
        change();
      });
      line(b, "0 0 38 24", "M7 12H31", weights[width]);
      return b;
    });
    const opacityLine = element(editor, "div", "row");
    element(opacityLine, "span", "label", "Opacity");
    const pct = element(opacityLine, "span", "value");
    const opacity = element(editor, "input", "opacity");
    opacity.type = "range";
    opacity.min = "0";
    opacity.max = "100";
    opacity.step = "1";
    opacity.value = String(pen.opacity);
    label(opacity, "Stroke opacity");
    const pressure = button(editor, "pressure", "Pressure sensitivity", () => {
      pen.pressure = !pen.pressure;
      change();
    });
    pressure.setAttribute("role", "switch");
    element(pressure, "span", "label", "Pressure sensitivity");
    element(pressure, "span", "switch");
    const footer = element(editor, "footer", "footer");
    const remove = button(
      footer,
      "remove",
      isNew ? "Discard new preset" : "Delete preset",
      () => {
        if (!isNew && !pendingDelete) {
          pendingDelete = true;
          remove.textContent = "Confirm delete";
          label(remove, "Confirm delete");
          return;
        }
        if (!isNew && deletePen(s, pen.id)) persist();
        draft = undefined;
        dirty = false;
        editor.hidden = true;
        editor.replaceChildren();
        currentId = activePenId(api, s.pens);
        drawGrid();
        layout();
      },
    );
    remove.disabled = !isNew && s.pens.length <= 1;
    const save = button(footer, "save", "Save preset", () => {
      if (!valid()) return;
      pen.name = name.value.trim();
      if (!savePen(s, { ...pen })) return;
      persist();
      applyPen(api, pen);
      dirty = false;
      pendingDelete = false;
      currentId = pen.id;
      drawGrid();
      edit({ ...pen }, false);
      grid
        .querySelector<HTMLElement>("[aria-pressed=true]")
        ?.scrollIntoView({ block: "nearest" });
    });
    const valid = () => !!name.value.trim() && hex.test(colour.value);
    const refresh = () => {
      preview.classList.toggle("ecg-dark-paper", isBright(pen.colour));
      ink.setAttribute("stroke-width", String(weights[pen.width]));
      ink.setAttribute("opacity", String(pen.opacity / 100));
      ink.setAttribute("stroke", pen.colour);
      widthText.textContent = widthNames[pen.width];
      widths.forEach((item, index) =>
        item.setAttribute(
          "aria-pressed",
          String(widthKeys[index] === pen.width),
        ),
      );
      pct.textContent = pen.opacity + "%";
      opacity.setAttribute("aria-valuetext", pct.textContent);
      pressure.setAttribute("aria-checked", String(pen.pressure));
      colour.setAttribute("aria-invalid", String(!hex.test(colour.value)));
      colour.title = hex.test(colour.value) ? "Hex colour" : "Use #RRGGBB";
      name.setAttribute("aria-invalid", String(!name.value.trim()));
      save.disabled = !valid() || !dirty;
      save.textContent = dirty ? "Save preset" : "Saved";
      if (!dirty) icon(save, "check");
      remove.replaceChildren();
      if (!isNew) icon(remove, "trash");
      remove.append(isNew ? "Cancel" : "Delete");
      label(remove, isNew ? "Discard new preset" : "Delete preset");
      pendingDelete = false;
    };
    function change(previewInk = true) {
      dirty = true;
      refresh();
      if (previewInk) applyPen(api, pen);
    }

    name.oninput = () => {
      pen.name = name.value;
      change(false);
    };
    colour.oninput = () => {
      if (!hex.test(colour.value)) {
        refresh();
        return;
      }
      pen.colour = colour.value.toLowerCase();
      picker.value = pen.colour;
      change();
    };
    colour.onblur = () => {
      if (hex.test(colour.value)) colour.value = pen.colour.toUpperCase();
    };
    picker.oninput = () => {
      pen.colour = picker.value;
      colour.value = pen.colour.toUpperCase();
      change();
    };
    opacity.oninput = () => {
      pen.opacity = Number(opacity.value);
      change();
    };
    refresh();
    layout();
  }
  const outside = (event: Event) => {
    if (!panel.hidden && !event.composedPath().includes(layer)) close();
  };
  const key = (event: KeyboardEvent) => {
    if (panel.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  };
  layer.addEventListener("keydown", (e) => e.stopPropagation());
  doc.addEventListener("pointerdown", outside, true);
  doc.addEventListener("keydown", key, true);
  return {
    trigger,
    panel,
    sync,
    toggle,
    close,
    destroy: () => {
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("keydown", key, true);
    },
  };
}
