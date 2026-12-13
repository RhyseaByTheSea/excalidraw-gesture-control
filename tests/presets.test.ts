import test from "node:test";
import assert from "node:assert/strict";
import { load, ranges, snapshot } from "../src/config";
import { Detector, type Limits } from "../src/gesture";
import { applyPreset, matchingPreset, presets } from "../src/presets";

test("six distinct presets fit the advanced sliders and default to Relaxed", () => {
  assert.equal(presets.length, 6);
  assert.equal(new Set(presets.map((p) => p.name)).size, presets.length);
  assert.equal(matchingPreset(load(null))?.name, "Relaxed");
  for (const { name, values } of presets) {
    assert.equal(matchingPreset(values)?.name, name);
    for (const key of Object.keys(ranges) as (keyof Limits)[]) {
      const [, min, max] = ranges[key];
      const v = values[key];
      assert.ok(Number.isInteger(v) && v >= min && v <= max, name + " " + key);
    }
  }
});

test("switching presets persists only timing changes and manual edits stay custom", () => {
  const original = load({
    one: "off",
    two: "redo",
    three: "previous",
    debug: true,
    practice: true,
    ignorePen: false,
    palette: ["#ffaa00", "#123456", "#abcdef"],
  });
  const settings = structuredClone(original);
  for (const { name, values } of presets) {
    assert.equal(applyPreset(settings, name), true);
    assert.deepEqual(settings, { ...original, ...values });
    const reloaded = load(snapshot(settings));
    assert.equal(matchingPreset(reloaded)?.name, name);
    reloaded.interval += reloaded.interval === ranges.interval[2] ? -1 : 1;
    assert.equal(matchingPreset(load(snapshot(reloaded))), undefined);
  }
  const before = structuredClone(settings);
  assert.equal(applyPreset(settings, "unknown"), false);
  assert.deepEqual(settings, before);
});

for (const { name, values } of presets) {
  test(
    name +
      " accepts boundary taps, rejects a late pair and gives panning priority",
    () => {
      const d = new Detector(values);
      const p = { x: 10, y: 20 };
      const { interval, duration, spread, movement, cooldown } = values;
      function tap(t: number) {
        d.down(1, p, t);
        d.down(2, p, t + spread);
        d.up(1, { ...p, x: p.x + movement }, t + duration);
        return d.up(2, p, t + duration);
      }
      const step = duration + interval;
      assert.equal(tap(0), undefined);
      assert.equal(tap(step), 2);
      const next = step + duration + cooldown;
      assert.equal(tap(next), undefined);
      assert.equal(tap(next + step + 1), undefined);
      let viewport = "still";
      const pan = new Detector(values, undefined, () => viewport);
      pan.down(1, p, 0);
      pan.up(1, p, 20);
      pan.down(1, p, 60);
      viewport = "panned";
      assert.equal(pan.up(1, p, 80), undefined);
    },
  );
}
