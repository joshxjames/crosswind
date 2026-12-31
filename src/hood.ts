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
  // Up, it stands clear of the crown of the head, which showed through it.
  if (t > 0)
    v = [v[0], v[1] + 0.012 * smooth(t) * smooth((v[1] - 1.7) / 0.08), v[2]];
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
  const p: Vec = [
      v[0] * flat(c.wide),
      c.y + y * cos - z * sin,
      c.z + y * sin + z * cos,
    ],
    m: Vec = [n[0], n[1] * cos - n[2] * sin, n[1] * sin + n[2] * cos];
  // Falling back it is in the air till near the end.
  return settle(p, m, v, smooth(1 - t / 0.45));
}
// Cloth, laid back, hangs by its own weight. The turn alone leaves the
// crown standing out behind with the peak of the brim cocked up off its end,
// and the brim's two sides stood up by the ears. So the crown folds over
// where it leaves the back, the peak hanging down between the shoulders, and
// the sides slump on to them.
export const drape = {
  // The crease the crown folds over, folded back as above, and how far
  // round it goes for the middle of the hood, from the back of the crown
  // forward to the brim.
  y: 1.45,
  z: -0.165,
  turn: 1.5,
  // How much longer the crown hangs than the flattened cowl is deep.
  long: 1.5,
  // Above this height the sides slump: how much of their height is left and
  // how far out they go for each metre lost.
  brim: 1.54,
  left: 0.12,
  out: 0.2,
};
function settle(p: Vec, n: Vec, from: Vec, down: number): [Vec, Vec] {
  const d = drape,
    // The crown, from the back of the head forward and up off the sides.
    crown =
      down * smooth((from[1] - 1.66) / 0.1) * smooth((from[2] + 0.12) / 0.1);
  let [x, y, z] = p,
    m = n;
  if (crown > 0) {
    const a = d.turn * crown,
      cos = Math.cos(a),
      sin = Math.sin(a),
      long = 1 + (d.long - 1) * crown,
      dy = y - d.y,
      dz = (z - d.z) * long;
    // Back goes down, and up goes back.
    y = d.y + dy * cos + dz * sin;
    z = d.z + dz * cos - dy * sin;
    m = [n[0], n[1] * cos + n[2] * sin, n[2] * cos - n[1] * sin];
  }
  const over = (y - d.brim) * down;
  if (over > 0) {
    const lost = over * (1 - d.left);
    y -= lost;
    x += Math.sign(x) * lost * d.out * smooth(Math.abs(x) / 0.06);
  }
  return [[x, y, z], m];
}
