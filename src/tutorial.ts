// The guided tutorial: one continuous walk through the practice grounds.
// Each step names the keys it needs and finishes on something the
// simulation reports, after enough practice, then holds a moment on "Done"
// before the next. Between stations a step asks the player to walk to a
// marker; nobody is moved. No browser or engine dependencies, so it is unit
// tested; the HUD panel and the staging live in src/tutorialRun.ts.
import type { GameEvent } from "./catalog";
import type { Mode } from "./missions";

// What the tutorial sees of one simulation tick.
export type Look = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  state: string;
  grounded: boolean;
  // Gameplay tokens down this tick, after the gait (src/gait.ts): "Run"
  // while running, "Sheathe" on the tick the key went down, and so on.
  keys: ReadonlySet<string>;
  // Notices and events combat raised this tick (src/combat.ts).
  notes: readonly string[];
  events: readonly GameEvent[];
  slot: number;
  // A weapon drawn and in hand.
  armed: boolean;
  // Ticks the guard has been up, light combo count, heavy strike swinging.
  guard: number;
  combo: number;
  heavy: boolean;
  // Arrows in flight, and ticks of the draw past the comfortable hold.
  flying: number;
  strain: number;
  // Hidden in cover, in build mode, the city map open.
  concealed: boolean;
  building: boolean;
  map: boolean;
};
export const look = (over: Partial<Look> = {}): Look => ({
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  state: "Idle",
  grounded: true,
  keys: new Set(),
  notes: [],
  events: [],
  slot: 0,
  armed: false,
  guard: 0,
  combo: 0,
  heavy: false,
  flying: 0,
  strain: 0,
  concealed: false,
  building: false,
  map: false,
  ...over,
});
// A place in the grounds: where a walk step leads, and where the player is
// put back on a restart there. y only for a place up on something.
export type Spot = {
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  pitch?: number;
  radius?: number;
};
// Where a restart puts the player. Without `at` the start of the grounds.
export type Station = { at?: Spot };
// Weapons handed over when a step begins: owned, and the one in hand.
export type Gear = { own?: number[]; equip?: number; bombs?: number };
// What has happened since the step began.
export type Memo = {
  ticks: number;
  // Ticks spent in each state, and every token pressed.
  states: Map<string, number>;
  keys: Set<string>;
  // Metres walked on the ground and radians the view has turned.
  travelled: number;
  turned: number;
  // Something the step has been waiting for has been seen.
  flag: boolean;
  // Times the step's test has come true, and whether it was true last tick.
  reps: number;
  was: boolean;
  last?: Look;
};
const memo = (): Memo => ({
  ticks: 0,
  states: new Map(),
  keys: new Set(),
  travelled: 0,
  turned: 0,
  flag: false,
  reps: 0,
  was: false,
});
export type Step = {
  id: string;
  section: string;
  // The instruction. {action} is replaced by the key bound to that action
  // (src/bindings.ts), so a rebound key is named correctly. `touch` is
  // the instruction on a touch screen when it must say something else.
  text: string;
  touch?: string;
  // Walk to this spot: a marker shows it and the step ends on arrival.
  goal?: Spot;
  // The practice area this step and the ones after it belong to, set up
  // around the player when the step begins (guards, build mode, the city).
  enter?: Mode;
  gear?: Gear;
  // Finished: on a test of what has been seen, `times` times over, or
  // after `wait` seconds.
  done?: (l: Look, m: Memo) => boolean;
  times?: number;
  wait?: number;
};
// How long "Done" shows before the next step, and the least time a step is
// up before it can finish, so nothing passes the moment it appears.
export const praiseTicks = 90,
  settleTicks = 45;
const any = (l: Look, ...states: string[]) => states.includes(l.state);
const noted = (l: Look, pattern: RegExp) =>
  l.notes.some((n) => pattern.test(n));
const time = (m: Memo, ...states: string[]) =>
  states.reduce((sum, s) => sum + (m.states.get(s) ?? 0), 0);
const sword = 1,
  dagger = 2,
  bow = 3;
export const climbStates = [
  "Climb",
  "ClimbLeft",
  "ClimbRight",
  "LeapLeft",
  "LeapRight",
  "LedgeHang",
  "Shimmy",
  "ShimmyLeft",
  "ShimmyRight",
];
// Climbing onto a deep top from a run is a RunMantle (src/parkourWarp.ts).
const mantles = ["Mantle", "MantleRight", "RunMantle"];
const vaults = ["Vault", "StepOver", "LowVault", "HighVault", "SprintVault"];
// The stations, in the order the walk visits them.
export const spots = {
  vault: { x: 6, z: -1.6, yaw: Math.PI },
  climb: { x: 17, z: 1.6, yaw: 0 },
  swing: { x: -7.5, z: -8.5, yaw: 0 },
  beam: { x: -1.6, y: 3.62, z: 21, yaw: -Math.PI / 2, pitch: 0.4 },
  range: { x: -19, z: -17, yaw: -0.149, radius: 2.5 },
  stealth: { x: 0, z: -7.25, yaw: Math.PI },
  workshop: { x: 20, z: -18, radius: 2.5 },
  city: { x: 64, z: -52, radius: 6 },
} satisfies Record<string, Spot>;
const walk = (id: string, section: string, text: string, goal: Spot): Step => ({
  id,
  section,
  text,
  goal,
});
export const steps: Step[] = [
  {
    id: "look",
    section: "Movement",
    text: "Move the mouse to look around.",
    touch:
      "Drag on the right of the screen to look around. As you move, the camera follows behind you.",
    done: (_, m) => m.turned >= 3.2,
  },
  {
    id: "walk",
    section: "Movement",
    text: "Walk with {forward} {left} {back} {right}.",
    touch: "Put a thumb down on the left of the screen and push to walk.",
    done: (_, m) => m.travelled >= 10,
  },
  {
    id: "run",
    section: "Movement",
    text: "Tap {sprint} while moving to run. Tap it again to walk.",
    touch: "Push the left stick most of the way to run.",
    done: (_, m) => time(m, "Run") >= 150,
  },
  {
    id: "sprint",
    section: "Movement",
    text: "Hold {sprint} to sprint. Sprinting costs stamina.",
    touch:
      "Push the left stick right to its edge to sprint. Sprinting costs stamina.",
    done: (_, m) => time(m, "Sprint") >= 120,
  },
  {
    id: "jump",
    section: "Movement",
    text: "Press {jump} to jump.",
    done: (l) => any(l, "Jump", "PrecisionJump"),
    times: 3,
  },
  walk("toVault", "Parkour", "Follow the marker to the low wall.", spots.vault),
  {
    id: "vault",
    section: "Parkour",
    text: "Run at the low wall holding {assist} to vault over it.",
    done: (l) => any(l, ...vaults),
    times: 2,
  },
  walk(
    "toClimb",
    "Parkour",
    "Follow the marker to the tall wall.",
    spots.climb,
  ),
  {
    id: "climb",
    section: "Parkour",
    text: "Walk up to the wall and hold {forward} + {assist} to climb it. Press {jump} at the wall for a ledge out of reach.",
    done: (l, m) => any(l, ...mantles) || time(m, ...climbStates) >= 40,
  },
  {
    id: "mantle",
    section: "Parkour",
    text: "Keep holding {forward} + {assist} to pull yourself up onto the top.",
    done: (l, m) => any(l, ...mantles) || m.flag,
  },
  walk(
    "toSwing",
    "Parkour",
    "Get down and follow the marker to the high bar.",
    spots.swing,
  ),
  {
    id: "swing",
    section: "Parkour",
    text: "Run at the high bar, jump with {jump} and hold {assist} to catch it and swing.",
    done: (l) => any(l, "Swing", "LedgeSwing"),
    times: 2,
  },
  walk(
    "toBeam",
    "Parkour",
    "Climb onto the dark block ({forward} + {assist} at its wall) and stand at the marker by the beam.",
    spots.beam,
  ),
  {
    id: "balance",
    section: "Parkour",
    text: "Walk out along the narrow beam. Go slowly and keep straight.",
    done: (_, m) => time(m, "Balance") >= 120,
  },
  {
    id: "crouch",
    section: "Stealth",
    text: "Get down and press {crouch} to crouch.",
    done: (l) => any(l, "Crouch", "Sneak"),
  },
  {
    id: "sneak",
    section: "Stealth",
    text: "Move while crouched to sneak. Sneaking is slow but quiet.",
    done: (_, m) => time(m, "Sneak") >= 180,
  },
  walk(
    "toRange",
    "Weapons",
    "Follow the marker to the combat range.",
    spots.range,
  ),
  {
    id: "draw",
    section: "Weapons",
    gear: { own: [sword], equip: sword },
    text: "Your sword is sheathed on your back. Press {attack} to draw it.",
    done: (l) => l.armed && l.slot === sword,
  },
  {
    id: "sheathe",
    section: "Weapons",
    text: "Press {sheathe} to put it away. Weapons also go away by themselves when unused or when you sprint.",
    done: (l, m) => !l.armed && m.keys.has("Sheathe"),
  },
  {
    id: "combo",
    section: "Sword",
    gear: { equip: sword },
    text: "Press {attack} three times in rhythm for a three-hit combo.",
    touch: "Tap the attack stick three times in rhythm for a three-hit combo.",
    done: (l) => l.slot === sword && (l.combo >= 3 || noted(l, /^Combo 3/)),
  },
  {
    id: "heavy",
    section: "Sword",
    text: "Press {heavy} for a heavy strike. It is slow and costs stamina.",
    done: (l) => l.heavy || noted(l, /^Heavy/),
    times: 2,
  },
  {
    id: "guard",
    section: "Sword",
    text: "Hold {aim} to guard. Raise it just as a bot strikes to parry.",
    done: (l) => l.guard >= 90 || noted(l, /^(Parr|Block)/),
  },
  {
    id: "dagger",
    section: "Dagger",
    gear: { own: [dagger] },
    text: "Press {weapon3} for the dagger, quick with a short reach, and strike twice with {attack}.",
    done: (l) => l.slot === dagger && l.combo >= 2,
  },
  {
    id: "bow",
    section: "Bow",
    gear: { own: [bow] },
    text: "Press {weapon4} for the bow. Hold {attack} to draw and let go to loose.",
    touch:
      "Tap 4 on the weapon bar for the bow. Hold the attack stick to draw, drag it to aim and let go to loose.",
    done: (l) => l.slot === bow && l.flying > 0,
    times: 3,
  },
  {
    id: "strain",
    section: "Bow",
    text: "Hold a full draw. Held too long, your arms tire and the aim shakes.",
    done: (l) => l.slot === bow && (l.strain >= 40 || noted(l, /gave out/)),
  },
  {
    id: "pull",
    section: "Bow",
    text: "Arrows stay where they strike. Walk up to one and press {collect} to pull it out.",
    done: (l) => noted(l, /^\+1 Arrow/),
    times: 2,
  },
  {
    id: "bomb",
    section: "Bombs",
    gear: { bombs: 2 },
    text: "Hold {bomb} to light a bomb and aim, let go to throw. The fuse burns while you hold it. Bombs are bought at the smithy on Shop Row, three at most.",
    done: (l) => noted(l, /^Bomb lit/),
  },
  walk(
    "toStealth",
    "Stealth takedown",
    "Follow the marker to the stealth yard.",
    spots.stealth,
  ),
  {
    id: "hide",
    section: "Stealth takedown",
    enter: "stealth",
    text: "The guards will not look your way for ten seconds. Hold {crouch} in the shrubs to hide.",
    touch:
      "The guards will not look your way for ten seconds. Tap Crouch and stay in the shrubs to hide.",
    done: (l, m) => l.concealed && m.ticks >= 60,
  },
  {
    id: "takedown",
    section: "Stealth takedown",
    text: "Creep up behind a guard and press {takedown} when the prompt shows.",
    done: (l) => l.events.some((e) => e.type === "takedown"),
  },
  walk(
    "toWorkshop",
    "Building",
    "Follow the marker to the construction yard.",
    spots.workshop,
  ),
  {
    id: "place",
    section: "Building",
    enter: "workshop",
    text: "Build mode is on. Press {attack} to place the piece shown. 1 to 0 choose other pieces.",
    done: (l) => l.events.some((e) => e.type === "build"),
    times: 3,
  },
  {
    id: "unbuild",
    section: "Building",
    text: "Press {build} to leave build mode. The same key enters it anywhere.",
    done: (l) => !l.building,
  },
  {
    id: "map",
    section: "The city",
    enter: "city",
    text: "The grounds are part of the city. Press {map} to open the city map.",
    done: (l) => l.map,
  },
  {
    id: "unmap",
    section: "The city",
    text: "Press {map} again to close it.",
    done: (l) => !l.map,
  },
  {
    id: "missions",
    section: "The city",
    text: "Challenges wait all over the city. Pause with {pause} and open Missions to see them.",
    wait: 7,
  },
  walk(
    "city",
    "The city",
    "That is everything. Follow the marker into the city to the Spice Market.",
    spots.city,
  ),
];
// The bound key for each {action} in a step's text.
export const fill = (text: string, label: (id: string) => string) =>
  text.replace(/\{(\w+)\}/g, (_, id: string) => label(id));
// Arrived at a walk step's spot: near it, and on it when it is up high.
export function arrived(goal: Spot, l: Look) {
  return (
    Math.hypot(l.x - goal.x, l.z - goal.z) < (goal.radius ?? 1.6) &&
    (goal.y === undefined || (l.grounded && Math.abs(l.y - goal.y) < 1.2))
  );
}
// After a tick: the step just finished (play the chime), moved on to the
// next (and the area it enters, if any), or the tutorial is over.
export type Progress = {
  finished: boolean;
  advanced: boolean;
  enter?: Mode;
  done: boolean;
};
const idle: Progress = { finished: false, advanced: false, done: false };
export class Tutorial {
  memo = memo();
  finished = false;
  // Ticks left showing "Done" before the next step.
  praise = 0;
  constructor(
    public index = 0,
    readonly list: Step[] = steps,
  ) {
    this.index = Math.max(0, Math.min(list.length - 1, Math.floor(index)));
  }
  get step() {
    return this.list[this.index];
  }
  // The first step at the station the player is at: the one after the last
  // walk finished before this step, or the first.
  get stationed(): Step {
    for (let i = this.index - 1; i >= 0; i--)
      if (this.list[i].goal) return this.list[i + 1];
    return this.list[0];
  }
  // Where a restart puts the player: the spot the last walk led to.
  get station(): Station {
    const first = this.list.indexOf(this.stationed);
    const walked = first > 0 ? this.list[first - 1].goal : undefined;
    return { at: walked };
  }
  // The practice area the player is in: the last one entered.
  get area(): Mode {
    for (let i = this.index; i >= 0; i--) {
      const a = this.list[i].enter;
      if (a) return a;
    }
    return "yard";
  }
  // Times the current step has been done, and how many it needs.
  get count() {
    return { reps: this.memo.reps, times: this.step.times ?? 1 };
  }
  // Watch one tick.
  tick(l: Look): Progress {
    if (this.finished) return { ...idle, done: true };
    if (this.praise > 0) return --this.praise ? idle : this.next();
    const m = this.memo,
      last = m.last;
    m.ticks++;
    m.states.set(l.state, (m.states.get(l.state) ?? 0) + 1);
    for (const k of l.keys) m.keys.add(k);
    if (last) {
      // A teleport or a respawn is not a walk or a look.
      const step = Math.hypot(l.x - last.x, l.z - last.z);
      if (l.grounded && step < 0.5) m.travelled += step;
      const turn =
        Math.abs(
          Math.atan2(Math.sin(l.yaw - last.yaw), Math.cos(l.yaw - last.yaw)),
        ) + Math.abs(l.pitch - last.pitch);
      if (turn < 0.5) m.turned += turn;
    }
    m.last = l;
    const s = this.step;
    // Standing on top after the climb, whether or not the mantle was seen.
    if (s.id === "mantle" && l.grounded && l.y > 3) m.flag = true;
    // Information steps move on by themselves once read.
    if (!s.done && !s.goal)
      return m.ticks >= (s.wait ?? 0) * 60 ? this.next() : idle;
    const ok = s.goal ? arrived(s.goal, l) : s.done!(l, m);
    // A repeated step counts each time its test comes true afresh; a single
    // one once it is true after the step has settled.
    const times = s.times ?? 1;
    // Arriving at a marker counts at once.
    if (times > 1 ? ok && !m.was : ok && (!!s.goal || m.ticks >= settleTicks))
      m.reps++;
    m.was = ok;
    if (m.reps < times) return idle;
    // Arriving at a marker needs no applause.
    if (s.goal) return { ...this.next(), finished: true };
    this.praise = praiseTicks;
    return { ...idle, finished: true };
  }
  // Move on to the next step, as finishing it or the skip key does.
  next(): Progress {
    this.praise = 0;
    if (this.finished) return { ...idle, done: true };
    if (this.index >= this.list.length - 1) {
      this.finished = true;
      return { ...idle, advanced: true, done: true };
    }
    this.index++;
    this.memo = memo();
    return { ...idle, advanced: true, enter: this.step.enter };
  }
  // Start the current step over, as after a respawn.
  again() {
    this.memo = memo();
    this.praise = 0;
  }
  // The instruction, in the words for a touch screen where they differ.
  text(label: (id: string) => string, touch = false) {
    return fill((touch && this.step.touch) || this.step.text, label);
  }
  // The heading: section and step count.
  heading() {
    return (
      "TUTORIAL  " +
      (this.index + 1) +
      "/" +
      this.list.length +
      "  /  " +
      this.step.section.toUpperCase()
    );
  }
}
// Saved in the career (src/save.ts): finished, and the step reached.
export type TutorialSave = { done: boolean; step: string };
export function parseTutorial(raw: unknown): TutorialSave | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as { done?: unknown; step?: unknown };
  return {
    done: r.done === true,
    step: typeof r.step === "string" && r.step.length < 40 ? r.step : "",
  };
}
// Where a saved tutorial picks up: the first step at the station it
// reached, so the player starts where that step can be done.
export function resumeAt(save: TutorialSave | undefined, list = steps) {
  if (!save || save.done) return 0;
  const i = Math.max(
    0,
    list.findIndex((s) => s.id === save.step),
  );
  return list.indexOf(new Tutorial(i, list).stationed);
}
