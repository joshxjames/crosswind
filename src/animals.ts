import {
  gaitOf,
  paceOf,
  type Beast as Kind,
  type GaitName,
} from "./animalFigure";
import { hash } from "./nature";
import type { Threat } from "./birds";

// The wild animals of the country between the towns: herds of red deer about
// the woods' edges, boar inside them, rabbits on short turf by their holes,
// and a fox trotting its round of the hedges. Pure behaviour; src/wild.ts
// tells what the land is like for them, src/animalVisuals.ts draws them.
//
// They mind people as real ones do. Each keeps its own distance and looks up
// well before it goes ("flight initiation distance": Ydenberg and Dill, 1986),
// further off for someone running, nearer for one who creeps, comes from
// behind while it feeds, or has the wind in their face. An alarm runs through
// the herd, they make for cover, and turn to look back once clear.
//
// They can be hunted (src/hunt.ts). One that is hit leaves the others, runs
// till it tires, lies down and does not get up; a boar comes for whoever did
// it first. Where some have been taken the rest keep away for a while.

export type Site = { x: number; z: number; radius: number };
export type Point = { x: number; y: number; z: number };
export type Tribe = "deer" | "boar" | "fox" | "rabbit";
export type WildLand = {
  // The height underfoot.
  ground(x: number, z: number): number;
  // Whether a body this wide can stand there, and how steep and wooded it is.
  open(x: number, z: number, r: number): boolean;
  forest(x: number, z: number): number;
  // How tall what grows there is, in metres, for somebody low to hide in.
  growth?(x: number, z: number): number;
  // Somewhere that suits a kind, between two distances of a point.
  site(
    kind: Tribe,
    near: { x: number; z: number },
    from: number,
    to: number,
    roll: () => number,
  ): Site | undefined;
  // Which way the wind blows, as a unit vector.
  wind(): { x: number; z: number };
};
export type Doing =
  | "feed"
  | "look"
  | "walk"
  | "alert"
  | "flee"
  | "lie"
  | "gone"
  // At whoever hurt it.
  | "charge"
  // Brought down.
  | "down";
export type Animal = {
  id: number;
  kind: Kind;
  pos: Point;
  yaw: number;
  speed: number;
  // How fast it is turning, in radians a second.
  turning: number;
  gait: GaitName;
  // Where in its stride it is, 0 to 1, counted by the ground it has covered.
  phase: number;
  doing: Doing;
  // Seconds left of that.
  time: number;
  // Where it is walking to, and which way it is steering.
  aim?: { x: number; z: number };
  heading: number;
  want: number;
  // What it last took fright at, and how long it has been let be since.
  fright?: { x: number; z: number };
  calm: number;
  // How far off it looked up at that, to tell whether it has come closer.
  noticed: number;
  // Until it runs, once the alarm reaches it.
  delay: number;
  // Which way it looks, from its body's way, in radians.
  look: number;
  size: number;
  seed: number;
  // Until it next picks its way and looks about.
  think: number;
  // How much more it can take, of `sturdy`; how long it has been running
  // hurt, and how long it can.
  hp: number;
  hurt: number;
  stay: number;
  // How often it has gone for the player since it was hurt.
  charges: number;
};
export type Group = {
  tribe: Tribe;
  home: Site;
  members: Animal[];
  // Seconds till they move on.
  time: number;
  // Which way they all run.
  away: number;
  // Seconds they stay harder to come near, having been hunted.
  wary: number;
  // Until they can give the alarm aloud again.
  voice: number;
  // One gone off by itself hurt: it is not one of the country's groups.
  stray?: boolean;
};
// A voice, for whoever is near enough to hear it.
export type Cry = {
  kind: "bark" | "grunt" | "thump" | "yap" | "squeal";
  at: Point;
};
type Nature = {
  // How many, and how fast each pace is, in metres a second.
  group: [number, number];
  walk: number;
  trot: number;
  run: number;
  // Metres off that someone walking up to it is run from.
  flight: number;
  // Metres a second gained each second, and radians turned.
  quick: number;
  nimble: number;
  // Half its width, and how far it keeps from its fellows.
  body: number;
  room: number;
  // How far it runs before it stops, as a share of its flight distance.
  clear: number;
  // How much the wind counts: with it blowing from someone to them they have
  // them by the nose, and the other way about they do not.
  nose: number;
  // How much a grown one can take before it falls.
  sturdy: number;
};
export const natures: Record<Tribe, Nature> = {
  deer: {
    group: [3, 6],
    walk: 1.05,
    trot: 3.6,
    run: 11,
    flight: 34,
    quick: 7,
    nimble: 2.4,
    body: 0.5,
    room: 2.6,
    clear: 2.3,
    nose: 0.48,
    sturdy: 100,
  },
  boar: {
    group: [2, 5],
    walk: 0.8,
    trot: 2.6,
    run: 8,
    flight: 17,
    quick: 6,
    nimble: 2.6,
    body: 0.45,
    room: 1.6,
    clear: 2.8,
    nose: 0.6,
    sturdy: 140,
  },
  fox: {
    group: [1, 1],
    walk: 0.75,
    trot: 2.5,
    run: 9,
    flight: 25,
    quick: 9,
    nimble: 4,
    body: 0.3,
    room: 1,
    clear: 2.4,
    nose: 0.45,
    sturdy: 40,
  },
  rabbit: {
    group: [4, 7],
    walk: 0.45,
    trot: 1.8,
    run: 7.5,
    flight: 12,
    quick: 14,
    nimble: 7,
    body: 0.16,
    room: 0.7,
    clear: 2.4,
    nose: 0.18,
    sturdy: 12,
  },
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// Let go this far from the eye, and brought in somewhere nearer.
export const lost = 240;
// Which come first as the presets allow more of them.
const order: Tribe[] = [
  "deer",
  "rabbit",
  "fox",
  "boar",
  "rabbit",
  "deer",
  "rabbit",
];
// Where each is brought in, in metres from the eye.
const rings: Record<Tribe, [number, number]> = {
  deer: [55, 150],
  boar: [45, 140],
  fox: [50, 140],
  rabbit: [26, 95],
};
// Where some were taken, and until when their kind keeps away from there.
type Rested = { tribe: Tribe; x: number; z: number; until: number };
export const resting = { seconds: 420, radius: 170 };
export class Animals {
  groups: Group[] = [];
  // What has been heard of them since it was last asked.
  cries: Cry[] = [];
  // Whoever a hurt boar goes for.
  quarry?: Point;
  private rested: Rested[] = [];
  private clock = 0;
  private roll: number;
  private count = 0;
  private night = 0;
  private dusk = 0;
  private wanted = 0;
  private wait = 0;
  private pause = 0.35;
  constructor(
    readonly land: WildLand,
    seed = 1,
  ) {
    this.roll = seed;
  }
  private rand = () => hash(this.roll++, 11, 5227);
  get list() {
    return this.groups.flatMap((g) => g.members);
  }
  // How many groups there are, by the graphics preset. A share of 1 is six.
  populate(share: number) {
    this.wanted =
      share <= 0 ? 0 : clamp(Math.round(6 * share), 2, order.length);
    this.groups.length = Math.min(this.groups.length, this.wanted);
  }
  // Brings one group in where it cannot be seen to appear.
  private found(eye: Point, seen: (p: Point) => boolean) {
    const have = this.groups.filter((g) => !g.stray).map((g) => g.tribe),
      left = order.slice(0, this.wanted);
    for (const t of have) {
      const i = left.indexOf(t);
      if (i >= 0) left.splice(i, 1);
    }
    if (!left.length) return;
    const tribe = left[Math.floor(this.rand() * left.length)],
      [from, to] = rings[tribe],
      home = this.land.site(tribe, eye, from, to, this.rand);
    if (!home) return;
    if (this.groups.some((g) => apart(g.home, home) < 38)) return;
    if (
      this.rested.some(
        (r) => r.tribe === tribe && apart(r, home) < resting.radius,
      )
    )
      return;
    const y = this.land.ground(home.x, home.z);
    if (apart(home, eye) < 115 && seen({ x: home.x, y, z: home.z })) return;
    this.settle(tribe, home);
  }
  settle(tribe: Tribe, home: Site) {
    const n = natures[tribe],
      [least, most] = n.group,
      many = Math.round(least + this.rand() * (most - least)),
      group: Group = {
        tribe,
        home,
        members: [],
        time: 30 + this.rand() * 50,
        away: 0,
        wary: 0,
        voice: 0,
      };
    for (let i = 0; i < many; i++) {
      const spot = this.spot(group, n) ?? (i ? undefined : home);
      if (!spot) continue;
      // The first deer is the stag; the last boar are this year's young.
      const kind: Kind = tribe === "deer" ? (i ? "hind" : "stag") : tribe,
        young =
          (tribe === "deer" && i > 2 && this.rand() < 0.4) ||
          (tribe === "boar" && i > 0 && this.rand() < 0.6),
        size =
          (young ? (tribe === "boar" ? 0.5 : 0.68) : 1) *
          (0.93 + this.rand() * 0.14),
        yaw = this.rand() * Math.PI * 2;
      group.members.push({
        id: this.count++,
        kind,
        pos: { x: spot.x, y: this.land.ground(spot.x, spot.z), z: spot.z },
        yaw,
        speed: 0,
        turning: 0,
        gait: "walk",
        phase: this.rand(),
        doing: "feed",
        time: 2 + this.rand() * 9,
        heading: yaw,
        want: 0,
        calm: 99,
        noticed: 0,
        delay: 0,
        look: 0,
        size,
        seed: this.rand(),
        think: this.rand() * 0.2,
        hp: Math.round(n.sturdy * (kind === "stag" ? 1.3 : 1) * size),
        hurt: 0,
        stay: 0,
        charges: 0,
      });
    }
    if (group.members.length) this.groups.push(group);
    return group;
  }
  // A free place at a group's home.
  private spot(g: Group, n: Nature, r = g.home.radius) {
    for (let tries = 0; tries < 10; tries++) {
      const a = this.rand() * Math.PI * 2,
        d = Math.sqrt(this.rand()) * r,
        p = { x: g.home.x + Math.cos(a) * d, z: g.home.z + Math.sin(a) * d };
      if (
        this.land.open(p.x, p.z, n.body + 0.3) &&
        g.members.every((m) => apart(m.pos, p) > n.room)
      )
        return p;
    }
    return undefined;
  }
  step(
    seconds: number,
    eye: Point,
    threats: Threat[],
    sky: { night: number; dusk: number },
    // Whether a point is in view, so that none come or go before one's eyes.
    seen: (p: Point) => boolean = () => false,
  ) {
    const dt = Math.min(0.1, seconds);
    if (dt <= 0) return;
    this.night = sky.night;
    this.dusk = sky.dusk;
    this.clock += dt;
    if (this.rested.length)
      this.rested = this.rested.filter((r) => r.until > this.clock);
    this.groups = this.groups.filter(
      (g) =>
        g.members.length && g.members.some((m) => apart(m.pos, eye) < lost),
    );
    this.wait -= dt;
    if (
      this.wait <= 0 &&
      this.groups.reduce((n, g) => n + +!g.stray, 0) < this.wanted
    ) {
      const had = this.groups.length;
      this.found(eye, seen);
      // Where nothing suits, it looks less and less often.
      this.pause =
        this.groups.length > had ? 0.35 : Math.min(2.5, this.pause * 1.3);
      this.wait = this.pause;
    }
    const foxes = this.groups
      .filter((g) => g.tribe === "fox")
      .flatMap((g) => g.members)
      .filter((m) => m.doing !== "down")
      .map((m) => ({ ...m.pos, loud: 0.7 }));
    for (const g of this.groups) {
      const n = natures[g.tribe];
      g.time -= dt;
      g.wary = Math.max(0, g.wary - dt);
      g.voice = Math.max(0, g.voice - dt);
      if (g.time <= 0) this.moveOn(g);
      for (const m of g.members) {
        if (m.doing === "down") {
          m.time += dt;
          continue;
        }
        m.think -= dt;
        if (m.think <= 0) {
          // Those far off are kept up more loosely.
          const d = apart(m.pos, eye);
          m.think = d > 130 ? 0.4 : 0.14;
          this.mind(
            g,
            n,
            m,
            g.tribe === "rabbit" ? [...threats, ...foxes] : threats,
          );
          this.steer(g, n, m);
        }
        this.act(g, n, m, dt);
        this.move(n, m, dt);
      }
    }
  }
  // They drift about their range, the deer out onto the open ground as the
  // light goes; a fox is always on its way somewhere.
  private moveOn(g: Group) {
    const fox = g.tribe === "fox";
    g.time = fox ? 14 + this.rand() * 16 : 45 + this.rand() * 60;
    if (g.tribe === "rabbit") return;
    if (
      g.stray ||
      g.members.some((m) => m.doing === "flee" || m.doing === "alert")
    )
      return;
    if (g.tribe === "deer" && this.night > 0.6 && this.rand() < 0.7) return;
    const next = this.land.site(
      g.tribe,
      g.home,
      fox ? 18 : 12,
      fox ? 55 : 34,
      this.rand,
    );
    if (!next) return;
    g.home = next;
    for (const m of g.members)
      if (m.doing !== "lie" && m.doing !== "down") this.walk(g, m);
  }
  private walk(g: Group, m: Animal) {
    const to = this.spot(g, natures[g.tribe]);
    if (!to) return;
    m.aim = to;
    m.doing = "walk";
    m.time = 30;
  }
  // How near one can come before it runs.
  private limit(g: Group, n: Nature, m: Animal, t: Threat) {
    const d = apart(t, m.pos) || 1,
      dx = (t.x - m.pos.x) / d,
      dz = (t.z - m.pos.z) / d,
      ahead = dx * Math.sin(m.yaw + m.look) + dz * Math.cos(m.yaw + m.look),
      wind = this.land.wind(),
      // The wind comes from them to it.
      scent = -(wind.x * dx + wind.z * dz);
    return (
      n.flight *
      clamp(0.34 + 0.76 * t.loud, 0.5, 4) *
      (1 + n.nose * scent) *
      (1 - 0.34 * (t.hidden ?? 0)) *
      (g.wary > 0 ? 1.25 : 1) *
      (m.doing === "feed" || m.doing === "alert"
        ? 0.86
        : m.doing === "lie"
          ? 0.8
          : 1) *
      (0.86 + 0.18 * ahead) *
      (1 - 0.15 * this.night)
    );
  }
  // Looks about it: what is near, and what it does about that.
  private mind(g: Group, n: Nature, m: Animal, threats: Threat[]) {
    if (m.doing === "gone") {
      // Safe below. Up again once nobody is about.
      if (
        m.time <= 0 &&
        threats.every(
          (t) => apart(t, g.home) > n.flight * 2.2 * (0.4 + t.loud * 0.6),
        )
      ) {
        m.doing = "look";
        m.time = 3 + this.rand() * 5;
        m.calm = 0;
        m.speed = 0;
      }
      return;
    }
    // Hurt, it has only one thing on its mind.
    if (m.hurt) return;
    let worst = 0,
      by: Threat | undefined;
    for (const t of threats) {
      const d = apart(t, m.pos);
      if (d > 160) continue;
      const w = this.limit(g, n, m, t) / Math.max(0.5, d);
      if (w > worst) {
        worst = w;
        by = t;
      }
    }
    if (!by) return;
    const d = apart(by, m.pos);
    if (m.doing === "flee") {
      m.fright = { x: by.x, z: by.z };
      return;
    }
    // Come a third closer while it watched, that is as good as coming at it.
    const pressed = m.doing === "alert" && d < m.noticed * 0.66 && worst > 0.72;
    if (worst > 1 || pressed) this.scare(g, by, m);
    else if (worst > (m.calm < 14 ? 0.8 : 0.55)) {
      if (m.doing !== "alert") {
        if (g.tribe === "boar" && !g.voice) this.cry(g, "grunt", m, 9);
        m.noticed = d;
        m.time = 3.5 + this.rand() * 4;
        m.doing = "alert";
        m.want = 0;
      }
      m.fright = { x: by.x, z: by.z };
    }
  }
  // Sends a group off. The alarm runs through it from the one that gave it.
  scare(g: Group, from: { x: number; z: number }, first?: Animal) {
    const n = natures[g.tribe],
      still = g.members.filter(
        (m) =>
          m.doing !== "flee" &&
          m.doing !== "gone" &&
          m.doing !== "down" &&
          !m.hurt,
      );
    if (!still.length) return;
    if (!g.voice)
      this.cry(
        g,
        (
          { deer: "bark", boar: "grunt", fox: "yap", rabbit: "thump" } as const
        )[g.tribe],
        first && still.includes(first) ? first : still[0],
        7,
      );
    const x = still.reduce((s, m) => s + m.pos.x, 0) / still.length,
      z = still.reduce((s, m) => s + m.pos.z, 0) / still.length;
    g.away = Math.atan2(x - from.x, z - from.z);
    // Away, and to cover, if there is any that way.
    if (g.tribe !== "rabbit") {
      let best = -1;
      const base = g.away;
      for (const turn of [0, 0.4, -0.4, 0.8, -0.8]) {
        const a = base + turn,
          px = x + Math.sin(a) * 45,
          pz = z + Math.cos(a) * 45,
          score =
            (this.land.open(px, pz, 1) ? 0.6 : 0) +
            this.land.forest(px, pz) * 0.7 -
            Math.abs(turn) * 0.3;
        if (score > best) {
          best = score;
          g.away = a;
        }
      }
    }
    for (const m of still) {
      m.doing = "flee";
      m.time = 2.5 + this.rand() * 1.5;
      m.fright = { x: from.x, z: from.z };
      m.aim = undefined;
      m.delay =
        (first ? Math.min(0.9, apart(first.pos, m.pos) * 0.045) : 0) +
        this.rand() * 0.18 +
        // A boar stands and faces it a moment.
        (m === first &&
        g.tribe === "boar" &&
        apart(from, m.pos) > n.flight * 0.45
          ? 1 + this.rand()
          : 0);
      m.think = Math.min(m.think, m.delay);
    }
  }
  private cry(g: Group, kind: Cry["kind"], m: Animal, wait: number) {
    g.voice = wait;
    if (this.cries.length < 8) this.cries.push({ kind, at: { ...m.pos } });
  }
  // A sudden noise at a place: an arrow in the turf, or worse. Those within
  // reach of it go, and those a little further off look up.
  startle(at: { x: number; z: number }, reach: number) {
    for (const g of this.groups) {
      const near = g.members
        .filter((m) => m.doing !== "down" && m.doing !== "gone")
        .sort((a, b) => apart(a.pos, at) - apart(b.pos, at))[0];
      if (!near) continue;
      const d = apart(near.pos, at);
      if (d < reach) this.scare(g, at, near);
      else if (d < reach * 2.5)
        for (const m of g.members)
          if (["feed", "look", "walk", "lie"].includes(m.doing)) {
            m.doing = "alert";
            m.time = 3 + this.rand() * 3;
            m.noticed = apart(m.pos, at);
            m.fright = { x: at.x, z: at.z };
            m.want = 0;
          }
    }
  }
  groupOf = (m: Animal) => this.groups.find((g) => g.members.includes(m));
  // Hurts one, from somewhere. True if that brought it down. The rest are
  // off at once.
  strike(m: Animal, amount: number, from: { x: number; z: number }) {
    const g = this.groupOf(m);
    if (!g || m.doing === "down" || m.doing === "gone") return false;
    const whole = m.hp,
      first = !m.hurt;
    m.hp = Math.max(0, m.hp - amount);
    m.fright = { x: from.x, z: from.z };
    if (!m.hp) {
      this.fell(g, m);
      this.scare(g, from);
      return true;
    }
    m.hurt = Math.max(m.hurt, 0.01);
    if (first) {
      // How far it gets goes by how much was left in it.
      m.stay = 5 + 13 * (m.hp / Math.max(whole, 1));
      if (g.members.length > 1) {
        g.members.splice(g.members.indexOf(m), 1);
        this.groups.push({
          ...g,
          home: { ...g.home },
          members: [m],
          stray: true,
          voice: 0,
          time: 1e9,
        });
        this.scare(g, from);
      } else {
        g.time = 1e9;
      }
    } else m.stay = Math.min(m.stay, m.hurt + 3);
    const own = this.groupOf(m)!;
    own.away = Math.atan2(m.pos.x - from.x, m.pos.z - from.z);
    m.delay = 0;
    m.aim = undefined;
    m.think = 0;
    m.time = 3;
    if (
      g.tribe === "boar" &&
      this.quarry &&
      m.size > 0.75 &&
      m.charges < 2 &&
      apart(this.quarry, m.pos) < 38
    ) {
      m.doing = "charge";
      m.charges++;
      m.time = 6;
      own.voice = 0;
      this.cry(own, "squeal", m, 3);
    } else m.doing = "flee";
    return false;
  }
  // Down where it stands, and its kind keeps off for a while.
  private fell(g: Group, m: Animal) {
    m.hp = 0;
    m.doing = "down";
    m.time = 0;
    m.want = m.speed = m.turning = 0;
    m.look = 0;
    this.rested.push({
      tribe: g.tribe,
      x: m.pos.x,
      z: m.pos.z,
      until: this.clock + resting.seconds,
    });
    g.wary = 180;
  }
  // Takes one out of the country.
  remove(m: Animal) {
    const g = this.groupOf(m);
    if (g) g.members.splice(g.members.indexOf(m), 1);
  }
  private act(g: Group, n: Nature, m: Animal, dt: number) {
    m.time -= dt;
    m.calm += dt;
    if (m.hurt) m.hurt += dt;
    let look = 0;
    if ((m.doing === "alert" || m.doing === "flee") && m.fright)
      look = wrap(
        Math.atan2(m.fright.x - m.pos.x, m.fright.z - m.pos.z) - m.yaw,
      );
    switch (m.doing) {
      case "flee":
        m.calm = 0;
        if (m.delay > 0) {
          m.delay -= dt;
          m.want = 0;
          if (m.delay > 0) break;
        }
        look = 0;
        if (m.hurt) {
          // It tires, and at last lies down.
          const left = 1 - m.hurt / m.stay;
          m.want = left > 0 ? n.trot * 0.5 + (n.run - n.trot * 0.5) * left ** 0.6 : 0;
          if (left <= 0 && m.speed < 0.4) {
            m.doing = "lie";
            m.time = 3 + this.rand() * 3;
          }
          break;
        }
        if (g.tribe === "rabbit") {
          // To its hole, unless that lies toward what it runs from.
          if (apart(m.pos, g.home) < 0.8) {
            m.doing = "gone";
            m.time = 9 + this.rand() * 22;
            m.want = m.speed = 0;
            return;
          }
        }
        {
          const far = m.fright ? apart(m.fright, m.pos) : 99;
          m.want = far > n.flight * n.clear * 0.7 ? n.trot : n.run;
          if (m.time <= 0 && far > n.flight * n.clear) {
            // Clear of it. It stops and turns to look back.
            m.doing = "alert";
            m.time = 4 + this.rand() * 4;
            m.noticed = far;
            m.want = 0;
            if (g.members.every((o) => o.doing !== "flee")) this.gather(g);
          }
        }
        break;
      case "alert":
        m.want = 0;
        // Broadside on is as far as a neck turns: it turns to face the rest.
        if (Math.abs(look) > 1.5 && m.speed < 0.3)
          m.yaw = wrap(m.yaw + clamp(look, -1, 1) * dt * 1.4);
        if (m.time <= 0) {
          m.calm = 0;
          if (apart(m.pos, g.home) > g.home.radius * 1.3) this.walk(g, m);
          else this.rest(g, m);
        }
        break;
      case "walk":
        if (
          !m.aim ||
          m.time <= 0 ||
          apart(m.aim, m.pos) < 0.5 + m.speed * 0.3
        ) {
          m.aim = undefined;
          this.rest(g, m);
        } else {
          const far = apart(m.aim, m.pos);
          // A fox trots wherever it goes.
          m.want =
            g.tribe === "fox" && far > 5
              ? n.trot
              : far > 26
                ? n.trot
                : n.walk * (0.85 + m.seed * 0.3);
        }
        break;
      case "feed": {
        // A step or two between mouthfuls.
        const beat = (m.time * 0.23 + m.seed) % 1;
        m.want = beat < 0.22 ? n.walk * 0.42 : 0;
        if (m.time <= 0) this.rest(g, m);
        break;
      }
      case "look":
        m.want = 0;
        look = Math.sin(m.time * 0.9 + m.seed * 20) * 1.1;
        if (m.time <= 0) this.rest(g, m);
        break;
      case "charge": {
        const to = this.quarry;
        m.want = n.run * 1.08;
        look = 0;
        // Past them, or lost them: off, for all it is worth.
        if (!to || m.time <= 0 || apart(to, m.pos) > 50) this.shy(g, m);
        break;
      }
      case "lie":
        m.want = 0;
        if (m.hurt) {
          if (m.time <= 0) this.fell(g, m);
          break;
        }
        look = Math.sin(m.time * 0.21 + m.seed * 20) * 0.7;
        if (m.time <= 0) {
          m.doing = "look";
          m.time = 3 + this.rand() * 3;
        }
    }
    m.look += (clamp(look, -1.75, 1.75) - m.look) * Math.min(1, dt * 5);
  }
  // A boar breaks off, away from whoever it went for.
  shy(g: Group | undefined, m: Animal) {
    g ??= this.groupOf(m);
    if (!g) return;
    m.doing = "flee";
    m.time = 3;
    m.delay = 0;
    if (this.quarry) {
      m.fright = { x: this.quarry.x, z: this.quarry.z };
      g.away = m.yaw;
    }
  }
  // Where they fetched up becomes their range.
  private gather(g: Group) {
    if (g.tribe === "rabbit" || g.stray || !g.members.length) return;
    const n = g.members.length;
    g.home = {
      x: g.members.reduce((s, m) => s + m.pos.x, 0) / n,
      z: g.members.reduce((s, m) => s + m.pos.z, 0) / n,
      radius: g.home.radius,
    };
    g.time = 25 + this.rand() * 40;
  }
  // What it turns to next when nothing troubles it.
  private rest(g: Group, m: Animal) {
    const r = this.rand();
    if (
      g.tribe !== "rabbit" &&
      g.tribe !== "fox" &&
      m.kind !== "stag" &&
      r < (this.night > 0.6 ? 0.55 : this.dusk > 0.4 ? 0 : 0.07)
    ) {
      m.doing = "lie";
      m.time = 40 + this.rand() * 80;
    } else if (r < 0.5) {
      m.doing = "feed";
      m.time = 5 + this.rand() * (g.tribe === "fox" ? 4 : 11);
    } else if (r < 0.74) {
      m.doing = "look";
      m.time = 1.6 + this.rand() * 3;
    } else this.walk(g, m);
    if (m.doing === "walk" && !m.aim) {
      m.doing = "feed";
      m.time = 4;
    }
    m.heading = m.yaw + (this.rand() - 0.5) * 1.6;
  }
  // Picks its way: as near the way it wants to go as there is room to.
  private steer(g: Group, n: Nature, m: Animal) {
    if (m.doing === "lie" || m.doing === "gone" || m.doing === "alert") return;
    let want = m.heading;
    if (m.doing === "charge") {
      const to = this.quarry;
      // Once it is almost there it cannot turn: a step aside is enough.
      if (to && apart(to, m.pos) > 4.5)
        want = Math.atan2(to.x - m.pos.x, to.z - m.pos.z);
      else want = m.yaw;
    } else if (m.doing === "flee") {
      const f = m.fright ?? g.home,
        own = Math.atan2(m.pos.x - f.x, m.pos.z - f.z);
      want = g.away + wrap(own - g.away) * 0.45;
      if (g.tribe === "rabbit" && !m.hurt) {
        const home = Math.atan2(g.home.x - m.pos.x, g.home.z - m.pos.z),
          near = apart(m.pos, g.home),
          bold = Math.cos(home - own) > -0.35 || near < apart(f, m.pos) * 0.6;
        // Jinking from side to side.
        want =
          (bold ? home : own) +
          (near > 3 ? 0.55 : 0) * Math.sin(m.time * 5.2 + m.seed * 9);
      }
    } else if (m.aim) want = Math.atan2(m.aim.x - m.pos.x, m.aim.z - m.pos.z);
    const look = 0.7 + m.speed * 0.45,
      room = n.body * m.size;
    let best = want,
      least = Infinity;
    for (const turn of [
      0, 0.35, -0.35, 0.7, -0.7, 1.15, -1.15, 1.8, -1.8, 2.6, -2.6,
    ]) {
      const a = want + turn,
        s = Math.sin(a),
        c = Math.cos(a);
      let cost = Math.abs(turn) + Math.abs(wrap(a - m.yaw)) * 0.12;
      if (cost >= least) continue;
      for (const k of [0.45, 1, 1.9])
        if (
          !this.land.open(m.pos.x + s * look * k, m.pos.z + c * look * k, room)
        )
          cost += k < 1 ? 9 : 5 / k;
      // Round its fellows.
      for (const o of g.members) {
        if (o === m || o.doing === "gone" || o.doing === "down") continue;
        const dx = o.pos.x - m.pos.x,
          dz = o.pos.z - m.pos.z,
          d = Math.hypot(dx, dz);
        if (d < n.room * 1.2 && dx * s + dz * c > d * 0.6) cost += 0.8;
      }
      if (cost < least) {
        least = cost;
        best = a;
      }
      if (cost < 0.05) break;
    }
    // Shut in on every side, it stays where it is.
    if (least > 9 && m.doing !== "flee") {
      m.aim = undefined;
      m.want = 0;
      if (m.doing === "walk") this.rest(g, m);
    }
    m.heading = best;
  }
  private move(n: Nature, m: Animal, dt: number) {
    if (m.doing === "gone") return;
    const running = m.doing === "flee" || m.doing === "charge",
      hurry = running ? n.quick : 2.2,
      off = wrap(m.heading - m.yaw),
      // It turns before it goes, and slows for a sharp bend.
      free =
        running
          ? 1 - 0.55 * Math.min(1, Math.abs(off) / 1.6)
          : Math.max(0, 1 - Math.abs(off) / 1.1);
    const aim = m.want * free;
    m.speed += clamp(aim - m.speed, -hurry * 1.4 * dt, hurry * dt);
    let turn = 0;
    if (m.want > 0) {
      const most = n.nimble * (0.55 + 0.45 * Math.min(1, m.speed / n.trot));
      turn = clamp(off * 5, -most, most);
      m.yaw = wrap(m.yaw + clamp(turn * dt, -Math.abs(off), Math.abs(off)));
    }
    m.turning += (turn - m.turning) * Math.min(1, dt * 8);
    if (m.speed < 0.01) return;
    const d = m.speed * dt,
      x = m.pos.x + Math.sin(m.yaw) * d,
      z = m.pos.z + Math.cos(m.yaw) * d;
    if (
      this.land.open(x, z, n.body * m.size * 0.7) ||
      !this.land.open(m.pos.x, m.pos.z, n.body * m.size * 0.7)
    ) {
      m.pos.x = x;
      m.pos.z = z;
    } else {
      m.speed *= Math.max(0, 1 - dt * 12);
      m.think = 0;
      return;
    }
    m.pos.y = this.land.ground(m.pos.x, m.pos.z);
    // It changes pace a little after it came up to it.
    const pace = m.speed / m.size ** 0.5,
      next = paceOf(m.kind, pace);
    if (
      next !== m.gait &&
      paceOf(m.kind, pace * 1.08) === paceOf(m.kind, pace * 0.92)
    )
      m.gait = next;
    m.phase = (m.phase + d / strideOf(m)) % 1;
  }
}
// Metres that a stride covers: shorter under its gait's own pace, as the feet
// then reach less far.
export const strideOf = (m: { kind: Kind; gait: GaitName; size: number }) =>
  gaitOf(m.kind, m.gait).stride * m.size;
