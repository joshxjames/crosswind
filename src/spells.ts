import type { Combat, Source, Target } from "./combat";
import type { Player, Point } from "./controller";
import type { Agent, Patrol } from "./patrol";
import "./spellSound";

// Black magic: the spells Mother Hesk teaches once her draught is drunk
// (src/witch.ts, src/spellShop.ts). Pure simulation, unit tested: what each
// spell costs and does, the essence they are cast from, and the hooks the
// watch's sight (src/patrol.ts `magic`) and combat's blows (src/combat.ts
// `magic`) consult. The game keeps one Grimoire for the session
// (src/main.ts); src/spellVisuals.ts draws it and src/spellSound.ts voices it.

export type SpellId = "whisper" | "veil" | "raven" | "cloak" | "hex" | "dread";
export const spellIds: SpellId[] = [
  "whisper",
  "veil",
  "raven",
  "cloak",
  "hex",
  "dread",
];
// Every cost, cooldown and duration in one place. Ticks are of the 60 Hz
// simulation. Essence runs from 0 to `max` and refills at `regen` a tick.
export const spellTuning = {
  essence: { max: 100, regen: 100 / (60 * 60) },
  // The cast gesture: the left hand raised, fingers spread (src/moves/spell.ts).
  gesture: 36,
  // Whisper: the voice lands where the camera looks, up to `range` away,
  // and every guard and watchman within `radius` of it goes to look.
  whisper: { cost: 15, cooldown: 4 * 60, range: 26, radius: 10 },
  // Smoke Veil: a cloud about the player that swells to `radius` over
  // `swell` ticks, hides whoever is in or behind it for `ticks`.
  veil: { cost: 30, cooldown: 14 * 60, ticks: 10 * 60, radius: 3.4, swell: 24 },
  // Raven's Eye: guards and sentries within `radius` are marked through
  // walls for `ticks`.
  raven: { cost: 20, cooldown: 12 * 60, ticks: 9 * 60, radius: 40 },
  // Shadow Cloak: for `ticks` the watch sees the player at a fraction of
  // its range: `still` when crouched or standing still, `moving` otherwise.
  // A blow struck tears it.
  cloak: {
    cost: 30,
    cooldown: 20 * 60,
    ticks: 12 * 60,
    still: 0.3,
    moving: 0.6,
  },
  // Hex of Withering: the next blade blow or arrow within `ticks` that
  // lands on someone deals `factor` times its damage plus `bonus` and
  // leaves it reeling, stunned, for `stagger` ticks.
  hex: {
    cost: 25,
    cooldown: 10 * 60,
    ticks: 15 * 60,
    factor: 2,
    bonus: 15,
    stagger: 50,
  },
  // Dread: everyone within `radius` falters. Guards and watchmen flee for
  // `flee` ticks, elites only reel for `reel`; townsfolk cower and run,
  // which costs `infamy`.
  dread: {
    cost: 40,
    cooldown: 25 * 60,
    radius: 7,
    flee: 5 * 60,
    reel: 50,
    infamy: 2,
  },
};
// What learning a spell asks: silver, and perhaps a deed done for the
// witch (a challenge id, src/spellShop.ts), or a name in the city
// (src/standing.ts).
export type Need = { deed?: string; renown?: number; infamy?: number };
export type Spell = {
  id: SpellId;
  name: string;
  // The witch's line for it, and what it does in a word or two for the HUD.
  text: string;
  short: string;
  // Its name on the small touch button.
  badge: string;
  silver: number;
  need: Need;
};
export const veilDeed = "witch-soot";
export const spells: Spell[] = [
  {
    id: "whisper",
    name: "Whisper",
    badge: "Whisper",
    short: "throw your voice",
    text: "Throw your voice where you look. The watch goes to see who spoke",
    silver: 20,
    need: {},
  },
  {
    id: "veil",
    name: "Smoke Veil",
    badge: "Veil",
    short: "black smoke",
    text: "A cloud of black smoke about you. No eye sees into it or through it",
    silver: 35,
    need: { deed: veilDeed },
  },
  {
    id: "raven",
    name: "Raven's Eye",
    badge: "Raven",
    short: "mark the watch",
    text: "See as the ravens do: every guard and sentry near by, through stone",
    silver: 30,
    need: { renown: 10 },
  },
  {
    id: "cloak",
    name: "Shadow Cloak",
    badge: "Cloak",
    short: "hard to see",
    text: "Shadow clings to you. Crouched or still you are all but unseen",
    silver: 45,
    need: { infamy: 10 },
  },
  {
    id: "hex",
    name: "Hex of Withering",
    badge: "Hex",
    short: "next blow withers",
    text: "Your next blade or arrow withers what it strikes: twice the harm, and it reels",
    silver: 40,
    need: { infamy: 15 },
  },
  {
    id: "dread",
    name: "Dread",
    badge: "Dread",
    short: "all near you flee",
    text: "Let them feel what you are. Guards falter and flee, townsfolk cower. They will talk of it",
    silver: 55,
    need: { infamy: 25 },
  },
];
export const spell = (id: string) => spells.find((s) => s.id === id);
export const isSpell = (id: unknown): id is SpellId =>
  spellIds.includes(id as SpellId);

// ---- Learning ----
type Learner = {
  mist?: boolean;
  spells?: string[];
  renown: number;
  infamy: number;
  missions: { [id: string]: { runs: number } };
};
// The developer panel's grant of every spell for this session.
export const spellbook = { granted: false };
// The spells the player can cast: those learned, once the draught is drunk.
export function known(p: Learner): SpellId[] {
  if (spellbook.granted) return [...spellIds];
  if (!p.mist) return [];
  return spellIds.filter((id) => p.spells?.includes(id));
}
// What a spell's lesson is still waiting on, or "" when only the silver is
// left to find. Silver is checked at the counter.
export function lacking(p: Learner, s: Spell) {
  if (!p.mist) return "Drink her draught first";
  if (p.spells?.includes(s.id)) return "Learned";
  if (s.need.deed && !p.missions[s.need.deed]?.runs)
    return "A deed for her first";
  if (s.need.renown && p.renown < s.need.renown)
    return "Renown " + s.need.renown + " needed";
  if (s.need.infamy && p.infamy < s.need.infamy)
    return "Infamy " + s.need.infamy + " needed";
  return "";
}
// Learn a spell for its silver at a standing factor: false if it cannot be.
export function learn(
  p: Learner,
  purse: { count(): number; spend(n: number): boolean },
  id: SpellId,
  factor = 1,
) {
  const s = spell(id)!,
    cost = Math.max(1, Math.round(s.silver * factor));
  if (lacking(p, s) || purse.count() < cost || !purse.spend(cost)) return false;
  (p.spells ??= []).push(id);
  return true;
}

// ---- Geometry ----
export type Veil = {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
};
// A veil's radius now: swelling at first, thinning away over its last second.
export function veilRadius(v: Veil) {
  const t = spellTuning.veil,
    left = v.life - v.age;
  return (
    t.radius *
    Math.min(1, (v.age + 4) / t.swell) *
    Math.min(1, left / 60 + 0.25)
  );
}
// Whether the segment from `a` to `b` passes through a sphere.
export function crosses(a: Point, b: Point, c: Point, r: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const t = Math.max(
    0,
    Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / l2),
  );
  return (
    Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y, a.z + dz * t - c.z) < r
  );
}

// ---- The effects, each on its own for the tests ----
const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const watching = (a: Agent) =>
  a.target.hp > 0 && !a.inside && a.role !== "Civilian";
// Whisper: those who hear it go to where it came from.
export function whisper(patrol: Patrol, at: Point) {
  const r = spellTuning.whisper.radius;
  let heard = 0;
  for (const a of patrol.agents)
    if (
      watching(a) &&
      Math.hypot(a.pos.x - at.x, a.pos.y - at.y, a.pos.z - at.z) <= r
    ) {
      a.noise = { x: at.x, y: at.y, z: at.z };
      heard++;
    }
  return heard;
}
// Raven's Eye: who is marked.
export function ravens(patrol: Patrol, p: Point) {
  const r = spellTuning.raven.radius;
  return patrol.agents.filter((a) => watching(a) && flat(a.pos, p) <= r);
}
// Dread: everyone close falters. Returns how many guards fled and how many
// townsfolk were frightened.
export function dread(patrol: Patrol, p: Point) {
  const t = spellTuning.dread;
  let fled = 0,
    frightened = 0;
  for (const a of patrol.agents) {
    if (!a.target.hp || a.inside || patrol.takedowns.holds(a)) continue;
    if (Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z) > t.radius)
      continue;
    a.target.windup = 0;
    if (a.role === "Elite") {
      // Too hard to break: it reels, and keeps its ground.
      a.staggered = Math.max(a.staggered, t.reel);
      a.target.stun = Math.max(a.target.stun, t.reel);
      fled++;
      continue;
    }
    // A watchman picking on someone lets go of them.
    a.victim = undefined;
    a.blows = 0;
    a.enter("Retreat");
    a.threat = { x: p.x, y: p.y, z: p.z };
    if (a.role === "Civilian") {
      frightened++;
      continue;
    }
    // Retreat ends 180 ticks in (src/patrol.ts): start the clock back.
    a.age = 180 - t.flee;
    a.alert = Math.max(a.alert, 0.5);
    fled++;
  }
  return { fled, frightened };
}

// ---- Casting ----
export type Cast = {
  p: Player;
  combat: Combat;
  // The camera, for spells cast where the player looks.
  eye: Point;
  yaw: number;
  pitch: number;
  // Infamy earned, for the profile.
  infamy?: (n: number) => void;
};
// What the visuals and sounds are told of: a spell cast at a point, a veil,
// a hex striking, the cloak torn.
export type Fx = {
  kind: SpellId | "hexed" | "torn" | "fizzle";
  at: Point;
  // The point the spell went from, for Whisper's thread.
  from?: Point;
};
export class Grimoire {
  essence = spellTuning.essence.max;
  known: SpellId[] = [];
  selected: SpellId | undefined;
  cooldowns = Object.fromEntries(spellIds.map((id) => [id, 0])) as Record<
    SpellId,
    number
  >;
  veils: Veil[] = [];
  marks: { agent: Agent; life: number }[] = [];
  cloak = 0;
  hex = 0;
  // Ticks left of the cast gesture (src/characterMotion.ts).
  gesture = 0;
  fx: Fx[] = [];
  // Hexed blows landed since the last tick, still to be heard.
  private heard: Point[] = [];
  // Learned spells, from the profile; keeps the choice when it can.
  learn(ids: SpellId[]) {
    this.known = spellIds.filter((id) => ids.includes(id));
    if (!this.selected || !this.known.includes(this.selected))
      this.selected = this.known[0];
  }
  next() {
    if (!this.known.length) return undefined;
    const i = this.selected ? this.known.indexOf(this.selected) : -1;
    this.selected = this.known[(i + 1) % this.known.length];
    return this.selected;
  }
  // A fresh start: the area or a checkpoint was reset.
  clear() {
    this.veils = [];
    this.marks = [];
    this.cloak = this.hex = this.gesture = 0;
    this.essence = spellTuning.essence.max;
    for (const id of spellIds) this.cooldowns[id] = 0;
  }
  // Why the selected spell cannot be cast now, or "".
  blocked(c: Cast, id = this.selected) {
    if (!id) return "No spell learned";
    const p = c.p,
      combat = c.combat;
    if (!p.health) return "Gone";
    if (this.gesture) return "Still casting";
    if (this.cooldowns[id])
      return (
        spell(id)!.name + " in " + Math.ceil(this.cooldowns[id] / 60) + "s"
      );
    if (this.essence < spellTuning[id].cost) return "Not enough essence";
    if (
      p.tr.grip ||
      p.tr.swim ||
      p.tr.ride ||
      p.tr.dive ||
      p.tr.carry ||
      combat.build.active ||
      combat.lit ||
      combat.patrol?.takedowns.busy
    )
      return "Hands not free";
    if (
      (id === "whisper" || id === "dread" || id === "raven") &&
      !combat.patrol
    )
      return "Nobody here to hear it";
    return "";
  }
  // Cast the selected spell. Returns what to tell the player.
  cast(c: Cast) {
    const id = this.selected,
      why = this.blocked(c, id);
    if (why || !id) {
      if (id) {
        const at = { x: c.p.x, y: c.p.y + 1.4, z: c.p.z };
        this.fx.push({ kind: "fizzle", at });
        c.combat.cue("spell.fizzle", at);
      }
      return why;
    }
    const t = spellTuning[id],
      p = c.p,
      patrol = c.combat.patrol,
      hand = { x: p.x, y: p.y + p.height * 0.85, z: p.z };
    this.essence -= t.cost;
    this.cooldowns[id] = t.cooldown;
    this.gesture = spellTuning.gesture;
    let said = spell(id)!.name;
    if (id === "whisper" && patrol) {
      const at = this.aim(c);
      const heard = whisper(patrol, at);
      this.fx.push({ kind: id, at, from: hand });
      said += heard
        ? ": " +
          heard +
          (heard > 1 ? " of the watch turn" : " turns") +
          " to listen"
        : ": nobody near enough to hear it";
    } else if (id === "veil") {
      const v = {
        x: p.x,
        y: p.y + 1,
        z: p.z,
        age: 0,
        life: spellTuning.veil.ticks,
      };
      this.veils.push(v);
      this.fx.push({ kind: id, at: { x: v.x, y: v.y, z: v.z } });
      said += ": the smoke hides you";
    } else if (id === "raven" && patrol) {
      const seen = ravens(patrol, p);
      this.marks = seen.map((agent) => ({
        agent,
        life: spellTuning.raven.ticks,
      }));
      this.fx.push({ kind: id, at: hand });
      said += ": " + seen.length + " of the watch marked";
    } else if (id === "cloak") {
      this.cloak = spellTuning.cloak.ticks;
      this.fx.push({ kind: id, at: hand });
      said += ": keep low and keep still";
    } else if (id === "hex") {
      this.hex = spellTuning.hex.ticks;
      this.fx.push({ kind: id, at: hand });
      said += ": your next blow withers";
    } else if (id === "dread" && patrol) {
      const r = dread(patrol, p);
      this.fx.push({ kind: id, at: { x: p.x, y: p.y + 1, z: p.z } });
      if (r.frightened) c.infamy?.(spellTuning.dread.infamy);
      said +=
        ": " +
        (r.fled ? r.fled + " falter" : "none of the watch near") +
        (r.frightened
          ? ". Townsfolk saw it: infamy +" + spellTuning.dread.infamy
          : "");
    }
    c.combat.cue("spell." + id, id === "whisper" ? this.fx.at(-1)!.at : p);
    return said;
  }
  // Where the camera looks, as far as Whisper reaches.
  private aim(c: Cast) {
    const d = {
      x: Math.sin(c.yaw) * Math.cos(c.pitch),
      y: -Math.sin(c.pitch),
      z: Math.cos(c.yaw) * Math.cos(c.pitch),
    };
    const hit = c.combat.cast(c.eye, d, spellTuning.whisper.range);
    return { ...hit.point, y: Math.max(0, hit.point.y) };
  }
  // One tick: essence refills, timers run down, and the sight and blow
  // hooks are put where the watch and combat look for them.
  step(c: Pick<Cast, "combat" | "p">) {
    const e = spellTuning.essence;
    if (this.known.length)
      this.essence = Math.min(e.max, this.essence + e.regen);
    for (const id of spellIds) if (this.cooldowns[id]) this.cooldowns[id]--;
    if (this.gesture) this.gesture--;
    for (const v of this.veils) v.age++;
    this.veils = this.veils.filter((v) => v.age < v.life);
    for (const m of this.marks) m.life--;
    this.marks = this.marks.filter((m) => m.life > 0 && m.agent.target.hp > 0);
    if (this.hex) this.hex--;
    if (this.cloak) {
      this.cloak--;
      // A blow struck, or an arrow loosed, tears the cloak.
      if (c.combat.swing > 0 || c.combat.reload) {
        this.cloak = 0;
        const at = { x: c.p.x, y: c.p.y + 1, z: c.p.z };
        this.fx.push({ kind: "torn", at });
        c.combat.cue("spell.torn", at);
      }
    }
    for (const at of this.heard.splice(0)) c.combat.cue("spell.hexed", at);
    // Nobody draws what is left over: the visuals read and empty the list.
    if (this.fx.length > 64) this.fx.splice(0, this.fx.length - 64);
    c.combat.magic = this;
    if (c.combat.patrol) c.combat.patrol.magic = this;
  }
  // The patrol's sight hooks: whether a veil lies across a line of sight,
  // and how far the player can be seen at, as a fraction.
  veiled(from: Point, to: Point) {
    return this.veils.some((v) => crosses(from, to, v, veilRadius(v)));
  }
  sight(p: Player) {
    if (!this.cloak) return 1;
    const t = spellTuning.cloak,
      still = Math.hypot(p.vx, p.vz) < 0.6;
    return p.height < 1.5 || still ? t.still : t.moving;
  }
  // Combat's hook on a blow or an arrow landing.
  empower(target: Target, amount: number, source?: Source) {
    if (
      !this.hex ||
      (source !== "melee" && source !== "shot") ||
      (target.kind !== "npc" && target.kind !== "bot")
    )
      return amount;
    const t = spellTuning.hex;
    this.hex = 0;
    target.stun = Math.max(target.stun, t.stagger);
    const at = { x: target.body.x, y: target.body.y, z: target.body.z };
    this.fx.push({ kind: "hexed", at });
    this.heard.push(at);
    return Math.round(amount * t.factor + t.bonus);
  }
  // The touch button's text: the spell, and its cooldown under it.
  get badge() {
    const id = this.selected;
    if (!id) return "";
    const cd = this.cooldowns[id];
    return spell(id)!.badge + (cd ? "\n" + Math.ceil(cd / 60) + "s" : "");
  }
  // What the HUD shows: the spell chosen, its state, the essence.
  get status() {
    const id = this.selected;
    if (!id) return "";
    const s = spell(id)!,
      cd = this.cooldowns[id];
    return s.name + (cd ? "  " + Math.ceil(cd / 60) + "s" : "");
  }
}
