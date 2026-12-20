import { expect, it } from "vitest";
import { clips } from "../../src/clips";
import { sample } from "../../src/animator";
import {
  conjugate,
  euler,
  index,
  multiply,
  parents,
  rotate,
  type Quat,
  restPose,
  solve,
  type Pose,
  type Vec,
} from "../../src/skeleton";
import { modelBody, skinExact, type Body } from "./bodyVolume";
import { aimedPose } from "./bowGeometry";

// The rangers' shoulder armour against the shoulder it sits on, skinned
// with the renderer's own blend of each vertex's bones: the pauldron takes
// the weights of the cloth under it (tools/asset-pipeline/characters.ts), so
// however the arm goes (the drawing arm at full draw, a sword overhead, the
// hang from a ledge) it neither lifts off the shoulder, leaving a gap to see
// through, nor lets the shoulder through it, nor folds over on itself.

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// Nearest point on a triangle (Ericson, Real-Time Collision Detection).
function nearest(p: Vec, a: Vec, b: Vec, c: Vec): Vec {
  const ab = sub(b, a),
    ac = sub(c, a),
    ap = sub(p, a);
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v];
  }
  const cp = sub(p, c),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [
      b[0] + (c[0] - b[0]) * w,
      b[1] + (c[1] - b[1]) * w,
      b[2] + (c[2] - b[2]) * w,
    ];
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den,
    w = vc * den;
  return [
    a[0] + ab[0] * v + ac[0] * w,
    a[1] + ab[1] * v + ac[1] * w,
    a[2] + ab[2] * v + ac[2] * w,
  ];
}

// The pauldron: the pieces of the mesh, welded where vertices are split
// along seams, that sit on a shoulder; and the surface under it, the
// triangles of everything else round that shoulder.
function shoulder(b: Body) {
  const tris = b.triangles!;
  const up = b.rest.map((_, i) => i);
  const find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
  const join = (i: number, j: number) => (up[find(i)] = find(j));
  const weld = new Map<string, number>();
  b.rest.forEach((v, i) => {
    const key = v.map((x) => Math.round(x * 2e4)).join();
    const w = weld.get(key);
    if (w === undefined) weld.set(key, i);
    else join(i, w);
  });
  for (let t = 0; t < tris.length; t += 3) {
    join(tris[t], tris[t + 1]);
    join(tris[t], tris[t + 2]);
  }
  const pieces = new Map<number, number[]>();
  b.rest.forEach((_, i) => {
    const r = find(i);
    if (!pieces.has(r)) pieces.set(r, []);
    pieces.get(r)!.push(i);
  });
  const joints = [index.LeftUpperArm, index.RightUpperArm];
  const armour = new Set<number>();
  for (const verts of pieces.values()) {
    if (verts.length > 2500) continue;
    const c: Vec = [0, 0, 0];
    for (const i of verts) for (let k = 0; k < 3; k++) c[k] += b.rest[i][k];
    c.forEach((_, k) => (c[k] /= verts.length));
    // Reaches no further than a hand's breadth from the shoulder joint.
    const near = joints.some(
      (j) =>
        Math.hypot(...sub(c, b.restAt[j])) < 0.12 &&
        verts.every((i) => Math.hypot(...sub(b.rest[i], b.restAt[j])) < 0.2),
    );
    if (near) for (const i of verts) armour.add(i);
  }
  const plate = [...armour];
  const centre: Vec = [0, 0, 0];
  for (const i of plate) for (let k = 0; k < 3; k++) centre[k] += b.rest[i][k];
  centre.forEach((_, k) => (centre[k] /= plate.length || 1));
  const under: number[] = [];
  for (let t = 0; t < tris.length; t += 3) {
    const tri = [tris[t], tris[t + 1], tris[t + 2]];
    if (tri.some((i) => armour.has(i))) continue;
    if (tri.every((i) => Math.hypot(...sub(b.rest[i], centre)) > 0.22))
      continue;
    under.push(...tri);
  }
  // One vertex per welded position is enough.
  const seen = new Set<string>();
  const probes = plate.filter((i) => {
    const key = b.rest[i].map((x) => Math.round(x * 2e4)).join();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const plateTris: number[] = [];
  for (let t = 0; t < tris.length; t += 3)
    if (armour.has(tris[t])) plateTris.push(tris[t], tris[t + 1], tris[t + 2]);
  // The skin and cloth the pauldron covers: within 2 cm of it at rest.
  const covered = [...new Set(under)].filter((i) =>
    probes.some((j) => Math.hypot(...sub(b.rest[i], b.rest[j])) < 0.02),
  );
  return { plate: probes, under, plateTris, covered };
}
type Shoulder = ReturnType<typeof shoulder>;
type Anchor = { t: number; u: number; v: number };
// Barycentric coordinates of a point on a triangle.
function barycentric(q: Vec, a: Vec, b: Vec, c: Vec) {
  const v0 = sub(b, a),
    v1 = sub(c, a),
    v2 = sub(q, a);
  const d00 = dot(v0, v0),
    d01 = dot(v0, v1),
    d11 = dot(v1, v1),
    d20 = dot(v2, v0),
    d21 = dot(v2, v1);
  const den = d00 * d11 - d01 * d01 || 1;
  return { u: (d11 * d20 - d01 * d21) / den, v: (d00 * d21 - d01 * d20) / den };
}
// Nearest triangle of a set to a point: its index and the barycentric
// coordinates of the nearest point.
type Tri = { a: Vec; b: Vec; c: Vec; n: Vec };
function closest(p: Vec, tris: Tri[]) {
  let best = Infinity,
    anchor: Anchor = { t: 0, u: 0, v: 0 };
  tris.forEach((t, ti) => {
    if (Math.abs(p[1] - t.a[1]) > 0.3) return;
    const q = nearest(p, t.a, t.b, t.c);
    const d = Math.hypot(...sub(p, q));
    if (d < best) {
      best = d;
      anchor = { t: ti, ...barycentric(q, t.a, t.b, t.c) };
    }
  });
  return { d: best, anchor };
}
// How far a point is in front of the spot an anchor names on a triangle;
// a point that has moved away from that spot (the armour has slid off it,
// which the gap measures) counts as in front.
function above(p: Vec, tris: Tri[], { t, u, v }: Anchor) {
  const tri = tris[t];
  const q = [0, 1, 2].map(
    (c) => tri.a[c] + (tri.b[c] - tri.a[c]) * u + (tri.c[c] - tri.a[c]) * v,
  ) as Vec;
  if (Math.hypot(...sub(p, q)) > 0.04) return 1;
  return dot(sub(p, q), tri.n);
}
// In a pose: each pauldron vertex's distance to the nearest surface under
// it, and how far each covered vertex of that surface is in front of the
// spot of the pauldron's inner face it lay under at rest (below zero: it
// has come out through the armour).
function measure(b: Body, sh: Shoulder, pose: Pose, anchors?: Anchor[]) {
  const s = solve(b.rig, pose);
  const at = new Map<number, Vec>();
  const place = (i: number) => {
    let p = at.get(i);
    if (!p) at.set(i, (p = skinExact(b, s, i)));
    return p;
  };
  const triangles = (corners: number[]) => {
    const out: Tri[] = [];
    for (let t = 0; t < corners.length; t += 3) {
      const [a, b2, c] = [0, 1, 2].map((k) => place(corners[t + k]));
      const n = cross(sub(b2, a), sub(c, a));
      const l = Math.hypot(...n) || 1;
      out.push({ a, b: b2, c, n: [n[0] / l, n[1] / l, n[2] / l] });
    }
    return out;
  };
  const under = triangles(sh.under),
    plate = triangles(sh.plateTris);
  const gap = sh.plate.map((i) => closest(place(i), under).d);
  const found =
    anchors ?? sh.covered.map((i) => closest(place(i), plate).anchor);
  const front = sh.covered.map((i, k) => above(place(i), plate, found[k]));
  // Plate triangles turned over against the way their bones carry them:
  // where the plate folds over on itself.
  let folded = 0,
    area = 0;
  for (let t = 0; t < sh.plateTris.length; t += 3) {
    const c = [0, 1, 2].map((k) => sh.plateTris[t + k]);
    const n0 = cross(
      sub(b.rest[c[1]], b.rest[c[0]]),
      sub(b.rest[c[2]], b.rest[c[0]]),
    );
    const a0 = Math.hypot(...n0);
    if (a0 < 1e-10) continue;
    const carried: Vec = [0, 0, 0];
    for (const i of c)
      for (let k = 0; k < 4; k++) {
        const w = b.weights[i * 4 + k];
        if (w <= 0) continue;
        const r = rotate(s.turn[b.joints[i * 4 + k]], n0);
        for (let x = 0; x < 3; x++) carried[x] += r[x] * w;
      }
    const n = cross(
      sub(place(c[1]), place(c[0])),
      sub(place(c[2]), place(c[0])),
    );
    area += a0;
    if (dot(n, carried) < 0) folded += a0;
  }
  return { gap, front, anchors: found, folded: area ? folded / area : 0 };
}

// The pose the model was made in (arms out level), in which every bone
// puts each vertex where it was modelled: from each bone's inverse bind
// matrix, which holds the turn from that pose to the rest pose.
function bindPose(b: Body): Pose {
  const turn = b.inverse!.map((m): Quat => {
    const s = Math.hypot(m[0], m[1], m[2]);
    // The bone's bind rotation is the transpose of the matrix's.
    const r = (row: number, col: number) => m[row * 4 + col] / s;
    const t = r(0, 0) + r(1, 1) + r(2, 2);
    let q: Quat;
    if (t > 0) {
      const k = Math.sqrt(t + 1) * 2;
      q = [
        (r(2, 1) - r(1, 2)) / k,
        (r(0, 2) - r(2, 0)) / k,
        (r(1, 0) - r(0, 1)) / k,
        k / 4,
      ];
    } else if (r(0, 0) > r(1, 1) && r(0, 0) > r(2, 2)) {
      const k = Math.sqrt(1 + r(0, 0) - r(1, 1) - r(2, 2)) * 2;
      q = [
        k / 4,
        (r(0, 1) + r(1, 0)) / k,
        (r(0, 2) + r(2, 0)) / k,
        (r(2, 1) - r(1, 2)) / k,
      ];
    } else if (r(1, 1) > r(2, 2)) {
      const k = Math.sqrt(1 + r(1, 1) - r(0, 0) - r(2, 2)) * 2;
      q = [
        (r(0, 1) + r(1, 0)) / k,
        k / 4,
        (r(1, 2) + r(2, 1)) / k,
        (r(0, 2) - r(2, 0)) / k,
      ];
    } else {
      const k = Math.sqrt(1 + r(2, 2) - r(0, 0) - r(1, 1)) * 2;
      q = [
        (r(0, 2) + r(2, 0)) / k,
        (r(1, 2) + r(2, 1)) / k,
        k / 4,
        (r(1, 0) - r(0, 1)) / k,
      ];
    }
    return q;
  });
  const pose = restPose();
  turn.forEach((q, j) => {
    const p = parents[j];
    pose.q[j] = p < 0 ? q : multiply(conjugate(turn[p]), q);
  });
  return pose;
}

// The poses with an arm raised: the bow's ready, half and full draw and
// hold, aimed low to high; the sword overhead; hanging from a ledge and
// climbing; and the arm alone swung forward, back, out and across.
function poses(b: Body, arm: number) {
  const out: [string, Pose][] = [];
  for (const pitch of [-0.5, 0.3, 1.15]) {
    out.push([`aim pitch ${pitch}`, aimedPose(b.rig, "aim", 0, pitch, 0)]);
    for (const t of [0.5, 1])
      out.push([
        `bowDraw@${t} pitch ${pitch}`,
        aimedPose(b.rig, "bowDraw", t, pitch, t),
      ]);
    out.push([
      `bowHold pitch ${pitch}`,
      aimedPose(b.rig, "bowHold", 0, pitch, 1),
    ]);
  }
  for (const name of ["swordChop", "swordCleave", "hang", "climb", "ledge"])
    for (const t of [0, 0.25, 0.5, 0.75]) {
      const p = restPose();
      sample(clips[name], t, b.rig, p);
      out.push([`${name}@${t}`, p]);
    }
  for (const deg of [-150, -90, -45, 45, 90, 150])
    for (const axis of ["x", "z"]) {
      const p = restPose();
      p.q[arm] = multiply(
        axis === "x" ? euler(deg, 0, 0) : euler(0, 0, deg),
        p.q[arm],
      );
      out.push([`arm ${axis} ${deg}`, p]);
    }
  return out;
}
// Metres the pauldron may stand further off the surface under it than it
// does at rest or as modelled, and the surface may come out through it;
// the share of the plate that may fold over.
const lift = 0.025,
  through = 0.03,
  fold = 0.1;
// Set PAULDRON_MODELS to a folder of other .glb files to measure those, and
// PAULDRON_LOG to print every pose.
const dir = process.env.PAULDRON_MODELS;
const cm = (x: number) => (x * 100).toFixed(1) + " cm";
for (const name of ["ranger", "rangerf"]) {
  it(`keeps ${name}'s pauldron on the shoulder with the arm raised`, () => {
    const model = modelBody(name, dir);
    // Positions at rest as the renderer skins them.
    const resting = solve(model.rig, restPose());
    const b = {
      ...model,
      rest: model.rest.map((_, i) => skinExact(model, resting, i)),
    };
    const sh = shoulder(b);
    expect(sh.plate.length).toBeGreaterThan(200);
    expect(sh.covered.length).toBeGreaterThan(20);
    // The arm it is on.
    const arm = [index.LeftUpperArm, index.RightUpperArm].sort(
      (x, y) =>
        Math.hypot(...sub(b.rest[sh.plate[0]], b.restAt[x])) -
        Math.hypot(...sub(b.rest[sh.plate[0]], b.restAt[y])),
    )[0];
    const rest = measure(b, sh, restPose());
    // In the pose the model was made in, each vertex's bones agree on where
    // it is; how far each stands off the surface as modelled.
    const bind = bindPose(b);
    const solved = solve(b.rig, bind);
    let spread = 0;
    for (const i of sh.plate)
      for (let k = 1; k < 4; k++) {
        if (b.weights[i * 4 + k] <= 0) continue;
        const at = (n: number) => {
          const j = b.joints[i * 4 + n];
          const r = rotate(solved.turn[j], b.locals![i * 4 + n]);
          return [0, 1, 2].map((c) => solved.at[j][c] + r[c]) as Vec;
        };
        spread = Math.max(spread, Math.hypot(...sub(at(0), at(k))));
      }
    expect(spread).toBeLessThan(0.005);
    const made = measure(b, sh, bind, rest.anchors);
    const faults: string[] = [];
    const log = (line: string) =>
      process.env.PAULDRON_LOG && console.log(`${name} ${line}`);
    // At rest, against the model as made.
    let still = 0;
    rest.gap.forEach((x, i) => (still = Math.max(still, x - made.gap[i])));
    if (still > lift) faults.push(`rest: lifts ${cm(still)}`);
    log(`rest: gap ${cm(still)}`);
    const worst = { gap: 0, through: 0, folded: 0 };
    for (const [where, pose] of poses(b, arm)) {
      const m = measure(b, sh, pose, rest.anchors);
      let gap = 0,
        poke = 0;
      m.gap.forEach(
        (x, i) => (gap = Math.max(gap, x - Math.max(rest.gap[i], made.gap[i]))),
      );
      m.front.forEach(
        (x, i) =>
          (poke = Math.max(
            poke,
            Math.max(0, -x) - Math.max(0, -rest.front[i], -made.front[i]),
          )),
      );
      worst.gap = Math.max(worst.gap, gap);
      worst.through = Math.max(worst.through, poke);
      worst.folded = Math.max(worst.folded, m.folded);
      log(
        `${where}: gap ${cm(gap)}, through ${cm(poke)}, folded ${(m.folded * 100).toFixed(1)}%`,
      );
      if (gap > lift) faults.push(`${where}: lifts ${cm(gap)}`);
      if (poke > through) faults.push(`${where}: shoulder through ${cm(poke)}`);
      if (m.folded > fold)
        faults.push(
          `${where}: ${(m.folded * 100).toFixed(0)}% of the plate folded over`,
        );
    }
    log(
      `worst: gap ${cm(worst.gap)}, through ${cm(worst.through)}, folded ${(worst.folded * 100).toFixed(1)}%`,
    );
    expect(faults).toEqual([]);
  }, 60000);
}
