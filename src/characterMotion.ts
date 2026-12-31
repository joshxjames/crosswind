import { wrap } from "./steering";
import { mannerOf, type Manner } from "./manner";
import type { Motion } from "./animator";
import { spellTuning } from "./spells";
import type { Combat } from "./combat";
import { bombTuning, fuseTip, inHand, palmBall } from "./bombThrow";
import { pluckTuning } from "./stuckArrows";
import { windProgress } from "./grapple";
import { pocketTuning } from "./pickpocket";
import { riderMotion, playerRide, thrownTicks } from "./horses";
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
  parents,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";
import { solids, type Box } from "./world";
import { terrainAt } from "./terrain";
import { holds as holdsOf } from "./holds";
import { drawnProud } from "./drawnRelief";
import { bowUpper, parryUpper, staggerTicks } from "./archery";
import { slingUpper } from "./sling";
import { victimMotion } from "./takedown";
import { gripOf } from "./scaling";
import { guardCuts, guardStyle } from "./guardMotions";
import { parkourStep } from "./parkourWarp";
import {
  descent,
  footing,
  gapOf,
  leap,
  leapFeet,
  mantleFeet,
  pushPlant,
  reachFeet,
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
      // A weapon taken up stays holstered, with no switch to play.
      const sheathed = !!c.sling.weapon && c.sling.pos > 0;
      if (this.slot >= 0 && !sheathed) this.swap = 0.28;
      this.slot = c.slot;
    }
    if (p.health < this.health) this.hurt = 0.3;
    this.health = p.health;
    this.swap = Math.max(0, this.swap - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    // A takedown under way plays its own clip (src/takedown.ts).
    const paired = c.patrol?.takedowns.playerMotion();
    if (paired) return { ...paired, pitch };
    const ridden = playerRide(c.horses);
    if (ridden) {
      if (c.hood.moving && ridden.state.startsWith("Ride")) {
        ridden.upper = "hoodUp";
        ridden.scrub = c.hood.pos;
      }
      return { ...ridden, pitch };
    }
    const lateral = p.vx * Math.cos(p.facing) - p.vz * Math.sin(p.facing);
    const forward = p.vx * Math.sin(p.facing) + p.vz * Math.cos(p.facing);
    const m: Motion = {
      state: p.state,
      speed: Math.hypot(p.vx, p.vz),
      strafe: (c.aiming || !!c.lit) && Math.abs(lateral) > Math.abs(forward),
      pitch,
      // For the lean into turns (src/stride.ts).
      facing: p.facing,
    };
    // A climbing move plays its own clip, led by the side the move names,
    // at the progress of the move, by the stepping leg: a step up a storey,
    // or a short reach to a hold close above. Reaching for a caught hold
    // looks like hanging.
    const move = p.tr.grip?.move;
    if (move) Object.assign(m, climbing(move));
    else if (p.tr.grip?.kind === "wall" && p.state === "Climb")
      m.state = "LedgeHang";
    // Vaults and mantles from a run play their clip at the warped progress
    // of the move, an aerial at the progress of the turn (src/parkourWarp.ts).
    const warped = parkourStep(p);
    if (warped !== undefined) m.step = warped;
    // Winding up the grapple and throwing it, at the progress of the
    // throw: standing, the whole body; on the move or falling the legs
    // keep to the gait or the fall (src/grapple.ts).
    const hook = p.tr.ride?.kind === "grapple" ? p.tr.ride.hook : undefined;
    if (hook && p.state === "GrappleWind") {
      const k = windProgress(hook),
        moving = Math.hypot(hook.v.x, hook.v.z);
      if (!p.grounded || moving > 0.6) {
        m.state = p.grounded ? "Run" : "Fall";
        m.speed = p.grounded ? moving : 0;
        m.upper = "grappleWind";
        m.scrub = k;
      } else m.step = k;
      return m;
    }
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
    } else if (c.pluck) {
      // Pulling a stuck arrow out, at the height of the shaft, the feet
      // stepping with it (src/moves/pluck.ts).
      const band = c.pluck.band;
      m.upper = "pluck" + band[0].toUpperCase() + band.slice(1);
      m.scrub = Math.min(1, c.pluck.tick / pluckTuning.ticks);
      m.legs = 1;
    } else if (c.pockets.job) {
      m.upper = "pickpocket";
      m.scrub = c.pockets.job.tick / pocketTuning.ticks;
    } else if (c.hood.moving) {
      m.upper = "hoodUp";
      m.scrub = c.hood.pos;
    } else if (c.lob || c.lit) {
      // A bomb lit at the chest, then held drawn back, then the throw
      // (src/moves/bomb.ts). Standing, the throw steps and turns the hips;
      // walking or crouched the legs keep to the gait.
      const lighting = !c.lob && !!c.lit && c.lit.light < bombTuning.lightTicks;
      m.upper = c.lob ? "throw" : lighting ? "lightBomb" : "windup";
      if (c.lob) m.scrub = 1 - c.lob / bombTuning.throwTicks;
      if (lighting) m.scrub = c.lit!.light / bombTuning.lightTicks;
      m.legs =
        p.state === "Crouch" || p.state === "Sneak"
          ? 0
          : Math.max(0, 1 - m.speed / 1.5);
    } else if (c.magic?.gesture) {
      // A spell cast with the left hand (src/moves/spell.ts).
      m.upper = "cast";
      m.scrub = 1 - c.magic.gesture / spellTuning.gesture;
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
function climbing(move: Move) {
  const right = move.leg > 0;
  return {
    state:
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
              : "ClimbDown") + (right ? "Right" : "Left"),
    step: move.tick / move.ticks,
  };
}
// A guard on a wall as the player would be there, for `gripHands`.
export function climber(a: Agent) {
  const grip = a.climb && gripOf(a.climb);
  if (!grip) return;
  return {
    ...a.pos,
    facing: a.yaw,
    state: !grip.move
      ? "LedgeHang"
      : grip.move.kind === "mantle"
        ? "Mantle"
        : "Climb",
    tr: { grip, ride: null },
  } as unknown as Player;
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
const swordsman = (a: Agent) =>
  guardStyle.on && a.role !== "Civilian" && a.role !== "Archer";
// Seconds a guard's blow carries on after it lands.
const followThrough = (a: Agent) =>
  swordsman(a) && a.state !== "Harass" ? 0.75 : 0.22;
// A person's own way of walking and standing, the same each time they are
// drawn: from their look and where their rounds begin.
const soon = (dt: number, over: number) => 1 - Math.exp(-dt / over);
const bearing = (a: Agent) =>
  mannerOf(
    Math.round(a.points[0].x * 7 + a.points[0].z * 131) + a.look * 1009,
    a.role !== "Civilian",
  );
export class AgentDriver {
  private travelled = 0;
  private windup = 0;
  private follow = 0;
  private speed = 0;
  private yaw?: number;
  // Which blow a guard is on, and seconds left of flinching from a hit.
  private cut = 0;
  private flinch = 0;
  private flash = 0;
  private manner?: Manner;
  // How far the head has turned ahead of the body, radians, and how fast
  // the body is turning, radians a second.
  private lead = 0;
  private turning = 0;
  // A watchman knocking a townsperson about does it with the baton
  // (src/sidearms.ts), not the sword.
  private cuffing(a: Agent) {
    return a.state === "Harass" && a.role !== "Archer";
  }
  motion(dt: number, a: Agent): Motion {
    const t = a.target;
    if (dt > 0) {
      const moved = Math.max(0, a.travelled - this.travelled);
      this.speed += (moved / dt - this.speed) * Math.min(1, dt * 12);
    }
    this.travelled = a.travelled;
    // Held in a takedown, or lying where one left it (src/takedown.ts).
    const paired = victimMotion(a);
    if (paired) return paired;
    if (a.mount && t.hp) return riderMotion(a.mount);
    if (a.thrown && t.hp)
      return { state: "Thrown", speed: 0, step: 1 - a.thrown / thrownTicks };
    if (a.climb) {
      const { move, phase } = a.climb;
      return move
        ? { speed: 0, ...climbing(move) }
        : {
            speed: 0,
            state:
              phase === "leap"
                ? "Jump"
                : phase === "drop"
                  ? "Fall"
                  : "LedgeHang",
          };
    }
    // A wind-up that reaches zero has struck: play the follow-through.
    if (this.windup && !t.windup && t.hp && a.role !== "Archer")
      this.follow = followThrough(a);
    if (t.windup && !this.windup) this.cut++;
    this.windup = t.windup;
    if (t.flash > this.flash) this.flinch = 0.33;
    this.flash = t.flash;
    this.flinch = Math.max(0, this.flinch - dt);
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
      // For the lean into turns (src/stride.ts).
      facing: a.yaw,
    };
    if (!t.hp) return m;
    if (a.group !== "Engaged") m.manner = this.manner ??= bearing(a);
    // The head turns first and the body follows it round (src/steering.ts).
    const off = Math.max(-0.7, Math.min(0.7, wrap(a.heading - a.yaw)));
    this.lead +=
      ((a.group === "Engaged" ? 0 : off) - this.lead) * soon(dt, 0.12);
    if (a.gaze || Math.abs(this.lead) > 0.01)
      m.look = a.gaze + (a.state === "Search" ? 0 : this.lead);
    // Turning round on the spot, it steps round.
    const turned = Math.abs(wrap(a.yaw - (this.yaw ?? a.yaw)));
    this.yaw = a.yaw;
    if (dt > 0) this.turning += (turned / dt - this.turning) * soon(dt, 0.08);
    if (!moving && this.turning > 0.5) {
      m.state = "Walk";
      m.speed = 0.7;
      m.manner ??= this.manner ??= bearing(a);
      m.round = true;
    }
    const ranged = a.role === "Archer",
      sword = swordsman(a),
      cut = guardCuts[this.cut % guardCuts.length];
    m.guard = guardStyle.on && a.role !== "Civilian";
    m.ready = sword && a.group === "Engaged";
    if (a.staggered) {
      // Parried or bashed: thrown off balance, then recovering.
      m.upper = "stagger";
      m.scrub = 1 - a.staggered / Math.max(a.staggered, staggerTicks);
    } else if (sword && this.flinch && !t.windup) {
      m.upper = "guardHit";
      m.scrub = 1 - this.flinch / 0.33;
    } else if (t.flash || t.stun) {
      m.upper = "hurt";
      m.scrub = t.flash ? 1 - t.flash / 8 : 0.5;
    } else if (sword && (t.windup || this.follow) && a.state !== "Harass") {
      // The blow lands as the wind-up ends, then swings through. The whole
      // body goes with it unless the guard is on the move.
      m.upper = cut.clip;
      m.legs = moving ? 0 : 1;
      m.scrub = t.windup
        ? cut.contact * (1 - Math.min(1, t.windup / 30))
        : 1 - (1 - cut.contact) * (this.follow / followThrough(a));
    } else if (t.windup) {
      m.upper = ranged ? "aim" : this.cuffing(a) ? "batonBlow" : "heavy";
      if (!ranged) m.scrub = 0.55 * (1 - t.windup / 30);
    } else if (this.follow) {
      m.upper = this.cuffing(a) ? "batonBlow" : "heavy";
      m.scrub = 0.55 + 0.45 * (1 - this.follow / 0.22);
    } else if (ranged && a.group === "Engaged") m.upper = "aim";
    // A townsperson's load held against the chest (src/crowd.ts).
    else if (a.carry && a.group === "Routine") m.upper = "carry";
    return m;
  }
}

// Highest walkable surface under a point, no more than `step` above height y.
export function floorAt(x: number, z: number, y: number, step = 0.45) {
  // Open country is as good a floor as any (src/terrain.ts).
  let best = terrainAt(x, z);
  if (best > y + step) best = -Infinity;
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
  // The head, chest and hips keep out of the wall and its strips, the
  // figure drawn out from the face as far as the clip leans them into it;
  // the hands and feet are fitted after, where they hold.
  const slabs = wallSlabs(p, wall);
  bodyOut(rig, pose, p, slabs);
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
    caught = m ? 1 : caughtOf(g.age),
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
    // Out of the hands' range the hold is let go of, easing off over the
    // last 10 cm rather than all at once. Catching it, the hands go for it
    // from as far below as a hold can be caught, easing in over 40 cm as
    // the body rises.
    const low = (m ? 0.2 : 0.55) * rig.scale,
      high = (m ? 2.15 : caught < 1 ? 2.6 : 1.95) * rig.scale,
      edge = (!m && caught < 1 ? 0.4 : 0.1) * rig.scale;
    const hold = ledgeHand(rig, pose, hand, side, at, caught < 1);
    // Pressing down on a ledge the body has risen too far above to reach,
    // the hand lets go, the arm straightening.
    // Still on the hold it is leaving, it lifts off slowly; nor does it
    // press there with the shoulder right over it, the arm folded flat,
    // where the elbow could go either way round.
    const leaving = !!m && !shimmy && h === m.release;
    // Over a top or up onto a storey ledge the hands press on it until the
    // body is over the foot, the arms straightening as it rises past them
    // and the hands lifting off only once well out of reach.
    if (m && !shimmy)
      w = Math.min(
        w,
        steppingPlant(m)
          ? (hold.slack + 0.1 * rig.scale) / 0.08
          : (hold.slack + 0.01) / (leaving ? 0.2 : 0.08),
      );
    if (leaving) w = Math.min(w, (hold.open - 0.12) / 0.1);
    w *= caught;
    w *= Math.min(1, Math.max(0, (high - at[1]) / edge));
    w *= Math.min(1, Math.max(0, (at[1] - low) / edge));
    return { hand, side, w: Math.max(0, w), ...hold };
  });
  // Short arms that cannot reach the hold from the hang lift the body until
  // they can.
  const raise = Math.max(0, ...holds.map((d) => d.short * Math.min(1, d.w)));
  pose.root[1] += raise;
  if (m) for (const d of holds) tuckElbow(rig, pose, p, m, d, slabs);
  let placed = false;
  if (held) holds.forEach((d, i) => (held[i] = Math.min(1, d.w)));
  for (const d of holds) {
    if (d.w <= 0) continue;
    limb(rig, pose, d.hand, d.wrist, d.pole, d.w);
    const s = solve(rig, pose),
      turn = nlerp(s.turn[d.hand], d.turn, Math.min(1, d.w));
    pose.q[d.hand] = multiply(conjugate(s.turn[d.hand - 1]), turn);
    placed = true;
  }
  if (m && m.kind !== "shimmy") {
    if (m.kind === "down") stepFoot(rig, pose, p, m, wall);
    else climbFeet(rig, pose, p, m, wall, slabs);
    if (m.kind === "mantle" || m.kind === "up")
      limbsApart(
        rig,
        pose,
        p,
        m,
        slabs,
        holds.map((d) => Math.min(1, d.w)),
      );
  }
  // A hand not wholly on the hold, reaching for it or free, keeps out of
  // the wall and the ledge strips standing out from it, and so do the feet
  // and, turning about the line from hip to ankle or shoulder to wrist,
  // the knees and elbows.
  for (const [i, hand] of [index.LeftHand, index.RightHand].entries()) {
    // A hand settling onto its hold is let onto it over the last of the way.
    const free = Math.min(1, (1 - holds[i].w) * 4);
    if (free > 0) endOut(rig, pose, p, hand, handSpots, slabs, free);
    midOut(rig, pose, p, hand, limbClear.elbow, slabs);
  }
  for (const foot of [index.LeftFoot, index.RightFoot]) {
    endOut(rig, pose, p, foot, footSpots, slabs);
    midOut(rig, pose, p, foot, limbClear.knee, slabs);
  }
  return placed;
}
// How far the round of each part of a limb keeps from a wall, in metres on
// the reference figure: the sphere about the knee, the elbow, and about
// points on the hand and foot, each in its own bone's frame.
export const limbClear = {
  knee: 0.07,
  elbow: 0.045,
  shin: 0.07,
  forearm: 0.05,
};
// A spot on the sole of a foot sits its round above the sole, however
// far below the ankle the figure's sole is; over a top it stands on it
// rather than being pushed out of it. One `tipped` counts only while the
// foot is tipped up, on the wall or swinging past an edge.
type Spot = { at: Vec; r: number; sole?: boolean; tipped?: boolean };
// The round of the front of the knee, in the shin's frame.
const kneeCap: Spot = { at: [0, 0.03, 0.05], r: 0.07 };
const handSpots: Spot[] = [
  { at: [0, 0, 0], r: 0.035 },
  { at: [0, -0.05, 0], r: 0.03 },
  { at: [0, -0.095, 0], r: 0.025 },
  { at: [0, -0.15, 0], r: 0.015 },
];
const footSpots: Spot[] = [
  { at: [0, 0, 0], r: 0.03 },
  { at: [0, -0.015, 0.19], r: 0.015 },
  { at: [0, -0.01, -0.05], r: 0.025 },
  // The sole, under the ball of the foot and the toes.
  { at: [0, 0, 0.08], r: 0.02, sole: true },
  { at: [0, 0, 0.19], r: 0.02, sole: true },
  { at: [-0.035, 0, 0.18], r: 0.025, sole: true, tipped: true },
  { at: [0.035, 0, 0.18], r: 0.025, sole: true, tipped: true },
];
// The face a gripped wall shows the body, in character space: the face of
// every box flush with the gripped one and level with the body, from the
// bottom to the top of each, with the storey strips standing out from it.
// On a box's face the dressing drawn on it (src/drawnRelief.ts) stands
// `proud` of it: how far, at most, across the face from x - half to
// x + half in character space and from y0 to y1 up it, in the world.
type Slab = {
  face: number;
  lo: number;
  hi: number;
  proud?: (x: number, y0: number, y1: number, half: number) => number;
};
function wallSlabs(p: Player, wall: number): Slab[] {
  const g = p.tr.grip!,
    plane = (a: Box) =>
      a.x * g.x + a.z * g.z - Math.abs(g.x * a.w + g.z * a.d) / 2,
    at = plane(g.b),
    c = Math.cos(p.facing),
    n = Math.sin(p.facing),
    onX = Math.abs(g.x) > Math.abs(g.z),
    out: Slab[] = [];
  for (const a of solids) {
    if (a.angle || a.feature || Math.abs(plane(a) - at) > 0.05) continue;
    const side = Math.abs((p.x - a.x) * g.z - (p.z - a.z) * g.x);
    if (side > Math.abs(g.z * a.w + g.x * a.d) / 2 + 0.6) continue;
    const face = wall + plane(a) - at,
      top = a.y + a.h / 2,
      // Across the face in the world, at x in character space on it.
      u = (x: number) =>
        onX ? p.z - x * n + face * c : p.x + x * c + face * n;
    out.push({
      face,
      lo: a.y - a.h / 2,
      hi: top,
      proud: (x, y0, y1, half) =>
        drawnProud(a, -g.x, -g.z, u(x - half), u(x + half), y0, y1),
    });
    for (const h of holdsOf(a))
      if (h < top - 0.01)
        out.push({ face: face - stripDepth, lo: h - 0.14, hi: h });
  }
  return out;
}
// How far towards the wall, in character space, a sphere of radius r at
// height y (in the world) and z can be. Over the top of a box, or under
// it, past its face, it is clear of that box: it is on it or beneath it,
// unless `over` is set, for the trunk, which must not lie on the edge
// either. Given x, across the wall in character space, it keeps out of
// the dressing drawn on the face too, as far as it stands proud within
// `wide` to either side. With `stand` set, for the sole of a foot, one
// over a top within its round of it stands on it, unless it is at the
// edge and has come down below it.
function zLimit(
  slabs: Slab[],
  y: number,
  z: number,
  r: number,
  over = false,
  x?: number,
  wide = r,
  stand = false,
) {
  let limit = Infinity;
  for (const s of slabs) {
    const face =
      s.face -
      (x !== undefined && s.proud
        ? s.proud(x, y - r, y + r, Math.max(r, wide))
        : 0);
    if (stand && z > face && y > s.hi - r && (z - face > r || y > s.hi - 0.005))
      continue;
    if (y >= s.lo && y <= s.hi) limit = Math.min(limit, face - r);
    else if (z <= face || over) {
      const dy = y > s.hi ? y - s.hi : s.lo - y;
      if (dy < r) limit = Math.min(limit, face - Math.sqrt(r * r - dy * dy));
    }
  }
  return limit;
}
// The round of the trunk: about the chest, the head and the hips, in
// metres on the reference figure, each in its own bone's frame.
const bodySpots: [number, Vec, number][] = [
  [index.Chest, [0, 0.12, 0.03], 0.12],
  [index.Head, [0, 0.1, 0.02], 0.11],
  [index.Hips, [0, 0, 0], 0.12],
];
function bodyOut(rig: Rig, pose: Pose, p: Player, slabs: Slab[]) {
  const s = solve(rig, pose);
  let push = 0;
  for (const [bone, at, r] of bodySpots) {
    const o = rotate(s.turn[bone], at.map((v) => v * rig.scale) as Vec),
      v = s.at[bone].map((x, j) => x + o[j]);
    push = Math.max(
      push,
      v[2] - zLimit(slabs, p.y + v[1], v[2], r * rig.scale, true),
    );
  }
  if (push > 0) pose.root[2] -= push;
}
// Push a hand or foot straight out from the wall far enough for each of
// its spots to clear it, and the shin above a foot; a foot and shin clear
// the dressing drawn on the face as well. The limb keeps its own bend.
function endOut(
  rig: Rig,
  pose: Pose,
  p: Player,
  end: number,
  spots: Spot[],
  slabs: Slab[],
  weight = 1,
) {
  const s = solve(rig, pose),
    hand = end === index.LeftHand || end === index.RightHand,
    // Half the breadth of a foot, either side of its spots.
    wide = 0.05 * rig.scale;
  let push = 0,
    lift = 0;
  // A foot set flat, on a ledge or a top, stands on its sole.
  const flat = rotate(s.turn[end], [0, -1, 0])[1] < -0.99;
  for (const { at, r, sole, tipped } of spots) {
    if (tipped && flat) continue;
    const o = rotate(s.turn[end], [
        at[0] * rig.scale,
        sole ? r * rig.scale - ankleHeight(rig) : at[1] * rig.scale,
        at[2] * rig.scale,
      ]),
      v = s.at[end].map((x, j) => x + o[j]),
      y = p.y + v[1],
      round = r * rig.scale;
    push = Math.max(
      push,
      v[2] -
        zLimit(
          slabs,
          y,
          v[2],
          round,
          false,
          hand ? undefined : v[0],
          wide,
          sole,
        ),
    );
    // A hand over a top, come down into it, rises back onto it.
    if (hand)
      for (const b of slabs)
        if (v[2] > b.face && y < b.hi + round && y > b.hi - 0.15)
          lift = Math.max(lift, b.hi + round - y);
  }
  // Along the shin above a foot, the forearm above a hand.
  for (const f of [0.35, 0.7]) {
    const k = s.at[end - 1],
      v = k.map((x, j) => x + (s.at[end][j] - x) * f),
      r = (hand ? limbClear.forearm : limbClear.shin) * rig.scale;
    push = Math.max(
      push,
      v[2] -
        zLimit(
          slabs,
          p.y + v[1],
          v[2],
          r,
          false,
          hand ? undefined : v[0],
          wide,
        ),
    );
  }
  push *= weight;
  lift *= weight;
  if (push <= 1e-4 && lift <= 1e-4) return;
  const at = s.at[end];
  limb(rig, pose, end, [at[0], at[1] + lift, at[2] - push], [0, 0, 1], 1, 0);
}
// Turn a knee or elbow, of radius r, about the line from the hip to the
// ankle or the shoulder to the wrist, the least way that takes it out of
// the wall, leaving the hand or foot where it is.
function midOut(
  rig: Rig,
  pose: Pose,
  p: Player,
  end: number,
  r: number,
  slabs: Slab[],
) {
  const s = solve(rig, pose),
    a = s.at[parents[parents[end]]],
    k = s.at[parents[end]],
    e = s.at[end],
    radius = r * rig.scale,
    foot = end === index.LeftFoot || end === index.RightFoot;
  let limit = zLimit(
    slabs,
    p.y + k[1],
    k[2],
    radius,
    false,
    foot ? k[0] : undefined,
  );
  // The front of a knee stands out ahead of the joint, the more so on a
  // figure with knee guards: it keeps out too, the joint held back by as
  // much as the cap is ahead of it.
  if (foot) {
    const o = rotate(
        s.turn[parents[end]],
        kneeCap.at.map((v) => v * rig.scale) as Vec,
      ),
      cap = k.map((x, j) => x + o[j]),
      round = kneeCap.r * rig.scale;
    limit = Math.min(
      limit,
      zLimit(slabs, p.y + cap[1], cap[2], round, false, cap[0]) - o[2],
    );
  }
  if (k[2] <= limit) return;
  const u = unit([e[0] - a[0], e[1] - a[1], e[2] - a[2]]),
    t = (k[0] - a[0]) * u[0] + (k[1] - a[1]) * u[1] + (k[2] - a[2]) * u[2],
    c: Vec = [a[0] + u[0] * t, a[1] + u[1] * t, a[2] + u[2] * t],
    off: Vec = [k[0] - c[0], k[1] - c[1], k[2] - c[2]],
    rho = Math.hypot(...off);
  if (rho < 1e-3) return;
  const e1 = off.map((v) => v / rho) as Vec,
    e2 = cross3(u, e1),
    R = Math.hypot(e1[2], e2[2]);
  if (R < 1e-6) return;
  // The knee's z round the circle is c + rho R cos(angle - phi).
  const phi = Math.atan2(e2[2], e1[2]),
    want = (limit - c[2]) / (rho * R);
  let angle: number;
  if (want <= -1) angle = phi + Math.PI;
  else {
    const spread = Math.acos(Math.min(1, want)),
      wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)),
      a1 = wrap(phi + spread),
      a2 = wrap(phi - spread);
    // Of the two ways round, the one that takes the joint out to its own
    // side, away from the body: the same way tick after tick.
    const side = [index.LeftHand, index.LeftFoot].includes(end) ? -1 : 1,
      out = (x: number) => side * (e1[0] * Math.cos(x) + e2[0] * Math.sin(x));
    angle = out(a1) > out(a2) ? a1 : a2;
  }
  const bend = [0, 1, 2].map(
    (i) => e1[i] * Math.cos(angle) + e2[i] * Math.sin(angle),
  ) as Vec;
  limb(rig, pose, end, e, bend, 1);
}
// How far through catching a ledge the hands are, 0 to 1: they reach from
// wherever the jump or fall had them to the hold over the first few ticks
// of the grip instead of all at once.
export const catchTicks = 10;
const caughtOf = (age: number | undefined) =>
  smoothstep(Math.min(1, (age ?? catchTicks) / catchTicks));
// The way a limb ending at `end` bends now, square to the limb: towards
// the front of the thigh for a knee, the back of the upper arm for an
// elbow, as the clips bend them. Read off the bone's own frame, so it holds
// for a straight limb too.
function bendOf(rig: Rig, pose: Pose, end: number): Vec {
  const arm = end === index.LeftHand || end === index.RightHand,
    upper = parents[parents[end]];
  return rotate(solve(rig, pose).turn[upper], [0, 0, arm ? -1 : 1]);
}
// Two-bone IK that eases its bend as well as its reach: the middle joint
// bends `steer` of the way from the way the limb bends now towards the
// pole, turning about the limb rather than jumping across to the pole's
// side the tick the IK takes hold. A limb taken over with a low weight
// keeps the clip's knee or elbow; at `steer` 1 it bends to the pole.
export function limb(
  rig: Rig,
  pose: Pose,
  end: number,
  target: Vec,
  pole: Vec,
  weight = 1,
  steer = weight,
) {
  if (weight <= 0) return;
  if (steer >= 1) return reach(rig, pose, end, target, pole, weight);
  const now = bendOf(rig, pose, end);
  const s = solve(rig, pose),
    a = s.at[parents[parents[end]]],
    w = Math.min(1, weight),
    goal = s.at[end].map((v, i) => v + (target[i] - v) * w),
    d = unit([goal[0] - a[0], goal[1] - a[1], goal[2] - a[2]]);
  // Both bends square to the line to where the end goes this time, as
  // reach takes them, and the turn between.
  const flat = (v: Vec): Vec => {
    const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    return unit([v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]]);
  };
  const from = flat(now),
    to = flat(pole),
    c = Math.max(
      -1,
      Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2]),
    ),
    n = cross3(from, to),
    sin = n[0] * d[0] + n[1] * d[1] + n[2] * d[2],
    angle = Math.atan2(sin, c) * Math.max(0, Math.min(1, steer));
  // Rodrigues about d, which `from` is square to.
  const k = cross3(d, from),
    bend: Vec = [0, 1, 2].map(
      (i) => from[i] * Math.cos(angle) + k[i] * Math.sin(angle),
    ) as Vec;
  reach(rig, pose, end, target, bend, weight);
}
const cross3 = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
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
function ledgeHand(
  rig: Rig,
  pose: Pose,
  hand: number,
  side: number,
  at: Vec,
  catching = false,
) {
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
    // How high the arm reaches above the shoulder at the hold's distance
    // out from it. Catching a hold from a jump short of the wall, as if it
    // were no further out than most of the arm: further, rising would not
    // bring it into reach, and the body would be lifted all the way to it.
    across = dx * dx + dz * dz,
    level = Math.sqrt(
      Math.max(
        0,
        arm * arm - (catching ? Math.min(across, (0.8 * arm) ** 2) : across),
      ),
    );
  // The elbows bend out, back and down, hanging and pressing alike: never
  // straight back or up, which the line from the shoulder to a hand on the
  // ledge comes round to as the shoulder rises past it, flipping the elbow
  // over.
  const pole: Vec = [side * 0.7, -0.4, -0.6];
  return {
    wrist,
    turn,
    pole,
    short: Math.max(0, dy - level),
    // How much further than the wrist the arm could reach, below it.
    slack: dy < 0 ? arm - Math.hypot(dx, dy, dz) : arm,
    // How far the arm is from folded up, the wrist at the shoulder, as a
    // share of its length.
    open: Math.hypot(dx, dy, dz) / arm,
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
  limb(rig, pose, foot, target, [side * 0.8, 0.3, 0.5], w);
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
// close together leaves the feet to the clip. On a face dressed with
// timber, trim or a house front, a foot on the wall stands out from it as
// far as the dressing under its sole stands proud, so it presses on the
// drawn surface rather than going into it.
function climbFeet(
  rig: Rig,
  pose: Pose,
  p: Player,
  m: Move,
  wall: number,
  slabs: Slab[],
) {
  const g = p.tr.grip!,
    k = m.tick / m.ticks,
    over = m.kind === "mantle",
    plan = over ? mantleFeet : gapOf(m) < storeyGap ? reachFeet : leapFeet,
    scale = rig.scale,
    ankle = ankleHeight(rig),
    fade = 0.05,
    // How far the body has gone along the wall since the move began.
    drift = (p.x - m.from.x) * g.z - (p.z - m.from.z) * g.x;
  // How far the drawn dressing stands proud of the face, at most, within
  // half a foot's breadth of x in character space and from y0 to y1.
  const half = 0.06 * scale;
  const proud = (x: number, y0: number, y1: number) => {
    let most = 0;
    for (const s of slabs)
      if (s.proud && y1 >= s.lo && y0 <= s.hi)
        most = Math.max(most, s.proud(x, y0, y1, half));
    return most;
  };
  // A spot in wall terms: to the side, its height, and how far out from
  // the face (negative over a top), with the foot's turn.
  const place = (q: Plant, side: number) => {
    let y: number, d: number, turn: Quat;
    const x = side * (q.ledge ? (q.x ?? 0.12) : 0.13) * scale;
    if (!q.ledge) {
      turn = euler(-wallTilt, side * 8);
      y = (q.grab ? m.grab : m.release) - (q.drop ?? 1) * scale;
      // Along the sole from the toes to the heel, each point of it as far
      // out as the drawn face under it: on a bare face the toes touch.
      d = -Infinity;
      for (const f of [footToe, footToe * 0.55, 0.1 * footToe, -0.06]) {
        const o = rotate(turn, [0, -ankle, f * scale]),
          at = y + o[1];
        d = Math.max(
          d,
          o[2] + proud(x - drift + o[0], at - 0.02 * scale, at + 0.02 * scale),
        );
      }
      d += 0.005;
    } else if (over) {
      turn = euler(0, side * (q.x !== undefined ? wideTurn : footTurn[1]));
      y = m.release + ankle;
      d = -(q.in ?? footIn);
    } else {
      // The toes as far out as anything drawn on the face over the strip.
      turn = euler(0, side * toeOut);
      y = m.release + ankle;
      d =
        0.015 +
        footToe * scale * Math.cos((toeOut * Math.PI) / 180) +
        proud(x - drift, m.release, m.release + 0.12 * scale);
    }
    return { x, y, d, turn };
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
    // The knee out to the side on the wall, clear of it; up over a foot
    // above the hip, and forward and out once the hip is over it.
    const poleOf = (q: Plant, target: Vec): Vec => {
      const high = Math.min(1, Math.max(0, (s0.at[hip][1] - target[1]) / 0.5));
      return !q.ledge
        ? [side * 0.8, 0.5, 0.15]
        : q.x !== undefined
          ? // Set down wide, outside the hand, the knee out to the side.
            ((o: Vec) => [side * o[0], o[1] * (1 - high), o[2]] as Vec)(
              over ? kneeOut : kneeOutUp,
            )
          : [
              side * (0.4 + 0.4 * high),
              1 - 0.8 * high,
              (over ? 0.4 : 0.25) + 0.2 * high,
            ];
    };
    let target = local(at),
      turn = at.turn,
      w = 1,
      pole = poleOf(q, target),
      // How far the knee turns from the clip's bend to the pole.
      steer = 1;
    const planted = i >= 0 && k >= q.on;
    if (i < 0) w = steer = 1 - smoothstep(Math.min(1, (k - q.off) / fade));
    else if (prev && k < q.lift) {
      // Taken off the last spot, back to the clip until it lifts again.
      const was = place(prev, side);
      target = local(was);
      turn = was.turn;
      pole = poleOf(prev, target);
      w = steer = 1 - smoothstep(Math.min(1, (k - prev.off) / fade));
    } else if (k < q.lift) w = 0;
    else if (!planted) {
      // On its way, from the last spot or from where the clip has it: out
      // from the wall and in square to it, or up over the corner of the
      // ledge and down onto it. From the clip the knee turns to the pole
      // as the foot goes; from a spot, from that spot's pole to this one's.
      const chained = prev && q.lift <= prev.off + 1e-6,
        start = chained ? Math.max(q.lift, prev.off) : q.lift,
        u = smoothstep((k - start) / (q.on - start)),
        from = chained
          ? place(prev, side)
          : {
              x: s0.at[foot][0] + drift,
              y: p.y + s0.at[foot][1],
              d: wall - s0.at[foot][2],
              turn: s0.turn[foot],
            },
        // Up over a top from high on the wall, a short step, the foot
        // lifting only as far as clears the corner.
        lift = (over && q.ledge ? overClear : swingClear) * scale,
        // Coming up over a ledge, out past the dressing under its corner.
        edge = q.ledge
          ? proud(at.x - drift, m.release - 0.2 * scale, m.release + 0.06)
          : 0,
        c1 = q.ledge
          ? {
              y: Math.max(from.y, at.y - lift),
              d: Math.max(from.d, at.d) + 0.8 * lift + edge,
            }
          : { y: from.y, d: from.d + lift * 0.5 },
        c2 = q.ledge
          ? { y: at.y + lift, d: Math.max(at.d, over ? 0.12 : 0) + 0.06 + edge }
          : { y: at.y, d: at.d + lift * 0.5 },
        bez = (a: number, b: number, c: number, e: number) =>
          (1 - u) ** 3 * a +
          3 * u * (1 - u) ** 2 * b +
          3 * u * u * (1 - u) * c +
          u ** 3 * e;
      target = local({
        // Out to a wide spot before it rises past the hand.
        x:
          from.x +
          (at.x - from.x) *
            (q.x !== undefined
              ? smoothstep(Math.min(1, u * (over ? 1.5 : 2)))
              : u) +
          (q.x !== undefined
            ? side * (over ? swingWide : 0) * scale * Math.sin(Math.PI * u)
            : 0),
        y: bez(from.y, c1.y, c2.y, at.y),
        d: bez(from.d, c1.d, c2.d, at.d),
      });
      turn = nlerp(from.turn, at.turn, smoothstep(Math.min(1, u * 1.3)));
      const to = poleOf(q, target);
      if (chained) {
        const was = poleOf(prev, target);
        pole = [0, 1, 2].map((j) => was[j] + (to[j] - was[j]) * u) as Vec;
      } else [pole, steer] = [to, u];
    }
    if (w <= 0) continue;
    // Out of the leg's reach the foot comes off its spot as far as the leg
    // straightens, rather than letting go.
    limb(rig, pose, foot, target, pole, Math.min(1, w), steer);
    const s = solve(rig, pose),
      set = nlerp(s.turn[foot], turn, Math.min(1, w));
    pose.q[foot] = multiply(conjugate(s.turn[foot - 1]), set);
  }
}
// As the stepping foot swings up onto the ledge outside the hand on its
// side, and as the leg pushes up from it, that elbow bends under the arm by
// the body rather than out: down while the hand is ahead of the shoulder,
// back once the shoulder is over it, as in a press, so the foot and knee come
// up outside the arm and not through it. Reaching up to the hand, or folded
// up with the hand by the shoulder about to let go, the elbow stays out as
// the hold has it; nor does the forearm go into the wall under the hold, the
// elbow coming only as far under as keeps it out.
function tuckElbow(
  rig: Rig,
  pose: Pose,
  p: Player,
  m: Move,
  hold: { hand: number; side: number; wrist: Vec; pole: Vec; open: number },
  slabs: Slab[],
) {
  const { hand, side } = hold,
    step = side === Math.sign(m.leg) ? steppingPlant(m) : undefined;
  if (!step) return;
  const k = m.tick / m.ticks,
    sh = solve(rig, pose).at[hand - 2],
    d = unit(sub3(hold.wrist, sh)),
    t =
      smoothstep(Math.min(1, Math.max(0, (k - step.lift + 0.08) / 0.12))) *
      smoothstep(
        Math.min(1, Math.max(0, ((m.kind === "up" ? 0.4 : 0.6) - d[1]) / 0.3)),
      ) *
      smoothstep(Math.min(1, Math.max(0, (hold.open - 0.25) / 0.15)));
  if (t <= 0) return;
  // A quarter turn down from the arm.
  const under: Vec = [side * elbowUnder, -Math.max(0, d[2]), Math.min(0, d[1])],
    poleAt = (u: number) =>
      hold.pole.map((v, j) => v + (under[j] - v) * u) as Vec,
    lengths = [length(rig.offsets[hand - 1]), length(rig.offsets[hand])],
    into = (pole: Vec) => {
      const el = elbowAt(sh, hold.wrist, lengths, pole);
      let most = 0;
      for (const f of [0, 0.25, 0.5]) {
        const v = add3(el, times3(sub3(hold.wrist, el), f));
        most = Math.max(
          most,
          v[2] - zLimit(slabs, p.y + v[1], v[2], forearmRound * rig.scale),
        );
      }
      return most;
    },
    allowed = Math.max(into(hold.pole) - 0.001, 0.002 * rig.scale);
  let u = t;
  for (let n = 0; n < 8 && u > 1e-6 && into(poleAt(u)) > allowed; n++)
    u -= t / 8;
  hold.pole = poleAt(Math.max(0, u));
}
// The round of a forearm against the wall, in metres on the reference
// figure.
const forearmRound = 0.035;
// The stepping foot's spot on the ledge in a pull up over the top or a
// step up a storey, the one it pushes up from.
function steppingPlant(m: Move): Plant | undefined {
  if (m.kind === "mantle") return pushPlant(mantleFeet);
  if (m.kind === "up" && gapOf(m) >= storeyGap) return pushPlant(leapFeet);
  return undefined;
}
// How far out the elbow on the stepping leg's side bends as the foot swings
// up past it and pushes, against the way under the arm.
export const elbowUnder = 0.05;
// Which way the knee of a foot set down wide on the ledge bends, on the
// right side: out, and up while the hip is below the foot. Over a top the
// foot steps up from high on the wall, the hips just under the edge, and
// the knee goes as much up as out, beside the elbow and below it.
export const kneeOut: Vec = [0.55, 0.8, 0.35],
  kneeOutUp: Vec = [0.55, 0.8, 0.35];
// The rounds of the arms and legs, in metres on the reference figure, that
// keep them from passing through one another: each a capsule along its
// bone, the hand's out to the fingertips, the foot's to the toes.
export const limbRounds = {
  upperArm: 0.075,
  forearm: 0.06,
  hand: 0.045,
  thigh: 0.11,
  shin: 0.085,
  foot: 0.06,
  trunk: 0.13,
  gap: 0.01,
};
// Pulling up over the top or stepping up a storey, the knee comes up close
// by the arm on its side, the arm pressing down on the ledge or hanging
// free as the body rises over the foot. Neither goes through the other:
// on each side the elbow turns about the line from the shoulder to the
// wrist, the hand staying where it holds, and the knee about the line from
// the hip to the ankle, the foot staying where it stands, as little as
// takes them apart, and an arm off the hold swings out from the shoulder
// as well, as far as it is free. `held` is how far each hand, left then
// right, is on the hold.
function limbsApart(
  rig: Rig,
  pose: Pose,
  p: Player,
  m: Move,
  slabs: Slab[],
  held: number[],
) {
  const k = m.tick / m.ticks,
    was = limbsTurned.get(m),
    turned = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
  limbsApartSides(rig, pose, p, m, k, was, turned, slabs, held);
  limbsTurned.set(m, { k, x: turned });
}
// How far limbsApart last turned each side's limbs through a move, and when.
const limbsTurned = new WeakMap<Move, { k: number; x: number[][] }>();
// How fast, in radians a tick, limbsApart turns a limb on from where it last
// had it.
export const limbTurnRate = 0.4;
// The most limbsApart turns an elbow about the line from the shoulder to the
// wrist, in radians: further, it would wind the arm round.
export const elbowTurnMost = 1;
function limbsApartSides(
  rig: Rig,
  pose: Pose,
  p: Player,
  m: Move,
  k: number,
  was: { k: number; x: number[][] } | undefined,
  turned: number[][],
  slabs: Slab[],
  held: number[],
) {
  const s = solve(rig, pose),
    r = limbRounds,
    sc = rig.scale,
    gap = r.gap * sc;
  for (const side of [-1, 1]) {
    const hand = side < 0 ? index.LeftHand : index.RightHand,
      foot = side < 0 ? index.LeftFoot : index.RightFoot,
      sh = s.at[hand - 2],
      el = s.at[hand - 1],
      wr = s.at[hand],
      tip = add3(
        wr,
        rotate(s.turn[hand], [0, -0.6 * length(rig.offsets[hand - 1]), 0]),
      ),
      hip = s.at[foot - 2],
      kn = s.at[foot - 1],
      an = s.at[foot],
      toe = add3(
        an,
        rotate(s.turn[foot], [0, -ankleHeight(rig), footToe * sc]),
      ),
      heel = add3(
        an,
        rotate(s.turn[foot], [0, -0.7 * ankleHeight(rig), -0.04 * sc]),
      ),
      free = Math.max(0, 1 - held[side < 0 ? 0 : 1]),
      // An arm off the hold swings only once well clear of it.
      loose = smoothstep(Math.min(1, Math.max(0, (free - 0.3) / 0.7)));
    const armAxis = unit(sub3(wr, sh)),
      legAxis = unit(sub3(an, hip));
    // The limbs with the elbow turned by e, the knee by k, and the arm
    // swung out from the shoulder by a and back by f, as far as it is free.
    const place = (e: number, k: number, a: number, f: number) => {
      const swing = (v: Vec) =>
        add3(
          sh,
          spin(
            [1, 0, 0],
            loose > 0 ? f : 0,
            spin([0, 0, 1], loose > 0 ? side * a : 0, sub3(v, sh)),
          ),
        );
      const e1 = add3(sh, spin(armAxis, e, sub3(el, sh)));
      return {
        arm: [sh, swing(e1), swing(wr), swing(tip)],
        leg: [hip, add3(hip, spin(legAxis, k, sub3(kn, hip))), an, toe, heel],
      };
    };
    const armR = [r.upperArm, r.forearm, r.hand].map((v) => v * sc),
      // The thigh, the shin, and the foot from the ankle to the toes and
      // along the sole from the heel.
      legBones = [
        [0, 1, r.thigh],
        [1, 2, r.shin],
        [2, 3, r.foot],
        [4, 3, r.foot],
      ],
      chest = s.at[index.Chest],
      neck = s.at[index.Neck],
      trunkR = r.trunk * sc;
    // The knee turns only out, away from the body, and the arm swings only
    // out from the shoulder: the way the knee goes out at the least turn.
    const outward = Math.sign(
      side * (place(0, 0.01, 0, 0).leg[1][0] - kn[0]) || 1,
    );
    // How far the elbow and forearm go into the chest, past where the clip
    // has them already.
    const inChest = (arm: Vec[]) =>
      Math.min(
        segmentGap(arm[1], arm[2], chest, neck) - armR[1],
        segmentGap(arm[1], arm[1], chest, neck) - armR[0],
      ) - trunkR;
    const chest0 = Math.min(0, inChest(place(0, 0, 0, 0).arm));
    // How far the knee, the shin, the elbow and the forearm go into the
    // wall and its ledges, as the wall passes measure them.
    const inWall = (arm: Vec[], leg: Vec[]) => {
      const each: number[] = [];
      const check = (v: Vec, round: number, foot: boolean) =>
        each.push(
          Math.max(
            v[2] -
              zLimit(
                slabs,
                p.y + v[1],
                v[2],
                round * sc,
                false,
                foot ? v[0] : undefined,
              ),
            // Over a top or a ledge, down into it from above.
            ...slabs.map((b) =>
              foot && v[2] > b.face && p.y + v[1] > b.hi - 0.2
                ? b.hi + round * sc - p.y - v[1]
                : -Infinity,
            ),
          ),
        );
      check(leg[1], limbClear.knee, true);
      // The front of the knee, out ahead of the joint the way it bends.
      const off = sub3(leg[1], hip),
        bend = unit(sub3(off, times3(legAxis, dot3(off, legAxis))));
      check(add3(leg[1], times3(bend, kneeCap.at[2] * sc)), kneeCap.r, true);
      for (const f of [0.35, 0.7])
        check(
          add3(leg[1], times3(sub3(leg[2], leg[1]), f)),
          limbClear.shin,
          true,
        );
      check(arm[1], limbClear.elbow, false);
      for (const f of [0.25, 0.5])
        check(add3(arm[1], times3(sub3(arm[2], arm[1]), f)), 0.035, false);
      return each;
    };
    const wall0 = (() => {
      const { arm, leg } = place(0, 0, 0, 0);
      return inWall(arm, leg);
    })();
    // How far into one another the limbs go, squared and summed over each
    // bone of the arm against each of the leg, short of the gap, and what
    // turning them costs: the elbow least, the knee more, the arm's swing
    // most, the more so the firmer the hand holds.
    const cost = (x: number[]) => {
      const k = outward * Math.max(0, x[1]),
        { arm, leg } = place(x[0], k, Math.max(0, x[2]), x[3]);
      let into = 0;
      inWall(arm, leg).forEach((d, i) => {
        const w = d - Math.max(0, wall0[i]);
        if (w > 0) into += w * w * 1e7;
      });
      for (let i = 0; i < 3; i++)
        for (const [a, b, round] of legBones) {
          const d =
            segmentGap(arm[i], arm[i + 1], leg[a], leg[b]) -
            armR[i] -
            round * sc -
            gap;
          if (d < 0) into += d * d;
        }
      const c = inChest(arm) - chest0;
      if (c < 0) into += c * c;
      return (
        into * 400 +
        0.002 * x[0] * x[0] +
        0.01 * x[1] * x[1] +
        (0.01 * (100 * x[2] * x[2] + x[3] * x[3])) / (loose * loose + 1e-3)
      );
    };
    // Where the limbs were turned to last time, so they turn on from there
    // no faster than `limbTurnRate` a tick rather than snapping round.
    const last = was?.x[side < 0 ? 0 : 1] ?? [0, 0, 0, 0],
      rate =
        limbTurnRate * Math.max(1, was ? Math.abs(k - was.k) * m.ticks : 1),
      eased = (x: number[]) =>
        x.map((v, i) => Math.min(last[i] + rate, Math.max(last[i] - rate, v)));
    // Down the slope from where they were and from the limbs as the clip and
    // the holds have them, and failing that from the knee out and the arm
    // swung out, forward or back as far as it is free, keeping the least
    // costly.
    const descend = (x: number[]) => {
      let c = cost(x),
        step = 0.08;
      for (let n = 0; n < 60 && step > 1e-3 && c > 1e-5; n++) {
        const g = x.map((_, i) => {
          const h = 1e-3,
            up = x.slice(),
            dn = x.slice();
          up[i] += h;
          dn[i] -= h;
          return (cost(up) - cost(dn)) / (2 * h);
        });
        const norm = Math.hypot(...g);
        if (norm < 1e-9) break;
        const next = x.map((v, i) => v - (step * g[i]) / norm),
          cn = cost(next);
        if (cn < c) {
          x = next;
          c = cn;
          step *= 1.2;
        } else step *= 0.5;
      }
      return { x, c };
    };
    let best = { x: [0, 0, 0, 0], c: cost([0, 0, 0, 0]) };
    if (best.c > 0 || last.some((v) => v)) {
      best = descend([0, 0, 0, 0]);
      // Kept the way it went last time, the arm swung the same side of the
      // leg, unless the other way is clearly better.
      if (last.some((v) => v)) {
        const on = descend(last.slice());
        if (on.c < best.c + 0.01) best = on;
      }
      for (const seed of [
        [0, 0.5, 0, 0],
        [0, 0, 0.4, -0.5],
        [0, 0, 0.4, 0.5],
        [0, 0.5, 0.5, 0],
      ]) {
        if (best.c < 0.05) break;
        const o = descend(seed.slice());
        if (o.c < best.c - 1e-3) best = o;
      }
    }
    const goal = [
        Math.max(-elbowTurnMost, Math.min(elbowTurnMost, best.x[0])),
        Math.max(0, best.x[1]),
        loose > 0 ? Math.max(0, best.x[2]) : 0,
        loose > 0 ? best.x[3] : 0,
      ],
      slow = eased(goal),
      // Easing on from last time, never further into the wall than the
      // clip and the holds have the limbs: as near the eased turn as that
      // allows.
      wallOver = (x: number[]) => {
        const { arm, leg } = place(x[0], outward * x[1], x[2], x[3]);
        return inWall(arm, leg).reduce(
          (t, d, i) => t + Math.max(0, d - Math.max(0, wall0[i]) - 5e-4),
          0,
        );
      };
    let x = goal;
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const at = slow.map((v, i) => v + (goal[i] - v) * f);
      if (wallOver(at) <= 0) {
        x = at;
        break;
      }
    }
    turned[side < 0 ? 0 : 1] = x.slice();
    if (x.every((v) => Math.abs(v) < 1e-6)) continue;
    x[1] *= outward;
    const { arm, leg } = place(x[0], x[1], x[2], x[3]);
    if (Math.abs(x[1]) > 1e-4) {
      const bend = sub3(leg[1], hip),
        t = dot3(bend, legAxis);
      limb(rig, pose, foot, an, unit(sub3(bend, times3(legAxis, t))), 1);
    }
    if (Math.abs(x[0]) + Math.abs(x[2]) + Math.abs(x[3]) > 1e-4) {
      const now = solve(rig, pose),
        axis = unit(sub3(arm[2], arm[0])),
        bend = sub3(arm[1], arm[0]),
        t = dot3(bend, axis),
        turn = now.turn[hand];
      limb(rig, pose, hand, arm[2], unit(sub3(bend, times3(axis, t))), 1);
      // The hand swings with the arm.
      const swung = multiply(
          multiply(axisTurn([1, 0, 0], x[3]), axisTurn([0, 0, 1], side * x[2])),
          turn,
        ),
        after = solve(rig, pose);
      pose.q[hand] = multiply(conjugate(after.turn[hand - 1]), swung);
    }
  }
}
const add3 = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times3 = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axisTurn = (axis: Vec, angle: number): Quat => {
  const h = Math.sin(angle / 2);
  return [axis[0] * h, axis[1] * h, axis[2] * h, Math.cos(angle / 2)];
};
// v turned by `angle` about the unit `axis`.
const spin = (axis: Vec, angle: number, v: Vec): Vec =>
  angle ? rotate(axisTurn(axis, angle), v) : v;
// Where reach puts the middle joint of a limb from `a` to `end`, its two
// bones `lengths` long, bending towards `pole`.
function elbowAt(a: Vec, end: Vec, lengths: number[], pole: Vec): Vec {
  const [l1, l2] = lengths,
    line = sub3(end, a),
    d = Math.min(
      l1 + l2 - 1e-4,
      Math.max(Math.abs(l1 - l2) + 1e-4, Math.hypot(...line)),
    ),
    dir = unit(line),
    t = dot3(pole, dir),
    to = unit(sub3(pole, times3(dir, t))),
    cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))),
    sin = Math.sqrt(1 - cos * cos);
  return add3(a, times3(add3(times3(dir, cos), times3(to, sin)), l1));
}
// The least distance between the segments from a to b and from c to d.
function segmentGap(a: Vec, b: Vec, c: Vec, d: Vec) {
  const u = sub3(b, a),
    v = sub3(d, c),
    w = sub3(a, c),
    uu = dot3(u, u),
    uv = dot3(u, v),
    vv = dot3(v, v),
    uw = dot3(u, w),
    vw = dot3(v, w),
    den = uu * vv - uv * uv;
  let sN: number,
    sD = den,
    tN: number,
    tD = den;
  if (den < 1e-9) {
    sN = 0;
    sD = 1;
    tN = vw;
    tD = vv;
  } else {
    sN = uv * vw - vv * uw;
    tN = uu * vw - uv * uw;
    if (sN < 0) {
      sN = 0;
      tN = vw;
      tD = vv;
    } else if (sN > sD) {
      sN = sD;
      tN = vw + uv;
      tD = vv;
    }
  }
  if (tN < 0) {
    tN = 0;
    if (-uw < 0) sN = 0;
    else if (-uw > uu) sN = sD;
    else {
      sN = -uw;
      sD = uu;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-uw + uv < 0) sN = 0;
    else if (-uw + uv > uu) sN = sD;
    else {
      sN = -uw + uv;
      sD = uu;
    }
  }
  const sc = Math.abs(sN) < 1e-9 ? 0 : sN / sD,
    tc = Math.abs(tN) < 1e-9 ? 0 : tN / tD;
  return Math.hypot(...sub3(add3(w, times3(u, sc)), times3(v, tc)));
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
// How far a foot stepping up onto a top from high on the wall lifts past
// the corner, in metres on the reference figure.
export const overClear = 0.16;
// How far a planted foot turns out from straight ahead, in degrees: on a
// strip, nearly along it, and on a top.
export const footTurn = [70, 30];
// How far a foot set down wide, outside the hand, turns out: little, its
// heel kept off the hand.
export const wideTurn = 8;
// How much further out than its spot a foot going to a wide spot swings,
// passing the shoulder, in metres on the reference figure.
export const swingWide = 0.06;
// How high a hand lifts off the ledge at the middle of a shimmy reach.
export const handLift = 0.06;
const smoothstep = (t: number) => t * t * (3 - 2 * t);

// Hand passes for picking up an arrow and lighting a bomb. Both work in
// character space: feet at the origin, +Z forward.
const ease = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
// The grip in the palm, from the wrist (as src/holster.ts palmGrip).
const palmHold: Vec = [0, -0.07, 0.02];
const toFigure = (
  p: { x: number; y: number; z: number; facing: number },
  w: { x: number; y: number; z: number },
): Vec => {
  const dx = w.x - p.x,
    dz = w.z - p.z,
    c = Math.cos(p.facing),
    s = Math.sin(p.facing);
  return [dx * c - dz * s, w.y - p.y, dx * s + dz * c];
};
// How much of the right hand the reach for a stuck arrow takes at `tick`
// of the pull, and how far back along the shaft's line the tug has drawn
// it: in from the start of the reach, on the shaft from the grip to the
// tug, jerked back, then let go as the hand comes in.
export function pluckWeights(tick: number) {
  const t = pluckTuning,
    u = tick / t.ticks,
    tug = t.tug / t.ticks;
  const weight =
    u <= tug ? ease((u - 0.1) / (0.4 - 0.1)) : 1 - ease((u - tug - 0.1) / 0.2);
  return { weight, back: 0.2 * ease((u - tug) / 0.09) };
}
// The right hand closes on the shaft of an arrow being pulled out (at
// `grip` in the world, else where combat put it), and draws it back
// along the line it went in on the tug. Returns how closed the hand is.
export function pluckHand(
  rig: Rig,
  pose: Pose,
  p: Player,
  c: Combat,
  grip?: { x: number; y: number; z: number },
) {
  const k = c.pluck;
  if (!k) return 0;
  const { weight, back } = pluckWeights(k.tick);
  if (weight <= 0) return 0;
  const dir = c.stuck.place(k.s).dir,
    at = grip ?? k.grip,
    shaft = toFigure(p, {
      x: at.x - dir.x * back,
      y: at.y - dir.y * back,
      z: at.z - dir.z * back,
    });
  const s = solve(rig, pose),
    hand = index.RightHand,
    o = rotate(s.turn[hand], palmHold);
  const target: Vec = [shaft[0] - o[0], shaft[1] - o[1], shaft[2] - o[2]];
  // The elbow out to the side and down, as it is reaching for anything.
  reach(rig, pose, hand, target, [0.9, -0.6, -0.2], weight);
  return weight;
}
// The slow match in the left hand: how long it is from the grip, out of
// the thumb side of the fist.
export const matchLength = 0.17;
// Where the match lights the fuse of the bomb in the right hand: the end
// of the fuse, in character space.
export function fuseEnd(rig: Rig, pose: Pose): Vec {
  const s = solve(rig, pose),
    hand = index.RightHand,
    at = s.at[hand],
    ball = inHand({ x: at[0], y: at[1], z: at[2] }, s.turn[hand], 1, palmBall),
    end = fuseTip(ball.at, ball.turn, 1, 1);
  return [end.x, end.y, end.z];
}
// How much of the left hand the lighting takes at `light` ticks of it:
// in as the bomb comes up, on the fuse till it catches, then away.
export function lightWeight(light: number) {
  const t = bombTuning,
    u = light / t.lightTicks,
    caught = t.catchTick / t.lightTicks;
  return light >= t.lightTicks
    ? 0
    : u <= caught
      ? ease((u - 0.08) / 0.4)
      : 1 - ease((u - caught - 0.03) / 0.15);
}
// The left hand brings the match to the fuse while a bomb is lit: the
// end of the match on the end of the fuse, the match along the line from
// the left shoulder. Returns the weight, and where the match's grip and
// end are (character space) for the renderer.
export function lightHands(rig: Rig, pose: Pose, c: Combat) {
  const l = c.lit;
  if (!l || c.lob || l.light >= bombTuning.lightTicks) return undefined;
  const weight = lightWeight(l.light);
  const fuse = fuseEnd(rig, pose);
  if (weight > 0) {
    const s = solve(rig, pose),
      hand = index.LeftHand,
      shoulder = s.at[index.LeftUpperArm];
    const v: Vec = [
      fuse[0] - shoulder[0],
      fuse[1] - shoulder[1] - 0.12,
      fuse[2] - shoulder[2],
    ];
    const n = length(v) || 1;
    const grip: Vec = [
      fuse[0] - (v[0] / n) * matchLength,
      fuse[1] - (v[1] / n) * matchLength,
      fuse[2] - (v[2] / n) * matchLength,
    ];
    const o = rotate(s.turn[hand], palmHold);
    reach(
      rig,
      pose,
      hand,
      [grip[0] - o[0], grip[1] - o[1], grip[2] - o[2]],
      [-0.9, -0.7, -0.1],
      weight,
    );
  }
  return { weight, fuse };
}
