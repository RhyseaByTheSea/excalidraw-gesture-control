import vm from "node:vm";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const listeners = new Map(),
  events = new Map(),
  cleanup = [];
const win = {
  addEventListener(k, f) {
    assert(!listeners.has(k));
    listeners.set(k, f);
  },
  removeEventListener(k, f) {
    assert.equal(listeners.get(k), f);
    listeners.delete(k);
  },
  setTimeout,
  clearTimeout,
};
const target = {
  matches: (selector) => selector === "canvas.excalidraw__canvas.interactive",
};
let undos = 0,
  saved;
const view = () => ({
  getViewType: () => "excalidraw",
  containerEl: {
    ownerDocument: { ...win, defaultView: win },
    contains: (x) => x === target,
  },
  excalidrawAPI: {
    getAppState: () => ({}),
    history: {
      undo() {
        undos++;
      },
    },
  },
});
const workspace = {
  activeLeaf: { view: view() },
  onLayoutReady: (f) => f(),
  on: (key, f) => events.set(key, f),
};
class Plugin {
  app = { workspace };
  register(f) {
    cleanup.push(f);
  }
  registerEvent() {}
  addSettingTab() {}
  async loadData() {
    return saved;
  }
  async saveData(v) {
    saved = v;
  }
}
const module = { exports: {} };
vm.runInNewContext(readFileSync("main.js", "utf8"), {
  module,
  require(name) {
    assert.equal(name, "obsidian");
    return { Plugin, PluginSettingTab: class {} };
  },
  setTimeout,
  clearTimeout,
});
const plugin = new module.exports.default();
await plugin.onload();
function tap(t) {
  for (const type of ["pointerdown", "pointerup"])
    for (const pointerId of [1, 2])
      listeners.get(type)({
        type,
        pointerId,
        target,
        pointerType: "touch",
        clientX: 40,
        clientY: 30,
        width: 8,
        height: 10,
        timeStamp: type === "pointerdown" ? t : t + 40,
      });
}
tap(0);
for (let i = 0; i < 10; i++) {
  workspace.activeLeaf.view = view();
  events.get("active-leaf-change")();
  events.get("file-open")();
}
tap(100);
await new Promise((r) => setTimeout(r, 15));
assert.equal(undos, 0);
tap(250);
await new Promise((r) => setTimeout(r, 15));
assert.equal(undos, 1);
plugin.options.enabled = false;
plugin.changed();
await new Promise((r) => setTimeout(r, 10));
assert.equal(saved.enabled, false);
assert.equal(listeners.size, 0);
plugin.options.enabled = true;
plugin.changed();
assert.equal(listeners.size, 6);
cleanup.forEach((f) => f());
assert.equal(listeners.size, 0);
console.log("Bundle smoke test passed");
