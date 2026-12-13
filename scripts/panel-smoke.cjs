const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const path = require("node:path");
const { readFileSync } = require("node:fs");
const screenshots = process.env.SCREENSHOT_DIR;
const bundle = readFileSync("main.js", "utf8");
const css = readFileSync("styles.css", "utf8");
const viewport = { width: 1060, height: 850 };

// Run in a disposable browser document. No real vault or installed plugins.
function host() {
  const events = new Map();
  window.commands = new Map();
  const palette = ["#1e1e1e", "#012f7b", "#e03131", "#2f9e44", "#9c36b5"];
  window.saved = {
    schemaVersion: 3,
    palette,
    one: "eraser",
    two: "colour",
    three: "undo",
    interval: 476,
    duration: 350,
    cooldown: 0,
    overlap: 55,
  };
  window.actions = [];
  window.updates = [];
  window.notices = [];
  window.watchers = new Set();
  window.navigation = new Set();
  window.makeView = () => {
    const state = {
      activeTool: { type: "freedraw", locked: true },
      penMode: true,
      zoom: { value: 1 },
      scrollX: 0,
      scrollY: 0,
      zenModeEnabled: false,
      currentItemStrokeColor: "#1e1e1e",
      currentItemStrokeWidthKey: "thin",
      currentItemStrokeWidth: null,
      currentItemStrokeVariability: "variable",
      currentItemOpacity: 82,
      selectedElementIds: { stroke: true },
    };
    const emit = (patch) => {
      const old = { ...state };
      Object.assign(state, patch);
      for (const { keys, callback, owner } of watchers) {
        if (owner === state && keys.some((k) => k in patch))
          callback(state, old);
      }
    };
    const api = {
      getAppState: () => state,
      onStateChange(keys, callback) {
        const entry = { keys, callback, owner: state };
        watchers.add(entry);
        return () => watchers.delete(entry);
      },
      onScrollChange(callback) {
        navigation.add(callback);
        return () => navigation.delete(callback);
      },
      history: {
        undo: () => actions.push("undo"),
        redo: () => actions.push("redo"),
      },
      updateScene(change) {
        updates.push(structuredClone(change));
        emit(change.appState);
      },
      setActiveTool(tool) {
        actions.push(tool.type);
        emit({ activeTool: tool });
      },
    };
    return {
      getViewType: () => "excalidraw",
      containerEl: document.querySelector("#view"),
      contentEl: document.querySelector("canvas").parentElement,
      excalidrawAPI: api,
      emit,
    };
  };
  window.workspace = {
    activeLeaf: { view: makeView() },
    onLayoutReady: (f) => f(),
    on(key, f) {
      events.set(key, f);
      return key;
    },
  };
  window.state = () => workspace.activeLeaf.view.excalidrawAPI.getAppState();
  window.native = (patch) => workspace.activeLeaf.view.emit(patch);
  window.swap = (drawing) => {
    workspace.activeLeaf.view = drawing
      ? makeView()
      : { getViewType: () => "markdown" };
    events.get("active-leaf-change")?.();
    events.get("file-open")?.();
  };
  window.eventCount = () => events.size;
  class Plugin {
    app = { workspace };
    cleanup = [];
    register(f) {
      this.cleanup.push(f);
    }
    registerEvent(k) {
      this.register(() => events.delete(k));
    }
    addCommand(command) {
      if (commands.has(command.id))
        throw Error("Duplicate command " + command.id);
      commands.set(command.id, command);
      this.register(() => commands.delete(command.id));
      return command;
    }
    addSettingTab(t) {
      this.tab = t;
    }
    async loadData() {
      return structuredClone(window.saved);
    }
    async saveData(data) {
      window.saved = structuredClone(data);
    }
    unload() {
      this.cleanup
        .splice(0)
        .reverse()
        .forEach((f) => f());
    }
  }
  class Notice {
    constructor(m) {
      notices.push(m);
    }
    hide() {}
  }
  window.module = { exports: {} };
  window.require = (name) => {
    if (name !== "obsidian") throw new Error("Unexpected require " + name);
    return { Plugin, Notice, PluginSettingTab: class {} };
  };
  window.openPlugin = async () => {
    window.plugin = new window.module.exports.default();
    await plugin.onload();
  };
}

async function test(browser) {
  const page = await browser.newPage({ viewport, hasTouch: true });
  const cdp = await page.context().newCDPSession(page);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error("Browser error", e);
  });
  page.setDefaultTimeout(3500);
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    body { margin:0; font-family: "Segoe UI",sans-serif; color:#23232a;
      --background-primary:#ffffff; --background-secondary:#f3f4f7;
      --background-modifier-border:#dadddf; --background-modifier-hover:#e5e7f0;
      --interactive-normal:white; --interactive-accent:#6854d9; --interactive-hover:#e7e7ef;
      --color-accent:#6854d9; --text-accent:#6854d9; --text-on-accent:white;
      --text-normal:#23232a; --text-muted:#626979; --text-error:#b5263d;
      --font-interface:"Segoe UI",sans-serif; --font-monospace:Consolas,monospace;
    }
    #view,.excalidraw,canvas {display:block; width:100vw; height:100vh; touch-action:none}
    canvas { background:radial-gradient(#c0c6d6 0.8px,transparent 1px) 0 0/20px 20px,#f8f9fc; }
    </style>
    <body class="theme-light is-mobile"><div id="view"><div class="excalidraw">
      <canvas class="excalidraw__canvas interactive"></canvas>
      <div class="layer-ui__wrapper"></div>
    </div></div></body>`);
  await page.addStyleTag({ content: css });
  await page.evaluate(host);
  await page.addScriptTag({ content: bundle });
  const inputListeners = async () => {
    const names = [];
    for (const expression of ["window", "document"]) {
      const {
        result: { objectId },
      } = await cdp.send("Runtime.evaluate", { expression });
      const { listeners } = await cdp.send("DOMDebugger.getEventListeners", {
        objectId,
      });
      await cdp.send("Runtime.releaseObject", { objectId });
      for (const { type } of listeners) {
        if (
          /^(pointer|touch|lostpointercapture|blur|pagehide|pageshow|visibilitychange|resume)/.test(
            type,
          )
        )
          names.push(expression + "." + type);
      }
    }
    return names.sort();
  };
  const withoutPlugin = await inputListeners();
  await page.evaluate(() => openPlugin());
  const withPlugin = await inputListeners();
  const resetAvailable = () =>
    page.evaluate(() =>
      commands.get("reset-gesture-detection").checkCallback(true),
    );
  const trigger = page.locator(".ecg-trigger");
  const panel = page.locator(".ecg-panel");
  const editor = page.locator(".ecg-editor");
  const tile = page.locator(".ecg-tile[data-pen]");
  const control = (label) => page.locator('[aria-label="' + label + '"]');
  const frames = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const settings = () => page.evaluate(() => saved);
  const engine = () => page.evaluate(() => state());
  const box = async (locator) => {
    const b = await locator.boundingBox();
    assert.ok(b);
    return b;
  };
  const closeEnough = (x, y) =>
    assert.ok(Math.abs(x - y) < 2, x + " was expected near " + y);
  const drag = async (x, y, kind = "mouse") => {
    const b = await box(trigger);
    const from = { x: b.x + 25, y: b.y + 25 };
    if (kind === "touch") {
      const touch = (type, touchPoints) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      await touch("touchStart", [from]);
      await touch("touchMove", [{ x: x + 25, y: y + 25 }]);
      await touch("touchEnd", []);
    } else if (kind === "pen") {
      const pen = (type, point, buttons) =>
        cdp.send("Input.dispatchMouseEvent", {
          ...point,
          type,
          pointerType: "pen",
          button: "left",
          buttons,
          clickCount: 1,
        });
      await pen("mousePressed", from, 1);
      await pen("mouseMoved", { x: x + 25, y: y + 25 }, 1);
      await pen("mouseReleased", { x: x + 25, y: y + 25 }, 0);
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(x + 25, y + 25, { steps: 6 });
      await page.mouse.up();
    }
    await frames();
    const current = await box(trigger);
    closeEnough(current.x, x);
    closeEnough(current.y, y);
  };
  const screenshot = async (name) => {
    await frames();
    const a = await box(trigger),
      b = await box(panel);
    const x = Math.max(0, Math.floor(Math.min(a.x, b.x) - 24)),
      y = Math.max(0, Math.floor(Math.min(a.y, b.y) - 24));
    const right = Math.min(
      page.viewportSize().width,
      Math.ceil(Math.max(a.x + a.width, b.x + b.width) + 24),
    );
    const bottom = Math.min(
      page.viewportSize().height,
      Math.ceil(Math.max(a.y + a.height, b.y + b.height) + 24),
    );
    const geometry = await panel.evaluate((e) => ({
      width: e.offsetWidth,
      height: e.offsetHeight,
      xOverflow: e.scrollWidth - e.clientWidth,
      yOverflow: e.scrollHeight - e.clientHeight,
      small: [...e.querySelectorAll("button,input")]
        .filter((q) => q.offsetHeight < 44 || q.offsetWidth < 44)
        .map((q) => [q.className, q.offsetWidth, q.offsetHeight]),
    }));
    console.log(name, geometry);
    if (screenshots)
      await page.screenshot({
        path: path.join(screenshots, name + ".png"),
        clip: { x, y, width: right - x, height: bottom - y },
      });
    assert.ok(b.x >= 0 && b.x + b.width <= page.viewportSize().width + 1);
    assert.ok(b.y >= 0 && b.y + b.height <= page.viewportSize().height + 1);
    assert.ok(geometry.xOverflow <= 1);
    assert.deepEqual(geometry.small, []);
  };
  try {
    await trigger.waitFor();
    await frames();
    const initial = await settings();
    assert.equal(initial.schemaVersion, 4);
    assert.equal(initial.interval, 476);
    assert.equal(initial.overlap, 55);
    assert.equal(initial.two, "nextPen");
    assert.equal(initial.pens.length, 5);
    assert.ok(
      initial.pens.every(
        (p) => p.width === "thin" && p.opacity === 82 && p.pressure,
      ),
    );
    assert.equal((await box(trigger)).width, 52);
    await drag(330, 95);
    await drag(490, 120, "pen");
    await drag(335, 50, "touch");
    assert.ok(await panel.isHidden());
    const anchor = (await settings()).position;
    assert.ok(anchor.x > 0 && anchor.x < 1 && anchor.y > 0 && anchor.y < 1);
    await page.evaluate(async () => {
      plugin.unload();
      await openPlugin();
    });
    await trigger.waitFor();
    closeEnough((await box(trigger)).x, 335);
    closeEnough((await box(trigger)).y, 50);
    console.log(
      "Migration, drag by touch, mouse and pen, persisted position OK",
    );
    await trigger.tap();
    await panel.waitFor();
    assert.equal(await tile.count(), 5);
    assert.ok(await editor.isHidden());
    const old = await box(panel);
    await drag(365, 65);
    assert.ok(await panel.isVisible());
    assert.ok(Math.abs((await box(panel)).x - old.x) > 10);
    await tile.nth(1).tap();
    await editor.waitFor();
    assert.equal((await engine()).currentItemStrokeColor, "#012f7b");
    await control("Pen name").fill("Equations");
    for (const [label, key] of [
      ["Extra thin", "extraThin"],
      ["Thin", "thin"],
      ["Medium", "medium"],
      ["Bold", "bold"],
      ["Extra bold", "extraBold"],
    ]) {
      await control(label).click();
      assert.equal((await engine()).currentItemStrokeWidthKey, key);
    }
    await control("Medium").click();
    await control("Hex colour").fill("#1854C6");
    await control("Stroke opacity").fill("74");
    await control("Pressure sensitivity").tap();
    assert.equal((await engine()).currentItemStrokeVariability, "constant");
    assert.equal((await engine()).currentItemOpacity, 74);
    assert.equal((await engine()).currentItemStrokeColor, "#1854c6");
    assert.equal((await settings()).pens[1].colour, "#012f7b");
    await screenshot("tablet");
    assert.equal(
      (await box(tile.first())).y,
      (await box(control("Add pen preset"))).y,
    );
    await page.addStyleTag({
      content:
        "body.theme-dark{--background-primary:#24242c;--background-secondary:#32323d;--text-normal:#f2effb;--text-muted:#c3c1d5;--background-modifier-border:#454551;--text-error:#ff908d;--interactive-accent:#7965e5}",
    });
    await page.evaluate(
      () => (document.body.className = "theme-dark is-mobile"),
    );
    await screenshot("dark");
    await page.evaluate(
      () => (document.body.className = "theme-light is-mobile"),
    );
    await page.setViewportSize({ width: 330, height: 760 });
    await screenshot("narrow");
    await panel.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await screenshot("narrow-lower");
    assert.ok(
      (await box(control("Save preset"))).y + 44 <= page.viewportSize().height,
    );
    await panel.evaluate((el) => (el.scrollTop = 0));
    await page.setViewportSize(viewport);
    await frames();
    await control("Save preset").tap();
    const edited = (await settings()).pens[1];
    assert.deepEqual(edited, {
      id: initial.pens[1].id,
      name: "Equations",
      colour: "#1854c6",
      pressure: false,
      width: "medium",
      opacity: 74,
    });
    await control("Add pen preset").click();
    assert.equal(await control("Hex colour").inputValue(), "#1854C6");
    await control("Pen name").fill("Titles");
    await control("Hex colour").fill("#A");
    await control("Pen name").focus();
    assert.ok(await control("Save preset").isDisabled());
    assert.equal((await engine()).currentItemStrokeColor, edited.colour);
    await control("Hex colour").fill("#1854C6");
    await control("Extra bold").tap();
    await control("Save preset").click();
    assert.equal((await settings()).pens[5].name, "Titles");
    await control("Move pen earlier").click();
    assert.equal((await settings()).pens[4].name, "Titles");
    await control("Move pen later").click();
    assert.equal((await settings()).pens[5].name, "Titles");
    await control("Delete preset").click();
    assert.equal((await settings()).pens.length, 6);
    await control("Confirm delete").tap();
    assert.equal((await settings()).pens.length, 5);
    assert.ok(await editor.isHidden());
    console.log(
      "Preview, save, all widths, add, reorder, duplicate colour, delete OK",
    );
    await control("Close pen presets").click();
    assert.ok(await panel.isHidden());
    await trigger.press("Enter");
    await panel.waitFor();
    await page.keyboard.press("Escape");
    assert.ok(await panel.isHidden());
    await trigger.click();
    await panel.waitFor();
    await tile.first().tap();
    await control("Stroke opacity").fill("3");
    await control("Delete preset").click();
    await page.mouse.click(70, 780);
    assert.equal((await engine()).currentItemOpacity, 3);
    assert.equal((await settings()).pens[0].opacity, 82);
    await trigger.tap();
    assert.equal(await control("Delete preset").count(), 1);
    await page.mouse.click(70, 780);
    assert.ok(await panel.isHidden());
    await page.evaluate(() =>
      native({
        currentItemStrokeColor: "#4a93d0",
        currentItemStrokeWidthKey: "bold",
        currentItemOpacity: 25,
        currentItemStrokeVariability: "variable",
        zenModeEnabled: true,
      }),
    );
    await frames();
    assert.match(
      await trigger.getAttribute("aria-label"),
      /#4a93d0, Bold, 25%, variable pressure/,
    );
    assert.equal(
      await trigger
        .locator(".ecg-swatch")
        .evaluate((el) => el.style.backgroundColor),
      "rgb(74, 147, 208)",
    );
    await page.evaluate(() => native({ activeTool: { type: "eraser" } }));
    assert.ok(await trigger.isHidden());
    await page.evaluate(() => native({ activeTool: { type: "freedraw" } }));
    await trigger.waitFor();
    await page.evaluate(() => {
      const guard = document.createElement("div");
      guard.className = "modal-container mod-excalidraw-draggable";
      const box = document
        .querySelector(".ecg-trigger")
        .getBoundingClientRect();
      guard.innerHTML =
        '<div class="modal" style="position:fixed;left:' +
        box.left +
        "px;top:" +
        box.top +
        'px;width:50px;height:114px;background:#555"></div>';
      document.body.append(guard);
    });
    await frames();
    const displaced = await box(trigger);
    assert.ok(
      Math.abs(displaced.x - 365) >= 57 || Math.abs(displaced.y - 65) >= 57,
    );
    await page.locator(".mod-excalidraw-draggable").evaluate((e) => e.remove());
    await frames();
    closeEnough((await box(trigger)).x, 365);
    closeEnough((await box(trigger)).y, 65);
    await page.evaluate(() =>
      document.querySelector("#view").requestFullscreen(),
    );
    await frames();
    assert.ok(
      await trigger.evaluate((el) => document.fullscreenElement.contains(el)),
    );
    await trigger.tap();
    await panel.waitFor();
    await trigger.tap();
    assert.ok(await panel.isHidden());
    await page.evaluate(() => document.exitFullscreen());
    await frames();
    assert.ok(
      await trigger.evaluate(
        (el) => el.parentElement.parentElement === document.body,
      ),
    );
    console.log(
      "Dismissal, keyboard, native changes, Zen, fullscreen, floating modal avoidance OK",
    );
    const group = async (n, x = 50, y = 750, radius = 1) => {
      const touchPoints = Array.from({ length: n }, (_, i) => ({
        x: x + i * (2 * radius + 7),
        y,
        radiusX: radius,
        radiusY: radius,
        id: i,
      }));
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints,
      });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    };
    await group(1);
    await trigger.tap();
    await panel.waitFor();
    const p = await box(panel);
    for (let n = 1; n <= 3; n++) {
      await group(n, p.x + 30, p.y + 23);
      await group(n, p.x + 30, p.y + 23);
    }
    await group(1);
    await frames();
    assert.ok(await panel.isHidden());
    assert.deepEqual(await page.evaluate(() => actions), []);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 50, y: 750 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 82, y: 710 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await frames();
    assert.deepEqual(await page.evaluate(() => actions), []);
    await trigger.click();
    await tile.first().click();
    await control("Close pen presets").click();
    const before = await page.evaluate(() => updates.length);
    await group(2);
    await group(2);
    await frames();
    assert.equal(await page.evaluate(() => updates.length), before + 1);
    assert.equal((await engine()).currentItemStrokeColor, edited.colour);
    assert.equal((await engine()).currentItemStrokeWidthKey, edited.width);
    assert.equal((await engine()).currentItemOpacity, edited.opacity);
    assert.equal((await engine()).currentItemStrokeVariability, "constant");
    assert.match(await trigger.getAttribute("aria-label"), /#1854c6/);
    await group(3);
    await group(3);
    await frames();
    assert.deepEqual(await page.evaluate(() => actions), ["undo"]);
    assert.ok(
      await page.evaluate(() =>
        updates.every(
          (u) =>
            u.captureUpdate === "NEVER" &&
            !u.elements &&
            !u.appState.selectedElementIds,
        ),
      ),
    );
    assert.deepEqual((await engine()).selectedElementIds, { stroke: true });
    console.log(
      "Gesture isolation, two-finger cycle, three-finger undo, no history capture OK",
    );
    await page.evaluate(() => {
      for (let i = 0; i < 6; i++) swap(true);
    });
    await frames();
    assert.equal(await trigger.count(), 1);
    assert.equal(await page.evaluate(() => watchers.size), 1);
    await page.evaluate(() => native({ viewModeEnabled: true }));
    assert.ok(await trigger.isHidden());
    await page.evaluate(() => native({ viewModeEnabled: false }));
    await trigger.waitFor();
    assert.equal(await resetAvailable(), true);

    // Simulate a lost pointerup without leaving a physical Chromium pointer
    // down. Every subsequent tap is real browser touch input through CDP.
    const pointer = (pointerType, type = "pointerdown") =>
      page.evaluate(
        ({ pointerType, type }) => {
          const down = type === "pointerdown";
          document.querySelector("canvas").dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              pointerType,
              isPrimary: true,
              pointerId: pointerType === "pen" ? 901 : 902,
              buttons: down ? 1 : 0,
              pressure: down ? 0.5 : 0,
              clientX: 50,
              clientY: 750,
              width: 8,
              height: 8,
            }),
          );
        },
        { pointerType, type },
      );
    const replaceCanvas = async () => {
      await page.evaluate(() => {
        const original = document.querySelector("canvas");
        original.replaceWith(original.cloneNode());
      });
      await frames();
    };
    const snapshot = await settings();
    const writes = await page.evaluate(() => updates.length);
    const expected = ["undo"];
    const checkActions = async () => {
      await frames();
      assert.deepEqual(await page.evaluate(() => actions), expected);
      assert.equal(await page.evaluate(() => updates.length), writes);
    };
    const cleanPair = async () => {
      await group(3, 100, 750, 42);
      await checkActions();
      await group(3, 100, 750, 42);
      expected.push("undo");
      await checkActions();
    };
    await group(3);
    await replaceCanvas();
    await cleanPair();
    await pointer("pen");
    await group(3);
    await group(3);
    await checkActions();
    await replaceCanvas();
    await cleanPair();
    await group(3);
    await pointer("touch");
    await page.evaluate(() =>
      document
        .querySelector("canvas")
        .dispatchEvent(
          new TouchEvent("touchcancel", { bubbles: true, touches: [] }),
        ),
    );
    await checkActions();
    await cleanPair();
    await pointer("pen");
    await pointer("pen", "lostpointercapture");
    await cleanPair();
    await pointer("pen");
    await page.evaluate(() => {
      for (const type of ["pagehide", "pageshow"])
        window.dispatchEvent(
          new PageTransitionEvent(type, { persisted: true }),
        );
    });
    await cleanPair();
    await group(3);
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await cleanPair();
    // A 130px contact exceeds the new limit. A 100px fingertip does not.
    await group(2, 100, 750, 65);
    await group(2, 100, 750, 65);
    await checkActions();
    for (const tool of ["eraser", "freedraw"]) {
      await group(1, 100, 750, 50);
      await checkActions();
      await group(1, 100, 750, 50);
      expected.push(tool);
      await checkActions();
    }
    await group(2, 100, 750, 60);
    await checkActions();
    await group(2, 100, 750, 60);
    await frames();
    assert.equal(await page.evaluate(() => updates.length), writes + 1);
    assert.equal((await engine()).currentItemStrokeColor, edited.colour);
    assert.deepEqual(await page.evaluate(() => actions), expected);
    assert.deepEqual(await settings(), snapshot);
    assert.deepEqual(await inputListeners(), withPlugin);
    assert.equal(await trigger.count(), 1);
    assert.equal(await page.evaluate(() => watchers.size), 1);
    assert.equal(await page.evaluate(() => navigation.size), 1);
    console.log(
      "Lost contacts, canvas replacement and app resume restore clean tap pairs OK",
    );
    await page.evaluate(() => swap(false));
    assert.equal(await resetAvailable(), false);
    assert.equal(await trigger.count(), 0);
    assert.equal(await page.evaluate(() => watchers.size + navigation.size), 0);
    await page.evaluate(() => swap(true));
    await trigger.waitFor();
    await page.evaluate(async () => {
      plugin.unload();
      await openPlugin();
    });
    await trigger.click();
    assert.equal(await tile.nth(1).textContent(), "Equations");
    await page.evaluate(() => plugin.unload());
    assert.equal(await page.locator(".ecg-overlay").count(), 0);
    assert.equal(await page.evaluate(() => commands.size), 0);
    assert.deepEqual(await inputListeners(), withoutPlugin);
    assert.equal(
      await page.evaluate(() => watchers.size + navigation.size + eventCount()),
      0,
    );
    assert.deepEqual(await page.evaluate(() => notices), []);
    assert.deepEqual(errors, []);
    console.log("View switching, reload, persistence and cleanup OK");
  } catch (error) {
    console.error(
      await page.evaluate(() => ({
        state: window.workspace.activeLeaf.view.excalidrawAPI?.getAppState(),
        actions,
        notices,
        panel: document.querySelector(".ecg-panel")?.hidden,
        trigger: document
          .querySelector(".ecg-trigger")
          ?.getBoundingClientRect()
          .toJSON(),
        saved,
      })),
    );
    if (screenshots)
      await page.screenshot({ path: path.join(screenshots, "failure.png") });
    throw error;
  }
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : { channel: process.platform === "win32" ? "msedge" : "chrome" }),
  });
  try {
    await test(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
