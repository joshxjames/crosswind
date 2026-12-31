import type { Angler } from "./anglers";
import { weapons } from "./catalog";
import type { Combat } from "./combat";
import type { Player, Point } from "./controller";
import { landmarks } from "./district";
import { counters } from "./interiors";
import { ids } from "./inventory";
import { leewardLandmarks } from "./leewardMarks";
import type { Agent, Patrol } from "./patrol";
import type { Profile } from "./progression";
import { leeward, outOf, road } from "./realm";
import type { Canoe, RiverLife } from "./riverLife";
import { Book, type Known, type Voice } from "./talk/book";
import { Conversation, type Turn } from "./talk/engine";
import { looks } from "./talk/banter";
import { person } from "./talk/people";
import {
  isGuard,
  spoken,
  type Kind,
  type Person,
  type Scene,
  type Town,
} from "./talk/scene";

// Talking to people, as it happens in the game: who is near enough and at
// leisure to be spoken to, stopping them where they are, and letting them go
// again when it is over or something happens. The world goes on meanwhile.
// What is said is src/talk/engine.ts's, and how it looks
// src/talkScreen.ts's.
export const parleyTuning = {
  // How near somebody has to be to be spoken to, on foot, up on a horse or a
  // cart, at the water's edge, and over a counter; and how much further off
  // the talk is given up.
  reach: 2.6,
  hail: 7,
  water: 4.2,
  counter: 3.2,
  slack: 1.6,
  // How squarely they have to be looked at: the cosine of the angle off.
  aim: 0.55,
  // No faster than this, in metres a second.
  pace: 4.6,
  // Seconds of saying nothing before they give the player up, and that the
  // last thing said stays up: some to begin with, and more for each letter.
  silence: 50,
  linger: 2.4,
  letter: 0.05,
  // Ticks a roof sentry who has been talked to looks the other way.
  leave: 900,
  // Game hours in a tick, for how long ago they last spoke
  // (src/daylight.ts: a day takes ten minutes).
  hours: 24 / (10 * 60 * 60),
};
const T = parleyTuning,
  bowSlot = weapons.findIndex((w) => w.name === "Bow");
// Somebody who can be talked to.
export type Mark = {
  me: Person;
  agent?: Agent;
  angler?: Angler;
  canoe?: Canoe;
  at(): Point;
  reach: number;
};
type Hooks = {
  combat(): Combat;
  profile(): Profile & { mist?: boolean };
  // Whoever is on the road between the towns, in the order they set out.
  travellers(): readonly Agent[];
  river: Pick<RiverLife, "canoes" | "aboard">;
  anglers: { list: readonly Angler[] };
  // Keep what was said.
  keep(voice: Voice, talk: Known): void;
};
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const nearestMark = (p: Point, town: Town) => {
  const list = town === "leeward" ? leewardLandmarks : landmarks;
  let best = list[0];
  for (const l of list) if (flat(l, p) < flat(best, p)) best = l;
  return spoken(best.name);
};
// Women's figures, as they are drawn (src/patrolVisuals.ts `variantOf`,
// src/anglerVisuals.ts and src/riverLifeVisuals.ts).
export const womanly = (look: number) => look % 5 === 1 || look % 5 === 3;
const afloat = (n: number) => n % 4 === 1 || n % 4 === 3;
const onQuay = (id: number) => id % 5 === 2 || id % 5 === 4;
// Which of a town's own people somebody is: the road's come and go between
// the two, and do not count.
const place = (patrol: Patrol, a: Agent) =>
  a.trek
    ? patrol.agents.indexOf(a)
    : patrol.agents.filter((b) => !b.trek).indexOf(a);
const shopOf = (a: Agent) =>
  counters.find(
    (c) =>
      c.keeper.length === a.points.length &&
      c.keeper.every(([x, z], i) => a.points[i].x === x && a.points[i].z === z),
  )?.shop;

export class Parley {
  readonly book: Book;
  talk?: { mark: Mark; talk: Conversation; quiet: number; left: number };
  // Whoever is standing by while it goes on.
  private waiting: Agent[] = [];
  // Who everybody is, once worked out.
  private readonly who = new WeakMap<Agent, Person>();
  private readonly towns = new WeakMap<
    Patrol,
    { count: number; folk: Person[]; by: Map<string, Agent> }
  >();
  constructor(
    private readonly hooks: Hooks,
    voice?: Voice,
    talk?: Known,
  ) {
    this.book = new Book(voice, talk);
  }

  // ---- Who people are ----
  private identify(a: Agent, patrol: Patrol, index: number): Person {
    const had = this.who.get(a);
    if (had) return had;
    const road = a.trek ? this.hooks.travellers().indexOf(a) : -1,
      town: Town = a.trek
        ? road % 4 < 2
          ? "crosswind"
          : "leeward"
        : patrol.town === leeward
          ? "leeward"
          : "crosswind";
    const kind: Kind = a.trek
      ? a.mount
        ? a.mount.cart
          ? "carter"
          : "rider"
        : "walker"
      : a.warden
        ? a.role === "Archer"
          ? "lookout"
          : "warden"
        : a.role === "Watchman"
          ? "watch"
          : a.role === "Archer"
            ? "sentry"
            : a.role !== "Civilian"
              ? "guard"
              : a.counter
                ? "keeper"
                : a.mount
                  ? "horseman"
                  : "folk";
    const shop = kind === "keeper" ? shopOf(a) : undefined;
    const me = person({
      town,
      group: shop ? "shop" : a.trek ? "road" : "town",
      index: a.trek ? Math.max(0, road) : index,
      kind,
      female:
        a.role === "Archer" ||
        (a.role === "Civilian" && womanly(a.look >= 0 ? a.look : index)),
      carry: a.carry.replace("prop.", ""),
      ...(shop ? { shop } : {}),
    });
    this.who.set(a, me);
    return me;
  }
  kindOf(a: Agent) {
    return this.who.get(a)?.kind;
  }
  // Everyone of the town being played in.
  town(patrol: Patrol) {
    const had = this.towns.get(patrol);
    if (had && had.count === patrol.agents.length) return had;
    const folk: Person[] = [],
      by = new Map<string, Agent>();
    let index = 0;
    for (const [i, a] of patrol.agents.entries()) {
      const me = this.identify(a, patrol, a.trek ? i : index++);
      by.set(me.key, a);
      if (me.kind === "folk" || me.kind === "keeper") folk.push(me);
    }
    const now = { count: patrol.agents.length, folk, by };
    this.towns.set(patrol, now);
    return now;
  }

  // ---- Who can be spoken to ----
  private able(p: Player, c: Combat) {
    const horses = c.horses;
    if (!p.health || c.armed || c.swing > 0 || c.build.active) return false;
    if (horses?.mine)
      return horses.mounted && Math.abs(horses.mine.speed) < 1.6;
    return (
      p.grounded &&
      p.height > 1.4 &&
      !p.tr.action &&
      !p.tr.grip &&
      !p.tr.ride &&
      !p.tr.carry &&
      !p.tr.swim &&
      !c.pockets.job &&
      !c.patrol?.takedowns.busy &&
      Math.hypot(p.vx, p.vz) < T.pace
    );
  }
  private willing(a: Agent) {
    return (
      a.target.hp > 0 &&
      !a.inside &&
      !a.hostile &&
      !a.thrown &&
      !a.climb &&
      !a.traversing &&
      !a.staggered &&
      !a.target.stun &&
      !a.victim &&
      (a.group === "Routine" ||
        // A guard who has only turned to look, or a sentry telling them to
        // get down, can be answered.
        (a.lawful && (a.state === "Suspicious" || a.state === "Confront")))
    );
  }
  // Whoever is in front of the player, if there is anybody.
  mark(p: Player, yaw: number): Mark | undefined {
    const c = this.hooks.combat(),
      patrol = c.patrol;
    if (!this.able(p, c)) return;
    let best: Mark | undefined,
      least = Infinity;
    const consider = (
      at: Point,
      reach: number,
      tall: number,
      make: () => Mark,
    ) => {
      const dx = at.x - p.x,
        dz = at.z - p.z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return;
      const d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(at.y - p.y) > tall) return;
      const cos = d < 0.2 ? 1 : (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d;
      if (cos < (d < 1.1 ? 0.2 : T.aim)) return;
      const score = d * (2 - cos);
      if (score >= least) return;
      least = score;
      best = make();
    };
    if (patrol && !patrol.takedowns.busy) {
      let index = 0;
      for (const [i, a] of patrol.agents.entries()) {
        const n = a.trek ? i : index++;
        if (Math.abs(a.pos.x - p.x) > T.hail || !this.willing(a)) continue;
        const reach = a.mount ? T.hail : a.counter ? T.counter : T.reach;
        consider(a.pos, reach, a.mount ? 2 : 1.3, () => ({
          me: this.identify(a, patrol, n),
          agent: a,
          at: () => a.pos,
          reach,
        }));
      }
    }
    for (const a of this.hooks.anglers.list)
      consider(a.spot, T.reach + 0.4, 1.6, () => ({
        me: person({
          town: "crosswind",
          group: "quay",
          index: a.id,
          kind: "angler",
          female: onQuay(a.id),
        }),
        angler: a,
        at: () => a.spot,
        reach: T.reach + 0.4,
      }));
    for (const b of this.hooks.river.canoes)
      consider({ x: b.x, y: p.y, z: b.z }, T.water, 9, () => ({
        me: person({
          town: "crosswind",
          group: "river",
          index: b.id,
          kind: "paddler",
          female: afloat(b.id * 2),
        }),
        canoe: b,
        at: () => ({ x: b.x, y: p.y, z: b.z }),
        reach: T.water,
      }));
    const found = best as Mark | undefined;
    // Not through a wall.
    if (found?.agent && !found.agent.counter && patrol) {
      const { agent } = found;
      if (!patrol.canSee(agent, p, false)) return;
    }
    return found;
  }
  // What somebody is called before and after the player has their name.
  called(me: Person) {
    if (me.known) return me.known;
    if (this.book.memory(me.key)?.named) return me.first + " " + me.last;
    const look = looks[me.kind];
    if (look) return look;
    const n = me.trade.n;
    return (/^[aeiou]/i.test(n) ? "an " : "a ") + n;
  }
  prompt(p: Player, yaw: number) {
    if (this.talk) return "";
    const m = this.mark(p, yaw);
    if (!m) return "";
    const name = this.called(m.me).replace(/^an? /, "the ");
    return (m.agent?.mount ? "E  Hail " : "E  Talk to ") + name;
  }

  // ---- The talk ----
  private scene(m: Mark, p: Player, c: Combat): Scene {
    const { me, agent } = m,
      patrol = c.patrol,
      profile = this.hooks.profile(),
      about = patrol && this.town(patrol),
      out = !!agent?.trek && road.from < p.z && p.z < road.to,
      held = agent?.carry.replace("prop.", "") ?? "";
    // Whoever was standing talking to them already.
    const beside = agent && patrol?.crowd?.routines.get(agent)?.partner;
    return {
      town: me.town,
      road: out,
      here: out ? "the road" : nearestMark(p, me.town),
      way: Math.max(0, Math.min(1, (p.z - road.from) / (road.to - road.from))),
      hour: c.conditions.hour ?? 12,
      rain: c.conditions.rain,
      speaker: {
        carry: /^(sack|crate|bucket)$/.test(held)
          ? (held as "sack" | "crate" | "bucket")
          : "",
        stall: false,
        coat: agent?.mount?.coat ?? "",
        ...(agent?.trek
          ? {
              bound: agent.trek.way > 0 ? "leeward" : "crosswind",
            }
          : {}),
        ...(beside && patrol
          ? { with: this.identify(beside, patrol, place(patrol, beside)) }
          : {}),
      },
      player: {
        mounted: !!c.horses?.mine,
        hood: c.hood.up,
        hurt: p.health < 45,
        wet: this.wet > 0,
        roof: p.y > 2.2 && outOf(patrol?.town ?? leeward, p.x, p.z) < 0,
        sword: c.bag.some((g, i) => i > 0 && i !== bowSlot && g.owned),
        bow: c.bag[bowSlot].owned,
        renown: profile.renown,
        infamy: profile.infamy,
        silver: c.pack.count(ids.silver),
        leave: profile.leave ?? "",
        found: profile.found,
        deeds: Object.keys(profile.missions).filter(
          (id) => profile.missions[id].runs > 0,
        ),
        choices: profile.choices,
        mist: !!profile.mist,
      },
      alarm: !!patrol?.alarm,
      folk: about?.folk.filter((q) => q.town === me.town) ?? [],
      whereabouts: (key) => {
        const a = about?.by.get(key);
        return a && a.target.hp > 0 && !a.inside
          ? nearestMark(a.pos, me.town)
          : undefined;
      },
    };
  }
  // Ticks since the player was last in the water, near enough.
  private wet = 0;
  // Begins to talk to whoever is in front, or to somebody given.
  start(p: Player, yaw: number, given?: Agent): Turn | undefined {
    const c = this.hooks.combat(),
      { patrol } = c;
    if (this.talk) return;
    const mark =
      given && patrol
        ? {
            me: this.identify(given, patrol, place(patrol, given)),
            agent: given,
            at: () => given.pos,
            reach: T.counter,
          }
        : this.mark(p, yaw);
    if (!mark) return;
    const a = mark.agent;
    const talk = new Conversation(mark.me, this.scene(mark, p, c), this.book);
    this.talk = { mark, talk, quiet: 0, left: 0 };
    if (a && patrol) {
      patrol.partner = a;
      if (a.group !== "Routine") {
        a.wary = a.alert = 0;
        a.enter("Return");
      }
      this.halt(a, p);
      // Whoever they are with waits for them.
      const beside = patrol.crowd?.routines.get(a)?.partner;
      this.waiting = patrol.agents.filter(
        (b) =>
          b !== a &&
          b.target.hp > 0 &&
          !b.inside &&
          b.group === "Routine" &&
          (b === beside || b === a.escort || b.escort === a) &&
          flat(b.pos, a.pos) < 4,
      );
      for (const b of this.waiting) this.halt(b, b === beside ? p : a.pos);
    }
    if (mark.canoe) mark.canoe.resting = true;
    this.save();
    this.settle(talk.turn);
    return talk.turn;
  }
  private halt(a: Agent, to: { x: number; z: number }) {
    a.talking = to;
    if (a.trek || a.mount) return;
    a.path = [];
    a.destination = undefined;
  }
  // They have said something. When it was the last thing they are free to
  // go, and it stays up long enough to be read.
  private settle(turn: Turn) {
    const t = this.talk;
    if (!t) return;
    t.quiet = 0;
    if (!turn.over) return;
    t.left = Math.round((T.linger + turn.line.length * T.letter) * 60);
    this.free();
  }
  private free() {
    const { patrol } = this.hooks.combat(),
      mark = this.talk?.mark;
    for (const a of [mark?.agent, ...this.waiting])
      if (a) {
        a.talking = undefined;
        if (a.roof) a.leave = T.leave;
      }
    this.waiting = [];
    if (patrol) patrol.partner = undefined;
    if (mark?.canoe) mark.canoe.resting = false;
  }
  private save() {
    this.hooks.keep(this.book.voice(), this.book.known);
  }
  get turn() {
    return this.talk?.talk.turn;
  }
  // Which way to look to have both of them in view, the other in the middle
  // and the player to the side the shoulder is on.
  facing(p: Player, shoulder: number) {
    const t = this.talk;
    if (!t) return;
    const at = t.mark.at();
    return Math.atan2(at.x - p.x, at.z - p.z) - 0.42 * Math.sign(shoulder);
  }
  get name() {
    const me = this.talk?.mark.me;
    if (!me) return "";
    const name = this.called(me).replace(/^an? /, "");
    const known = me.known || this.book.memory(me.key)?.named;
    return (
      name[0].toUpperCase() +
      name.slice(1) +
      (known && !me.known
        ? ", " +
          (isGuard(me.kind) ? looks[me.kind]!.replace(/^an? /, "") : me.trade.n)
        : "")
    );
  }
  choose(i: number) {
    const t = this.talk;
    if (!t || t.talk.turn.over || !t.talk.turn.choices[i]) return false;
    this.settle(t.talk.choose(i));
    this.save();
    return true;
  }
  // Puts an end to it at once.
  end() {
    if (!this.talk) return;
    this.free();
    this.talk = undefined;
  }
  // A new career: nobody knows the player any more.
  forget() {
    this.end();
    this.book.forget();
  }
  // Each tick.
  step(p: Player) {
    this.book.known.hours += T.hours;
    if (p.tr.swim) this.wet = 60 * 60;
    else if (this.wet) this.wet--;
    const t = this.talk;
    if (!t) return;
    const c = this.hooks.combat(),
      { agent } = t.mark,
      at = t.mark.at(),
      far = flat(at, p);
    if (t.talk.turn.over) {
      if (--t.left <= 0 || far > 14) this.talk = undefined;
      return;
    }
    // Turning to them, stood still with nothing else to do.
    if (
      p.grounded &&
      !p.tr.action &&
      !c.horses?.mine &&
      Math.hypot(p.vx, p.vz) < 0.3
    ) {
      const by = Math.atan2(at.x - p.x, at.z - p.z) - p.facing;
      p.facing += Math.atan2(Math.sin(by), Math.cos(by)) * 0.12;
    }
    // Trouble: a weapon out, a blow, or somebody after somebody.
    if (
      c.armed ||
      c.swing > 0 ||
      !p.health ||
      (agent &&
        (!agent.target.hp ||
          agent.inside ||
          agent.hostile ||
          agent.staggered > 0 ||
          agent.target.stun > 0 ||
          agent.group !== "Routine" ||
          c.patrol?.takedowns.busy))
    ) {
      if (agent && !agent.target.hp) return this.end();
      this.settle(t.talk.startle());
      return;
    }
    // Walked off, or nothing said for a good while.
    if (
      far > t.mark.reach + T.slack ||
      p.tr.grip ||
      p.tr.ride ||
      ++t.quiet > T.silence * 60
    ) {
      this.settle(t.talk.drift());
      this.save();
    }
  }
}
