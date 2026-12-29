import type { Vec } from "./skeleton";

// The player's hood: down about the shoulders unless it is pulled up to
// hide the face. Pure, so it steps with the 60 Hz combat tick.
export const hoodTuning = {
  // Ticks to pull it up or push it back.
  ticks: 40,
  // How far a guard who is not already after the player knows them at with
  // the hood up, as a fraction of its sight.
  sight: 0.75,
  // How far through the pull the hair is covered.
  covers: 0.55,
};
export class Hood {
  up = false;
  // 0 down, 1 up.
  pos = 0;
  toggle() {
    this.up = !this.up;
  }
  step() {
    const d = 1 / hoodTuning.ticks;
    this.pos = this.up ? Math.min(1, this.pos + d) : Math.max(0, this.pos - d);
  }
  get moving() {
    return this.pos > 0 && this.pos < 1;
  }
  // A fraction of the usual range, once it is right up.
  get sight() {
    return this.pos === 1 ? hoodTuning.sight : 1;
  }
}

// The hood laid back: the model's own hood, turned about the nape and
// flattened into a cowl between the shoulders. `t` is how far it is up, so
// it swings over the crown as it is pulled on. The model's frame: feet at
// the origin, Y up, Z forward, 1.81 m tall.
export const cowl = {
  // The nape it turns about, and the height the collar below stays put.
  y: 1.585,
  z: -0.1,
  collar: 1.55,
  reach: 0.09,
  turn: 2.75,
  // How flat it lies, along its height and its depth, and how much wider.
  height: 0.8,
  depth: 0.42,
  wide: 1.12,
};
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
export function foldHood(v: Vec, n: Vec, t: number): [Vec, Vec] {
  const c = cowl,
    down = (1 - smooth(t)) * smooth((v[1] - c.collar) / c.reach);
  if (!down) return [v, n];
  const a = -c.turn * down,
    cos = Math.cos(a),
    sin = Math.sin(a),
    flat = (k: number) => 1 + (k - 1) * down,
    y = (v[1] - c.y) * flat(c.height),
    z = (v[2] - c.z) * flat(c.depth);
  // A turn about X that takes up to back.
  return [
    [v[0] * flat(c.wide), c.y + y * cos - z * sin, c.z + y * sin + z * cos],
    [n[0], n[1] * cos - n[2] * sin, n[1] * sin + n[2] * cos],
  ];
}
