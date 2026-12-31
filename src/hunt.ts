import {
  Animals,
  natures,
  type Animal,
  type Doing,
  type Group,
  type Tribe,
  type WildLand,
} from "./animals";
import {
  beastBones,
  beastPose,
  beastRig,
  stillBeast,
  type Beast,
} from "./animalFigure";
import { release } from "./archery";
import { stirring } from "./birdCountry";
import type { Combat } from "./combat";
import type { Player, Point } from "./controller";
import { sky } from "./daylight";
import type { Threat } from "./birds";
import { fullNotice, ids, items, type Inventory } from "./inventory";
import { beyond, hash } from "./nature";
import { blowStrength, noteBlow } from "./ragdoll";
import { euler, multiply, rotate, type Quat, type Vec } from "./skeleton";
import { timed } from "./traversal";

// Hunting the wild animals (src/animals.ts) with what the player already
// carries: the bow above all, a blade for whoever can get that near.
//
// The country's animals live here, in the game's own time, so that an arrow
// and a deer are where they are at the same instant. Where an arrow goes in
// counts: behind the shoulder, the head or the neck brings one down where it
// stands and leaves the hide whole. Anywhere else it runs, and has to be
// followed by the tracks it leaves. What is brought down is taken with the
// collect key, and sold or cooked on Shop Row (src/shops.ts). No blood.

export const huntTuning = {
  // How near a fallen animal has to be to be taken, in metres.
  reach: 2,
  // An arrow in the turf sends off those within this, and is heard further.
  thud: 7,
  // What a blow with a blade does, against the arrow's.
  blade: 1.3,
  // A boar going for the player: how near it has to come, and what it does.
  butt: { reach: 1.15, damage: 24, guarded: 8 },
  // Seconds one brought down lies there, unseen, before it is gone.
  keep: 330,
  // Tracks: how many are kept, how long they last and how far apart they are
  // for one at its ease and for one that is hurt.
  signs: { most: 260, last: 260, hurt: 480, apart: 2.6, close: 1.7 },
};
const T = huntTuning;
// How much more or less than an arrow's own damage it does, by where.
export const zones = {
  heart: 2.4,
  head: 2.4,
  neck: 1.6,
  ribs: 1,
  haunch: 0.8,
  leg: 0.5,
};
export type Zone = keyof typeof zones;
const vital = (z: Zone) => z === "heart" || z === "head" || z === "neck";

// ---- Where they are struck ----
// Points on a body at rest, across, up and along it in metres, and how big
// it is about them.
type Frame = {
  chest: [Vec, Vec, number];
  heart: [Vec, number];
  neck: number;
  head: [Vec, number];
  leg: number;
};
const deer: Frame = {
  chest: [[0, 0.88, -0.54], [0, 0.87, 0.4], 0.215],
  heart: [[0, 0.8, 0.33], 0.16],
  neck: 0.1,
  head: [[0, 1.5, 0.9], 0.13],
  leg: 0.06,
};
const frames: Record<Beast, Frame> = {
  hind: deer,
  stag: deer,
  boar: {
    chest: [[0, 0.57, -0.42], [0, 0.58, 0.36], 0.28],
    heart: [[0, 0.5, 0.28], 0.19],
    neck: 0.2,
    head: [[0, 0.58, 0.78], 0.16],
    leg: 0.07,
  },
  fox: {
    chest: [[0, 0.33, -0.22], [0, 0.33, 0.2], 0.115],
    heart: [[0, 0.32, 0.16], 0.1],
    neck: 0.07,
    head: [[0, 0.46, 0.34], 0.09],
    leg: 0.04,
  },
  rabbit: {
    chest: [[0, 0.115, -0.1], [0, 0.115, 0.08], 0.11],
    heart: [[0, 0.115, 0.05], 0.1],
    neck: 0.05,
    head: [[0, 0.19, 0.14], 0.07],
    leg: 0.03,
  },
};
const bone = (name: string) => beastBones.indexOf(name);
const pose = stillBeast();
type Part = { a: Point; b: Point; r: number; zone: Zone };
// An animal's body in the world, as it is standing now.
export function bodyOf(m: Animal, land: Pick<WildLand, "ground">): Part[] {
  const rig = beastRig(m.kind),
    f = frames[m.kind];
  beastPose(m.kind, pose, {
    speed: m.speed / Math.sqrt(m.size),
    gait: m.gait,
    phase: m.phase,
    time: 0,
    graze: +(m.doing === "feed"),
    alert: +(m.doing === "alert" || m.doing === "look"),
    lie: +(m.doing === "lie"),
    look: m.look,
    turn: 0,
  });
  const at: { q: Quat; p: Vec }[] = [];
  rig.forEach((j, i) => {
    const q = euler(pose.x[i], pose.y[i], pose.z[i]);
    if (j.parent < 0) {
      at[i] = { q, p: [j.at[0], j.at[1] + pose.rise, j.at[2]] };
      return;
    }
    const up = at[j.parent],
      o = rotate(up.q, j.offset);
    at[i] = {
      q: multiply(up.q, q),
      p: [up.p[0] + o[0], up.p[1] + o[1], up.p[2] + o[2]],
    };
  });
  // Lying to the slope, as it is drawn.
  const s = Math.sin(m.yaw),
    c = Math.cos(m.yaw),
    l = 0.7 * m.size,
    pitch = Math.atan(
      (land.ground(m.pos.x + s * l, m.pos.z + c * l) -
        land.ground(m.pos.x - s * l, m.pos.z - c * l)) /
        (2 * l),
    ),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const world = (v: Vec): Point => {
    const y = (v[1] * cp + v[2] * sp) * m.size,
      z = (v[2] * cp - v[1] * sp) * m.size,
      x = v[0] * m.size;
    return {
      x: m.pos.x + x * c + z * s,
      y: m.pos.y + y,
      z: m.pos.z - x * s + z * c,
    };
  };
  const joint = (n: string) => world(at[bone(n)].p),
    on = (n: string, v: Vec) => {
      const i = bone(n),
        rest = rig[i].at,
        o = rotate(at[i].q, [v[0] - rest[0], v[1] - rest[1], v[2] - rest[2]]),
        p = at[i].p;
      return world([p[0] + o[0], p[1] + o[1], p[2] + o[2]]);
    };
  const heart = on("Fore", f.heart[0]),
    head = on("Head", f.head[0]),
    skull = joint("Head"),
    k = m.size;
  const parts: Part[] = [
    { a: heart, b: heart, r: f.heart[1] * k, zone: "heart" },
    { a: skull, b: head, r: f.head[1] * k, zone: "head" },
    { a: joint("Neck"), b: skull, r: f.neck * k, zone: "neck" },
    {
      a: on("Hind", f.chest[0]),
      b: on("Fore", f.chest[1]),
      r: f.chest[2] * k,
      zone: "ribs",
    },
  ];
  if (m.doing !== "lie")
    for (const side of ["L", "R"]) {
      for (const [a, b] of [
        ["Arm", "Cannon"],
        ["Cannon", "Hoof"],
        ["Thigh", "Gaskin"],
        ["Hock", "HindHoof"],
      ])
        parts.push({
          a: joint(a + side),
          b: joint(b + side),
          r: f.leg * k,
          zone: "leg",
        });
    }
  return parts;
}
// How far along a flight of `range` metres from `o` along `d` it first comes
// within `r` of the line from `a` to `b`, and how far along that line.
function meet(o: Point, d: Point, range: number, { a, b, r }: Part) {
  // The nearest the two lines come, then back to where it went in.
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
    w = { x: o.x - a.x, y: o.y - a.y, z: o.z - a.z },
    uu = u.x * u.x + u.y * u.y + u.z * u.z,
    ud = u.x * d.x + u.y * d.y + u.z * d.z,
    uw = u.x * w.x + u.y * w.y + u.z * w.z,
    dw = d.x * w.x + d.y * w.y + d.z * w.z,
    den = uu - ud * ud;
  let k = uu < 1e-9 || den < 1e-9 ? 0 : (uw - ud * dw) / den;
  k = Math.max(0, Math.min(1, k));
  const t = ud * k - dw,
    // At the flight's own end, if that comes first.
    far = Math.max(0, Math.min(range, t));
  if (far !== t && uu > 1e-9)
    k = Math.max(0, Math.min(1, (uw + far * ud) / uu));
  const gap = Math.hypot(
    o.x + d.x * far - a.x - u.x * k,
    o.y + d.y * far - a.y - u.y * k,
    o.z + d.z * far - a.z - u.z * k,
  );
  if (gap > r) return;
  return { t: Math.max(0, far - Math.sqrt(r * r - gap * gap)), k };
}

// ---- What is left of one ----
export type Tale = { arrows: number; hits: number; clean: boolean };
const name: Record<Beast, string> = {
  hind: "hind",
  stag: "stag",
  boar: "boar",
  fox: "fox",
  rabbit: "rabbit",
};
export const nameOf = (m: Pick<Animal, "kind" | "size">) =>
  m.size < 0.75 ? "young " + (m.kind === "hind" ? "deer" : m.kind) : name[m.kind];
// What one yields: the meat, the hide, whole if it was cleanly done, and a
// stag's antlers. The young ones are hardly worth it.
export function yields(kind: Beast, size: number, clean: boolean) {
  const out: { id: number; qty: number }[] = [],
    young = size < 0.75;
  const meat = { hind: 3, stag: 4, boar: 3, fox: 0, rabbit: 1 }[kind];
  if (meat) out.push({ id: ids.game, qty: young ? 1 : meat });
  if (young || kind === "rabbit") return out;
  out.push({ id: clean ? ids.pelt : ids.hide, qty: 1 });
  if (kind === "stag") out.push({ id: ids.antlers, qty: 1 });
  return out;
}

// ---- Tracks ----
export type Sign = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  tribe: Tribe;
  size: number;
  // The left foot's or the right's.
  side: number;
  hurt: boolean;
  // When it was made, and for how long it can be made out, in seconds.
  at: number;
  last: number;
};
const tribeName: Record<Tribe, string> = {
  deer: "Deer",
  boar: "Boar",
  fox: "Fox",
  rabbit: "Rabbit",
};
// Eight ways round from straight ahead, clockwise.
const arrows = "↑↗→↘↓↙←↖";
export const pointer = (turn: number) =>
  arrows[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8];

export class Hunt {
  readonly wild: Animals;
  readonly signs: Sign[] = [];
  readonly tales = new WeakMap<Animal, Tale>();
  // Where one was struck or taken up, for the drawing: a little dust.
  puffs: Point[] = [];
  // The picture tour has them take no notice.
  calm = false;
  clock = 0;
  private threats: Threat[] = [];
  private ticks = 0;
  private known = new WeakSet<Group>();
  private stepped = new WeakMap<Animal, { x: number; z: number; n: number }>();
  private dice = 1;
  constructor(
    readonly land: WildLand,
    // Whether a point is in view, so that none come or go before one's eyes.
    private seen: (p: Point) => boolean = () => false,
    seed = 1,
  ) {
    this.wild = new Animals(land, seed);
  }
  private rand = () => hash(this.dice++, 7, 8111);
  // How many there are goes by the graphics preset, but never so few that a
  // kind is missing from the hills.
  populate(share: number) {
    this.wild.populate(share && Math.max(share, 0.66));
  }
  // Out of the towns, where hunting is any use.
  afield = (p: { x: number; z: number }) => beyond(p.x, p.z) > 3;
  // How hard the player is to see: low, and in something tall enough.
  hidden(p: Player) {
    if (p.height > 1.4) return 0;
    const tall = this.land.growth?.(p.x, p.z) ?? 0,
      need = p.height < 0.8 ? 0.2 : 0.35;
    return Math.max(
      Math.min(1, tall / need) * (p.height < 0.8 ? 1 : 0.8),
      Math.min(0.7, this.land.forest(p.x, p.z)),
    );
  }

  // ---- Each tick ----
  step(p: Player, c: Combat, dt = 1 / 60) {
    this.ticks++;
    this.clock += dt;
    if (this.calm) this.threats = [];
    else if (this.ticks % 4 === 1 || !this.threats.length) {
      this.threats = stirring(p, c, false);
      this.threats[0].hidden = this.hidden(p);
    }
    const { hour, rain } = c.conditions,
      now = sky(hour, rain),
      dusk = (1 - Math.min(1, Math.abs(now.sun[1]) / 0.35)) * now.daylight;
    this.wild.quarry = c.horses?.mine || this.calm ? undefined : p;
    this.wild.step(dt, p, this.threats, { night: now.night, dusk }, this.seen);
    for (const cry of this.wild.cries.splice(0))
      c.cue("beast." + cry.kind, { ...cry.at, y: cry.at.y + 0.6 });
    for (const g of this.wild.groups) {
      if (!this.known.has(g)) {
        this.known.add(g);
        if (!g.stray && !this.calm) this.approach(g);
      }
      for (const m of [...g.members]) {
        if (m.doing === "down") this.lying(m, g, p, c);
        else {
          if (m.doing === "charge") this.charged(m, p, c);
          this.tread(m, g);
        }
      }
    }
    while (
      this.signs.length &&
      (this.signs.length > T.signs.most ||
        this.clock - this.signs[0].at > this.signs[0].last)
    )
      this.signs.shift();
  }
  // One that has come down since: said once, where it could be heard.
  private fallen = new WeakSet<Animal>();
  private lying(m: Animal, g: Group, p: Player, c: Combat) {
    if (!this.fallen.has(m)) {
      this.fallen.add(m);
      c.cue("beast.fall", m.pos);
      // It got away from where it was hit.
      if (g.stray || m.hurt)
        if (Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 160)
          c.notify("The " + nameOf(m) + " is down. Follow its tracks");
    }
    if (m.time > T.keep && !this.seen(m.pos)) this.wild.remove(m);
  }
  // A hurt boar reaches the player.
  private charged(m: Animal, p: Player, c: Combat) {
    const reach = T.butt.reach + 0.45 * m.size;
    if (
      Math.hypot(p.x - m.pos.x, p.z - m.pos.z) > reach ||
      Math.abs(p.y - m.pos.y) > 1.1 ||
      !p.health
    )
      return;
    this.wild.shy(undefined, m);
    // Out of its way in time.
    if (["Roll", "DiveRoll", "LandRoll"].includes(p.state)) return;
    const facing =
        (m.pos.x - p.x) * Math.sin(p.facing) +
          (m.pos.z - p.z) * Math.cos(p.facing) >
        0,
      guarded = c.guard > 0 && facing,
      damage = guarded ? T.butt.guarded : T.butt.damage;
    p.health = Math.max(0, p.health - damage);
    c.cue("hurt", p);
    noteBlow(p, {
      from: { x: m.pos.x, y: p.y + 0.5, z: m.pos.z },
      strength: blowStrength(damage),
      source: "melee",
      killed: false,
    });
    if (!guarded && !p.tr.grip && !p.tr.swim && !p.tr.ride) {
      p.vx += Math.sin(m.yaw) * 4.5;
      p.vz += Math.cos(m.yaw) * 4.5;
      if (!p.tr.action) timed(p, "HardLand", 22);
    }
    c.notify("The boar catches you  -" + damage + " HP");
  }

  // ---- Tracks ----
  private mark(
    m: Animal,
    g: Group,
    x: number,
    z: number,
    yaw: number,
    n: number,
    hurt = m.hurt > 0,
  ) {
    const y = this.land.ground(x, z),
      side = n % 2 ? 1 : -1,
      off = 0.1 * m.size * side;
    this.signs.push({
      x: x + Math.cos(yaw) * off,
      y,
      z: z - Math.sin(yaw) * off,
      yaw: yaw + (hurt ? (this.rand() - 0.5) * 0.5 : 0),
      tribe: g.tribe,
      size: m.size * (m.kind === "stag" ? 1.15 : 1),
      side,
      hurt,
      at: this.clock,
      last: hurt ? T.signs.hurt : T.signs.last,
    });
  }
  private tread(m: Animal, g: Group) {
    // Two of a herd are enough to follow it by.
    if (g.tribe === "rabbit" || (!m.hurt && g.members.indexOf(m) > 1)) return;
    const was = this.stepped.get(m);
    if (!was) {
      this.stepped.set(m, { x: m.pos.x, z: m.pos.z, n: 0 });
      return;
    }
    const gap = m.hurt ? T.signs.close : T.signs.apart;
    if (Math.hypot(m.pos.x - was.x, m.pos.z - was.z) < gap) return;
    this.mark(m, g, m.pos.x, m.pos.z, m.yaw, was.n);
    was.x = m.pos.x;
    was.z = m.pos.z;
    was.n++;
  }
  // The way a group came, before it was there to be seen: a line of tracks
  // winding in to it, older the further back.
  private approach(g: Group) {
    const m = g.members[0];
    if (!m || g.tribe === "rabbit") return;
    const made: Sign[] = [],
      from = this.signs.length;
    let { x, z } = g.home,
      a = this.rand() * Math.PI * 2;
    const bend = (this.rand() - 0.5) * 0.09;
    for (let n = 0; n < 34; n++) {
      a += bend + (this.rand() - 0.5) * 0.16;
      let ok = false;
      for (const turn of [0, 0.5, -0.5, 1, -1]) {
        const nx = x + Math.sin(a + turn) * T.signs.apart,
          nz = z + Math.cos(a + turn) * T.signs.apart;
        if (!this.land.open(nx, nz, 0.4)) continue;
        a += turn;
        x = nx;
        z = nz;
        ok = true;
        break;
      }
      if (!ok) break;
      // Going back along the way, so it faces the other.
      this.mark(m, g, x, z, a + Math.PI, n, false);
      const s = this.signs.pop()!;
      s.at = this.clock - 12 - n * 4.5;
      made.push(s);
    }
    this.signs.splice(from, 0, ...made);
    // The oldest first, as they are dropped from that end.
    this.signs.sort((p, q) => p.at + p.last - (q.at + q.last));
  }
  // The freshest track by the player's feet: what made it, how long since and
  // which way it was going.
  reading(p: Point) {
    let best: Sign | undefined;
    for (const s of this.signs)
      if (
        Math.hypot(s.x - p.x, s.z - p.z) < 3.4 &&
        (!best || +s.hurt > +best.hurt || (s.hurt === best.hurt && s.at > best.at))
      )
        best = s;
    if (!best) return;
    const age = this.clock - best.at;
    return {
      sign: best,
      text:
        tribeName[best.tribe] +
        " tracks, " +
        (best.hurt
          ? "deep and uneven"
          : age < 45
            ? "fresh"
            : age < 130
              ? "not long gone"
              : "old"),
    };
  }

  // ---- Being struck ----
  private near(o: Point, d: Point, range: number) {
    return this.wild.list.filter((m) => {
      if (m.doing === "gone" || m.doing === "down") return false;
      const dx = m.pos.x - o.x,
        dz = m.pos.z - o.z,
        along = Math.max(0, Math.min(range, dx * d.x + dz * d.z)),
        off = Math.hypot(dx - d.x * along, dz - d.z * along);
      // Shooting steeply down, the flat distance is short of the true one.
      return off < 2.2 + Math.abs(d.y) * range;
    });
  }
  // The first animal a flight of `range` metres meets, how far along, and
  // where on it. An arrow that goes in by the ribs counts for what it gets
  // to.
  meets(o: Point, d: Point, range: number) {
    let best: { m: Animal; t: number; zone: Zone } | undefined;
    for (const m of this.near(o, d, range)) {
      let first: { t: number; zone: Zone } | undefined;
      const parts = bodyOf(m, this.land);
      for (const part of parts) {
        const hit = meet(o, d, range, part);
        if (hit && (!first || hit.t < first.t))
          first = {
            t: hit.t,
            zone:
              part.zone === "ribs" && hit.k < 0.28 ? "haunch" : part.zone,
          };
      }
      if (!first || (best && first.t > best.t)) continue;
      if (first.zone === "ribs" || first.zone === "neck") {
        const deep = meet(o, d, first.t + 0.42 * m.size, parts[0]);
        if (deep) first.zone = "heart";
      }
      best = { m, ...first };
    }
    return best;
  }
  // How far off the animal is that a flight along `d` is held over: a little
  // way under the middle of the view, as one aims high for the drop. The bow
  // is to one side of the eye, and the two lines are made to meet there.
  over(o: Point, d: Point, range: number) {
    const flat = Math.hypot(d.x, d.z) || 1;
    let best: number | undefined,
      least = Infinity;
    for (const m of this.near(o, d, range)) {
      const dx = m.pos.x - o.x,
        dz = m.pos.z - o.z,
        far = (dx * d.x + dz * d.z) / flat,
        off = Math.abs(dx * d.z - dz * d.x) / flat,
        up = m.pos.y + 0.7 * m.size * bulk[m.kind] - o.y;
      if (far < 3 || far / flat > range || off > 1.4) continue;
      // Held over it by no more than an arrow would drop, and a bit.
      const above = (d.y / flat) * far - up;
      if (above < -0.6 || above > 0.8 + far * far * 0.0045 || off > least)
        continue;
      least = off;
      best = far / flat;
    }
    return best;
  }
  // One is hit: by an arrow or a blade in some place, or a blast.
  hit(
    c: Combat,
    m: Animal,
    amount: number,
    by: "arrow" | "blade" | "blast",
    zone: Zone,
    from: Point,
  ) {
    const tale = this.tales.get(m) ?? { arrows: 0, hits: 0, clean: true };
    this.tales.set(m, tale);
    if (by === "arrow") tale.arrows++;
    const first = !tale.hits++,
      down = this.wild.strike(m, Math.round(amount * zones[zone]), from);
    tale.clean = first && down && by !== "blast" && vital(zone);
    c.hit = 8;
    this.puffs.push({
      x: m.pos.x,
      y: m.pos.y + (zone === "head" ? 1.4 : 0.8) * m.size * bulk[m.kind],
      z: m.pos.z,
    });
    if (down) {
      this.fallen.add(m);
      c.cue("beast.fall", m.pos);
      c.notify(
        tale.clean
          ? "Clean shot. The " + nameOf(m) + " is down"
          : "The " + nameOf(m) + " is down",
      );
    } else if (first)
      c.notify(
        m.doing === "charge"
          ? "The boar is coming for you! Roll with F"
          : "Hit, but it runs. Crouch with C to see its tracks",
      );
    return down;
  }
  // A blow of a blade or a fist at whatever is in front.
  swing(
    c: Combat,
    p: Player,
    yaw: number,
    range: number,
    amount: number,
    arc: number,
    once?: Set<unknown>,
  ) {
    let struck = false;
    for (const m of this.wild.list) {
      if (m.doing === "gone" || m.doing === "down" || once?.has(m)) continue;
      const dx = m.pos.x - p.x,
        dz = m.pos.z - p.z,
        d = Math.hypot(dx, dz),
        body = 0.6 * m.size * bulk[m.kind];
      if (d - body > range || Math.abs(m.pos.y - p.y) > 1.5) continue;
      if (d > body + 0.3 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < arc)
        continue;
      once?.add(m);
      const unaware = m.doing !== "flee" && m.doing !== "charge" && !m.hurt;
      c.cue("hit", m.pos);
      this.hit(
        c,
        m,
        amount * T.blade,
        "blade",
        unaware ? "heart" : "ribs",
        p,
      );
      struck = true;
    }
    return struck;
  }
  blast(c: Combat, at: Point, radius: number, power: number) {
    for (const m of this.wild.list) {
      if (m.doing === "gone" || m.doing === "down") continue;
      const d = Math.hypot(
        m.pos.x - at.x,
        m.pos.y + 0.5 * m.size - at.y,
        m.pos.z - at.z,
      );
      if (d < radius + 0.4)
        this.hit(
          c,
          m,
          Math.max(20, power * 1.4 * (1 - d / (radius + 0.4))),
          "blast",
          "ribs",
          at,
        );
    }
  }
  // An arrow comes down where there was nothing to hit.
  thud(at: Point) {
    this.wild.startle(at, T.thud);
  }

  // ---- Taking one up ----
  // One brought down within reach.
  fell(p: Point) {
    let best: Animal | undefined,
      least = T.reach;
    for (const m of this.wild.list) {
      if (m.doing !== "down") continue;
      const d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z);
      if (d < least && Math.abs(m.pos.y - p.y) < 1.4) {
        best = m;
        least = d;
      }
    }
    return best;
  }
  // Whether there is room for any of it.
  private full(m: Animal, pack: Inventory) {
    const all = yields(m.kind, m.size, !!this.tales.get(m)?.clean);
    return all.every((s) => !pack.room(s.id)) ? all[0].id : undefined;
  }
  prompt(p: Player, c: Combat) {
    if (c.pluck || p.tr.action || !p.grounded) return "";
    const m = this.fell(p);
    if (!m) return "";
    const no = this.full(m, c.pack);
    return no === undefined
      ? "G  Take the " + nameOf(m)
      : fullNotice(no) + ". Sell some on Shop Row";
  }
  canTake(p: Point, c: Combat) {
    const m = this.fell(p);
    return m && this.full(m, c.pack) === undefined ? m : undefined;
  }
  // Into the pack, what there is room for, with whatever arrows it had in it.
  take(m: Animal, c: Combat) {
    const tale = this.tales.get(m) ?? { arrows: 0, hits: 1, clean: false },
      said: string[] = [];
    for (const s of yields(m.kind, m.size, tale.clean)) {
      const qty = Math.min(s.qty, c.pack.room(s.id));
      if (!qty || !c.pack.give(s.id, qty)) continue;
      c.events.push({ type: "collect", id: s.id, qty });
      said.push("+" + qty + " " + items[s.id].name);
    }
    if (tale.arrows) {
      c.pack.give(ids.arrows, tale.arrows);
      said.push("+" + tale.arrows + " Arrow" + (tale.arrows > 1 ? "s" : ""));
    }
    const g = this.wild.groupOf(m);
    if (g)
      c.events.push({
        type: "hunt",
        tribe: g.tribe,
        kind: m.kind,
        clean: tale.clean,
      });
    this.puffs.push({ ...m.pos });
    this.wild.remove(m);
    c.cue("collect", m.pos);
    c.notify(said.join("  /  "));
  }

  // ---- What a hunter can tell ----
  // The animal nearest the middle of the view, how far off and what it is
  // about.
  sighted(eye: Point, yaw: number, pitch: number) {
    let best: { m: Animal; d: number } | undefined,
      least = Infinity;
    const f = {
      x: Math.sin(yaw) * Math.cos(pitch),
      y: -Math.sin(pitch),
      z: Math.cos(yaw) * Math.cos(pitch),
    };
    for (const m of this.wild.list) {
      if (m.doing === "gone" || m.doing === "down") continue;
      const dx = m.pos.x - eye.x,
        dy = m.pos.y + 0.7 * m.size * bulk[m.kind] - eye.y,
        dz = m.pos.z - eye.z,
        d = Math.hypot(dx, dy, dz);
      if (d > 90 || d < 1) continue;
      const cos = (dx * f.x + dy * f.y + dz * f.z) / d,
        off = Math.acos(Math.min(1, cos)) - 0.6 / d;
      if (off < 0.045 && off < least) {
        least = off;
        best = { m, d };
      }
    }
    return best;
  }
  // The lines of the stalking panel, or nothing when it is no use: out in
  // the country, bent low or with the bow in hand.
  panel(p: Player, c: Combat, eye: Point, yaw: number, pitch: number) {
    const low = p.height < 1.4,
      bow = c.weapon.mode === "arrow" && (c.armed || c.aiming || c.pulling);
    if (!this.afield(p) || c.horses?.mine || !(low || bow)) return "";
    const w = this.land.wind(),
      ahead = w.x * Math.sin(yaw) + w.z * Math.cos(yaw),
      [me] = this.threats.length ? this.threats : stirring(p, c, false),
      lines = [
        "Wind " +
          pointer(Math.atan2(w.x, w.z) - yaw) +
          (ahead > 0.45
            ? "  at your back"
            : ahead < -0.45
              ? "  in your face"
              : "  across you"),
        (me.loud < 0.5
          ? "Hardly a sound"
          : me.loud < 0.85
            ? "Quiet"
            : me.loud < 1.3
              ? "Heard some way off"
              : "Heard far off") + (this.hidden(p) > 0.5 ? ", well hidden" : ""),
      ];
    const at = this.sighted(eye, yaw, pitch);
    if (at) {
      const { m, d } = at,
        name = nameOf(m);
      lines.push(
        name[0].toUpperCase() +
          name.slice(1) +
          ", " +
          Math.round(d) +
          " m, " +
          about[m.doing](m),
      );
    }
    const read = low && this.reading(p);
    if (read) lines.push(read.text + " " + pointer(read.sign.yaw - yaw));
    return lines.join("\n");
  }
  // How far under where the bow is pointed an arrow drawn this far will be by
  // each distance, in radians: the pins on the sight. The eye is a little
  // way behind the bow (src/camera.ts).
  pins(draw: number) {
    const { k, speed } = release(draw);
    if (k < 0.35) return [];
    return [20, 30, 40].map((d) => ({
      d,
      angle: Math.atan((9.81 * d * d) / (2 * speed * speed) / (d + 2.45)),
    }));
  }
  // Puts a group by itself at a place, at something, for the picture tour.
  show = (
    tribe: Tribe,
    at: { x: number; z: number },
    doing: Doing,
    yaw?: number,
  ) => {
    this.wild.groups = [];
    this.calm = doing !== "flee";
    const g = this.wild.settle(tribe, {
      ...at,
      radius: tribe === "deer" ? 5 : 2.5,
    });
    if (doing === "down") {
      g.members.splice(1);
      Object.assign(g.members[0].pos, at, { y: this.land.ground(at.x, at.z) });
    }
    for (const m of g.members) {
      if (yaw !== undefined) m.yaw = m.heading = yaw;
      m.doing = doing;
      m.time = doing === "down" ? 0 : 30;
    }
    if (this.calm) return;
    for (const m of g.members) m.doing = "look";
    this.wild.scare(g, { x: at.x - 9, z: at.z - 3 });
  };
}
// How big each is against a deer.
const bulk: Record<Beast, number> = {
  hind: 1,
  stag: 1,
  boar: 0.75,
  fox: 0.42,
  rabbit: 0.2,
};
const about: Record<Doing, (m: Animal) => string> = {
  feed: () => "feeding",
  look: () => "looking about",
  walk: () => "moving on",
  alert: () => "it has noticed you",
  flee: (m) => (m.hurt ? "hurt and tiring" : "running"),
  lie: (m) => (m.hurt ? "failing" : "lying down"),
  gone: () => "gone",
  charge: () => "coming for you",
  down: () => "down",
};
export const kinds = Object.keys(natures) as Tribe[];
