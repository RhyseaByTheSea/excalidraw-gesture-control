import { Detector, type FingerCount, type Limits } from "./gesture";

interface InputHooks {
  beforeDown?: () => void;
  invalidate?: () => void;
  trace?: (message: string) => void;
}

type Contact = Touch & { touchType?: string };

export function listen(
  root: HTMLElement,
  config: Limits & { ignorePen: boolean },
  fire: (n: FingerCount, canvas: Element) => void,
  report?: (message: string) => void,
  readViewport?: () => string,
  hooks: InputHooks = {},
) {
  const doc = root.ownerDocument,
    win = doc.defaultView!;
  const pens = new Map<number, number>();
  let canvas: Element | null = null;
  let lastDown = -Infinity;
  let fingersEnded = false,
    stylusEnded = false;
  const counts = () =>
    "Fingers " + detector.contacts + " · Pencil " + pens.size;
  const trace = (message: string) => hooks.trace?.(message + " · " + counts());
  const detector: Detector = new Detector(
    config,
    report
      ? (message) => {
          if (canvas && root.contains(canvas))
            report(hooks.trace ? message + " · " + counts() : message);
        }
      : undefined,
    readViewport ? () => (canvas ? readViewport() : undefined) : undefined,
  );

  function recover(reason: string) {
    if (hooks.trace) report?.("Recovered · " + reason + " · " + counts());
  }
  function reset(reason: string) {
    const interrupted = detector.active || pens.size > 0;
    pens.clear();
    canvas = null;
    fingersEnded = stylusEnded = false;
    lastDown = -Infinity;
    detector.reset();
    hooks.invalidate?.();
    if (interrupted) recover(reason);
    else trace(reason);
  }

  // Touch identifiers and PointerEvent IDs need not agree. Use the independent
  // touch list as end evidence only. A touch event can arrive BEFORE pointerup.
  // Defer reconciliation to the next down so normal lifts can still finish a
  // pair. No timers, inferred taps or time limits on an actual held contact.
  function boundary(e: TouchEvent) {
    if (!detector.active && !pens.size) return;
    const changed = Array.from(e.changedTouches ?? []) as Contact[];
    const held = Array.from(e.touches) as Contact[];
    if (
      detector.active &&
      e.timeStamp >= lastDown &&
      (!changed.length || changed.some((t) => t.touchType !== "stylus"))
    ) {
      if (e.type === "touchcancel") detector.reject("Touch cancelled");
      fingersEnded = held.every((t) => t.touchType === "stylus");
    }
    if (pens.size === 1 && changed.some((t) => t.touchType === "stylus")) {
      const [start] = pens.values();
      if (e.timeStamp >= start)
        stylusEnded = held.every((t) => t.touchType === "direct");
    }
  }
  function reconcile(e: PointerEvent) {
    if (
      detector.active &&
      (fingersEnded || (e.pointerType === "touch" && e.isPrimary))
    ) {
      detector.reset();
      canvas = null;
      recover(fingersEnded ? "Touch list cleared" : "New primary touch");
    }
    if (
      pens.size &&
      (stylusEnded || (e.pointerType === "pen" && e.isPrimary))
    ) {
      pens.clear();
      recover(stylusEnded ? "Pencil lifted" : "New primary pen");
    }
    fingersEnded = stylusEnded = false;
  }

  function handle(e: PointerEvent) {
    const id = e.pointerId,
      down = e.type === "pointerdown",
      move = e.type === "pointermove",
      cancel = e.type === "pointercancel",
      end = cancel || e.type === "pointerup";
    if (down) {
      hooks.beforeDown?.();
      reconcile(e);
      if ((e.target as Element | null)?.closest?.(".ecg-overlay"))
        detector.reject("Pen controls");
    }

    if (e.pointerType === "pen") {
      // A fresh binding can be created in the middle of a Pencil stroke.
      // Require tip or eraser contact plus pressure to resume filtering.
      const writing = move && !!(e.buttons & 33) && e.pressure > 0;
      if (down || (writing && !pens.has(id))) {
        pens.set(id, e.timeStamp);
        if (config.ignorePen) detector.reject("Pen active");
        trace(down ? "Pen down" : "Pen contact resumed");
        return;
      }
      const start = pens.get(id);
      if (start === undefined || e.timeStamp < start) return;
      if (end) {
        pens.delete(id);
        trace(cancel ? "Pen cancelled" : "Pen up");
      } else if (e.buttons === 0 && !e.pressure) {
        // Hover, leaving the surface or release of capture without contact.
        // A transfer of capture while writing is not a lift.
        pens.delete(id);
        recover("Pencil no longer pressed");
      } else if (move) stylusEnded = false;
      return;
    }
    if (e.pointerType !== "touch") return;
    // A late cancel or capture loss from an abandoned stream must not spoil
    // a completed first tap or a new group which reused the pointer ID.
    if (!down && !detector.tracks(id, e.timeStamp)) return;
    const point = { x: e.clientX, y: e.clientY };
    const palm = Math.max(e.width, e.height) > 48;
    if (down) {
      lastDown = e.timeStamp;
      const target = e.target as Element | null;
      const inside =
        target?.matches?.("canvas.excalidraw__canvas.interactive") &&
        root.contains(target);
      if (!detector.active) {
        if (canvas !== target) detector.reject("Canvas changed");
        canvas = inside ? target : null;
      }
      // Retain every live finger through release, even outside the canvas.
      // Otherwise a mixed group could turn into a smaller, valid gesture.
      detector.down(id, point, e.timeStamp);
      if (!inside || target !== canvas) {
        canvas = null;
        detector.reject("Outside canvas");
      }
      if (config.ignorePen && pens.size) detector.reject("Pen active");
      if (palm) detector.reject("Wide contact");
      if (hooks.trace) {
        trace("Touch down");
        if (inside && detector.blocked)
          report?.("Blocked · " + detector.blocked + " · " + counts());
      }
      return;
    }
    if (!move && !end) {
      if (e.buttons === 0 && !e.pressure) {
        detector.reject("Contact interrupted");
        detector.up(id, point, e.timeStamp);
        recover("Touch no longer pressed");
      }
      return;
    }
    if (cancel || palm)
      detector.reject(cancel ? "Pointer cancelled" : "Wide contact");
    if (move) {
      if (e.buttons || e.pressure) fingersEnded = false;
      if (detector.blocked) return;
      for (const sample of e.getCoalescedEvents?.() ?? []) {
        if (Math.max(sample.width, sample.height) > 48)
          detector.reject("Wide contact");
        detector.move(id, { x: sample.clientX, y: sample.clientY });
      }
      detector.move(id, point);
    } else {
      const count = detector.up(id, point, e.timeStamp);
      trace(cancel ? "Touch cancelled" : "Touch up");
      if (count && canvas && root.contains(canvas)) fire(count, canvas);
    }
  }

  const types = [
    "pointerdown",
    "pointermove",
    "pointercancel",
    "pointerup",
    "lostpointercapture",
    "pointerout",
  ] as const;
  const boundaries = ["touchend", "touchcancel"] as const;
  const passive = { capture: true, passive: true };
  const suspend = () => reset("Window suspended");
  const resume = () => reset("App resumed");
  const visibility = () => (doc.hidden ? suspend() : resume());
  for (const type of types) win.addEventListener(type, handle, passive);
  for (const type of boundaries) win.addEventListener(type, boundary, passive);
  win.addEventListener("blur", suspend);
  win.addEventListener("pagehide", suspend);
  win.addEventListener("pageshow", resume);
  doc.addEventListener("visibilitychange", visibility);
  doc.addEventListener("resume", resume);
  function detach() {
    for (const type of types) win.removeEventListener(type, handle, true);
    for (const type of boundaries)
      win.removeEventListener(type, boundary, true);
    win.removeEventListener("blur", suspend);
    win.removeEventListener("pagehide", suspend);
    win.removeEventListener("pageshow", resume);
    doc.removeEventListener("visibilitychange", visibility);
    doc.removeEventListener("resume", resume);
  }
  return Object.assign(detach, { reset });
}
