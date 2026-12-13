import { Detector, type Limits } from "./gesture";
export function listen(
  root: HTMLElement,
  config: Limits & { ignorePen: boolean },
  fire: (n: 2 | 3) => void,
  report?: (message: string) => void,
) {
  const doc = root.ownerDocument,
    win = doc.defaultView!;
  let detector = new Detector(config, report);
  const pens = new Set<number>();
  let canvas: EventTarget | null = null;
  const reset = () => {
    pens.clear();
    canvas = null;
    detector = new Detector(config, report);
  };
  const handle = (e: PointerEvent) => {
    const id = e.pointerId,
      down = e.type === "pointerdown",
      move = e.type === "pointermove",
      cancel = e.type === "pointercancel";
    if (e.pointerType === "pen") {
      if (down) {
        pens.add(id);
        if (config.ignorePen) detector.reject();
      } else if (!move) pens.delete(id);
      return;
    }
    if (e.pointerType !== "touch") return;
    const point = { x: e.clientX, y: e.clientY };
    const palm = Math.max(e.width, e.height) > 48;
    if (down) {
      const target = e.target as Element | null;
      const inside =
        !!target?.matches?.("canvas.excalidraw__canvas.interactive") &&
        root.contains(target);
      if (canvas !== target) detector.reject();
      canvas = target;
      detector.down(
        id,
        point,
        e.timeStamp,
        inside && !palm && !(config.ignorePen && pens.size),
      );
      return;
    }
    if (cancel || palm)
      detector.reject(cancel ? "Pointer cancelled" : "Wide contact");
    if (move) {
      for (const sample of e.getCoalescedEvents?.() ?? [])
        detector.move(id, { x: sample.clientX, y: sample.clientY });
      detector.move(id, point);
    } else {
      const count = detector.up(id, point, e.timeStamp);
      if (count && canvas && root.contains(canvas as Node)) fire(count);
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
