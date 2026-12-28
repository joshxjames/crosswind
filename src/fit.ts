// Fits the Auto graphics level to the machine, kept free of the browser so
// that it can be unit tested.
//
// Lowering the resolution (Governor, src/profile.ts) only helps when the GPU
// is the limit. A laptop on battery is often held up by its processor
// instead, handing over draw calls, and then only drawing less helps. So
// Auto also moves between tiers, by the frame times the machine really
// gives, and remembers where it settled for the next visit.
import type { Tier } from "./quality";
import { tiers } from "./quality";

// Slower than this (about 45 frames a second) is worth a lower tier, and
// this slow is worth two.
export const slowFrame = 22,
  verySlowFrame = 40;
// A frame at pace whose work leaves this much room could carry more.
const fastFrame = 17.9,
  lightWork = 7;
// Play to let pass after a change, to measure over, and to run smoothly
// before a higher tier is offered, in milliseconds.
export const settle = 2_000,
  span = 3_000,
  proof = 20_000;
// How long to leave things be after a lower tier did not help.
const rest = 60_000;

// Integrated graphics start a tier down: they share the processor's power
// and memory. Measuring corrects the guess either way.
export const integrated = (renderer: string) =>
  /intel(?!.*\barc\b)|radeon(\(tm\))? (vega )?\d* ?(m )?graphics|vega|adreno|mali|powervr/i.test(
    renderer,
  );
export function startTier(renderer: string, software: boolean): Tier {
  if (software) return "low";
  return integrated(renderer) ? "light" : "medium";
}

export class Fitter {
  private wait = settle;
  private time = 0;
  private frames = 0;
  private busy = 0;
  private smooth = 0;
  // The highest tier still worth trying: one that ran slow is not retried
  // until the next visit.
  private ceiling = tiers.length - 1;
  // The tier and frame time before the last drop, until it is judged.
  private trial?: { from: Tier; frame: number };
  // Whether the processor, not the GPU, fills the frame.
  processor = false;
  constructor(public tier: Tier) {}
  // Start measuring afresh, as after a loading screen. A longer rest that
  // is under way goes on.
  restart() {
    this.wait = Math.max(this.wait, settle);
    this.time = this.frames = this.busy = 0;
  }
  // Feed one frame: the gap since the last, the milliseconds of work in it,
  // and whether lowering the resolution has nothing more to give. Returns
  // true when the tier changed.
  step(interval: number, work: number, resolutionSpent: boolean) {
    // Not rendering: a tab switch, a pause or a one-off hitch.
    if (interval > 250) return false;
    if (this.wait > 0) {
      this.wait -= interval;
      return false;
    }
    this.time += interval;
    this.busy += work;
    this.frames++;
    if (this.time < span) return false;
    const frame = this.time / this.frames,
      busy = this.busy / this.frames;
    this.time = this.frames = this.busy = 0;
    this.processor = frame > slowFrame && busy > frame * 0.6;
    const trial = this.trial;
    this.trial = undefined;
    // Mostly idle and no faster for the drop: the display or the browser
    // sets the pace (30 Hz, a power saver), so give the looks back.
    if (trial && !this.processor && frame > trial.frame * 0.92) {
      this.tier = trial.from;
      this.ceiling = tiers.indexOf(trial.from);
      this.restart();
      this.wait = rest;
      return true;
    }
    this.smooth =
      frame < fastFrame && busy < lightWork ? this.smooth + span : 0;
    const at = tiers.indexOf(this.tier);
    if (frame <= slowFrame || !at) return false;
    // The GPU is the limit: let the resolution go first.
    if (!this.processor && !resolutionSpent) return false;
    this.trial = { from: this.tier, frame };
    this.ceiling = Math.max(0, at - (frame > verySlowFrame ? 2 : 1));
    this.tier = tiers[this.ceiling];
    this.restart();
    return true;
  }
  // On entering play, when a loading screen is due anyway: go up a tier if
  // the last stretch ran smoothly with room to spare. Returns true if so.
  climb() {
    const at = tiers.indexOf(this.tier);
    if (this.smooth < proof || at >= this.ceiling) return false;
    this.tier = tiers[at + 1];
    this.smooth = 0;
    this.trial = undefined;
    this.restart();
    return true;
  }
}

// Where Auto settled, kept apart from the save: it belongs to the machine
// (and the GPU the browser chose), not to the player's progress.
const key = "crosswind.fit";
type Store = Pick<Storage, "getItem" | "setItem">;
export function recall(store: Store, renderer: string): Tier | undefined {
  try {
    const kept = JSON.parse(store.getItem(key) ?? "null");
    if (kept?.renderer === renderer && tiers.includes(kept.tier))
      return kept.tier;
  } catch {
    // Blocked or damaged storage: measure again.
  }
  return undefined;
}
export function remember(store: Store, renderer: string, tier: Tier) {
  try {
    store.setItem(key, JSON.stringify({ renderer, tier }));
  } catch {
    // Not kept: the next visit measures again.
  }
}
