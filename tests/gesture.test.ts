import test from "node:test";
import assert from "node:assert/strict";
import { Detector, limits, type FingerCount } from "../src/gesture";
import { listen } from "../src/input";

const p = { x: 40, y: 20 };
function tap(
  d: Detector,
  t: number,
  n: number,
  { offset = 0, duration = 50, spread = 10, travel = 0, spacing = 2 } = {},
) {
  const point = (i: number) => ({ x: p.x + offset + spacing * i, y: p.y });
  for (let i = 0; i < n; i++)
    d.down(i, point(i), t + (i * spread) / Math.max(1, n - 1));
  for (let i = n - 1; i >= 0; i--) {
    d.move(i, { ...point(i), y: p.y + travel * (i ? 1 : -1) });
    const result = d.up(i, point(i), t + duration);
    if (i > 0) assert.equal(result, undefined, "wait for final release");
    else return result;
  }
}

for (const n of [1, 2, 3]) {
  test(n + "-finger pairs can repeat at the cooldown boundary", () => {
    const d = new Detector(limits);
    assert.deepEqual(
      [0, 100, 150 + limits.cooldown, 360].map((t) => tap(d, t, n)),
      [undefined, n, undefined, n],
    );
    assert.equal(tap(d, 410 + limits.cooldown - 1, n), undefined);
    assert.equal(tap(d, 660, n), undefined);
  });
  test(n + "-finger taps can follow one another very quickly", () => {
    const d = new Detector(limits);
    tap(d, 0, n, { duration: 15 });
    assert.equal(tap(d, 16, n, { duration: 15 }), n);
  });
}
test("a third tap cannot repeat a matched action even without cooldown", () => {
  const d = new Detector({ ...limits, cooldown: 0 });
  assert.deepEqual(
    [0, 60, 120, 180].map((t) => tap(d, t, 2)),
    [undefined, 2, undefined, 2],
  );
});
test("the relaxed limits are inclusive and the gap starts at the last lift", () => {
  const d = new Detector(limits);
  assert.equal(
    tap(d, 0, 3, {
      duration: limits.duration,
      spread: limits.spread,
      travel: limits.movement,
      spacing: 0,
    }),
    undefined,
  );
  assert.equal(
    tap(d, limits.duration + limits.interval, 3, {
      duration: limits.duration,
      spread: limits.spread,
      travel: limits.movement,
      spacing: 0,
    }),
    3,
  );
});
test("peaks are measured after staggered downs and reverse lifts", () => {
  const d = new Detector(limits);
  for (const t of [0, 350]) {
    d.down(1, p, t);
    d.down(2, p, t + 60);
    d.down(3, p, t + 135);
    assert.equal(d.up(1, p, t + 150), undefined);
    assert.equal(d.up(2, p, t + 155), undefined);
    assert.equal(d.up(3, p, t + 235), t === 0 ? undefined : 3);
  }
});
for (const [a, b] of [
  [1, 2],
  [1, 3],
  [2, 1],
  [2, 3],
  [3, 1],
  [3, 2],
]) {
  test(
    "consume mismatched taps " + a + " then " + b + " without fallback",
    () => {
      const d = new Detector(limits);
      tap(d, 0, a);
      assert.equal(tap(d, 100, b), undefined);
      assert.equal(tap(d, 200, b), undefined);
    },
  );
}
test("a four-finger contact invalidates pending taps, then the next pair works", () => {
  const d = new Detector(limits);
  assert.deepEqual(
    [2, 4, 2, 2].map((n, i) => tap(d, 100 * i, n)),
    [undefined, undefined, undefined, 2],
  );
});
for (const [name, options] of Object.entries({
  hold: { duration: limits.duration + 1 },
  staggered: { duration: limits.duration, spread: limits.spread + 1 },
  pinch: { travel: limits.movement + 1 },
  distant: { offset: limits.distance + 1 },
}))
  test("reject " + name, () => {
    const d = new Detector(limits);
    tap(d, 0, 2);
    assert.equal(tap(d, 100, 2, options), undefined);
  });
test("long gaps start the next pair", () => {
  const d = new Detector(limits);
  assert.deepEqual(
    [0, limits.interval + 51, limits.interval + 170].map((t) => tap(d, t, 2)),
    [undefined, undefined, 2],
  );
});
test("replacing one finger mid-tap breaks the pair", () => {
  const d = new Detector(limits);
  tap(d, 0, 2);
  d.down(1, p, 90);
  d.down(2, p, 100);
  d.up(1, p, 105);
  d.down(3, p, 115);
  d.up(2, p, 120);
  assert.equal(d.up(3, p, 130), undefined);
});
test("reports contain both counts, time measurements and outcome", () => {
  const logs: string[] = [];
  const d = new Detector(limits, (m) => logs.push(m));
  tap(d, 0, 2);
  tap(d, 230, 2, { duration: 180, spread: 105 });
  tap(d, 700, 2);
  tap(d, 850, 3);
  assert.match(logs[0], /First tap/);
  assert.match(
    logs[1],
    /Matched.*2 \+ 2 fingers.*50\/180 ms.*10\/105 ms.*gap 180 ms/,
  );
  assert.match(logs[3], /mismatch.*2 \+ 3 fingers/);
});

function fixture(ignorePen = true) {
  const listeners = new Map<string, (e?: unknown) => void>();
  const win = {
    addEventListener(
      key: string,
      fn: (e?: unknown) => void,
      options?: AddEventListenerOptions,
    ) {
      if (key.startsWith("pointer"))
        assert.deepEqual(options, { capture: true, passive: true });
      listeners.set(key, fn);
    },
    removeEventListener(key: string, fn: (e?: unknown) => void) {
      assert.equal(listeners.get(key), fn);
      listeners.delete(key);
    },
  };
  const target = { matches: () => true },
    replacement = { matches: () => true };
  const calls: FingerCount[] = [],
    logs: string[] = [];
  const stop = listen(
    {
      ownerDocument: { ...win, defaultView: win },
      contains: (v: unknown) => v === target || v === replacement,
    } as unknown as HTMLElement,
    { ...limits, ignorePen },
    (n) => calls.push(n),
    (m) => logs.push(m),
  );
  const emit = (
    type: string,
    timeStamp: number,
    pointerId: number,
    extra = {},
  ) =>
    listeners.get("pointer" + type)?.({
      type: "pointer" + type,
      pointerId,
      timeStamp,
      target,
      pointerType: "touch",
      clientX: 40,
      clientY: 20,
      width: 10,
      height: 10,
      ...extra,
    });
  const group = (t: number, n = 2, extra = {}, interrupt = () => {}) => {
    for (let i = 1; i <= n; i++) emit("down", t, i, extra);
    interrupt();
    for (let i = 1; i <= n; i++) emit("up", t + 40, i, extra);
  };
  return { listeners, calls, logs, emit, group, stop, replacement };
}

test("the listener matches once per pair, detaches all handlers and logs only canvas contacts", () => {
  const f = fixture();
  f.group(0, 2, { target: { matches: () => false } });
  f.group(100, 2, { target: { matches: () => true } });
  assert.deepEqual(f.logs, []);
  for (const n of [1, 2, 3]) {
    f.group(n * 300, n);
    f.group(n * 300 + 110, n);
  }
  assert.deepEqual(f.calls, [1, 2, 3]);
  f.stop();
  assert.equal(f.listeners.size, 0);
});
for (const mode of ["pen", "mouse", "unknown"]) {
  test("never count " + mode + " as fingers", () => {
    const f = fixture();
    for (const t of [0, 100]) f.group(t, 1, { pointerType: mode });
    assert.deepEqual(f.calls, []);
    assert.deepEqual(f.logs, []);
  });
}
for (const mode of [
  "palm",
  "cancel",
  "pan",
  "coalesced",
  "pen",
  "mixed",
  "blur",
  "visibilitychange",
  "replacement",
]) {
  test("reject input interrupted by " + mode, () => {
    const f = fixture();
    f.group(0);
    if (mode === "blur" || mode === "visibilitychange")
      f.listeners.get(mode)!();
    f.group(
      125,
      2,
      mode === "replacement" ? { target: f.replacement } : {},
      () => {
        switch (mode) {
          case "palm":
            f.emit("move", 140, 1, { width: 162 });
            break;
          case "cancel":
            f.emit("cancel", 140, 2);
            break;
          case "pan":
            for (const i of [1, 2]) f.emit("move", 140, i, { clientX: 80 });
            break;
          case "coalesced":
            f.emit("move", 140, 1, {
              getCoalescedEvents: () => [{ clientX: 130, clientY: 20 }],
            });
            break;
          case "pen":
            f.emit("down", 140, 9, { pointerType: "pen" });
            break;
          case "mixed":
            f.emit("down", 140, 9, { target: null });
            f.emit("up", 155, 9, { target: null });
            break;
        }
      },
    );
    assert.deepEqual(f.calls, []);
    if (mode === "palm") assert.match(f.logs[1], /Wide contact/);
    if (mode === "cancel") assert.match(f.logs[1], /Pointer cancelled/);
  });
}
test("pen contact blocks until release, and cancelling the pen clears the block", () => {
  const f = fixture();
  f.emit("down", 0, 9, { pointerType: "pen" });
  f.group(20, 1);
  f.group(150, 1);
  assert.deepEqual(f.calls, []);
  assert.match(f.logs[1], /Pen active/);
  f.emit("cancel", 205, 9, { pointerType: "pen" });
  f.group(240, 1);
  f.group(380, 1);
  assert.deepEqual(f.calls, [1]);
});
test("pen filtering can be switched off for deliberate finger input", () => {
  const f = fixture(false);
  f.emit("down", 0, 9, { pointerType: "pen" });
  f.group(20, 2);
  f.group(150, 2);
  assert.deepEqual(f.calls, [2]);
});

for (const when of ["first", "between", "second"]) {
  test("a short canvas pan suppresses single-finger actions: " + when, () => {
    let revision = 0;
    const messages: string[] = [];
    const d = new Detector(
      limits,
      (m) => messages.push(m),
      () => String(revision),
    );
    d.down(1, p, 0);
    if (when === "first") revision++;
    assert.equal(d.up(1, { ...p, x: p.x + 3 }, 40), undefined);
    if (when === "between") revision++;
    d.down(2, p, 120);
    if (when === "second") revision++;
    assert.equal(d.up(2, { ...p, x: p.x + 3 }, 150), undefined);
    assert.ok(messages.some((m) => m.includes("Canvas moved")));
    tap(d, 1000, 1);
    assert.equal(tap(d, 1150, 1), 1);
  });
}
test("one finger can drift slightly without scrolling in the canvas", () => {
  const d = new Detector(limits, undefined, () => "still");
  tap(d, 0, 1, { travel: 4 });
  assert.equal(tap(d, 150, 1, { travel: 3 }), 1);
});

test("negative gaps without actual overlapping contacts are rejected", () => {
  const d = new Detector(limits);
  tap(d, 0, 2);
  assert.equal(tap(d, 48, 2), undefined);
});
