import {
  Mesh,
  Scene,
  VertexData,
  type AbstractMesh,

} from "@babylonjs/core";
import {
  beyond,
  cover,
  heightAt,
  landAt,
  treeReach,
  treesKnown,
  treesOf,
  treeSpan,
  type Tree,
  type TreeKind,
} from "./nature";
import { grid, heights } from "./highland";
import { place, rim, triangulate } from "./highlandMesh";
import { createRelief } from "./highlandShade";
import { edge, roadDistance, spurDistance } from "./realm";
import { cell, lattice, node, sheer } from "./terrain";
import {
  compose,
  plantMaterial,
  shared,
  treeModel,
  type Rgb,
} from "./natureVisuals";
import { scatter } from "./scatter";
import { InView } from "./inView";
import type { Quality } from "./quality";

// Drawing the open country: the land the player walks on, the hills and
// mountains past it, the road, and the trees about the eye. The land is
// drawn from the very triangles that are walked on (src/terrain.ts), in
// tiles made nearest first, the rest one at a time while the game runs, so
// a far city costs nothing to load beside. Trees follow the eye: detailed
// ones close by, plain ones to the edge of sight.

// Tiles across the playable land and along it, and lattice squares in each.
const across = 4,
  down = 6;
const width = (edge.x1 - edge.x0) / cell / across,
  depth = (edge.z1 - edge.z0) / cell / down;
// Tiles this near are made before the first frame.
const atOnce = 230;
const roadAt = (x: number, z: number) =>
  Math.min(99, roadDistance(x, z), spurDistance(x, z));

type Patch = { p: number[]; n: number[]; c: number[]; a: number[]; i: number[] };
const patch = (): Patch => ({ p: [], n: [], c: [], a: [], i: [] });
// A corner of the land with its slope and what grows on it.
function corner(
  g: Patch,
  x: number,
  y: number,
  z: number,
  gx: number,
  gz: number,
) {
  const l = Math.hypot(gx, 1, gz),
    land = landAt(x, z, y, Math.hypot(gx, gz));
  g.p.push(x, y, z);
  g.n.push(-gx / l, 1 / l, -gz / l);
  g.c.push(land.forest, land.farm, land.wet, 1);
  g.a.push(roadAt(x, z), 0);
  return g.p.length / 3 - 1;
}
// One tile of the lattice as triangles, or nothing where a town covers it.
// Along the quays, where the ground drops sheer, its squares are cut finer.
export function landTile(a: number, b: number): Patch | undefined {
  const g = patch(),
    i0 = edge.x0 / cell + a * width,
    j0 = edge.z0 / cell + b * depth,
    row = width + 1,
    at = new Int32Array(row * (depth + 1)).fill(-1);
  const point = (i: number, j: number) => {
    const k = (j - j0) * row + i - i0;
    if (at[k] >= 0) return at[k];
    return (at[k] = corner(
      g,
      i * cell,
      node(i, j),
      j * cell,
      (node(i + 1, j) - node(i - 1, j)) / (2 * cell),
      (node(i, j + 1) - node(i, j - 1)) / (2 * cell),
    ));
  };
  for (let j = j0; j < j0 + depth; j++)
    for (let i = i0; i < i0 + width; i++) {
      const x = i * cell,
        z = j * cell,
        corners = [
          [x, z],
          [x + cell, z],
          [x, z + cell],
          [x + cell, z + cell],
        ];
      if (corners.every(([u, v]) => beyond(u, v) <= 0)) continue;
      if (corners.some(([u, v]) => sheer(u, v))) {
        fine(g, x, z);
        continue;
      }
      const p00 = point(i, j),
        p10 = point(i + 1, j),
        p01 = point(i, j + 1),
        p11 = point(i + 1, j + 1);
      g.i.push(p00, p10, p11, p00, p11, p01);
    }
  return g.i.length ? g : undefined;
}
function fine(g: Patch, x: number, z: number) {
  const n = 2,
    s = cell / n,
    h = (u: number, v: number) =>
      sheer(u, v) ? heightAt(u, v) : lattice(u, v).h,
    ids: number[] = [];
  for (let v = 0; v <= n; v++)
    for (let u = 0; u <= n; u++) {
      const px = x + u * s,
        pz = z + v * s;
      ids.push(
        corner(
          g,
          px,
          h(px, pz),
          pz,
          (h(px + 1, pz) - h(px - 1, pz)) / 2,
          (h(px, pz + 1) - h(px, pz - 1)) / 2,
        ),
      );
    }
  for (let v = 0; v < n; v++)
    for (let u = 0; u < n; u++) {
      const k = v * (n + 1) + u,
        [p00, p10, p01, p11] = [k, k + 1, k + n + 1, k + n + 2].map(
          (m) => ids[m],
        );
      g.i.push(p00, p10, p11, p00, p11, p01);
    }
}
// The hills and mountains past the edge of the playable land, in wedges
// round it, so that those behind the player are not drawn.
export const wedges = 12;
export function farLand(): Patch[] {
  const h = heights(),
    { points, triangles } = triangulate(h),
    cx = (edge.x0 + edge.x1) / 2,
    cz = (edge.z0 + edge.z1) / 2,
    masks = new Float32Array(points.length * 3),
    normals = new Float32Array(points.length * 3),
    n = grid.size + 1;
  points.forEach((k, p) => {
    const { x, z } = place(k),
      i = k % n,
      j = Math.floor(k / n),
      gx =
        (h[i < n - 1 ? k + 1 : k] - h[i ? k - 1 : k]) / (2 * grid.cell),
      gz =
        (h[j < n - 1 ? k + n : k] - h[j ? k - n : k]) / (2 * grid.cell),
      l = Math.hypot(gx, 1, gz),
      land = landAt(x, z, h[k], Math.hypot(gx, gz));
    masks.set([land.forest, land.farm, land.wet], p * 3);
    normals.set([-gx / l, 1 / l, -gz / l], p * 3);
  });
  const out = Array.from({ length: wedges }, patch),
    seen = out.map(() => new Map<number, number>());
  const wedge = (x: number, z: number) =>
    Math.floor(
      ((Math.atan2(z - cz, x - cx) / Math.PI + 1) / 2) * wedges * 0.99999,
    );
  const corner = (w: number, p: number) => {
    const g = out[w],
      had = seen[w].get(p);
    if (had !== undefined) return had;
    const { x, z } = place(points[p]),
      at = g.p.length / 3;
    g.p.push(x, h[points[p]], z);
    g.n.push(normals[p * 3], normals[p * 3 + 1], normals[p * 3 + 2]);
    g.c.push(masks[p * 3], masks[p * 3 + 1], masks[p * 3 + 2], 1);
    g.a.push(roadAt(x, z), 1);
    seen[w].set(p, at);
    return at;
  };
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => place(points[triangles[t + q]])),
      w = wedge((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
    out[w].i.push(
      corner(w, triangles[t]),
      corner(w, triangles[t + 1]),
      corner(w, triangles[t + 2]),
    );
  }
  // A lip tucked under the border, so no gap shows between the two.
  const border = rim();
  border.forEach((k, q) => {
    const a = place(k),
      b = place(border[(q + 1) % border.length]),
      g = out[wedge((a.x + b.x) / 2, (a.z + b.z) / 2)],
      at = g.p.length / 3;
    for (const [e, down] of [
      [a, 0],
      [b, 0],
      [a, 6],
      [b, 6],
    ] as const) {
      const x = e.x + (cx - e.x) * (down ? 0.02 : 0),
        z = e.z + (cz - e.z) * (down ? 0.02 : 0);
      g.p.push(x, heightAt(e.x, e.z) - down, z);
      g.n.push(0, 1, 0);
      g.c.push(0, 0, 0, 1);
      g.a.push(99, 0);
    }
    g.i.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    g.i.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  });
  return out;
}

// Places near the top of a tree model where a bird can sit: leaves that
// face the sky with nothing over them. In the model's own metres, with how
// far each bends in the wind.
export type TreePerch = { x: number; y: number; z: number; sway: number };
export function perchesOf(g: { p: number[]; n: number[]; a: number[] }) {
  const all: TreePerch[] = [];
  let top = 0;
  for (let i = 0; i < g.p.length / 3; i++) top = Math.max(top, g.p[i * 3 + 1]);
  for (let i = 0; i < g.p.length / 3; i++) {
    const y = g.p[i * 3 + 1];
    if (g.a[i * 2] !== 1 || g.n[i * 3 + 1] < 0.5 || y < top * 0.6) continue;
    all.push({
      x: g.p[i * 3],
      y,
      z: g.p[i * 3 + 2],
      sway: g.a[i * 2 + 1] * treeWind,
    });
  }
  // Not one under another.
  return all.filter(
    (p) =>
      !all.some((o) => o.y > p.y + 0.3 && Math.hypot(o.x - p.x, o.z - p.z) < 0.7),
  );
}
// How far the trees sway: metres for each unit of the model's bend.
const treeWind = 0.35;

// How near the eye trees cast shadows, and how near they are drawn in full.
const close = 52,
  near = 135;
const kinds: TreeKind[] = ["oak", "beech", "pine", "poplar", "bush"];
export function createCountry(
  scene: Scene,
  options: { cast?: (m: AbstractMesh) => void } = {},
) {
  const all: Mesh[] = [];
  const land = plantMaterial(
    scene,
    "nature.terrain",
    { terrain: true, haze: true, far: true },
    0.95,
  );
  land.environmentIntensity = 0.62;
  // The sky's light by the ground's own bumps, not the slope of its corners.
  land.forceIrradianceInFragment = true;
  shared.relief = createRelief(scene);
  function lay(name: string, g: Patch) {
    const m = new Mesh(name, scene),
      vd = new VertexData();
    vd.positions = g.p;
    vd.normals = g.n;
    vd.colors = g.c;
    vd.indices = g.i;
    vd.applyToMesh(m);
    m.setVerticesData("nature", new Float32Array(g.a), false, 2);
    m.material = land;
    m.isPickable = false;
    m.receiveShadows = true;
    m.freezeWorldMatrix();
    all.push(m);
    return m;
  }
  for (const g of farLand()) lay("nature.hills", g);
  const waiting: { a: number; b: number; x: number; z: number }[] = [];
  for (let a = 0; a < across; a++)
    for (let b = 0; b < down; b++)
      waiting.push({
        a,
        b,
        x: edge.x0 + (a + 0.5) * width * cell,
        z: edge.z0 + (b + 0.5) * depth * cell,
      });
  const apart = (t: { x: number; z: number }, x: number, z: number) =>
    Math.max(
      Math.abs(t.x - x) - (width * cell) / 2,
      Math.abs(t.z - z) - (depth * cell) / 2,
    );
  // The nearest tile still to come, if within `reach`.
  function nextTile(x: number, z: number, reach: number) {
    let best = -1,
      least = reach;
    waiting.forEach((t, i) => {
      const d = apart(t, x, z);
      if (d < least) {
        least = d;
        best = i;
      }
    });
    if (best < 0) return false;
    const [t] = waiting.splice(best, 1),
      g = landTile(t.a, t.b);
    if (g) lay("nature.land", g);
    return true;
  }

  // ---- Trees ----
  const treeMat = plantMaterial(scene, "nature.trees", {
    wind: treeWind,
    leaf: true,
    haze: true,
    far: true,
  });
  // Sun through the crowns: far trees only on the higher presets.
  scatter(treeMat, "leaf", { from: 2 });
  const perches = {} as Record<TreeKind, TreePerch[]>,
    sizes = {} as Record<TreeKind, { tall: number; wide: number }>;
  const models = kinds.map((kind) => {
    // The two nearer sizes are the same tree, so none changes shape close by.
    const full = treeModel(kind, 1);
    perches[kind] = perchesOf(full);
    const size = { tall: 0, wide: 0 };
    for (let i = 0; i < full.p.length; i += 3) {
      size.tall = Math.max(size.tall, full.p[i + 1]);
      size.wide = Math.max(size.wide, Math.hypot(full.p[i], full.p[i + 2]));
    }
    sizes[kind] = size;
    return [full, full, treeModel(kind, 0)].map((g, tier) => {
      const m = g.apply(new Mesh(`nature.${kind}.${tier}`, scene));
      m.isPickable = false;
      m.material = treeMat;
      m.alwaysSelectAsActiveMesh = true;
      m.setEnabled(false);
      if (!tier && kind !== "bush") options.cast?.(m);
      all.push(m);
      return m;
    });
  });
  // The trees about, of which only those in view are drawn (src/inView.ts).
  const forest = new InView();
  function fill(m: Mesh, set: Tree[], kind: TreeKind) {
    const matrices = new Float32Array(set.length * 16),
      colours = new Float32Array(set.length * 4);
    set.forEach((t, i) => {
      const s = t.scale,
        tall = s * (0.9 + ((t.turn * 37) % 1) * 0.2);
      compose(matrices, i, t.x, t.y - 0.1, t.z, s, tall, t.turn);
      // Some crowns run yellower or darker; a few turn early.
      const pick = (t.rank * 97.3) % 1;
      const tint: Rgb =
        kind !== "pine" && pick > 0.93
          ? [1.35, 1.05, 0.55]
          : pick > 0.6
            ? [1.08, 1.06, 0.86]
            : pick < 0.25
              ? [0.82, 0.9, 0.85]
              : [1, 1, 1];
      colours.set([...tint, 1], i * 4);
    });
    const { tall, wide } = sizes[kind];
    forest.set(m, matrices, colours, tall, wide);
  }
  // Tiles of the forest within sight of a point, nearest first.
  function tilesAbout(x: number, z: number, reach: number) {
    const out: { a: number; b: number; d: number }[] = [];
    for (
      let a = Math.floor((x - reach) / treeSpan);
      a <= (x + reach) / treeSpan;
      a++
    )
      for (
        let b = Math.floor((z - reach) / treeSpan);
        b <= (z + reach) / treeSpan;
        b++
      ) {
        const d = Math.hypot(
          Math.max(a * treeSpan - x, x - (a + 1) * treeSpan, 0),
          Math.max(b * treeSpan - z, z - (b + 1) * treeSpan, 0),
        );
        if (d < reach) out.push({ a, b, d });
      }
    return out.sort((p, q) => p.d - q.d);
  }
  // Where the trees now standing were gathered about, and the kinds still
  // to be set out for a new place: one a frame, all of its sizes together,
  // so that none is seen twice or not at all.
  const centre = { x: Infinity, z: Infinity };
  let todo: TreeKind[] = [];
  function plant(kind: TreeKind) {
    const sets: Tree[][] = [[], [], []],
      { x, z } = centre;
    for (const { a, b } of tilesAbout(x, z, treeReach)) {
      if (!treesKnown(a, b)) continue;
      for (const t of treesOf(a, b)) {
        if (t.kind !== kind || t.rank >= cover.density) continue;
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < treeReach) sets[d < close ? 0 : d < near ? 1 : 2].push(t);
      }
    }
    models[kinds.indexOf(kind)].forEach((m, tier) => fill(m, sets[tier], kind));
  }
  // Works out one more tile of forest, if one within sight is not known.
  function grow(x: number, z: number) {
    const t = tilesAbout(x, z, treeReach + 60).find(
      (q) => !treesKnown(q.a, q.b),
    );
    if (t) treesOf(t.a, t.b);
    return !!t;
  }
  let frame = 0,
    begun = false;
  scene.onBeforeRenderObservable.add(() => {
    const { x, z } = shared.eye;
    frame++;
    if (!begun) return;
    forest.update();
    if (frame % 3 === 0 && waiting.length) {
      // Near ones cannot wait; the rest of the world comes when it can.
      nextTile(x, z, Infinity);
      return;
    }
    if (cover.density <= 0) return;
    if (!todo.length && Math.hypot(x - centre.x, z - centre.z) > 22) {
      if (grow(x, z) && Math.hypot(x - centre.x, z - centre.z) < 90) return;
      centre.x = x;
      centre.z = z;
      todo = [...kinds];
    }
    const kind = todo.shift();
    if (kind) plant(kind);
  });
  let density = -1;
  return {
    perches,
    // Everything near a point made at once, before it is first shown there.
    begin(x: number, z: number) {
      begun = true;
      while (nextTile(x, z, atOnce));
      if (cover.density <= 0) return;
      if (Math.hypot(x - centre.x, z - centre.z) < 60) return;
      while (grow(x, z));
      centre.x = x;
      centre.z = z;
      todo = [];
      kinds.forEach(plant);
    },
    quality(q: Quality) {
      if (q.trees === density) return;
      density = cover.density = q.trees;
      if (density <= 0)
        for (const m of models.flat())
          forest.set(m, new Float32Array(0), new Float32Array(0), 0, 0);
      else if (begun) {
        todo = [];
        const { x, z } = centre;
        centre.x = Infinity;
        this.begin(Number.isFinite(x) ? x : shared.eye.x, z);
      }
    },
    dispose() {
      for (const m of all) m.dispose();
    },
  };
}
