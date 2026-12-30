// The figure through parkour moves, fitted after the clip is sampled: drawn
// only, nothing here moves the player.
//  - Vaults and mantles from a run (src/parkourWarp.ts): the figure is
//    placed so that its hands come down on the obstacle's edge, and held so
//    while they are planted, the wrists fitted to the plant points by IK.
//  - Wall runs: the body rolls out from the wall about the line of the run,
//    the feet set on the face and the arm on the wall's side reaching to it.
//  - Front flips and aerials: the hands are kept a clearance above the
//    ground under the figure, tucked in to the shins or up by the shoulders.
import type { Player, Point } from "./controller";
import { floorAt } from "./characterMotion";
import { handWeight, planted, wallRoll, type Warp } from "./parkourWarp";
import { index, reach, solve, type Pose, type Rig, type Vec } from "./skeleton";
import type { Box } from "./world";

// How high above the ground the hands stay through a flip or an aerial,
// and over how much more the tuck eases in, in metres.
export const flipClear = { hand: 0.3, band: 0.12 };
// Through a wall run: how far the ankles keep off the face, how far in
// front of the shoulder and above it the wall-side hand reaches to it.
export const wallReach = {
  ankle: 0.07,
  ahead: 0.25,
  up: 0.1,
  palm: 0.05,
  // How far past the face the figure's origin is drawn, so that with the
  // body leaning out the hips are close enough for the feet to reach it.
  sink: 0.18,
};
// The figure's placement: an offset from the player in the world, and a roll
// in radians about its forward axis, positive turning its up axis to its left.
export type Placement = { x: number; y: number; z: number; roll: number };
// Model space to the world, drawn at `o`, turned to `facing` and rolled, as
// src/babylon.ts draws the figure (yaw, then roll about the forward axis).
export function toWorld(o: Point, facing: number, roll: number, v: Vec): Vec {
  const c = Math.cos(roll),
    s = Math.sin(roll),
    x = v[0] * c - v[1] * s,
    y = v[0] * s + v[1] * c;
  return [
    o.x + x * Math.cos(facing) + v[2] * Math.sin(facing),
    o.y + y,
    o.z - x * Math.sin(facing) + v[2] * Math.cos(facing),
  ];
}
export function toModel(o: Point, facing: number, roll: number, w: Vec): Vec {
  const dx = w[0] - o.x,
    dz = w[2] - o.z,
    x = dx * Math.cos(facing) - dz * Math.sin(facing),
    y = w[1] - o.y,
    z = dx * Math.sin(facing) + dz * Math.cos(facing),
    c = Math.cos(roll),
    s = Math.sin(roll);
  return [x * c + y * s, -x * s + y * c, z];
}
const hands = [index.LeftHand, index.RightHand],
  feet = [index.LeftFoot, index.RightFoot];
const flipping = new Set(["Flip", "Aerial", "AerialRight"]);
// Where the figure goes for the hands to be on their plant points at
// progress k of a warped move, with the clip's pose: the middle of the
// clip's planted hands put on the middle of the plant points.
export function warpOrigin(rig: Rig, pose: Pose, w: Warp, facing: number) {
  const at = solve(rig, pose).at,
    n = w.hands.length,
    mid: Vec = [0, 0, 0],
    goal = { x: 0, y: 0, z: 0 };
  for (const h of w.hands) {
    const j = at[hands[h.side < 0 ? 0 : 1]];
    for (let i = 0; i < 3; i++) mid[i] += j[i] / n;
    goal.x += h.at.x / n;
    goal.y += h.at.y / n;
    goal.z += h.at.z / n;
  }
  const o = toWorld({ x: 0, y: 0, z: 0 }, facing, 0, mid);
  return { x: goal.x - o[0], y: goal.y - o[1], z: goal.z - o[2] };
}
export class ParkourPose {
  private warped = { x: 0, y: 0, z: 0 };
  // The wall-run lean: how far in it is, and the wall it was last on.
  private lean = 0;
  private wall?: {
    b: Box;
    x: number;
    z: number;
    side: number;
    roll: number;
    gap: number;
  };
  apply(
    rig: Rig,
    pose: Pose,
    p: Player,
    dt: number,
    ground?: number,
  ): Placement {
    const g = p.tr.grip,
      w = g?.warp;
    if (w) this.vault(rig, pose, p, w);
    else {
      // A move cut short eases back onto the player.
      const k = Math.exp(-14 * dt);
      this.warped.x *= k;
      this.warped.y *= k;
      this.warped.z *= k;
    }
    const lean = this.wallRun(rig, pose, p, dt);
    if (flipping.has(p.state) && !g) this.tuck(rig, pose, p, ground);
    return {
      x: this.warped.x + lean.x,
      y: this.warped.y,
      z: this.warped.z + lean.z,
      roll: lean.roll,
    };
  }
  private vault(rig: Rig, pose: Pose, p: Player, w: Warp) {
    const k = w.tick / w.ticks,
      o = warpOrigin(rig, pose, w, p.facing),
      share = handWeight(w, k);
    this.warped = {
      x: (o.x - p.x) * share,
      y: (o.y - p.y) * share,
      z: (o.z - p.z) * share,
    };
    const hold = planted(w, k);
    if (hold <= 0) return;
    const at = {
      x: p.x + this.warped.x,
      y: p.y + this.warped.y,
      z: p.z + this.warped.z,
    };
    for (const h of w.hands)
      reach(
        rig,
        pose,
        hands[h.side < 0 ? 0 : 1],
        toModel(at, p.facing, 0, [h.at.x, h.at.y, h.at.z]),
        [h.side * 0.6, 0, -0.8],
        hold,
      );
  }
  private wallRun(rig: Rig, pose: Pose, p: Player, dt: number) {
    const g = p.tr.grip,
      on = !!g && p.state === "WallRun";
    if (on) {
      const b = g.b,
        gap = (b.x - p.x) * g.x + (b.z - p.z) * g.z - face(b, g.x, g.z);
      this.wall = {
        b,
        x: g.x,
        z: g.z,
        // The wall on the figure's right (1) or left (-1).
        side:
          Math.sign(g.x * Math.cos(p.facing) - g.z * Math.sin(p.facing)) || 1,
        roll: (wallRoll(g.reach) * Math.PI) / 180,
        gap,
      };
    }
    this.lean += ((on ? 1 : 0) - this.lean) * (1 - Math.exp(-12 * dt));
    const wall = this.wall;
    if (!wall || this.lean < 0.002) return { x: 0, z: 0, roll: 0 };
    const e = this.lean * this.lean * (3 - 2 * this.lean),
      // Up tilts away from the wall: to the left with the wall on the right.
      roll = wall.side * wall.roll * e,
      shift = Math.max(0, wall.gap + wallReach.sink) * e,
      o = { x: p.x + wall.x * shift, y: p.y, z: p.z + wall.z * shift },
      plane = face(wall.b, wall.x, wall.z, true),
      into = (v: Vec) => v[0] * wall.x + v[2] * wall.z - plane;
    // The feet on the face: the lower one set on it, the other kept out.
    let at = solve(rig, pose).at;
    const low = at[feet[0]][1] < at[feet[1]][1] ? 0 : 1;
    feet.forEach((foot, i) => {
      const v = toWorld(o, p.facing, roll, at[foot]),
        d = into(v) + wallReach.ankle;
      if (i !== low && d < 0) return;
      const goal: Vec = [v[0] - wall.x * d, v[1], v[2] - wall.z * d];
      reach(rig, pose, foot, toModel(o, p.facing, roll, goal), [0, 0.2, 1], e);
    });
    // The wall-side hand reaches to the face ahead of the shoulder.
    at = solve(rig, pose).at;
    const right = wall.side > 0,
      shoulder = toWorld(
        o,
        p.facing,
        roll,
        at[right ? index.RightUpperArm : index.LeftUpperArm],
      ),
      d = into(shoulder) + wallReach.palm,
      goal: Vec = [
        shoulder[0] - wall.x * d + Math.sin(p.facing) * wallReach.ahead,
        shoulder[1] + wallReach.up,
        shoulder[2] - wall.z * d + Math.cos(p.facing) * wallReach.ahead,
      ];
    reach(
      rig,
      pose,
      right ? index.RightHand : index.LeftHand,
      toModel(o, p.facing, roll, goal),
      [wall.side * 0.4, -0.6, -0.6],
      0.9 * e,
    );
    return { x: wall.x * shift, z: wall.z * shift, roll };
  }
  // Each hand kept `flipClear.hand` above the ground under the figure: to
  // the knee on its side when that and the shoulder are clear, else up from
  // the shoulder.
  private tuck(rig: Rig, pose: Pose, p: Player, ground?: number) {
    const floor = Math.max(ground ?? -Infinity, floorAt(p.x, p.z, p.y, 0.05));
    if (!Number.isFinite(floor)) return;
    const base = p.y + this.warped.y,
      clear = floor + flipClear.hand - base;
    hands.forEach((hand, i) => {
      const at = solve(rig, pose).at,
        y = at[hand][1];
      if (y >= clear + flipClear.band) return;
      const shoulder = at[i ? index.RightUpperArm : index.LeftUpperArm],
        knee = at[i ? index.RightLowerLeg : index.LeftLowerLeg],
        target: Vec =
          Math.min(shoulder[1], knee[1]) >= clear + 0.02
            ? [knee[0], knee[1] + 0.04, knee[2]]
            : [shoulder[0], shoulder[1] + 0.42, shoulder[2]];
      reach(
        rig,
        pose,
        hand,
        target,
        [i ? 0.6 : -0.6, -0.6, -0.4],
        Math.min(1, (clear + flipClear.band - y) / flipClear.band),
      );
    });
  }
}
// How far a box's face, held facing (x, z), is along (x, z) from its
// middle, or with `plane` the face's own coordinate along (x, z).
function face(b: Box, x: number, z: number, plane = false) {
  const half = Math.abs(x * b.w + z * b.d) / 2;
  return plane ? b.x * x + b.z * z - half : half;
}
