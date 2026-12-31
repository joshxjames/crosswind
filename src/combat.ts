import { takedown, distract } from "./stealth";
import { Patrol } from "./patrol";
import { Inventory, ids } from "./inventory";
import type { Player, Point } from "./controller";
import { box, solids, type Box } from "./world";
import { strike, strikeTrunk } from "./terrain";
import { waterAt } from "./waterBody";
import { barrels, breakables, nudge, pushables } from "./props";
import { blastPush } from "./blast";
import { timed } from "./traversal";
import { daggerMoves } from "./moves/dagger";
import { fistMoves } from "./moves/fists";
import { swordMoves } from "./moves/sword";
import {
  blowOf,
  guardCue,
  heavyBlow,
  impactCue,
  materialOf,
  playerMaterial,
  shieldFaces,
  swingCue,
} from "./impacts";
import {
  bash,
  deflectTicks,
  looseClip,
  parryLockout,
  parryWindow,
  release,
  riposteBonus,
  riposteTicks,
  drawn,
  fullDraw,
  snapTicks,
  trembleAfter,
  drawGivesOut,
  drawSway,
  holdStrain,
  strained,
  stuckArrows,
} from "./archery";
import {
  StuckArrows,
  bandOf,
  pluckTuning,
  type PluckBand,
  type Stuck,
} from "./stuckArrows";
import { arrowCue, creak, twang, type ArrowStruck } from "./sound";
import {
  bombRadius,
  bombTuning,
  predictArc,
  releasePoint,
  releaseTick,
  solveLaunch,
  stepBomb,
  throwSpin,
  normalAt,
  type BombBody,
  type Caster,
  type Impact,
} from "./bombThrow";

import {
  weapons,
  basePerks,
  type GameEvent,
  type Perks,
  type SoundCue,
} from "./catalog";
export { weapons, pickups } from "./catalog";
export const crates = [-22, -16].map((x) =>
  box(x, 0.72, -14, 1.45, 1.44, 1.45, "#aa6133"),
);
export const bots = [-23, -19, -15].map((x) => ({
  ...box(x, 1, -11.5, 1.08, 2, 0.72, "#ba394c"),
  feature: "bot" as const,
}));
// What a shot into a hillside strikes: ground as wide as the town's own, so
// it is taken for ground, and not one of the solids.
const earth = box(0, -50, 0, 256, 1, 256, "#7d8a4e");
// What an arrow stopped by the trunk of a tree out there strikes.
const timber = box(0, -50, 0, 1, 1, 1, "#6b4d30");
export function restoreRange() {
  for (const b of [...crates, ...bots, ...breakables])
    if (!solids.includes(b)) solids.push(b);
}
export type Target = {
  parts?: Box[];
  destroy?: () => void;
  body: Box;
  kind: "bot" | "crate" | "structure" | "npc" | "prop";
  // Message shown when the target is destroyed.
  note?: string;
  role?: string;
  hp: number;
  flash: number;
  windup: number;
  stun: number;
};
// What dealt the damage. Built pieces shrug off arrows and blows and give
// way to blasts. Damage with no source is applied as it is.
export type Source = "shot" | "melee" | "blast";
export const structureDamage: { [k in Source]: number } = {
  shot: 0.35,
  melee: 0.25,
  blast: 3,
};
// `quiet` leaves out the plain hit sound when the caller plays its own (a
// melee blow sounds by what it struck); a kill still sounds.
type Damage = {
  target: Target;
  amount: number;
  source?: Source;
  at?: Point;
  quiet?: boolean;
  // Where the blow came from, and whether it was a heavy one: how the body
  // struck folds round it (src/ragdoll.ts).
  from?: Point;
  heavy?: boolean;
};
// One authored melee move. A weapon with a move set plays these in place of
// the shared light and heavy swings: its combo in order, a heavy, a heavy
// linked straight off the combo's last blow, a flying kick from a sprint, a
// kick carried by a jump on the move and a downward attack in the air.
export type Move = {
  // Upper-body clip played through the swing, scrubbed by its progress.
  clip: string;
  // Ticks the swing lasts, and the ticks from its start at which a blow lands.
  ticks: number;
  hits: number[];
  // Each blow's damage as a multiple of the weapon's.
  damage: number;
  // Ticks before the next attack, else the weapon's interval.
  recover?: number;
  // Reach as a multiple of the weapon's range.
  reach?: number;
  // How wide the blow sweeps: the cosine of the widest angle off the facing
  // it still hits at, else 0.58 (about 55 degrees).
  arc?: number;
  // Where each blow sweeps, degrees round from the facing (positive to the
  // right), else straight ahead: a spin's blows go round the player. No
  // target takes more than one blow of a move that sweeps.
  sweep?: number[];
  // The feet are planted: the move stops the player where they stand and
  // holds them there while it lasts, on the ground.
  plant?: boolean;
  // Stamina spent, else 7 for a light and 22 for a heavy move.
  cost?: number;
  // Forward speed given at the start, in metres per second.
  lunge?: number;
  // Upward speed given on the ground: the move leaps, `rise` ticks after
  // its start (else at once), the lunge going with it as one push off.
  leap?: number;
  rise?: number;
  // The horizontal speed the move is carried at holds through the air until
  // the feet are down: the steering does not slow or turn it, and the blow
  // goes the way the body travels rather than the way the camera looks.
  carry?: boolean;
  // Downward speed given at the start of an attack in the air.
  slam?: number;
  // The blow waits for the feet to touch down, and takes the landing.
  plunge?: boolean;
  // The clip owns the legs and hips too: kicks, lunges and air attacks.
  body?: boolean;
  // The limb that lands the blow, for checks of the pose.
  limb: "handR" | "handL" | "footR" | "footL";
  // The sound of the swing, else one by weapon, limb and weight (impacts.ts
  // swingCue). A blow that connects sounds by what it struck (impactCue);
  // `impact` adds a sound of its own to that, at the player.
  cue?: string;
  impact?: string;
  label?: string;
};
// A list in place of a move alternates between its entries each time.
type Pick = Move | Move[];
export type Moveset = {
  combo: Pick[];
  heavy: Pick;
  // A heavy pressed straight after the combo's last blow, in its window.
  link?: Pick;
  // A heavy pressed in the combo's window after any earlier blow.
  mid?: Pick;
  // A heavy on the move, at `movingSpeed` or more across the ground.
  moving?: Pick;
  // From a sprint.
  run?: Pick;
  // In the air moving at `aerialSpeed` or more, crouch not held: it keeps the
  // jump's speed and arc and lands running.
  aerial?: Pick;
  // In the air otherwise, slow or with crouch held: down onto the mark.
  air?: Pick;
};
// Ground speed in metres per second above which an attack in the air is the
// aerial one: a run (6) or sprint (9) jump, not a walk or a standing hop.
export const aerialSpeed = 4.5;
// Ground speed above which a heavy is the one on the move: a run (6) or a
// sprint (9), not a walk (3).
export const movingSpeed = 4;
// Move sets by weapon name. Weapons without one use the shared swings.
export const movesets: { [weapon: string]: Moveset | undefined } = {
  Dagger: daggerMoves,
  Fists: fistMoves,
  Sword: swordMoves,
};
type Shot = {
  origin: Point;
  velocity: Point;
  remaining: number;
  damage: number;
  // Damage to built pieces: a full draw hits no harder than a snap shot.
  wall?: number;
  // For its sounds: the distance flown, and whether it has already whizzed
  // past the player's ears or gone into water.
  flown?: number;
  passed?: boolean;
  wet?: boolean;
  // Past its range an arrow is spent: it falls on, harmless, until it
  // lands and stays there. Ticks in flight, to give up on one that never
  // lands.
  spent?: boolean;
  ticks?: number;
};
// A line drawn for a few ticks. An arrow trace is an archer's arrow in
// flight, drawn as a short shaft moving from one end to the other.
type Effect = { from: Point; to: Point; life: number; arrow?: boolean };
// A black powder bomb: it bounces and rolls until its fuse burns down
// (src/bombThrow.ts).
export type Bomb = BombBody & { fuse: number };
// One in the hand: the ticks of the lighting so far (the key's tick the
// first; the fuse catches at bombTuning.catchTick), the fuse left, the
// ticks it has been held drawn back since it caught, and whether the
// throw is under way.
export type LitBomb = {
  light: number;
  fuse: number;
  held: number;
  throwing: boolean;
};
// Whether the fuse of the bomb in the hand has caught.
export const burning = (l?: LitBomb) => !!l && l.light >= bombTuning.catchTick;
// An arrow being pulled out: the ticks of it so far, the arrow, where the
// hand closes on its shaft (in the world, followed as what it is in
// moves), and how high that is: stooping, at the chest or reaching up.
export type Pluck = {
  tick: number;
  s: Stuck;
  grip: Point;
  band: PluckBand;
  // Not an arrow but an animal brought down, being taken up (src/hunt.ts).
  quarry?: Animal;
};
// Ticks a lit fuse burns before the bomb goes off, from when it catches.
export const fuseTicks = 180;
export { bombRadius };
// The keys a bomb in the hand blocks, and those pulling an arrow blocks
// as well: the hands are taken, the weapon and the pack wait.
const busyHand = ["Fire", "KeyH", "Aim"];
const busyPluck = [
  ...busyHand,
  "KeyG",
  "KeyK",
  "KeyY",
  "KeyJ",
  "KeyN",
  "Sheathe",
];
type Blast = Point & { radius: number; power: number; life: number };
function plus(a: Point, d: Point, k: number) {
  return { x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k };
}
function unit(a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z;
  const s = Math.hypot(x, y, z) || 1;
  return { x: x / s, y: y / s, z: z / s };
}
// Distance from a point to the nearest face of a box, zero inside. Tilted
// parts count their full rise.
function gap(b: Box, p: Point) {
  const run =
      Math.abs(b.d * Math.cos(b.angle)) + b.h * Math.abs(Math.sin(b.angle)),
    rise = b.h * Math.cos(b.angle) + Math.abs(Math.sin(b.angle)) * b.d;
  const w = b.cross ? run : b.w,
    d = b.cross ? b.w : run;
  return Math.hypot(
    Math.max(0, Math.abs(p.x - b.x) - w / 2),
    Math.max(0, Math.abs(p.y - b.y) - rise / 2),
    Math.max(0, Math.abs(p.z - b.z) - d / 2),
  );
}
// Intersect a finite ray against a box, including pitched ramp geometry.
export function intersect(a: Point, d: Point, b: Box) {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle),
    y = a.y - b.y,
    z = b.cross ? a.x - b.x : a.z - b.z,
    run = b.cross ? d.x : d.z;
  let near = 0,
    far = Infinity;
  for (const [start, delta, size] of [
    [b.cross ? a.z - b.z : a.x - b.x, b.cross ? d.z : d.x, b.w],
    [y * c + z * s, d.y * c + run * s, b.h],
    [z * c - y * s, run * c - d.y * s, b.d],
  ]) {
    if (Math.abs(delta) < 1e-7) {
      if (Math.abs(start) > size / 2) return Infinity;
      continue;
    }
    const lo = (-size / 2 - start) / delta,
      hi = (size / 2 - start) / delta;
    near = Math.max(near, Math.min(lo, hi));
    far = Math.min(far, Math.max(lo, hi));
    if (far < near) return Infinity;
  }
  return near;
}
import { Builder } from "./building";
import { Sling, carried as putAway, slingTuning } from "./sling";
import { Hood } from "./hood";
import type { Hunt } from "./hunt";
import type { Animal } from "./animals";
import { Pockets } from "./pickpocket";
import { blowStrength, noteBlow } from "./ragdoll";
// Putting a drawn weapon away by itself: after `idle` ticks unused with
// nobody engaging the player, or `sprint` ticks into a sprint. Engaging
// means a training bot within `bot` metres (or winding up) or a patrol
// agent pursuing within `agent` metres.
export const holsterTuning = {
  idle: 480,
  sprint: slingTuning.settle,
  bot: 3,
  agent: 25,
};
export class Combat {
  patrol?: Patrol;
  // Black magic (src/spells.ts): the hex on the next blow, and the cast
  // gesture's ticks for the figure.
  magic?: {
    empower(t: Target, amount: number, source?: Source): number;
    gesture: number;
  };
  pack = new Inventory();
  build = new Builder(this);
  slot = 1;
  get bag() {
    return this.pack.gear;
  }
  targets: Target[] = [
    ...[...bots, ...crates].map((body, i): Target => ({
      body,
      kind: i < 3 ? "bot" : "crate",
      hp: i < 3 ? 100 : 60,
      flash: 0,
      windup: 0,
      stun: 0,
    })),
    // Glass panes shatter. Barrels explode when they break.
    ...breakables.map((body): Target => {
      const barrel = barrels.includes(body);
      return {
        body,
        kind: "prop",
        hp: barrel ? 30 : 15,
        note: barrel ? "Barrel exploded" : "Glass shattered",
        destroy: barrel ? () => this.explode(body) : undefined,
        flash: 0,
        windup: 0,
        stun: 0,
      };
    }),
  ];
  bombs: Bomb[] = [];
  // Whether the player has been told bombs are bought on Shop Row.
  toldShop = false;
  blasts: Blast[] = [];
  // A bomb lit in the hand, the ticks of the throw clip still to play, and
  // while winding up the path it would take thrown now and where it would
  // first land (drawn by src/bombArc.ts).
  lit?: LitBomb;
  lob = 0;
  // An arrow being pulled out of where it struck.
  pluck?: Pluck;
  arc: Point[] = [];
  landing?: Impact;
  // Weather modifiers on how well enemies see and hear. Neutral by default.
  // The hour of the day is carried for the renderer.
  conditions = { sight: 1, hearing: 1, rain: 0, hour: 12 };
  arrows: Shot[] = [];
  // Arrows left where they struck (src/stuckArrows.ts).
  stuck = new StuckArrows();
  traces: Effect[] = [];
  cooldown = 0;
  reload = 0;
  combo = 0;
  window = 0;
  guard = 0;
  swing = 0;
  heavy = false;
  // The move set move under way, and the ticks of its blows still to land.
  move?: Move;
  // For a carried move: whether its leap has gone, whether it has been in
  // the air, and the tick of it the feet came down on, else -1.
  private leapt = false;
  private flew = false;
  touchdown = -1;
  // Speed across the ground as the move began.
  private entry = 0;
  // The targets a sweeping move has struck, and where a planted move holds
  // the player, once its first strides are shed.
  private swept = new Set<unknown>();
  private anchor?: { x: number; z: number };
  // Crouch held this tick: an attack in the air goes down onto the mark.
  private crouched = false;
  private blows: number[] = [];
  private turns = new Map<Move[], number>();
  feedback = "";
  ttl = 0;
  hit = 0;
  previous = new Set<string>();
  // Presentation timers and flags read by the animation layer.
  finisher = 0;
  recoil = 0;
  aiming = false;
  // The bow: ticks the string has been drawn, a bash with the stave under
  // way, the release clip and the lengths of the release and the nocking.
  draw = 0;
  // Attack is held on the bow: the string draws while it is and the arrow
  // goes when it is let go.
  pulling = false;
  // Ticks left in which a released draw still looses once the bow is ready.
  queued = 0;
  // How far a full draw held too long has the aim wavering, in radians
  // (src/archery.ts holdStrain), and whether a draw has just given out by
  // itself: no new one starts until attack and aim are both let go.
  sway = { yaw: 0, pitch: 0 };
  private slack = false;
  bash = 0;
  // An arrow left the string this tick: the draw ended in a shot, not a
  // let-down.
  private loosed = false;
  loose = "bowQuickShot";
  recoilTicks = 8;
  nockTicks = 0;
  // The bow slung across the body and the blades sheathed while running
  // (src/sling.ts). The weapon must be back in hand before the string can
  // be drawn or the blade swung.
  sling = new Sling();
  // The hood, down until it is pulled up (src/hood.ts), the hand in someone's
  // purse (src/pickpocket.ts) and the city's horses (src/horses.ts).
  hood = new Hood();
  pockets = new Pockets();
  horses?: import("./horses").Horses;
  // The wild animals out in the country, and hunting them (src/hunt.ts).
  hunt?: Hunt;
  // Infamy earned since it was last taken into the profile (src/main.ts).
  infamy = 0;
  // A blow pressed with the blade sheathed, waiting for it to be drawn,
  // and ticks it waits; a guard pressed the same way, and the ticks a
  // guard so waited for stays up once the blade is out.
  private pending?: { heavy: boolean; ttl: number };
  private guardWait = 0;
  private guardHold = 0;
  // Every weapon stays holstered (sword on the back, dagger at the hip,
  // bow slung) until attack, heavy or aim draws it. `drawn` is the
  // player's choice to have it out; `idle` counts the ticks it has gone
  // unused with nobody engaging the player, and `sprinting` the ticks of
  // a sprint, either of which puts it away again (holsterTuning).
  private drawn = false;
  private idle = 0;
  private sprinting = 0;
  // The parry: a lockout after a guard that missed, the turn-aside after a
  // deflection, the window for a riposte, and whether this swing is one.
  parryLock = 0;
  deflected = 0;
  riposte = 0;
  riposting = false;
  private riposteHit = false;
  private parried = false;
  // Where parried blows struck sparks, drained by the renderer.
  sparks: Point[] = [];
  perks = basePerks();
  // Drained once per simulation tick by the mission tracker.
  events: GameEvent[] = [];
  // Sounds and notices wait here for the presentation layer to collect.
  cues: SoundCue[] = [];
  // Where the nocked arrow sits, relative to the player, from the renderer.
  // Arrows leave from there. Without it they leave from the chest.
  muzzle?: Point;
  // Set by the debug tools to record every ray cast.
  rays?: [Point, Point][];
  notes: string[] = [];
  cue(name: string, at?: Point, gain?: number, pitch?: number) {
    if (this.cues.length < 64)
      this.cues.push({
        name,
        at: at && { x: at.x, y: at.y, z: at.z },
        gain,
        ...(pitch !== undefined && { pitch }),
      });
  }
  apply(perks: Perks) {
    this.perks = perks;
    this.pack.loot = perks.loot;
    this.pack.healing = perks.heal;
  }
  get power() {
    return this.weapon.damage * this.perks.damage[this.slot];
  }
  get weapon() {
    return weapons[this.slot];
  }
  get ammo() {
    return this.bag[this.slot];
  }
  get kills() {
    return this.targets.filter((t) => t.kind === "bot" && !t.hp).length;
  }
  equip(slot: number) {
    if (!this.bag[slot]?.owned) return false;
    if (slot !== this.slot) {
      // The weapon put down goes away, and the one taken up stays
      // holstered until attack or aim draws it.
      const old = putAway(this.weapon);
      this.cue(
        old && old !== "bow" && this.sling.pos < 1 ? old + ".sheathe" : "equip",
      );
      this.sling.stow(putAway(weapons[slot]));
      this.drawn = false;
      this.idle = 0;
    }
    this.slot = slot;
    this.pending = undefined;
    this.guardWait = this.guardHold = 0;
    this.reload = this.guard = this.combo = this.swing = this.window = 0;
    this.draw = this.bash = this.riposte = this.deflected = 0;
    this.pulling = false;
    this.queued = 0;
    this.blows = [];
    return true;
  }
  // Whether an attack pressed now would be a kick carried by the run or
  // the jump rather than a stroke of the weapon (see perform).
  private kicks(p: Player, heavy: boolean, crouched: boolean) {
    const set = movesets[this.weapon.name];
    if (!set || heavy) return false;
    const aerial =
        !p.grounded && !crouched && Math.hypot(p.vx, p.vz) >= aerialSpeed
          ? set.aerial
          : undefined,
      air = aerial ?? (!p.grounded ? set.air : undefined),
      run = !air && ["Sprint", "Slide"].includes(p.state) ? set.run : undefined;
    const m = air ?? run;
    return !!(Array.isArray(m) ? m[0] : m)?.carry;
  }
  // A hostile engaging the player: a training bot close enough to swing,
  // or winding up, or a patrol agent pursuing or attacking within reach.
  // A drawn weapon is not put away for want of use while one is.
  engaging(p: Player) {
    const near = (x: number, z: number, r: number) =>
      Math.hypot(x - p.x, z - p.z) < r;
    const h = holsterTuning;
    return (
      this.targets.some(
        (t) =>
          t.kind === "bot" &&
          t.hp > 0 &&
          (t.windup > 0 || near(t.body.x, t.body.z, h.bot)),
      ) ||
      !!this.patrol?.agents.some(
        (a) =>
          a.target.hp > 0 &&
          a.group === "Engaged" &&
          near(a.pos.x, a.pos.z, h.agent),
      )
    );
  }
  // Bring the weapon straight to hand and keep it there, with no draw: a
  // takedown with a blade, or a test that starts with it out.
  unsheathe() {
    const kind = putAway(this.weapon);
    this.sling.reset(kind);
    this.drawn = !!kind;
    this.idle = 0;
  }
  // A weapon drawn and in hand, for others to react to (city guards).
  // Fists are not armed, nor a weapon still holstered or coming out.
  get armed(): boolean {
    return this.weapon.name !== "Fists" && this.sling.ready;
  }
  discard(p: Player, id: number, all = false) {
    if (!this.pack.drop(p, id, all)) return false;
    if (id === this.slot) this.equip(0);
    return true;
  }
  notify(message: string) {
    this.feedback = message;
    this.ttl = 48;
    if (this.notes.length < 16) this.notes.push(message);
  }
  // `among` the boxes of the world to cast against, all of them unless given.
  cast(
    origin: Point,
    d: Point,
    range: number,
    ignore?: Box,
    among: Box[] = solids,
  ) {
    let distance = range,
      body: Box | undefined;
    const check = (b: Box) => {
      const k = intersect(origin, d, b);
      if (k < distance) {
        body = b;
        distance = k;
      }
    };
    among.forEach(check);
    for (const t of this.targets)
      if (t.hp && (t.kind === "bot" || t.kind === "npc") && t.body !== ignore)
        check(t.body);
    // The open country stops it where nothing else has.
    const far = plus(origin, d, distance),
      met = strike(origin, far);
    if (met !== undefined) {
      distance *= met;
      body = earth;
    }
    const point = plus(origin, d, distance);
    if (this.rays && this.rays.length < 2000)
      this.rays.push([{ ...origin }, point]);
    return {
      point,
      body,
      target: this.targets.find(
        (t) => body && (t.body === body || t.parts?.includes(body)) && t.hp > 0,
      ),
    };
  }
  damage({ target: t, amount, source, at, quiet, from, heavy }: Damage) {
    if (!t.hp) return;
    if (t.kind === "structure" && source)
      amount = Math.max(1, Math.round(amount * structureDamage[source]));
    if (this.magic) amount = this.magic.empower(t, amount, source);
    t.hp = Math.max(0, t.hp - amount);
    // Active ragdoll: the blow, for the struck body to fold round. Only
    // blows with a source: a takedown's own kill stays authored.
    if (t.kind === "npc" && source)
      noteBlow(t, {
        at,
        from,
        strength: blowStrength(amount, source, heavy),
        source,
        killed: !t.hp,
      });
    // Dust where a built piece was struck, coloured by its material.
    if (t.kind === "structure" && this.build.chips.length < 32) {
      const s = this.build.pieces.find((x) => x.target === t);
      const p = at ?? t.body;
      if (s) this.build.chips.push({ x: p.x, y: p.y, z: p.z, mat: s.mat });
    }
    t.flash = 8;
    this.hit = 8;
    if (!quiet || !t.hp)
      this.cue(
        t.hp
          ? "hit"
          : t.note === "Glass shattered"
            ? "glass"
            : t.kind === "bot" || t.kind === "npc"
              ? "down"
              : t.kind === "structure"
                ? "crumble"
                : "break",
        t.body,
      );
    let fallen = 0;
    if (!t.hp) {
      this.events.push({ type: "defeat", kind: t.kind, role: t.role });
      this.build.fallen = 0;
      t.destroy?.();
      fallen = this.build.fallen;
      const i = solids.indexOf(t.body);
      if (i !== -1) solids.splice(i, 1);
      // A crate or prop gone from under built pieces brings them down.
      if (t.kind !== "structure" && i !== -1 && this.build.pieces.length) {
        this.build.settle();
        fallen = this.build.fallen;
      }
    }
    this.notify(
      t.hp
        ? "-" + amount + "   /   " + t.hp + " HP"
        : t.note
          ? t.note
          : t.kind === "crate"
            ? "Cover broken"
            : t.kind === "structure"
              ? "Structure destroyed" +
                (fallen ? "  /  " + fallen + " collapsed" : "")
              : t.kind === "npc"
                ? "NPC down"
                : "Bot defeated",
    );
  }
  attack(
    p: Player,
    yaw: number,
    pitch: number,
    eye: Point,
    heavy: boolean,
    // The bow: the draw gave out and the arrow went by itself.
    forced = false,
  ) {
    const w = this.weapon,
      melee = w.mode === "melee",
      set = melee ? movesets[w.name] : undefined;
    // A light attack straight after a parry is a riposte.
    this.riposting = this.riposteHit = melee && !heavy && this.riposte > 0;
    if (this.riposting) {
      this.riposte = 0;
      // A blade drawn off the parried one rings as it goes.
      if (w.name !== "Fists") this.cue("melee.schwing", p, 0.8);
    }
    if (set) return this.perform(p, yaw, set, heavy);
    this.move = undefined;
    // The bow waits for the next arrow to be nocked. Its bash at an enemy
    // close in front is decided in step, when attack is pressed.
    if (!melee && this.reload) return;
    if (!melee && !this.ammo.loaded) {
      this.notify("No arrows");
      this.cue("dry", p);
      // A held button tries a few times a second, not every tick.
      this.cooldown = 20;
      return;
    }
    const cost = melee ? (heavy ? 22 : 7) : 0;
    if (p.stamina < cost) {
      this.notify("Recover stamina");
      return;
    }
    if (cost) {
      p.stamina -= cost;
      p.recovery = 0.6;
    }
    this.patrol?.hear(p, melee ? 5 : 7);
    this.cooldown = Math.round(w.interval * (heavy ? 1.65 : 1));
    this.heavy = heavy;
    this.swing = heavy ? 24 : 12;
    // The bow's release sounds below, by the strength of the draw.
    if (melee) this.cue(heavy ? "swingHeavy" : "whoosh", p);
    p.facing = yaw;
    const start = { x: p.x, y: p.y + p.height * 0.66, z: p.z };
    if (melee) {
      this.combo = heavy ? 0 : this.window ? (this.combo % 3) + 1 : 1;
      this.window = w.interval + 30;
      this.notify(heavy ? "Heavy strike" : "Combo " + this.combo);
      const amount = Math.round(
        this.power * (heavy ? 2 : this.combo === 3 ? 1.6 : 1),
      );
      this.strike(p, yaw, w.range, amount);
      return;
    }
    this.ammo.loaded--;
    // A snap shot from the hip, or stronger, faster and further the longer
    // the string was drawn, up to a full draw.
    const r = release(this.draw);
    const thrum = twang(r.k);
    this.cue("bow", p, thrum.gain, thrum.pitch);
    this.loosed = true;
    this.draw = 0;
    this.recoil = this.recoilTicks = r.recoil;
    this.loose = looseClip(p, r.k);
    // From the bow, if the renderer says where it is and it is near.
    const m = this.muzzle;
    if (m && Math.hypot(m.x, m.y - p.height * 0.66, m.z) < 1.4)
      Object.assign(start, { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    const range = w.range * r.range;
    // A tired draw goes where the wavering aim is; one that gave out goes
    // wider still and dips as the fingers slip, and hits softer.
    const off = forced ? 2 : 1,
      aim = this.sight(
        eye,
        start,
        yaw + this.sway.yaw * off,
        pitch + this.sway.pitch * off + (forced ? holdStrain.spread : 0),
        range + 9,
      );
    const dir = unit(start, aim.point);
    this.arrows.push({
      origin: start,
      velocity: plus({ x: 0, y: 0, z: 0 }, dir, r.speed),
      remaining: range,
      damage: Math.round(
        this.power * r.damage * (forced ? holdStrain.damage : 1),
      ),
      wall: Math.round(this.power),
    });
    if (forced) this.notify("Arms gave out");
    else if (r.k >= 0.5) this.notify("Full draw");
    // The next arrow is nocked straight away when there is one.
    if (this.ammo.reserve) {
      this.reload = this.nockTicks = Math.round(w.reload * this.perks.reload);
      this.cue("bow.quiver", p, 0.8);
    }
  }
  // The nearest enemy within a swipe of the bow, in front.
  private bowBash(p: Player, yaw: number) {
    const f = { x: Math.sin(yaw), z: Math.cos(yaw) };
    let best: Target | undefined,
      nearest: number = bash.reach;
    for (const t of this.targets) {
      if (!t.hp || (t.kind !== "bot" && t.kind !== "npc")) continue;
      const dx = t.body.x - p.x,
        dz = t.body.z - p.z,
        d = Math.hypot(dx, dz);
      if (d > nearest || Math.abs(t.body.y - (p.y + 0.9)) > 1.3) continue;
      if (d > 0.45 && (dx * f.x + dz * f.z) / d < 0.5) continue;
      best = t;
      nearest = d;
    }
    if (!best) return false;
    if (p.stamina < bash.stamina) {
      this.notify("Recover stamina");
      return true;
    }
    p.stamina -= bash.stamina;
    p.recovery = 0.6;
    p.facing = yaw;
    this.bash = bash.ticks;
    this.cooldown = bash.cooldown;
    this.patrol?.hear(p, 5);
    this.cue("bash", best.body);
    this.damage({
      target: best,
      amount: bash.damage,
      source: "melee",
      from: { x: p.x, y: p.y + 1.2, z: p.z },
    });
    this.stagger(best, bash.stun);
    this.notify("Bow bash");
    return true;
  }
  // Knock a target off balance: its attack is cut short and it reels.
  stagger(t: Target, ticks: number) {
    if (!t.hp) return;
    t.windup = 0;
    t.stun = Math.max(t.stun, ticks);
    this.patrol?.reel(t, ticks);
  }
  // True in the opening ticks of a guard, when a blow can be parried.
  get parrying() {
    return this.guard > 0 && this.guard <= parryWindow;
  }
  // A melee blow parried: no damage, sparks and a clang where the weapons
  // met, and a moment in which the next light attack is a riposte.
  // `arms` is what struck: the patrol's swords, or a dummy's straw arm.
  deflect(
    p: Player,
    from: Point,
    who: string,
    arms: "steel" | "straw" = "steel",
  ) {
    this.parried = true;
    this.deflected = deflectTicks;
    this.riposte = riposteTicks;
    const at = {
      x: p.x + (from.x - p.x) * 0.4,
      y: p.y + p.height * 0.75,
      z: p.z + (from.z - p.z) * 0.4,
    };
    if (this.sparks.length < 8) this.sparks.push(at);
    this.cue(guardCue(this.weapon.name, true, arms), at);
    this.notify(who ? "Parried " + who + "  /  riposte!" : "Parry");
  }
  // A move from the weapon's set: the combo in order, unless the player is
  // in the air or sprinting or sliding, which have their own attacks. A
  // heavy straight off the combo's last blow is its link. In the air a jump
  // on the move kicks on with the jump; slow, or with crouch held, the
  // attack goes down onto the mark.
  private perform(p: Player, yaw: number, set: Moveset, heavy: boolean) {
    const w = this.weapon;
    const aloft = !heavy && !p.grounded,
      aerial =
        aloft && !this.crouched && Math.hypot(p.vx, p.vz) >= aerialSpeed
          ? set.aerial
          : undefined,
      air = aerial ?? (aloft ? set.air : undefined),
      run =
        !heavy && !air && ["Sprint", "Slide"].includes(p.state)
          ? set.run
          : undefined,
      link =
        heavy && p.grounded && this.window && this.combo === set.combo.length
          ? set.link
          : undefined,
      // A heavy on the run, and one in the middle of the combo.
      moving =
        heavy && p.grounded && Math.hypot(p.vx, p.vz) >= movingSpeed
          ? set.moving
          : undefined,
      mid =
        heavy && p.grounded && this.window && this.combo > 0
          ? set.mid
          : undefined;
    const n =
      heavy || air || run
        ? 0
        : this.window
          ? (this.combo % set.combo.length) + 1
          : 1;
    const move = this.pick(
      link ??
        moving ??
        mid ??
        (heavy ? set.heavy : (air ?? run ?? set.combo[n - 1])),
    );
    const cost = move.cost ?? (heavy ? 22 : 7);
    if (p.stamina < cost) {
      this.notify("Recover stamina");
      return;
    }
    if (cost) {
      p.stamina -= cost;
      p.recovery = 0.6;
    }
    this.patrol?.hear(p, 5);
    this.combo = n;
    this.heavy = heavy;
    this.move = move;
    this.swing = move.ticks;
    this.blows = [...move.hits];
    this.cooldown = move.recover ?? Math.round(w.interval * (heavy ? 1.65 : 1));
    this.window = this.cooldown + 30;
    this.cue(move.cue ?? swingCue(w.name, move.limb, heavy), p);
    this.leapt = this.flew = false;
    this.touchdown = -1;
    this.entry = Math.hypot(p.vx, p.vz);
    this.swept.clear();
    this.anchor = undefined;
    // A carried move goes the way the body is already travelling, turning
    // with it; anything else turns at once to the camera.
    if (!move.carry) p.facing = yaw;
    if (move.lunge && !move.leap) {
      p.vx += Math.sin(yaw) * move.lunge;
      p.vz += Math.cos(yaw) * move.lunge;
    }
    if (move.slam && !p.grounded) p.vy = Math.min(p.vy, -move.slam);
    if (move.carry && !p.grounded) {
      p.coast = true;
      // No front flip through a kick.
      p.flip = 0;
      p.flipped = true;
    }
    this.notify(move.label ?? (heavy ? "Heavy strike" : "Combo " + n));
    this.land(p, yaw);
  }
  // One move from a list that alternates, else the move itself.
  private pick(m: Pick) {
    if (!Array.isArray(m)) return m;
    const i = this.turns.get(m) ?? 0;
    this.turns.set(m, i + 1);
    return m[i % m.length];
  }
  // Land the blows of the move under way whose tick has come.
  private land(p: Player, yaw: number) {
    const m = this.move;
    if (m && this.swing) this.carried(p, m);
    if (m?.plant && this.swing) this.planted(p, m);
    if (m?.carry) yaw = p.facing;
    // A plunge holds just short of its blow until the feet are down, falling
    // all but straight so the landing is no roll, then strikes on the spot.
    if (m?.plunge && this.blows.length) {
      const hold = m.ticks - this.blows[0];
      if (!p.grounded) {
        this.swing = Math.max(this.swing, hold + 1);
        this.cooldown = Math.max(this.cooldown, 1);
        // Shed the speed across over a few ticks, not in one: no more than
        // 70% of it is left after each tick of the move.
        const v = Math.hypot(p.vx, p.vz),
          most = Math.max(1.5, this.entry * 0.7 ** (m.ticks - this.swing + 1));
        if (v > most) {
          p.vx *= most / v;
          p.vz *= most / v;
        }
        return;
      }
      this.swing = Math.min(this.swing, hold);
      this.cooldown = Math.max(this.cooldown, (m.recover ?? 0) - hold);
      this.cue("slam", p);
    }
    while (m && this.blows.length && m.ticks - this.swing >= this.blows[0]) {
      this.blows.shift();
      const range = this.weapon.range * (m.reach ?? 1);
      const amount = Math.round(this.power * m.damage);
      // A sweeping move's blows go round the player, each where the blade
      // passes, and strike each target once.
      const round = m.sweep?.[m.hits.length - this.blows.length - 1] ?? 0;
      const once = m.sweep ? this.swept : undefined;
      if (
        this.strike(
          p,
          yaw + (round * Math.PI) / 180,
          range,
          amount,
          m.arc,
          once,
        )
      )
        if (m.impact) this.cue(m.impact, p);
    }
  }
  // A planted move sheds the speed it began with over its first few ticks,
  // then holds the player still on that spot, the gait stopped, while the
  // move lasts: its feet pivot and step on the ground they stand on.
  private planted(p: Player, m: Move) {
    if (!p.grounded) {
      this.anchor = undefined;
      return;
    }
    if (!this.anchor && m.ticks - this.swing < 4) {
      p.vx *= 0.45;
      p.vz *= 0.45;
    } else {
      this.anchor ??= { x: p.x, z: p.z };
      p.x = this.anchor.x;
      p.z = this.anchor.z;
      p.vx = p.vz = 0;
    }
    if (["Walk", "Run", "Sprint"].includes(p.state)) p.state = "Idle";
  }
  // The leap of a move that leaps, once its planted stride is done: up and on
  // as one push off the ground, the lunge along the way the body faces. Off
  // the ground, a carried move holds its speed until the feet are down.
  private carried(p: Player, m: Move) {
    const at = m.ticks - this.swing;
    if (m.leap && !this.leapt && at >= (m.rise ?? 0)) {
      this.leapt = true;
      // Run off an edge in the stride: it is a kick in the air already.
      if (p.grounded) {
        p.vy = Math.max(p.vy, m.leap);
        p.grounded = false;
        // A leap leaves the ground as a jump would, with no flip on the way.
        p.flipped = true;
        if (m.lunge) {
          p.vx += Math.sin(p.facing) * m.lunge;
          p.vz += Math.cos(p.facing) * m.lunge;
        }
      }
    }
    if (!m.carry) return;
    if (!p.grounded) {
      this.flew = p.coast = true;
    } else if (this.flew && this.touchdown < 0) this.touchdown = at;
  }
  // A melee blow at everything in front within range. True if it struck.
  strike(
    p: Player,
    yaw: number,
    range: number,
    amount: number,
    arc = 0.58,
    once?: Set<unknown>,
  ) {
    const start = { x: p.x, y: p.y + p.height * 0.66, z: p.z };
    const f = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
    let struck = false;
    // The first blow of a riposte to connect lands with bonus damage.
    const riposte = this.riposteHit;
    if (riposte) amount = Math.round(amount * riposteBonus);
    for (const target of this.targets) {
      if (once?.has(target)) continue;
      const b =
          target.parts?.reduce(
            (closest, part) =>
              Math.hypot(part.x - p.x, part.y - start.y, part.z - p.z) <
              Math.hypot(closest.x - p.x, closest.y - start.y, closest.z - p.z)
                ? part
                : closest,
            target.body,
          ) ?? target.body,
        dir = unit(start, b);
      if (
        dir.x * f.x + dir.z * f.z < arc &&
        Math.hypot(start.x - b.x, start.z - b.z) > 0.45
      )
        continue;
      const hit = this.cast(start, dir, range);
      if (hit.target === target) {
        once?.add(target);
        // Heard where it lands, by what struck what.
        const sound = this.impact(p, target);
        this.cue(sound.name, hit.point, sound.gain);
        this.damage({
          target,
          amount,
          source: "melee",
          at: hit.point,
          quiet: true,
          // For the ragdoll: from the attacker's chest, heavy or not.
          from: start,
          heavy: heavyBlow(this.move?.clip, this.heavy || riposte),
        });
        struck = true;
      }
    }
    if (this.hunt?.swing(this, p, yaw, range, amount, arc, once)) struck = true;
    if (riposte && struck) {
      this.riposteHit = false;
      this.notify("Riposte  -" + amount);
    }
    return struck;
  }
  // The sound of the blow under way landing on `t`: the move's limb and the
  // weapon, how hard the move hits, and what the target is made of.
  impact(p: Point, t: Target) {
    const m = this.move,
      agent = this.patrol?.agents.find((a) => a.target === t),
      piece =
        t.kind === "structure"
          ? this.build.pieces.find((x) => x.target === t)
          : undefined;
    const material = materialOf({
      kind: t.kind,
      role: t.role,
      note: t.note,
      mat: piece?.mat,
      // A man-at-arms takes a blow from in front on his shield, unless he
      // is swinging or reeling.
      shielded:
        agent?.role === "Melee" &&
        shieldFaces(agent.yaw, agent.pos, p, !!(t.windup || t.stun)),
    });
    return impactCue(
      blowOf(this.weapon.name, m?.limb),
      material,
      heavyBlow(m?.clip, this.heavy || this.riposteHit),
    );
  }
  // Damage everything within the radius, falling off with distance. A blast
  // that breaks a barrel sets that one off too.
  explode(at: Point, radius = 4, power = 90) {
    this.blasts.push({ x: at.x, y: at.y, z: at.z, radius, power, life: 14 });
    this.cue("blast", at);
    this.patrol?.hear(at, 26);
    this.shove(at, radius);
    this.hunt?.blast(this, at, radius, power);
    for (const t of this.targets.slice()) {
      if (!t.hp) continue;
      // Built pieces are big and flat, so they measure from their nearest
      // face. Everything else from its centre, less its smallest half size.
      const d = Math.min(
        ...(t.parts ?? [t.body]).map((b) =>
          t.kind === "structure"
            ? gap(b, at)
            : Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z) -
              Math.min(b.w, b.h, b.d) / 2,
        ),
      );
      if (d < radius)
        this.damage({
          target: t,
          amount: Math.max(
            10,
            Math.round(power * (1 - Math.max(0, d) / radius)),
          ),
          source: "blast",
          from: at,
        });
    }
  }
  // The blast's shove on the patrol and loose crates. Agents close by are
  // thrown down, those further reel; walls shelter them. A crate slides.
  private shove(at: Point, radius: number) {
    const patrol = this.patrol;
    for (const a of patrol?.agents ?? []) {
      if (!a.target.hp || a.traversing || a.inside) continue;
      const push = blastPush(
        at,
        { x: a.pos.x, y: a.pos.y + 0.9, z: a.pos.z },
        radius,
        solids,
      );
      if (!push.strength || push.blocked) continue;
      a.staggered = Math.max(a.staggered, Math.round(20 + 40 * push.strength));
      if (push.effect === "down") a.target.stun = Math.max(a.target.stun, 90);
      // Thrown back a little, unless something is in the way.
      const k = 0.09,
        next = { ...a.pos, x: a.pos.x + push.x * k, z: a.pos.z + push.z * k };
      if (patrol!.nav.clear(a.pos, next)) a.pos = next;
    }
    for (const b of pushables) {
      const push = blastPush(at, b, radius, solids);
      if (push.strength && !push.blocked)
        nudge(b, push.x * 0.08, push.z * 0.08);
    }
  }
  // The player caught by a blast: shoved away from it, lifted off the feet
  // when close enough, and thrown flat onto the chest when very close.
  // Walls shelter (src/blast.ts). Holding on or swimming rides it out.
  private thrown(p: Player, b: Blast) {
    const push = blastPush(
      b,
      { x: p.x, y: p.y + 0.9, z: p.z },
      b.radius,
      solids,
    );
    const t = p.tr;
    if (!push.strength || t.grip || t.swim || t.ride) return push;
    p.vx += push.x;
    p.vz += push.z;
    const level = Math.hypot(push.x, push.z);
    if (push.effect === "down") {
      // Off the feet and down on the chest, facing the way it threw them.
      p.facing = Math.atan2(push.x, push.z);
      p.vy = Math.max(p.vy, push.y);
      p.grounded = false;
      t.action = "ProneDive";
      t.frames = 0;
      p.lie = 0;
      p.flip = 0;
      p.flipped = true;
    } else if (level > 2.5) {
      // Lifted a little and carried through the air.
      p.vy = Math.max(p.vy, push.y * 0.6);
      p.grounded = false;
      p.coast = true;
      p.flip = 0;
      p.flipped = true;
    }
    if (push.effect === "stagger" && !t.action) timed(p, "HardLand", 16);
    return push;
  }
  // What the crosshair is on. The ray starts level with the player, so
  // nothing between the camera and the player can be the aim point.
  sight(eye: Point, from: Point, yaw: number, pitch: number, range: number) {
    const d = {
      x: Math.sin(yaw) * Math.cos(pitch),
      y: -Math.sin(pitch),
      z: Math.cos(yaw) * Math.cos(pitch),
    };
    const skip = Math.max(
      0,
      (from.x - eye.x) * d.x + (from.y - eye.y) * d.y + (from.z - eye.z) * d.z,
    );
    const o = plus(eye, d, skip),
      reach = Math.max(1, range - skip),
      hit = this.cast(o, d, reach),
      far = Math.hypot(
        hit.point.x - o.x,
        hit.point.y - o.y,
        hit.point.z - o.z,
      ),
      wild = this.hunt?.meets(o, d, far)?.t ?? this.hunt?.over(o, d, far);
    return wild !== undefined
      ? { point: plus(o, d, wild), body: undefined, target: undefined }
      : hit;
  }
  // The collect key with nothing else to take reaches for the nearest
  // stuck arrow in reach: the player turns to it and steps in, stooping to
  // one low, reaching out or up to one higher, the hand closes on the
  // shaft and tugs it out, and it is back in the quiver on the tug tick
  // (pluckTuning, src/moves/pluck.ts). The feet stay put meanwhile.
  private startPluck(p: Player, s: Stuck) {
    const grip = this.stuck.grip(s);
    this.pluck = { tick: 0, s, grip, band: bandOf(grip.y - p.y) };
  }
  // The same for an animal brought down: a hand laid on it, and up it comes.
  private startTake(p: Player, m: Animal) {
    const grip = { x: m.pos.x, y: m.pos.y + 0.22 * m.size, z: m.pos.z };
    this.pluck = {
      tick: 0,
      // The hand closes this far back from a point (src/archery.ts).
      s: {
        id: 0,
        at: { ...grip, y: grip.y - stuckArrows.grip },
        dir: { x: 0, y: -1, z: 0 },
      },
      grip,
      band: bandOf(grip.y - p.y),
      quarry: m,
    };
  }
  private stepPluck(p: Player) {
    const k = this.pluck!,
      t = pluckTuning;
    k.tick++;
    p.vx = p.vz = 0;
    if (k.tick <= t.tug && !k.quarry) {
      // Gone from under the hand, broken out or fallen with what it was
      // in: the reach is let go.
      if (!this.stuck.list.includes(k.s)) {
        this.pluck = undefined;
        return;
      }
      k.grip = this.stuck.grip(k.s);
    }
    if (k.tick <= t.step) {
      // Turned so the right hand meets the shaft, and stepped in to it
      // unless that would go into something.
      const dx = k.grip.x - p.x,
        dz = k.grip.z - p.z,
        d = Math.hypot(dx, dz),
        want = t.standoff[k.band],
        left = t.step - k.tick + 1;
      if (d > 0.05) {
        const end = Math.min(d, Math.max(want, t.side + 0.05));
        const aim = Math.atan2(dx, dz) - Math.asin(Math.min(0.9, t.side / end));
        let turn = aim - p.facing;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        p.facing += turn / Math.max(1, left - 4);
        const go = (d - end) / left;
        if (go > 1e-4) {
          const u = { x: dx / d, y: 0, z: dz / d },
            waist = { x: p.x, y: p.y + 0.5, z: p.z };
          if (!this.cast(waist, u, go + 0.32).body) {
            p.x += u.x * go;
            p.z += u.z * go;
          }
        }
      }
    }
    if (k.quarry) {
      if (k.tick === t.tug) this.hunt?.take(k.quarry, this);
    } else if (k.tick === t.tug && this.stuck.take(k.s)) {
      this.pack.give(ids.arrows, 1);
      this.cue("collect", p);
      this.notify("+1 Arrow");
    }
    if (k.tick >= t.ticks) this.pluck = undefined;
  }
  // Movement keys held while pulling an arrow: none but the crouch.
  holdStill(keys: Set<string>) {
    return this.pluck
      ? new Set([...keys].filter((k) => k === "KeyC"))
      : this.pockets.hold(keys);
  }
  // The bomb key takes a bomb in the hand and lights it: the match goes
  // to the fuse, and once it catches (bombTuning.catchTick) it is drawn
  // back to throw. The fuse burns from the catch, so holding it cooks it.
  private lightBomb(p: Player) {
    if (this.pack.count(ids.bomb) < 1) {
      // The first time, say where bombs are had.
      this.notify(
        this.toldShop
          ? "No bombs"
          : "No bombs - buy them at the smithy on Shop Row",
      );
      this.toldShop = true;
      return;
    }
    this.lit = { light: 0, fuse: fuseTicks, held: 0, throwing: false };
    this.cue("equip", p, 0.4);
  }
  // The fuse catches: the bomb is spent from the pack then, and burns.
  private caught(p: Player) {
    if (!this.pack.spend(ids.bomb)) {
      this.lit = undefined;
      return false;
    }
    this.cue("fuse", releasePoint(p, p.facing), 0.8);
    this.notify("Bomb lit  /  " + this.pack.count(ids.bomb) + " left");
    return true;
  }
  // A tick with a bomb in hand. Being lit, the match goes to the fuse; it
  // catches on the lighting's catch tick and the arm goes back. Lit and
  // held, it stays drawn back, the player turned to the aim, and the arc
  // it would take is predicted. Let go (or sprinting, or with a second of
  // fuse left) the throw clip plays, once the lighting is over and after
  // at least the shortest wind-up from the catch, and the bomb leaves the
  // hand at the clip's release frame.
  private holdBomb(
    p: Player,
    keys: Set<string>,
    yaw: number,
    pitch: number,
    eye: Point,
  ) {
    const l = this.lit!,
      t = bombTuning;
    p.facing = yaw;
    if (l.light < t.lightTicks) l.light++;
    if (l.light < t.catchTick) return;
    if (l.light === t.catchTick && !l.held && !this.caught(p)) return;
    l.fuse--;
    if (l.fuse % 24 === 0) this.cue("fuse", releasePoint(p, yaw), 0.6);
    if (!l.throwing) {
      l.held++;
      const late = l.fuse <= t.autoThrow;
      if (
        late ||
        (l.held >= t.minWindup &&
          l.light >= t.lightTicks &&
          (!keys.has("KeyK") || p.state === "Sprint"))
      ) {
        l.throwing = true;
        this.lob = t.throwTicks;
      } else {
        this.aimArc(p, yaw, pitch, eye);
        return;
      }
    }
    this.arc = [];
    this.landing = undefined;
    if (this.lob === t.throwTicks - releaseTick)
      this.release(p, yaw, pitch, eye);
  }
  // Where the bomb would go thrown from the release point at the aim: the
  // launch solved for the crosshair's mark, and its flight to the first
  // impact and on.
  private launch(p: Player, yaw: number, pitch: number, eye: Point) {
    let from = releasePoint(p, yaw);
    // Never from inside a wall the hand has gone into.
    const chest = { x: p.x, y: from.y, z: p.z },
      reach = Math.hypot(from.x - p.x, from.z - p.z),
      d = unit(chest, from),
      block = reach > 0.01 && this.cast(chest, d, reach + bombRadius);
    if (block && block.body)
      from = plus(
        chest,
        d,
        Math.max(
          0,
          Math.hypot(block.point.x - p.x, block.point.z - p.z) - bombRadius,
        ),
      );
    const aim = this.sight(eye, from, yaw, pitch, 40);
    // The ball's centre comes down a radius off the face it is aimed at.
    // Aimed at a wall, it is lobbed to the foot of it rather than into it.
    const n = aim.body ? normalAt(aim.body, aim.point) : { x: 0, y: 1, z: 0 };
    let mark = plus(aim.point, n, bombRadius);
    if (aim.body && Math.abs(n.y) < 0.5) {
      const foot = this.cast(mark, { x: 0, y: -1, z: 0 }, 30);
      if (foot.body) mark = { ...foot.point, y: foot.point.y + bombRadius };
    }
    const { velocity } = solveLaunch(from, mark, yaw, -pitch);
    return { from, velocity };
  }
  private aimArc(p: Player, yaw: number, pitch: number, eye: Point) {
    const { from, velocity } = this.launch(p, yaw, pitch, eye);
    // Only what the arc can reach is cast against: everything within the
    // box round its ends and its top, a few metres either way.
    const top =
        from.y + Math.max(0, velocity.y) ** 2 / (2 * bombTuning.gravity),
      flat = Math.hypot(velocity.x, velocity.z),
      far = (flat * 2 * Math.max(0.5, velocity.y)) / bombTuning.gravity + 4,
      ux = velocity.x / (flat || 1),
      uz = velocity.z / (flat || 1);
    const lo = {
        x: Math.min(from.x, from.x + ux * far) - 3,
        y: from.y - 12,
        z: Math.min(from.z, from.z + uz * far) - 3,
      },
      hi = {
        x: Math.max(from.x, from.x + ux * far) + 3,
        y: top + 1,
        z: Math.max(from.z, from.z + uz * far) + 3,
      };
    const near = solids.filter((b) => {
      const e = Math.hypot(b.w, b.h, b.d) / 2;
      return (
        b.x + e > lo.x &&
        b.x - e < hi.x &&
        b.y + e > lo.y &&
        b.y - e < hi.y &&
        b.z + e > lo.z &&
        b.z - e < hi.z
      );
    });
    const cast: Caster = (o, d, range) =>
      this.cast(o, d, range, undefined, near);
    const path = predictArc(from, velocity, cast);
    this.arc = path.points;
    this.landing = path.landing;
  }
  private release(p: Player, yaw: number, pitch: number, eye: Point) {
    const { from, velocity } = this.launch(p, yaw, pitch, eye);
    this.bombs.push({
      origin: from,
      velocity,
      fuse: this.lit!.fuse,
      turn: [0, 0, 0, 1],
      spin: throwSpin(velocity),
    });
    this.lit = undefined;
    this.cue("whoosh", p);
    this.patrol?.hear(p, 4);
  }
  // Caught up in a climb, a roll or the like with a lit bomb in hand, it
  // is let fall where the hand was. One not yet caught is put away.
  private dropBomb(p: Player) {
    if (!burning(this.lit)) {
      this.lit = undefined;
      this.arc = [];
      this.landing = undefined;
      return;
    }
    const at = releasePoint(p, p.facing);
    this.bombs.push({
      origin: {
        x: p.x + (at.x - p.x) * 0.4,
        y: p.y + p.height * 0.6,
        z: p.z + (at.z - p.z) * 0.4,
      },
      velocity: { x: p.vx, y: 0, z: p.vz },
      fuse: this.lit!.fuse,
      turn: [0, 0, 0, 1],
    });
    this.lit = undefined;
    this.lob = 0;
    this.arc = [];
    this.landing = undefined;
    this.notify("Dropped the lit bomb!");
  }
  // The sound of an arrow flying along `dir` (a unit vector) at `speed`
  // striking `body`, a target's or the world's, at `at`.
  arrowStrike(at: Point, dir: Point, speed: number, body?: Box, t?: Target) {
    const agent = t && this.patrol?.agents.find((a) => a.target === t),
      piece =
        t?.kind === "structure"
          ? this.build.pieces.find((x) => x.target === t)
          : undefined,
      from = { x: at.x - dir.x * 5, z: at.z - dir.z * 5 };
    const struck: ArrowStruck = {
      at,
      box: body,
      target: t && {
        kind: t.kind,
        role: t.role,
        note: t.note,
        mat: piece?.mat,
        // A man-at-arms' shield takes an arrow from in front, unless he is
        // swinging or reeling.
        shielded:
          agent?.role === "Melee" &&
          shieldFaces(agent.yaw, agent.pos, from, !!(t.windup || t.stun)),
      },
    };
    // Plate turns aside an arrow that meets it at a slant: off the side of
    // the body, or steeply from above.
    let glancing = Math.abs(dir.y) > 0.55;
    if (body) {
      const flat = Math.hypot(dir.x, dir.z) || 1,
        off = Math.abs((at.x - body.x) * dir.z - (at.z - body.z) * dir.x);
      glancing ||= off / flat / (Math.max(body.w, body.d) / 2) > 0.6;
    }
    this.cue(arrowCue(struck, glancing), at, Math.min(1, 0.4 + speed / 60));
    if (body) this.stick(at, dir, body, t, struck.target?.shielded);
  }
  // Leave an arrow flying along `dir` where it struck `body` at `at`, its
  // point a little way in: furthest into a body, less into timber, least
  // into stone and earth. In a target it goes with it (src/stuckArrows.ts).
  stick(at: Point, dir: Point, body: Box, t?: Target, shield?: boolean) {
    const { depth } = stuckArrows,
      agent = t && this.patrol?.agents.find((a) => a.target === t);
    const into = shield
      ? depth.wood
      : t?.kind === "npc" || t?.kind === "bot"
        ? depth.body
        : t
          ? depth.wood
          : depth.hard;
    this.stuck.add(at, dir, into, body, t, agent, shield);
  }
  // An archer's arrow reaching the player from `from`: a whizz on its way
  // in, heard from its side, then the thunk of it striking (or the guard
  // turning it).
  arrowAtPlayer(from: Point, p: Player, blocked: boolean) {
    const at = { x: p.x, y: p.y + p.height * 0.68, z: p.z },
      d = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) || 1,
      near = Math.min(2, d * 0.5);
    this.cue("arrow.flyby", {
      x: at.x + ((from.x - at.x) / d) * near,
      y: at.y + ((from.y - at.y) / d) * near,
      z: at.z + ((from.z - at.z) / d) * near,
    });
    if (!blocked) this.cue("arrow.player", at);
    // A blade turns it with a glancing ring; a bow stave or a bracer takes
    // it with a knock of wood.
    else
      this.cue(
        this.weapon.name === "Sword" || this.weapon.name === "Dagger"
          ? "arrow.glance"
          : "arrow.wood",
        at,
        0.8,
      );
  }
  // The bow's voice through a draw, from the ticks drawn before this one
  // (`held`) and now: a creak of the limbs and string rising with the draw,
  // a faint strain held at full draw that wavers once the arms tremble,
  // and the creak falling away when a draw is let down without a shot.
  private drawNoise(p: Player, held: number) {
    const d = this.draw,
      full = creak(1);
    if (!d) {
      if (held > snapTicks && !this.loosed && !this.queued)
        this.cue("bow.ease", p, 0.6);
    } else if (d < fullDraw) {
      if (d % 5 === 1) {
        const c = creak(drawn(d));
        this.cue("bow.creak", p, c.gain, c.pitch);
      }
    } else if (d <= trembleAfter) {
      if ((d - fullDraw) % 14 === 0)
        this.cue("bow.strain", p, 0.45, full.pitch);
    } else if (d % 5 === 0)
      this.cue(
        "bow.tremble",
        p,
        0.5,
        full.pitch * (1 + 0.06 * Math.sin(d * 0.9)),
      );
  }
  // An arrow flying from its origin to `to` this tick: a whizz if it passes
  // close by the player's head once it is well clear of the bow, and a
  // plop where it goes into water.
  private arrowNoise(a: Shot, to: Point, p?: Player) {
    const o = a.origin,
      d = { x: to.x - o.x, y: to.y - o.y, z: to.z - o.z },
      step = Math.hypot(d.x, d.y, d.z);
    a.flown = (a.flown ?? 0) + step;
    if (p && !a.passed && a.flown > 5 && step > 0) {
      const ear = { x: p.x, y: p.y + p.height * 0.92, z: p.z },
        k = Math.min(
          1,
          Math.max(
            0,
            ((ear.x - o.x) * d.x + (ear.y - o.y) * d.y + (ear.z - o.z) * d.z) /
              (step * step),
          ),
        ),
        near = { x: o.x + d.x * k, y: o.y + d.y * k, z: o.z + d.z * k },
        miss = Math.hypot(near.x - ear.x, near.y - ear.y, near.z - ear.z);
      if (miss < 3) {
        a.passed = true;
        this.cue("arrow.flyby", near, 1 - miss / 4);
      }
    }
    if (a.wet) return;
    const w = waterAt(to.x, to.z, to.y);
    if (w && o.y >= w.surface && to.y < w.surface) {
      a.wet = true;
      const k = (o.y - w.surface) / Math.max(1e-6, o.y - to.y);
      this.cue("arrow.water", {
        x: o.x + d.x * k,
        y: w.surface,
        z: o.z + d.z * k,
      });
    }
  }
  projectiles(p?: Player) {
    this.traces = this.traces.filter((e) => --e.life > 0);
    const cast: Caster = (o, d, range) => this.cast(o, d, range);
    this.bombs = this.bombs.filter((b) => {
      stepBomb(b, cast);
      // The fuse hisses while it burns.
      if (b.fuse % 24 === 0) this.cue("fuse", b.origin, 0.8);
      if (--b.fuse > 0) return true;
      this.explode(b.origin);
      return false;
    });
    this.arrows = this.arrows.filter((a) => {
      const v = a.velocity,
        speed = Math.hypot(v.x, v.y, v.z);
      const length = a.spent ? speed / 60 : Math.min(speed / 60, a.remaining);
      const dir = unit({ x: 0, y: 0, z: 0 }, v);
      const hit = this.cast(a.origin, dir, length);
      // Trees stand in the way out on the hills.
      const bark = strikeTrunk(a.origin, hit.point);
      if (bark !== undefined) {
        const to = hit.point,
          o = a.origin;
        hit.point = {
          x: o.x + (to.x - o.x) * bark,
          y: o.y + (to.y - o.y) * bark,
          z: o.z + (to.z - o.z) * bark,
        };
        hit.body = timber;
        hit.target = undefined;
      }
      // A wild animal in its way before anything else.
      const wild =
        !a.spent &&
        this.hunt?.meets(
          a.origin,
          dir,
          Math.hypot(
            hit.point.x - a.origin.x,
            hit.point.y - a.origin.y,
            hit.point.z - a.origin.z,
          ),
        );
      if (wild) {
        const at = plus(a.origin, dir, wild.t);
        this.arrowNoise(a, at, p);
        this.cue("arrow.flesh", at, 0.8);
        this.hunt!.hit(this, wild.m, a.damage, "arrow", wild.zone, {
          x: at.x - dir.x * 8,
          y: at.y,
          z: at.z - dir.z * 8,
        });
        return false;
      }
      if (hit.body && !hit.target) this.hunt?.thud(hit.point);
      this.arrowNoise(a, hit.point, p);
      // It stays where it struck (in arrowStrike), under water too.
      if (hit.body && !a.wet)
        this.arrowStrike(hit.point, dir, speed, hit.body, hit.target);
      else if (hit.body) this.stick(hit.point, dir, hit.body, hit.target);
      if (hit.target && !a.spent)
        this.damage({
          target: hit.target,
          amount:
            hit.target.kind === "structure" ? (a.wall ?? a.damage) : a.damage,
          source: "shot",
          at: hit.point,
          // The arrow sounds by what it struck, above.
          quiet: true,
          // For the ragdoll: along its flight.
          from: {
            x: hit.point.x - dir.x,
            y: hit.point.y - dir.y,
            z: hit.point.z - dir.z,
          },
        });
      a.origin = hit.point;
      v.y -= 9.81 / 60;
      a.remaining -= length;
      if (a.remaining <= 0) a.spent = true;
      a.ticks = (a.ticks ?? 0) + 1;
      return !hit.body && a.ticks < 600 && a.origin.y > -40;
    });
    this.stuck.step();
  }
  step(p: Player, keys: Set<string>, yaw: number, pitch: number, eye: Point) {
    // A lit bomb in the hand, or the throw of one, leaves no hand free to
    // strike, guard or draw a bow.
    const pressed = keys;
    if (this.pluck || this.pockets.job)
      keys = new Set(
        [...keys].filter(
          (k) => !busyPluck.includes(k) && !k.startsWith("Digit"),
        ),
      );
    else if (this.lit || this.lob)
      keys = new Set([...keys].filter((k) => !busyHand.includes(k)));
    const tap = (k: string) => keys.has(k) && !this.previous.has(k);
    for (const k of [
      "cooldown",
      "window",
      "swing",
      "ttl",
      "hit",
      "finisher",
      "recoil",
      "lob",
      "bash",
      "parryLock",
      "deflected",
      "riposte",
    ] as const)
      if (this[k]) this[k]--;
    if (!this.swing) this.riposting = this.riposteHit = false;
    this.projectiles(p);
    this.loosed = false;
    const held = this.draw;
    // Blasts hurt the player on the tick they go off.
    this.blasts = this.blasts.filter((b) => {
      if (b.life === 14) {
        const d = Math.hypot(b.x - p.x, b.y - p.y - 0.9, b.z - p.z);
        const push = this.thrown(p, b);
        // Cover takes most of it.
        const hurt = Math.round(
          b.power * 0.5 * (1 - d / b.radius) * (push.blocked ? 0.25 : 1),
        );
        if (hurt > 0) {
          this.cue("hurt", p);
          p.health = Math.max(0, p.health - hurt);
          // The body thrown about by it (src/ragdoll.ts).
          noteBlow(p, {
            from: b,
            strength: blowStrength(hurt, "blast"),
            source: "blast",
            killed: false,
          });
          this.notify("Blast  -" + hurt + " HP");
        }
      }
      return --b.life > 0;
    });
    // A plunge lands its blow as the feet touch down, however hard, and
    // takes a plain landing in its stride rather than a stumble.
    if (this.move?.plunge && this.swing && !p.tr.grip && !p.tr.swim) {
      this.land(p, yaw);
      if (p.tr.action === "Land") {
        p.tr.action = "";
        p.tr.frames = 0;
      }
    }
    const free =
      !this.build.active &&
      !this.patrol?.takedowns.busy &&
      !p.tr.grip &&
      !p.tr.dive &&
      !p.tr.action &&
      !p.tr.swim &&
      !p.tr.carry;
    // The hood goes up or down with the hands free, or in the saddle.
    if (tap("Hood") && (free || this.horses?.mounted) && !this.hood.moving) {
      this.hood.toggle();
      this.cue("scuff", p);
    }
    this.hood.step();
    if (this.patrol) this.pockets.step(this, p, free);
    if (this.patrol && !this.build.active && !p.tr.carry && tap("KeyJ")) {
      takedown(this.patrol, p, yaw);
      // A takedown with a blade has it in hand from the start, ringing out
      // of its sheath; the bow goes over the shoulder (src/takedown.ts).
      const kind = putAway(this.weapon);
      if (this.patrol.takedowns.busy && kind && kind !== "bow") {
        if (!this.sling.ready) this.cue(kind + ".draw", p);
        this.unsheathe();
      }
    } else if (this.patrol && free && tap("KeyN"))
      distract(this.patrol, p, yaw);
    this.aiming = free && keys.has("Aim");
    if (!free) {
      // Nocking an arrow waits through a roll or a climb and carries on after.
      this.swing = this.guard = this.draw = 0;
      this.sway = drawSway(0, 0);
      this.pulling = false;
      this.queued = 0;
      this.blows = [];
      this.drawNoise(p, held);
      if (this.lit) this.dropBomb(p);
      this.pluck = undefined;
    } else {
      this.land(p, yaw);
      if (
        tap("KeyG") &&
        this.patrol &&
        !this.lit &&
        !this.lob &&
        this.pockets.start(this.patrol, p, yaw)
      ) {
        this.swing = this.guard = 0;
      } else if (
        tap("KeyG") &&
        !this.lit &&
        !this.lob &&
        this.hunt?.fell(p)
      ) {
        const m = this.hunt.canTake(p, this);
        if (m) this.startTake(p, m);
        else this.notify(this.hunt.prompt(p, this));
      } else if (tap("KeyG")) {
        const result = this.pack.collect(p);
        if (result.slot !== undefined) this.equip(result.slot);
        for (const g of result.gained ?? [])
          this.events.push({ type: "collect", ...g });
        if (result.gained || result.slot !== undefined) this.cue("collect", p);
        // With nothing else to take, the hand reaches for an arrow where
        // it struck, to pull it back into the quiver (see stepPluck).
        else if (!this.lit && !this.lob) {
          const s = this.stuck.nearest(p, pluckTuning.top);
          if (s) {
            this.startPluck(p, s);
            result.message = "";
          }
        }
        if (result.message) this.notify(result.message);
      } else if (tap("KeyK")) {
        if (!this.lit && !this.lob) this.lightBomb(p);
      } else if (tap("KeyY")) {
        const before = p.health;
        const { bandage, medkit } = ids;
        this.notify(
          this.pack.heal(p, this.pack.count(bandage) ? bandage : medkit),
        );
        if (p.health > before) this.cue("heal", p);
      } else {
        const n = weapons.findIndex((_, i) => tap("Digit" + (i + 1)));
        if (n >= 0 && !this.equip(n))
          this.notify("Find " + weapons[n].name + " in the yard");
      }
      if (this.pluck) this.stepPluck(p);
      if (this.lit) this.holdBomb(p, keys, yaw, pitch, eye);
      const w = this.weapon,
        a = this.ammo;
      const kind = putAway(w),
        blade = kind === "bow" ? undefined : kind;
      const speed = Math.hypot(p.vx, p.vz);
      // The Sheathe key puts the weapon away at once, dropping a blow, a
      // guard or a draw of the string still waiting for it.
      const sheathe = !!kind && tap("Sheathe");
      if (sheathe) {
        this.drawn = false;
        this.pending = undefined;
        this.guardWait = this.guardHold = 0;
        this.pulling = false;
        this.queued = 0;
      }
      // A blow or a guard pressed with the blade in its sheath is kept
      // until the blade is out, and goes then. A kick off the run or out of
      // a jump goes at once, the blade left where it is.
      const striking = tap("Fire") || tap("KeyH"),
        heavyPress = tap("KeyH") && !tap("Fire");
      const kick =
        !!blade && striking && this.kicks(p, heavyPress, keys.has("KeyC"));
      if (blade && !this.sling.ready) {
        if (striking && !kick) this.pending = { heavy: heavyPress, ttl: 45 };
        if (tap("Aim")) this.guardWait = 45;
      }
      // Asked for: a blow or a guard pressed, aiming or drawing the string.
      // That draws the weapon and it stays drawn after. In use: that, or a
      // blow, a guard, a shot or a bash still under way, which keeps it in
      // hand (even after the Sheathe key, until it is over).
      const asks = blade
        ? (striking && !kick) || keys.has("Aim")
        : !!kind && (this.aiming || this.pulling || tap("Fire"));
      const using =
        asks ||
        (blade
          ? !!(this.pending || this.guardWait || this.guard) ||
            (!!this.swing && !this.move?.carry)
          : !!kind && !!(this.queued || this.draw || this.recoil || this.bash));
      // Carried from the start, the weapon is holstered.
      if (this.sling.weapon !== kind) {
        this.sling.stow(kind);
        this.drawn = false;
      }
      if (!kind) this.drawn = false;
      else if (using) {
        if (asks) this.drawn = true;
        this.idle = 0;
      } else if (this.drawn) {
        // Left unused with no one engaging the player, it goes away.
        this.idle = this.engaging(p) ? 0 : this.idle + 1;
        if (this.idle >= holsterTuning.idle) this.drawn = false;
      }
      // Sprinting puts it away, as the run used to.
      this.sprinting =
        p.state === "Sprint" && p.grounded ? this.sprinting + 1 : 0;
      if (this.sprinting >= holsterTuning.sprint && !using) this.drawn = false;
      const turned = this.sling.step({
        weapon: kind,
        speed,
        grounded: p.grounded,
        wants: using,
        hold: this.drawn,
        hurry: !!blade && (keys.has("Aim") || this.guardWait > 0),
      });
      // The steel rings coming out of the sheath, and slides home going in.
      if (blade && turned === "draw" && this.sling.pos >= 0.5)
        this.cue(blade + ".draw", p);
      if (blade && turned === "stow") this.cue(blade + ".sheathe", p, 0.8);
      const ready = this.sling.ready;
      // The bow nocks its next arrow by itself whenever it is empty, once
      // it is in hand.
      if (
        w.mode === "arrow" &&
        !a.loaded &&
        a.reserve &&
        !this.reload &&
        ready
      ) {
        this.reload = this.nockTicks = Math.round(w.reload * this.perks.reload);
        this.cue("bow.quiver", p, 0.8);
      }
      if (this.reload && !--this.reload) {
        const add = Math.min(w.capacity - a.loaded, a.reserve);
        a.loaded += add;
        a.reserve -= add;
        if (add && w.mode === "arrow") this.cue("bow.nock", p, 0.7);
      }
      const melee = w.mode === "melee",
        bow = w.mode === "arrow";
      // The bow: holding attack draws the string and letting go looses the
      // arrow, a snap shot on a quick tap. Letting go only counts if the
      // button was seen held last tick: the pack and a pause forget it, and
      // then the draw is simply dropped.
      if (bow && this.pulling && !keys.has("Fire")) {
        this.pulling = false;
        this.queued = 0;
        // Let go before the next arrow was nocked or the bow had recovered:
        // the shot goes as soon as it can, for a short while.
        if (this.previous.has("Fire") && (a.loaded > 0 || this.reload))
          this.queued = 45;
      }
      if (!bow || this.pulling) this.queued = 0;
      if (this.queued) {
        this.queued--;
        if (a.loaded > 0 && !this.reload && !this.cooldown && ready) {
          this.queued = 0;
          this.attack(p, yaw, pitch, eye, false);
        }
      }
      // Holding right mouse or attack with an arrow on the string draws it.
      // After a draw gave out, not until both are let go.
      if (this.slack && !keys.has("Fire") && !keys.has("Aim"))
        this.slack = false;
      const drawing =
        bow &&
        (this.aiming || this.pulling) &&
        a.loaded > 0 &&
        !this.reload &&
        ready &&
        !this.slack;
      if (drawing && !this.draw) this.cue("draw", p, 0.7);
      this.draw = drawing ? Math.min(this.draw + 1, 3600) : 0;
      // Held on past a comfortable full draw the arms tire: stamina drains
      // and does not come back while it does, the aim wavers as it runs
      // low, and at none the fingers give and the arrow goes by itself.
      if (strained(this.draw)) {
        p.stamina = Math.max(0, p.stamina - holdStrain.drain);
        p.recovery = Math.max(p.recovery, 0.5);
      }
      this.sway = drawSway(this.draw, p.stamina);
      if (this.draw && drawGivesOut(this.draw, p.stamina)) {
        this.attack(p, yaw, pitch, eye, false, true);
        this.pulling = false;
        this.queued = 0;
        this.slack = true;
        this.sway = drawSway(0, 0);
        p.recovery = holdStrain.wait;
      }
      // Pressing attack: a bash at an enemy close in front when not aiming;
      // while aiming, the arrow goes at once; otherwise the draw begins,
      // waiting on the nock if the next arrow is still coming.
      if (bow && tap("Fire") && !this.pulling) {
        // Slung on the back, the press brings the bow round and starts the
        // draw as soon as it is in hand.
        if (!this.aiming && !this.cooldown && ready && this.bowBash(p, yaw)) {
          // The stave swung instead.
        } else if (
          (this.aiming && ready) ||
          // Empty, unless there is an arrow to nock once the bow is round.
          (!a.loaded && !this.reload && (ready || !a.reserve))
        ) {
          if (!this.cooldown) this.attack(p, yaw, pitch, eye, false);
        } else this.pulling = true;
      }
      if (bow || held) this.drawNoise(p, held);
      // A guard opens with the parry window, unless the last one missed
      // moments ago: then it is a plain block from the start.
      const was = this.guard;
      // A guard pressed while the blade was coming out goes up as it
      // arrives, for as long as a parry lasts if the button is let go.
      if (this.guardWait && ready) {
        this.guardWait = 0;
        if (!keys.has("Aim")) this.guardHold = parryWindow;
      } else if (this.guardWait) this.guardWait--;
      if (this.guardHold) this.guardHold--;
      this.guard =
        melee &&
        ready &&
        (keys.has("Aim") || this.guardHold > 0) &&
        !this.swing &&
        p.stamina > 0
          ? this.guard
            ? this.guard + 1
            : this.parryLock
              ? parryWindow + 1
              : 1
          : 0;
      if (
        was &&
        was <= parryWindow &&
        (!this.guard || this.guard > parryWindow) &&
        !this.parried
      )
        this.parryLock = parryLockout;
      if (!this.guard) this.parried = false;
      // A carried move keeps facing the way it travels.
      const carried = this.swing && this.move?.carry;
      if (
        this.guard ||
        (this.swing && !carried) ||
        keys.has("Aim") ||
        this.pulling
      )
        p.facing = yaw;
      const heavy = melee && tap("KeyH");
      this.crouched = keys.has("KeyC");
      const press = tap("Fire") || heavy;
      if (
        !bow &&
        (ready || (kick && press)) &&
        !this.cooldown &&
        !this.reload &&
        !this.guard &&
        (press || this.pending)
      ) {
        this.attack(p, yaw, pitch, eye, press ? heavy : this.pending!.heavy);
        this.pending = undefined;
      } else if (this.pending && !--this.pending.ttl) this.pending = undefined;
    }
    this.previous = new Set(pressed);
    for (const t of this.targets) {
      if (t.flash) t.flash--;
      if (!t.hp || t.kind !== "bot") continue;
      if (t.stun) {
        t.stun--;
        continue;
      }
      const dx = t.body.x - p.x,
        dz = t.body.z - p.z;
      const reach = Math.hypot(dx, dz, p.y + 0.9 - t.body.y);
      const close =
        Math.hypot(dx, dz) < 2.25 &&
        p.y < 1.65 &&
        // Not through a wall.
        !solids.some(
          (b) =>
            b !== t.body &&
            intersect(
              t.body,
              {
                x: -dx / reach,
                y: (p.y + 0.9 - t.body.y) / reach,
                z: -dz / reach,
              },
              b,
            ) < reach,
        );
      if (!t.windup) {
        if (close) t.windup = 44;
        continue;
      }
      if (--t.windup) continue;
      t.stun = 56;
      if (!close || ["Roll", "DiveRoll", "LandRoll"].includes(p.state))
        continue;
      const facing = dx * Math.sin(yaw) + dz * Math.cos(yaw) > 0;
      const guard = this.guard && facing;
      if (guard && this.parrying) {
        t.stun = 125;
        this.deflect(p, t.body, "", "straw");
        continue;
      }
      if (guard) {
        p.stamina = Math.max(0, p.stamina - 12);
        p.recovery = 1;
      }
      const damage = guard ? 4 : 20;
      p.health = Math.max(0, p.health - damage);
      // A cuff that gets through rocks the body (src/ragdoll.ts).
      if (!guard)
        noteBlow(p, {
          from: t.body,
          strength: blowStrength(damage),
          source: "melee",
          killed: false,
        });
      // A dummy's straw arm meeting the guard, or a cuff on the jerkin.
      if (guard) this.cue(guardCue(this.weapon.name, false, "straw"), p);
      else {
        const sound = impactCue("fist", playerMaterial);
        this.cue(sound.name, p, sound.gain);
        this.cue("hurt", p);
      }
      this.notify(guard ? "Block  -4 HP" : "Hit  -20 HP");
    }
    this.patrol?.step(p, yaw);
  }
}
