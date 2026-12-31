import type { Point } from "./controller";
import { city, town } from "./district";
import { shopRow } from "./interiors";
import { sites } from "./inventory";
import { solids, type Box } from "./world";
import { extent, type Extent } from "./grapple";
import { onLand, quarter } from "./riverside";
import { leewardSolids, leewardTown } from "./leeward";
import { leeward, outOf } from "./realm";

// Grapple anchors about the town, made from the buildings rather than
// placed by hand: an iron hoist beam jutting out over the street from the
// edge of a flat roof, its hook hanging in clear air. The grapple pulls the
// player up to `via`, just under the hook beside the wall, then over the
// edge to `land` on the roof. `from` is a spot in the street (or on a lower
// roof) the hook can be thrown from in a straight line; `nx`, `nz` point
// out from the wall.
export type Anchor = {
  x: number;
  y: number;
  z: number;
  via: Point;
  land: Point;
  from?: Point;
  nx: number;
  nz: number;
  kind: "gallows" | "hoist";
  // Open to the street under the hook, room to swing from a run.
  open?: boolean;
};
// Where the parts stand, from the roof edge: the hook out over the street
// and up, the hanging point beside the wall, the landing on the roof.
export const hoist = {
  out: 1.3,
  up: 2.4,
  viaOut: 0.62,
  viaUp: 0.4,
  landIn: 0.9,
  // The post on the roof, back from the edge and to one side of the
  // landing, and the height of the beam it carries.
  postIn: 0.3,
  postSide: 0.55,
  beam: 2.62,
};
// The most anchors, and how far apart their hooks stand at least.
const most = 60,
  apart = 15;

// The capsule as a box, a little wider than its radius, so whatever this
// finds clear the real capsule finds clear too.
const body = { r: 0.34, h: 1.81 };
export function space(boxes: Box[], cell = 4) {
  const grid = new Map<string, Extent[]>();
  for (const b of boxes) {
    if (b.w >= 100 || b.d >= 100) continue;
    const e = extent(b);
    for (let i = Math.floor(e.x0 / cell); i <= Math.floor(e.x1 / cell); i++)
      for (let j = Math.floor(e.z0 / cell); j <= Math.floor(e.z1 / cell); j++) {
        const k = i + "," + j;
        const list = grid.get(k);
        if (list) list.push(e);
        else grid.set(k, [e]);
      }
  }
  const near = (x0: number, x1: number, z0: number, z1: number) => {
    const out = new Set<Extent>();
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
      for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++)
        for (const e of grid.get(i + "," + j) ?? []) out.add(e);
    return out;
  };
  const eps = 0.002;
  // Nothing solid in the upright box from the feet at `at`.
  function clear(at: Point, h = body.h, r = body.r) {
    if (at.y < -eps) return false;
    for (const e of near(at.x - r, at.x + r, at.z - r, at.z + r))
      if (
        at.x + r > e.x0 + eps &&
        at.x - r < e.x1 - eps &&
        at.z + r > e.z0 + eps &&
        at.z - r < e.z1 - eps &&
        at.y + h > e.y0 + eps &&
        at.y < e.y1 - eps
      )
        return false;
    return true;
  }
  // The highest top under a point no higher than `below`: the ground at 0.
  function floor(x: number, z: number, below: number) {
    let best = 0;
    for (const e of near(x, x, z, z))
      if (
        x > e.x0 + 0.35 &&
        x < e.x1 - 0.35 &&
        z > e.z0 + 0.35 &&
        z < e.z1 - 0.35 &&
        e.flat &&
        e.y1 <= below &&
        e.y1 > best
      )
        best = e.y1;
    return best;
  }
  // The body swept in a straight line, in steps of 8 cm.
  function line(a: Point, b: Point) {
    const n = Math.max(
      1,
      Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.08),
    );
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (
        !clear({
          x: a.x + (b.x - a.x) * k,
          y: a.y + (b.y - a.y) * k,
          z: a.z + (b.z - a.z) * k,
        })
      )
        return false;
    }
    return true;
  }
  return { clear, floor, line };
}
const hash = (x: number, z: number) => {
  let h =
    Math.imul(Math.round(x * 10) | 0, 73856093) ^
    Math.imul(Math.round(z * 10) | 0, 19349663);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const inside = (
  r: { x0: number; x1: number; z0: number; z1: number },
  x: number,
  z: number,
  m: number,
) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
type Place = {
  // Roof tops that may carry a hoist, everything solid, the ladders
  // already on the walls and the spots kept free (pickups).
  tops: Box[];
  boxes: Box[];
  ladders: { x: number; z: number }[];
  avoid: { x: number; z: number; r: number }[];
  keepout: { x0: number; x1: number; z0: number; z1: number }[];
  // Ground no hook may be in grapple range of (the yard's practice areas).
  quiet?: { x0: number; x1: number; z0: number; z1: number }[];
  // Where the tops and the throws may be: inside the town walls unless
  // given (the riverside quarter gives its own ground).
  topsAt?: (x: number, z: number) => boolean;
  throwsAt?: (x: number, z: number) => boolean;
};
const inTown = (r: number) => (x: number, z: number) =>
  Math.max(Math.abs(x), Math.abs(z)) < r;
// Hoists on the edges of the flat roofs, each tested in the space of the
// solid boxes: the landing stands on the roof, the hanging point and the
// air under the hook are clear, and a straight throw from the street
// reaches it. Taller roofs first, at least `apart` metres between hooks.
export function placeAnchors(o: Place, limit = most): Anchor[] {
  const s = space(o.boxes);
  const placed: Anchor[] = [];
  const topsIn = o.topsAt ?? inTown(116),
    throwsIn = o.throwsAt ?? inTown(120);
  const tops = o.tops
    .map((b) => ({ b, e: extent(b) }))
    .filter(
      ({ b, e }) =>
        !b.angle &&
        !b.feature &&
        e.y1 >= 5.9 &&
        e.x1 - e.x0 >= 3.5 &&
        e.z1 - e.z0 >= 3.5 &&
        topsIn(b.x, b.z) &&
        !o.keepout.some((k) => inside(k, b.x, b.z, 4)),
    )
    .sort((a, b) => b.e.y1 - a.e.y1 || hash(a.b.x, a.b.z) - hash(b.b.x, b.b.z));
  const degrees = [0, 30, -30, 55, -55, 75, -75].map(
    (d) => (d * Math.PI) / 180,
  );
  for (const { e } of tops) {
    if (placed.length >= limit) break;
    const T = e.y1,
      cx = (e.x0 + e.x1) / 2,
      cz = (e.z0 + e.z1) / 2;
    if (placed.some((a) => Math.hypot(a.x - cx, a.z - cz) < apart - 4))
      continue;
    // The edges by how open the street is beyond them.
    const edges = (
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    )
      .map(([nx, nz]) => {
        const half = nx ? (e.x1 - e.x0) / 2 : (e.z1 - e.z0) / 2,
          length = nx ? e.z1 - e.z0 : e.x1 - e.x0;
        let open = 0;
        for (let d = 1; d <= 10; d++, open++)
          if (
            !s.clear(
              {
                x: cx + nx * (half + d),
                y: Math.max(0, T - 3),
                z: cz + nz * (half + d),
              },
              1.5,
              0.2,
            )
          )
            break;
        return { nx, nz, half, length, open };
      })
      .filter((g) => g.open >= 3)
      .sort((a, b) => b.open - a.open);
    let found: Anchor | undefined;
    for (const g of edges) {
      const tx = g.nz,
        tz = g.nx;
      const along = g.length >= 6 ? [0, 0.28, -0.28] : [0];
      for (const u of along.map((k) => k * g.length)) {
        if (Math.abs(u) > g.length / 2 - 1.3) continue;
        const ex = cx + g.nx * g.half + tx * u,
          ez = cz + g.nz * g.half + tz * u;
        const at = (out: number, y: number, side = 0) => ({
          x: ex + g.nx * out + tx * side,
          y,
          z: ez + g.nz * out + tz * side,
        });
        const hook = at(hoist.out, T + hoist.up),
          via = at(hoist.viaOut, T + hoist.viaUp),
          land = at(-hoist.landIn, T);
        if (placed.some((a) => Math.hypot(a.x - hook.x, a.z - hook.z) < apart))
          continue;
        if (o.quiet?.some((k) => inside(k, hook.x, hook.z, 19))) continue;
        if (o.ladders.some((l) => Math.hypot(l.x - ex, l.z - ez) < 2.4))
          continue;
        if (o.avoid.some((v) => Math.hypot(v.x - land.x, v.z - land.z) < v.r))
          continue;
        if (Math.abs(s.floor(land.x, land.z, T + 0.01) - T) > 0.001) continue;
        if (!s.clear(land) || !s.clear(via)) continue;
        // Room for the post and the beam, and for a swing under the hook.
        const post = at(-hoist.postIn, T, hoist.postSide);
        if (!s.clear(post, hoist.beam + 0.1, 0.1)) continue;
        if (!s.clear(at(hoist.out / 2, T + hoist.beam - 0.1, 0), 0.3, 0.4))
          continue;
        let room = true;
        const low = Math.max(s.floor(hook.x, hook.z, T - 0.5), T - 5);
        for (let y = low; y <= T + 0.5 && room; y += 0.5)
          room = s.clear({ x: hook.x, y, z: hook.z });
        if (!room || !s.line(via, { ...land, y: land.y + 0.02 })) continue;
        // A throw from the street, straight out or at an angle along it.
        let from: Point | undefined;
        for (const D of [8, 10, 6.5, 12, 14]) {
          for (const a of degrees) {
            const c = Math.cos(a),
              sn = Math.sin(a);
            const dx = g.nx * c - g.nz * sn,
              dz = g.nz * c + g.nx * sn;
            const x = hook.x + dx * D,
              z = hook.z + dz * D;
            if (!throwsIn(x, z)) continue;
            if (o.keepout.some((k) => inside(k, x, z, 1))) continue;
            const y = s.floor(x, z, T - 1.3);
            const spot = { x, y, z };
            if (y > land.y - 1.2 || !s.clear(spot)) continue;
            if (Math.abs(s.floor(x, z, y + 0.01) - y) > 0.001) continue;
            if (!s.line(spot, via)) continue;
            from = spot;
            break;
          }
          if (from) break;
        }
        if (!from) continue;
        found = {
          ...hook,
          via,
          land,
          from,
          nx: g.nx,
          nz: g.nz,
          kind: "hoist",
          open: s.floor(hook.x, hook.z, T - 0.5) < 0.5,
        };
        break;
      }
      if (found) break;
    }
    if (found) placed.push(found);
  }
  return placed;
}
// The town's anchors, from the district as it is built. The shop street's
// ground is cleared for its own buildings (src/interiors.ts), so none goes
// there.
// The yard, its practice areas and the gadget course, inside the ring road.
const yard = { x0: -32, x1: 32, z0: -32, z1: 32 };
const cityBoxes = [...city.values()].flatMap((c) => c.solid);
export const cityAnchors = placeAnchors({
  tops: cityBoxes,
  boxes: [...new Set([...solids, ...cityBoxes])],
  ladders: town.ladders,
  avoid: sites.map((p) => ({ x: p.x, z: p.z, r: 2.4 })),
  keepout: [shopRow, yard],
  quiet: [yard],
});
// A few more out of the South Gate, on the riverside quarter's warehouses
// and houses (src/riverside.ts), thrown from its own ground.
const riverBoxes = cityBoxes.filter((b) => b.z < quarter.top);
export const riversideAnchors = placeAnchors(
  {
    tops: riverBoxes,
    boxes: riverBoxes,
    ladders: town.ladders,
    avoid: [],
    keepout: [],
    topsAt: (x, z) => onLand(x, z, 6),
    throwsAt: (x, z) => onLand(x, z, 1.2),
  },
  8,
);
// And on Leeward's flat roofs (src/leeward.ts), thrown from its streets.
const within = (m: number) => (x: number, z: number) => outOf(leeward, x, z) < m;
export const leewardAnchors = placeAnchors(
  {
    tops: leewardSolids.slice(1),
    boxes: leewardSolids,
    ladders: leewardTown.ladders,
    avoid: [],
    keepout: [],
    topsAt: within(-10),
    throwsAt: within(-6),
  },
  12,
);
