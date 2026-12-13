// Positions are fractions of the space in which the pen button can move.
export interface Position {
  x: number;
  y: number;
}
type Rect = Pick<DOMRect, "left" | "right" | "top" | "bottom">;
const gap = 8;
const size = 52;
const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(n, hi));

export function normalise(bounds: Rect, point: Position): Position {
  return {
    x: clamp(
      (point.x - bounds.left) / Math.max(1, bounds.right - bounds.left - size),
      0,
      1,
    ),
    y: clamp(
      (point.y - bounds.top) / Math.max(1, bounds.bottom - bounds.top - size),
      0,
      1,
    ),
  };
}

// Choose the nearest unobstructed position. No comparable native toolbar may
// be visible in Zen mode, so the saved anchor stays separate from this offset.
export function buttonPoint(
  bounds: Rect,
  anchor: Position,
  obstacles: Rect[],
): Position {
  const right = bounds.right - size,
    bottom = bounds.bottom - size;
  const x = bounds.left + anchor.x * Math.max(0, right - bounds.left);
  const y = bounds.top + anchor.y * Math.max(0, bottom - bounds.top);
  const xs = [x],
    ys = [y];
  for (const r of obstacles) {
    xs.push(r.right + gap, r.left - gap - size);
    ys.push(r.bottom + gap, r.top - gap - size);
  }
  let best = { x, y },
    cost = Infinity;
  for (const top of ys)
    for (const left of xs) {
      if (
        left < bounds.left ||
        top < bounds.top ||
        left > right ||
        top > bottom
      )
        continue;
      const distance = (x - left) ** 2 + (y - top) ** 2;
      if (distance >= cost) continue;
      if (
        obstacles.some(
          (r) =>
            left < r.right + gap &&
            left + size > r.left - gap &&
            top < r.bottom + gap &&
            top + size > r.top - gap,
        )
      )
        continue;
      cost = distance;
      best = { x: left, y: top };
      if (!cost) return best;
    }
  return best;
}

export function panelBox(
  bounds: Rect,
  point: Position,
  desiredHeight: number,
  guards: Rect[] = [],
) {
  const width = Math.max(1, Math.min(340, bounds.right - bounds.left));
  const height = Math.max(1, bounds.bottom - bounds.top);
  const below = bounds.bottom - point.y - size - gap;
  const above = point.y - bounds.top - gap;
  const right = point.x + size + gap;
  const left = point.x - gap - width;
  let minY = bounds.top,
    maxY = bounds.top + height;
  let x = clamp(point.x, bounds.left, bounds.right - width);
  let y = clamp(point.y, bounds.top, bounds.bottom - desiredHeight);
  // Use the side of the button when a vertical stack would force scrolling.
  if (
    Math.max(below, above) < desiredHeight &&
    (right + width <= bounds.right || left >= bounds.left)
  ) {
    x = right + width <= bounds.right ? right : left;
  } else if (below >= desiredHeight || below >= above) {
    minY = y = point.y + size + gap;
  } else {
    maxY = point.y - gap;
    y = maxY - Math.min(desiredHeight, above);
  }
  // A full-width panel in split view can extend back over Palm Guard.
  for (const r of guards) {
    if (
      x >= r.right + gap ||
      x + width <= r.left - gap ||
      y >= r.bottom + gap ||
      y + desiredHeight <= r.top - gap
    )
      continue;
    const roomBelow = maxY - r.bottom - gap,
      roomAbove = r.top - gap - minY;
    if (Math.max(roomBelow, roomAbove) < 120) continue;
    if (roomBelow >= roomAbove) minY = r.bottom + gap;
    else maxY = r.top - gap;
    y = clamp(y, minY, maxY - desiredHeight);
  }
  return { x, y, width, maxHeight: Math.max(1, maxY - minY) };
}

type Drag = {
  id: number;
  start: Position;
  offset: Position;
  moved: boolean;
  point?: Position;
};
export function placeControls(
  canvas: HTMLElement,
  button: HTMLButtonElement,
  panel: HTMLElement,
  initial: Position | undefined,
  save: (p: Position) => void,
  toggle: () => void,
) {
  const doc = canvas.ownerDocument,
    win = doc.defaultView!;
  const host = button.parentElement!;
  const root = canvas.closest(".excalidraw") ?? canvas;
  const viewport = win.visualViewport;
  let position = initial ?? { x: 0, y: 0 };
  let drag: Drag | undefined, frame: number | undefined;

  function bounds() {
    const r = canvas.getBoundingClientRect();
    const padding = win.getComputedStyle(host);
    const x = viewport?.offsetLeft ?? 0,
      y = viewport?.offsetTop ?? 0;
    const w = viewport?.width ?? win.innerWidth,
      h = viewport?.height ?? win.innerHeight;
    return {
      left: Math.max(x + (parseFloat(padding.paddingLeft) || 0), r.left) + gap,
      right:
        Math.min(x + w - (parseFloat(padding.paddingRight) || 0), r.right) -
        gap,
      top: Math.max(y + (parseFloat(padding.paddingTop) || 0), r.top) + gap,
      bottom:
        Math.min(y + h - (parseFloat(padding.paddingBottom) || 0), r.bottom) -
        gap,
    };
  }
  function layout() {
    const area = bounds();
    const offscreen = area.right <= area.left || area.bottom <= area.top;
    if (host) host.style.visibility = offscreen ? "hidden" : "";
    if (offscreen) return;
    const anchor = drag?.point ? normalise(area, drag.point) : position;
    const visibleRects = (elements: NodeListOf<Element>) =>
      Array.from(elements)
        .filter((el) => win.getComputedStyle(el).visibility !== "hidden")
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width && r.height);
    const guards = visibleRects(
      doc.querySelectorAll(".mod-excalidraw-draggable .modal"),
    );
    const bars = visibleRects(
      root.querySelectorAll(
        ".exc-region-top-left-content, .main-menu-trigger, .App-top-bar, .App-bottom-bar, .App-toolbar, .selected-shape-actions .Island",
      ),
    );
    const point = buttonPoint(area, anchor, [...guards, ...bars]);
    button.style.left = point.x + "px";
    button.style.top = point.y + "px";
    if (panel.hidden) return;
    panel.style.maxWidth =
      Math.max(1, Math.min(340, area.right - area.left)) + "px";
    const box = panelBox(
      area,
      point,
      panel.scrollHeight + panel.offsetHeight - panel.clientHeight,
      guards,
    );
    panel.style.maxHeight = box.maxHeight + "px";
    panel.style.left = box.x + "px";
    panel.style.top = box.y + "px";
  }
  function refresh() {
    if (controller.signal.aborted || frame !== undefined) return;
    frame = win.requestAnimationFrame(() => {
      frame = undefined;
      layout();
    });
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || drag) return;
    e.stopPropagation();
    e.preventDefault();
    const r = button.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      offset: { x: e.clientX - r.left, y: e.clientY - r.top },
      moved: false,
    };
    button.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    e.stopPropagation();
    if (
      !drag.moved &&
      Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < 6
    )
      return;
    drag.moved = true;
    drag.point = { x: e.clientX - drag.offset.x, y: e.clientY - drag.offset.y };
    refresh();
  }
  function up(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    move(e);
    const point = drag.point;
    drag = undefined;
    if (point) {
      position = normalise(bounds(), point);
      save(position);
    } else toggle();
    refresh();
  }
  function cancel(e?: PointerEvent) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const id = drag.id;
    drag = undefined;
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    refresh();
  }
  const blur = () => cancel();
  function click(e: MouseEvent) {
    e.stopPropagation();
    // Pointer taps were handled on release. Keep native keyboard activation.
    if (e.detail === 0 && !(e as PointerEvent).pointerType) toggle();
  }
  const controller = new win.AbortController();
  const options = { signal: controller.signal };
  button.addEventListener("pointerdown", down, options);
  button.addEventListener("pointermove", move, options);
  button.addEventListener("pointerup", up, options);
  button.addEventListener("pointercancel", cancel, options);
  button.addEventListener("lostpointercapture", cancel, options);
  button.addEventListener("click", click, options);
  win.addEventListener("blur", blur, options);
  win.addEventListener("resize", refresh, options);
  viewport?.addEventListener("resize", refresh, options);
  viewport?.addEventListener("scroll", refresh, options);
  doc.addEventListener("fullscreenchange", refresh, options);
  root.addEventListener("transitionend", refresh, options);
  const resize = new win.ResizeObserver(refresh);
  resize.observe(canvas);
  resize.observe(panel);
  // Palm Guard moves a floating modal outside the canvas. Observe its
  // appearance and positioning without watching the rest of the document.
  const modals = new win.MutationObserver(refresh);
  const watchModals = () => {
    modals.disconnect();
    doc
      .querySelectorAll(".modal-container, .mod-excalidraw-draggable")
      .forEach((el) => {
        modals.observe(el, {
          attributes: true,
          childList: true,
          subtree: true,
          attributeFilter: ["class", "style"],
        });
      });
    refresh();
  };
  const body = new win.MutationObserver(watchModals);
  body.observe(doc.body, { childList: true });
  watchModals();
  const chrome = new win.MutationObserver(refresh);
  root
    .querySelectorAll(".layer-ui__wrapper, .App-top-bar, .App-bottom-bar")
    .forEach((el) => {
      chrome.observe(el, {
        attributes: true,
        attributeFilter: ["class", "style"],
      });
    });
  layout();
  return {
    refresh,
    destroy() {
      controller.abort();
      cancel();
      if (frame !== undefined) win.cancelAnimationFrame(frame);
      resize.disconnect();
      body.disconnect();
      modals.disconnect();
      chrome.disconnect();
    },
  };
}
