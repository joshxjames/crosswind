import { carry, type Manner } from "./manner";
import { guardClips } from "./guardMotions";
import { clips, compile, liveClips, type Clip } from "./clips";
import { smoothSample } from "./moves/smooth";
import { Inertia, copyInto } from "./inertialize";
import { chainPlan, chainSample, driveHips } from "./kineticChain";
import { pairedStates } from "./moves/takedown";
// Stride warping and the lean into turns (src/stride.ts).
import {
  Lean,
  applyLean,
  strideFor,
  warpStride,
  warped,
  type Sole,
} from "./stride";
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
  // Someone walking about their business, in their own way (src/manner.ts).
  manner?: Manner;
  // Stepping round on the spot: the feet lift and set down where they are.
  round?: boolean;
  // Radians the figure faces, increasing as it turns right, for the lean
  // into turns (src/stride.ts). Left out: no lean into turns.
  facing?: number;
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
  // Parkour moves warped onto the obstacle (src/parkourWarp.ts), and the
  // aerial, a cartwheel with no hands.
  HighVault: "kongVault",
  SprintVault: "kongVault",
  RunMantle: "runMantle",
  Aerial: "aerial",
  AerialRight: "aerialRight",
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
  Underwater: "underwater",
  Tread: "tread",
  Defeat: "defeat",
  Fallen: "guardDeath",
  // On horseback, and getting there (src/horses.ts).
  Ride: "ride",
  RideWalk: "rideWalk",
  RideTrot: "rideTrot",
  RideCanter: "rideCanter",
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
  // Hanging still under water the swimmer treads.
  if (m.state === "Underwater" && m.speed < 0.4) return "tread";
  // Guards walk and run on the same procedural gaits as everyone else,
  // fitted to their own rig (their baked clips are kept for fighting).
  if (m.ready && m.state === "Idle") return "guardStance";
  if (m.state === "Run" && m.speed < jogBelow) return "jog";
  if (m.state === "Walk" && m.manner) return "stroll";
  return table[m.state] ?? "idle";
}
// The gaits share one phase, left foot down at a quarter of the cycle, so
// changing between them carries on the stride instead of restarting it.
const gaits = new Set(["stroll", "walk", "jog", "run", "sprint", "crouchWalk"]);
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
// Clips on the feet that the lean into turns applies to.
const grounded = new Set([
  "idle",
  "stroll",
  "walk",
  "jog",
  "run",
  "sprint",
  "crouch",
  "crouchWalk",
  "strafe",
  "guardStance",
]);
const crouching = new Set(["crouch", "crouchWalk"]),
  standing = new Set([
    "idle",
    "stroll",
    "walk",
    "jog",
    "run",
    "sprint",
    "strafe",
  ]);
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
  kongVault: 0.08,
  runMantle: 0.08,
  aerial: 0.08,
  aerialRight: 0.08,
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
  // The pose at the moment the clip changed. The new clip plays in full at
  // once and the difference from this pose decays over `fade` seconds
  // (src/inertialize.ts).
  from: Pose;
  fade: number;
  // Inertialized blending: set on the update the clip changed, with the
  // phase the new clip started from.
  switched: boolean;
  start: number;
  inertia: Inertia;
};
const layer = (): Layer => ({
  phase: 0,
  from: restPose(),
  fade: 0,
  switched: false,
  start: 0,
  inertia: new Inertia(),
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
  // Inertialization: the pose shown the update before last and the seconds
  // between it and the last (the old motion's velocity at a switch), the
  // same for the upper layer, and the new clip sampled where it started.
  private prior = restPose();
  private priorDt = 0;
  private topPrior = restPose();
  private topPriorDt = 0;
  private topSpare = restPose();
  private atSwitch = restPose();
  // Leg length against the reference figure's. Paced clips are written for
  // it, and longer legs cover more ground with each stride.
  private stride: number;
  private own: { [name: string]: Clip };
  // Height of the ankle over the sole.
  private ankle: number;
  // Stride warping: the stretch of the gait clip's steps this update, and
  // the figure's sole; the lean into turns, applied on a copy of the pose.
  // Off for figures far from the camera: their gaits play as before,
  // paced to the ground speed, with no stretch of the steps or lean.
  detail = true;
  private stretch = 1;
  private centre = 0;
  private sole: Sole;
  private lean = new Lean();
  private leaned = restPose();
  // A walker's own bearing, on another copy, and how far it is taken up.
  private held = restPose();
  private ease = 0;
  constructor(readonly rig: Rig) {
    this.base.clip = clips.idle;
    this.stride = legLength(rig) / referenceLeg;
    this.ankle = solve(rig, restPose()).at[index.LeftFoot][1];
    this.own = gaitClips(rig);
    const k = legLength(rig) / referenceLeg;
    this.sole = { depth: this.ankle, heel: 0.07 * k, ball: 0.155 * k };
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
      l.fade = next ? fadeFor(next.name) : 0.16;
      l.switched = true;
      l.start = l.phase;
      if (next && !carry) this.fire(next, -1, l.phase);
    } else l.switched = false;
    const clip = l.clip;
    if (!clip) return;
    const before = l.phase;
    if (scrub !== undefined) l.phase = Math.min(1, Math.max(0, scrub));
    else {
      l.phase += (dt * rate) / clip.seconds;
      l.phase = clip.loop ? l.phase % 1 : Math.min(1, l.phase);
    }
    if (l.phase !== before) this.fire(clip, before, l.phase);
  }
  // Inertialized blending: on the update a layer's clip changed, `target`
  // holds the new clip sampled now; the offset from the old pose (with its
  // velocity, from `older`, and the new clip's, from where it started) is
  // recorded to decay over the layer's fade time.
  private inertialize(
    l: Layer,
    target: Pose,
    older: Pose,
    olderDt: number,
    dt: number,
  ) {
    if (!l.switched || !l.clip) return;
    sample(l.clip, l.start, this.rig, this.atSwitch);
    // Stride warping: the new clip as it is shown, warped (src/stride.ts).
    if (l === this.base && this.stretch !== 1)
      warpStride(this.rig, this.atSwitch, this.stretch, this.sole, this.centre);
    l.inertia.start(l.fade, l.from, this.atSwitch, older, olderDt, target, dt);
  }
  update(dt: number, m: Motion) {
    this.events.length = 0;
    const rig = this.rig;
    // Base layer: whole-body movement, paced to the ground speed.
    const name = baseClip(m),
      base =
        this.own[name] ?? clips[name] ?? liveClips[name] ?? guardClips[name];
    // Stride warping (src/stride.ts): a procedural gait plays at its
    // family's cadence for the speed with its steps stretched to cover the
    // rest; other paced clips play faster or slower.
    const stride =
      this.detail && this.own[name] && warped(name) && m.step === undefined
        ? strideFor(name, m.speed, this.stride)
        : undefined;
    if (stride && m.manner && name === "stroll") {
      // Longer, slower steps or quicker, shorter ones: as fast over the
      // ground either way.
      stride.rate *= m.manner.quick;
      stride.stretch /= m.manner.quick;
    }
    if (stride && m.round) stride.stretch = 0.12;
    this.stretch = stride?.stretch ?? 1;
    this.centre = stride?.centre ?? 0;
    const rate = stride
      ? stride.rate
      : base.pace > 0
        ? Math.min(1.7, Math.max(0.45, m.speed / (base.pace * this.stride)))
        : 1;
    this.advance(this.base, base, this.pose, dt, rate, m.step);
    sample(base, this.base.phase, rig, this.work);
    if (this.stretch !== 1)
      warpStride(rig, this.work, this.stretch, this.sole, this.centre);
    this.inertialize(this.base, this.work, this.prior, this.priorDt, dt);
    if (this.base.inertia.active) {
      const ends = footed(base.name, this.base.last ?? "")
        ? [solve(rig, this.base.from).at, solve(rig, this.work).at]
        : undefined;
      // The new clip in full, under what is left of the old pose's offset.
      this.base.inertia.apply(dt, this.work);
      const w = ease(this.base.inertia.progress);
      // Into and out of the crouch the joints alone, blended, would sink
      // the feet into the ground half way down, the hips dropping faster
      // than the bending legs shorten: the feet go from where they were to
      // where they will be instead, and the knees bend for them.
      if (ends) {
        const { at, turn } = solve(rig, this.work);
        for (const foot of [index.LeftFoot, index.RightFoot]) {
          // The knee keeps the hinge it has (inertialized, a blend cut
          // short part way can have it turned out), so the leg does not
          // twist round as the IK takes hold: the pole is square to the
          // thigh-to-ankle line and the knee's axis.
          const knee = rotate(turn[parents[foot]], [1, 0, 0]),
            hip = at[parents[parents[foot]]],
            line = at[foot].map((v, i) => v - hip[i]);
          const pole: Vec = [
            line[1] * knee[2] - line[2] * knee[1],
            line[2] * knee[0] - line[0] * knee[2],
            line[0] * knee[1] - line[1] * knee[0],
          ];
          // Across the ground, from where the blend has the foot towards
          // that line, so the feet leave with the old pose's velocity; in
          // height never below the line, so they do not sink.
          const line0 = ends[0][foot].map(
            (v, i) => v + (ends[1][foot][i] - v) * w,
          ) as Vec;
          const goal = line0.map(
            (v, i) => at[foot][i] + (v - at[foot][i]) * w,
          ) as Vec;
          goal[1] = Math.max(goal[1], line0[1]);
          // Neither heel nor ball through the ground as the foot turns,
          // taken up as the blend goes, so the first instant is still the
          // old pose wherever its feet were.
          const under = Math.min(
            ...[-0.07, 0.155].map(
              (z) => rotate(turn[foot], [0, -this.ankle, z * this.stride])[1],
            ),
          );
          goal[1] += Math.max(0, -under - goal[1]) * w;
          reach(rig, this.work, foot, goal, pole);
        }
      }
    }
    // Upper layer: combat actions over the top of any movement.
    const upper = m.upper ? (clips[m.upper] ?? guardClips[m.upper]) : undefined;
    // A finished action keeps its last pose while its weight fades out.
    if (upper) {
      this.advance(this.top, upper, this.topPose, dt, 1, m.scrub);
      // Coming in over nothing, the weight fades it in instead.
      if (this.topWeight <= 0) {
        this.top.inertia.clear();
        this.top.switched = false;
      }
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
      // Last update's upper pose becomes the one before last for the next.
      const last = this.topSpare;
      copyInto(this.topPose, last);
      // Kinetic chain (src/kineticChain.ts): a blow's joints each play at
      // their own time, feet and hips first and the hand last.
      const plan = chainPlan(this.top.clip, sample, rig);
      if (plan)
        chainSample(
          plan,
          this.top.clip,
          this.top.phase,
          rig,
          this.topPose,
          sample,
        );
      else sample(this.top.clip, this.top.phase, rig, this.topPose);
      this.inertialize(
        this.top,
        this.topPose,
        this.topPrior,
        this.topPriorDt,
        dt,
      );
      this.top.switched = false;
      this.topSpare = this.topPrior;
      this.topPrior = last;
      this.topPriorDt = dt;
      if (this.top.inertia.active) this.top.inertia.apply(dt, this.topPose);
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
      // Kinetic chain: the hips, the clip's or the gait's, turn into the
      // blow ahead of the shoulders.
      if (plan) driveHips(this.work, 0.6 * w, plan.kick);
    }
    copyInto(this.pose, this.prior);
    this.priorDt = dt;
    copyPose(this.work, this.pose);
    // The lean into turns and with speeding up or braking (src/stride.ts),
    // on a copy like the look, so fades start from the unleaned pose; it
    // settles away when the figure leaves its feet or a move owns the legs.
    this.lean.update(
      dt,
      m.facing,
      m.speed,
      grounded.has(name) && this.legWeight * this.topWeight < 0.5,
    );
    let out = this.pose;
    this.ease +=
      ((m.manner && grounded.has(name) ? 1 : 0) - this.ease) *
      Math.min(1, dt / 0.25);
    if (m.manner && this.ease > 0.01 && this.detail) {
      copyPose(out, this.held);
      carry(this.held, m.manner, this.ease, name === "stroll");
      out = this.held;
    }
    if (this.lean.active && this.detail) {
      copyPose(out, this.leaned);
      applyLean(rig, this.leaned, this.lean.bank, this.lean.pitch);
      out = this.leaned;
    }
    if (!m.look) return out;
    // On a copy, so that a blend from this pose does not turn it twice.
    copyPose(out, this.turned);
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
