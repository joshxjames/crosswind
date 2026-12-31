import {
  Constants,
  Mesh,
  RawTexture,
  Scene,
  Texture,
  VertexData,
  type AbstractMesh,
} from "@babylonjs/core";
import { closedAt, paintRoof, roof } from "./canopy";
import { chores } from "./chores";
import { logsOf } from "./logs";
import {
  beyond,
  cover,
  heightAt,
  landAt,
  stands,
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
import { plantMaterial, shared } from "./natureVisuals";
import { createTrees, lyingOf, standing, type Standing } from "./treeVisuals";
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

const kinds: TreeKind[] = [
  "oak",
  "beech",
  "pine",
  "poplar",
  "bush",
  "highoak",
  "highbeech",
  "fir",
  "birch",
  "sapling",
  "hazel",
];
// How far the low growth of a wood is worth setting out, and how a wood thins
// from where its trees are a few dots high.
const lowReach = 150;
const thinned = (d: number) =>
  d < 240 ? 1 : Math.max(0.34, 1 - ((d - 240) / 300) * 0.66);
// Trees are set out afresh when the eye has gone this far, for all that may
// come into reach until the next time.
const stride = 20,
  slack = 46;
export function createCountry(
  scene: Scene,
  options: { cast?: (m: AbstractMesh) => void } = {},
) {
  const all: Mesh[] = [];
  const land = plantMaterial(
    scene,
    "nature.terrain",
    { terrain: true, haze: true, far: true, shade: true },
    0.95,
  );
  land.environmentIntensity = 0.62;
  // The sky's light by the ground's own bumps, not the slope of its corners.
  land.forceIrradianceInFragment = true;
  shared.relief = createRelief(scene);
  // The roof of the woods: open sky until it has been worked out.
  const over = new RawTexture(
    new Uint8Array(roof.w * roof.h),
    roof.w,
    roof.h,
    Constants.TEXTUREFORMAT_R,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  over.name = "nature.roof";
  over.wrapU = over.wrapV = Texture.CLAMP_ADDRESSMODE;
  shared.roof = over;
  chores.add(
    "roof",
    (function* () {
      over.update(yield* paintRoof());
    })(),
  );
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
  let begun = false;
  const trees = createTrees(scene, {
    cast: options.cast,
    // Grown while the menu is up: set out about wherever the eye then is.
    grown: () => begun && settle(shared.eye.x, shared.eye.z),
  });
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
  // to be set out for a new place, one a frame.
  const centre = { x: Infinity, z: Infinity };
  const everything = [...kinds, "log", "stump", "park", "shrub", "far0", "far1"];
  let todo: string[] = [];
  const known = new Map<Tree, Standing>(),
    inner = { x: Infinity, z: Infinity };
  function plant(kind: string) {
    if (kind.startsWith("far")) return trees.plantFar(Number(kind[3]));
    const { x, z } = centre;
    let list = trees.town(kind);
    if (kind === "log" || kind === "stump") {
      list = [];
      if (cover.density > 0)
        for (const { a, b } of tilesAbout(x, z, lowReach))
          if (treesKnown(a, b))
            for (const l of logsOf(a, b))
              if (l.kind === kind && Math.hypot(l.x - x, l.z - z) < lowReach)
                list.push(lyingOf(l));
    } else if (kinds.includes(kind as TreeKind)) {
      list = [];
      const reach =
        kind === "sapling" || kind === "hazel" ? lowReach + slack : treeReach;
      for (const { a, b } of tilesAbout(x, z, reach)) {
        if (!treesKnown(a, b)) continue;
        for (const t of treesOf(a, b)) {
          if (t.kind !== kind || !stands(t)) continue;
          const d = Math.hypot(t.x - x, t.z - z);
          if (d > reach || (t.wood && (t.rank * 7.3) % 1 > thinned(d))) continue;
          let s = known.get(t);
          if (!s) known.set(t, (s = standing(t)));
          list.push(s);
        }
      }
    }
    trees.plant(kind, list, centre, slack);
  }
  // All of them at once.
  function settle(x: number, z: number) {
    centre.x = x;
    centre.z = z;
    todo = [];
    everything.forEach(plant);
    trees.update();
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
    grew = false;
  scene.onBeforeRenderObservable.add(() => {
    const { x, z } = shared.eye;
    frame++;
    // Into and out of a wood the air changes over a few steps.
    if (frame % 4 === 1) {
      const now = beyond(x, z) > 0 ? closedAt(x, z) : 0,
        was = shared.woods.x;
      shared.woods.x =
        Math.abs(x - inner.x) + Math.abs(z - inner.z) > 25
          ? now
          : was + (now - was) * 0.12;
      inner.x = x;
      inner.z = z;
    }
    if (!begun) return;
    trees.update();
    if (frame % 3 === 0 && waiting.length) {
      // Near ones cannot wait; the rest of the world comes when it can.
      nextTile(x, z, Infinity);
      return;
    }
    if (!todo.length) {
      if (Math.hypot(x - centre.x, z - centre.z) > stride) {
        centre.x = x;
        centre.z = z;
        todo = [...everything];
      } else if (cover.density > 0 && grow(x, z)) grew = true;
      else if (grew) {
        // More of the forest has been worked out since.
        grew = false;
        todo = [...everything];
      }
    }
    const kind = todo.shift();
    if (kind) plant(kind);
  });
  let density = -1;
  return {
    perches: trees.perches,
    sizeOf: trees.sizeOf,
    boughs: trees.boughs,
    // The shrubs in the towns' squares.
    shrubs(list: Parameters<typeof trees.shrubs>[0]) {
      trees.shrubs(list);
      if (begun) plant("shrub");
    },
    // Everything near a point made at once, before it is first shown there.
    begin(x: number, z: number) {
      begun = true;
      while (nextTile(x, z, atOnce));
      if (Math.hypot(x - centre.x, z - centre.z) < stride * 1.8) return;
      while (cover.density > 0 && grow(x, z));
      settle(x, z);
    },
    quality(q: Quality) {
      const reaches = trees.range(q);
      if (q.trees === density && !reaches) return;
      density = cover.density = q.trees;
      if (!begun) return;
      const { x, z } = centre;
      if (Number.isFinite(x)) {
        while (cover.density > 0 && grow(x, z));
        settle(x, z);
      } else this.begin(shared.eye.x, shared.eye.z);
    },
    dispose() {
      for (const m of all) m.dispose();
      trees.dispose();
    },
  };
}
