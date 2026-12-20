import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { modelRig, parseModel } from "../../src/characterRig";
import { figureGeometry, outfits } from "../../src/figure";
import {
  makeRig,
  rotate,
  type Rig,
  type Solved,
  type Vec,
} from "../../src/skeleton";
import { figureSurface, modelSurface, type Surface } from "../../src/surface";

// Test helper: each figure's surface as the game fits gear to it (the
// imported models with the hood the hero wears), skinned for a pose the
// way the renderer skins it, and how far points are from it.
const dir = resolve(__dirname, "../../assets/models/characters");
export type Worn = {
  name: string;
  rig: Rig;
  surface: Surface;
  // What the baldric is laid on: the generated hero's goes under its
  // cloak, as the game lays it.
  under: Surface;
};
export function wornFigures(): Worn[] {
  const out = ["ranger", "rangerf", "peasant", "peasantf"].map((name) => {
    const model = parseModel(
      new Uint8Array(readFileSync(resolve(dir, name + ".glb"))),
    );
    const rig = modelRig(model);
    const surface = modelSurface(model, rig, ["hood"]);
    return { name, rig, surface, under: surface };
  });
  const rig = makeRig();
  out.push({
    name: "procedural",
    rig,
    surface: figureSurface(rig, figureGeometry(rig, outfits.hero)),
    under: figureSurface(
      rig,
      figureGeometry(rig, { ...outfits.hero, cloak: undefined }),
    ),
  });
  return out;
}
// Every vertex skinned for a pose, three numbers to a vertex.
export function skinned(s: Surface, solved: Solved) {
  const n = s.bone.length,
    out = new Float64Array(n * 3);
  for (let v = 0; v < n; v++) {
    const p: Vec = [s.bind[v * 3], s.bind[v * 3 + 1], s.bind[v * 3 + 2]];
    for (let k = 0; k < 4; k++) {
      const w = s.weights[v * 4 + k];
      if (w <= 0) continue;
      const j = s.joints[v * 4 + k],
        r = rotate(solved.turn[j], s.local(j, p));
      for (let c = 0; c < 3; c++)
        out[v * 3 + c] += w * (solved.at[j][c] + r[c]);
    }
  }
  return out;
}
// A bind position with its bones, skinned for a pose.
export function skinPoint(
  s: Surface,
  solved: Solved,
  bind: Vec,
  joints: number[],
  weights: number[],
): Vec {
  const out: Vec = [0, 0, 0];
  joints.forEach((j, k) => {
    const r = rotate(solved.turn[j], s.local(j, bind));
    for (let c = 0; c < 3; c++) out[c] += weights[k] * (solved.at[j][c] + r[c]);
  });
  return out;
}
// Nearest distance from p to the triangles kept (by their corners'
// strongest bones), skinned at `at`; Infinity past `reach`.
export function nearestTo(
  s: Surface,
  at: Float64Array,
  p: Vec,
  bones: number[],
  reach = 0.15,
) {
  let best = Infinity;
  const t = s.triangles;
  const corner = (v: number): Vec => [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]];
  for (let i = 0; i < t.length; i += 3) {
    const c = [t[i], t[i + 1], t[i + 2]];
    if (!c.every((v) => bones.includes(s.bone[v]))) continue;
    const a = corner(c[0]);
    if (
      Math.abs(a[0] - p[0]) > reach ||
      Math.abs(a[1] - p[1]) > reach ||
      Math.abs(a[2] - p[2]) > reach
    )
      continue;
    best = Math.min(best, triangle(p, a, corner(c[1]), corner(c[2])));
  }
  return best;
}
// Distance from a point to a triangle (Ericson, Real-Time Collision
// Detection 5.1.5).
function triangle(p: Vec, a: Vec, b: Vec, c: Vec) {
  const sub = (x: Vec, y: Vec): Vec => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  const dot = (x: Vec, y: Vec) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const ab = sub(b, a),
    ac = sub(c, a),
    ap = sub(p, a);
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  const len = (q: Vec) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const at = (u: number, v: number): Vec => [
    a[0] + ab[0] * u + ac[0] * v,
    a[1] + ab[1] * u + ac[1] * v,
    a[2] + ab[2] * u + ac[2] * v,
  ];
  if (d1 <= 0 && d2 <= 0) return len(a);
  const bp = sub(p, b),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return len(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(at(d1 / (d1 - d3), 0));
  const cp = sub(p, c),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return len(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(at(0, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return len([
      b[0] + (c[0] - b[0]) * w,
      b[1] + (c[1] - b[1]) * w,
      b[2] + (c[2] - b[2]) * w,
    ]);
  }
  const den = 1 / (va + vb + vc);
  return len(at(vb * den, vc * den));
}
// How far along a ray from `from` the triangles kept, skinned at `at`, are
// first met; Infinity if not within `far`.
export function castAt(
  s: Surface,
  at: Float64Array,
  from: Vec,
  dir: Vec,
  bones: number[],
  far = 0.1,
) {
  let best = Infinity;
  const t = s.triangles;
  for (let i = 0; i < t.length; i += 3) {
    const c = [t[i], t[i + 1], t[i + 2]];
    const a = c[0] * 3,
      b = c[1] * 3,
      d = c[2] * 3;
    if (
      Math.abs(at[a] - from[0]) > far + 0.1 ||
      Math.abs(at[a + 1] - from[1]) > far + 0.1 ||
      Math.abs(at[a + 2] - from[2]) > far + 0.1
    )
      continue;
    if (!c.every((v) => bones.includes(s.bone[v]))) continue;
    const e1: Vec = [
        at[b] - at[a],
        at[b + 1] - at[a + 1],
        at[b + 2] - at[a + 2],
      ],
      e2: Vec = [at[d] - at[a], at[d + 1] - at[a + 1], at[d + 2] - at[a + 2]];
    const p: Vec = [
      dir[1] * e2[2] - dir[2] * e2[1],
      dir[2] * e2[0] - dir[0] * e2[2],
      dir[0] * e2[1] - dir[1] * e2[0],
    ];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-12) continue;
    const o: Vec = [from[0] - at[a], from[1] - at[a + 1], from[2] - at[a + 2]];
    const u = (o[0] * p[0] + o[1] * p[1] + o[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q: Vec = [
      o[1] * e1[2] - o[2] * e1[1],
      o[2] * e1[0] - o[0] * e1[2],
      o[0] * e1[1] - o[1] * e1[0],
    ];
    const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const h = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (h >= 0 && h <= far) best = Math.min(best, h);
  }
  return best;
}
