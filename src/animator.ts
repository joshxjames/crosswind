import { clips, type Clip } from "./clips";
import {
  blend,
  copyPose,
  euler,
  index,
  multiply,
  names,
  nlerp,
  parents,
  restPose,
  type Pose,
  type Rig,
} from "./skeleton";

// What gameplay tells the animation controller each frame. Gameplay stays
// authoritative: nothing here moves the character.
export type Motion = {
  // Movement state from the controller, traversal or an NPC.
  state: string;
  // Horizontal ground speed in metres per second.
  speed: number;
  strafe?: boolean;
  // Upper-body action, or an empty string for none.
  upper?: string;
  // When set, the upper clip follows this 0 to 1 phase instead of the clock.
  scrub?: number;
  // Radians. Positive looks down. Applied while an aiming clip is active.
  pitch?: number;
  // When set, the base clip follows this 0 to 1 progress of a timed move,
  // such as a climbing step, instead of the clock.
  step?: number;
};
const table: { [state: string]: string } = {
  Idle: "idle",
  Walk: "walk",
  Run: "run",
  Sprint: "sprint",
  Crouch: "crouch",
  Sneak: "crouchWalk",
  Jump: "jump",
  PrecisionJump: "jump",
  WallJump: "jump",
  Fall: "fall",
  ControlledDrop: "fall",
  Land: "land",
  SoftLanding: "softLand",
  HardLand: "hardLand",
  Roll: "roll",
  DiveRoll: "diveRoll",
  LandRoll: "landRoll",
  Flip: "flip",
  Slide: "slide",
  Vault: "vault",
  StepOver: "vault",
  LowVault: "vault",
  HighVault: "vault",
  SprintVault: "vault",
  Mantle: "mantle",
  MantleRight: "mantleRight",
  Climb: "climb",
  ClimbLeft: "climbLeft",
  ClimbRight: "climbRight",
  ClimbDownLeft: "climbDownLeft",
  ClimbDownRight: "climbDownRight",
  LedgeHang: "ledge",
  Shimmy: "shimmy",
  ShimmyLeft: "shimmyLeft",
  ShimmyRight: "shimmyRight",
  Swing: "swing",
  LedgeSwing: "swing",
  WallRun: "wallRun",
  Balance: "balance",
  Dive: "dive",
  Ladder: "climb",
  Zipline: "hang",
  Grapple: "grapple",
  Blink: "fall",
  Push: "push",
  Rope: "swing",
  Swim: "swim",
  Underwater: "swim",
  Tread: "tread",
  Defeat: "defeat",
};
export function baseClip(m: Motion) {
  if (m.strafe && (m.state === "Walk" || m.state === "Run")) return "strafe";
  if (m.state === "Balance" && m.speed < 0.3) return "idle";
  return table[m.state] ?? "idle";
}
// Seconds to cross-fade into a clip. Impacts and reactions cut in quickly.
const fades: { [clip: string]: number } = {
  land: 0.04,
  softLand: 0.05,
  hardLand: 0.04,
  roll: 0.06,
  diveRoll: 0.06,
  landRoll: 0.04,
  flip: 0.08,
  slide: 0.08,
  jump: 0.08,
  vault: 0.08,
  mantle: 0.1,
  mantleRight: 0.1,
  climbLeft: 0.1,
  climbRight: 0.1,
  climbDownLeft: 0.1,
  climbDownRight: 0.1,
  defeat: 0.1,
  dive: 0.12,
  grapple: 0.08,
  hurt: 0.04,
  shoot: 0.02,
  shootLong: 0.02,
  parry: 0.05,
  light1: 0.04,
  light2: 0.04,
  light3: 0.04,
  heavy: 0.06,
  takedown: 0.05,
  throw: 0.04,
};
const fadeFor = (clip: string) => fades[clip] ?? 0.16;
// How much of each joint the upper-body layer owns.
export const upperMask = names.map((name) =>
  name === "Hips" || name.includes("Leg") || name.includes("Foot")
    ? 0
    : name === "Spine"
      ? 0.5
      : 1,
);
const aiming = new Set(["aim", "aimLong", "shoot", "shootLong"]);
const ease = (t: number) => t * t * (3 - 2 * t);
export function sample(clip: Clip, phase: number, rig: Rig, out: Pose) {
  const tracks = clip.tracks,
    first = tracks[0],
    last = tracks[tracks.length - 1];
  let a = first,
    b = first,
    t = 0;
  if (phase > first.t && phase < last.t) {
    let i = 0;
    while (phase > tracks[i + 1].t) i++;
    a = tracks[i];
    b = tracks[i + 1];
    t = (phase - a.t) / (b.t - a.t || 1);
  } else if (clip.loop && tracks.length > 1 && phase !== first.t) {
    // Wrap from the last key round to the first.
    a = last;
    t = ((phase - last.t + 1) % 1) / (1 - last.t + first.t);
  } else if (phase >= last.t) a = b = last;
  for (let i = 0; i < names.length; i++) out.q[i] = nlerp(a.q[i], b.q[i], t);
  out.root = [
    (a.root[0] + (b.root[0] - a.root[0]) * t) * rig.scale,
    (a.root[1] + (b.root[1] - a.root[1]) * t) * rig.scale,
    (a.root[2] + (b.root[2] - a.root[2]) * t) * rig.scale,
  ];
  return out;
}
type Layer = {
  clip?: Clip;
  phase: number;
  // The pose at the moment the clip changed, faded out over `fade` seconds.
  from: Pose;
  fade: number;
  left: number;
};
const layer = (): Layer => ({
  phase: 0,
  from: restPose(),
  fade: 0,
  left: 0,
});
export class Animator {
  pose = restPose();
  // Names of clip events crossed during the last update.
  events: string[] = [];
  private base = layer();
  private top = layer();
  private topPose = restPose();
  private topWeight = 0;
  private work = restPose();
  constructor(readonly rig: Rig) {
    this.base.clip = clips.idle;
  }
  get label() {
    return (
      (this.base.clip?.name ?? "") +
      (this.top.clip && this.topWeight > 0.05 ? " + " + this.top.clip.name : "")
    );
  }
  private fire(clip: Clip, before: number, after: number) {
    for (const [t, name] of clip.events) {
      const crossed =
        after >= before
          ? t > before && t <= after
          : clip.loop && (t > before || t <= after);
      if (crossed) this.events.push(name);
    }
  }
  private advance(
    l: Layer,
    next: Clip | undefined,
    current: Pose,
    dt: number,
    rate: number,
    scrub?: number,
  ) {
    if (next !== l.clip) {
      copyPose(current, l.from);
      l.clip = next;
      l.phase = Math.min(1, Math.max(0, scrub ?? 0));
      l.fade = l.left = next ? fadeFor(next.name) : 0.16;
      if (next) this.fire(next, -1, l.phase);
    }
    const clip = l.clip;
    if (!clip) return;
    const before = l.phase;
    if (scrub !== undefined) l.phase = Math.min(1, Math.max(0, scrub));
    else {
      l.phase += (dt * rate) / clip.seconds;
      l.phase = clip.loop ? l.phase % 1 : Math.min(1, l.phase);
    }
    if (l.phase !== before) this.fire(clip, before, l.phase);
    l.left = Math.max(0, l.left - dt);
  }
  update(dt: number, m: Motion) {
    this.events.length = 0;
    const rig = this.rig;
    // Base layer: whole-body movement, paced to the ground speed.
    const base = clips[baseClip(m)];
    const rate =
      base.pace > 0
        ? Math.min(1.7, Math.max(0.45, m.speed / (base.pace * rig.scale)))
        : 1;
    this.advance(this.base, base, this.pose, dt, rate, m.step);
    sample(base, this.base.phase, rig, this.work);
    if (this.base.left > 0)
      blend(
        this.base.from,
        this.work,
        ease(1 - this.base.left / this.base.fade),
        this.work,
      );
    // Upper layer: combat actions over the top of any movement.
    const upper = m.upper ? clips[m.upper] : undefined;
    // A finished action keeps its last pose while its weight fades out.
    if (upper) {
      this.advance(this.top, upper, this.topPose, dt, 1, m.scrub);
      if (this.topWeight <= 0) this.top.left = 0;
    } else if (this.topWeight <= 0) this.top.clip = undefined;
    const step = dt / 0.12;
    this.topWeight = Math.min(
      1,
      Math.max(0, this.topWeight + (upper ? step : -step)),
    );
    if (this.top.clip && this.topWeight > 0) {
      sample(this.top.clip, this.top.phase, rig, this.topPose);
      if (this.top.left > 0 && this.top.fade > 0)
        blend(
          this.top.from,
          this.topPose,
          ease(1 - this.top.left / this.top.fade),
          this.topPose,
        );
      if (aiming.has(this.top.clip.name) && m.pitch) {
        const lift = euler(((m.pitch * 180) / Math.PI) * 0.5);
        for (const bone of [
          index.Chest,
          index.LeftUpperArm,
          index.RightUpperArm,
        ])
          this.topPose.q[bone] = multiply(lift, this.topPose.q[bone]);
      }
      const w = ease(this.topWeight);
      const root = this.work.root;
      blend(
        this.work,
        this.topPose,
        upperMask.map((k) => k * w),
        this.work,
      );
      this.work.root = root;
    }
    copyPose(this.work, this.pose);
    return this.pose;
  }
}
// Total rotation carried by a joint chain, used to check poses in tests.
export const chain = (bone: number): number[] =>
  bone < 0 ? [] : [...chain(parents[bone]), bone];
