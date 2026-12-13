import assert from "node:assert/strict";
import test from "node:test";
import { Detector, type Limits } from "../src/gesture";
import { presets } from "../src/presets";

const fast = presets.find((p) => p.name === "Fast")!.values;
const balanced = presets.find((p) => p.name === "Balanced")!.values;
const point = (i: number, offset = 0) => ({ x: 100 + 26 * i + offset, y: 100 });

function tap(d: Detector, t: number, count: number, offset = 0) {
  for (let i = 0; i < count; i++) d.down(i, point(i, offset), t + i);
  for (let i = 0; i < count - 1; i++)
    assert.equal(d.up(i, point(i, offset), t + 25), undefined);
  return d.up(count - 1, point(count - 1, offset), t + 25);
}

for (const n of [1, 2, 3]) {
  test(`Fast accepts back-to-back ${n}-finger pairs with zero gap and no cooldown`, () => {
    const d = new Detector(fast);
    assert.deepEqual(
      [0, 25, 50, 75].map((t) => tap(d, t, n)),
      [undefined, n, undefined, n],
    );
  });
}

test("Fast tolerates varying cadence and repositioning, with inclusive limits", () => {
  for (const [gap, offset, expected] of [
    [1, 55, 2],
    [397, 78, 2],
    [500, 90, 2],
    [501, 60, undefined],
    [50, 91, undefined],
  ] as const) {
    const d = new Detector(fast);
    tap(d, 0, 2);
    assert.equal(tap(d, 25 + gap, 2, offset), expected);
  }
});

type Options = { limits?: Limits; drift?: number; secondCount?: number };
// All but the last contact lift, and one new finger lands a little early.
// Keep the old and new pointer IDs distinct to model real touch events.
function roll(
  n: number,
  overlap: number,
  { limits = fast, drift = 0, secondCount = n }: Options = {},
) {
  const d = new Detector(limits);
  for (let i = 0; i < n; i++) d.down(i, point(i), i * 5);
  for (let i = 0; i < n - 1; i++)
    assert.equal(d.up(i, point(i), 50), undefined);
  d.down(10, point(0), 60);
  d.move(n - 1, point(n - 1, drift));
  assert.equal(d.up(n - 1, point(n - 1), 60 + overlap), undefined);
  for (let i = 1; i < secondCount; i++)
    d.down(i + 10, point(i), 60 + overlap + i * 5);
  for (let i = 0; i < secondCount - 1; i++)
    assert.equal(d.up(i + 10, point(i), 150), undefined);
  const match = d.up(secondCount + 9, point(secondCount - 1), 155);
  assert.equal(d.active, false);
  return { match, d };
}

for (const n of [2, 3]) {
  test(`Fast accepts a brief overlap for two complete ${n}-finger taps`, () => {
    assert.equal(roll(n, 5).match, n);
    assert.equal(roll(n, 50).match, n);
    assert.equal(roll(n, 51).match, undefined);
    assert.equal(
      roll(n, 1, { limits: { ...fast, overlap: 0 } }).match,
      undefined,
    );
  });
}
test("overlap does not excuse movement on a trailing contact", () => {
  assert.equal(roll(2, 20, { drift: fast.movement + 1 }).match, undefined);
});

for (const [first, second] of [
  [2, 1],
  [2, 3],
  [3, 2],
  [3, 4],
]) {
  test(`overlapping ${first} + ${second} contacts cannot leak a pending tap`, () => {
    const { match, d } = roll(first, 15, { secondCount: second });
    assert.equal(match, undefined);
    const next = second === 4 ? 3 : second;
    assert.equal(tap(d, 180, next), undefined);
    assert.equal(tap(d, 210, next), next);
  });
}

test("Fast still rejects a one-finger double tap if the canvas panned", () => {
  let viewport = "before";
  const d = new Detector(fast, undefined, () => viewport);
  tap(d, 0, 1);
  d.down(2, point(0), 26);
  viewport = "after";
  assert.equal(d.up(2, point(0, 2), 55), undefined);
  assert.equal(tap(d, 60, 1), undefined);
});

test("a new contact cannot lift before the trailing first contact", () => {
  const d = new Detector(fast);
  d.down(1, point(0), 0);
  d.down(2, point(1), 10);
  assert.equal(d.up(1, point(0), 35), undefined);
  d.down(3, point(0), 40);
  assert.equal(d.up(3, point(0), 45), undefined);
  assert.equal(d.up(2, point(1), 50), undefined);
  assert.equal(tap(d, 80, 1), undefined);
  assert.equal(tap(d, 120, 1), 1);
});
test("a cancelled overlap cannot trigger a pair", () => {
  const d = new Detector(fast);
  d.down(1, point(0), 0);
  d.down(2, point(1), 10);
  d.up(1, point(0), 35);
  d.down(3, point(0), 40);
  d.reject("Pointer cancelled");
  d.up(2, point(1), 48);
  d.down(4, point(1), 55);
  d.up(3, point(0), 75);
  assert.equal(d.up(4, point(1), 82), undefined);
  assert.equal(tap(d, 100, 2), undefined);
  assert.equal(tap(d, 130, 2), 2);
});

// Some event streams deliver the whole second set of downs while the first
// set's final up is still outstanding. Only the event order changes here.
function replay(
  count: number,
  trailingLift: number,
  stagger: number,
  secondCount = count,
  cancelled = false,
  options = balanced,
) {
  const d = new Detector(options);
  const events: { time: number; run: () => void }[] = [];
  const matches: number[] = [];
  function contact(id: number, i: number, down: number, up: number) {
    const p = point(i);
    events.push({ time: down, run: () => d.down(id, p, down) });
    events.push({
      time: up,
      run: () => {
        if (cancelled && id === count - 1) d.reject("Pointer cancelled");
        const match = d.up(id, p, up);
        if (match) {
          assert.ok(!d.active);
          matches.push(match);
        }
      },
    });
  }
  for (let i = 0; i < count; i++)
    contact(i, i, 10 * i, i === count - 1 ? trailingLift : 42 + i * 5);
  for (let i = 0; i < secondCount; i++)
    contact(10 + i, i, 80 + i * stagger, 180 + 2 * i);
  for (const event of events.sort((a, b) => a.time - b.time)) event.run();
  assert.equal(d.active, false);
  return matches;
}

for (const n of [2, 3]) {
  test(`Balanced accepts all in-window landing orders for ${n} fingers`, () => {
    for (let overlap = 1; overlap <= balanced.overlap; overlap++) {
      for (let stagger = 1; stagger <= 25; stagger++) {
        assert.deepEqual(
          replay(n, 80 + overlap, stagger),
          [n],
          "overlap " + overlap + " ms and stagger " + stagger + " ms",
        );
      }
    }
  });
  test(`full ${n}-finger overlap requires equal counts, no interruption and an allowed window`, () => {
    assert.deepEqual(replay(n, 106, 3), []);
    assert.deepEqual(
      replay(n, 98, 3, n, false, { ...balanced, overlap: 0 }),
      [],
    );
    assert.deepEqual(replay(n, 98, 3, n, true), []);
    assert.deepEqual(replay(n, 98, 3, n - 1), []);
    assert.deepEqual(replay(n, 98, 3, n + 1), []);
  });
}
