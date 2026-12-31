import { Color3, Mesh, Scene, VertexData } from "@babylonjs/core";
import type { Box } from "./world";
import { leafy, type Chunk } from "./district";
import { finishOf, washFor } from "./materials";
import { plantMaterial } from "./natureVisuals";

// The towns from afar. Every building too far off to be drawn in detail
// (src/babylon.ts `stream`) is still there, as a plain block with its walls'
// and roof's colours and rows of small windows, paling into the haze with
// the hills behind it. A whole town is one mesh and one draw call: its
// blocks lie chunk by chunk in the index, and the chunks standing in detail
// are left out of it.

// A chunk's blocks as geometry: positions, normals, colours, whether each
// corner is on a house wall, and triangles.
export type Blocks = {
  p: number[];
  n: number[];
  c: number[];
  a: number[];
  i: number[];
  // Each chunk's run of the index, by its id.
  runs: Map<string, [number, number]>;
};
// Worth showing from afar: buildings, their pitched roofs and the towers'
// tops, not stalls, steps and posts, nor trees, which are drawn as such.
export const showsFar = (b: Box) => {
  const least = Math.min(b.w, b.d),
    most = Math.max(b.w, b.d);
  if (most > 60) return false;
  if (b.angle) return most > 3 && least > 1.5;
  return (
    b.y + b.h / 2 > 3.4 && ((b.h >= 1.1 && least >= 2) || (b.h >= 6 && most > 4))
  );
};
const linear = (hex: string) => {
  const c = Color3.FromHexString(hex).toLinearSpace();
  return [c.r, c.g, c.b];
};
// `roof` is the colour of the town's flat roofs and `slope` of its slabs.
export function blocksOf(
  chunks: Iterable<Chunk>,
  roof = "#8f4b38",
  slope = roof,
): Blocks {
  const g: Blocks = { p: [], n: [], c: [], a: [], i: [], runs: new Map() },
    top = linear(roof),
    tilted = linear(slope);
  for (const c of chunks) {
    const from = g.i.length;
    for (const b of c.solid) if (showsFar(b) && !leafy.has(b)) block(g, b, top, tilted);
    if (g.i.length > from) g.runs.set(c.id, [from, g.i.length]);
  }
  return g;
}
// The tone the plaster's grain gives it, the rubble storey's own, and twice
// how high that stands.
const plaster = [0.88, 0.8, 0.68],
  stones = [0.33, 0.335, 0.325],
  rubble = 6.2;
function block(g: Blocks, b: Box, top: number[], tilted: number[]) {
  const house = !b.angle && b.h >= 5.5 && Math.min(b.w, b.d) >= 3,
    green = /^#(557d64|658f74)$/.test(b.colour),
    keep = finishOf(b) === "keep",
    plain = linear(b.colour).map((c) => c * (green ? 1 : 0.95)),
    // Close by the plaster is stained and shaded by its own grain and the
    // walls stand on a storey of rubble stone: the same on the whole here,
    // so that a street does not change colour as it comes into detail.
    wall =
      house && !keep
        ? washFor(b.colour).map((c, i) => c * plaster[i])
        : plain,
    // How far up the rubble goes, from the middle of the wall.
    course = house && !keep && !b.cross ? rubble / b.h - 1 : -1,
    lid = b.angle ? tilted : house && b.h < 16 && !green ? top : plain,
    cos = Math.cos(b.angle),
    sin = Math.sin(b.angle);
  // From the box's own axes to the world: tilted about its width, then
  // turned a quarter when it lies across.
  const turn = (x: number, y: number, z: number) => {
    const v = y * cos - z * sin,
      w = y * sin + z * cos;
    return b.cross ? [w, v, -x] : [x, v, w];
  };
  const face = (
    n: number[],
    u: number[],
    v: number[],
    colour: number[],
    lo = -1,
    hi = 1,
  ) => {
    const half = [b.w / 2, b.h / 2, b.d / 2],
      k = g.p.length / 3,
      normal = turn(n[0], n[1], n[2]);
    for (const [s, t] of [
      [-1, lo],
      [1, lo],
      [1, hi],
      [-1, hi],
    ]) {
      const at = turn(
        (n[0] + u[0] * s + v[0] * t) * half[0],
        (n[1] + u[1] * s + v[1] * t) * half[1],
        (n[2] + u[2] * s + v[2] * t) * half[2],
      );
      g.p.push(b.x + at[0], b.y + at[1], b.z + at[2]);
      g.n.push(...normal);
      // Darker towards the street, as the walls themselves are.
      const foot = n[1] ? 1 : at[1] < 0 && !b.angle ? 0.72 : 1;
      g.c.push(colour[0] * foot, colour[1] * foot, colour[2] * foot, 1);
      g.a.push(house && !n[1] ? 1 : 0, 0);
    }
    // Wound to face outwards along the normal.
    const out =
      n[0] * (u[1] * v[2] - u[2] * v[1]) +
      n[1] * (u[2] * v[0] - u[0] * v[2]) +
      n[2] * (u[0] * v[1] - u[1] * v[0]);
    if (out > 0) g.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
    else g.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  face([0, 1, 0], [1, 0, 0], [0, 0, 1], lid);
  for (const s of [-1, 1])
    for (const [n, u] of [
      [
        [s, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, s],
        [1, 0, 0],
      ],
    ]) {
      if (course > -1) face(n, u, [0, 1, 0], stones, -1, course);
      face(n, u, [0, 1, 0], wall, course);
    }
}
// The index with some chunks' runs left out.
export function without(g: Blocks, hidden: ReadonlySet<string>) {
  let n = 0;
  for (const [id, [a, b]] of g.runs) if (!hidden.has(id)) n += b - a;
  const out = new Uint32Array(n);
  let at = 0;
  for (const [id, [a, b]] of g.runs)
    if (!hidden.has(id)) for (let k = a; k < b; k++) out[at++] = g.i[k];
  return out;
}

export function createFarTowns(
  scene: Scene,
  towns: { chunks: Iterable<Chunk>; roof?: string; slope?: string }[],
) {
  const material = plantMaterial(
    scene,
    "far.town",
    { town: true, haze: true },
    0.92,
  );
  material.environmentIntensity = 0.35;
  const list = towns.map(({ chunks, roof, slope }, i) => {
    const g = blocksOf(chunks, roof, slope),
      m = new Mesh("far.town." + i, scene),
      vd = new VertexData();
    vd.positions = g.p;
    vd.normals = g.n;
    vd.colors = g.c;
    vd.indices = g.i;
    vd.applyToMesh(m, true);
    m.setVerticesData("nature", new Float32Array(g.a), false, 2);
    m.material = material;
    m.isPickable = false;
    m.freezeWorldMatrix();
    return { g, m, shown: "" };
  });
  return {
    // Leaves out the chunks that stand in detail.
    hide(loaded: ReadonlySet<string>) {
      for (const t of list) {
        const mine = [...t.g.runs.keys()].filter((id) => loaded.has(id)),
          key = mine.join(" ");
        if (key === t.shown) continue;
        t.shown = key;
        const index = without(t.g, loaded);
        t.m.setEnabled(index.length > 0);
        if (index.length) {
          t.m.setIndices(index, t.g.p.length / 3, true);
        }
      }
    },
    dispose() {
      for (const t of list) t.m.dispose();
    },
  };
}
