import { skin, type Body } from "./bodyVolume";
import { index, type Solved, type Vec } from "../../src/skeleton";

// Test helper: the skinned trunk of a figure (hips, spine, chest and neck,
// with whatever hood, cloak or collar is skinned to them) posed by the
// game's own solver, sliced horizontally in character space, to say how far
// a point is inside the surface or outside it. The slices are in character
// space, so it suits upright poses: standing, walking and running.
const slab = 0.02,
  bearings = 32;
const trunkBones = new Set([index.Hips, index.Spine, index.Chest, index.Neck]);
export type Trunk = ReturnType<typeof trunk>;
export function trunk(b: Body, s: Solved) {
  const points: Vec[] = [];
  b.rest.forEach((_, i) => {
    let best = 0;
    for (let k = 1; k < 4; k++)
      if (b.weights[i * 4 + k] > b.weights[i * 4 + best]) best = k;
    if (trunkBones.has(b.joints[i * 4 + best])) points.push(skin(b, s, i));
  });
  const slices = new Map<
    number,
    { cx: number; cz: number; r: number[] } | null
  >();
  const sliceAt = (y: number) => {
    const k = Math.round(y / slab);
    if (slices.has(k)) return slices.get(k)!;
    const near = points.filter((p) => Math.abs(p[1] - k * slab) <= slab);
    let out: { cx: number; cz: number; r: number[] } | null = null;
    if (near.length >= 8) {
      const xs = near.map((p) => p[0]),
        zs = near.map((p) => p[2]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
        cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const r = Array.from({ length: bearings }, () => -1);
      for (const p of near) {
        const a = bearing(p[0] - cx, p[2] - cz);
        r[a] = Math.max(r[a], Math.hypot(p[0] - cx, p[2] - cz));
      }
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
      out = { cx, cz, r: filled };
    }
    slices.set(k, out);
    return out;
  };
  // How far inside the trunk a point is, metres; negative outside, and -1
  // above or below it.
  const depth = (p: Vec) => {
    const sl = sliceAt(p[1]);
    if (!sl) return -1;
    const dx = p[0] - sl.cx,
      dz = p[2] - sl.cz;
    return sl.r[bearing(dx, dz)] - Math.hypot(dx, dz);
  };
  return { depth, points };
}
const bearing = (x: number, z: number) =>
  Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * bearings) %
  bearings;
// Nearest distance from a point to a segment.
export function segment(p: Vec, a: Vec, b: Vec) {
  const ab = b.map((v, i) => v - a[i]),
    ap = p.map((v, i) => v - a[i]);
  const k = Math.max(
    0,
    Math.min(
      1,
      (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) /
        (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1),
    ),
  );
  return Math.hypot(...ap.map((v, i) => v - ab[i] * k));
}
