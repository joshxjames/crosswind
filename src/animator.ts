import { guardClips } from "./guardMotions";
import { clips, compile, type Clip } from "./clips";
import { smoothSample } from "./moves/smooth";
import { pairedStates } from "./moves/takedown";
import {
  crouchSource,
  gaits as gaitTable,
  gaitSource,
  legLength,
  referenceLeg,
  type GaitName,
} from "./locomotion";
import {
  blend,
  copyPose,
  euler,
  index,
  multiply,
  names,
  nlerp,
  parents,
  reach,
  restPose,
  rotate,
  solve,
  type Pose,
  type Rig,
  type Vec,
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
  // How much of the hips, legs and root the upper clip owns, 0 to 1, for
  // authored melee moves that step, kick or lunge. Left out: none.
  legs?: number;
  // Radians the head is turned to the side, shared down the neck to the
  // chest.
  look?: number;
  // Moves as a guard does (src/guardMotions.ts), and stands ready to fight.
  guard?: boolean;
  ready?: boolean;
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
  ProneDive: "diveProne",
  ProneLand: "proneLand",
  Prone: "prone",
  ProneCrawl: "proneCrawl",
  ProneRise: "proneRise",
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
  LeapLeft: "leapLeft",
  LeapRight: "leapRight",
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
  GrappleWind: "grappleWind",
  Blink: "fall",
  Push: "push",
  Rope: "swing",
  Swim: "swim",
  Underwater: "swim",
  Tread: "tread",
  Defeat: "defeat",
  Fallen: "guardDeath",
  // On horseback, and getting there (src/horses.ts).
  Ride: "ride",
  RideTrot: "rideTrot",
  RideGallop: "rideGallop",
  MountLeft: "mountLeft",
  MountRight: "mountRight",
  DismountLeft: "dismountLeft",
  DismountRight: "dismountRight",
  Thrown: "thrown",
  // Paired takedowns (src/takedown.ts) name their clips as their states.
  ...pairedStates,
};
// How a look to the side is shared between the joints.
const lookShare: [number, number][] = [
  [index.Chest, 0.2],
  [index.Neck, 0.35],
  [index.Head, 0.45],
];
// Below this ground speed a run is a jog: a shorter, slower stride rather
// than the run's full stride played slowly.
export const jogBelow = 4.8;
export function baseClip(m: Motion) {
  if (m.strafe && (m.state === "Walk" || m.state === "Run")) return "strafe";
  if (m.state === "Balance" && m.speed < 0.3) return "idle";
  if (m.guard && m.state === "Walk") return "guardWalk";
  if (m.guard && m.state === "Run")
    return m.speed < jogBelow ? "guardRun" : "guardSprint";
  if (m.ready && m.state === "Idle") return "guardStance";
  if (m.state === "Run" && m.speed < jogBelow) return "jog";
  return table[m.state] ?? "idle";
}
// The gaits share one phase, left foot down at a quarter of the cycle, so
// changing between them carries on the stride instead of restarting it.
const gaits = new Set([
  "walk",
  "jog",
  "run",
  "sprint",
  "crouchWalk",
  "guardWalk",
  "guardRun",
  "guardSprint",
]);
// Walk, jog, run, sprint and the crouch placed for a figure's own
// proportions, so its feet stay planted. Only the hips and legs shape them, and clips store
// angles and root offsets for the reference height, so figures of one build
// at any height share a set.
const built = new Map<string, { [name: string]: Clip }>();
function gaitClips(rig: Rig) {
  const id = [0, 11, 12, 13, 14, 15, 16]
    .flatMap((i) => rig.offsets[i].map((v) => (v / rig.scale).toFixed(4)))
    .join();
  let set = built.get(id);
  if (!set) {
    set = Object.fromEntries(
      (Object.keys(gaitTable) as GaitName[]).map((name) => [
        name,
        compile(name, gaitSource(name, rig)),
      ]),
    );
    // The idle crouch is placed from the feet as well.
    set.crouch = compile("crouch", crouchSource(rig));
    built.set(id, set);
  }
  return set;
}
// Fades into or out of the crouch, from or to a clip with the feet on the
// ground, keep the feet on the ground (see update).
const crouching = new Set(["crouch", "crouchWalk"]),
  standing = new Set(["idle", "walk", "jog", "run", "sprint", "strafe"]);
const footed = (a: string, b: string) =>
  (crouching.has(a) || crouching.has(b)) &&
  [a, b].every((c) => crouching.has(c) || standing.has(c));
// Seconds to cross-fade into a clip. Impacts and reactions cut in quickly.
const fades: { [clip: string]: number } = {
  // Down into the crouch a little slower than other changes of gait.
  crouch: 0.22,
  land: 0.04,
  softLand: 0.05,
  hardLand: 0.04,
  roll: 0.06,
  diveRoll: 0.06,
  landRoll: 0.04,
  flip: 0.08,
  slide: 0.08,
  diveProne: 0.08,
  proneLand: 0.05,
  proneRise: 0.1,
  jump: 0.08,
  vault: 0.08,
  mantle: 0.1,
  mantleRight: 0.1,
  climbLeft: 0.1,
  climbRight: 0.1,
  leapLeft: 0.1,
  leapRight: 0.1,
  climbDownLeft: 0.1,
  climbDownRight: 0.1,
  defeat: 0.1,
  dive: 0.12,
  grapple: 0.08,
  grappleWind: 0.12,
  hurt: 0.04,
  shoot: 0.02,
  shootLong: 0.02,
  parry: 0.05,
  // The bow and the parry: releases and deflections snap in.
  bowDraw: 0.1,
  bowHold: 0.12,
  bowTremble: 0.2,
  bowRelease: 0.02,
  bowQuickShot: 0.02,
  bowRunShot: 0.02,
  bowAirShot: 0.02,
  bowNock: 0.1,
  bowBash: 0.04,
  // Into the sling from the held bow, which it has no key for, and into
  // the sheathing from the gait that holds a blade.
  bowSling: 0.1,
  swordSheathe: 0.1,
  daggerSheathe: 0.1,
  parrySword: 0.04,
  parryDagger: 0.04,
  parryFists: 0.04,
  riposteSword: 0.03,
  riposteDagger: 0.03,
  riposteFists: 0.03,
  stagger: 0.04,
  light1: 0.04,
  light2: 0.04,
  light3: 0.04,
  heavy: 0.06,
  takedown: 0.05,
  throw: 0.04,
  // Drawing the lit bomb back.
  windup: 0.2,
  swordSlash1: 0.04,
  swordSlash1b: 0.04,
  swordSlash2: 0.04,
  swordSlash3: 0.04,
  swordChop: 0.05,
  swordCleave: 0.06,
  swordFlyingKick: 0.08,
  daggerFlyingKick: 0.08,
  fistFlyingKick: 0.08,
  swordAirKick: 0.08,
  daggerAirKick: 0.08,
  fistAirKick: 0.08,
  swordPlunge: 0.05,
};
const fadeFor = (clip: string) => fades[clip] ?? 0.16;
// The flying kicks: their weight eases in over the planted take-off rather
// than snapping the arms out of the run, and the motion driver shapes how
// much of the legs they own tick by tick, so that is followed as given.
const flying = (clip: string) => /(Flying|Air)Kick$/.test(clip);
// Seconds an authored melee move's weight takes to come in over nothing.
const weighIn = (clip: string) =>
  flying(clip) || clip.startsWith("guard") ? 0.1 : 0.04;
// How much of each joint the upper-body layer owns.
export const upperMask = names.map((name) =>
  name === "Hips" || name.includes("Leg") || name.includes("Foot")
    ? 0
    : name === "Spine"
      ? 0.5
      : 1,
);
// The bow's own clips are pitched by the archer's form (src/bowForm.ts).
const aiming = new Set(["aimLong", "shoot", "shootLong"]);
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
  // A climbing clip follows a smooth curve through its keys.
  if (clip.smooth && a !== b && !clip.loop) {
    smoothSample(tracks, tracks.indexOf(a), phase, rig.scale, out);
    return out;
  }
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
  // The clip faded from.
  last?: string;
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
  private legWeight = 0;
  private work = restPose();
  private turned = restPose();
  // Leg length against the reference figure's. Paced clips are written for
  // it, and longer legs cover more ground with each stride.
  private stride: number;
  private own: { [name: string]: Clip };
  // Height of the ankle over the sole.
  private ankle: number;
  constructor(readonly rig: Rig) {
    this.base.clip = clips.idle;
    this.stride = legLength(rig) / referenceLeg;
    this.ankle = solve(rig, restPose()).at[index.LeftFoot][1];
    this.own = gaitClips(rig);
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
      l.last = l.clip?.name;
      const carry =
        gaits.has(l.clip?.name ?? "") && gaits.has(next?.name ?? "");
      l.clip = next;
      l.phase = Math.min(1, Math.max(0, scrub ?? (carry ? l.phase : 0)));
      l.fade = l.left = next ? fadeFor(next.name) : 0.16;
      if (next && !carry) this.fire(next, -1, l.phase);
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
    const name = baseClip(m),
      base = this.own[name] ?? clips[name] ?? guardClips[name];
    const rate =
      base.pace > 0
        ? Math.min(1.7, Math.max(0.45, m.speed / (base.pace * this.stride)))
        : 1;
    this.advance(this.base, base, this.pose, dt, rate, m.step);
    sample(base, this.base.phase, rig, this.work);
    if (this.base.left > 0) {
      const w = ease(1 - this.base.left / this.base.fade);
      const ends = footed(base.name, this.base.last ?? "")
        ? [solve(rig, this.base.from).at, solve(rig, this.work).at]
        : undefined;
      blend(this.base.from, this.work, w, this.work);
      // Into and out of the crouch the joints alone, blended, would sink
      // the feet into the ground half way down, the hips dropping faster
      // than the bending legs shorten: the feet go from where they were to
      // where they will be instead, and the knees bend for them.
      if (ends) {
        const turn = solve(rig, this.work).turn;
        for (const foot of [index.LeftFoot, index.RightFoot]) {
          const goal = ends[0][foot].map(
            (v, i) => v + (ends[1][foot][i] - v) * w,
          ) as Vec;
          // Neither heel nor ball through the ground as the foot turns.
          const under = Math.min(
            ...[-0.07, 0.155].map(
              (z) => rotate(turn[foot], [0, -this.ankle, z * this.stride])[1],
            ),
          );
          goal[1] = Math.max(goal[1], -under);
          reach(rig, this.work, foot, goal, [0, 0.1, 1]);
        }
      }
    }
    // Upper layer: combat actions over the top of any movement.
    const upper = m.upper ? (clips[m.upper] ?? guardClips[m.upper]) : undefined;
    // A finished action keeps its last pose while its weight fades out.
    if (upper) {
      this.advance(this.top, upper, this.topPose, dt, 1, m.scrub);
      if (this.topWeight <= 0) this.top.left = 0;
    } else if (this.topWeight <= 0) this.top.clip = undefined;
    // Authored melee moves (those that say how much of the legs they own)
    // come in fast enough to be in full by their first blow.
    const step =
      dt / (upper && m.legs !== undefined ? weighIn(upper.name) : 0.12);
    if (upper)
      this.legWeight +=
        ((m.legs ?? 0) - this.legWeight) *
        (flying(upper.name) ? 1 : Math.min(1, dt / 0.08));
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
      // An authored melee move can own the hips, legs and root as well.
      const legs = this.legWeight * w;
      blend(
        this.work,
        this.topPose,
        upperMask.map((k) => (k === 1 ? w : k ? k * w + 0.5 * legs : legs)),
        this.work,
      );
      this.work.root = legs
        ? (root.map((r, i) => r + (this.topPose.root[i] - r) * legs) as Vec)
        : root;
    }
    copyPose(this.work, this.pose);
    if (!m.look) return this.pose;
    // On a copy, so that a blend from this pose does not turn it twice.
    copyPose(this.pose, this.turned);
    for (const [bone, share] of lookShare)
      this.turned.q[bone] = multiply(
        euler(0, ((m.look * 180) / Math.PI) * share),
        this.turned.q[bone],
      );
    return this.turned;
  }
}
// Total rotation carried by a joint chain, used to check poses in tests.
export const chain = (bone: number): number[] =>
  bone < 0 ? [] : [...chain(parents[bone]), bone];
