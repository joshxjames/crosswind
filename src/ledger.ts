// Where loading and each frame spend their time, and what the scene holds
// and draws, for the benchmark (?bench) and the telemetry. Marks cost
// nothing worth measuring, so they are always taken.

// The steps of starting up, in order, with the milliseconds each took. Work
// other code did meanwhile (a load being waited for) counts to the step that
// was waiting.
export const steps: { step: string; ms: number }[] = [];
let last = typeof performance === "undefined" ? 0 : performance.now();
export function step(name: string) {
  const now = performance.now();
  steps.push({ step: name, ms: Math.round(now - last) });
  last = now;
}

// The parts of drawing a frame: total and worst milliseconds since reset.
export type Part = { total: number; worst: number };
export class Laps {
  parts = new Map<string, Part>();
  frames = 0;
  private from = 0;
  begin(now = performance.now()) {
    this.frames++;
    this.from = now;
  }
  // Charges the time since the last mark to a part.
  lap(name: string, now = performance.now()) {
    const ms = now - this.from;
    this.from = now;
    const p = this.parts.get(name);
    if (!p) this.parts.set(name, { total: ms, worst: ms });
    else {
      p.total += ms;
      p.worst = Math.max(p.worst, ms);
    }
  }
  reset() {
    this.parts.clear();
    this.frames = 0;
  }
  // Mean and worst milliseconds by part.
  report() {
    const round = (n: number) => Math.round(n * 100) / 100;
    return Object.fromEntries(
      [...this.parts].map(([name, p]) => [
        name,
        { mean: round(p.total / Math.max(1, this.frames)), worst: round(p.worst) },
      ]),
    );
  }
}
export const laps = new Laps();
