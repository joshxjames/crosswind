import {
  euler,
  index,
  multiply,
  nlerp,
  rotate,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";

// Slinging the bow across the body to run, and sheathing the sword and the
// dagger, and drawing each of them again. Kept pure (no rendering, no
// gameplay object) so it can be stepped by the 60 Hz combat tick for the
// player and by the frame for enemy archers, and tested on its own.
//
// One number carries it all: `pos`, 0 with the weapon in hand and 1 with it
// put away. Putting it away walks it up and drawing walks it down, so
// turning round half way through is just walking the other way, with no
// jump. The weapon's clip is scrubbed by `pos`; the weapon leaves the hand
// for the body at its hand-over.
export type Carried = "bow" | "sword" | "dagger";
// Which weapons are put away to run: the bow and the blades. Fists are not.
export function carried(w: {
  name: string;
  mode: string;
}): Carried | undefined {
  if (w.mode === "arrow") return "bow";
  if (w.name === "Sword") return "sword";
  if (w.name === "Dagger") return "dagger";
}
export const slingTuning = {
  // Ground speed in m/s at which a run counts as running with the weapon,
  // and below which it no longer does. The gap between them is the
  // hysteresis. Walking (3 m/s, and aiming walks) stays under both;
  // running is 6.
  on: 4.5,
  off: 3.5,
  // Ticks the speed must stay past a threshold before the weapon moves, so
  // a stutter step or a tick of deceleration does not set it off.
  settle: 12,
  linger: 8,
  // Ticks to put the weapon away and to bring it back to hand, and to
  // bring it back in a hurry, for a guard.
  stow: 18,
  draw: 16,
  hurry: 9,
  // How far through the motion the bow leaves the hand for the body.
  handover: 0.6,
};
export type SlingInput = {
  // The weapon in hand, if it is one that is put away to run.
  weapon?: Carried;
  // Ground speed, m/s.
  speed: number;
  // On the ground. In the air the weapon stays where it is.
  grounded: boolean;
  // Something wants the weapon in hand now: aiming, the string drawn or
  // being asked for, a shot under way, nocking, a bash; a swing, a guard,
  // or a press waiting for the blade.
  wants: boolean;
  // Bring it back at the quicker pace: a guard is wanted.
  hurry?: boolean;
  // The player's own choice, which the speed then does not touch: true
  // keeps the weapon in hand, false keeps it put away (src/combat.ts
  // decides, from the attack, aim and Sheathe keys, the sprint and how long
  // it has gone unused). Left out, the run puts it away and slowing down
  // brings it back, as for enemy archers.
  hold?: boolean;
};
export class Sling {
  // 0 in hand, 1 put away.
  pos = 0;
  // Where pos is heading: true for put away.
  stowed = false;
  // The weapon it is carrying.
  weapon?: Carried;
  private fast = 0;
  private slow = 0;
  reset(weapon?: Carried) {
    this.pos = 0;
    this.stowed = false;
    this.weapon = weapon;
    this.fast = this.slow = 0;
  }
  // Put away already, and staying there: a weapon taken up from the
  // hotbar, or the one carried at the start.
  stow(weapon?: Carried) {
    this.reset(weapon);
    if (!weapon) return;
    this.pos = 1;
    this.stowed = true;
  }
  // A blade taken up from the hotbar starts in its sheath: drawn at once
  // standing, left there on the run.
  sheathed(weapon: Carried, running: boolean) {
    this.reset(weapon);
    this.pos = 1;
    this.stowed = running;
    if (running) this.fast = slingTuning.settle;
  }
  // Advance by `ticks` 60 Hz ticks (fractional for a frame step). Says
  // when it turns to put the weapon away or to draw it.
  step(i: SlingInput, ticks = 1): "stow" | "draw" | undefined {
    const t = slingTuning;
    if (!i.weapon) return void this.reset();
    if (i.weapon !== this.weapon) this.reset(i.weapon);
    const was = this.stowed;
    if (i.hold !== undefined) {
      this.stowed = !(i.wants || i.hold);
      this.fast = this.slow = 0;
    } else if (i.wants) {
      this.stowed = false;
      this.fast = 0;
    } else if (i.grounded) {
      if (i.speed >= t.on) {
        this.slow = 0;
        this.fast += ticks;
        if (this.fast >= t.settle) this.stowed = true;
      } else if (i.speed < t.off) {
        this.fast = 0;
        this.slow += ticks;
        if (this.slow >= t.linger) this.stowed = false;
      } else this.fast = this.slow = 0;
    }
    this.pos = this.stowed
      ? Math.min(1, this.pos + ticks / t.stow)
      : Math.max(0, this.pos - ticks / (i.hurry ? t.hurry : t.draw));
    if (this.stowed !== was) return this.stowed ? "stow" : "draw";
  }
  // The weapon is in hand and ready.
  get ready() {
    return this.pos === 0;
  }
  // The weapon rides on the body rather than in the hand.
  get onBack() {
    return this.pos >= handoverOf(this.weapon);
  }
}
const handoverOf = (w?: Carried) =>
  w === "bow" || !w ? slingTuning.handover : sheathTuning.seated;
// How the blades go into their sheaths, as fractions of the motion: the
// hand carries the blade to the mouth of the sheath by `mouth`, slides it
// home by `seated`, and lets go of the hilt by `release`. `pull` is how far
// out of the sheath, metres, the blade comes along it before the hand
// swings it free: as far as the arm can carry it.
export const sheathTuning = {
  mouth: 0.42,
  seated: 0.74,
  release: 0.88,
  pull: { sword: 0.24, dagger: 0.2 },
};
// The upper-body clip for the sling: none with the weapon put away, so the
// arms swing with the run; the weapon's own clip, scrubbed by `pos`, while
// it moves; and nothing to say when it is in hand.
const clipOf = {
  bow: "bowSling",
  sword: "swordSheathe",
  dagger: "daggerSheathe",
};
export function slingUpper(
  s: Sling,
): { upper?: string; scrub?: number } | undefined {
  if (s.pos <= 0 || !s.weapon) return;
  if (s.pos >= 1) return {};
  return { upper: clipOf[s.weapon], scrub: s.pos };
}
// How far the bow has turned from its held angle to its slung one while it
// is still in the hand (0 to 1), and how far it has been pulled from the
// palm to its place on the back, so the hand-over does not jump.
export function slingBlend(pos: number) {
  const h = slingTuning.handover,
    smooth = (u: number) => {
      const k = Math.min(1, Math.max(0, u));
      return k * k * (3 - 2 * k);
    };
  return {
    turn: smooth(pos / h),
    place: smooth((pos - h * 0.5) / (h * 0.5)),
  };
}

// Where the slung bow rides, in the chest's frame for the 1.81 m reference
// figure: worn across the body, the head and the left arm through it, in
// the steep carry: the top limb standing up close beside the head, a few
// centimetres clear of the hood or the hair, and the bottom one down to the
// left hip. The string runs down the front of the chest from beside the
// neck to the left hip and the stave down the back from behind the right
// ear, round the left side under the arm. A strung bow is not deep enough
// to go round a chest, so worn like this it bends a little further (`flex`,
// on the depth from the grip to the string) and the chest pushes the
// string out into a shallow V (`bulge`, its apex `apex` along the string
// from the middle), which then lies on the chest instead of through it.
// Set against the
// skinned meshes of every figure (tests/unit/sling.test.ts).
export const slungBow = {
  // The string's apex: across from the chest joint (+ right), up from it,
  // and out in front of it, metres.
  across: -0.06,
  lift: -0.13,
  front: 0.155,
  // Degrees the bow leans from upright, its top limb to the right: steep
  // enough that the top limb rides by the head rather than out past the
  // shoulder.
  tilt: 27,
  flex: 1.34,
  bulge: 0.12,
  apex: -0.05,
  // The bow model: grip ahead of the string, limb tips above and below it.
  brace: 0.215,
  tip: 0.635,
};
// Bow frame (grip at the origin, limbs along +Y, the string behind along
// -Z) to chest frame: turned so the string faces forward and the grip lies
// behind it, then leaned over to the right.
const slungTurn = () => multiply(euler(0, 0, -slungBow.tilt), euler(0, 180, 0));
// The string's apex in the bow frame, bent and flexed, before scaling.
export const slungApex = (): Vec => [
  0,
  slungBow.apex,
  -(slungBow.brace * slungBow.flex + slungBow.bulge),
];
// The slung bow's grip and turn in character space, for a figure posed as
// `solved`. `size` is the bow model's scale.
export function backMount(rig: Rig, solved: Solved, size = 1) {
  const s = rig.scale,
    b = slungBow,
    chest = solved.turn[index.Chest];
  const apex = rotate(slungTurn(), slungApex());
  const local: Vec = [
    b.across * s - apex[0] * size,
    b.lift * s - apex[1] * size,
    b.front * s - apex[2] * size,
  ];
  const off = rotate(chest, local),
    base = solved.at[index.Chest];
  return {
    at: [base[0] + off[0], base[1] + off[1], base[2] + off[2]] as Vec,
    turn: multiply(chest, slungTurn()),
  };
}
// The bow's place between the hand and the back for a sling at `pos`:
// following the palm while held, turning towards its slung angle as the
// hand carries it over the shoulder and settling onto the back by the
// hand-over.
export function bowPlacement(
  pos: number,
  hand: { at: Vec; turn: Quat },
  back: { at: Vec; turn: Quat },
) {
  if (pos >= slingTuning.handover) return back;
  if (pos <= 0) return hand;
  const k = slingBlend(pos);
  return {
    at: hand.at.map((v, i) => v + (back.at[i] - v) * k.place) as Vec,
    turn: nlerp(hand.turn, back.turn, k.turn),
  };
}
