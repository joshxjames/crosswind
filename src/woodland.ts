import {
  girthOf,
  slight,
  smooth,
  stretchOf,
  treesAbout,
  woodAt,
  landAt,
  type Tree,
} from "./nature";
import { closedAt } from "./canopy";
import { terrainAt } from "./terrain";
import { gustAt, wind } from "./wind";
import { random } from "./treeModels";

// What moves in the air of a wood: beams of light where there is a way down
// between the crowns, leaves coming off the trees, gnats dancing in the light
// and glow-worms' cousins after dark. Pure arithmetic, so it can be tested;
// src/woodlandVisuals.ts draws it.

export type Point = { x: number; y: number; z: number };
// How a crown stands in the way of light: an egg this high and wide.
export type Crown = { tall: number; wide: number };
export type SizeOf = (t: Tree) => Crown | undefined;
// About what the models measure, for a tree whose own is not yet known.
const typical = (t: Tree): Crown =>
  t.kind === "fir" ? { tall: 19, wide: 3.8 } : { tall: 18, wide: 6 };
// Whether a point is in a tree's crown, or its trunk.
export function inTree(t: Tree, size: Crown, x: number, y: number, z: number) {
  const tall = size.tall * t.scale * stretchOf(t),
    up = y - t.y,
    dx = x - t.x,
    dz = z - t.z,
    d = Math.hypot(dx, dz);
  if (up < 0 || up > tall) return false;
  if (d < girthOf(t) + 0.15) return true;
  const low = t.kind === "fir" ? 0.33 : 0.4,
    middle = (low + 0.98) / 2,
    k = (up / tall - middle) / ((0.98 - low) / 2);
  // A fir is a spire; the rest are eggs.
  const wide =
    size.wide *
    t.scale *
    (t.kind === "fir" ? 0.62 * (1 - k) : 0.72 * Math.sqrt(Math.max(0, 1 - k * k)));
  return Math.abs(k) < 1 && d < wide;
}
// How many crowns stand between a place on the ground and the light.
export function shadeOver(
  p: Point,
  light: Point,
  sizeOf: SizeOf,
  most = 3,
  width = 0,
) {
  const met = new Set<Tree>(),
    // Up along the way the light comes, until it is over the trees.
    top = 21,
    step = 1.6,
    n = Math.min(34, Math.ceil(top / Math.max(0.2, light.y) / step));
  for (let i = 1; i <= n && met.size < most; i++) {
    const s = i * step,
      x = p.x + light.x * s,
      y = p.y + light.y * s,
      z = p.z + light.z * s;
    treesAbout(x, z, 5.5, (t) => {
      if (slight(t.kind) || met.has(t)) return;
      if (
        inTree(t, sizeOf(t) ?? typical(t), x, y, z) ||
        (width > 0 && inTree(t, sizeOf(t) ?? typical(t), x + width, y, z))
      )
        met.add(t);
      return met.size >= most;
    });
  }
  return met.size;
}

// ---- Beams ----
export type Beam = Point & {
  // Half its width, how long it runs up, how bright, and its own number.
  r: number;
  long: number;
  shown: number;
  seed: number;
  age: number;
  life: number;
};
export class Beams {
  list: Beam[] = [];
  private roll = random(77);
  constructor(private sizeOf: SizeOf) {}
  // `most` beams about the eye, those it `sees` before the rest.
  step(
    seconds: number,
    eye: Point,
    light: Point,
    most: number,
    sees: (x: number, y: number, z: number) => boolean = () => true,
    tries = 5,
  ) {
    const fade = 2.4;
    this.list = this.list.filter((b) => {
      b.age += seconds;
      const far = Math.hypot(b.x - eye.x, b.z - eye.z);
      if (far > 46 && b.age < b.life - fade) b.age = b.life - fade;
      b.shown =
        smooth(0, fade, b.age) * (1 - smooth(b.life - fade, b.life, b.age));
      return b.age < b.life && far < 70;
    });
    if (light.y < 0.12) return;
    for (let i = 0; i < tries && this.list.length < most; i++) {
      const a = this.roll() * Math.PI * 2,
        d = 5 + 30 * Math.sqrt(this.roll()),
        x = eye.x + Math.sin(a) * d,
        z = eye.z + Math.cos(a) * d;
      if (!sees(x, eye.y + 1, z) && this.roll() < 0.8) continue;
      if (closedAt(x, z) < 0.45) continue;
      if (this.list.some((b) => Math.hypot(b.x - x, b.z - z) < 2.2)) continue;
      const y = terrainAt(x, z);
      if (y === -Infinity) continue;
      // Through a gap, or more narrowly through the leaves of one crown.
      const over = shadeOver({ x, y, z }, light, this.sizeOf, 2);
      if (over > 1 || (over && this.roll() < 0.6)) continue;
      this.list.push({
        x,
        y,
        z,
        r: (0.28 + 0.62 * this.roll() ** 1.6) * (over ? 0.55 : 1),
        long: Math.min(26, 15 / Math.max(0.35, light.y)),
        shown: 0,
        seed: this.roll(),
        age: 0,
        life: 11 + this.roll() * 12,
      });
    }
  }
  // Already there when a place is first come to.
  settle(eye: Point, light: Point, most: number, sees?: (x: number, y: number, z: number) => boolean) {
    this.list = [];
    this.step(0, eye, light, most, sees, most * 14);
    for (const b of this.list) {
      b.age = 3 + this.roll() * (b.life - 6);
      b.shown = 1;
    }
  }
}

// ---- Falling leaves ----
export type Leaf = Point & {
  // Which way it faces: turned about the upright, then tipped, then rolled.
  yaw: number;
  tip: number;
  roll: number;
  size: number;
  // Which picture it has, and its shade.
  look: number;
  tone: number;
  // Metres a second it sinks, how it swings, and whether it tumbles.
  sink: number;
  swing: number;
  pace: number;
  tumble: boolean;
  phase: number;
  // Lying on the ground: seconds left of it.
  lying: number;
  alive: boolean;
};
const lookOf: Partial<Record<Tree["kind"], number[]>> = {
  oak: [0, 3],
  highoak: [0, 3, 0],
  beech: [1],
  highbeech: [1, 1, 3],
  birch: [2],
  poplar: [2],
  hazel: [2, 1],
};
export class LeafFall {
  list: Leaf[] = [];
  private roll = random(41);
  private sources: Tree[] = [];
  private from = { x: Infinity, z: Infinity };
  constructor(private sizeOf: SizeOf) {}
  private look(eye: Point) {
    if (Math.hypot(eye.x - this.from.x, eye.z - this.from.z) < 7) return;
    this.from = { x: eye.x, z: eye.z };
    this.sources = [];
    treesAbout(eye.x, eye.z, 27, (t) => {
      if (!lookOf[t.kind]) return;
      this.sources.push(t);
      // Birches shed the most.
      if (t.kind === "birch") this.sources.push(t, t);
    });
  }
  private shed(l: Leaf, partway: boolean) {
    const r = this.roll,
      t = this.sources[Math.floor(r() * this.sources.length)];
    if (!t) return false;
    const size = this.sizeOf(t) ?? typical(t),
      tall = size.tall * t.scale * stretchOf(t),
      a = r() * Math.PI * 2,
      out = size.wide * t.scale * 0.85 * Math.sqrt(r()),
      looks = lookOf[t.kind]!;
    l.x = t.x + Math.cos(a) * out;
    l.z = t.z + Math.sin(a) * out;
    l.y = t.y + tall * (t.kind === "hazel" ? 0.6 : 0.42 + 0.4 * r());
    l.look = looks[Math.floor(r() * looks.length)];
    l.size = 0.085 + 0.05 * r();
    l.tone = 0.75 + 0.5 * r();
    l.yaw = r() * Math.PI * 2;
    // A long light sheet swings from side to side as it sinks and a short
    // heavy one goes end over end (Belmonte, Eisenberg and Moses, "From
    // Flutter to Tumble", 1998): most leaves do the first and some the other.
    l.tumble = r() < 0.32;
    l.sink = (l.tumble ? 1.15 : 0.85) * (0.8 + 0.4 * r());
    l.swing = l.tumble ? 0.25 : 0.7 + 0.75 * r();
    l.pace = l.tumble ? 5 + 4 * r() : 2.6 + 1.7 * r();
    l.phase = r() * Math.PI * 2;
    l.tip = l.roll = 0;
    l.lying = 0;
    l.alive = true;
    if (partway) {
      const g = terrainAt(l.x, l.z);
      if (g > -Infinity) l.y = g + (l.y - g) * r();
      if (r() < 0.25) {
        l.y = g;
        this.land(l);
      }
    }
    return true;
  }
  private land(l: Leaf) {
    l.lying = 5 + 9 * this.roll();
    l.tip = (this.roll() - 0.5) * 0.35;
    l.roll = (this.roll() - 0.5) * 0.35;
    l.y += 0.025;
  }
  step(seconds: number, eye: Point, most: number) {
    this.look(eye);
    const fresh = !this.list.length && seconds >= 0;
    while (this.list.length < most)
      this.list.push({ alive: false } as Leaf);
    this.list.length = most;
    const dt = Math.min(0.1, seconds);
    for (const l of this.list) {
      if (!l.alive) {
        // More come away as a gust goes over.
        if (
          fresh ||
          this.roll() < dt * (0.12 + 0.7 * gustAt(eye.x, eye.z) * wind.strength)
        )
          this.shed(l, fresh);
        continue;
      }
      if (Math.hypot(l.x - eye.x, l.z - eye.z) > 42) {
        l.alive = false;
        continue;
      }
      if (l.lying > 0) {
        if ((l.lying -= dt) <= 0) l.alive = false;
        continue;
      }
      l.phase += dt * l.pace;
      const c = Math.cos(l.phase),
        gust = gustAt(l.x, l.z) * wind.strength,
        // Little wind gets in among the stems.
        drift = 0.25 + 0.75 * gust,
        side = l.tumble ? 0.55 : l.swing * c;
      l.x += (wind.x * drift + Math.sin(l.yaw) * side) * dt;
      l.z += (wind.z * drift + Math.cos(l.yaw) * side) * dt;
      // Quickest through the middle of a swing, and all but held at its ends.
      l.y -= l.sink * (l.tumble ? 1 : 0.55 + 0.9 * c * c) * dt;
      if (l.tumble) l.tip = l.phase;
      else {
        l.tip = -0.95 * Math.sin(l.phase) * Math.min(1, l.swing);
        l.roll = 0.3 * Math.sin(l.phase * 0.43 + 1);
        l.yaw += dt * 0.5 * Math.sin(l.phase * 0.21);
      }
      const g = terrainAt(l.x, l.z);
      if (g === -Infinity) l.alive = false;
      else if (l.y <= g) {
        l.y = g;
        this.land(l);
      }
    }
  }
  clear() {
    this.list = [];
    this.from = { x: Infinity, z: Infinity };
  }
}

// ---- Lights of the night ----
export type Glow = Point & { lit: number; phase: number; pace: number; ax: number; az: number; high: number };
export class Fireflies {
  list: Glow[] = [];
  private roll = random(13);
  step(seconds: number, eye: Point, most: number) {
    this.list = this.list.filter(
      (g) => Math.hypot(g.x - eye.x, g.z - eye.z) < 34,
    );
    this.list.length = Math.min(this.list.length, most);
    for (let i = 0; i < 6 && this.list.length < most; i++) {
      const a = this.roll() * Math.PI * 2,
        d = 3 + 25 * Math.sqrt(this.roll()),
        x = eye.x + Math.sin(a) * d,
        z = eye.z + Math.cos(a) * d,
        y = terrainAt(x, z);
      if (y === -Infinity) continue;
      // Where a wood lets in a little sky.
      const l = landAt(x, z, y, 0.1);
      if (woodAt(x, z, l.forest) < 0.12) continue;
      this.list.push({
        x,
        y,
        z,
        lit: 0,
        phase: this.roll() * 20,
        pace: 0.8 + this.roll() * 0.7,
        ax: this.roll() * 9,
        az: this.roll() * 9,
        high: 0.35 + 1.5 * this.roll() ** 1.5,
      });
    }
    for (const g of this.list) {
      g.phase += seconds * g.pace;
      const t = g.phase;
      g.x += Math.cos(t * 0.7 + g.ax) * 0.35 * seconds;
      g.z += Math.sin(t * 0.6 + g.az) * 0.35 * seconds;
      const y = terrainAt(g.x, g.z);
      if (y > -Infinity) g.y = y + g.high + 0.25 * Math.sin(t * 0.9);
      // A slow pulse, then dark for a while.
      const k = t % 4.2;
      g.lit = k < 1.7 ? Math.sin((k / 1.7) * Math.PI) ** 1.5 : 0;
    }
  }
}
