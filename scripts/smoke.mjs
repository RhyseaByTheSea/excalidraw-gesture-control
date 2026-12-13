// Load the actual CommonJS bundle against a small in-memory Obsidian host.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const diagnostics = [];
const listeners = new Map(),
  events = new Map(),
  notices = new Set(),
  scrollHandlers = new Set(),
  calls = [];
const win = {
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  addEventListener(k, f) {
    assert(!listeners.has(k), "duplicate listener " + k);
    listeners.set(k, f);
  },
  removeEventListener(k, f) {
    assert.equal(listeners.get(k), f);
    listeners.delete(k);
  },
};
const target = {
  matches: (selector) => selector === "canvas.excalidraw__canvas.interactive",
};
const view = () => {
  const state = {
    activeTool: { type: "freedraw", locked: true },
    penMode: true,
    scrollX: 0,
    scrollY: 0,
    zoom: { value: 1 },
    currentItemStrokeColor: "#1e1e1e",
    currentItemStrokeWidthKey: "thin",
    currentItemOpacity: 60,
    currentItemStrokeVariability: "variable",
  };
  return {
    getViewType: () => "excalidraw",
    containerEl: {
      ownerDocument: { ...win, defaultView: win },
      contains: (x) => x === target,
      querySelector: () => null,
      addEventListener() {},
      removeEventListener() {},
    },
    excalidrawAPI: {
      getAppState: () => state,
      onScrollChange(fn) {
        assert.equal(scrollHandlers.size, 0);
        scrollHandlers.add(fn);
        return () => {
          assert.ok(scrollHandlers.delete(fn));
        };
      },
      history: {
        undo: () => calls.push("undo"),
        redo: () => calls.push("redo"),
      },
      updateScene({ appState, captureUpdate }) {
        assert.equal(captureUpdate, "NEVER");
        calls.push(appState.currentItemStrokeColor);
        Object.assign(state, appState);
      },
      setActiveTool(tool) {
        calls.push(tool.type);
        state.activeTool = tool;
      },
    },
  };
};
const workspace = {
  activeLeaf: { view: view() },
  onLayoutReady: (f) => f(),
  on(key, f) {
    events.set(key, f);
    return key;
  },
};

let saved = {
  two: "colour",
  three: "undo",
  interval: 307,
  primary: "#1e1e1e",
  secondary: "#012f7b",
  cooldown: 400,
};
let saves = 0;
class Plugin {
  app = { workspace };
  cleanup = [];
  register(f) {
    this.cleanup.push(f);
  }
  registerEvent(key) {
    this.register(() => events.delete(key));
  }
  addCommand(command) {
    assert.equal(this.command, undefined);
    assert.equal(command.id, "reset-gesture-detection");
    assert.equal(command.name, "Reset gesture detection");
    this.command = command;
  }
  addSettingTab(tab) {
    this.tab = tab;
  }
  async loadData() {
    return structuredClone(saved);
  }
  async saveData(v) {
    saved = structuredClone(v);
    saves++;
  }
  unload() {
    this.cleanup.forEach((f) => f());
    assert.equal(listeners.size, 0);
    assert.equal(scrollHandlers.size, 0);
    assert.equal(events.size, 0);
    assert.equal(notices.size, 0);
  }
}
class Notice {
  constructor(message) {
    this.message = message;
    notices.add(this);
  }
  hide() {
    notices.delete(this);
  }
}
const module = { exports: {} };
vm.runInNewContext(readFileSync("main.js", "utf8"), {
  module,
  console: { debug: (...parts) => diagnostics.push(parts.join(" ")) },
  require(name) {
    assert.equal(name, "obsidian");
    return { Plugin, PluginSettingTab: class {}, Notice };
  },
  setTimeout,
  clearTimeout,
});
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));
let plugin = new module.exports.default();
await plugin.onload();
await tick();
const activeListeners = listeners.size;
assert.equal(plugin.command.checkCallback(true), true);
assert.equal(saves, 1);
assert.equal(saved.interval, 650);
assert.deepEqual(saved.palette, ["#1e1e1e", "#012f7b"]);
assert.equal(saved.one, "eraser");

function tap(t, n, pointerType = "touch") {
  for (const type of ["pointerdown", "pointerup"])
    for (let i = 1; i <= n; i++) {
      listeners.get(type)({
        type,
        pointerId: i,
        target,
        pointerType,
        clientX: 40 + i,
        clientY: 30,
        width: 8,
        height: 10,
        timeStamp: type === "pointerdown" ? t + i * 5 : t + 60,
      });
    }
}
function pair(t, n, pointerType) {
  tap(t, n, pointerType);
  tap(t + 125, n, pointerType);
}
tap(0, 3);
for (let i = 0; i < 10; i++) {
  workspace.activeLeaf.view = view();
  events.get("active-leaf-change")();
  events.get("file-open")();
}
tap(100, 3);
await tick();
assert.deepEqual(calls, []);
tap(250, 3);
await tick();
assert.deepEqual(calls, ["undo"]);
pair(600, 1, "pen");
pair(1000, 1);
await tick();
pair(1400, 1);
await tick();
pair(1800, 2);
await tick();
assert.deepEqual(calls, ["undo", "eraser", "freedraw", "#012f7b"]);
const engine = workspace.activeLeaf.view.excalidrawAPI;
assert.equal(engine.getAppState().activeTool.locked, true);
engine.getAppState().penMode = false;
pair(2200, 1);
await tick();
assert.equal(calls.length, 4);
engine.getAppState().penMode = true;

tap(2600, 1);
engine.getAppState().scrollX += 2;
tap(2720, 1);
await tick();
assert.equal(
  calls.length,
  4,
  "even a tiny viewport shift should prevent a one-finger action",
);
pair(3050, 1);
assert.equal(scrollHandlers.size, 1);
for (const cb of scrollHandlers) cb();
await tick();
assert.equal(
  calls.length,
  4,
  "a final pan update on pointer-up should cancel eraser dispatch",
);
plugin.options.practice = true;
plugin.changed();
for (const n of [1, 2, 3]) {
  pair(3000 + n * 500, n);
  await tick();
  assert.equal(notices.size, 1);
  const msg = [...notices][0].message;
  assert.ok(
    msg.includes("Practice") &&
      msg.includes("Matched") &&
      msg.includes(n + " + " + n) &&
      msg.includes("gap"),
  );
}
tap(5100, 2);
tap(5300, 3);
assert.match([...notices][0].message, /mismatch/);
tap(5400, 1);
for (const cb of scrollHandlers) cb();
tap(5600, 1);
assert.match([...notices][0].message, /Canvas moved/);
assert.equal(calls.length, 4);

plugin.options.practice = false;
plugin.options.two = "redo";
assert.equal(saved.two, "nextPen");
assert.deepEqual(
  saved.pens.map((p) => [p.colour, p.width, p.opacity, p.pressure]),
  [
    ["#1e1e1e", "thin", 60, true],
    ["#012f7b", "thin", 60, true],
  ],
);
plugin.options.pens.push({
  ...plugin.options.pens[0],
  id: "extra",
  name: "Third",
  colour: "#456789",
});
plugin.options.position = { x: 0.1, y: 0.9 };
plugin.options.interval = 410;
plugin.changed();
assert.equal(notices.size, 0);
pair(5900, 3);
plugin.options.enabled = false;
plugin.changed();
await tick();
assert.equal(calls.length, 4, "pending action should be cancelled");
assert.equal(saved.enabled, false);
assert.equal(plugin.command.checkCallback(true), false);
assert.equal(listeners.size, 0);
plugin.options.enabled = true;
plugin.changed();
await tick();
assert.equal(listeners.size, activeListeners);
plugin.unload();
const beforeReload = saves;
plugin = new module.exports.default();
await plugin.onload();
await tick();
assert.equal(saves, beforeReload, "migration must run only once");
assert.equal(plugin.options.interval, 410);
assert.equal(plugin.options.palette[2], "#456789");
assert.equal(plugin.options.pens[2].name, "Third");
assert.equal(plugin.options.position.y, 0.9);
pair(7300, 2);
await tick();
assert.deepEqual(calls, ["undo", "eraser", "freedraw", "#012f7b", "redo"]);
pair(8000, 3);
workspace.activeLeaf.view = { getViewType: () => "markdown" };
events.get("active-leaf-change")();
await tick();
assert.equal(calls.length, 5);
assert.equal(plugin.command.checkCallback(true), false);
assert.equal(listeners.size, 0);
plugin.unload();
console.log(
  "Bundle smoke passed: upgrade, routing, practice, restart, view switches and teardown",
);

// Start with a saved 0.2.1 Fast profile and dispatch two immediate pairs.
// All four taps finish before the next event-loop turn. No interval timer.
workspace.activeLeaf.view = view();
saved = {
  schemaVersion: 2,
  interval: 300,
  duration: 200,
  spread: 100,
  movement: 14,
  cooldown: 70,
  two: "undo",
};
plugin = new module.exports.default();
await plugin.onload();
await tick();
assert.equal(saved.interval, 500);
assert.equal(saved.cooldown, 0);
assert.equal(saved.overlap, 50);
const initialCount = calls.length;
for (const t of [0, 60, 120, 180]) tap(t, 2);
await tick();
assert.deepEqual(calls.slice(initialCount), ["undo", "undo"]);
plugin.unload();
console.log(
  "Fast bundle passed: zero cooldown and two consecutive double taps",
);

// Upgrade an existing schema-4 configuration. Reset must never rewrite settings,
// close the drawing or allow an already-queued action to escape.
workspace.activeLeaf.view = view();
saved = {
  ...saved,
  one: "nextPen",
  two: "eraser",
  three: "undo",
  interval: 900,
  duration: 480,
  spread: 300,
  movement: 26,
  distance: 120,
  overlap: 80,
  cooldown: 60,
  feedback: true,
  position: { x: 0.3, y: 0.7 },
};
const original = structuredClone(saved),
  beforeReset = saves,
  offset = calls.length;
plugin = new module.exports.default();
await plugin.onload();
await tick();
const reset = plugin.command.checkCallback;
const viewport = workspace.activeLeaf.view.excalidrawAPI.getAppState();
for (let j = 0; j < 100; j++) {
  const start = j * 400;
  tap(start, 1);
  viewport.zoom.value = j % 2 ? 1 : 1.5;
  tap(start + 100, 1);
  tap(start + 200, 1);
  viewport.scrollY += 1;
  tap(start + 300, 1);
}
await tick();
assert.equal(
  calls.length,
  offset,
  "repeated pan and zoom interrupted the pairs",
);
assert.equal(scrollHandlers.size, 1);
assert.equal(reset(false), true);
pair(10, 3);
assert.equal(reset(false), true);
await tick();
assert.equal(calls.length, offset);
assert.match([...notices][0].message, /detection reset/);
const penEvent = (type, timeStamp, buttons) =>
  listeners.get(type)({
    type,
    timeStamp,
    buttons,
    pointerId: 72,
    pointerType: "pen",
    target,
    pressure: buttons ? 0.55 : 0,
  });
penEvent("pointerdown", 300, 1);
pair(400, 1);
pair(800, 2);
pair(1200, 3);
await tick();
assert.equal(calls.length, offset, "held Pencil blocks all three");
for (let i = 0; i < 100; i++) assert.equal(reset(false), true);
assert.equal(listeners.size, activeListeners);
assert.equal(notices.size, 1);
assert.equal(scrollHandlers.size, 0);
tap(1600, 1);
assert.equal(
  reset(true),
  true,
  "checking availability must be side-effect free",
);
tap(1740, 1);
await tick();
pair(2100, 2);
await tick();
pair(2500, 3);
await tick();
assert.deepEqual(calls.slice(offset), ["#012f7b", "eraser", "undo"]);
assert.deepEqual(saved, original);
assert.equal(saves, beforeReset);
assert.deepEqual(diagnostics, []);
assert.equal(plugin.options.interval, 900);
assert.deepEqual(structuredClone(plugin.options.pens), original.pens);
assert.deepEqual(structuredClone(plugin.options.position), original.position);
plugin.options.debug = true;
plugin.changed();
penEvent("pointerdown", 2900, 1);
tap(3000, 1);
penEvent("pointermove", 3200, 0);
pair(3400, 3);
await tick();
assert.ok(
  diagnostics.some((m) => /Blocked.*Pen active.*Fingers 1.*Pencil 1/.test(m)),
);
assert.ok(diagnostics.some((m) => /Recovered.*Pencil.*Pencil 0/.test(m)));
assert.ok(diagnostics.some((m) => /Matched.*3 \+ 3/.test(m)));
assert.ok(diagnostics.some((m) => /dispatched Undo/.test(m)));
assert.equal(notices.size, 1);
workspace.activeLeaf.view.excalidrawAPI.getAppState().viewModeEnabled = true;
pair(3800, 2);
await tick();
assert.ok(diagnostics.some((m) => /Matched.*unavailable/.test(m)));
assert.equal(calls.length, offset + 4);
plugin.unload();
assert.equal(reset(true), false);
console.log(
  "Recovery bundle passed: reset command, pending action cancellation, diagnostics, saved configuration",
);
