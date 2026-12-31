// Motion warping for parkour moves, and the walls a run can be taken along.
// Gameplay only: pure, deterministic and free of rendering. The figure is
// drawn from these plans in src/parkourPose.ts.
//
// A vault, a step over, a kong or a mantle from a run is planned once, when
// it starts, from the obstacle in front: where the feet take off, where the
// hands plant on its top edge and where the feet land beyond it (or on top,
// for a mantle). The capsule then follows a path that keeps it out of the
// obstacle, timed by the length of that path at the run's speed, and the
// clip is scrubbed by the move's progress, its own plant and release keys
// warped onto the move's: whatever the height, depth and distance of the
// obstacle within the move's range, the hands come down on its edge at the
// plant and leave it at the release, and the feet leave and arrive where the
// plan says.
import type { Player, Point } from "./controller";
import { solids, type Box } from "./world";

export type WarpKind =
  "StepOver" | "LowVault" | "HighVault" | "SprintVault" | "RunMantle";
export type Warp = {
  kind: WarpKind;
  // Where the feet take off, and the facing then.
  from: Point;
  facing: number;
  // Into the obstacle, a unit axis direction.
  x: number;
  z: number;
  top: number;
  // Along (x, z) from the take-off: the capsule's front reaching the near
  // face as it reaches the top (`rise`), its back clearing the far face
  // (`over`) and the landing (`length`).
  rise: number;
  over: number;
  length: number;
  // The height the capsule crosses at.
  clear: number;
  // Where the feet land, and whether that is on a floor: past a sheer drop
  // the move ends over the edge and falls from there.
  land: Point;
  floor: boolean;
  // Progress, 0 to 1, at which the capsule reaches the top and clears it.
  up: number;
  across: number;
  // Progress at which the hands plant on the edge and leave it.
  plant: number;
  release: number;
  // Where the wrists go while planted, in the world: both hands, or for a
  // speed vault or step over only the left.
  hands: { side: number; at: Point }[];
  tick: number;
  ticks: number;
  // Ground speed carried out of the move.
  exit: number;
};
// The capsule's radius (src/controller.ts `radius`, kept in step by a test:
// that module imports this one).
export const capsule = 0.32;
// Tuning per move: the ground speed the path is run at, slowest first, where
// on the edge the wrists go (in from it, up off it, apart), and where the
// plant and release fall, as fractions of the climb onto the top (`plant`)
// and of the crossing (`release`).
export const warpTuning: {
  [K in WarpKind]: {
    least: number;
    most: number;
    in: number;
    up: number;
    apart: number;
    two: boolean;
    plant: number;
    release: number;
  };
} = {
  StepOver: {
    least: 4,
    most: 7,
    in: 0.1,
    up: 0.045,
    apart: 0,
    two: false,
    plant: 0.85,
    release: 0.55,
  },
  LowVault: {
    least: 4.5,
    most: 8,
    in: 0.1,
    up: 0.045,
    apart: 0,
    two: false,
    plant: 0.85,
    release: 0.6,
  },
  HighVault: {
    least: 4.5,
    most: 8,
    in: 0.12,
    up: 0.045,
    apart: 0.2,
    two: true,
    plant: 0.9,
    release: 0.65,
  },
  SprintVault: {
    least: 7,
    most: 10,
    in: 0.14,
    up: 0.045,
    apart: 0.2,
    two: true,
    plant: 0.92,
    release: 0.6,
  },
  RunMantle: {
    least: 3,
    most: 4,
    in: 0.08,
    up: 0.045,
    apart: 0.24,
    two: true,
    plant: 0.3,
    release: 0.55,
  },
};
// Where each clip puts the hands down and takes them off, as phases of the
// clip (see src/clips.ts `vault` and src/moves/parkour.ts). The move's own
// plant and release are mapped onto these.
export const clipKeys: { [clip: string]: [number, number] } = {
  vault: [0.32, 0.62],
  kongVault: [0.38, 0.62],
  runMantle: [0.24, 0.72],
};
export const warpClip = (kind: WarpKind) =>
  kind === "RunMantle"
    ? "runMantle"
    : kind === "HighVault" || kind === "SprintVault"
      ? "kongVault"
      : "vault";
const top = (b: Box) => b.y + b.h / 2;
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
// The highest top under (x, z) no higher than `most`, or -Infinity.
function floorUnder(x: number, z: number, most: number, skip: Box) {
  let best = -Infinity;
  for (const b of solids) {
    if (b === skip || b.angle) continue;
    if (Math.abs(x - b.x) > b.w / 2 || Math.abs(z - b.z) > b.d / 2) continue;
    const h = top(b);
    if (h <= most + 0.01 && h > best) best = h;
  }
  return best;
}
// The plan for a move over (or onto) box b, faced along (x, z), from the
// feet at `from` moving at `speed`.
export function plan(
  kind: WarpKind,
  from: Point,
  facing: number,
  b: Box,
  x: number,
  z: number,
  speed: number,
): Warp {
  const T = warpTuning[kind],
    h = top(b),
    depth = Math.abs(x * b.w + z * b.d),
    near = (b.x - from.x) * x + (b.z - from.z) * z - depth / 2,
    mantle = kind === "RunMantle";
  const rise = Math.max(0, near - capsule - 0.03),
    clear = h + (mantle ? 0.02 : 0.06),
    over = mantle ? near + capsule + 0.12 : near + depth + capsule + 0.03;
  // Beyond the far face the feet land on the floor there, a stride out; a
  // mantle stands on the top.
  let length = mantle ? over + 0.05 : over + 0.3 + 0.05 * speed,
    land = { x: from.x + x * length, y: clear, z: from.z + z * length },
    floor = mantle;
  if (mantle) land.y = h;
  else {
    const under = floorUnder(land.x, land.z, h, b);
    if (under >= h - 1.6) {
      land.y = under;
      floor = true;
    } else length = over;
    land = { x: from.x + x * length, y: land.y, z: from.z + z * length };
  }
  // Path lengths of the climb onto the top, the crossing and the descent.
  const a = Math.hypot(rise, clear - from.y),
    c = Math.hypot(length - over, clear - land.y),
    total = a + (over - rise) + c,
    v = Math.min(T.most, Math.max(T.least, speed)),
    up = a / total,
    across = (a + over - rise) / total;
  // The wrists on the near edge, in line with the body, either side of it.
  const right = { x: z, z: -x },
    at = (side: number) => ({
      x: from.x + x * (near + T.in) + right.x * side * T.apart,
      y: h + T.up,
      z: from.z + z * (near + T.in) + right.z * side * T.apart,
    });
  const plant = up * T.plant;
  return {
    kind,
    from: { ...from },
    facing,
    x,
    z,
    top: h,
    rise,
    over,
    length,
    clear,
    land,
    floor,
    up,
    across,
    plant,
    release: up + (across - up) * T.release,
    hands: (T.two ? [-1, 1] : [-1]).map((side) => ({ side, at: at(side) })),
    tick: 0,
    ticks: Math.max(14, Math.ceil(total / (v / 60))),
    exit: kind === "SprintVault" ? 8 : mantle ? Math.min(4, speed) : 4,
  };
}
// Where the capsule's feet are at progress k: up to the top over the take
// off, across at the crossing height and down to the landing, at an even
// speed along the path. Kept out of the obstacle: the capsule is above its
// top whenever it overlaps it from above.
export function body(w: Warp, k: number): Point {
  const t = Math.min(1, Math.max(0, k));
  let f: number, y: number;
  if (t < w.up) {
    const u = t / w.up;
    f = w.rise * u;
    y = w.from.y + (w.clear - w.from.y) * (1 - (1 - u) * (1 - u));
  } else if (t < w.across) {
    f = w.rise + ((w.over - w.rise) * (t - w.up)) / (w.across - w.up);
    y = w.clear;
  } else {
    const u = w.across < 1 ? (t - w.across) / (1 - w.across) : 1;
    f = w.over + (w.length - w.over) * u;
    y = w.clear + (w.land.y - w.clear) * u * u;
  }
  return { x: w.from.x + w.x * f, y, z: w.from.z + w.z * f };
}
// The facing at progress k: turned from the take-off to square on to the
// obstacle by the time the hands plant.
export function facingAt(w: Warp, k: number) {
  const goal = Math.atan2(w.x, w.z),
    d = Math.atan2(Math.sin(goal - w.facing), Math.cos(goal - w.facing));
  return w.facing + d * smooth(w.plant > 0 ? k / w.plant : 1);
}
// The phase of the move's clip at progress k: the clip's own plant and
// release keys land on the move's.
export function clipPhase(w: Warp, k: number) {
  const [p, r] = clipKeys[warpClip(w.kind)],
    t = Math.min(1, Math.max(0, k));
  if (t < w.plant) return w.plant > 0 ? (p * t) / w.plant : p;
  if (t < w.release)
    return p + ((r - p) * (t - w.plant)) / (w.release - w.plant);
  return r + ((1 - r) * (t - w.release)) / (1 - w.release || 1);
}
// How firmly the hands are planted at progress k: easing on over the last
// `fade` before the plant and off over the `fade` after the release.
export function planted(w: Warp, k: number, fade = 0.06) {
  return (
    Math.min(1, Math.max(0, 1 - (w.plant - k) / fade)) *
    Math.min(1, Math.max(0, 1 - (k - w.release) / fade))
  );
}
// How much of the figure's placement the hands own at progress k: easing in
// from the take-off to the plant, all of it while planted, easing out to the
// landing.
export function handWeight(w: Warp, k: number) {
  if (k <= w.plant) return smooth(w.plant > 0 ? k / w.plant : 1);
  if (k <= w.release) return 1;
  return 1 - smooth((k - w.release) / (1 - w.release || 1));
}

// A wall to run along: found when jump is pressed running at a shallow angle
// into a wall beside the path. `side` is the way along it, as in
// src/traversal.ts: 1 to the right facing the wall ((z, -x)), -1 to the left.
// Running between `least` and `most` of a right angle into it (as the sine
// of the angle; pressed against it, `touch`, parallel will do), at least `speed` m/s, within `reach` m of its face, with
// `ahead` m of it still to run along and `tall` m of it above the feet.
export const wallRunTuning = {
  least: 0.04,
  // Up to about 67 degrees into the wall.
  most: 0.92,
  speed: 3.5,
  // How far off the wall a jump can still take to it.
  reach: 2.2,
  ahead: 1.5,
  tall: 2.2,
  // Closer than this to the face, running straight along it is enough.
  touch: 1.4,
  // Ticks of the run (src/traversal.ts keeps 40), and how far it holds
  // the body from the face.
  standoff: 0.42,
  // Most the body is drawn in towards the face each tick.
  pull: 0.07,
  // Off the end of a run without the grab key: the most speed kept along the
  // wall, and the push out from it, m/s.
  off: 7,
  out: 1.2,
};
export function runWall(p: Point & { vx: number; vz: number }) {
  const W = wallRunTuning,
    speed = Math.hypot(p.vx, p.vz);
  if (speed < W.speed) return;
  const ux = p.vx / speed,
    uz = p.vz / speed;
  let best: { b: Box; x: number; z: number; side: number } | undefined,
    nearest = W.reach;
  for (const b of solids) {
    if (b.angle || b.feature || b.w >= 100 || b.d >= 100) continue;
    if (top(b) - p.y < W.tall || b.y - b.h / 2 > p.y + 0.3) continue;
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const into = ux * x + uz * z,
        gap =
          (b.x - p.x) * x + (b.z - p.z) * z - Math.abs(x * b.w + z * b.d) / 2;
      if (gap < capsule - 0.01 || gap >= nearest || into > W.most) continue;
      // Pressed against the face, the wall has taken the speed into it:
      // running along it is enough.
      if (into < (gap < W.touch ? -W.least : W.least)) continue;
      // Along the face: where the player is, and how much is left ahead.
      const side = Math.sign(ux * z - uz * x) || 1,
        span = Math.abs(z * b.w + x * b.d) / 2,
        along = ((p.x - b.x) * z - (p.z - b.z) * x) * side;
      if (along < -span || along + W.ahead > span) continue;
      nearest = gap;
      best = { b, x, z, side };
    }
  }
  return best;
}
// How far the body leans out from the wall while running along it, in
// degrees: 35 at a jog, up to 55 at a sprint.
export function wallRoll(speed: number) {
  return 35 + 20 * Math.min(1, Math.max(0, (speed - 4) / 5));
}
// The clip phase of a warped move or an aerial, for the animator to scrub
// by instead of the clock, or nothing (src/characterMotion.ts).
export function parkourStep(p: Player) {
  const w = p.tr.grip?.warp;
  if (w) return clipPhase(w, w.tick / w.ticks);
  if ((p.state === "Aerial" || p.state === "AerialRight") && p.flipTicks)
    return 1 - p.flip / p.flipTicks;
}
