import test from "node:test";
import assert from "node:assert/strict";
import { actions, bindings, execute, type Action } from "../src/actions";
import { defaults, load, isLegacy, snapshot } from "../src/config";
import { drawing, type Engine, type Tool } from "../src/integration";
import { limits } from "../src/gesture";

const legacy = {
  interval: 307,
  duration: 185,
  movement: 12,
  spread: 85,
  cooldown: 400,
  ignorePen: true,
  two: "colour",
  three: "undo",
  primary: "#1E1E1E",
  secondary: "#012F7B",
  enabled: true,
  feedback: true,
  debug: false,
};
test("upgrade v1 once, retaining bindings, palette and toggles", () => {
  assert.equal(isLegacy(legacy), true);
  const s = load(legacy);
  assert.deepEqual(s, { ...defaults, feedback: true });
  assert.deepEqual(limits, {
    interval: 650,
    duration: 360,
    movement: 22,
    spread: 220,
    cooldown: 40,
    overlap: 40,
    distance: 88,
  });
  assert.equal(s.one, "eraser");
  assert.equal(s.two, "nextPen");
  assert.equal(s.three, "undo");
  assert.deepEqual(s.palette, ["#1e1e1e", "#012f7b"]);
  const other = load({
    ...legacy,
    two: "undo",
    three: "off",
    primary: "#DF4444",
    secondary: "#000001",
    enabled: false,
  });
  assert.deepEqual(
    [other.two, other.three, other.enabled],
    ["undo", "off", false],
  );
  assert.deepEqual(other.palette, ["#df4444", "#000001"]);
  s.interval = 270;
  s.palette.push("#111111");
  s.palette.reverse();
  s.practice = true;
  const saved = snapshot(s);
  assert.equal(isLegacy(saved), false);
  assert.equal(saved.primary, s.palette[0]);
  assert.equal(saved.secondary, s.palette[1]);
  assert.deepEqual(load(JSON.parse(JSON.stringify(saved))), s);
  s.palette[0] = "#abcdef";
  assert.equal(saved.palette[0], "#111111");
  assert.deepEqual(load(null).palette, ["#1e1e1e", "#012f7b"]);
});

test("bad settings recover to usable independent defaults", () => {
  const s = load({
    palette: ["#AABBCC", "#aabbcc", "red", true, 23, null],
    two: "constructor",
    three: "__proto__",
    one: null,
    interval: Infinity,
    movement: -200,
    spread: 999,
  });
  assert.equal(s.palette.length, 2);
  assert.equal(s.palette[0], "#aabbcc");
  assert.notEqual(s.palette[0], s.palette[1]);
  assert.deepEqual([s.one, s.two, s.three], ["eraser", "nextPen", "undo"]);
  assert.deepEqual([s.interval, s.movement, s.spread], [650, 2, 400]);
  assert.deepEqual(load({ palette: [] }), defaults);
  assert.deepEqual(
    load({ primary: "#1E1E1E", secondary: "#1e1e1e" }).palette,
    defaults.palette,
  );
  s.palette.pop();
  assert.equal(defaults.palette.length, 2);
});
test("all actions persist separately for each finger count", () => {
  for (const key of Object.values(bindings)) {
    for (const action of Object.keys(actions)) {
      assert.deepEqual(load({ ...defaults, [key]: action }), {
        ...defaults,
        [key]: action,
      });
    }
  }
});

function fixture() {
  const state = {
    activeTool: { type: "freedraw", locked: true } as Tool,
    penMode: true,
    currentItemStrokeColor: "#1E1E1E",
    selectedElementIds: { a: true },
    currentItemOpacity: 40,
    currentItemStrokeWidth: 5,
    editingTextElement: null as unknown,
    viewModeEnabled: false,
  };
  const calls: string[] = [];
  const api: Engine = {
    getAppState: () => state,
    history: { undo: () => calls.push("undo"), redo: () => calls.push("redo") },
    updateScene(change) {
      assert.deepEqual(Object.keys(change).sort(), [
        "appState",
        "captureUpdate",
      ]);
      assert.equal(change.captureUpdate, "NEVER");
      assert.deepEqual(Object.keys(change.appState), [
        "currentItemStrokeColor",
      ]);
      Object.assign(state, change.appState);
      calls.push(state.currentItemStrokeColor);
    },
    setActiveTool(tool) {
      state.activeTool = tool;
      calls.push(tool.type);
    },
  };
  return { api, calls, state };
}

test("next, previous and first follow the native swatch without touching selected elements or history", () => {
  const { api, calls, state } = fixture();
  const initial = structuredClone(state);
  const s = load({
    palette: ["#1e1e1e", "#012f7b", "#e03131", "#2f9e44", "#9c36b5"],
  });
  const run = (action: Action) =>
    assert.equal(execute(api, 2, { ...s, two: action }), true);
  for (let i = 0; i < s.palette.length; i++) run("colour");
  assert.deepEqual(calls, [...s.palette.slice(1), s.palette[0]]);
  run("previous");
  assert.equal(state.currentItemStrokeColor, s.palette.at(-1));
  state.currentItemStrokeColor = "#2F9E44";
  run("previous");
  assert.equal(state.currentItemStrokeColor, s.palette[2]);
  run("first");
  assert.equal(state.currentItemStrokeColor, s.palette[0]);
  state.currentItemStrokeColor = "#555555";
  run("colour");
  assert.equal(state.currentItemStrokeColor, s.palette[0]);
  state.currentItemStrokeColor = "#123456";
  run("previous");
  assert.equal(state.currentItemStrokeColor, s.palette[0]);
  assert.deepEqual(state, { ...initial, currentItemStrokeColor: s.palette[0] });
});
test("long palettes retain every colour in order", () => {
  const palette = Array.from(
    { length: 512 },
    (_, i) => "#" + i.toString(16).padStart(6, "0"),
  );
  assert.deepEqual(load({ palette }).palette, palette);
});

test("pen lock and tool return are scoped to each drawing", () => {
  const a = fixture(),
    b = fixture();
  const initial = structuredClone(a.state);
  assert.equal(execute(a.api, 1, defaults), true);
  assert.deepEqual(a.state.activeTool, { type: "eraser" });
  b.state.activeTool = { type: "eraser" };
  execute(b.api, 1, defaults);
  assert.deepEqual(b.state.activeTool, { type: "freedraw" });
  execute(a.api, 1, defaults);
  assert.deepEqual(a.state, initial);
  assert.deepEqual(a.calls, ["eraser", "freedraw"]);
  const other = { ...defaults, two: "eraser" as const };
  a.state.activeTool = { type: "custom", customType: "example", locked: false };
  const old = { ...a.state.activeTool };
  execute(a.api, 2, other);
  execute(a.api, 2, other);
  assert.deepEqual(a.state.activeTool, old);
});

test("one finger is restricted to pen-mode handwriting regardless of binding", () => {
  const { api, state, calls } = fixture();
  const s = load({ one: "undo" });
  for (const type of [
    "text",
    "selection",
    "autoshape",
    "hand",
    "image",
    "lasso",
  ]) {
    state.activeTool = { type };
    assert.equal(execute(api, 1, s), false);
  }
  for (const type of ["freedraw", "eraser"]) {
    state.activeTool = { type };
    state.penMode = false;
    assert.equal(execute(api, 1, s), false);
    state.penMode = true;
    assert.equal(execute(api, 1, s), true);
  }
  assert.deepEqual(calls, ["undo", "undo"]);
});

test("dispatch calls the native history exactly once, no shortcut fallback", () => {
  const { api, calls } = fixture();
  execute(api, 3, defaults);
  execute(api, 2, load({ two: "redo" }));
  assert.deepEqual(calls, ["undo", "redo"]);
  assert.equal(execute({ ...api, history: undefined }, 3, defaults), false);
  assert.equal(execute(undefined, 2, defaults), false);
  assert.equal(
    execute({ ...api, setActiveTool: undefined }, 1, defaults),
    false,
  );
  assert.equal(execute({ ...api, updateScene: undefined }, 2, defaults), false);
});

test("practice, disabled, editing and view-only states cannot run actions", () => {
  const { api, state, calls } = fixture();
  for (const fingers of [1, 2, 3] as const) {
    assert.equal(execute(api, fingers, { ...defaults, practice: true }), false);
    assert.equal(execute(api, fingers, { ...defaults, enabled: false }), false);
    assert.equal(
      execute(api, fingers, load({ [bindings[fingers]]: "off" })),
      false,
    );
    state.editingTextElement = {};
    assert.equal(execute(api, fingers, defaults), false);
    state.editingTextElement = null;
    state.viewModeEnabled = true;
    assert.equal(execute(api, fingers, defaults), false);
    state.viewModeEnabled = false;
  }
  assert.deepEqual(calls, []);
});
test("ignore non-drawing leaves", () =>
  assert.equal(
    drawing({ activeLeaf: { view: { getViewType: () => "markdown" } } } as any),
    undefined,
  ));
