import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buttonPoint,
  normalise,
  panelBox,
  placeControls,
  type Position,
} from "../src/position";

const drawing = { left: 120, top: 40, right: 1024, bottom: 768 };

test("the anchor persists as a fraction after rotation, clamped to the drawing", () => {
  const anchor = normalise(drawing, { x: 1800, y: 1300 });
  assert.deepEqual(anchor, { x: 1, y: 1 });
  assert.deepEqual(buttonPoint(drawing, anchor, []), { x: 972, y: 716 });
  assert.deepEqual(
    buttonPoint({ left: 10, top: 20, right: 720, bottom: 1024 }, anchor, []),
    { x: 668, y: 972 },
  );
  assert.deepEqual(normalise(drawing, { x: -5, y: 0 }), { x: 0, y: 0 });
});

test("Palm Guard and native toolbars displace the saved button only while overlapping", () => {
  const start = { x: 0, y: 0 };
  const guard = { left: 120, top: 40, right: 166, bottom: 142 };
  const bar = { left: 120, top: 40, right: 1024, bottom: 84 };
  assert.deepEqual(buttonPoint(drawing, start, [guard]), { x: 174, y: 40 });
  assert.deepEqual(buttonPoint(drawing, start, [bar, guard]), {
    x: 174,
    y: 92,
  });
  assert.deepEqual(buttonPoint(drawing, start, []), { x: 120, y: 40 });
  const nearRight = { left: 935, right: 1024, top: 30, bottom: 240 };
  assert.deepEqual(buttonPoint(drawing, { x: 1, y: 0 }, [nearRight]), {
    x: 875,
    y: 40,
  });
});

test("a full-width menu clears Palm Guard in narrow views", () => {
  const bounds = { left: 0, top: 0, right: 320, bottom: 640 };
  const guard = { left: 10, top: 10, right: 60, bottom: 140 };
  const p = panelBox(bounds, { x: 68, y: 0 }, 510, [guard]);
  assert.deepEqual(p, { x: 0, y: 148, width: 320, maxHeight: 492 });
});

test("panels stay in bounds and avoid the button even in narrow split views", () => {
  for (const width of [270, 340, 440, 740])
    for (const height of [250, 480, 980]) {
      const bounds = {
        left: 16,
        top: 30,
        right: width + 16,
        bottom: height + 30,
      };
      for (const x of [0, 0.5, 1])
        for (const y of [0, 0.5, 1]) {
          const b = buttonPoint(bounds, { x, y }, []);
          const p = panelBox(bounds, b, 525);
          const end = p.y + Math.min(525, p.maxHeight);
          assert.ok(p.x >= bounds.left && p.x + p.width <= bounds.right);
          assert.ok(p.y >= bounds.top && end <= bounds.bottom);
          assert.ok(
            p.x + p.width <= b.x ||
              p.x >= b.x + 52 ||
              end <= b.y ||
              p.y >= b.y + 52,
          );
        }
    }
});

test("tap and drag are distinct for a pen, touch and mouse, and teardown is complete", () => {
  const frames = new Map<number, FrameRequestCallback>();
  const flush = () => {
    for (const [n, fn] of frames) {
      frames.delete(n);
      fn(0);
    }
  };
  let disconnected = 0,
    next = 0;
  class Observer {
    observe() {}
    disconnect() {
      disconnected++;
    }
  }
  const win = Object.assign(new EventTarget(), {
    innerWidth: 1024,
    innerHeight: 768,
    getComputedStyle: () => ({}),
    AbortController,
    ResizeObserver: Observer,
    MutationObserver: Observer,
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      frames.set(++next, fn);
      return next;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  const doc = Object.assign(new EventTarget(), {
    defaultView: win,
    querySelectorAll: () => [],
  });
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => drawing,
    closest: () => null,
    querySelectorAll: () => [],
    ownerDocument: doc,
  });
  const style = { left: "", top: "" };
  const button = Object.assign(new EventTarget(), {
    style,
    setPointerCapture: () => {},
    hasPointerCapture: () => false,
    getBoundingClientRect: () => ({
      left: parseFloat(style.left),
      top: parseFloat(style.top),
    }),
  });
  const saved: Position[] = [];
  let taps = 0;
  const control = placeControls(
    canvas as unknown as HTMLElement,
    button as unknown as HTMLButtonElement,
    { hidden: true } as HTMLElement,
    undefined,
    (p) => saved.push(p),
    () => {
      taps++;
    },
  );
  function emit(
    type: string,
    pointerType: string,
    x = 150,
    y = 60,
    detail = 1,
  ) {
    button.dispatchEvent(
      Object.assign(new Event(type), {
        button: 0,
        pointerId: 8,
        pointerType,
        clientX: x,
        clientY: y,
        detail,
      }),
    );
  }
  for (const type of ["pen", "touch", "mouse"]) {
    emit("pointerdown", type);
    emit("pointerup", type, 151, 62);
    emit("click", type);
  }
  emit("click", "", 0, 0, 0);
  assert.equal(taps, 4);
  assert.equal(saved.length, 0);
  emit("pointerdown", "touch");
  emit("pointermove", "touch", 2000, 2000);
  flush();
  assert.deepEqual(style, { left: "964px", top: "708px" });
  emit("pointercancel", "touch");
  flush();
  assert.deepEqual(style, { left: "128px", top: "48px" });
  assert.equal(saved.length, 0);
  emit("pointerdown", "pen");
  emit("pointermove", "pen", 250, 160);
  emit("pointerup", "pen", 300, 260);
  emit("click", "pen");
  flush();
  assert.equal(taps, 4);
  assert.deepEqual(style, { left: "278px", top: "248px" });
  assert.equal(saved.length, 1);
  control.refresh();
  control.destroy();
  control.refresh();
  assert.equal(frames.size, 0);
  assert.ok(disconnected >= 4);
  emit("pointerdown", "mouse");
  emit("pointerup", "mouse");
  assert.equal(taps, 4);
});
