import {
  BoundingInfo,
  Mesh,
  Vector3,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { clumps, type Growth } from "./meadow";
import {
  flower,
  Geo,
  plantMaterial,
  rand,
  shared,
  type Rgb,
} from "./natureVisuals";
import { noise } from "./nature";
import { scatter } from "./scatter";
import type { Quality } from "./quality";

// Grass in the open country, blade by blade, round the eye. After Eric
// Wohllaib's "Procedural Grass in Ghost of Tsushima" (GDC 2021), cut to what
// a browser can draw: every blade is a few triangles bent along a curve,
// rounded by its normals, dark at the root; blades come in clumps that share
// a lean and a height; near blades have more corners than far ones; and past
// the last of them the ground itself is the colour of their tops
// (src/landShading.ts).
//
// Three rings of tiles follow the eye, each with fewer, wider and simpler
// blades than the last. A tile is one mesh of one clump drawn many times. The
// rings overlap for a few metres, where one grows up as the other goes down.

export type Ring = {
  // Metres along a tile, and between its clumps.
  size: number;
  gap: number;
  blades: number;
  // Corners up a blade, its width, and how far a clump spreads.
  levels: number;
  wide: number;
  spread: number;
  rise?: [number, number];
  fade: [number, number];
  flowers?: boolean;
};
// The rings for a reach in metres and a density of 0 to about 1.3.
export function rings(reach: number, density: number): Ring[] {
  if (reach <= 0 || density <= 0) return [];
  const thin = 1 / Math.sqrt(density),
    first = Math.min(13, reach * 0.28),
    second = Math.min(34, reach * 0.62);
  return [
    {
      size: 7,
      gap: 0.34 * thin,
      blades: 15,
      levels: 4,
      wide: 1,
      spread: 0.34,
      fade: [first - 3, first],
    },
    {
      size: 13,
      gap: 0.55 * thin,
      blades: 11,
      levels: 3,
      wide: 1.7,
      spread: 0.5,
      rise: [first - 3, first],
      fade: [second - 7, second],
    },
    {
      size: 24,
      gap: 1 * thin,
      blades: 10,
      levels: 2,
      wide: 3.4,
      spread: 0.85,
      rise: [second - 7, second],
      fade: [reach * 0.78, reach],
    },
    {
      size: 16,
      gap: 0.95 * thin,
      blades: 0,
      levels: 0,
      wide: 1,
      spread: 0,
      fade: [first + 3, first + 11],
      flowers: true,
    },
  ];
}
// A clump of blades a metre tall, leaning out from its middle, its colour a
// shade of the ground's: dark at the root, paler at the tip.
export function bladeClump(
  blades: number,
  levels: number,
  wide: number,
  spread: number,
  heads = 0,
) {
  const g = new Geo();
  for (let b = 0; b < blades + heads; b++) {
    const head = b >= blades,
      t = rand() * Math.PI * 2,
      r = Math.sqrt((b + rand()) / (blades + heads)) * spread,
      rx = Math.cos(t) * r,
      rz = Math.sin(t) * r,
      h = head ? 1.15 + rand() * 0.35 : 0.5 + rand() * 0.5,
      w = (head ? 0.004 : 0.0085 + rand() * 0.0075) * wide,
      lean = head ? 0.12 + rand() * 0.12 : 0.22 + rand() * 0.5,
      dir = t + (rand() - 0.5) * 2.4,
      lx = Math.cos(dir),
      lz = Math.sin(dir),
      shade = 0.78 + rand() * 0.44,
      warm = rand();
    const rows: number[][] = [];
    for (let k = 0; k < levels; k++) {
      const s = k / (levels - 1),
        // Upright at the root and curling over by the tip.
        over = lean * h * s * s,
        y = h * s * (1 - 0.28 * lean * s),
        half = w * (1 - s ** 1.6 * 0.94),
        tone = (0.26 + 0.94 * s ** 0.75) * shade,
        colour: Rgb = head
          ? [tone * 1.3, tone * 1.12, tone * 0.9]
          : [tone * (0.94 + 0.2 * warm * s), tone, tone * (0.98 - 0.22 * s)],
        // The way it faces, and that turned out to either side, so a flat
        // strip is lit as a rounded one.
        up = 0.55 + 0.45 * s,
        nx = lx * (1 - s * 0.4),
        nz = lz * (1 - s * 0.4);
      const x = rx + lx * over,
        z = rz + lz * over,
        bend = s ** 1.7 * h;
      const side = (d: number) =>
        g.v(
          [x - lz * half * d, y, z + lx * half * d],
          [nx * 0.5 - lz * d * 0.5, up, nz * 0.5 + lx * d * 0.5],
          colour,
          2,
          bend,
        );
      if (k === levels - 1 && !head) rows.push([side(0)]);
      else rows.push([side(-1), side(1)]);
    }
    for (let k = 0; k + 1 < rows.length; k++) {
      const [a, c] = rows[k],
        [d, e] = rows[k + 1];
      if (e === undefined) g.tri(a, c, d);
      else g.quad(a, c, e, d);
    }
    if (head) {
      // An ear of seed at the top.
      const x = rx + lx * lean * h,
        z = rz + lz * lean * h,
        y = h * (1 - 0.28 * lean),
        // Wider further out, or it would come and go between pixels.
        thick = 0.0055 * Math.sqrt(wide),
        col: Rgb = [1.4 * shade, 1.2 * shade, 0.92 * shade],
        at = (d: number, up: number) =>
          g.v(
            [
              x - lz * d * thick + lx * up * 0.5,
              y + up,
              z + lx * d * thick + lz * up * 0.5,
            ],
            [lx * 0.4 - lz * d * 0.4, 0.8, lz * 0.4 + lx * d * 0.4],
            col,
            2,
            h,
          );
      const a = at(0, -0.03),
        b1 = at(1, 0.02),
        c = at(0, 0.1),
        d = at(-1, 0.02);
      g.quad(a, b1, c, d);
    }
  }
  return g;
}

type Tile = {
  mesh: Mesh;
  a: number;
  b: number;
  matrices: Float32Array;
  colours: Float32Array;
};
export function createMeadow(scene: Scene) {
  let layers: Layer[] = [];
  class Layer {
    private free: Tile[] = [];
    private held = new Map<number, Tile>();
    private materials: Material[] = [];
    private most: number;
    private kinds: number;
    private geo: Geo[];
    constructor(
      readonly ring: Ring,
      readonly seed: number,
    ) {
      const mat = plantMaterial(
        scene,
        ring.flowers ? "meadow.flowers" : "meadow.grass",
        {
          wind: ring.flowers ? 0.42 : 0.62,
          blade: true,
          haze: true,
          shade: true,
          fade: ring.fade,
          rise: ring.rise,
        },
        ring.flowers ? 0.75 : 0.62,
      );
      mat.backFaceCulling = false;
      mat.environmentIntensity = 0.5;
      // The sun or moon and the sky: lamps this far out of town light
      // nothing worth the working.
      mat.maxSimultaneousLights = 2;
      scatter(mat, "leaf");
      this.materials.push(mat);
      this.geo = ring.flowers
        ? [0, 1, 2, 3].map((k) => flower(k))
        : [
            bladeClump(
              ring.blades,
              ring.levels,
              ring.wide,
              ring.spread,
              ring.levels > 3 ? 2 : ring.levels > 2 ? 1 : 0,
            ),
          ];
      this.kinds = this.geo.length;
      this.most = Math.ceil((ring.size / ring.gap + 1) ** 2);
    }
    private key = (a: number, b: number, k: number) =>
      ((a + 512) * 1024 + b + 512) * 4 + k;
    private make(k: number): Tile {
      const mesh = this.geo[k].apply(
          new Mesh(this.materials[0].name, scene),
        ),
        most = this.ring.flowers ? Math.ceil(this.most / 2) : this.most,
        matrices = new Float32Array(most * 16),
        colours = new Float32Array(most * 4);
      mesh.material = this.materials[0];
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      mesh.doNotSyncBoundingInfo = true;
      mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
      mesh.thinInstanceSetBuffer("color", colours, 4, false);
      mesh.freezeWorldMatrix();
      mesh.metadata = { kind: k };
      return { mesh, a: 0, b: 0, matrices, colours };
    }
    // Plants a tile. False if nothing grows there.
    private fill(t: Tile, k: number) {
      const { size, gap, flowers } = this.ring,
        x0 = t.a * size,
        z0 = t.b * size,
        most = t.colours.length / 4;
      let count = 0,
        low = Infinity,
        high = -Infinity;
      clumps(x0, z0, size, gap, this.seed, (x, z, g, pick, turn) => {
        if (count >= most) return;
        let tall = g.tall * (0.82 + 0.36 * pick),
          wide = 1,
          colour = [1, 1, 1];
        if (flowers) {
          // In drifts, each of a kind, and never where it is trodden.
          if (!g.wild || g.tall < 0.2) return;
          const drift = noise(x / 11 + 40, z / 11, 91);
          if (drift < 0.62 || pick > (drift - 0.5) * 2) return;
          if (Math.floor(noise(x / 30, z / 30 + 9, 92) * 5.2) % 4 !== k) return;
          tall = Math.max(0.5, Math.min(1.2, g.tall * 1.9));
          wide = 0.45 + 0.25 * tall;
        } else {
          const d = tint(g, pick);
          colour = d.map((c) => c ** 2.2);
          // Short grass is as thick on the ground as long.
          wide = 0.95 + 0.25 * g.tall;
        }
        plant(t.matrices, count, x, z, g, wide, tall, turn);
        t.colours.set([colour[0], colour[1], colour[2], 1], count * 4);
        low = Math.min(low, g.y);
        high = Math.max(high, g.y);
        count++;
      });
      t.mesh.thinInstanceCount = count;
      t.mesh.setEnabled(count > 0);
      if (!count) return;
      t.mesh.thinInstanceBufferUpdated("matrix");
      t.mesh.thinInstanceBufferUpdated("color");
      t.mesh.setBoundingInfo(
        new BoundingInfo(
          new Vector3(x0 - 1.5, low - 0.6, z0 - 1.5),
          new Vector3(x0 + size + 1.5, high + 2.2, z0 + size + 1.5),
        ),
      );
    }
    // Moves the ring on to where the eye is, planting at most `most` new
    // tiles, nearest first. True once all of it stands.
    follow(x: number, z: number, most: number) {
      const { size } = this.ring,
        reach = this.ring.fade[1],
        inner = this.ring.rise?.[0] ?? -1,
        want: { a: number; b: number; k: number; d: number }[] = [],
        keep = new Set<number>();
      for (let a = Math.floor((x - reach) / size); a * size < x + reach; a++)
        for (let b = Math.floor((z - reach) / size); b * size < z + reach; b++) {
          const nx = Math.max(a * size - x, x - (a + 1) * size, 0),
            nz = Math.max(b * size - z, z - (b + 1) * size, 0),
            d = Math.hypot(nx, nz);
          if (d > reach) continue;
          // All of it nearer than where this ring starts.
          const fx = Math.max(x - a * size, (a + 1) * size - x),
            fz = Math.max(z - b * size, (b + 1) * size - z);
          if (Math.hypot(fx, fz) < inner) continue;
          for (let k = 0; k < this.kinds; k++) {
            const key = this.key(a, b, k);
            keep.add(key);
            if (!this.held.has(key)) want.push({ a, b, k, d });
          }
        }
      for (const [key, t] of this.held)
        if (!keep.has(key)) {
          this.held.delete(key);
          t.mesh.setEnabled(false);
          this.free.push(t);
        }
      want.sort((p, q) => p.d - q.d);
      for (const w of want.slice(0, most)) {
        // Each kind of flower has a mesh of its own.
        const i = this.free.findIndex((t) => t.mesh.metadata.kind === w.k),
          t = i >= 0 ? this.free.splice(i, 1)[0] : this.make(w.k);
        t.a = w.a;
        t.b = w.b;
        this.held.set(this.key(w.a, w.b, w.k), t);
        this.fill(t, w.k);
      }
      return want.length <= most;
    }
    dispose() {
      for (const t of [...this.held.values(), ...this.free]) t.mesh.dispose();
      for (const m of this.materials) m.dispose();
    }
  }
  const last = { x: Infinity, z: Infinity, done: false };
  let turn = 0,
    begun = false,
    set = "";
  scene.onBeforeRenderObservable.add(() => {
    if (!begun || !layers.length) return;
    const { x, z } = shared.eye;
    if (last.done && Math.hypot(x - last.x, z - last.z) < 1.5) return;
    if (Math.hypot(x - last.x, z - last.z) > 1.5) {
      last.x = x;
      last.z = z;
      last.done = false;
      turn = 0;
    }
    // A ring a frame, the near one first.
    const layer = layers[turn % layers.length];
    if (layer.follow(x, z, layer.ring.size > 10 ? 1 : 3)) turn++;
    if (turn >= layers.length) last.done = true;
  });
  return {
    // All of it at once, before a place is first shown.
    begin(x: number, z: number) {
      begun = true;
      if (Math.hypot(x - last.x, z - last.z) < 30) return;
      for (const l of layers) l.follow(x, z, Infinity);
      last.x = x;
      last.z = z;
      last.done = true;
    },
    quality(q: Quality) {
      const reach = q.grass ? q.meadow : 0,
        now = reach + "/" + q.foliage;
      if (now === set) return;
      set = now;
      for (const l of layers) l.dispose();
      layers = rings(reach, q.foliage).map((r, i) => new Layer(r, 200 + i * 10));
      shared.meadow = layers.length ? reach : 0;
      if (begun && Number.isFinite(last.x)) {
        const { x, z } = last;
        last.x = Infinity;
        this.begin(x, z);
      }
    },
    dispose() {
      for (const l of layers) l.dispose();
      layers = [];
    },
  };
}
// A clump's own colour: the sward's, some of it drier and some of it lusher.
function tint(g: Growth, pick: number): Rgb {
  const c = g.colour,
    k = 0.9 + ((pick * 7.7) % 1) * 0.2;
  if (g.wild && pick < 0.1) return [c[0] * 1.32 * k, c[1] * 1.08 * k, c[2] * k];
  if (g.wild && pick > 0.82) return [c[0] * 0.86 * k, c[1] * 0.97 * k, c[2] * 0.85 * k];
  return [c[0] * k, c[1] * k, c[2] * k];
}
// A clump's place: upright whatever the slope, its foot laid along it.
function plant(
  out: Float32Array,
  i: number,
  x: number,
  z: number,
  g: Growth,
  wide: number,
  tall: number,
  turn: number,
) {
  const c = Math.cos(turn) * wide,
    s = Math.sin(turn) * wide,
    o = i * 16;
  out[o] = c;
  out[o + 1] = c * g.gx - s * g.gz;
  out[o + 2] = -s;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = tall;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = s;
  out[o + 9] = s * g.gx + c * g.gz;
  out[o + 10] = c;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = g.y - 0.02;
  out[o + 14] = z;
  out[o + 15] = 1;
}
