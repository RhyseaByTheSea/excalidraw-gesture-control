export const limits = {
  interval: 500,
  duration: 300,
  movement: 18,
  spread: 150,
  cooldown: 120,
};
export type Limits = typeof limits;
export type FingerCount = 1 | 2 | 3;
type Point = { x: number; y: number };
type Tap = Point & {
  count: number;
  end: number;
  duration: number;
  spread: number;
  viewport?: string;
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function summary(status: string, tap: Tap, prev?: Tap) {
  const samples = prev ? [prev, tap] : [tap];
  const count = samples.map((t) => t.count).join(" + ");
  const duration = samples.map((t) => Math.round(t.duration)).join("/");
  const spread = samples.map((t) => Math.round(t.spread)).join("/");
  const gap = prev
    ? " · gap " + Math.round(tap.end - tap.duration - prev.end) + " ms"
    : "";
  const unit = count === "1" ? "finger" : "fingers";
  return `${status} · ${count} ${unit} · tap ${duration} ms · spread ${spread} ms${gap}`;
}

export class Detector {
  private fingers = new Map<number, Point>();
  private first?: Tap;
  private start = 0;
  private spread = 0;
  private peak = 0;
  private sum = { x: 0, y: 0 };
  private rejection?: string;
  private ready = -Infinity;
  private viewport?: string;
  constructor(
    private config: Limits,
    private report?: (message: string) => void,
    private readViewport?: () => string | undefined,
  ) {}

  get active() {
    return this.fingers.size > 0;
  }

  reject(reason: string) {
    if (this.active) this.rejection ??= reason;
    else this.first = undefined;
  }

  down(id: number, p: Point, t: number) {
    if (!this.active) {
      this.rejection = t < this.ready ? "Cooldown" : undefined;
      this.peak = 0;
      this.sum = { x: 0, y: 0 };
      this.start = t;
      this.viewport = this.readViewport?.();
    }
    // A new contact after a partial lift would combine rolling taps into one.
    if (this.peak !== this.fingers.size) this.reject("Rolling contact");
    if (this.fingers.has(id)) this.reject("Duplicate contact");
    this.fingers.set(id, p);
    this.peak = Math.max(this.peak, this.fingers.size);
    this.spread = t - this.start;
    if (this.peak > 3) this.reject("Too many fingers");
    if (this.spread > this.config.spread)
      this.reject("Fingers arrived too late");
    this.sum.x += p.x;
    this.sum.y += p.y;
  }

  move(id: number, p: Point) {
    const origin = this.fingers.get(id);
    if (origin && distance(origin, p) > this.config.movement)
      this.reject("Movement exceeded");
  }

  up(id: number, p: Point, t: number): FingerCount | undefined {
    if (!this.fingers.has(id)) return;
    this.move(id, p);
    this.fingers.delete(id);
    if (this.active) return;

    const n = this.peak;
    const tap: Tap = {
      x: this.sum.x / n,
      y: this.sum.y / n,
      count: n,
      end: t,
      duration: t - this.start,
      spread: this.spread,
      viewport: this.viewport,
    };
    const prev = this.first;
    this.first = undefined;
    const gap = prev ? this.start - prev.end : 0;
    let reason = this.rejection;
    // One-finger panning takes priority even below the movement limit.
    if (
      n === 1 &&
      this.readViewport &&
      (tap.viewport !== this.readViewport() ||
        (prev?.count === 1 &&
          gap <= this.config.interval &&
          prev.viewport !== tap.viewport))
    )
      reason ??= "Canvas moved";
    if (tap.duration > this.config.duration) reason ??= "Tap too long";
    if (tap.duration < tap.spread || tap.spread < 0 || gap < 0)
      reason ??= "Invalid timing";
    if (reason || (n !== 1 && n !== 2 && n !== 3)) {
      this.report?.(summary(reason ?? "Invalid count", tap, prev));
      return;
    }
    if (!prev || gap > this.config.interval) {
      this.first = tap;
      this.report?.(
        summary(prev ? "Gap too long, restarting" : "First tap", tap, prev),
      );
      return;
    }
    // Consume both groups on mismatch. Never fall back to a smaller binding.
    if (prev.count !== n) {
      this.report?.(summary("Finger count mismatch", tap, prev));
      return;
    }
    if (distance(prev, tap) > Math.max(42, this.config.movement * 2)) {
      this.report?.(summary("Taps too far apart", tap, prev));
      return;
    }
    this.ready = t + this.config.cooldown;
    this.report?.(summary("Matched", tap, prev));
    return n;
  }
}
