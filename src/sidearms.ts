import {
  conjugate,
  euler,
  index,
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

// What a guard has in hand. About its rounds, and to knock a townsperson
// about, it carries a baton, its sword sheathed on its left hip. Only a
// fight brings the sword out: the baton goes to a loop on the belt and the
// same hand crosses to the hilt and draws; some while after the fight it
// puts the sword up and takes the baton again. Pure, so it can be tested;
// src/patrolVisuals.ts places the models by it.
export const sidearmTuning = {
  // Seconds for the change of arms, and how much faster it goes when a blow
  // is already on its way.
  draw: 0.75,
  hurry: 2.4,
  // Seconds after the last of a fight before the sword goes back.
  wary: 2.5,
  // Through the change: the baton is on the belt, the sword leaves its
  // scabbard, and the sword is in the hand and the arm its own again.
  belted: 0.32,
  drawn: 0.64,
  free: 0.82,
};
export class Sidearm {
  // 0 the baton in hand, 1 the sword.
  pos = 0;
  private wait = 0;
  // `fighting` while it is at someone's throat, `striking` once a blow is
  // under way, `busy` while its hands are taken (a wall, a horse, a hold).
  step(dt: number, fighting: boolean, striking = false, busy = false) {
    const T = sidearmTuning;
    this.wait = fighting ? T.wary : Math.max(0, this.wait - dt);
    if (busy) return;
    const by = (dt / T.draw) * (striking ? T.hurry : 1);
    this.pos = this.wait
      ? Math.min(1, this.pos + by)
      : Math.max(0, this.pos - by);
  }
  // Met already fighting, as someone come into view may be.
  start(fighting: boolean) {
    this.pos = fighting ? 1 : 0;
    this.wait = fighting ? sidearmTuning.wary : 0;
  }
  get baton(): "hand" | "belt" {
    return this.pos < sidearmTuning.belted ? "hand" : "belt";
  }
  // How far the sword is from the scabbard to the hand, 0 to 1.
  get sword() {
    const { drawn, free } = sidearmTuning;
    return smooth((this.pos - drawn) / (free - drawn));
  }
  // Where the hand is wanted, and how firmly.
  get hand(): { to: "belt" | "hilt"; weight: number } | undefined {
    const { belted, drawn, free } = sidearmTuning,
      p = this.pos;
    if (p <= 0 || p >= free) return;
    // Down to the belt, across to the hilt, and off with the sword.
    if (p < belted) return { to: "belt", weight: smooth(p / belted) };
    if (p < drawn) return { to: "hilt", weight: 1 };
    return { to: "hilt", weight: 1 - smooth((p - drawn) / (free - drawn)) };
  }
  // The share of the way from the belt to the hilt, between the two.
  get across() {
    const { belted, drawn } = sidearmTuning;
    return smooth((this.pos - belted) / (drawn - belted) / 0.85);
  }
}
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
type Place = { at: Vec; turn: Quat };
// Where each is worn, in the pelvis's own frame on the reference figure:
// models lie along +Z from the grip. The scabbard hangs at the left hip,
// its point down and behind and the hilt forward to the right hand; the
// baton hangs straight down from a loop at the right.
export const worn: { sword: Place; baton: Place } = {
  sword: { at: [-0.2, 0.06, 0.09], turn: euler(118, 6, 0) },
  baton: { at: [0.2, 0.02, -0.03], turn: euler(96, 0, 0) },
};
// Blades and batons sit angled in the fist, as the renderer's hand node is.
export const held = { sword: 0.7, baton: 1.05 };
export const palm: Vec = [0, -0.07, 0.02];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const mix = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
// Takes the right hand to the belt or the hilt, as the change has it.
export function handToBelt(rig: Rig, pose: Pose, s: Sidearm) {
  const h = s.hand;
  if (!h) return;
  const { at, turn } = solve(rig, pose),
    of = (p: Place) =>
      add(at[index.Hips], rotate(turn[index.Hips], times(p.at, rig.scale))),
    // The palm goes round the grip, not the wrist.
    wrist = add(
      mix(of(worn.baton), of(worn.sword), s.across),
      rotate(turn[index.Hips], times([0.03, 0.05, -0.02], rig.scale)),
    );
  reach(rig, pose, index.RightHand, wrist, [0.8, -0.2, -0.7], h.weight);
}
// The sword part way out of its scabbard, in the hand's own frame: from
// where it hangs to where it is held.
export function drawing(rig: Rig, pose: Pose, u: number): Place {
  const { at, turn } = solve(rig, pose),
    hand = turn[index.RightHand],
    back = conjugate(hand),
    hip = turn[index.Hips];
  const from = add(
    at[index.Hips],
    rotate(hip, times(worn.sword.at, rig.scale)),
  );
  const local = rotate(back, add(from, times(at[index.RightHand], -1)));
  return {
    at: mix(local, times(palm, rig.scale), u),
    turn: nlerp(
      multiply(back, multiply(hip, worn.sword.turn)),
      euler((held.sword * 180) / Math.PI),
      u,
    ),
  };
}
