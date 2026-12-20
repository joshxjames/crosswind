import type { Motion } from "./animator";
import type { Combat } from "./combat";
import { radius, type Player } from "./controller";
import type { Agent } from "./patrol";
import {
  index,
  length,
  reach,
  solve,
  type Pose,
  type Rig,
  type Vec,
} from "./skeleton";
import { solids } from "./world";
import { bowUpper, parryUpper, staggerTicks } from "./archery";
import { slingUpper } from "./sling";
import {
  descent,
  footing,
  gapOf,
  leap,
  shimmyPhase,
  type Move,
} from "./traversal";

// Translate gameplay state into animation requests. Read-only on gameplay.
// The bow is held out at arm's length.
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
    // A climbing move plays its own clip, led by the side the move names,
    // at the progress of the move: the leap up by its leading hand, the
    // rest by the stepping leg. Reaching for a caught hold looks like
    // hanging.
    const move = p.tr.grip?.move;
    if (move) {
      const right = move.leg > 0;
      m.state =
        move.kind === "mantle"
          ? right
            ? "MantleRight"
            : "Mantle"
          : (move.kind === "up"
              ? "Leap"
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
    const ranged = c.weapon.mode !== "melee";
    // The parry and riposte for melee weapons, and the bow's own set.
    const action = parryUpper(c) ?? bowUpper(c);
    if (this.hurt) {
      m.upper = "hurt";
      m.scrub = 1 - this.hurt / 0.3;
    } else if (c.finisher) {
      m.upper = "takedown";
      m.scrub = 1 - c.finisher / 30;
    } else if (c.lob) {
      m.upper = "throw";
      m.scrub = 1 - c.lob / 18;
    } else if (action) Object.assign(m, action);
    else if (c.swing && c.move) {
      // A move from the weapon's set plays its own clip. Standing still its
      // feet step with the blow; on the move the gait keeps the legs.
      m.upper = c.move.clip;
      m.scrub = 1 - c.swing / c.move.ticks;
      m.legs = c.move.body ? 1 : Math.max(0, 1 - m.speed / 1.5);
      if (c.move.carry) m.legs = carriedLegs(c, c.move);
    } else if (c.swing && !ranged) {
      m.upper = c.heavy ? "heavy" : "light" + (c.combo || 1);
      m.scrub = 1 - c.swing / (c.heavy ? 24 : 12);
    } else if (this.swap) {
      m.upper = "switch";
      m.scrub = 1 - this.swap / 0.28;
    } else if (ranged) {
      // The bow slung for a run leaves the arms to the gait.
      const slung = c.weapon.mode === "arrow" && slingUpper(c.sling);
      if (slung) Object.assign(m, slung);
      else m.upper = "aim";
    }
    return m;
  }
}
// A flying kick takes the legs over from the stride it starts in through
// its planted take-off, and once the feet are down again hands them back
// to the run over a few ticks instead of holding its own landing.
function carriedLegs(c: Combat, move: NonNullable<Combat["move"]>) {
  const at = move.ticks - c.swing,
    smooth = (u: number) => u * u * (3 - 2 * u);
  const into = smooth(
    Math.min(1, (at + 1) / (Math.max(move.rise ?? 0, 3) + 3)),
  );
  const out =
    c.touchdown < 0 ? 1 : 1 - smooth(Math.min(1, (at - c.touchdown) / 6));
  return Math.min(into, out);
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
    if (this.windup && !t.windup && t.hp && a.role !== "Archer")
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
    const ranged = a.role === "Archer";
    if (a.staggered) {
      // Parried or bashed: thrown off balance, then recovering.
      m.upper = "stagger";
      m.scrub = 1 - a.staggered / Math.max(a.staggered, staggerTicks);
    } else if (t.flash || t.stun) {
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
// The top whose edge the capsule rests on, when it does. Part way off a
// top, the capsule's round foot rides down the corner, so the controller
// puts the player up to its radius out from the edge and up to 0.2 m below
// the top before the fall begins. Returns how far the top is above `y` and
// the shortest way in to it, or nothing when the centre stands on a floor.
export function edgeAt(x: number, z: number, y: number) {
  if (floorAt(x, z, y, 0.002) >= y - 0.002) return;
  let best: { rise: number; x: number; z: number } | undefined;
  for (const b of solids) {
    if (b.angle) continue;
    const side = b.cross ? z - b.z : x - b.x,
      run = b.cross ? x - b.x : z - b.z,
      out = Math.max(0, Math.abs(side) - b.w / 2),
      along = Math.max(0, Math.abs(run) - b.d / 2),
      gap = Math.hypot(out, along);
    if (gap <= 0 || gap >= radius) continue;
    const top = b.y + b.h / 2,
      rest = top - radius + Math.sqrt(radius * radius - gap * gap);
    if (Math.abs(rest - y) > 0.002 || (best && top - y <= best.rise)) continue;
    // In along the side and run axes, then to world x and z.
    const a = -Math.sign(side) * out,
      c = -Math.sign(run) * along;
    best = b.cross
      ? { rise: top - y, x: c, z: a }
      : { rise: top - y, x: a, z: c };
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
// Part way off an edge the figure is drawn standing on the top, drawn in
// over the edge, rather than sunk below it with the capsule.
export class Grounding {
  private offset = [0, 0];
  private weight = 0;
  // The figure's offset onto the top whose edge the capsule rests on: world
  // x, height and world z.
  private edge: Vec = [0, 0, 0];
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
      this.edge = [0, 0, 0];
      return;
    }
    const e = on ? edgeAt(s.x, s.z, s.y) : undefined,
      goal = e ? [e.x, e.rise, e.z] : [0, 0, 0];
    this.edge = this.edge.map((v, i) => v + (goal[i] - v) * k) as Vec;
    const [ex, lift, ez] = this.edge.map((v) => v * this.weight),
      c = Math.cos(s.facing),
      n = Math.sin(s.facing),
      y = s.y + lift;
    pose.root[0] += ex * c - ez * n;
    pose.root[1] += lift;
    pose.root[2] += ex * n + ez * c;
    const solved = solve(rig, pose);
    feet.forEach((foot, i) => {
      const [x, , z] = toWorld(s, solved.at[foot]);
      let rise = floorAt(x, z, y) - y;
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
  // new one. Stepping up both press on the old ledge until the body has
  // risen past them and are free in the flight, reaching overhead with the
  // clip; the hand opposite the stepping leg catches the new ledge first,
  // the other a moment later. Going down both let go as the leg reaches
  // down and the hand on the stepping leg's side catches the lower ledge
  // first. In between the clip moves the arm.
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
      const phases = m.kind === "up" ? leap : descent,
        lead = m.kind === "down" ? side === m.leg : side === -m.leg;
      const [off, on] =
        m.kind === "mantle"
          ? [0.5, 2]
          : lead
            ? [phases.letGo[0], phases.lead]
            : [phases.letGo[1], phases.trail];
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
  if (m?.kind === "up" || m?.kind === "down") stepFoot(rig, pose, p, m, wall);
  return placed;
}
// Where a foot stands on a ledge: the ankle just above it, back from the
// face so the toes rest on the strip or the edge, not inside the wall.
export const footAbove = 0.07,
  footBack = 0.1;
// The stepping foot on a climbing move stands on a ledge while it is
// planted: stepping up, on the ledge the hands start on, from leap.plant[0]
// until it pushes off; going down, on the lower ledge, from
// descent.plant[0] until it slips off. It makes its way there from the
// move's lift, eases off at the end, and lets go early should the hip get
// out of the leg's reach. The knee bends out to the side, clear of the
// wall. A short reach between holds close together leaves the feet to the
// clip.
function stepFoot(rig: Rig, pose: Pose, p: Player, m: Move, wall: number) {
  const g = p.tr.grip!,
    k = m.tick / m.ticks,
    [on, off] = (m.kind === "up" ? leap : descent).plant,
    fade = 0.06,
    side = m.leg < 0 ? -1 : 1,
    foot = side < 0 ? index.LeftFoot : index.RightFoot,
    hip = side < 0 ? index.LeftUpperLeg : index.RightUpperLeg,
    out = wall - footBack,
    h = m.kind === "up" ? m.release : m.grab;
  const target = toLocal(p, p.x + g.x * out, h + footAbove, p.z + g.z * out);
  target[0] = side * 0.14 * rig.scale;
  // On its way to the ledge from lift, then on it until off.
  const lift = (m.kind === "up" ? leap : descent).lift,
    u = Math.min(1, Math.max(0, (k - lift) / (on - lift))),
    timed = Math.min(u * u * (3 - 2 * u), (off - k) / fade);
  if (timed <= 0) return;
  const at = solve(rig, pose).at[hip],
    // Thigh and shin: 0.84 m on the reference figure.
    leg = length(rig.offsets[foot - 1]) + length(rig.offsets[foot]),
    distance = Math.hypot(...target.map((v, i) => v - at[i]));
  // Going down the hip stays above the foot: below it the foot slips off.
  const above = m.kind === "down" ? (at[1] - target[1] - 0.12) / 0.1 : 1;
  const fits = k < on ? 1 : Math.min((leg - 0.02 - distance) / 0.06, above);
  const w = Math.min(timed, fits) * footing(gapOf(m));
  if (w > 0) reach(rig, pose, foot, target, [side * 0.8, 0.3, 0.5], w);
}
// How high a hand lifts off the ledge at the middle of a shimmy reach.
export const handLift = 0.06;
const smoothstep = (t: number) => t * t * (3 - 2 * t);
