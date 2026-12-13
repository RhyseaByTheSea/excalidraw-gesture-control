import assert from "node:assert/strict";
import test from "node:test";
import { execute } from "../src/actions";
import { load, needsUpgrade, snapshot } from "../src/config";
import type { Engine } from "../src/integration";
import {
  activePenId,
  applyPen,
  createPen,
  deletePen,
  initPens,
  movePen,
  readPen,
  savePen,
  widthKeys,
  type PenStyle,
} from "../src/pens";
import { matchingPreset, presets } from "../src/presets";

const ink: PenStyle = {
  colour: "#1e1e1e",
  width: "thin",
  opacity: 60,
  pressure: true,
};
type Update = Parameters<NonNullable<Engine["updateScene"]>>[0];

function fixture() {
  const state: ReturnType<Engine["getAppState"]> & {
    selectedElementIds: Record<string, boolean>;
    resetCustomPen: { currentItemStrokeColor: string } | null;
  } = {
    activeTool: { type: "freedraw", locked: true },
    penMode: true,
    currentItemStrokeColor: "#1E1E1E",
    currentItemStrokeWidthKey: "thin",
    currentItemOpacity: 60,
    currentItemStrokeVariability: "variable",
    selectedElementIds: { stroke: true },
    resetCustomPen: null,
  };
  const changes: Update[] = [];
  const api: Engine = {
    getAppState: () => state,
    updateScene: (change) => {
      changes.push(change);
      Object.assign(state, change.appState);
    },
    history: { undo: () => assert.fail(), redo: () => assert.fail() },
    setActiveTool: () => assert.fail(),
  };
  return { state, api, changes };
}

test("v0.2.2 settings wait for the first drawing and inherit its pen once", () => {
  const choices = {
    interval: 1174,
    duration: 89,
    spread: 343,
    movement: 37,
    distance: 139,
    overlap: 18,
    cooldown: 0,
    feedback: true,
  };
  const old = {
    schemaVersion: 3,
    one: "previous",
    two: "colour",
    three: "first",
    palette: ["#ABCDEF", "#012F7B", "#1E1E1E"],
    ...choices,
  };
  assert.equal(needsUpgrade(old), true);
  const pending = load(old);
  assert.deepEqual(
    [pending.one, pending.two, pending.three],
    ["previousPen", "nextPen", "firstPen"],
  );
  assert.deepEqual(pending.pens, []);
  assert.deepEqual(pending.palette, ["#abcdef", "#012f7b", "#1e1e1e"]);
  assert.equal(needsUpgrade(snapshot(pending)), false);
  const s = load(snapshot(pending));
  assert.deepEqual(s, pending);
  const { state, api, changes } = fixture();
  assert.equal(initPens(s, { ...api, isDestroyed: true }), false);
  assert.equal(initPens(s, api), true);
  const ids = s.pens.map((p) => p.id);
  assert.ok(ids.every(Boolean));
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(
    s.pens,
    pending.palette.map((colour, i) => ({
      ...ink,
      colour,
      name: "Pen " + (i + 1),
      id: ids[i],
    })),
  );
  const saved = snapshot(s);
  state.currentItemOpacity = 0;
  assert.equal(initPens(s, api), false);
  assert.deepEqual(s, load(JSON.parse(JSON.stringify(saved))));
  assert.deepEqual(s, { ...s, ...choices });
  assert.deepEqual(changes, []);
});

test("v0.2.2 preserves each timing preset and non-colour bindings", () => {
  for (const { values, name } of presets) {
    const s = load({
      schemaVersion: 3,
      ...values,
      one: "off",
      two: "redo",
      three: "eraser",
    });
    initPens(s, fixture().api);
    const saved = load(snapshot(s));
    assert.equal(matchingPreset(saved)?.name, name);
    assert.deepEqual(
      [saved.one, saved.two, saved.three],
      ["off", "redo", "eraser"],
    );
  }
});

test("native width keys, opacity endpoints and pressure modes only update future ink", () => {
  assert.deepEqual(widthKeys, [
    "extraThin",
    "thin",
    "medium",
    "bold",
    "extraBold",
  ]);
  const { state, api, changes } = fixture();
  const initial = structuredClone(state);
  for (const width of widthKeys) {
    for (const pressure of [true, false]) {
      for (const opacity of [0, 35, 100]) {
        state.currentItemStrokeWidth = 8;
        const pen = { colour: "#012f7b", width, opacity, pressure };
        assert.equal(applyPen(api, pen), true);
        const appState = {
          currentItemStrokeColor: pen.colour,
          currentItemStrokeWidthKey: width,
          currentItemStrokeWidth: null,
          currentItemOpacity: opacity,
          currentItemStrokeVariability: pressure ? "variable" : "constant",
        };
        assert.deepEqual(changes.splice(0), [
          { appState, captureUpdate: "NEVER" },
        ]);
        assert.deepEqual(state, { ...initial, ...appState });
        assert.deepEqual(readPen(api), pen);
      }
    }
  }
});

test("legacy numeric width and custom pressure are read before clearing their overrides", () => {
  const { state, api, changes } = fixture();
  state.currentItemStrokeColor = "#AbC";
  state.currentStrokeOptions = { constantPressure: true };
  const reset = { currentItemStrokeColor: "#012f7b" };
  state.resetCustomPen = reset;
  for (const [index, value] of [0.25, 0.5, 1, 2, 4].entries()) {
    state.currentItemStrokeWidth = value;
    assert.deepEqual(readPen(api), {
      ...ink,
      colour: "#aabbcc",
      width: widthKeys[index],
      pressure: false,
    });
  }
  assert.equal(applyPen(api, ink), true);
  assert.equal(changes[0].appState.currentStrokeOptions, null);
  assert.equal(state.resetCustomPen, reset);
  assert.deepEqual(readPen(api), ink);
});

test("duplicate colours cycle in order and identical styles remember the chosen ID per drawing", () => {
  const a = fixture(),
    b = fixture();
  const one = createPen(ink, "Notes"),
    two = createPen({ ...ink, width: "bold" }, "Headings");
  const three = createPen({ ...ink, width: "bold" }, "Other heading");
  const four = createPen(
    { ...ink, colour: "#ffff00", opacity: 35, pressure: false },
    "Highlights",
  );
  const s = load({ pens: [one, two, three, four] });
  assert.equal(activePenId(a.api, s.pens), one.id);
  for (const target of [two, three, four, one]) {
    assert.equal(execute(a.api, 2, s), true);
    assert.equal(activePenId(a.api, s.pens), target.id);
  }
  assert.equal(execute(a.api, 2, { ...s, two: "previousPen" }), true);
  assert.equal(activePenId(a.api, s.pens), four.id);
  applyPen(a.api, three);
  b.state.currentItemStrokeWidthKey = "bold";
  assert.equal(activePenId(a.api, s.pens), three.id);
  assert.equal(activePenId(b.api, s.pens), two.id);
  a.state.currentItemStrokeWidthKey = "thin";
  assert.equal(activePenId(a.api, s.pens), one.id);
  a.state.currentItemStrokeColor = "#FFFF00";
  assert.equal(activePenId(a.api, s.pens), four.id);
  a.state.currentItemStrokeColor = "#000000";
  assert.equal(activePenId(a.api, s.pens), undefined);
  assert.equal(execute(a.api, 2, s), true);
  assert.equal(activePenId(a.api, s.pens), one.id);
  applyPen(a.api, four);
  assert.equal(execute(a.api, 2, { ...s, two: "firstPen" }), true);
  assert.equal(activePenId(a.api, s.pens), one.id);
});

test("colour-only gestures skip duplicate colours and leave all other pen properties intact", () => {
  const { state, api, changes } = fixture();
  state.currentItemStrokeWidth = 1.23;
  state.currentStrokeOptions = { constantPressure: true };
  const before = structuredClone(state);
  const s = load({
    schemaVersion: 4,
    pens: [
      createPen(ink, "Notes"),
      createPen({ ...ink, width: "bold" }, "Titles"),
      createPen({ ...ink, colour: "#0099ff", opacity: 100 }, "Blue"),
    ],
    two: "colour",
  });
  assert.equal(execute(api, 2, load(snapshot(s))), true);
  assert.deepEqual(changes, [
    { appState: { currentItemStrokeColor: "#0099ff" }, captureUpdate: "NEVER" },
  ]);
  assert.deepEqual(state, { ...before, currentItemStrokeColor: "#0099ff" });
});

test("save, reorder and deletion preserve order, stable IDs and independent snapshots", () => {
  const { api } = fixture();
  const s = load({ position: { x: 0.2, y: 0.7 } });
  initPens(s, api);
  const [a, b] = s.pens;
  const draft = createPen({ ...ink, width: "extraThin" }, "Titles");
  assert.equal(savePen(s, draft), true);
  draft.name = "  Updated  ";
  assert.equal(s.pens[2].name, "Titles");
  assert.equal(savePen(s, draft), true);
  assert.equal(s.pens[2].name, "Updated");
  assert.equal(movePen(s, a.id, -1), false);
  assert.equal(movePen(s, draft.id, 1), false);
  assert.equal(movePen(s, draft.id, -1), true);
  assert.equal(movePen(s, a.id, 1), true);
  assert.deepEqual(
    s.pens.map((p) => p.id),
    [draft.id, a.id, b.id],
  );
  assert.deepEqual(s.palette, [a.colour, b.colour]);
  const saved = snapshot(s);
  assert.deepEqual(load(saved), s);
  assert.equal(deletePen(s, b.id), true);
  assert.deepEqual(s.palette, [a.colour]);
  assert.equal(deletePen(s, b.id), false);
  assert.equal(deletePen(s, a.id), true);
  assert.equal(deletePen(s, draft.id), false);
  assert.deepEqual(load(snapshot(s)), s);
  s.pens[0].name = "Changed";
  s.position!.x = 1;
  assert.equal(saved.pens[0].name, "Updated");
  assert.equal(saved.pens.length, 3);
  assert.deepEqual(saved.position, { x: 0.2, y: 0.7 });
  assert.deepEqual(saved.palette, [a.colour, b.colour]);
});

test("invalid records are skipped, duplicate IDs repaired and saved position clamped", () => {
  const pen = createPen(ink, "Notes");
  const s = load({
    pens: [
      null,
      { ...pen, colour: "red" },
      { ...pen, pressure: "yes" },
      { ...pen, width: "13" },
      { ...pen, opacity: NaN },
      pen,
      { ...pen, name: " ", opacity: 130 },
      { ...pen, id: undefined, opacity: -1 },
    ],
    position: { x: -5, y: 8 },
  });
  assert.deepEqual(s.position, { x: 0, y: 1 });
  assert.equal(load({ position: { x: Infinity, y: 1 } }).position, undefined);
  assert.equal(s.pens.length, 3);
  assert.equal(s.pens[0].id, pen.id);
  assert.equal(new Set(s.pens.map((p) => p.id)).size, 3);
  assert.equal(s.pens[1].name, "Pen 2");
  assert.equal(s.pens[1].opacity, 100);
  assert.equal(s.pens[2].opacity, 0);
  assert.equal(savePen(s, { ...pen, name: " " }), false);
  assert.equal(savePen(s, { ...pen, colour: "x" }), false);
  assert.deepEqual(load(snapshot(s)), s);
});

test("invalid pen, read-only, editing, destroyed and unsupported APIs do not write", () => {
  const { state, api, changes } = fixture();
  assert.equal(applyPen(api, { ...ink, colour: "#xx" }), false);
  assert.equal(applyPen({ ...api, isDestroyed: true }, ink), false);
  assert.equal(applyPen({ ...api, updateScene: undefined }, ink), false);
  state.viewModeEnabled = true;
  assert.equal(applyPen(api, ink), false);
  state.viewModeEnabled = false;
  state.editingTextElement = {};
  assert.equal(applyPen(api, ink), false);
  assert.deepEqual(changes, []);
});
