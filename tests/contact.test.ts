import assert from "node:assert/strict";
import test from "node:test";
import { load, snapshot } from "../src/config";
import { limits } from "../src/gesture";
import { listen } from "../src/input";
import { applyPreset, matchingPreset, presets } from "../src/presets";

function fixture(maxContact?: number) {
  const listeners = new Map<string, (e: object) => void>();
  const win = {
    addEventListener(type: string, fn: (e: object) => void) {
      listeners.set(type, fn);
    },
    removeEventListener(type: string) {
      listeners.delete(type);
    },
  };
  const target = { matches: () => true };
  const root = {
    ownerDocument: { ...win, defaultView: win },
    contains: (el: unknown) => el === target,
  } as unknown as HTMLElement;
  const actions: number[] = [],
    reports: string[] = [];
  let time = 0,
    viewport = 0;
  const config = { ...limits, ignorePen: true, maxContact };
  const stop = listen(
    root,
    config,
    (n) => actions.push(n),
    (message) => reports.push(message),
    () => String(viewport),
  );
  const point = { clientX: 8123, clientY: 9045 };
  function emit(type: string, pointerId: number, extra = {}) {
    listeners.get(type)!({
      type,
      target,
      pointerId,
      pointerType: "touch",
      isPrimary: pointerId === 1,
      timeStamp: (time += 10),
      width: 58,
      height: 84,
      ...point,
      ...extra,
    });
  }
  function tap(count: number, size = 105, during?: () => void) {
    for (let i = 1; i <= count; i++)
      emit("pointerdown", i, { width: size, height: size });
    during?.();
    for (let i = count; i >= 1; i--)
      emit("pointerup", i, { width: size, height: size });
  }
  return { actions, reports, emit, tap, stop, point, pan: () => viewport++ };
}

test("contact size is clamped, rounded and retained independently of timing", () => {
  for (const value of [undefined, null, "64", NaN, Infinity])
    assert.equal(load({ maxContact: value }).maxContact, 120);
  assert.equal(load({ maxContact: -1 }).maxContact, 32);
  assert.equal(load({ maxContact: 312 }).maxContact, 240);
  const settings = load({ maxContact: 97.5 });
  for (const preset of presets) {
    assert.ok(applyPreset(settings, preset.name));
    const saved = load(snapshot(settings));
    assert.equal(saved.maxContact, 98);
    assert.equal(matchingPreset(saved)?.name, preset.name);
  }
});

test("one, two and three fingers can tap up to and including the default 120 px", () => {
  for (const count of [1, 2, 3]) {
    for (const size of [58, 84, 105, 120]) {
      const f = fixture();
      f.tap(count, size);
      f.tap(count, size);
      assert.deepEqual(f.actions, [count]);
      f.stop();
    }
  }
});

test("a single wide sample rejects the whole pair, then the next pair works", () => {
  for (const phase of ["down", "move", "coalesced", "up"]) {
    for (const axis of ["width", "height"]) {
      const f = fixture();
      const wide = { width: 84, height: 58, [axis]: 121 };
      f.tap(3);
      for (const id of [1, 2, 3])
        f.emit("pointerdown", id, phase === "down" && id === 2 ? wide : {});
      if (phase === "move") f.emit("pointermove", 2, wide);
      if (phase === "coalesced")
        f.emit("pointermove", 2, {
          getCoalescedEvents: () => [{ ...f.point, ...wide }],
        });
      for (const id of [3, 2, 1])
        f.emit("pointerup", id, phase === "up" && id === 1 ? wide : {});
      assert.deepEqual(f.actions, [], phase + " " + axis);
      const message = f.reports.at(-1)!;
      assert.match(message, /Wide contact/);
      assert.match(message, /\b121\b/);
      assert.match(message, /\b120\b/);
      assert.doesNotMatch(message, /8123|9045/);
      f.tap(3);
      f.tap(3);
      assert.deepEqual(f.actions, [3]);
      f.stop();
    }
  }
});

test("custom limits replace the default for both smaller and larger contacts", () => {
  for (const limit of [32, 48, 184, 240]) {
    const f = fixture(limit);
    f.tap(2, limit);
    f.tap(2, limit + 1);
    assert.deepEqual(f.actions, []);
    f.tap(2, limit);
    f.tap(2, limit);
    assert.deepEqual(f.actions, [2]);
    f.stop();
  }
});

test("practice measures the largest sample in a tap without revealing coordinates", () => {
  const f = fixture(163);
  f.tap(2, 63, () =>
    f.emit("pointermove", 1, {
      getCoalescedEvents: () => [
        { ...f.point, width: 64, height: 149 },
        { ...f.point, width: 106, height: 72 },
      ],
    }),
  );
  const report = f.reports.at(-1)!;
  assert.match(report, /\b149\b/);
  assert.match(report, /\b163\b/);
  assert.doesNotMatch(report, /8123|9045/);
  f.stop();
});

test("a fractional excess on the trailing finger belongs to the first tap", () => {
  const f = fixture();
  f.emit("pointerdown", 1);
  f.emit("pointerdown", 2);
  f.emit("pointerup", 1);
  f.emit("pointerdown", 3);
  f.emit("pointerdown", 4);
  f.emit("pointerup", 2, { height: 120.25 });
  f.emit("pointerup", 3);
  f.emit("pointerup", 4);
  assert.deepEqual(f.actions, []);
  assert.match(f.reports.at(-1)!, /Wide contact.*121\/84 px.*120 px/);
  f.stop();
});

test("larger contact tolerance leaves Pencil, pan and movement checks in place", () => {
  const f = fixture(240);
  const pen = { pointerType: "pen", buttons: 1, pressure: 0.65 };
  f.emit("pointermove", 8, pen);
  f.tap(2, 168);
  f.tap(2, 168);
  assert.match(f.reports.at(-1)!, /Pen active/);
  f.emit("pointerup", 8, { ...pen, buttons: 0, pressure: 0 });
  f.tap(1, 168);
  f.tap(1, 168, f.pan);
  assert.match(f.reports.at(-1)!, /Canvas moved/);
  f.tap(2, 168);
  f.tap(2, 168, () =>
    f.emit("pointermove", 2, {
      clientX: f.point.clientX + limits.movement + 1,
    }),
  );
  assert.match(f.reports.at(-1)!, /Movement exceeded/);
  assert.deepEqual(f.actions, []);
  f.tap(2, 168);
  f.tap(2, 168);
  assert.deepEqual(f.actions, [2]);
  f.stop();
});
