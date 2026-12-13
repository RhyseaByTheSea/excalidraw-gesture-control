export const limits = {
  interval: 350,
  duration: 185,
  movement: 12,
  spread: 85,
  cooldown: 400,
};
export type Limits = typeof limits;
type Point = { x: number; y: number };
type Tap = Point & { count: number; end: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class Detector {
  private fingers = new Map<number, Point>();
  private first?: Tap;
  private start = 0;
  private count = 0;
  private sum = { x: 0, y: 0 };
  private invalid = false;
  private ready = -Infinity;
  constructor(
    private config: Limits,
    private report: (reason: string) => void = () => {},
  ) {}
  reject(reason = "Interrupted") {
    if (!this.invalid && this.fingers.size && this.count >= 2)
      this.report(reason);
    this.invalid = true;
    this.first = undefined;
  }
  down(id: number, p: Point, t: number, allowed = true) {
    if (!this.fingers.size) {
      this.invalid = false;
      this.count = 0;
      this.sum = { x: 0, y: 0 };
      this.start = t;
    }
    if (
      !allowed ||
      t < this.ready ||
      this.count !== this.fingers.size ||
      this.fingers.has(id) ||
      this.count >= 3 ||
      t - this.start > this.config.spread
    )
      this.reject("Contact timing or count");
    this.fingers.set(id, p);
    this.count++;
    this.sum.x += p.x;
    this.sum.y += p.y;
  }
  move(id: number, p: Point) {
    const origin = this.fingers.get(id);
    if (origin && distance(origin, p) > this.config.movement)
      this.reject("Movement exceeded");
  }
  up(id: number, p: Point, t: number): 2 | 3 | undefined {
    if (!this.fingers.has(id)) return;
    this.move(id, p);
    this.fingers.delete(id);
    if (this.fingers.size) return;
    const n = this.count;
    if (
      this.invalid ||
      t - this.start > this.config.duration ||
      t < this.start ||
      (n !== 2 && n !== 3)
    ) {
      this.reject("Check timing, finger count or cooldown");
      return;
    }
    const tap = { x: this.sum.x / n, y: this.sum.y / n, count: n, end: t };
    const prev = this.first;
    if (
      prev &&
      prev.count === n &&
      this.start >= prev.end &&
      this.start - prev.end <= this.config.interval &&
      distance(prev, tap) <= Math.max(42, this.config.movement * 2)
    ) {
      this.first = undefined;
      this.ready = t + this.config.cooldown;
      return n;
    }
    this.report(prev ? "Pair mismatch or timeout" : n + " fingers • first tap");
    this.first = tap;
  }
}
