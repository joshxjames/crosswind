import { seatsIn, type TreePerch } from "./birdCountry";
import {
  species,
  type Bird,
  type Perch,
  type Threat,
  type WoodKind,
} from "./birds";
import {
  beyond,
  river,
  riverDistance,
  slight,
  treesAbout,
  trunkAt,
  woodAt,
  landAt,
  type Tree,
} from "./nature";
import { onWay, type Stem } from "./squirrels";
import { sheer, terrainAt } from "./terrain";
import { random } from "./treeModels";

// The birds of the woods: a party of tits working through the twigs, a robin
// on a low branch or the ground, a jay that is off long before anyone gets to
// it, a woodpecker hammering on a stem, and after dark an owl. They go from
// perch to perch by ones and twos, straight between the trees, where the
// flocks of src/birds.ts wheel over the fields. Pure arithmetic, so it can be
// tested; src/birdVisuals.ts draws them with the rest.

type Seat = Perch & {
  // What sort of place: a twig or bough, the ground, or the side of a stem,
  // and there which way the stem is from the bird.
  on: "twig" | "ground" | "stem";
  yaw?: number;
};
export type Loner = {
  kind: WoodKind;
  bird: Bird;
  seat: Seat;
  // On its way: from where, how far along, and how long it takes.
  from?: { x: number; y: number; z: number };
  t: number;
  time: number;
  dip: number;
  party: number;
};
export type WoodLand = {
  perches: (t: Tree) => TreePerch[];
  stem: (t: Tree) => Stem | undefined;
  lean?: (x: number, z: number) => { x: number; z: number };
  sees: (x: number, y: number, z: number) => boolean;
};
const lost = 62;
const turn = (from: number, to: number, most: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, d));
};
export class WoodBirds {
  list: Loner[] = [];
  private roll = random(271);
  private wait = 0;
  private parties = 0;
  constructor(readonly land: WoodLand) {}
  // Somewhere to sit for a kind, about a place.
  private seat(
    kind: WoodKind,
    x: number,
    z: number,
    reach: number,
    least = 0,
  ): Seat | undefined {
    const r = this.roll;
    const ground =
      kind === "robin" ? 0.45 : kind === "jay" ? 0.3 : kind === "tit" ? 0.1 : 0;
    if (r() < ground)
      for (let i = 0; i < 5; i++) {
        const a = r() * 6.283,
          d = least + (reach - least) * r(),
          px = x + Math.sin(a) * d,
          pz = z + Math.cos(a) * d,
          y = terrainAt(px, pz);
        if (y === -Infinity || !this.good(px, pz)) continue;
        return { on: "ground", x: px, y, z: pz, sway: 0 };
      }
    const trees: Tree[] = [];
    treesAbout(x, z, reach, (t) => {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d >= least && d < reach) trees.push(t);
    });
    for (let i = 0; i < 7 && trees.length; i++) {
      const t = trees[Math.floor(r() * trees.length)];
      if (slight(t.kind)) {
        // Twigs near the eye's own height, where small birds like to be.
        if (kind === "woodpecker" || kind === "owl" || t.kind === "bush") continue;
        const seats = seatsIn(t, this.land.perches(t));
        if (!seats.length) continue;
        return { on: "twig", ...seats[Math.floor(r() * seats.length)] };
      }
      const stem = this.land.stem(t);
      if (!stem) continue;
      if (kind === "woodpecker") {
        const s = 2.2 + 5 * r() ** 1.4,
          at = onWay(stem.ways[0], Math.min(s, stem.ways[0].total * 0.8)),
          a = r() * 6.283;
        return {
          on: "stem",
          x: at.at[0] + Math.sin(a) * at.r,
          y: at.at[1],
          z: at.at[2] + Math.cos(a) * at.r,
          sway: 0,
          yaw: a + Math.PI,
        };
      }
      if (stem.ways.length < 2) continue;
      // Low boughs more than high ones, and an owl close in to the stem.
      const b = 1 + Math.floor((stem.ways.length - 1) * r() ** 1.7),
        w = stem.ways[b],
        s = w.total * (kind === "owl" ? 0.25 + 0.15 * r() : 0.3 + 0.6 * r()),
        at = onWay(w, s);
      if (Math.abs(at.way[1]) > 0.8) continue;
      return {
        on: "twig",
        x: at.at[0],
        y: at.at[1] + at.r * 0.95,
        z: at.at[2],
        sway: 0,
        yaw: Math.atan2(at.way[2], -at.way[0]) + (r() < 0.5 ? Math.PI : 0),
      };
    }
  }
  private good(x: number, z: number) {
    return (
      beyond(x, z) > 4 &&
      !sheer(x, z) &&
      riverDistance(x, z) > river.half + 1 &&
      !trunkAt(x, z, 0.15)
    );
  }
  private clear(a: Seat, b: Seat) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = 1.2; s < d - 1.2; s += 0.9)
      if (trunkAt(a.x + ((b.x - a.x) * s) / d, a.z + ((b.z - a.z) * s) / d, 0.12))
        return false;
    return true;
  }
  private add(kind: WoodKind, seat: Seat, party: number) {
    const r = this.roll,
      yaw = seat.yaw ?? r() * 6.283;
    this.list.push({
      kind,
      seat,
      t: 0,
      time: 1,
      dip: 0,
      party,
      bird: {
        pos: { x: seat.x, y: seat.y, z: seat.z },
        v: { x: 0, y: 0, z: 0 },
        yaw,
        pitch: 0,
        roll: 0,
        doing: "stand",
        time: 0.5 + 3 * r(),
        leave: 0,
        beat: r(),
        effort: 0,
        fold: 1,
        neck: 0,
        step: 0,
        aim: yaw,
        size: 0.95 + 0.12 * r(),
        seed: r(),
      },
    });
  }
  step(
    seconds: number,
    eye: { x: number; y: number; z: number },
    threats: Threat[],
    sky: { night: number; rain: number },
    share: number,
  ) {
    const dt = Math.min(0.05, seconds),
      dark = sky.night > 0.62;
    const out = (l: Loner) =>
      share <= 0 || (l.kind === "owl") !== dark;
    this.list = this.list.filter((l) => {
      const { x, y, z } = l.bird.pos,
        d = Math.hypot(x - eye.x, z - eye.z);
      if (d > lost * 2) return false;
      return !((d > lost || out(l)) && !this.land.sees(x, y, z));
    });
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.5;
      this.come(eye, share, dark, !this.list.length);
    }
    if (dt <= 0) return;
    for (const l of this.list) this.one(l, dt, threats, sky);
  }
  // One party at a time, out of sight unless a place has only just been come
  // to.
  private come(
    eye: { x: number; z: number },
    share: number,
    dark: boolean,
    fresh: boolean,
  ) {
    if (share <= 0) return;
    const want: [WoodKind, number][] = dark
      ? [["owl", share > 0.8 ? 2 : 1]]
      : [
          ["tit", 1],
          ["robin", share > 0.6 ? 2 : 1],
          ["woodpecker", 1],
          ["jay", share > 0.4 ? 1 : 0],
          ["tit", share > 0.9 ? 2 : 1],
        ];
    for (const [kind, n] of want) {
      const there = new Set(
        this.list.filter((l) => l.kind === kind).map((l) => l.party),
      ).size;
      if (there >= n) continue;
      for (let i = 0; i < 5; i++) {
        const a = this.roll() * 6.283,
          d = 9 + 30 * this.roll(),
          x = eye.x + Math.sin(a) * d,
          z = eye.z + Math.cos(a) * d,
          y = terrainAt(x, z);
        if (y === -Infinity || beyond(x, z) < 6) continue;
        if (!fresh && d < 32 && this.land.sees(x, y + 3, z)) continue;
        if (woodAt(x, z, landAt(x, z, y, 0.1).forest) < 0.15) continue;
        const party = ++this.parties,
          [least, most] = species[kind].flock,
          size = least + Math.floor(this.roll() * (most - least + 1));
        let first: Seat | undefined;
        for (let k = 0; k < size; k++) {
          const s = this.seat(kind, first?.x ?? x, first?.z ?? z, first ? 6 : 9);
          if (!s) continue;
          first ??= s;
          this.add(kind, s, party);
        }
        if (first) break;
      }
      if (!fresh) return;
    }
  }
  private one(
    l: Loner,
    dt: number,
    threats: Threat[],
    sky: { night: number; rain: number },
  ) {
    const b = l.bird,
      s = species[l.kind],
      p = b.pos;
    if (l.from) {
      this.fly(l, dt);
      return;
    }
    const seat = l.seat;
    for (const t of threats) {
      const d = Math.hypot(t.x - p.x, (t.y - p.y) * 0.7, t.z - p.z);
      if (d < s.shy * t.loud * (seat.on === "ground" ? 1.15 : 0.9)) {
        if (this.leave(l, 9, 20, t)) return;
      }
    }
    b.fold = Math.min(1, b.fold + dt * 5);
    b.effort *= 1 - Math.min(1, dt * 9);
    b.roll *= 1 - Math.min(1, dt * 9);
    const cling = seat.on === "stem",
      // On end against a stem, propped on its tail.
      lean = cling ? 1.02 : 0;
    b.pitch += (lean - b.pitch) * Math.min(1, dt * 9);
    b.time -= dt * (1 - 0.6 * sky.rain);
    if (b.time <= 0) this.think(l);
    if (b.doing === "hop" && seat.on === "ground") {
      const x = p.x + Math.sin(b.aim) * 0.9 * dt,
        z = p.z + Math.cos(b.aim) * 0.9 * dt,
        y = terrainAt(x, z);
      b.yaw = turn(b.yaw, b.aim, dt * 12);
      if (y > -Infinity && this.good(x, z)) {
        seat.x = x;
        seat.z = z;
        seat.y = y;
      }
    } else if (!cling) b.yaw = turn(b.yaw, b.aim, dt * 9);
    else b.yaw = turn(b.yaw, seat.yaw ?? b.yaw, dt * 9);
    const lee = seat.sway ? this.land.lean?.(seat.x, seat.z) : undefined;
    p.x = seat.x + (lee?.x ?? 0) * seat.sway;
    p.y =
      seat.y +
      (b.doing === "hop"
        ? Math.abs(Math.sin(b.time * 13)) * s.length * 0.3
        : 0);
    p.z = seat.z + (lee?.z ?? 0) * seat.sway;
    const down =
      b.doing === "peck"
        ? cling
          ? // Drumming, a dozen blows and more a second.
            0.1 + 0.28 * Math.sin(b.time * 95)
          : 0.75 + 0.25 * Math.sin(b.time * 20)
        : b.doing === "look"
          ? -0.2
          : 0;
    b.neck += (down - b.neck) * Math.min(1, dt * (cling ? 60 : 16));
  }
  private think(l: Loner) {
    const b = l.bird,
      r = this.roll(),
      seat = l.seat,
      small = l.kind === "tit" || l.kind === "robin";
    // Tits are never still; an owl hardly stirs.
    const go = l.kind === "tit" ? 0.4 : l.kind === "robin" ? 0.22 : l.kind === "owl" ? 0.05 : 0.16;
    if (r < go) {
      // Its party's way, if it has one.
      const with_ = this.list.find((o) => o !== l && o.party === l.party);
      if (
        with_ &&
        Math.hypot(with_.seat.x - seat.x, with_.seat.z - seat.z) > 7
          ? this.leave(l, 0, 5, undefined, with_.seat)
          : this.leave(l, 1.2, l.kind === "tit" ? 7 : 14)
      )
        return;
    }
    if (seat.on === "stem") {
      const drum = this.roll() < 0.45;
      b.doing = drum ? "peck" : this.roll() < 0.5 ? "look" : "stand";
      b.time = drum ? 0.7 : 0.6 + 2 * this.roll();
      return;
    }
    const k = this.roll();
    if (seat.on === "ground" && k < 0.45) {
      b.doing = "hop";
      b.time = 0.3 + 0.7 * this.roll();
      b.aim = b.yaw + (this.roll() - 0.5) * 2.6;
    } else if (k < 0.7 && l.kind !== "owl") {
      b.doing = "peck";
      b.time = 0.3 + 0.7 * this.roll();
    } else {
      b.doing = k < 0.86 ? "look" : "stand";
      b.time = (small ? 0.3 : 1) + (small ? 1.1 : 4) * this.roll();
      if (this.roll() < 0.5) b.aim = (seat.yaw ?? b.yaw) + (this.roll() - 0.5) * 1.6 + (this.roll() < 0.4 ? Math.PI : 0);
    }
  }
  // Off to another perch between `least` and `most` metres away, and away
  // from whatever frightened it.
  private leave(
    l: Loner,
    least: number,
    most: number,
    threat?: { x: number; z: number },
    to: { x: number; z: number } = l.seat,
  ) {
    let best: Seat | undefined,
      score = -Infinity;
    for (let i = 0; i < (threat ? 7 : 4); i++) {
      const s = this.seat(l.kind, to.x, to.z, most, least);
      if (!s || !this.clear(l.seat, s)) continue;
      const n = threat
        ? Math.hypot(s.x - threat.x, s.z - threat.z) + (s.on === "ground" ? -8 : s.y - l.seat.y)
        : this.roll();
      if (n > score) {
        score = n;
        best = s;
      }
    }
    if (!best) return false;
    const { x, y, z } = l.bird.pos,
      d = Math.hypot(best.x - x, best.y - y, best.z - z);
    if (d < 0.3) return false;
    l.from = { x, y, z };
    l.seat = best;
    l.t = 0;
    l.time = 0.35 + d / species[l.kind].cruise;
    l.dip = Math.min(0.9, d * 0.06);
    l.bird.doing = "rise";
    return true;
  }
  private fly(l: Loner, dt: number) {
    const b = l.bird,
      s = species[l.kind],
      a = l.from!,
      c = l.seat;
    l.t += dt;
    const k = Math.min(1, l.t / l.time),
      // Off quickly and in slowly.
      e = k * k * (3 - 2 * k) * 0.6 + k * 0.4,
      flat = Math.hypot(c.x - a.x, c.z - a.z) || 0.01,
      // Bounding: a few beats up and a fold of the wings down, over a sag in
      // the middle of the way.
      bounds = Math.max(1, Math.round(flat / 4)),
      wave = s.glide > 0.3 && l.kind !== "owl" ? Math.sin(k * Math.PI * 2 * bounds) : 0,
      was = { ...b.pos };
    b.pos.x = a.x + (c.x - a.x) * e;
    b.pos.z = a.z + (c.z - a.z) * e;
    b.pos.y =
      a.y +
      (c.y - a.y) * e -
      l.dip * Math.sin(Math.PI * k) * (c.on === "ground" || c.y < 2.5 ? 0.3 : 1) +
      0.16 * wave * Math.sin(Math.PI * k);
    // Off the ground, but where it sets off and comes down.
    const floor =
      terrainAt(b.pos.x, b.pos.z) + 0.35 * Math.min(1, k * 8, (1 - k) * 8);
    if (b.pos.y < floor) b.pos.y = floor;
    const way = Math.atan2(c.x - a.x, c.z - a.z),
      vy = (b.pos.y - was.y) / Math.max(dt, 1e-3),
      ease = Math.min(1, dt * 9);
    const before = b.yaw;
    b.yaw = turn(b.yaw, k > 0.85 && c.yaw !== undefined && c.on === "stem" ? c.yaw : way, dt * 11);
    const lean = Math.max(-0.8, Math.min(0.8, ((b.yaw - before) / Math.max(dt, 1e-3)) * 0.12));
    b.roll += (lean - b.roll) * ease;
    const brake = k > 0.78 ? (k - 0.78) / 0.22 : 0;
    b.pitch +=
      (Math.max(-0.5, Math.min(0.6, vy * 0.09)) + brake * 0.8 - b.pitch) * ease;
    b.doing = k < 0.2 ? "rise" : brake ? "land" : "fly";
    const beat = brake || k < 0.2 ? 1.1 : wave ? (Math.cos(k * Math.PI * 2 * bounds) > -0.2 ? 0.9 : 0) : l.kind === "owl" ? 0.55 : 0.75;
    b.effort += (beat - b.effort) * Math.min(1, dt * 16);
    b.beat += dt * s.beat;
    b.fold += ((wave && !beat ? 0.75 : 0) - b.fold) * Math.min(1, dt * 14);
    b.neck *= 1 - ease;
    if (k >= 1) {
      l.from = undefined;
      b.doing = "stand";
      b.time = 0.4 + this.roll();
      b.aim = c.yaw ?? b.yaw;
    }
  }
}
