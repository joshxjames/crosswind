import { hash } from "./nature";

// Flocks of birds: rooks, starlings and wood pigeons that feed and walk
// about in the short grass, go up when someone comes too near, wheel over
// the fields together and come down again, on the ground or in the trees.
// Pure arithmetic on whatever land it is given, so it can be tested without
// a renderer; src/birdVisuals.ts draws it. Birds are looks only: nothing in
// the game is changed by them.
//
// In the air they follow Reynolds' three rules (keep apart, keep in line,
// keep together: "Flocks, herds and schools", 1987), each bird minding its
// seven nearest whatever their distance, as starlings were found to
// (Ballerini and others, 2008), with a limit on how hard it can turn, and
// leaning into the turn by as much as the turn needs.

export type FlockKind = "rook" | "starling" | "pigeon";
// Those of the woods, which keep to the trees by ones and twos
// (src/woodBirds.ts).
export type WoodKind = "tit" | "robin" | "jay" | "woodpecker" | "owl";
export type BirdKind = FlockKind | WoodKind;
export type Species = {
  // Beak to tail in metres.
  length: number;
  // Metres a second at ease in the air, and how hard it can turn, in m/s².
  cruise: number;
  agility: number;
  // Wingbeats a second in level flight, and the share of its time in the
  // air that it glides.
  beat: number;
  glide: number;
  // Metres it keeps from the next bird in the air and on the ground.
  apart: number;
  room: number;
  // Metres a second on foot, and the length of a step.
  walk: number;
  step: number;
  // Whether the head bobs as it walks.
  bob: number;
  flock: [number, number];
  // How near a walking player may come.
  shy: number;
};
export const species: Record<BirdKind, Species> = {
  rook: {
    length: 0.46,
    cruise: 11,
    agility: 9,
    beat: 3.9,
    glide: 0.3,
    apart: 2.3,
    room: 1.1,
    walk: 0.42,
    step: 0.16,
    bob: 0.35,
    flock: [8, 14],
    shy: 11,
  },
  starling: {
    length: 0.22,
    cruise: 14,
    agility: 17,
    beat: 9.5,
    glide: 0.18,
    apart: 0.95,
    room: 0.42,
    walk: 0.38,
    step: 0.075,
    bob: 0.6,
    flock: [26, 40],
    shy: 8,
  },
  pigeon: {
    length: 0.41,
    cruise: 13,
    agility: 10,
    beat: 5.6,
    glide: 0.12,
    apart: 1.9,
    room: 0.8,
    walk: 0.34,
    step: 0.1,
    bob: 1,
    flock: [6, 11],
    shy: 7,
  },
  tit: {
    length: 0.16,
    cruise: 7,
    agility: 20,
    beat: 15,
    glide: 0.4,
    apart: 0.5,
    room: 0.3,
    walk: 0.3,
    step: 0.05,
    bob: 0,
    flock: [4, 6],
    shy: 4.5,
  },
  robin: {
    length: 0.17,
    cruise: 7,
    agility: 20,
    beat: 14,
    glide: 0.25,
    apart: 0.5,
    room: 0.4,
    walk: 0.4,
    step: 0.06,
    bob: 0,
    flock: [1, 1],
    // The tamest of them.
    shy: 3.2,
  },
  jay: {
    length: 0.36,
    cruise: 9,
    agility: 11,
    beat: 5.5,
    glide: 0.15,
    apart: 1.5,
    room: 0.9,
    walk: 0.4,
    step: 0.1,
    bob: 0,
    flock: [1, 2],
    shy: 13,
  },
  woodpecker: {
    length: 0.26,
    cruise: 9,
    agility: 11,
    beat: 9,
    glide: 0.45,
    apart: 1,
    room: 0.8,
    walk: 0.3,
    step: 0.08,
    bob: 0,
    flock: [1, 1],
    shy: 8,
  },
  owl: {
    length: 0.42,
    cruise: 7,
    agility: 8,
    beat: 3.2,
    glide: 0.5,
    apart: 2,
    room: 1,
    walk: 0.3,
    step: 0.1,
    bob: 0,
    flock: [1, 1],
    shy: 7,
  },
};
export type Point = { x: number; y: number; z: number };
// Somewhere a flock can settle.
export type Site =
  | { kind: "ground"; x: number; z: number; radius: number }
  | { kind: "tree"; x: number; z: number; perches: Perch[] };
// A place on a branch; `sway` is how much of the tree's lean it takes.
export type Perch = Point & { sway: number };
export type Country = {
  // The ground's height, or -Infinity where there is none to stand on.
  ground(x: number, z: number): number;
  // The least height worth flying at over a place.
  clear(x: number, z: number): number;
  // A place to settle about a point, by a roll of 0 to 1, or nothing.
  site(
    kind: "ground" | "tree",
    near: { x: number; z: number },
    reach: number,
    roll: () => number,
  ): Site | undefined;
  // How far a tree leans in the wind at a place.
  lean?(x: number, z: number): { x: number; z: number };
};
// Someone or something that birds fly from.
export type Threat = {
  x: number;
  y: number;
  z: number;
  // How far off they are minded, as a share of what the player's walk is.
  loud: number;
  // How well hidden it is, 0 to 1, for the animals (src/animals.ts).
  hidden?: number;
};
export type Doing =
  // On foot or on a branch.
  | "stand"
  | "look"
  | "peck"
  | "walk"
  | "hop"
  | "sleep"
  // In the air.
  | "rise"
  | "fly"
  | "land";
export type Bird = {
  pos: Point;
  v: Point;
  yaw: number;
  pitch: number;
  roll: number;
  doing: Doing;
  // Seconds left of it, and before leaving with the rest.
  time: number;
  leave: number;
  // Where in the wingbeat it is, how far the wings are beating (0 gliding,
  // 1 hard) and how far they are folded (1 at rest).
  beat: number;
  effort: number;
  fold: number;
  // How far down the head is, and the walk's place in its step.
  neck: number;
  step: number;
  // Which way it is walking.
  aim: number;
  spot?: Perch;
  size: number;
  seed: number;
};
export type Flock = {
  kind: FlockKind;
  birds: Bird[];
  // Whether it is settled at its site or on its way there.
  settled: boolean;
  site: Site;
  // Seconds before it moves on, or before it may come down.
  time: number;
  // Which way it is feeding, and the way it wheels.
  drift: number;
  wheel: number;
  // How high it is wheeling over the land.
  height: number;
};
const inAir = (b: Bird) =>
  b.doing === "rise" || b.doing === "fly" || b.doing === "land";
const clamp = (v: number, a: number, b: number) =>
  v < a ? a : v > b ? b : v;
const turnTo = (from: number, to: number, most: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + clamp(d, -most, most);
};
// Flocks this far from the eye are let go and come back somewhere nearer.
const lost = 250;

export class Birds {
  flocks: Flock[] = [];
  private roll = 1;
  // How dark it is, 0 to 1, how hard it rains and how low the sun is.
  private night = 0;
  private rain = 0;
  private dusk = 0;
  private eye: Point = { x: 0, y: 0, z: 0 };
  constructor(
    readonly country: Country,
    seed = 1,
  ) {
    this.roll = seed;
  }
  private rand = () => hash(this.roll++, 7, 4111);
  // How many flocks there are, by the graphics preset. A share of 1 is five.
  populate(share: number, eye: Point) {
    this.eye = { ...eye };
    const want = share <= 0 ? 0 : Math.max(1, Math.round(5 * share)),
      kinds: FlockKind[] = ["starling", "rook", "pigeon", "rook", "starling"];
    this.flocks.length = Math.min(this.flocks.length, want);
    for (let tries = 0; this.flocks.length < want && tries < want * 4; tries++) {
      const f = this.found(kinds[this.flocks.length % kinds.length], eye, share);
      if (f) this.flocks.push(f);
    }
  }
  // A new flock settled somewhere about the eye.
  private found(kind: FlockKind, eye: Point, share = 1): Flock | undefined {
    const s = species[kind],
      site = this.pick(kind, eye, 105);
    if (!site) return;
    const [least, most] = s.flock,
      n = Math.round(
        (least + this.rand() * (most - least)) * clamp(share + 0.25, 0.4, 1),
      ),
      f: Flock = {
        kind,
        birds: [],
        settled: true,
        site,
        time: 14 + this.rand() * 40,
        drift: this.rand() * Math.PI * 2,
        wheel: this.rand() < 0.5 ? 1 : -1,
        height: 14,
      };
    for (let i = 0; i < n; i++) {
      const spot = this.spot(f),
        yaw = this.rand() * Math.PI * 2;
      if (!spot) break;
      f.birds.push({
        pos: { x: spot.x, y: spot.y, z: spot.z },
        v: { x: 0, y: 0, z: 0 },
        yaw,
        pitch: 0,
        roll: 0,
        doing: "stand",
        time: this.rand() * 2,
        leave: 0,
        beat: this.rand(),
        effort: 0,
        fold: 1,
        neck: 0,
        step: this.rand(),
        aim: yaw,
        spot,
        size: 0.92 + this.rand() * 0.16,
        seed: this.rand(),
      });
    }
    return f.birds.length ? f : undefined;
  }
  // After dark they roost; by day they are mostly on the ground.
  private pick(kind: FlockKind, near: { x: number; z: number }, reach: number) {
    const roost = this.night > 0.6 ? 1 : kind === "starling" ? 0.25 : 0.35,
      first = this.rand() < roost ? "tree" : "ground";
    return (
      this.country.site(first, near, reach, this.rand) ??
      this.country.site(
        first === "tree" ? "ground" : "tree",
        near,
        reach,
        this.rand,
      )
    );
  }
  // A free place at a flock's site.
  private spot(f: Flock): Perch | undefined {
    const room = species[f.kind].room,
      taken = f.birds.map((b) => b.spot).filter((p) => !!p);
    const free = (p: Point, r: number) =>
      taken.every((t) => Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) > r);
    if (f.site.kind === "tree") {
      const list = f.site.perches,
        from = Math.floor(this.rand() * list.length);
      for (const near of [room * 0.7, room * 0.3, 0.05])
        for (let i = 0; i < list.length; i++) {
          const p = list[(from + i * 7) % list.length];
          if (free(p, near)) return p;
        }
      return list[from];
    }
    const { x, z, radius } = f.site;
    for (let tries = 0; tries < 24; tries++) {
      const a = this.rand() * Math.PI * 2,
        r = Math.sqrt(this.rand()) * radius * (1 + tries * 0.03),
        px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r,
        y = this.country.ground(px, pz);
      if (y === -Infinity) continue;
      const p = { x: px, y, z: pz, sway: 0 };
      if (tries > 20 || free(p, room * (1 - tries * 0.03))) return p;
    }
    return undefined;
  }
  // Sends a flock up. The alarm runs through it from the bird nearest what
  // frightened it, at about the speed of a startle.
  scare(f: Flock, from: { x: number; z: number }, startled = true) {
    if (!f.settled) return;
    f.settled = false;
    const nearest = Math.min(
      ...f.birds.map((b) => Math.hypot(b.pos.x - from.x, b.pos.z - from.z)),
    );
    for (const b of f.birds) {
      const d = Math.hypot(b.pos.x - from.x, b.pos.z - from.z) - nearest;
      b.leave = startled
        ? d * 0.035 + this.rand() * 0.3
        : this.rand() * 1.6 + d * 0.1;
    }
    f.height = 10 + this.rand() * 12 + this.dusk * 10;
    f.wheel = this.rand() < 0.5 ? 1 : -1;
    // Starlings wheel long over the fields as the sun goes down.
    f.time =
      (startled ? 7 : 5) +
      this.rand() * 9 +
      (f.kind === "starling" ? this.dusk * 45 : 0);
    // Somewhere else, away from there.
    const near = Math.hypot(f.site.x - from.x, f.site.z - from.z) < 1,
      away = near
        ? this.rand() * Math.PI * 2
        : Math.atan2(f.site.x - from.x, f.site.z - from.z),
      at = {
        x: f.site.x + Math.sin(away) * 45,
        z: f.site.z + Math.cos(away) * 45,
      };
    f.site = this.pick(f.kind, at, 70) ?? f.site;
    for (const b of f.birds) b.spot = undefined;
  }
  step(
    seconds: number,
    eye: Point,
    threats: Threat[],
    sky: { night: number; rain: number; dusk: number },
  ) {
    const dt = Math.min(0.05, seconds);
    if (dt <= 0) return;
    this.night = sky.night;
    this.rain = sky.rain;
    this.dusk = sky.dusk;
    // The player set down somewhere new: birds are there already.
    const moved = Math.hypot(eye.x - this.eye.x, eye.z - this.eye.z) > 60;
    this.eye = { ...eye };
    if (moved)
      this.flocks = this.flocks.map((f) => {
        const { x, z } = f.birds[0].pos;
        return Math.hypot(x - eye.x, z - eye.z) > 130
          ? (this.found(f.kind, eye) ?? f)
          : f;
      });
    for (let i = 0; i < this.flocks.length; i++) {
      const f = this.flocks[i],
        lead = f.birds[0].pos;
      if (Math.hypot(lead.x - eye.x, lead.z - eye.z) > lost) {
        this.flocks[i] = this.arrive(f.kind, eye) ?? f;
        continue;
      }
      if (f.settled) this.rest(f, dt, threats);
      else this.air(f, dt, threats);
    }
  }
  // Birds coming in over the fields from out of sight, for ones left behind.
  private arrive(kind: FlockKind, eye: Point) {
    const f = this.found(kind, eye);
    if (!f) return;
    const a = this.rand() * Math.PI * 2,
      x = eye.x + Math.sin(a) * 190,
      z = eye.z + Math.cos(a) * 190,
      y = this.country.clear(x, z) + 16;
    f.settled = false;
    f.time = 2 + this.rand() * 6;
    const s = species[kind];
    for (const b of f.birds) {
      b.spot = undefined;
      b.pos = {
        x: x + (this.rand() - 0.5) * 14 * s.apart,
        y: y + (this.rand() - 0.5) * 4 * s.apart,
        z: z + (this.rand() - 0.5) * 14 * s.apart,
      };
      b.v = { x: -Math.sin(a) * s.cruise, y: 0, z: -Math.cos(a) * s.cruise };
      b.yaw = a + Math.PI;
      b.doing = "fly";
      b.fold = 0;
      b.leave = 0;
    }
    return f;
  }
  // ---- Settled ----
  private rest(f: Flock, dt: number, threats: Threat[]) {
    const s = species[f.kind],
      ground = f.site.kind === "ground",
      asleep = this.night > 0.75 && !ground;
    for (const t of threats) {
      const shy = s.shy * t.loud * (ground ? 1 : 0.7) * (asleep ? 0.6 : 1);
      for (const b of f.birds)
        if (
          Math.hypot(b.pos.x - t.x, (b.pos.y - t.y) * 0.8, b.pos.z - t.z) < shy
        ) {
          this.scare(f, t);
          return;
        }
    }
    f.time -= dt * (asleep ? 0 : 1 - 0.7 * this.rain);
    if (f.time <= 0) {
      this.scare(f, { x: f.site.x, z: f.site.z }, false);
      return;
    }
    f.drift += (this.rand() - 0.5) * dt * 0.8;
    const lean = ground
      ? undefined
      : this.country.lean?.(f.site.x, f.site.z);
    for (const b of f.birds) {
      b.fold = Math.min(1, b.fold + dt * 4);
      b.effort *= 1 - Math.min(1, dt * 8);
      b.roll *= 1 - Math.min(1, dt * 8);
      b.pitch *= 1 - Math.min(1, dt * 8);
      b.time -= dt;
      if (ground) this.forage(f, b, s, dt);
      else {
        // On a branch: looking about, shuffling round, or asleep.
        if (b.time <= 0) {
          b.doing = asleep ? "sleep" : this.rand() < 0.6 ? "stand" : "look";
          b.time = 0.8 + this.rand() * 3.5;
          if (!asleep && this.rand() < 0.3)
            b.aim = b.yaw + (this.rand() - 0.5) * 2.4;
        }
        b.yaw = turnTo(b.yaw, b.aim, dt * 5);
        const p = b.spot;
        if (p) {
          b.pos.x = p.x + (lean?.x ?? 0) * p.sway;
          b.pos.y = p.y;
          b.pos.z = p.z + (lean?.z ?? 0) * p.sway;
        }
      }
      const down =
        b.doing === "peck"
          ? // Two or three jabs at the ground.
            0.75 + 0.25 * Math.sin(b.time * 17)
          : b.doing === "look"
            ? -0.22
            : b.doing === "sleep"
              ? 0.3
              : 0;
      b.neck += (down - b.neck) * Math.min(1, dt * 14);
    }
  }
  private forage(f: Flock, b: Bird, s: Species, dt: number) {
    if (b.time <= 0) {
      // Mostly walk and peck, as feeding birds do, looking up between.
      const r = this.rand();
      if (r < 0.42) {
        b.doing = "walk";
        b.time = 0.7 + this.rand() * 2.6;
        // With the flock, back to it when out at the edge, and each a
        // little its own way.
        const site = f.site as { x: number; z: number; radius: number },
          home = Math.atan2(site.x - b.pos.x, site.z - b.pos.z),
          out = Math.hypot(site.x - b.pos.x, site.z - b.pos.z) / site.radius;
        b.aim =
          out > 1
            ? home + (this.rand() - 0.5)
            : f.drift + (this.rand() - 0.5) * 2.6;
      } else if (r < 0.8) {
        b.doing = "peck";
        b.time = 0.5 + this.rand() * 1.1;
      } else if (r < 0.95 || s.bob > 0.9) {
        b.doing = "look";
        b.time = 0.5 + this.rand() * 1.6;
      } else {
        b.doing = "hop";
        b.time = 0.34;
      }
    }
    let speed = b.doing === "walk" ? s.walk : b.doing === "hop" ? s.walk * 3 : 0;
    if (speed) {
      // Round the next bird rather than through it.
      let aim = b.aim;
      for (const o of f.birds) {
        if (o === b) continue;
        const dx = o.pos.x - b.pos.x,
          dz = o.pos.z - b.pos.z,
          d = Math.hypot(dx, dz);
        if (d > s.room * 0.75 || d < 1e-4) continue;
        const side = dx * Math.cos(aim) - dz * Math.sin(aim);
        aim += side > 0 ? -0.9 : 0.9;
        if (d < s.room * 0.35) speed *= 0.4;
      }
      b.yaw = turnTo(b.yaw, aim, dt * 4.5);
      const x = b.pos.x + Math.sin(b.yaw) * speed * dt,
        z = b.pos.z + Math.cos(b.yaw) * speed * dt,
        y = this.country.ground(x, z);
      if (y === -Infinity) {
        b.aim += Math.PI;
        b.time = Math.max(b.time, 0.6);
      } else {
        b.pos.x = x;
        b.pos.z = z;
        b.pos.y = y;
        b.step = (b.step + (speed * dt) / (s.step * 2)) % 1;
      }
    }
    if (b.doing === "hop")
      b.pos.y =
        this.country.ground(b.pos.x, b.pos.z) +
        Math.sin(clamp(b.time / 0.34, 0, 1) * Math.PI) * s.length * 0.28;
  }
  // ---- In the air ----
  private air(f: Flock, dt: number, threats: Threat[]) {
    const s = species[f.kind];
    f.time -= dt;
    let cx = 0,
      cz = 0,
      up = 0;
    for (const b of f.birds)
      if (inAir(b)) {
        cx += b.pos.x;
        cz += b.pos.z;
        up++;
      }
    if (up) {
      cx /= up;
      cz /= up;
    }
    const off = Math.hypot(cx - f.site.x, cz - f.site.z);
    // Down only when it is over its site, and nobody is standing there.
    const come =
      f.time <= 0 &&
      off < 55 &&
      f.birds.every((b) => b.leave <= 0 && b.doing !== "rise");
    if (come && f.birds.every((b) => !b.spot)) {
      if (
        threats.some(
          (t) =>
            Math.hypot(t.x - f.site.x, t.z - f.site.z) <
            s.shy * t.loud * 1.6 + 4,
        )
      ) {
        f.site =
          this.pick(f.kind, { x: f.site.x, z: f.site.z }, 90) ?? f.site;
        f.time = 3;
      } else
        // One after another, not all together.
        f.birds.forEach((b, i) => {
          b.spot = this.spot(f);
          b.time = i * 0.12 + this.rand() * 1.2;
          // No room for it at all: it comes down where the first did.
          b.spot ??= f.birds.find((o) => o.spot)?.spot;
        });
    }
    let down = 0;
    for (const b of f.birds) {
      if (b.leave > 0) {
        // Not gone yet: up on its toes, looking.
        b.leave -= dt;
        b.neck += (-0.25 - b.neck) * Math.min(1, dt * 14);
        if (b.leave > 0) continue;
        this.launch(f, b, s);
      }
      if (!inAir(b)) {
        down++;
        continue;
      }
      if (b.doing === "land" || (b.spot && (b.time -= dt) <= 0))
        this.alight(b, s, dt);
      else this.steer(f, b, s, dt, off);
      if (!inAir(b)) down++;
    }
    if (down === f.birds.length && f.birds.every((b) => b.leave <= 0)) {
      f.settled = true;
      f.time = 22 + this.rand() * 55;
      f.drift = this.rand() * Math.PI * 2;
    }
  }
  private launch(f: Flock, b: Bird, s: Species) {
    b.doing = "rise";
    b.time = 1.1 + this.rand() * 0.5;
    const a =
      Math.atan2(f.site.x - b.pos.x, f.site.z - b.pos.z) +
      (this.rand() - 0.5) * 1.6;
    b.yaw = turnTo(b.yaw, a, 1.4);
    b.v = {
      x: Math.sin(b.yaw) * s.cruise * 0.28,
      y: 2.6 + this.rand() * 1.2,
      z: Math.cos(b.yaw) * s.cruise * 0.28,
    };
  }
  private steer(f: Flock, b: Bird, s: Species, dt: number, off: number) {
    const p = b.pos,
      v = b.v;
    // The seven nearest.
    const near: { o: Bird; d: number }[] = [];
    for (const o of f.birds) {
      if (o === b || !inAir(o) || o.doing === "land") continue;
      const d = Math.hypot(o.pos.x - p.x, o.pos.y - p.y, o.pos.z - p.z);
      if (near.length < 7) near.push({ o, d });
      else {
        let far = 0;
        for (let i = 1; i < 7; i++) if (near[i].d > near[far].d) far = i;
        if (d < near[far].d) near[far] = { o, d };
      }
    }
    let ax = 0,
      ay = 0,
      az = 0;
    if (near.length) {
      let mx = 0,
        my = 0,
        mz = 0,
        vx = 0,
        vy = 0,
        vz = 0;
      for (const { o, d } of near) {
        mx += o.pos.x;
        my += o.pos.y;
        mz += o.pos.z;
        vx += o.v.x;
        vy += o.v.y;
        vz += o.v.z;
        if (d < s.apart) {
          const k = (s.agility * 0.75 * (1 - d / s.apart)) / Math.max(d, 0.05);
          ax += (p.x - o.pos.x) * k;
          ay += (p.y - o.pos.y) * k * 0.7;
          az += (p.z - o.pos.z) * k;
        }
      }
      const n = near.length;
      ax += (mx / n - p.x) * 0.9 + (vx / n - v.x) * 1.5;
      ay += (my / n - p.y) * 0.9 + (vy / n - v.y) * 1.3;
      az += (mz / n - p.z) * 0.9 + (vz / n - v.z) * 1.5;
    }
    // Round over the site, wide of it while there is time and closing in to
    // come down.
    const dx = f.site.x - p.x,
      dz = f.site.z - p.z,
      d = Math.hypot(dx, dz) || 1,
      wide = f.time > 0 ? 26 + 10 * Math.sin(f.height + f.time * 0.3) : 11,
      pull = clamp((d - wide) / 18, -0.8, 1),
      along = off > 80 ? 0.25 : 0.75;
    ax += (dx / d) * pull * 5 + (dz / d) * f.wheel * along * 3.2;
    az += (dz / d) * pull * 5 - (dx / d) * f.wheel * along * 3.2;
    // Height: over what stands there, and rising and dipping as it goes.
    const floor = this.country.clear(p.x, p.z),
      ahead = this.country.clear(p.x + v.x * 1.4, p.z + v.z * 1.4),
      swell = Math.sin(f.time * 0.55 + f.height) * 3.4,
      aim = Math.max(floor, ahead) + f.height + swell;
    ay += clamp((aim - p.y) * 0.7 - v.y * 1.1, -5, 7);
    if (p.y < floor + 1.5) ay += 9;
    if (b.doing === "rise") {
      ay += 5;
      if ((b.time -= dt) <= 0) b.doing = "fly";
    }
    // Each has a mind of its own.
    const t = f.time * 1.3 + b.seed * 40;
    ax += Math.sin(t) * 1.1;
    az += Math.cos(t * 0.83) * 1.1;
    const speed = Math.hypot(v.x, v.y, v.z) || 1,
      drive = (s.cruise * (0.94 + 0.12 * b.seed) - speed) * 1.4;
    ax += (v.x / speed) * drive;
    ay += (v.y / speed) * drive * 0.3;
    az += (v.z / speed) * drive;
    const pushed = Math.hypot(ax, ay, az),
      most = s.agility;
    if (pushed > most) {
      ax *= most / pushed;
      ay *= most / pushed;
      az *= most / pushed;
    }
    this.fly(b, s, dt, ax, ay, az);
  }
  // Down to its spot: shedding speed as it closes, the body coming up and
  // the wings beating hard at the last.
  private alight(b: Bird, s: Species, dt: number) {
    const spot = b.spot;
    if (!spot) {
      b.doing = "fly";
      return;
    }
    b.doing = "land";
    const p = b.pos,
      dx = spot.x - p.x,
      dz = spot.z - p.z,
      flat = Math.hypot(dx, dz),
      // In over the spot, then down onto it.
      over = spot.y + Math.min(9, Math.max(0, flat - 0.6) * 0.42),
      dy = over - p.y,
      d = Math.hypot(dx, dy, dz);
    if (flat < 0.3 && p.y - spot.y < 0.12) {
      p.x = spot.x;
      p.y = spot.y;
      p.z = spot.z;
      b.v = { x: 0, y: 0, z: 0 };
      b.doing = "stand";
      b.aim = b.yaw;
      b.time = 0.4 + this.rand();
      return;
    }
    const pace = clamp(0.9 + d * 0.85, 0.9, s.cruise),
      k = pace / Math.max(d, 0.05);
    // Keep clear of roofs and crowns until it is nearly above the spot.
    const floor = this.country.clear(p.x, p.z);
    let vy = dy * k;
    if (flat > 9 && p.y < floor + 2) vy = Math.max(vy, 1.5);
    const grip = Math.min(1, dt * (flat < 4 ? 7 : 2.6));
    this.fly(
      b,
      s,
      dt,
      ((dx * k - b.v.x) * grip) / dt,
      ((vy - b.v.y) * grip) / dt,
      ((dz * k - b.v.z) * grip) / dt,
    );
    if (p.y < spot.y) p.y = spot.y;
  }
  // Moves a bird through the air by how it is pushed, and sets how it holds
  // itself: nose along its way, leaning into the turn, beating as hard as
  // the climb or the push asks.
  private fly(
    b: Bird,
    s: Species,
    dt: number,
    ax: number,
    ay: number,
    az: number,
  ) {
    const v = b.v;
    v.x += ax * dt;
    v.y += ay * dt;
    v.z += az * dt;
    b.pos.x += v.x * dt;
    b.pos.y += v.y * dt;
    b.pos.z += v.z * dt;
    const flat = Math.hypot(v.x, v.z),
      ease = Math.min(1, dt * 6);
    if (flat > 0.4) b.yaw = turnTo(b.yaw, Math.atan2(v.x, v.z), dt * 7);
    // Sideways push to the right of the way it goes.
    const side = flat > 1 ? (ax * v.z - az * v.x) / flat : 0,
      lean = clamp(Math.atan2(side, 9.8 + ay * 0.4), -1.15, 1.15),
      slow = 1 - clamp(flat / (s.cruise * 0.55), 0, 1),
      nose = clamp(Math.atan2(v.y, flat + 2) * 0.7, -0.6, 0.6) + slow * 0.75;
    b.roll += (lean - b.roll) * ease;
    b.pitch += (nose - b.pitch) * ease;
    // Beating or gliding, in turns of its own, and never gliding uphill.
    const need = clamp(0.62 + v.y * 0.16 + ay * 0.03 + slow * 0.6, 0, 1.25),
      idle =
        b.doing === "fly" &&
        v.y < 0.8 &&
        hash(Math.floor(b.beat / 7), Math.floor(b.seed * 9973), 12) < s.glide;
    b.effort += ((idle || v.y < -2.4 ? 0.06 : need) - b.effort) * ease;
    b.beat += dt * s.beat * (0.85 + 0.3 * b.effort);
    b.fold += (0 - b.fold) * Math.min(1, dt * 12);
    b.neck += (0 - b.neck) * ease;
  }
}
