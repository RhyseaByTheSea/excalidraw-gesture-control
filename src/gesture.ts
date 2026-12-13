export const limits = {
  interval: 650,
  duration: 360,
  movement: 22,
  spread: 220,
  cooldown: 40,
  distance: 88,
  overlap: 40,
};
export type Limits = typeof limits;
// CSS pixels reported for one touch, independent of the tap timing preset.
export const contactLimits = { min: 32, max: 240, default: 120 };
export type FingerCount = 1 | 2 | 3;
type Point = { x: number; y: number; size?: number };
type Tap = Point & {
  count: number;
  end: number;
  duration: number;
  spread: number;
  viewport?: string;
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function summary(
  status: string,
  tap: Tap,
  prev: Tap | undefined,
  maxContact: number,
) {
  const samples = prev ? [prev, tap] : [tap];
  const count = samples.map((t) => t.count).join(" + ");
  const duration = samples.map((t) => Math.round(t.duration)).join("/");
  const spread = samples.map((t) => Math.round(t.spread)).join("/");
  const gap = prev ? tap.end - tap.duration - prev.end : 0;
  const timing = prev
    ? " · " +
      (gap < 0 ? "overlap " : "gap ") +
      Math.round(Math.abs(gap)) +
      " ms · offset " +
      Math.round(distance(prev, tap)) +
      " px"
    : "";
  const unit = count === "1" ? "finger" : "fingers";
  // Round up so even a fractional reading over the limit is clear.
  const sizes = samples.map((t) => Math.ceil(t.size ?? 0));
  const contact = sizes.some(Boolean)
    ? " · contact " + sizes.join("/") + " px · limit " + maxContact + " px"
    : "";
  return `${status} · ${count} ${unit}${contact} · tap ${duration} ms · spread ${spread} ms${timing}`;
}

class ContactGroup {
  readonly fingers = new Map<number, Point & { down: number }>();
  private sum = { x: 0, y: 0 };
  private spread = 0;
  widest = 0;
  peak = 0;
  constructor(
    readonly start: number,
    private viewport?: string,
  ) {}
  add(id: number, point: Point, time: number) {
    this.fingers.set(id, { ...point, down: time });
    this.peak = Math.max(this.peak, this.fingers.size);
    this.sum.x += point.x;
    this.sum.y += point.y;
    this.spread = time - this.start;
  }
  finish(end: number): Tap {
    return {
      x: this.sum.x / this.peak,
      y: this.sum.y / this.peak,
      count: this.peak,
      size: this.widest,
      end,
      duration: end - this.start,
      spread: this.spread,
      viewport: this.viewport,
    };
  }
}

export class Detector {
  private current?: ContactGroup;
  // Only fingers still lifting from the first tap. Never treat them as part of tap two.
  private trailing?: ContactGroup;
  private first?: Tap;
  private rejection?: string;
  private ready = -Infinity;
  constructor(
    private config: Limits & { maxContact?: number },
    private report?: (message: string) => void,
    private readViewport?: () => string | undefined,
  ) {}

  get active() {
    return !!this.current;
  }

  private get maxContact() {
    return this.config.maxContact ?? contactLimits.default;
  }

  private measure(group: ContactGroup, size = 0) {
    if (size > group.widest) group.widest = size;
    if (size > this.maxContact) this.reject("Wide contact");
  }

  get contacts() {
    return (
      (this.current?.fingers.size ?? 0) + (this.trailing?.fingers.size ?? 0)
    );
  }

  get blocked() {
    return this.active ? this.rejection : undefined;
  }

  tracks(id: number, time: number) {
    const contact =
      this.current?.fingers.get(id) ?? this.trailing?.fingers.get(id);
    return !!contact && time >= contact.down;
  }

  reset() {
    this.current = undefined;
    this.trailing = undefined;
    this.first = undefined;
    this.rejection = undefined;
    this.ready = -Infinity;
  }

  reject(reason: string) {
    if (this.active) this.rejection ??= reason;
    else this.first = undefined;
  }

  down(id: number, p: Point, t: number) {
    if (!this.current) {
      this.rejection = t < this.ready ? "Cooldown" : undefined;
      if (this.first && t < this.first.end) this.rejection = "Invalid timing";
      this.current = new ContactGroup(t, this.readViewport?.());
    }
    if (this.current.fingers.has(id) || this.trailing?.fingers.has(id)) {
      this.reject("Duplicate contact");
      return;
    }
    if (this.current.peak > this.current.fingers.size) {
      // A finger lifted and touched down again before the others had finished
      // lifting. Allow one brief handoff, then require two full matching groups.
      if (
        !this.rejection &&
        !this.trailing &&
        this.config.overlap > 0 &&
        (!this.first ||
          this.current.start - this.first.end > this.config.interval)
      ) {
        this.first = undefined;
        this.trailing = this.current;
        this.current = new ContactGroup(t, this.readViewport?.());
      } else this.reject("Rolling contact");
    }
    const group = this.current;
    group.add(id, p, t);
    this.measure(group, p.size);
    // During a handoff, the last up of tap one can arrive after all the
    // downs of tap two. Count each contact in its own tap. We still require
    // equal peaks, a bounded overlap and the first tap to finish lifting first.
    if (group.peak > 3 || (this.trailing && group.peak > this.trailing.peak))
      this.reject("Too many fingers");
    if (t - group.start > this.config.spread)
      this.reject("Fingers arrived too late");
  }

  move(id: number, p: Point) {
    const group = this.trailing?.fingers.has(id) ? this.trailing : this.current;
    const origin = group?.fingers.get(id);
    if (!group || !origin) return;
    this.measure(group, p.size);
    if (distance(origin, p) > this.config.movement)
      this.reject("Movement exceeded");
  }

  up(id: number, p: Point, t: number): FingerCount | undefined {
    const current = this.current;
    if (!current) return;
    this.move(id, p);
    if (this.trailing?.fingers.delete(id)) {
      if (this.trailing.fingers.size) return;
      this.first = this.trailing.finish(t);
      this.trailing = undefined;
      if (t - current.start > this.config.overlap)
        this.reject("Overlap too long");
      if (this.first.duration > this.config.duration)
        this.reject("Tap too long");
      if (t < current.start || this.first.duration < this.first.spread)
        this.reject("Invalid timing");
    } else {
      if (!current.fingers.delete(id)) return;
      if (this.trailing) this.reject("Rolling contact");
    }
    if (this.trailing || current.fingers.size) return;
    this.current = undefined;
    const tap = current.finish(t);
    const n = tap.count;
    const prev = this.first;
    this.first = undefined;
    const gap = prev ? current.start - prev.end : 0;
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
    if (tap.duration < tap.spread || tap.spread < 0)
      reason ??= "Invalid timing";
    if (reason || (n !== 1 && n !== 2 && n !== 3)) {
      this.report?.(
        summary(reason ?? "Invalid count", tap, prev, this.maxContact),
      );
      return;
    }
    if (!prev || gap > this.config.interval) {
      this.first = tap;
      this.report?.(
        summary(
          prev ? "Gap too long, restarting" : "First tap",
          tap,
          prev,
          this.maxContact,
        ),
      );
      return;
    }
    if (prev.count !== n) {
      this.report?.(
        summary("Finger count mismatch", tap, prev, this.maxContact),
      );
      return;
    }
    if (distance(prev, tap) > this.config.distance) {
      this.report?.(summary("Taps too far apart", tap, prev, this.maxContact));
      return;
    }
    this.ready = t + this.config.cooldown;
    this.report?.(summary("Matched", tap, prev, this.maxContact));
    return n;
  }
}
