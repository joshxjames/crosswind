import type { Motion } from "./animator";
import type { Combat } from "./combat";
import { radius, type Player } from "./controller";
import type { Agent } from "./patrol";
import {
  conjugate,
  euler,
  fromAxes,
  handShape,
  index,
  length,
  multiply,
  nlerp,
  reach,
  rotate,
  solve,
  type Pose,
  type Quat,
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
  leapFeet,
  mantleFeet,
  mantling,
  reach as shortReach,
  shimmyPhase,
  storeyGap,
  type Move,
  type Plant,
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
      // A blade taken up is drawn from its sheath instead.
      const sheathed = c.weapon.mode === "melee" && c.sling.pos > 0;
      if (this.slot >= 0 && !sheathed) this.swap = 0.28;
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
    // at the progress of the move, by the stepping leg: a step up a storey,
    // or a short reach to a hold close above. Reaching for a caught hold
    // looks like hanging.
    const move = p.tr.grip?.move;
    if (move) {
      const right = move.leg > 0;
      m.state =
        move.kind === "mantle"
          ? right
            ? "MantleRight"
            : "Mantle"
          : (move.kind === "up"
              ? gapOf(move) < storeyGap
                ? "Climb"
                : "Leap"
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
    } else if (c.weapon.mode === "melee" && c.sling.weapon && c.sling.pos > 0) {
      // A blade going into its sheath or coming out, or sheathed for the
      // run with the arms left to the gait. Taken up from the hotbar it is
      // drawn from the sheath instead of the switch.
      Object.assign(m, slingUpper(c.sling));
    } else if (this.swap) {
      m.upper = "switch";
      m.scrub = 1 - this.swap / 0.28;
    } else if (ranged) {
      // The bow slung for a run leaves the arms to the gait.
      const slung = c.sling.weapon === "bow" && slingUpper(c.sling);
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
// With `held` given, it is set to how firmly each hand, left then right,
// holds a ledge: 1 on it, 0 free.
export function gripHands(rig: Rig, pose: Pose, p: Player, held?: number[]) {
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
  // The hands go on the hold the grip is on: over the corner of the strip
  // of a storey ledge, which stands out from the face, or of a top.
  const b = g.b,
    top = b.y + b.h / 2,
    wall =
      (b.x - p.x) * g.x +
      (b.z - p.z) * g.z -
      Math.abs(g.x * b.w + g.z * b.d) / 2;
  const corner = (h: number) => {
    const out = wall - (Math.abs(h - top) < 0.01 ? 0 : stripDepth);
    return toLocal(p, p.x + g.x * out, h, p.z + g.z * out);
  };
  // During a climbing move each hand lets go of the old hold and takes the
  // new one. Stepping up both press on the old ledge until the body has
  // risen past them and are free in the flight, reaching overhead with the
  // clip; the hand opposite the stepping leg catches the new ledge first,
  // the other a moment later. Going down both let go as the leg reaches
  // down and the hand on the stepping leg's side catches the lower ledge
  // first. In between the clip moves the arm.
  // Over the top both hands press on the edge until the body stands over
  // the foot.
  // A shimmy step goes hand over hand: each hand lifts off the ledge,
  // travels the length of the step and grips again in turn, and stays where
  // it gripped while the body slides along beneath it.
  const m = g.move,
    k = m ? m.tick / m.ticks : 0,
    fade = 0.08,
    shimmy = m?.kind === "shimmy" ? shimmyPhase(k) : undefined;
  const holds = [index.LeftHand, index.RightHand].map((hand, i) => {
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
      const phases =
          m.kind === "down"
            ? descent
            : gapOf(m) < storeyGap
              ? shortReach
              : leap,
        lead = m.kind === "down" ? side === m.leg : side === -m.leg;
      const [off, on] =
        m.kind === "mantle"
          ? [mantling.letGo, 2]
          : lead
            ? [phases.letGo[0], phases.lead]
            : [phases.letGo[1], phases.trail];
      if (k < off) {
        h = m.release;
        w = Math.min(1, (off - k) / fade);
      } else if (k >= on) {
        // A leap up catches hard and quick.
        h = m.grab;
        w = Math.min(1, (k - on) / (m.kind === "up" ? fade / 2 : fade));
      } else w = 0;
      // The hands stay where they hold while the body sways under them.
      if (m.kind !== "down")
        shift = -((p.x - m.from.x) * g.z - (p.z - m.from.z) * g.x);
    }
    const at = corner(h);
    at[0] += side * half + shift;
    at[1] += lift;
    at[2] -= lift * 0.5;
    const low = (m ? 0.2 : 0.55) * rig.scale,
      high = (m ? 2.15 : 1.95) * rig.scale;
    const hold = ledgeHand(rig, pose, hand, side, at);
    // Pressing down on a ledge the body has risen too far above to reach,
    // the hand lets go, the arm straight.
    if (m && !shimmy) w = Math.min(w, (hold.slack + 0.01) / 0.03);
    return {
      hand,
      side,
      w: w > 0 && at[1] <= high && at[1] >= low ? w : 0,
      ...hold,
    };
  });
  // Short arms that cannot reach the hold from the hang lift the body until
  // they can.
  const raise = Math.max(0, ...holds.map((d) => d.short * Math.min(1, d.w)));
  pose.root[1] += raise;
  let placed = false;
  if (held) holds.forEach((d, i) => (held[i] = Math.min(1, d.w)));
  for (const d of holds) {
    if (d.w <= 0) continue;
    reach(rig, pose, d.hand, d.wrist, d.pole, d.w);
    const s = solve(rig, pose),
      turn = nlerp(s.turn[d.hand], d.turn, Math.min(1, d.w));
    pose.q[d.hand] = multiply(conjugate(s.turn[d.hand - 1]), turn);
    placed = true;
  }
  if (m && m.kind !== "shimmy") {
    if (m.kind === "down") stepFoot(rig, pose, p, m, wall);
    else climbFeet(rig, pose, p, m, wall);
    // A free hand reaching up past the face keeps out of the wall.
    const below = top - p.y;
    for (const hand of [index.LeftHand, index.RightHand]) {
      const at = solve(rig, pose).at[hand],
        face = wall - handClear * rig.scale;
      if (at[1] < below && at[2] > face)
        reach(rig, pose, hand, [at[0], at[1], face], [0, -0.4, -0.6]);
    }
  }
  return placed;
}
// How far a free hand stays out from the face of the wall: its wrist the
// hand's thickness off it.
export const handClear = 0.06;
// How far a storey ledge's strip stands out from the face (see strips in
// holds.ts).
export const stripDepth = 0.12;
// How a hand holds the corner of a ledge at `at`, in character space, the
// wall ahead. Hanging below it the fingers hook over the corner, the palm
// against the face under it and the root knuckles on the corner, the
// fingers curled over onto the top. Once the shoulder has risen to the
// ledge the hand turns to press down on it: the heel of the palm on the
// top at the corner, the fingers in over the top and turned in towards
// the other hand. The hand's own length, from the rig, sets where the
// wrist goes. Returns the wrist's place, the hand's turn, the way the
// elbow bends, how far the shoulder would have to rise for the arm to
// reach up to it and how much the arm has to spare reaching down to it.
function ledgeHand(rig: Rig, pose: Pose, hand: number, side: number, at: Vec) {
  const s = solve(rig, pose),
    shoulder = s.at[hand - 2],
    { knuckle, palm } = handShape(rig, side),
    turns = ledgeTurns(rig, side),
    thick = ledgeGrip.palmThick * rig.scale;
  const rise = (shoulder[1] - at[1] + 0.3 * rig.scale) / (0.3 * rig.scale),
    press = smoothstep(Math.min(1, Math.max(0, rise)));
  // Hooked: the palm side of the knuckles on the corner. Pressing: the heel
  // of the palm on the top, just in from the corner. In between the hand
  // rolls over the corner on its palm, from the knuckles to the heel.
  const turn = nlerp(turns.hook, turns.press, press),
    on = rotate(turn, knuckle.map((v) => v * (1 - press)) as Vec),
    out = rotate(turn, palm);
  const wrist = at.map(
    (v, i) =>
      v -
      on[i] -
      out[i] * thick +
      (i === 2 ? ledgeGrip.pressIn * rig.scale * press : 0),
  ) as Vec;
  const arm = length(rig.offsets[hand - 1]) + length(rig.offsets[hand]) - 0.004,
    dx = wrist[0] - shoulder[0],
    dz = wrist[2] - shoulder[2],
    dy = wrist[1] - shoulder[1],
    level = Math.sqrt(Math.max(0, arm * arm - dx * dx - dz * dz));
  // Hanging, the elbows bend out and back; pressing, back and up, as the
  // shoulders come over the hands.
  const pole: Vec = [
    side * (0.7 - 0.4 * press),
    -0.4 + 0.7 * press,
    -0.6 - 0.4 * press,
  ];
  return {
    wrist,
    turn,
    pole,
    short: Math.max(0, dy - level),
    // How much further than the wrist the arm could reach, below it.
    slack: dy < 0 ? arm - Math.hypot(dx, dy, dz) : arm,
  };
}
// A hand's turn hooked over a ledge's corner and pressing on its top, in
// character space with the wall ahead.
function ledgeTurns(rig: Rig, side: number) {
  const { knuckle, palm } = handShape(rig, side),
    { hookTilt, hookRoll, pressTilt, pressTurn } = ledgeGrip;
  // The hand's frame: along it to the knuckles, out of the palm, and across.
  const local = frame(knuckle, palm);
  const t = (hookTilt * Math.PI) / 180,
    r = (hookRoll * Math.PI) / 180,
    u = (pressTilt * Math.PI) / 180;
  const hook = frame(
      [0, Math.cos(t), Math.sin(t)],
      [
        -side * Math.sin(r),
        -Math.sin(t) * Math.cos(r),
        Math.cos(t) * Math.cos(r),
      ],
    ),
    flat = frame(
      [-side * pressTurn * Math.cos(u), Math.sin(u), Math.cos(u)],
      [0, -1, 0],
    );
  return {
    hook: multiply(hook, conjugate(local)),
    press: multiply(flat, conjugate(local)),
  };
}
// Where the root knuckles of a hand hooked over a ledge are from its
// corner, in character space with the wall ahead: the palm's thickness
// off it, up, out and to the side.
export function hookOffset(rig: Rig, side: number): Vec {
  const out = rotate(ledgeTurns(rig, side).hook, handShape(rig, side).palm);
  return out.map((v) => -v * ledgeGrip.palmThick * rig.scale) as Vec;
}
// The hand on a ledge: how far the fingers lean in over the corner hooked
// on it, in degrees, and how far the palm turns in towards the other hand,
// keeping the thumb off the face; how far up from the top a pressing hand's
// fingers lean, in degrees, and how far it turns in; how far in from the
// corner its heel is and the palm's thickness from the bone, in metres on
// the reference figure.
export const ledgeGrip = {
  hookTilt: 30,
  hookRoll: 38,
  pressTilt: 45,
  pressTurn: 0.6,
  pressIn: 0.012,
  palmThick: 0.03,
  curl: 0.45,
};
// How far the fingers close round a hold: a ledge's corner, which they curl
// over, or a bar, rope or line, which they close round.
export const handCurl = (p: Player) =>
  p.tr.grip?.kind === "wall" ? ledgeGrip.curl : 0.85;
// An orthonormal frame with its Y axis along `along` and its X axis as near
// `palm` as it can be.
function frame(along: Vec, palm: Vec): Quat {
  const y = unit(along),
    d = palm[0] * y[0] + palm[1] * y[1] + palm[2] * y[2],
    x = unit([palm[0] - d * y[0], palm[1] - d * y[1], palm[2] - d * y[2]]),
    z: Vec = [
      x[1] * y[2] - x[2] * y[1],
      x[2] * y[0] - x[0] * y[2],
      x[0] * y[1] - x[1] * y[0],
    ];
  return fromAxes(x, y, z);
}
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
// Where a foot stands on a ledge: the ankle at its own height above the top,
// as it stands on the ground, back from the face on a strip so the foot,
// turned out along it, rests on the strip, not inside the wall; on a top,
// in over it.
export const footBack = 0.1,
  footIn = 0.16;
export const ankleHeight = (rig: Rig) =>
  [index.Hips, index.LeftUpperLeg, index.LeftLowerLeg, index.LeftFoot].reduce(
    (y, i) => y + rig.offsets[i][1],
    0,
  );
// How far the planted foot is from the middle of the body, to the side of
// the stepping leg, as it is set down: out under the hand on that side.
export const footWide = 0.16;
// Climbing down, the stepping foot stands on the lower ledge from
// descent.plant[0] until it slips off at descent.plant[1], on the strip
// just out from the face, set flat and turned out along it. It makes its
// way there from descent.lift, eases off at the end, and lets go early
// should the hip get out of the leg's reach or below the foot. Once down
// it stays where it was set while the body sways and sinks over it. The
// knee bends out to the side, clear of the wall.
function stepFoot(rig: Rig, pose: Pose, p: Player, m: Move, wall: number) {
  const g = p.tr.grip!,
    k = m.tick / m.ticks,
    [on, off] = descent.plant,
    fade = 0.06,
    side = m.leg < 0 ? -1 : 1,
    foot = side < 0 ? index.LeftFoot : index.RightFoot,
    hip = side < 0 ? index.LeftUpperLeg : index.RightUpperLeg,
    out = wall - footBack;
  const ankle = ankleHeight(rig),
    target = toLocal(p, p.x + g.x * out, m.grab + ankle, p.z + g.z * out);
  // To the side, pinned where it was set while the body sways.
  target[0] =
    side * footWide * rig.scale -
    ((p.x - m.from.x) * g.z - (p.z - m.from.z) * g.x);
  const u = Math.min(1, Math.max(0, (k - descent.lift) / (on - descent.lift)));
  const timed = Math.min(smoothstep(u), (off - k) / fade);
  if (timed <= 0) return;
  const at = solve(rig, pose).at[hip],
    // Thigh and shin: 0.84 m on the reference figure.
    leg = length(rig.offsets[foot - 1]) + length(rig.offsets[foot]),
    distance = Math.hypot(...target.map((v, i) => v - at[i]));
  // The hip stays above the foot: below it the foot slips off.
  const above = (at[1] - target[1] - 0.12) / 0.1;
  const fits = k < on ? 1 : Math.min((leg - 0.02 - distance) / 0.06, above);
  const w = Math.min(timed, fits) * footing(gapOf(m));
  if (w <= 0) return;
  reach(rig, pose, foot, target, [side * 0.8, 0.3, 0.5], w);
  // Flat on the ledge, the toes turned out along the strip.
  const s = solve(rig, pose),
    flat = euler(0, side * footTurn[0]),
    turn = nlerp(s.turn[foot], flat, Math.min(1, w));
  pose.q[foot] = multiply(conjugate(s.turn[foot - 1]), turn);
}
// The feet on a step up a storey or a pull over the top, as leapFeet and
// mantleFeet in traversal.ts plan them. On the wall the foot is tipped up,
// toes up and the sole against the face, the toes pressing on it; on a
// strip it stands flat, the toes to the wall and the heel out over the
// edge; on a top, flat and in over the edge. Each stays where it was set,
// whatever the body does over it, until it is taken off; between two spots
// it swings out from the wall and up clear of the corner, and before its
// first and after its last it eases from and back to the clip. It lets go
// should the hip get out of the leg's reach. A short reach between holds
// close together leaves the feet to the clip.
function climbFeet(rig: Rig, pose: Pose, p: Player, m: Move, wall: number) {
  if (m.kind === "up" && gapOf(m) < storeyGap) return;
  const g = p.tr.grip!,
    k = m.tick / m.ticks,
    over = m.kind === "mantle",
    plan = over ? mantleFeet : leapFeet,
    scale = rig.scale,
    ankle = ankleHeight(rig),
    fade = 0.05,
    // How far the body has gone along the wall since the move began.
    drift = (p.x - m.from.x) * g.z - (p.z - m.from.z) * g.x;
  // A spot in wall terms: to the side, its height, and how far out from
  // the face (negative over a top), with the foot's turn.
  const place = (q: Plant, side: number) => {
    let y: number, d: number, turn: Quat;
    if (!q.ledge) {
      turn = euler(-wallTilt, side * 8);
      const toe = rotate(turn, [0, -ankle, footToe * scale]);
      y = m.release - (q.drop ?? 1) * scale;
      d = toe[2] + 0.005;
    } else if (over) {
      turn = euler(0, side * footTurn[1]);
      y = m.release + ankle;
      d = -(q.in ?? footIn);
    } else {
      turn = euler(0, side * toeOut);
      y = m.release + ankle;
      d = 0.015 + footToe * scale * Math.cos((toeOut * Math.PI) / 180);
    }
    return { x: side * (q.ledge ? 0.12 : 0.13) * scale, y, d, turn };
  };
  const local = (at: { x: number; y: number; d: number }) => {
    const out = wall - at.d,
      v = toLocal(p, p.x + g.x * out, at.y, p.z + g.z * out);
    v[0] = at.x - drift;
    return v;
  };
  for (const leg of [1, -1]) {
    const side = (m.leg < 0 ? -1 : 1) * leg,
      foot = side < 0 ? index.LeftFoot : index.RightFoot,
      hip = side < 0 ? index.LeftUpperLeg : index.RightUpperLeg,
      plants = plan.filter((q) => q.leg === leg);
    const i = plants.findIndex((q) => k < q.off),
      q = plants[i < 0 ? plants.length - 1 : i],
      prev = i > 0 ? plants[i - 1] : undefined,
      at = place(q, side),
      s0 = solve(rig, pose);
    let target = local(at),
      turn = at.turn,
      w = 1;
    const planted = i >= 0 && k >= q.on;
    if (i < 0) w = 1 - smoothstep(Math.min(1, (k - q.off) / fade));
    else if (prev && k < q.lift)
      // Taken off the last spot, back to the clip until it lifts again.
      [target, turn, w] = [
        local(place(prev, side)),
        place(prev, side).turn,
        1 - smoothstep(Math.min(1, (k - prev.off) / fade)),
      ];
    else if (k < q.lift) w = 0;
    else if (!planted) {
      // On its way, from the last spot or from where the clip has it: out
      // from the wall and in square to it, or up over the corner of the
      // ledge and down onto it.
      const u = smoothstep((k - q.lift) / (q.on - q.lift)),
        from =
          prev && q.lift <= prev.off + 1e-6
            ? place(prev, side)
            : {
                x: s0.at[foot][0] + drift,
                y: p.y + s0.at[foot][1],
                d: wall - s0.at[foot][2],
                turn: s0.turn[foot],
              },
        lift = swingClear * scale,
        c1 = q.ledge
          ? {
              y: Math.max(from.y, at.y - lift),
              d: Math.max(from.d, at.d) + 0.8 * lift,
            }
          : { y: from.y, d: from.d + lift * 0.5 },
        c2 = q.ledge
          ? { y: at.y + lift, d: Math.max(at.d, over ? 0.12 : 0) + 0.06 }
          : { y: at.y, d: at.d + lift * 0.5 },
        bez = (a: number, b: number, c: number, e: number) =>
          (1 - u) ** 3 * a +
          3 * u * (1 - u) ** 2 * b +
          3 * u * u * (1 - u) * c +
          u ** 3 * e;
      target = local({
        x: from.x + (at.x - from.x) * u,
        y: bez(from.y, c1.y, c2.y, at.y),
        d: bez(from.d, c1.d, c2.d, at.d),
      });
      turn = nlerp(from.turn, at.turn, smoothstep(Math.min(1, u * 1.3)));
    }
    if (w <= 0) continue;
    const leg0 = length(rig.offsets[foot - 1]) + length(rig.offsets[foot]),
      distance = Math.hypot(...target.map((v, j) => v - s0.at[hip][j]));
    if (planted) w = Math.min(w, (leg0 - 0.004 - distance) / 0.03);
    if (w <= 0) continue;
    // The knee out to the side on the wall, clear of it; up over a foot
    // above the hip, and forward and out once the hip is over it.
    const high = Math.min(1, Math.max(0, (s0.at[hip][1] - target[1]) / 0.5)),
      pole: Vec = !q.ledge
        ? [side * 0.8, 0.5, 0.15]
        : [
            side * (0.4 + 0.4 * high),
            1 - 0.8 * high,
            (over ? 0.4 : 0.25) + 0.2 * high,
          ];
    reach(rig, pose, foot, target, pole, Math.min(1, w));
    const s = solve(rig, pose),
      set = nlerp(s.turn[foot], turn, Math.min(1, w));
    pose.q[foot] = multiply(conjugate(s.turn[foot - 1]), set);
  }
}
// How far a foot on the wall is tipped up from flat, in degrees; how far
// from the ankle its toes reach, in metres on the reference figure; how far
// a foot standing on a strip turns out from the wall; and how far out from
// the wall and above the higher spot a swinging foot's path bows.
export const wallTilt = 75,
  footToe = 0.22,
  toeOut = 12,
  swingClear = 0.32;
// How far out from the corner and above the ledge a foot coming up to it
// passes before it comes in over it.
export const footClear = 0.12;
// How far a planted foot turns out from straight ahead, in degrees: on a
// strip, nearly along it, and on a top.
export const footTurn = [70, 30];
// How high a hand lifts off the ledge at the middle of a shimmy reach.
export const handLift = 0.06;
const smoothstep = (t: number) => t * t * (3 - 2 * t);
