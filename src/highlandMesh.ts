import { grid, heights } from "./highland";
import { edge } from "./realm";

// The mountains as triangles: big ones where the land is smooth or far off,
// small ones along crests and gullies. The grid is halved corner to corner
// into right-angled triangles for as long as leaving one whole would put the
// land out by more than can be seen from where the player can get to (the
// method of Evans, Kirkpatrick and Townsend, "Right-triangulated irregular
// networks", 2001). It never leaves a crack, whatever is cut and what not.
const { size, cell, x0, z0 } = grid,
  n = size + 1;
// The playable land, in grid lines.
const inner = {
  i0: Math.round((edge.x0 - x0) / cell),
  i1: Math.round((edge.x1 - x0) / cell),
  j0: Math.round((edge.z0 - z0) / cell),
  j1: Math.round((edge.z1 - z0) / cell),
};
// How far out the land may be at a point, in metres: about a pixel, seen
// from the nearest the player can come.
function leave(i: number, j: number) {
  const dx = Math.max(inner.i0 - i, i - inner.i1, 0),
    dz = Math.max(inner.j0 - j, j - inner.j1, 0);
  return 0.7 + Math.hypot(dx, dz) * cell * 0.0024;
}
export type HighlandMesh = {
  // Grid points used, as index into the heights, and triangles of them.
  points: Uint32Array;
  triangles: Uint32Array;
};
export function triangulate(h = heights()): HighlandMesh {
  const total = size * size * 2 - 2,
    parents = total - size * size,
    corner = new Uint16Array(total * 4);
  for (let t = 0; t < total; t++) {
    let id = t + 2,
      ax = 0,
      ay = 0,
      bx = 0,
      by = 0,
      cx = 0,
      cy = 0;
    if (id & 1) bx = by = cx = size;
    else ax = ay = cy = size;
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1,
        my = (ay + by) >> 1;
      if (id & 1) {
        bx = ax;
        by = ay;
        ax = cx;
        ay = cy;
      } else {
        ax = bx;
        ay = by;
        bx = cx;
        by = cy;
      }
      cx = mx;
      cy = my;
    }
    corner[t * 4] = ax;
    corner[t * 4 + 1] = ay;
    corner[t * 4 + 2] = bx;
    corner[t * 4 + 3] = by;
  }
  // How far out each point would be if left off, against what is let pass.
  const out = new Float32Array(n * n);
  for (let t = total - 1; t >= 0; t--) {
    const ax = corner[t * 4],
      ay = corner[t * 4 + 1],
      bx = corner[t * 4 + 2],
      by = corner[t * 4 + 3],
      mx = (ax + bx) >> 1,
      my = (ay + by) >> 1,
      cx = mx + my - ay,
      cy = my + ax - mx,
      m = my * n + mx;
    // Every point along the playable land's border is kept, so no triangle
    // runs across it.
    const rim =
      mx >= inner.i0 - 1 &&
      mx <= inner.i1 + 1 &&
      my >= inner.j0 - 1 &&
      my <= inner.j1 + 1 &&
      (mx <= inner.i0 + 1 ||
        mx >= inner.i1 - 1 ||
        my <= inner.j0 + 1 ||
        my >= inner.j1 - 1);
    const err = rim
      ? 1e9
      : Math.abs((h[ay * n + ax] + h[by * n + bx]) / 2 - h[m]) / leave(mx, my);
    if (err > out[m]) out[m] = err;
    if (t < parents) {
      const l = ((ay + cy) >> 1) * n + ((ax + cx) >> 1),
        r = ((by + cy) >> 1) * n + ((bx + cx) >> 1);
      out[m] = Math.max(out[m], out[l], out[r]);
    }
  }
  const index = new Map<number, number>(),
    points: number[] = [],
    triangles: number[] = [];
  const point = (i: number, j: number) => {
    const k = j * n + i;
    let p = index.get(k);
    if (p === undefined) {
      p = points.length;
      points.push(k);
      index.set(k, p);
    }
    return p;
  };
  const cut = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
  ) => {
    const mx = (ax + bx) >> 1,
      my = (ay + by) >> 1;
    if (
      Math.abs(ax - cx) + Math.abs(ay - cy) > 1 &&
      out[my * n + mx] > 1
    ) {
      cut(cx, cy, ax, ay, mx, my);
      cut(bx, by, cx, cy, mx, my);
      return;
    }
    // The playable land is drawn by tiles of its own.
    const i = (ax + bx + cx) / 3,
      j = (ay + by + cy) / 3;
    if (i > inner.i0 && i < inner.i1 && j > inner.j0 && j < inner.j1) return;
    triangles.push(point(ax, ay), point(cx, cy), point(bx, by));
  };
  cut(0, 0, size, size, size, 0);
  cut(size, size, 0, 0, 0, size);
  return {
    points: Uint32Array.from(points),
    triangles: Uint32Array.from(triangles),
  };
}
export const place = (k: number) => ({
  x: x0 + (k % n) * cell,
  z: z0 + Math.floor(k / n) * cell,
});
// The grid points round the playable land's border, in order.
export function rim() {
  const { i0, i1, j0, j1 } = inner,
    out: number[] = [];
  for (let i = i0; i < i1; i++) out.push(j0 * n + i);
  for (let j = j0; j < j1; j++) out.push(j * n + i1);
  for (let i = i1; i > i0; i--) out.push(j1 * n + i);
  for (let j = j1; j > j0; j--) out.push(j * n + i0);
  return out;
}
