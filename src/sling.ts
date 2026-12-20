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

// Slinging the bow on the back to run, and drawing it from the back again.
// Kept pure (no rendering, no gameplay object) so it can be stepped by the
// 60 Hz combat tick for the player and by the frame for enemy archers, and
// tested on its own.
//
// One number carries it all: `pos`, 0 with the bow in hand and 1 with it on
// the back. Stowing walks it up and drawing walks it down, so turning round
// half way through is just walking the other way, with no jump. The sling
// clip is scrubbed by `pos`; the bow leaves the hand for the back at
// `handover`.
export const slingTuning = {
  // Ground speed in m/s at which a run counts as running with the bow, and
  // below which it no longer does. The gap between them is the hysteresis.
  // Walking (3 m/s, and aiming walks) stays under both; running is 6.
  on: 4.5,
  off: 3.5,
  // Ticks the speed must stay past a threshold before the bow moves, so a
  // stutter step or a tick of deceleration does not set it off.
  settle: 12,
  linger: 8,
  // Ticks to put the bow on the back and to bring it back to hand.
  stow: 18,
  draw: 16,
  // How far through the motion the bow leaves the hand for the back.
  handover: 0.6,
};
export type SlingInput = {
  // The bow is the weapon in hand.
  bow: boolean;
  // Ground speed, m/s.
  speed: number;
  // On the ground. In the air the bow stays where it is.
  grounded: boolean;
  // Something wants the bow in hand now: aiming, the string drawn or being
  // asked for, a shot under way, nocking, a bash.
  wants: boolean;
};
export class Sling {
  // 0 in hand, 1 on the back.
  pos = 0;
  // Where pos is heading: true for the back.
  stowed = false;
  private fast = 0;
  private slow = 0;
  reset() {
    this.pos = 0;
    this.stowed = false;
    this.fast = this.slow = 0;
  }
  // Advance by `ticks` 60 Hz ticks (fractional for a frame step).
  step(i: SlingInput, ticks = 1) {
    const t = slingTuning;
    if (!i.bow) return this.reset();
    if (i.wants) {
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
      : Math.max(0, this.pos - ticks / t.draw);
  }
  // The bow is in hand and ready to draw.
  get ready() {
    return this.pos === 0;
  }
  // The bow rides on the back rather than in the hand.
  get onBack() {
    return this.pos >= slingTuning.handover;
  }
}
// The upper-body clip for the sling: none on the back, so the arms swing
// with the run; the sling clip, scrubbed by `pos`, while it moves; and
// nothing to say when the bow is in hand.
export function slingUpper(
  s: Sling,
): { upper?: string; scrub?: number } | undefined {
  if (s.pos <= 0) return;
  if (s.pos >= 1) return {};
  return { upper: "bowSling", scrub: s.pos };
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
// figure: the string flat across the back, outside the hood, cloak and hair
// of every figure (the deepest of them, the procedural cloak and the long
// hair, come 0.23 m behind the chest joint), the top limb over the left
// shoulder and the bottom one out past the right hip, clear of the head and
// the swinging arms. `tilt` is degrees from upright.
export const slungBow = {
  // String behind the chest joint, metres.
  depth: 0.24,
  // String centre above the chest joint and to the right of the spine.
  lift: 0.08,
  across: 0.02,
  tilt: 32,
  // The bow model: grip ahead of the string, limb tips above and below it.
  brace: 0.215,
  tip: 0.635,
};
// Bow frame (grip at the origin, limbs along +Y, the string behind along
// -Z) to chest frame: turned to face away from the back, then leaned over.
const slungTurn = multiply(euler(0, 0, slungBow.tilt), euler(0, 180, 0));
// The slung bow's grip and turn in character space, for a figure posed as
// `solved`. `size` is the bow model's scale.
export function backMount(rig: Rig, solved: Solved, size = 1) {
  const s = rig.scale,
    b = slungBow,
    chest = solved.turn[index.Chest];
  const local: Vec = [b.across * s, b.lift * s, -b.depth * s - b.brace * size];
  const off = rotate(chest, local),
    base = solved.at[index.Chest];
  return {
    at: [base[0] + off[0], base[1] + off[1], base[2] + off[2]] as Vec,
    turn: multiply(chest, slungTurn),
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
