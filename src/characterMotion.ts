import type { Motion } from "./animator";
import type { Combat } from "./combat";
import type { Player } from "./controller";
import type { Agent } from "./patrol";
import { index, reach, solve, type Pose, type Rig, type Vec } from "./skeleton";
import { solids } from "./world";
import { shimmyPhase } from "./traversal";

// Translate gameplay state into animation requests. Read-only on gameplay.
// The rifle is shouldered. The bow and pistol are held at arm's length.
const longGuns = new Set([5]);
export class PlayerDriver {
  private slot = -1;
  private health = 100;
  private swap = 0;
  private hurt = 0;
  motion(dt: number, p: Player, c: Combat, pitch: number): Motion {
    if (this.slot !== c.slot) {
      if (this.slot >= 0) this.swap = 0.28;
      this.slot = c.slot;
    }
    if (p.health < this.health) this.hurt = 0.3;
    this.health = p.health;
    this.swap = Math.max(0, this.swap - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    const lateral = p.vx * Math.cos(p.facing) - p.vz * Math.sin(p.facing);
    const forward = p.vx * Math.sin(p.facing) + p.vz * Math.cos(p.facing);
    const m: Motion = {
      state: p.state,
      speed: Math.hypot(p.vx, p.vz),
      strafe: c.aiming && Math.abs(lateral) > Math.abs(forward),
      pitch,
    };
    // A climbing move plays its own clip, led by the stepping leg, at the
    // progress of the move. Reaching for a caught hold looks like hanging.
    const move = p.tr.grip?.move;
    if (move) {
      const right = move.leg > 0;
      m.state =
        move.kind === "mantle"
          ? right
            ? "MantleRight"
            : "Mantle"
          : (move.kind === "up"
              ? "Climb"
              : move.kind === "shimmy"
                ? "Shimmy"
                : "ClimbDown") + (right ? "Right" : "Left");
      m.step = move.tick / move.ticks;
    } else if (p.tr.grip?.kind === "wall" && p.state === "Climb")
      m.state = "LedgeHang";
    if (p.tr.carry && !p.tr.grip && !p.tr.action) {
      m.upper = "carry";
      return m;
    }
    const free =
      !p.tr.grip && !p.tr.action && !p.tr.dive && !p.tr.swim && !c.build.active;
    if (!free) return m;
    const ranged = c.weapon.mode !== "melee",
      long = longGuns.has(c.slot);
    if (this.hurt) {
      m.upper = "hurt";
      m.scrub = 1 - this.hurt / 0.3;
    } else if (c.finisher) {
      m.upper = "takedown";
      m.scrub = 1 - c.finisher / 30;
    } else if (c.lob) {
      m.upper = "throw";
      m.scrub = 1 - c.lob / 18;
    } else if (c.swing && !ranged) {
      m.upper = c.heavy ? "heavy" : "light" + (c.combo || 1);
      m.scrub = 1 - c.swing / (c.heavy ? 24 : 12);
    } else if (c.guard) m.upper = c.guard <= 12 ? "parry" : "block";
    else if (c.reload) m.upper = "reload";
    else if (c.recoil) {
      m.upper = long ? "shootLong" : "shoot";
      m.scrub = 1 - c.recoil / 8;
    } else if (this.swap) {
      m.upper = "switch";
      m.scrub = 1 - this.swap / 0.28;
    } else if (ranged) m.upper = long ? "aimLong" : "aim";
    return m;
  }
}
export class AgentDriver {
  private travelled = 0;
  private windup = 0;
  private follow = 0;
  private speed = 0;
  motion(dt: number, a: Agent): Motion {
    const t = a.target;
    if (dt > 0) {
      const moved = Math.max(0, a.travelled - this.travelled);
      this.speed += (moved / dt - this.speed) * Math.min(1, dt * 12);
    }
    this.travelled = a.travelled;
    // A wind-up that reaches zero has struck: play the follow-through.
    if (this.windup && !t.windup && t.hp && a.role !== "Ranged")
      this.follow = 0.22;
    this.windup = t.windup;
    this.follow = Math.max(0, this.follow - dt);
    const moving = this.speed > 0.3;
    const m: Motion = {
      state: !t.hp
        ? "Defeat"
        : a.traversing === "Vault"
          ? "Vault"
          : moving
            ? a.group === "Routine"
              ? "Walk"
              : "Run"
            : "Idle",
      speed: this.speed,
    };
    if (!t.hp) return m;
    const ranged = a.role === "Ranged";
    if (t.flash || t.stun) {
      m.upper = "hurt";
      m.scrub = t.flash ? 1 - t.flash / 8 : 0.5;
    } else if (t.windup) {
      m.upper = ranged ? "aim" : "heavy";
      if (!ranged) m.scrub = 0.55 * (1 - t.windup / 30);
    } else if (this.follow) {
      m.upper = "heavy";
      m.scrub = 0.55 + 0.45 * (1 - this.follow / 0.22);
    } else if (ranged && a.group === "Engaged") m.upper = "aim";
    return m;
  }
}

// Highest walkable surface under a point, no more than `step` above height y.
export function floorAt(x: number, z: number, y: number, step = 0.45) {
  let best = -Infinity;
  for (const b of solids) {
    const side = b.cross ? z - b.z : x - b.x,
      run = b.cross ? x - b.x : z - b.z;
    if (
      Math.abs(side) > b.w / 2 ||
      Math.abs(run) > (b.d * Math.cos(b.angle)) / 2
    )
      continue;
    const top = b.y - Math.tan(b.angle) * run + b.h / (2 * Math.cos(b.angle));
    if (top <= y + step && top > best) best = top;
  }
  return best;
}
type Stance = { x: number; y: number; z: number; facing: number };
const toWorld = (s: Stance, v: Vec): Vec => [
  s.x + v[0] * Math.cos(s.facing) + v[2] * Math.sin(s.facing),
  s.y + v[1],
  s.z - v[0] * Math.sin(s.facing) + v[2] * Math.cos(s.facing),
];
export const toLocal = (s: Stance, x: number, y: number, z: number): Vec => [
  (x - s.x) * Math.cos(s.facing) - (z - s.z) * Math.sin(s.facing),
  y - s.y,
  (x - s.x) * Math.sin(s.facing) + (z - s.z) * Math.cos(s.facing),
];
const planted = new Set([
  "Idle",
  "Walk",
  "Run",
  "Sprint",
  "Crouch",
  "Sneak",
  "Balance",
]);
const feet = [index.LeftFoot, index.RightFoot];
// Foot placement: each foot follows the surface beneath it and the hips sink
// far enough for the lower foot to reach. Level ground leaves the pose alone.
export class Grounding {
  private offset = [0, 0];
  private weight = 0;
  apply(
    rig: Rig,
    pose: Pose,
    dt: number,
    s: Stance,
    state: string,
    on: boolean,
  ) {
    const want = on && planted.has(state) ? 1 : 0;
    const k = 1 - Math.exp(-16 * dt);
    this.weight += (want - this.weight) * k;
    if (this.weight < 0.01) {
      this.offset = [0, 0];
      return;
    }
    const solved = solve(rig, pose);
    feet.forEach((foot, i) => {
      const [x, , z] = toWorld(s, solved.at[foot]);
      let rise = floorAt(x, z, s.y) - s.y;
      // Over a drop the foot keeps its animated height.
      if (!Number.isFinite(rise) || rise < -0.45) rise = 0;
      this.offset[i] += (rise - this.offset[i]) * k;
    });
    const [left, right] = this.offset.map((o) => o * this.weight);
    if (Math.abs(left) < 0.004 && Math.abs(right) < 0.004) return;
    pose.root[1] += Math.min(left, right, 0);
    feet.forEach((foot, i) => {
      const at = solved.at[foot];
      reach(
        rig,
        pose,
        foot,
        [at[0], at[1] + [left, right][i], at[2]],
        [0, 0.2, 1],
      );
    });
  }
}
// A bar swing treats the player's feet as the bob of a pendulum that can be
// longer than the body. The figure is drawn hanging from the bar instead:
// lifted along the line to the bar and tilted to lie on it.
const hangReach = 1.93;
export function swingMount(p: Player, rig: Rig) {
  const g = p.tr.grip,
    r = p.tr.ride;
  // On a rope the feet already hang at body length from the hands.
  if (r?.kind === "rope") return { x: 0, y: 0, z: 0, tilt: -r.angle };
  if (!g || g.kind !== "swing") return;
  const lift = Math.max(0, g.reach - hangReach * rig.scale);
  return {
    x: 0,
    y: lift * Math.cos(g.angle),
    z: -lift * Math.sin(g.angle),
    tilt: -g.angle * Math.sign(Math.cos(p.facing) || 1),
  };
}
// Hand placement on ledges, bars and swing points while gripping.
export function gripHands(rig: Rig, pose: Pose, p: Player) {
  const g = p.tr.grip,
    riding = p.tr.ride?.kind === "zip" || p.tr.ride?.kind === "rope";
  if (!g && !riding) return false;
  const half = 0.2 * rig.scale;
  const place = (centre: Vec) => {
    if (centre[1] > 1.95 * rig.scale || centre[1] < 0.55 * rig.scale)
      return false;
    [index.LeftHand, index.RightHand].forEach((hand, i) => {
      const side = i ? 1 : -1;
      reach(
        rig,
        pose,
        hand,
        [centre[0] + side * half, centre[1], centre[2]],
        [side * 0.7, -0.4, -0.6],
      );
    });
    return true;
  };
  // A zip line runs straight overhead.
  if (!g) return place([0, hangReach * rig.scale, 0.02]);
  if (g.kind === "pendulum")
    return place(toLocal(p, g.pivot.x, g.pivot.y, g.pivot.z));
  // In the mounted frame the bar is straight overhead.
  if (g.kind === "swing")
    return place([0, Math.min(g.reach, hangReach * rig.scale), 0.02]);
  if (!["LedgeHang", "Shimmy", "Mantle", "Climb"].includes(p.state))
    return false;
  // The hands go on the hold the grip is on: on the strip of a storey
  // ledge, which stands out from the face, or just over the edge of a top.
  const b = g.b,
    top = b.y + b.h / 2,
    wall =
      (b.x - p.x) * g.x +
      (b.z - p.z) * g.z -
      Math.abs(g.x * b.w + g.z * b.d) / 2;
  const ledge = (h: number) => {
    const out = wall + (Math.abs(h - top) < 0.01 ? 0.04 : -0.06);
    return toLocal(p, p.x + g.x * out, h + 0.02, p.z + g.z * out);
  };
  // During a climbing move each hand lets go of the old hold and takes the
  // new one in turn: the hand opposite the stepping leg leads going up, the
  // hand on its side leads going down. In between the clip moves the arm.
  // Over the top both hands press on the edge until it is below the hips.
  // A shimmy step goes hand over hand: each hand lifts off the ledge,
  // travels the length of the step and grips again in turn, and stays where
  // it gripped while the body slides along beneath it.
  const m = g.move,
    k = m ? m.tick / m.ticks : 0,
    fade = 0.08,
    shimmy = m?.kind === "shimmy" ? shimmyPhase(k) : undefined;
  let placed = false;
  [index.LeftHand, index.RightHand].forEach((hand, i) => {
    const side = i ? 1 : -1;
    let h = g.hold ?? top,
      w = 1,
      shift = 0,
      lift = 0;
    if (m && shimmy) {
      const u = side === m.leg ? shimmy.lead : shimmy.trail,
        length = Math.hypot(m.to.x - m.from.x, m.to.z - m.from.z),
        // How far the body has gone along the ledge (local +x) so far.
        body = (p.x - m.from.x) * g.z - (p.z - m.from.z) * g.x;
      shift = m.leg * length * smoothstep(u) - body;
      lift = handLift * Math.sin(Math.PI * u);
    } else if (m) {
      const lead = m.kind === "down" ? side === m.leg : side === -m.leg;
      const [off, on] =
        m.kind === "mantle"
          ? [0.5, 2]
          : m.kind === "up"
            ? lead
              ? [0.3, 0.55]
              : [0.45, 0.75]
            : lead
              ? [0.2, 0.55]
              : [0.35, 0.75];
      if (k < off) {
        h = m.release;
        w = Math.min(1, (off - k) / fade);
      } else if (k >= on) {
        h = m.grab;
        w = Math.min(1, (k - on) / fade);
      } else w = 0;
    }
    const at = ledge(h);
    const low = (m ? 0.2 : 0.55) * rig.scale,
      high = (m ? 2.15 : 1.95) * rig.scale;
    if (w <= 0 || at[1] > high || at[1] < low) return;
    reach(
      rig,
      pose,
      hand,
      [at[0] + side * half + shift, at[1] + lift, at[2] - lift * 0.5],
      [side * 0.7, -0.4, -0.6],
      w,
    );
    placed = true;
  });
  return placed;
}
// How high a hand lifts off the ledge at the middle of a shimmy reach.
export const handLift = 0.06;
const smoothstep = (t: number) => t * t * (3 - 2 * t);
// Hand placement on the held weapon while aiming. A shouldered gun pins the
// trigger hand in front of the chest, then the off hand reaches along the
// barrel. Distances are metres on the reference figure.
const holds: {
  [slot: number]: { trigger?: Vec; along: number; below: number };
} = {
  4: { along: 0.02, below: 0.06 },
  5: { trigger: [0.12, 1.33, 0.2], along: 0.3, below: 0.03 },
};
export function supportHand(
  rig: Rig,
  pose: Pose,
  slot: number,
  pitch: number,
  weight: number,
) {
  const hold = holds[slot];
  if (!hold || weight <= 0) return;
  const k = rig.scale;
  if (hold.trigger)
    reach(
      rig,
      pose,
      index.RightHand,
      hold.trigger.map((n) => n * k) as Vec,
      [0.6, -0.8, -0.2],
      weight,
    );
  const hand = solve(rig, pose).at[index.RightHand];
  reach(
    rig,
    pose,
    index.LeftHand,
    [
      hand[0] - 0.03 * k,
      hand[1] - (hold.along * Math.sin(pitch) + hold.below) * k,
      hand[2] + hold.along * Math.cos(pitch) * k,
    ],
    [-0.6, -0.7, -0.2],
    weight,
  );
}
