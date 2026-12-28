// Frame timing, kept free of the browser so that it can be unit tested.

// A ring of the most recent samples with the usual summaries.
export class Meter {
  private ring: Float64Array;
  private filled = 0;
  private at = 0;
  constructor(size = 240) {
    this.ring = new Float64Array(size);
  }
  add(value: number) {
    this.ring[this.at] = value;
    this.at = (this.at + 1) % this.ring.length;
    if (this.filled < this.ring.length) this.filled++;
  }
  get count() {
    return this.filled;
  }
  get mean() {
    let sum = 0;
    for (let i = 0; i < this.filled; i++) sum += this.ring[i];
    return this.filled ? sum / this.filled : 0;
  }
  get max() {
    let top = 0;
    for (let i = 0; i < this.filled; i++) top = Math.max(top, this.ring[i]);
    return top;
  }
  // The value that `fraction` of the samples do not exceed.
  quantile(fraction: number) {
    if (!this.filled) return 0;
    const sorted = Array.from(this.ring.subarray(0, this.filled)).sort(
      (a, b) => a - b,
    );
    return sorted[
      Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))
    ];
  }
  reset() {
    this.filled = this.at = 0;
  }
}
export const sections = ["frame", "sim", "draw", "hud"] as const;
export type Section = (typeof sections)[number];
// Times named parts of a frame. `frame` is the gap between frames, the
// others are the work done inside one.
export class Profiler {
  meters = Object.fromEntries(sections.map((s) => [s, new Meter()])) as Record<
    Section,
    Meter
  >;
  // Milliseconds of work in the last frame closed.
  work = 0;
  private started = 0;
  private spent: Partial<Record<Section, number>> = {};
  constructor(private clock: () => number = () => performance.now()) {}
  // Start timing. Each end() charges the time since the last mark to a
  // section, and a section may be charged several times in one frame.
  begin() {
    // Work charged while no frame was being recorded is dropped.
    this.spent = {};
    this.started = this.clock();
  }
  end(section: Section) {
    const now = this.clock();
    this.spent[section] = (this.spent[section] ?? 0) + now - this.started;
    this.started = now;
  }
  // Close the frame: record its sections and the gap since the last frame.
  commit(interval: number) {
    this.meters.frame.add(interval);
    this.work = Object.values(this.spent).reduce((a, b) => a + b, 0);
    for (const s of sections)
      if (s !== "frame") this.meters[s].add(this.spent[s] ?? 0);
    this.spent = {};
  }
  reset() {
    for (const s of sections) this.meters[s].reset();
  }
  report() {
    const round = (n: number) => Math.round(n * 100) / 100;
    return Object.fromEntries(
      sections.map((s) => {
        const m = this.meters[s];
        return [
          s,
          {
            mean: round(m.mean),
            p95: round(m.quantile(0.95)),
            p99: round(m.quantile(0.99)),
            max: round(m.max),
            samples: m.count,
          },
        ];
      }),
    ) as Record<Section, Summary>;
  }
}
export type Summary = {
  mean: number;
  p95: number;
  p99: number;
  max: number;
  samples: number;
};

// Adaptive resolution. When frames run long the picture is drawn at a lower
// resolution and scaled up, and it sharpens again once there is headroom.
// `scale` is the hardware scaling level: 1 is native, 2 is half each way.
export class Governor {
  scale: number;
  private slow = 0;
  private slowSum = 0;
  private fast = 0;
  // Fast frames needed before sharpening, and frames since the last time.
  private patience = 240;
  private since = Infinity;
  // After a step down: frames left to judge it, and what it must beat.
  private trial = 0;
  private trialSum = 0;
  private before = 0;
  // Frames to sit out after a step down that did not help.
  private hold = 0;
  constructor(
    readonly base = 1,
    readonly limit = 2,
    readonly target = 1000 / 60,
  ) {
    this.scale = base;
  }
  // Nothing more to gain for now: at the limit, or the last step down did
  // not help.
  get spent() {
    return this.scale >= this.limit || this.hold > 0;
  }
  // Feed one frame interval in milliseconds. Returns true when the scale
  // changed. A change needs about a second of agreement, so one hitch or a
  // background tab does not move it.
  step(interval: number) {
    // Ignore gaps that are not rendering: tab switches and pauses.
    if (interval > 250) return false;
    this.since++;
    if (this.hold) {
      this.hold--;
      return false;
    }
    // Judge the last step down. Frames that are slow for another reason,
    // such as a 30 Hz display or a throttled tab, do not get faster at a
    // lower resolution. Undo the step and stop trying for a while.
    if (this.trial) {
      this.trialSum += interval;
      if (--this.trial) return false;
      if (this.trialSum / 45 > this.before * 0.92) {
        this.scale = Math.max(this.base, this.scale - 0.25);
        this.hold = 3600;
        this.slow = this.fast = this.slowSum = 0;
        return true;
      }
      return false;
    }
    if (interval > this.target * 1.25) {
      this.slow++;
      this.slowSum += interval;
      this.fast = 0;
    } else if (interval < this.target * 1.08) {
      this.fast++;
      this.slow = this.slowSum = 0;
    } else this.slow = this.fast = this.slowSum = 0;
    if (this.slow >= 45 && this.scale < this.limit) {
      this.before = this.slowSum / this.slow;
      this.scale = Math.min(this.limit, this.scale + 0.25);
      this.slow = this.slowSum = 0;
      this.trial = 45;
      this.trialSum = 0;
      // Sharpening just made it slow again: wait longer before retrying.
      if (this.since < 600) this.patience = Math.min(3840, this.patience * 2);
      return true;
    }
    // Sharpening is slower than softening, to avoid hunting.
    if (this.fast >= this.patience && this.scale > this.base) {
      this.scale = Math.max(this.base, this.scale - 0.25);
      this.fast = 0;
      this.since = 0;
      return true;
    }
    return false;
  }
}
