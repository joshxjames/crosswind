import { figureGeometry, outfits, townsfolk } from "../../src/figure";
import { modelBody, skin, figureBody, type Body } from "./bodyVolume";
import {
  index,
  makeRig,
  restPose,
  rotate,
  solve,
  type Solved,
  type Vec,
} from "../../src/skeleton";

// Test helper for two figures held together (the paired takedowns): each
// body as a volume per bone, sliced along the bone in its rest frame, so a
// point can be said to be inside one figure however it is posed; and the
// deepest any vertex of one figure goes into the other.

const sliceH = 0.02,
  bearings = 32;
type Slice = { cx: number; cz: number; r: number[] };
type Volume = {
  bone: number;
  bottom: number;
  slices: Slice[];
  // Bounding sphere in the bone frame, for a quick reject.
  mid: Vec;
  reach: number;
};
const bearing = (x: number, z: number) =>
  Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * bearings) %
  bearings;
const dominant = (b: Body, i: number) => {
  let best = 0;
  for (let k = 1; k < 4; k++)
    if (b.weights[i * 4 + k] > b.weights[i * 4 + best]) best = k;
  return { joint: b.joints[i * 4 + best], weight: b.weights[i * 4 + best] };
};
function volume(b: Body, bone: number): Volume | undefined {
  const pts: Vec[] = [];
  b.rest.forEach((v, i) => {
    const d = dominant(b, i);
    if (d.joint === bone && d.weight > 0.5) {
      const r = b.restAt[bone];
      pts.push([v[0] - r[0], v[1] - r[1], v[2] - r[2]]);
    }
  });
  if (pts.length < 12) return undefined;
  let bottom = Infinity,
    top = -Infinity;
  for (const p of pts) {
    bottom = Math.min(bottom, p[1]);
    top = Math.max(top, p[1]);
  }
  const n = Math.max(1, Math.ceil((top - bottom) / sliceH));
  const groups: Vec[][] = Array.from({ length: n }, () => []);
  for (const p of pts)
    groups[Math.min(n - 1, Math.floor((p[1] - bottom) / sliceH))].push(p);
  const slices = groups.map((inSlice): Slice => {
    if (inSlice.length < 3) return { cx: 0, cz: 0, r: [] };
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (const p of inSlice) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      z0 = Math.min(z0, p[2]);
      z1 = Math.max(z1, p[2]);
    }
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    const r = Array.from({ length: bearings }, () => -1);
    for (const p of inSlice) {
      const a = bearing(p[0] - cx, p[2] - cz);
      r[a] = Math.max(r[a], Math.hypot(p[0] - cx, p[2] - cz));
    }
    // Bearings with no vertex take the smaller neighbour.
    const filled = r.map((x, a) => {
      if (x >= 0) return x;
      for (let d = 1; d < bearings / 2; d++) {
        const l = r[(a - d + bearings) % bearings],
          h = r[(a + d) % bearings];
        if (l >= 0 || h >= 0)
          return Math.min(l < 0 ? Infinity : l, h < 0 ? Infinity : h);
      }
      return 0;
    });
    return { cx, cz, r: filled };
  });
  const mid: Vec = [0, (bottom + top) / 2, 0];
  let reach = 0;
  for (const p of pts)
    reach = Math.max(reach, Math.hypot(p[0], p[1] - mid[1], p[2]));
  return { bone, bottom, slices, mid, reach };
}
// How far a point (character space) is inside a volume; -1 when clear.
function depth(v: Volume, s: Solved, p: Vec) {
  const at = s.at[v.bone],
    q = s.turn[v.bone];
  const l = rotate(
    [-q[0], -q[1], -q[2], q[3]],
    [p[0] - at[0], p[1] - at[1], p[2] - at[2]],
  );
  if (Math.hypot(l[0], l[1] - v.mid[1], l[2]) > v.reach) return -1;
  const k = Math.floor((l[1] - v.bottom) / sliceH);
  if (k < 0 || k >= v.slices.length) return -1;
  const sl = v.slices[k];
  if (!sl.r.length) return -1;
  const dx = l[0] - sl.cx,
    dz = l[2] - sl.cz;
  return sl.r[bearing(dx, dz)] - Math.hypot(dx, dz);
}
// Grip parts: a hand or a forearm may press into the other figure a little.
const gripBones = new Set([
  index.LeftHand,
  index.RightHand,
  index.LeftLowerArm,
  index.RightLowerArm,
]);
export type Figure = ReturnType<typeof figure>;
// A body ready to be measured against another: its volumes, and the
// vertices that are tested (every `stride`th), with their bones.
export function figure(b: Body, stride = 2) {
  const vols = Array.from({ length: 17 }, (_, j) => volume(b, j)).filter(
    (v): v is Volume => !!v,
  );
  const verts: { i: number; bone: number }[] = [];
  for (let i = 0; i < b.rest.length; i += stride)
    verts.push({ i, bone: dominant(b, i).joint });
  return { body: b, vols, verts };
}
// A model body scaled to another height, as the renderer scales a role.
export function scaled(b: Body, height: number): Body {
  const k = height / b.rig.height;
  const rig = {
    ...b.rig,
    height,
    scale: b.rig.scale * k,
    offsets: b.rig.offsets.map(([x, y, z]) => [x * k, y * k, z * k] as Vec),
  };
  return {
    ...b,
    rig,
    rest: b.rest.map(([x, y, z]) => [x * k, y * k, z * k] as Vec),
    restAt: solve(rig, restPose()).at,
  };
}
// The procedural figure for a role, as src/patrolVisuals.ts builds it.
export function proceduralBody(
  height: number,
  shoulders: number,
  outfit: keyof typeof outfits | number,
): Body {
  const rig = makeRig(height, shoulders);
  const g = figureGeometry(
    rig,
    typeof outfit === "number" ? townsfolk[outfit] : outfits[outfit],
  );
  const rest: Vec[] = [];
  for (let i = 0; i < g.positions.length; i += 3)
    rest.push([g.positions[i], g.positions[i + 1], g.positions[i + 2]]);
  return {
    name: "procedural",
    rig,
    rest,
    joints: g.joints,
    weights: g.weights,
    restAt: solve(rig, restPose()).at,
  };
}
// A figure's skinned surface, hashed into cells, to say how near the
// nearest vertex is to a point.
const cell = 0.03;
function surface(b: Figure, s: Solved) {
  const grid = new Map<string, Vec[]>();
  for (let i = 0; i < b.body.rest.length; i++) {
    const p = skin(b.body, s, i);
    const key =
      Math.floor(p[0] / cell) +
      "," +
      Math.floor(p[1] / cell) +
      "," +
      Math.floor(p[2] / cell);
    const list = grid.get(key);
    if (list) list.push(p);
    else grid.set(key, [p]);
  }
  // The distance from `p` to the nearest vertex, if nearer than `most`.
  return (p: Vec, most: number) => {
    const n = Math.ceil(most / cell);
    const x = Math.floor(p[0] / cell),
      y = Math.floor(p[1] / cell),
      z = Math.floor(p[2] / cell);
    let best = most;
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (let k = -n; k <= n; k++)
          for (const q of grid.get(x + i + "," + (y + j) + "," + (z + k)) ?? [])
            best = Math.min(
              best,
              Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]),
            );
    return best;
  };
}
// The deepest any vertex of `a` (posed `sa`, its character space mapped
// into `b`'s by `into`) goes into `b` (posed `sb`): for grip parts (a hand
// or forearm on either side) and the rest of the body separately, with the
// bones concerned. A point is inside a bone's volume by how far it is
// within the slice's outline at its bearing, but never deeper than the
// nearest vertex of `b`'s surface: so the hollows between the slices'
// outlines and the body (beside the neck, under the jaw) do not count.
export function pressed(
  a: Figure,
  sa: Solved,
  into: (v: Vec) => Vec,
  b: Figure,
  sb: Solved,
) {
  const out = {
    body: -1,
    grip: -1,
    bodyAt: [-1, -1] as [number, number],
    gripAt: [-1, -1] as [number, number],
  };
  let near: ((p: Vec, most: number) => number) | undefined;
  for (const { i, bone } of a.verts) {
    const p = into(skin(a.body, sa, i));
    for (const v of b.vols) {
      let d = depth(v, sb, p);
      if (d <= 0) continue;
      const grip = gripBones.has(bone) || gripBones.has(v.bone);
      if (d <= (grip ? out.grip : out.body)) continue;
      d = (near ??= surface(b, sb))(p, d);
      if (grip) {
        if (d > out.grip) {
          out.grip = d;
          out.gripAt = [bone, v.bone];
        }
      } else if (d > out.body) {
        out.body = d;
        out.bodyAt = [bone, v.bone];
      }
    }
  }
  return out;
}
export { modelBody, figureBody };
// The arms, which reach for the other figure and may touch it.
export const armBones = new Set([
  index.LeftUpperArm,
  index.LeftLowerArm,
  index.LeftHand,
  index.RightUpperArm,
  index.RightLowerArm,
  index.RightHand,
]);
// The nearest any vertex of `a` (posed `sa`, its character space mapped
// into `b`'s by `into`) comes to any vertex of `b` (posed `sb`), leaving
// out the bones in `skipA` and `skipB`: how much air there is between the
// two bodies. Distances past `most` count as `most`.
export function clearance(
  a: Figure,
  sa: Solved,
  into: (v: Vec) => Vec,
  b: Figure,
  sb: Solved,
  skipA: Set<number>,
  skipB: Set<number>,
  most = 0.3,
) {
  const c = 0.06,
    grid = new Map<string, { p: Vec; bone: number }[]>();
  for (const { i, bone } of b.verts) {
    if (skipB.has(bone)) continue;
    const p = skin(b.body, sb, i);
    const key =
      Math.floor(p[0] / c) +
      "," +
      Math.floor(p[1] / c) +
      "," +
      Math.floor(p[2] / c);
    const list = grid.get(key);
    if (list) list.push({ p, bone });
    else grid.set(key, [{ p, bone }]);
  }
  const n = Math.ceil(most / c);
  const out = { gap: most, at: [-1, -1] as [number, number] };
  for (const { i, bone } of a.verts) {
    if (skipA.has(bone)) continue;
    const p = into(skin(a.body, sa, i));
    const x = Math.floor(p[0] / c),
      y = Math.floor(p[1] / c),
      z = Math.floor(p[2] / c);
    // Only cells that could hold something nearer than the best so far.
    const r = Math.min(n, Math.ceil(out.gap / c));
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++)
        for (let dk = -r; dk <= r; dk++)
          for (const q of grid.get(x + di + "," + (y + dj) + "," + (z + dk)) ??
            []) {
            const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]);
            if (d < out.gap) {
              out.gap = d;
              out.at = [bone, q.bone];
            }
          }
  }
  return out;
}
