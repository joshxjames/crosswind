// An additive layer for jumping, on top of whatever clip the animator chose:
// the crouch before take-off (anticipation), the arms and legs opening a
// little at the top of the jump (hang time, timed by src/jumpArc.ts), and
// the knees bending to take every landing (landing recovery), deeper the
// harder the feet came down. It only bends the legs and drops the hips, so
// a landing never stops a run: the gait carries on underneath it. The
// landings that play their own clip (rolls, soft and hard landings) are
// left to it.
//
// The player is driven from the controller's fields (`playerCue`), a guard
// from its leap up a wall and its drop back down (`agentCue`). Applied right
// after the animator, before foot placement, so the feet stay where the
// legs put them: the hips drop by `dip` and the legs fold just enough to
// keep the soles where they were.
import { apex, jumpTuning, leapTuning } from "./jumpArc";
import { euler, index, multiply, type Pose, type Rig } from "./skeleton";
import { scalingTuning } from "./scaling";
import type { Player } from "./controller";
import type { Agent } from "./patrol";

export const jumpPoseTuning = {
  // Metres the hips drop at the bottom of the crouch before a standing
  // jump; a walking jump's is shorter by its share of the ticks.
  crouch: 0.11,
  // Seconds the crouch takes to come out of after the feet leave, and how
  // deep the push off the last stride of a running jump is.
  release: 0.12,
  push: 0.06,
  // Landing: no dip below `soft` m/s, then `perSpeed` metres for each m/s
  // above it, to at most `deepest`. Recovery takes `quick` seconds for a
  // hop and up to `slow` for a big drop, `peak` of the way through at its
  // deepest.
  soft: 1,
  perSpeed: 0.022,
  deepest: 0.3,
  quick: 0.2,
  slow: 0.4,
  peak: 0.18,
  // Degrees the arms and legs open out at the very top of a jump.
  spreadArms: 16,
  spreadLegs: 7,
};
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
// Metres the hips go down for a landing at `impact` m/s, at its deepest.
export function landDepth(impact: number) {
  const T = jumpPoseTuning;
  return Math.min(T.deepest, Math.max(0, (impact - T.soft) * T.perSpeed));
}
// Seconds the recovery from that landing takes.
export function landTime(impact: number) {
  const T = jumpPoseTuning,
    k = Math.min(1, Math.max(0, (impact - T.soft) / 11));
  return T.quick + (T.slow - T.quick) * k;
}
// How far down the hips are `t` seconds after a landing at `impact`: in
// quickly to the deepest point, then smoothly back up to standing.
export function landDip(impact: number, t: number) {
  const T = jumpPoseTuning,
    u = t / landTime(impact);
  if (u < 0 || u >= 1) return 0;
  const shape =
    u < T.peak
      ? Math.sin((Math.PI / 2) * (u / T.peak))
      : 0.5 * (1 + Math.cos((Math.PI * (u - T.peak)) / (1 - T.peak)));
  return landDepth(impact) * shape;
}
// What the layer needs to know about a figure this frame.
export type JumpCue = {
  // Progress through the crouch before take-off, 0 to 1, and how deep that
  // crouch goes as a share of a standing one; 0 for none.
  crouch: number;
  depth: number;
  // In the air on foot, and how much of the float at the top it is in.
  airborne: boolean;
  apex: number;
  // Seconds since the feet last came down, and how fast they hit.
  landed: number;
  impact: number;
  // Something else owns the body: a landing roll, a ledge, the water.
  skip: boolean;
};
// States whose own clip takes the landing, or that are no jump at all.
const owned = new Set([
  "SoftLanding",
  "HardLand",
  "Roll",
  "LandRoll",
  "DiveRoll",
  "ProneDive",
  "ProneLand",
  "Prone",
  "ProneCrawl",
  "ProneRise",
  "Slide",
  "Swim",
  "Dive",
  "Blink",
]);
export function playerCue(p: Player): JumpCue {
  const t = p.tr;
  return {
    crouch: p.windup > 0 ? 1 - p.windup / Math.max(1, p.windupTicks) : 0,
    depth: p.windupTicks / jumpTuning.standing,
    airborne: !p.grounded,
    apex: apex(p.arc, p.vy),
    landed: p.landed / 60,
    impact: p.impact,
    skip:
      !!t.grip ||
      !!t.ride ||
      t.swim ||
      owned.has(p.state) ||
      (!!t.action && t.action !== "Land"),
  };
}
// A guard leaping up to the first hold of a wall crouches at its foot
// first; dropping back down from that hold it lands with bent knees.
export class AgentJumps {
  private dropping = 0;
  private since = Infinity;
  private impact = 0;
  cue(seconds: number, a: Agent): JumpCue {
    const c = a.climb;
    this.since += seconds;
    if (c?.phase === "drop") {
      // Falling from rest at the hold: the speed it arrives at the ground.
      const h = Math.max(0, c.from.y - c.spot.foot.y);
      this.dropping = (2 * h) / (scalingTuning.drop / 60);
    } else if (this.dropping) {
      this.impact = this.dropping;
      this.dropping = 0;
      this.since = 0;
    }
    const crouching = c?.phase === "leap" && c.tick <= leapTuning.crouch;
    return {
      crouch: crouching ? c.tick / leapTuning.crouch : 0,
      depth: 1,
      airborne: !!c && (c.phase === "leap" || c.phase === "drop"),
      apex: 0,
      landed: this.since,
      impact: this.impact,
      // On the wall the holds take the hands and feet.
      skip:
        !a.target.hp || !!a.mount || c?.phase === "hang" || c?.phase === "move",
    };
  }
}
export class JumpPose {
  // Hips drop, m (reference figure), the crouch it had reached when the
  // feet left, and seconds since they did.
  private dip = 0;
  private held = 0;
  private flown = Infinity;
  private crouched = 0;
  private spread = 0;
  private swing = 0;
  private wasAir = false;
  private wasCrouch = false;
  update(seconds: number, cue: JumpCue) {
    const T = jumpPoseTuning;
    if (cue.skip) {
      this.dip = this.spread = this.swing = 0;
      this.held = 0;
      this.flown = Infinity;
      this.wasAir = cue.airborne;
      this.wasCrouch = false;
      return;
    }
    let crouch = 0;
    if (cue.crouch > 0) crouch = T.crouch * cue.depth * smooth(cue.crouch);
    // The feet just left: from the crouch it reached, or for a running jump
    // with no crouch of its own, the push off the last stride.
    if (cue.airborne && !this.wasAir) {
      this.held = this.wasCrouch ? this.crouched : T.push;
      this.flown = 0;
    } else this.flown += seconds;
    const released = cue.airborne
      ? this.held * (1 - smooth(this.flown / T.release))
      : 0;
    const landing = cue.airborne ? 0 : landDip(cue.impact, cue.landed);
    this.dip = Math.max(crouch, released, landing);
    this.crouched = crouch;
    this.wasCrouch = cue.crouch > 0;
    this.wasAir = cue.airborne;
    this.spread = cue.airborne ? cue.apex : 0;
    // The arms draw back into the crouch and swing through on the way up.
    this.swing = crouch / T.crouch;
  }
  // Whether the layer has anything to add this frame.
  get active() {
    return this.dip > 0.001 || this.spread > 0.01 || this.swing > 0.01;
  }
  apply(rig: Rig, pose: Pose) {
    if (!this.active) return;
    const T = jumpPoseTuning,
      drop = this.dip * rig.scale;
    if (drop > 0) {
      // Hips straight down by `drop`, thighs forward and shins back by the
      // angle that lifts each ankle as much, feet back to flat.
      const thigh = Math.abs(rig.offsets[index.LeftLowerLeg][1]),
        shin = Math.abs(rig.offsets[index.LeftFoot][1]),
        bend =
          (Math.acos(Math.max(-1, 1 - drop / (thigh + shin))) * 180) / Math.PI;
      pose.root[1] -= drop;
      for (const [leg, knee, foot] of [
        [index.LeftUpperLeg, index.LeftLowerLeg, index.LeftFoot],
        [index.RightUpperLeg, index.RightLowerLeg, index.RightFoot],
      ]) {
        pose.q[leg] = multiply(pose.q[leg], euler(-bend));
        pose.q[knee] = multiply(pose.q[knee], euler(2 * bend));
        pose.q[foot] = multiply(pose.q[foot], euler(-bend));
      }
      // The chest comes forward over the bent knees.
      pose.q[index.Chest] = multiply(pose.q[index.Chest], euler(bend * 0.35));
    }
    if (this.swing > 0.01) {
      const back = 28 * this.swing;
      pose.q[index.LeftUpperArm] = multiply(
        pose.q[index.LeftUpperArm],
        euler(back),
      );
      pose.q[index.RightUpperArm] = multiply(
        pose.q[index.RightUpperArm],
        euler(back),
      );
    }
    if (this.spread > 0.01) {
      const arms = T.spreadArms * this.spread,
        legs = T.spreadLegs * this.spread;
      pose.q[index.LeftUpperArm] = multiply(
        pose.q[index.LeftUpperArm],
        euler(0, 0, -arms),
      );
      pose.q[index.RightUpperArm] = multiply(
        pose.q[index.RightUpperArm],
        euler(0, 0, arms),
      );
      pose.q[index.LeftUpperLeg] = multiply(
        pose.q[index.LeftUpperLeg],
        euler(-legs, 0, -legs * 0.6),
      );
      pose.q[index.RightUpperLeg] = multiply(
        pose.q[index.RightUpperLeg],
        euler(legs, 0, legs * 0.6),
      );
    }
  }
  // For tests and the debug readout: hips drop in metres (reference).
  get depth() {
    return this.dip;
  }
}
