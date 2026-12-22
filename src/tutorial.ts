// The guided tutorial: a fixed sequence of steps, each naming the keys it
// needs and finishing on something the simulation reports. It walks the
// player through the practice areas as stations, moving them between
// them. No browser or engine dependencies, so it is unit tested; the HUD
// panel and the staging live in src/tutorialRun.ts.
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
// Where a station puts the player. Without `at` the area's own start.
export type Station = {
  mode: Mode;
  at?: { x: number; y: number; z: number };
  yaw?: number;
  pitch?: number;
};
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
  last?: Look;
};
const memo = (): Memo => ({
  ticks: 0,
  states: new Map(),
  keys: new Set(),
  travelled: 0,
  turned: 0,
  flag: false,
});
export type Step = {
  id: string;
  section: string;
  // The instruction. {action} is replaced by the key bound to that action
  // (src/bindings.ts), so a rebound key is named correctly.
  text: string;
  station?: Station;
  gear?: Gear;
  // Finished: on a test of what has been seen, or after `wait` seconds.
  done?: (l: Look, m: Memo) => boolean;
  wait?: number;
};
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
const mantles = ["Mantle", "MantleRight"];
const vaults = ["Vault", "StepOver", "LowVault", "HighVault", "SprintVault"];
export const steps: Step[] = [
  {
    id: "look",
    section: "Movement",
    station: { mode: "yard" },
    text: "Move the mouse to look around.",
    done: (_, m) => m.turned >= 1.6,
  },
  {
    id: "walk",
    section: "Movement",
    text: "Walk with {forward} {left} {back} {right}.",
    done: (_, m) => m.travelled >= 4,
  },
  {
    id: "run",
    section: "Movement",
    text: "Tap {sprint} while moving to run. Tap it again to walk.",
    done: (_, m) => time(m, "Run") >= 40,
  },
  {
    id: "sprint",
    section: "Movement",
    text: "Hold {sprint} to sprint. Sprinting costs stamina.",
    done: (_, m) => time(m, "Sprint") >= 40,
  },
  {
    id: "jump",
    section: "Movement",
    text: "Press {jump} to jump.",
    done: (l) => any(l, "Jump", "PrecisionJump"),
  },
  {
    id: "vault",
    section: "Parkour",
    station: { mode: "yard", at: { x: 6, y: 0, z: -1.6 }, yaw: Math.PI },
    text: "Run at the low wall ahead holding {assist} to vault over it.",
    done: (l) => any(l, ...vaults),
  },
  {
    id: "climb",
    section: "Parkour",
    station: { mode: "yard", at: { x: 17, y: 0, z: 1.6 }, yaw: 0 },
    text: "Walk up to the wall and hold {forward} + {assist} to climb it. Press {jump} at the wall for a ledge out of reach.",
    done: (l) => any(l, ...climbStates, ...mantles),
  },
  {
    id: "mantle",
    section: "Parkour",
    text: "Keep holding {forward} + {assist} to pull yourself up onto the top.",
    done: (l, m) => any(l, ...mantles) || m.flag,
  },
  {
    id: "swing",
    section: "Parkour",
    station: { mode: "yard", at: { x: -7.5, y: 0, z: -8.5 }, yaw: 0 },
    text: "Run at the high bar, jump with {jump} and hold {assist} to catch it and swing.",
    done: (l) => any(l, "Swing", "LedgeSwing"),
  },
  {
    id: "balance",
    section: "Parkour",
    station: {
      mode: "yard",
      at: { x: -1.6, y: 3.62, z: 21 },
      yaw: -Math.PI / 2,
      pitch: 0.4,
    },
    text: "Walk out along the narrow beam. Go slowly and keep straight.",
    done: (_, m) => time(m, "Balance") >= 30,
  },
  {
    id: "crouch",
    section: "Stealth",
    station: { mode: "yard" },
    text: "Press {crouch} to crouch.",
    done: (l) => any(l, "Crouch", "Sneak"),
  },
  {
    id: "sneak",
    section: "Stealth",
    text: "Move while crouched to sneak. Sneaking is slow but quiet.",
    done: (_, m) => time(m, "Sneak") >= 60,
  },
  {
    id: "draw",
    section: "Weapons",
    station: { mode: "range" },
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
    done: (l) => l.slot === sword && (l.combo >= 3 || noted(l, /^Combo 3/)),
  },
  {
    id: "heavy",
    section: "Sword",
    text: "Press {heavy} for a heavy strike. It is slow and costs stamina.",
    done: (l) => l.heavy || noted(l, /^Heavy/),
  },
  {
    id: "guard",
    section: "Sword",
    text: "Hold {aim} to guard. Raise it just as a bot strikes to parry.",
    done: (l) => l.guard >= 45 || noted(l, /^(Parr|Block)/),
  },
  {
    id: "dagger",
    section: "Dagger",
    gear: { own: [dagger] },
    text: "Press {weapon3} for the dagger, quick with a short reach, and strike with {attack}.",
    done: (l) => l.slot === dagger && l.combo >= 1,
  },
  {
    id: "bow",
    section: "Bow",
    gear: { own: [bow] },
    text: "Press {weapon4} for the bow. Hold {attack} to draw and let go to loose.",
    done: (l) => l.slot === bow && l.flying > 0,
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
  },
  {
    id: "bomb",
    section: "Bombs",
    gear: { bombs: 2 },
    text: "Press {bomb} to light a bomb and throw it where you look. Bombs are crafted in the pack ({pack}).",
    done: (l) => noted(l, /^Bomb lit/),
  },
  {
    id: "hide",
    section: "Stealth takedown",
    station: { mode: "stealth" },
    text: "The guards will not look your way for ten seconds. Hold {crouch} in the shrubs to hide.",
    done: (l) => l.concealed,
  },
  {
    id: "takedown",
    section: "Stealth takedown",
    text: "Creep up behind a guard and press {takedown} when the prompt shows.",
    done: (l) => l.events.some((e) => e.type === "takedown"),
  },
  {
    id: "place",
    section: "Building",
    station: { mode: "workshop" },
    text: "Build mode is on. Press {attack} to place the piece shown. 1 to 0 choose other pieces.",
    done: (l) => l.events.some((e) => e.type === "build"),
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
    station: { mode: "city" },
    text: "Press {map} to open the city map.",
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
  {
    id: "city",
    section: "The city",
    text: "That is everything. Head into the city!",
    wait: 5,
  },
];
// The bound key for each {action} in a step's text.
export const fill = (text: string, label: (id: string) => string) =>
  text.replace(/\{(\w+)\}/g, (_, id: string) => label(id));
export type Progress = { advanced: boolean; restage: boolean; done: boolean };
export class Tutorial {
  memo = memo();
  finished = false;
  constructor(
    public index = 0,
    readonly list: Step[] = steps,
  ) {
    this.index = Math.max(0, Math.min(list.length - 1, Math.floor(index)));
  }
  get step() {
    return this.list[this.index];
  }
  // The step whose station the player is at: this one or the last before
  // it that moved them.
  get stationed(): Step {
    for (let i = this.index; i > 0; i--)
      if (this.list[i].station) return this.list[i];
    return this.list[0];
  }
  get station(): Station {
    return this.stationed.station ?? { mode: "yard" };
  }
  // Watch one tick. Returns whether the step finished, whether the player
  // must be moved to a new station, and whether the tutorial is over.
  tick(l: Look): Progress {
    if (this.finished) return { advanced: false, restage: false, done: true };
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
    const finished = s.done ? s.done(l, m) : m.ticks >= (s.wait ?? 0) * 60;
    return finished
      ? this.next()
      : { advanced: false, restage: false, done: false };
  }
  // Move on to the next step, as finishing it or the skip key does.
  next(): Progress {
    if (this.finished) return { advanced: false, restage: false, done: true };
    if (this.index >= this.list.length - 1) {
      this.finished = true;
      return { advanced: true, restage: false, done: true };
    }
    this.index++;
    this.memo = memo();
    return { advanced: true, restage: !!this.step.station, done: false };
  }
  // Start the current step over, as after a respawn.
  again() {
    this.memo = memo();
  }
  text(label: (id: string) => string) {
    return fill(this.step.text, label);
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
// Where a saved tutorial picks up: the start of the station it reached, so
// the player is put where that step can be done.
export function resumeAt(save: TutorialSave | undefined, list = steps) {
  if (!save || save.done) return 0;
  let i = Math.max(
    0,
    list.findIndex((s) => s.id === save.step),
  );
  while (i > 0 && !list[i].station) i--;
  return i;
}
