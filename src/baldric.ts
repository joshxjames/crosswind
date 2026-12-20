import { index, type Vec } from "./skeleton";
import type { Plane } from "./holster";
import {
  across,
  kept,
  lift,
  mix,
  of,
  section,
  type Spot,
  type Surface,
} from "./surface";

// The sword's baldric: a leather strap from the scabbard's mouth over the
// right shoulder, down across the chest to the left hip and round the back
// under the scabbard again, in the plane the scabbard lies in (src/
// holster.ts). Laid on the figure's own surface standing at rest, pulled
// taut over hollows as a strap is, and given the bones of the surface under
// it, so the renderer's skinning carries it with the chest and the spine as
// it carries the clothing. Pure: no rendering.
export const strap = {
  width: 0.034,
  thick: 0.004,
  // Off the clothing, under the strap.
  lift: 0.002,
  // Stations along it, at most this far apart.
  step: 0.015,
  // How far under the scabbard its ends go, and how far in front of the
  // scabbard the back of the body is taken to be.
  tuck: 0.025,
  depth: 0.09,
};
type P2 = { u: number; v: number; spot: Spot };
// The convex hull of points in the plane, anticlockwise (Andrew's chain).
function hull(points: P2[]) {
  const p = [...points].sort((a, b) => a.u - b.u || a.v - b.v);
  if (p.length < 3) return p;
  const turn = (o: P2, a: P2, b: P2) =>
    (a.u - o.u) * (b.v - o.v) - (a.v - o.v) * (b.u - o.u);
  const lower: P2[] = [],
    upper: P2[] = [];
  for (const q of p) {
    while (
      lower.length >= 2 &&
      turn(lower[lower.length - 2], lower[lower.length - 1], q) <= 0
    )
      lower.pop();
    lower.push(q);
  }
  for (const q of [...p].reverse()) {
    while (
      upper.length >= 2 &&
      turn(upper[upper.length - 2], upper[upper.length - 1], q) <= 0
    )
      upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
// Where the ray from `c` at angle `a` (in the plane) leaves a convex loop.
function exit(loop: P2[], c: { u: number; v: number }, a: number) {
  const du = Math.cos(a),
    dv = Math.sin(a);
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i],
      q = loop[(i + 1) % loop.length];
    const eu = q.u - p.u,
      ev = q.v - p.v;
    const den = du * ev - dv * eu;
    if (Math.abs(den) < 1e-12) continue;
    const wu = p.u - c.u,
      wv = p.v - c.v;
    const t = (wu * ev - wv * eu) / den,
      s = (wu * dv - wv * du) / den;
    if (t > 0 && s >= 0 && s <= 1)
      return { u: p.u + eu * s, v: p.v + ev * s, spot: mix(p.spot, q.spot, s) };
  }
}
// The strap's mesh in the figure's bind space, with four bones to a
// vertex as the figure's own mesh has them.
export function baldric(s: Surface, plane: Plane, band: number) {
  const torso = kept(
    s,
    of(s, [
      index.Hips,
      index.Spine,
      index.Chest,
      index.Neck,
      index.LeftUpperArm,
      index.RightUpperArm,
    ]),
  );
  const at = (o: number): Vec => [
    plane.at[0] + plane.normal[0] * o,
    plane.at[1] + plane.normal[1] * o,
    plane.at[2] + plane.normal[2] * o,
  ];
  const flat = (o: number) => {
    const origin = at(o),
      list = across(s, torso, origin, plane.normal);
    // Round the waist, not down a cloak or the seat below it.
    const waist = s.restAt[index.Hips][1];
    return hull(
      section(s, origin, plane.normal, list)
        .filter((spot) => spot.rest[1] >= waist)
        .map((spot) => {
          const d = [0, 1, 2].map((k) => spot.rest[k] - origin[k]) as Vec;
          return {
            u:
              d[0] * plane.along[0] +
              d[1] * plane.along[1] +
              d[2] * plane.along[2],
            v: d[0] * plane.out[0] + d[1] * plane.out[1] + d[2] * plane.out[2],
            spot,
          };
        }),
    );
  };
  const half = strap.width / 2;
  const middle = flat(0),
    sides = [flat(-half), flat(half)];
  // The middle loop's centre, and stations round it a step apart.
  const c = {
    u: middle.reduce((a, p) => a + p.u, 0) / middle.length,
    v: middle.reduce((a, p) => a + p.v, 0) / middle.length,
  };
  const angles: number[] = [];
  for (let i = 0; i < middle.length; i++) {
    const p = middle[i],
      q = middle[(i + 1) % middle.length];
    const n = Math.max(
      1,
      Math.ceil(Math.hypot(q.u - p.u, q.v - p.v) / strap.step),
    );
    for (let k = 0; k < n; k++) {
      const u = p.u + ((q.u - p.u) * k) / n,
        v = p.v + ((q.v - p.v) * k) / n;
      angles.push(Math.atan2(v - c.v, u - c.u));
    }
  }
  const positions: number[] = [],
    joints: number[] = [],
    weights: number[] = [],
    indices: number[] = [];
  const stations = angles.map((a) => sides.map((loop) => exit(loop, c, a)));
  const loop = stations.filter((r) => r[0] && r[1]) as P2[][];
  // Down the back the scabbard lies on it: the strap is buckled to the
  // scabbard at its mouth and at its band, and runs from one to the other
  // over the shoulder and round the front, its ends under the scabbard.
  const under = loop.map(([l, r]) => {
    const u = (l.u + r.u) / 2,
      v = (l.v + r.v) / 2;
    return u > strap.tuck && u < band - strap.tuck && v > -strap.depth;
  });
  const start = under.findIndex((x, i) => x && !under[(i + 1) % under.length]);
  const rows: P2[][] = [];
  for (let i = 1; i <= loop.length; i++) {
    const k = (start + i) % loop.length;
    if (!under[k]) rows.push(loop[k]);
  }
  rows.forEach((row, i) => {
    const prev = rows[Math.max(0, i - 1)],
      next = rows[Math.min(rows.length - 1, i + 1)];
    row.forEach((p, side) => {
      // Out from the loop, square to it in the plane.
      const tu = next[side].u - prev[side].u,
        tv = next[side].v - prev[side].v,
        l = Math.hypot(tu, tv) || 1;
      let nu = tv / l,
        nv = -tu / l;
      if (nu * (p.u - c.u) + nv * (p.v - c.v) < 0) {
        nu = -nu;
        nv = -nv;
      }
      const dir: Vec = [0, 1, 2].map(
        (k) => plane.along[k] * nu + plane.out[k] * nv,
      ) as Vec;
      for (const d of side
        ? [strap.lift + strap.thick, strap.lift]
        : [strap.lift, strap.lift + strap.thick]) {
        const q = lift(s, p.spot, [dir[0] * d, dir[1] * d, dir[2] * d]);
        positions.push(...q.bind);
        joints.push(...[...q.joints, 0, 0, 0, 0].slice(0, 4));
        weights.push(...[...q.weights, 0, 0, 0, 0].slice(0, 4));
      }
    });
  });
  // Four corners to a station, round the strap: inner and outer on one
  // edge, outer and inner on the other; quads to the next station, and
  // the two ends closed.
  const n = rows.length;
  for (let i = 0; i + 1 < n; i++) {
    const a = i * 4,
      b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      indices.push(a + k, b + k, b + k2, a + k, b + k2, a + k2);
    }
  }
  const e = (n - 1) * 4;
  indices.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
  return { positions, joints, weights, indices, stations: n };
}
