import { Detector, type FingerCount, type Limits } from "./gesture";

export function listen(
  root: HTMLElement,
  config: Limits & { ignorePen: boolean },
  fire: (n: FingerCount) => void,
  report?: (message: string) => void,
  readViewport?: () => string,
) {
  const doc = root.ownerDocument,
    win = doc.defaultView!;
  const pens = new Set<number>();
  let canvas: Element | null = null;
  const createDetector = () =>
    new Detector(
      config,
      report
        ? (message) => {
            if (canvas && root.contains(canvas)) report(message);
          }
        : undefined,
      readViewport ? () => (canvas ? readViewport() : undefined) : undefined,
    );
  let detector = createDetector();
  const reset = () => {
    pens.clear();
    canvas = null;
    detector = createDetector();
  };
  const handle = (e: PointerEvent) => {
    const id = e.pointerId,
      down = e.type === "pointerdown",
      move = e.type === "pointermove",
      cancel = e.type === "pointercancel";
    // Even a mouse or Pencil press on a pen control interrupts a pending tap.
    // Touch contacts still take the mixed-origin rejection path through lift.
    if (down && (e.target as Element | null)?.closest?.(".ecg-overlay"))
      detector.reject("Pen controls");
    if (e.pointerType === "pen") {
      if (down) {
        pens.add(id);
        if (config.ignorePen) detector.reject("Pen active");
      } else if (!move) pens.delete(id);
      return;
    }
    if (e.pointerType !== "touch") return;
    const point = { x: e.clientX, y: e.clientY };
    const palm = Math.max(e.width, e.height) > 48;
    if (down) {
      const target = e.target as Element | null;
      const inside =
        target?.matches?.("canvas.excalidraw__canvas.interactive") &&
        root.contains(target);
      if (!detector.active) {
        if (canvas !== target) detector.reject("Canvas changed");
        canvas = inside ? target : null;
      }
      // Track rejected fingers through release so a mixed-origin group can never
      // look like a valid one-finger double tap on the remaining canvas.
      detector.down(id, point, e.timeStamp);
      if (!inside || target !== canvas) {
        canvas = null;
        detector.reject("Outside canvas");
      }
      if (config.ignorePen && pens.size) detector.reject("Pen active");
      if (palm) detector.reject("Wide contact");
      return;
    }
    if (cancel || palm)
      detector.reject(cancel ? "Pointer cancelled" : "Wide contact");
    if (move) {
      for (const sample of e.getCoalescedEvents?.() ?? []) {
        if (Math.max(sample.width, sample.height) > 48)
          detector.reject("Wide contact");
        detector.move(id, { x: sample.clientX, y: sample.clientY });
      }
      detector.move(id, point);
    } else {
      const count = detector.up(id, point, e.timeStamp);
      if (count && canvas && root.contains(canvas)) fire(count);
    }
  };
  const types = [
    "pointerdown",
    "pointermove",
    "pointercancel",
    "pointerup",
  ] as const;
  for (const type of types)
    win.addEventListener(type, handle, { capture: true, passive: true });
  win.addEventListener("blur", reset);
  doc.addEventListener("visibilitychange", reset);
  return () => {
    for (const type of types) win.removeEventListener(type, handle, true);
    win.removeEventListener("blur", reset);
    doc.removeEventListener("visibilitychange", reset);
  };
}
