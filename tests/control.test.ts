import test from "node:test";
import assert from "node:assert/strict";
import { Detector, limits } from "../src/gesture";
import { defaults, load } from "../src/config";
import { listen } from "../src/input";
import { execute } from "../src/actions";
import { drawing, type Engine } from "../src/integration";
function tap(
  d: Detector,
  t: number,
  n = 2,
  offset = 0,
  hold = 50,
  spread = 10,
  travel = 0,
) {
  const p = (i: number) => ({ x: offset + i * 35, y: 20 });
  for (let i = 0; i < n; i++) d.down(i, p(i), t + i * spread);
  let result;
  for (let i = n - 1; i >= 0; i--) {
    d.move(i, { ...p(i), y: 20 + travel * (i ? 1 : -1) });
    result = d.up(i, p(i), t + hold);
  }
  return result;
}
for (const n of [2, 3])
  test(n + " fingers trigger once after release and respect cooldown", () => {
    const d = new Detector(limits);
    assert.deepEqual(
      [0, 150, 230, 340, 650, 850].map((t) => tap(d, t, n)),
      [undefined, n, undefined, undefined, undefined, n],
    );
  });
for (const [name, args] of Object.entries({
  single: [150, 1],
  extra: [150, 4],
  mixed: [150, 3],
  late: [401, 2],
  far: [150, 2, 90],
  hold: [150, 2, 0, 186],
  staggered: [150, 2, 0, 140, 86],
  pinch: [150, 2, 0, 50, 10, 14],
})) {
  test("reject " + name, () => {
    const d = new Detector(limits);
    tap(d, 0);
    assert.equal(tap(d, args[0], ...args.slice(1)), undefined);
  });
}
test("inclusive timing and movement boundaries", () => {
  const d = new Detector(limits);
  tap(d, 0);
  assert.equal(tap(d, 400, 2, 0, 185, 85, 12), 2);
});
test("one finger or a rolling contact breaks the pair", () => {
  const d = new Detector(limits),
    p = { x: 0, y: 0 };
  tap(d, 0);
  tap(d, 70, 1);
  assert.equal(tap(d, 140), undefined);
  d.down(1, p, 220);
  d.down(2, p, 230);
  d.up(1, p, 240);
  d.down(3, p, 250);
  d.up(2, p, 260);
  assert.equal(d.up(3, p, 270), undefined);
});
test("native history and state-only colour round trip", () => {
  let undo = 0,
    redo = 0;
  const state = {
    activeTool: { type: "freedraw" },
    currentItemStrokeColor: defaults.primary,
    selectedElementIds: { a: true },
    opacity: 40,
    width: 5,
  };
  const initial = structuredClone(state);
  const api: Engine = {
    getAppState: () => state,
    history: { undo: () => undo++, redo: () => redo++ },
    updateScene: (change) => {
      assert.deepEqual(Object.keys(change).sort(), [
        "appState",
        "captureUpdate",
      ]);
      assert.equal(change.captureUpdate, "NEVER");
      assert.deepEqual(Object.keys(change.appState), [
        "currentItemStrokeColor",
      ]);
      Object.assign(state, change.appState);
    },
    setActiveTool: (t) => (state.activeTool = t),
  };
  for (const a of ["undo", "redo", "colour"] as const)
    execute(api, a, defaults);
  assert.equal(state.currentItemStrokeColor, defaults.secondary);
  execute(api, "colour", defaults);
  assert.deepEqual(state, initial);
  execute(api, "eraser", defaults);
  assert.equal(state.activeTool.type, "eraser");
  execute(api, "eraser", defaults);
  assert.deepEqual(state, initial);
  assert.deepEqual([undo, redo], [1, 1]);
  assert.equal(execute(undefined, "undo", defaults), false);
  assert.equal(execute(api, "off", defaults), false);
});
test("settings round trip, clamp and recover", () => {
  assert.deepEqual(load(JSON.parse(JSON.stringify(defaults))), defaults);
  assert.deepEqual(
    load({ movement: -1, two: "constructor", primary: "red", debug: true }),
    { ...defaults, movement: 2, debug: true },
  );
});
test("reject other views", () =>
  assert.equal(
    drawing({ activeLeaf: { view: { getViewType: () => "markdown" } } } as any),
    undefined,
  ));
function fixture() {
  const map = new Map<string, Function>();
  const target = { matches: () => true };
  const win = {
    addEventListener: (key: string, f: Function) => map.set(key, f),
    removeEventListener: (key: string, f: Function) => {
      if (map.get(key) === f) map.delete(key);
    },
  };
  let count = 0;
  const stop = listen(
    {
      ownerDocument: { ...win, defaultView: win },
      contains: (v: unknown) => v === target,
    } as any,
    defaults,
    () => count++,
  );
  const emit = (
    type: string,
    timeStamp: number,
    pointerId: number,
    extra = {},
  ) =>
    map.get("pointer" + type)?.({
      type: "pointer" + type,
      timeStamp,
      pointerId,
      target,
      pointerType: "touch",
      clientX: 20,
      clientY: 40,
      width: 10,
      height: 10,
      ...extra,
    });
  const pair = (t: number, extra = {}, interrupt = () => {}) => {
    for (const i of [1, 2]) emit("down", t, i, extra);
    interrupt();
    for (const i of [1, 2]) emit("up", t + 40, i, extra);
  };
  return { pair, emit, map, stop, count: () => count };
}
for (const mode of [
  "pen",
  "palm",
  "outside",
  "pan",
  "cancel",
  "blur",
  "mouse",
  "coalesced",
  "valid",
]) {
  test("input " + mode, () => {
    const f = fixture();
    f.pair(0);
    if (mode === "pen") f.emit("down", 65, 9, { pointerType: "pen" });
    if (mode === "blur") f.map.get("blur")!();
    f.pair(
      125,
      mode === "palm"
        ? { width: 70 }
        : mode === "outside"
          ? { target: { matches: () => false } }
          : mode === "mouse"
            ? { pointerType: "mouse" }
            : {},
      () => {
        if (mode === "pan")
          for (const i of [1, 2]) f.emit("move", 140, i, { clientX: 80 });
        if (mode === "cancel") f.emit("cancel", 140, 2);
        if (mode === "coalesced")
          f.emit("move", 140, 1, {
            getCoalescedEvents: () => [{ clientX: 90, clientY: 40 }],
          });
      },
    );
    assert.equal(f.count(), mode === "valid" ? 1 : 0);
    f.stop();
    assert.equal(f.map.size, 0);
  });
}
