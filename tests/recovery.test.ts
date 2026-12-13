import assert from "node:assert/strict";
import test from "node:test";
import { listen } from "../src/input";
import { presets } from "../src/presets";

const profile = presets.find((p) => p.name === "Extra relaxed")!.values;
const pen = { pointerType: "pen", isPrimary: true };
const palm = { width: 160, height: 134 };
const outside = { target: { matches: () => false } };
async function settle() {
  for (let i = 0; i < 2; i++)
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function fixture() {
  const listeners = new Map<string, EventListener>();
  const win = {
    addEventListener(
      type: string,
      fn: EventListener,
      opts?: AddEventListenerOptions,
    ) {
      assert.ok(!listeners.has(type), "duplicate listener for " + type);
      if (type.includes("pointer") || type.startsWith("touch")) {
        assert.ok(opts?.passive && opts.capture);
      }
      listeners.set(type, fn);
    },
    removeEventListener(type: string, fn: EventListener) {
      assert.equal(listeners.get(type), fn);
      listeners.delete(type);
    },
    setTimeout,
    clearTimeout,
  };
  const target = { matches: () => true };
  const root = {
    ownerDocument: { ...win, defaultView: win },
    contains: (el: unknown) => el === target,
  } as unknown as HTMLElement;
  const calls: number[] = [];
  let clock = 0,
    viewport = 0;
  const detach = listen(
    root,
    { ...profile, ignorePen: true },
    (n) => calls.push(n),
    undefined,
    () => String(viewport),
  );
  function emit(type: string, event = {}) {
    clock += 10;
    listeners.get(type)?.({
      type,
      timeStamp: clock,
      target,
      ...event,
    } as unknown as Event);
    return clock;
  }
  function pointer(type: string, id: number, extra = {}) {
    return emit(type, {
      pointerId: id,
      pointerType: "touch",
      isPrimary: id === 1,
      buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
      clientX: 50 + id,
      clientY: 100,
      width: 9,
      height: 8,
      ...extra,
    });
  }
  function end(type: string, held = false, touchType = "direct") {
    emit(type, {
      touches: held ? [{ touchType: "direct" }] : [],
      changedTouches: [{ identifier: 812, touchType }],
    });
  }
  function tap(count: number, primary = true) {
    for (let i = 1; i <= count; i++)
      pointer("pointerdown", i, { isPrimary: primary && i === 1 });
    for (let i = count; i >= 1; i--)
      pointer("pointerup", i, { isPrimary: primary && i === 1 });
  }
  function pair(count: number, primary = true) {
    tap(count, primary);
    tap(count, primary);
  }
  function stop() {
    detach();
    assert.equal(listeners.size, 0);
  }
  return {
    calls,
    listeners,
    pointer,
    tap,
    pair,
    end,
    stop,
    advance: (ms: number) => {
      clock += ms;
    },
    pan: () => {
      viewport++;
    },
  };
}

for (const type of ["touchend", "touchcancel"]) {
  test(
    type +
      " releases an abandoned touch without completing the interrupted pair",
    async () => {
      const f = fixture();
      for (const extra of [{}, palm, outside]) {
        f.tap(1);
        f.pointer("pointerdown", 7, { ...extra, isPrimary: true });
        f.end(type);
        await settle();
        assert.deepEqual(f.calls, []);
        // Non-primary input ensures the independent touch signal did the recovery.
        f.tap(1, false);
        f.pointer("pointercancel", 7, palm);
        assert.deepEqual(f.calls, []);
        f.tap(1, false);
        assert.deepEqual(f.calls.splice(0), [1]);
        f.advance(profile.cooldown);
      }
      f.stop();
    },
  );
}

test("normal touch boundaries leave completed taps and cooldown intact", async () => {
  const f = fixture();
  f.tap(1);
  f.end("touchend");
  await settle();
  f.tap(1);
  f.end("touchend");
  await settle();
  f.pair(1);
  assert.deepEqual(f.calls, [1]);
  f.stop();
});

test("an early touchend must not discard the following tap or stroke", async () => {
  const f = fixture();
  f.pointer("pointerdown", 1);
  f.end("touchend");
  f.pointer("pointerup", 1);
  f.pointer("pointerdown", 1);
  await settle();
  f.pointer("pointerup", 1);
  assert.deepEqual(f.calls, [1]);
  f.advance(profile.cooldown);
  f.pointer("pointerdown", 8, pen);
  f.end("touchend", false, "stylus");
  f.pointer("pointerup", 8, pen);
  f.pointer("pointerdown", 8, pen);
  await settle();
  f.pair(2);
  assert.deepEqual(f.calls, [1]);
  f.pointer("pointerup", 8, pen);
  f.pair(2);
  assert.deepEqual(f.calls, [1, 2]);
  f.stop();
});

test("a fresh primary pointer recovers both a reused and a new contact ID", () => {
  const f = fixture();
  for (const id of [1, 87]) {
    f.tap(2);
    f.pointer("pointerdown", id, { isPrimary: true });
    f.advance(2000);
    f.tap(2);
    assert.deepEqual(f.calls, []);
    f.tap(2);
    assert.deepEqual(f.calls.splice(0), [2]);
    f.advance(profile.cooldown);
  }
  f.stop();
});

test("losing one contact invalidates the group and keeps the other finger held", () => {
  const f = fixture();
  for (const event of ["lostpointercapture", "pointerout"]) {
    f.tap(2);
    f.pointer("pointerdown", 7, { isPrimary: true });
    f.pointer("pointerdown", 9);
    f.pointer(event, 7, { buttons: 0, pressure: 0 });
    f.pair(1, false);
    f.pointer("pointerup", 9);
    assert.deepEqual(f.calls, []);
    f.pair(2, false);
    assert.deepEqual(f.calls.splice(0), [2]);
    f.advance(profile.cooldown);
  }
  f.stop();
});

test("late events from an earlier use of a pointer ID cannot end its new contact", () => {
  const f = fixture();
  const firstFinger = f.pointer("pointerdown", 1);
  f.advance(2000);
  f.pointer("pointerdown", 1);
  f.pointer("pointercancel", 1, { timeStamp: firstFinger + 20 });
  f.pointer("pointerup", 1);
  f.tap(1);
  assert.deepEqual(f.calls, [1]);
  f.advance(profile.cooldown);
  const firstPen = f.pointer("pointerdown", 8, pen);
  f.advance(120);
  f.pointer("pointerdown", 8, pen);
  f.pointer("pointerup", 8, { ...pen, timeStamp: firstPen + 80 });
  f.pair(2);
  assert.deepEqual(f.calls, [1]);
  f.pointer("pointerup", 8, pen);
  f.pair(2);
  assert.deepEqual(f.calls, [1, 2]);
  f.stop();
});

test("an interrupted stylus stroke can end in a hover, a touch signal or a fresh stroke", async () => {
  const f = fixture();
  for (const event of [
    "pointermove",
    "lostpointercapture",
    "touchend",
    "pointerdown",
  ]) {
    f.pointer("pointerdown", 8, pen);
    f.pair(2);
    if (event === "touchend") {
      f.end(event, false, "stylus");
      await settle();
    } else if (event === "pointerdown") {
      f.pointer(event, 42, pen);
      f.pair(3);
      f.pointer("pointerup", 42, pen);
    } else {
      f.pointer(event, 8, { ...pen, buttons: 0, pressure: 0 });
    }
    assert.deepEqual(f.calls, []);
    f.pair(1);
    assert.deepEqual(f.calls.splice(0), [1]);
    f.advance(profile.cooldown);
  }
  f.stop();
});

test("held palms and writing survive idle gaps and capture transfers", async () => {
  const f = fixture();
  for (const extra of [pen, palm]) {
    f.pointer("pointerdown", 9, { ...extra, isPrimary: true });
    f.advance(12000);
    f.pointer("lostpointercapture", 9, { ...extra, buttons: 1 });
    f.pointer("lostpointercapture", 9, { ...extra, buttons: 0, pressure: 0.5 });
    f.tap(1, extra === pen);
    f.end("touchend", extra === palm);
    await settle();
    for (const n of [1, 2, 3]) f.pair(n, extra === pen);
    f.pointer("pointerup", 9, extra);
    assert.deepEqual(f.calls, []);
    f.pair(3);
    assert.deepEqual(f.calls.splice(0), [3]);
    f.advance(profile.cooldown);
  }
  f.stop();
});

test("resuming mid-stroke blocks taps until a confirmed lift", () => {
  const f = fixture();
  f.pointer("pointerdown", 8, pen);
  f.listeners.get("resume")!(new Event("resume"));
  f.pointer("pointermove", 8, { ...pen, buttons: 1, pressure: 0.4 });
  f.pair(3);
  assert.deepEqual(f.calls, []);
  f.pointer("pointerup", 8, pen);
  f.pair(2);
  assert.deepEqual(f.calls, [2]);
  f.stop();
});

test("a stale touch boundary cannot displace a live palm or Pencil", () => {
  const f = fixture();
  const old = f.pointer("pointerdown", 3, { ...palm, isPrimary: true });
  f.pointer("pointerup", 3);
  f.pointer("pointerdown", 3, { ...palm, isPrimary: true });
  f.listeners.get("touchend")!({
    type: "touchend",
    timeStamp: old,
    touches: [],
    changedTouches: [],
  } as unknown as TouchEvent);
  f.pair(2, false);
  assert.deepEqual(f.calls, []);
  f.pointer("pointerup", 3);
  f.pointer("pointerdown", 8, pen);
  f.end("touchend", false, "stylus");
  f.pointer("pointermove", 8, { ...pen, buttons: 1, pressure: 0.2 });
  f.pair(1);
  assert.deepEqual(f.calls, []);
  f.pointer("pointerup", 8, pen);
  f.pair(1);
  assert.deepEqual(f.calls, [1]);
  f.stop();
});

test("10,000 mixed handwriting sequences recover without extra actions or listeners", () => {
  const f = fixture(),
    handlers = f.listeners.size;
  for (let i = 0; i < 10000; i++) {
    const count = (i % 3) + 1;
    f.pointer("pointerdown", 8, pen);
    f.pointer("pointermove", 8, { ...pen, clientX: 160 });
    f.pointer("pointerdown", 9, { ...palm, isPrimary: true });
    f.pointer("pointerup", 9, palm);
    if (i % 2) f.pointer("pointerup", 8, pen);
    else f.pointer("pointermove", 8, { ...pen, buttons: 0, pressure: 0 });
    switch (i % 4) {
      case 0:
        f.pointer("pointerdown", 1);
        f.pan();
        f.pointer("pointerup", 1, { clientX: 53 });
        break;
      case 1:
        f.pointer("pointerdown", 1);
        f.pointer("pointerdown", 2);
        f.pointer("pointermove", 2, { clientX: 142 });
        f.pointer("pointerup", 2);
        f.pointer("pointerup", 1);
        break;
      case 2:
        f.pointer("pointerdown", 1, outside);
        f.advance(3000);
        break;
      case 3:
        f.tap(count);
        f.pointer("pointerdown", 1);
        f.pointer("pointercancel", 1);
        break;
    }
    f.tap(count);
    assert.equal(f.calls.length, i, "unexpected action at iteration " + i);
    f.tap(count);
    assert.equal(
      f.calls.length,
      i + 1,
      "missing or repeated action at iteration " + i,
    );
    assert.equal(f.calls[i], count);
    f.advance(profile.cooldown);
  }
  assert.equal(f.listeners.size, handlers);
  f.stop();
});
