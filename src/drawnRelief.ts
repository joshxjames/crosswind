import type { Box } from "./world";

// How far the drawn dressing of a wall stands proud of its solid box: the
// house fronts from the village kit and the procedural timber, stone and
// trim (src/facades.ts, src/architecture.ts) are drawn only, up to 12 cm
// out from the face the sim collides with. A climber's feet set against the
// box face would go into them; the pose driver asks here how far out the
// drawn surface is over a patch of the face and keeps the feet on it.
//
// The renderer says what it draws on each solid, as triangles in world
// space, once its dressing is built. With nothing said, as in the tests
// and before the dressing loads, every face is flat on its box.

// Triangles drawn on a solid: each a flat run of nine numbers, three
// corners of x, y and z, in world space.
export type DrawnSource = (owner: Box) => Iterable<ArrayLike<number>> | void;
let source: DrawnSource | undefined;
export function setDrawnRelief(s?: DrawnSource) {
  source = s;
  fields.clear();
  drawn.clear();
}
// What is drawn on the last few solids, so a house's faces share one
// build of its front.
const drawn = new Map<Box, ArrayLike<number>[] | undefined>();
function trianglesOf(owner: Box) {
  if (!drawn.has(owner)) {
    const t = source?.(owner);
    drawn.set(owner, t ? [...t] : undefined);
    while (drawn.size > 4) drawn.delete(drawn.keys().next().value!);
  }
  return drawn.get(owner);
}
// A face's relief as a grid over it, `cell` metres square: across the face
// u (world x on a face square to z, world z on one square to x) from u0,
// and up it from y0, the most any drawn triangle stands proud of the face
// within each cell.
const cell = 0.02;
type Field = {
  u0: number;
  y0: number;
  nu: number;
  ny: number;
  at: Float32Array;
};
const fields = new Map<string, { owner: Box; field: Field }>();
// At most this many faces are kept: the one climbed and its neighbours.
const kept = 8;
// The face of `owner` whose outward normal is the one of (nx, nz) along
// its larger axis.
function faceOf(owner: Box, nx: number, nz: number) {
  const onX = Math.abs(nx) > Math.abs(nz),
    sign = (onX ? nx : nz) > 0 ? 1 : -1,
    plane = onX
      ? owner.x + (sign * owner.w) / 2
      : owner.z + (sign * owner.d) / 2,
    centre = onX ? owner.z : owner.x,
    length = onX ? owner.d : owner.w;
  return { onX, sign, plane, centre, length };
}
function build(owner: Box, f: ReturnType<typeof faceOf>): Field {
  const reach = 0.3,
    u0 = f.centre - f.length / 2 - reach,
    y0 = owner.y - owner.h / 2,
    nu = Math.ceil((f.length + 2 * reach) / cell),
    ny = Math.ceil((owner.h + 0.2) / cell),
    at = new Float32Array(nu * ny),
    field = { u0, y0, nu, ny, at };
  const tris = trianglesOf(owner);
  if (!tris) return field;
  const u = [0, 0, 0],
    y = [0, 0, 0],
    pr = [0, 0, 0];
  const put = (i: number, j: number, v: number) => {
    if (i < 0 || j < 0 || i >= nu || j >= ny) return;
    if (v > at[i * ny + j]) at[i * ny + j] = v;
  };
  for (const t of tris)
    for (let k = 0; k + 8 < t.length; k += 9) {
      let most = -Infinity;
      for (let c = 0; c < 3; c++) {
        const x = t[k + c * 3],
          z = t[k + c * 3 + 2];
        u[c] = f.onX ? z : x;
        y[c] = t[k + c * 3 + 1];
        pr[c] = f.sign * ((f.onX ? x : z) - f.plane);
        most = Math.max(most, pr[c]);
      }
      if (most <= 1e-4) continue;
      // A triangle seen edge on from the face stands out along its edges:
      // its corners mark the cells they fall in.
      for (let c = 0; c < 3; c++)
        put(
          Math.floor((u[c] - u0) / cell),
          Math.floor((y[c] - y0) / cell),
          pr[c],
        );
      const det = (u[1] - u[0]) * (y[2] - y[0]) - (u[2] - u[0]) * (y[1] - y[0]);
      if (Math.abs(det) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor((Math.min(...u) - u0) / cell)),
        i1 = Math.min(nu - 1, Math.floor((Math.max(...u) - u0) / cell)),
        j0 = Math.max(0, Math.floor((Math.min(...y) - y0) / cell)),
        j1 = Math.min(ny - 1, Math.floor((Math.max(...y) - y0) / cell));
      for (let i = i0; i <= i1; i++) {
        const cu = u0 + (i + 0.5) * cell;
        for (let j = j0; j <= j1; j++) {
          const cy = y0 + (j + 0.5) * cell,
            l1 =
              ((cu - u[0]) * (y[2] - y[0]) - (u[2] - u[0]) * (cy - y[0])) / det,
            l2 =
              ((u[1] - u[0]) * (cy - y[0]) - (cu - u[0]) * (y[1] - y[0])) / det,
            l0 = 1 - l1 - l2;
          if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
          put(i, j, l0 * pr[0] + l1 * pr[1] + l2 * pr[2]);
        }
      }
    }
  return field;
}
// The most the drawn dressing of `owner` stands proud of its face with
// outward normal (nx, nz), over the patch from u0 to u1 across it (world x
// or z, as faceOf says) and y0 to y1 up it. 0 where nothing is drawn.
export function drawnProud(
  owner: Box,
  nx: number,
  nz: number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
) {
  if (!source) return 0;
  const f = faceOf(owner, nx, nz),
    key = `${f.onX ? "x" : "z"}${f.sign}`;
  let entry = fields.get(key + "|" + boxKey(owner));
  if (!entry || entry.owner !== owner) {
    entry = { owner, field: build(owner, f) };
    fields.set(key + "|" + boxKey(owner), entry);
    while (fields.size > kept) fields.delete(fields.keys().next().value!);
  }
  const { field } = entry,
    a = Math.floor((Math.min(u0, u1) - field.u0) / cell),
    b = Math.floor((Math.max(u0, u1) - field.u0) / cell),
    c = Math.floor((y0 - field.y0) / cell),
    d = Math.floor((y1 - field.y0) / cell);
  if (b < 0 || d < 0 || a >= field.nu || c >= field.ny) return 0;
  const i0 = Math.max(0, a),
    i1 = Math.min(field.nu - 1, b),
    j0 = Math.max(0, c),
    j1 = Math.min(field.ny - 1, d);
  let most = 0;
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++)
      most = Math.max(most, field.at[i * field.ny + j]);
  return most;
}
const boxKey = (b: Box) => `${b.x},${b.y},${b.z},${b.w},${b.h},${b.d}`;
// A box's twelve triangles in world space, as the renderer draws it:
// scaled, pitched by its angle about x, then turned a quarter about y if
// crossed.
export function boxTriangles(b: Box): number[] {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle);
  const corner = (k: number) => {
    let x = (k & 1 ? 0.5 : -0.5) * b.w,
      y = (k & 2 ? 0.5 : -0.5) * b.h,
      z = (k & 4 ? 0.5 : -0.5) * b.d;
    [y, z] = [y * c - z * s, y * s + z * c];
    if (b.cross) [x, z] = [z, -x];
    return [b.x + x, b.y + y, b.z + z];
  };
  const v = [0, 1, 2, 3, 4, 5, 6, 7].map(corner),
    quads = [
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 3, 7, 5],
    ],
    out: number[] = [];
  for (const [a, b2, c2, d] of quads)
    out.push(...v[a], ...v[b2], ...v[c2], ...v[a], ...v[c2], ...v[d]);
  return out;
}
