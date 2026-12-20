import { beforeAll, expect, it } from "vitest";
import manifest from "../../assets/manifest.json";
import { installSites, sites } from "../../src/inventory";
import { installRides, ladders, ropes, zips, sweeps } from "../../src/rides";
import { installProps, plate } from "../../src/props";
import { installPool } from "../../src/pool";
import { plantCover } from "../../src/stealth";
import { Combat, restoreRange } from "../../src/combat";
import {
  city,
  districtSpawn,
  installCity,
  patrolRoutes,
} from "../../src/district";
import { missions } from "../../src/missions";
import { Patrol } from "../../src/patrol";
import { solids, waters, type Box } from "../../src/world";
import { GLASS, PLANK } from "../../src/architecture";
import {
  dressing,
  flames,
  footprint,
  models,
  mountHeight,
  onRoad,
  pieceRect,
  starts,
  testRoutes,
  yard,
  yardPieces,
  variants,
  type Piece,
} from "../../src/dressing";

let pieces: Piece[];
beforeAll(() => {
  // The order the game installs its fixtures in, then the town.
  installSites();
  installRides();
  installProps();
  installPool();
  plantCover();
  restoreRange();
  installCity();
  pieces = dressing();
});
const ground = (p: Piece) => p.y < 0.5;
const rect = pieceRect;
const toPoint = (r: ReturnType<typeof rect>, x: number, z: number) =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
// Distance from a piece to a segment, sampled finely.
function toLine(
  p: Piece,
  a: { x: number; z: number },
  b: { x: number; z: number },
) {
  const r = rect(p),
    n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05) + 1;
  let best = Infinity;
  for (let i = 0; i <= n; i++)
    best = Math.min(
      best,
      toPoint(r, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n),
    );
  return best;
}
const loops = (route: { x: number; z: number }[]) =>
  route.map((a, i) => [a, route[(i + 1) % route.length]] as const);

it("lays the town out the same way every time", () => {
  expect(dressing(77)).toEqual(dressing(77));
  expect(dressing()).toBe(pieces);
  expect(pieces.length).toBeGreaterThan(500);
  for (const kind of Object.keys(models))
    expect(
      pieces.some((p) => p.kind === kind),
      kind,
    ).toBe(true);
  // Every awning and banner has one of the three cloths.
  for (const p of pieces.filter(
    (p) => p.kind === "stall" || p.kind === "bannerpole",
  ))
    expect(["#8e2a22", "#2c4a73", "#b8862b"]).toContain(p.cloth);
});
it("sizes each piece by its model, turned as it stands", () => {
  for (const [kind, id] of Object.entries(models)) {
    const a = manifest.assets.find((m) => m.id === id)!;
    expect(a, id).toBeDefined();
    const [w, h, d] = a.dimensions;
    expect(footprint(kind as Piece["kind"], 0)).toEqual({ w, h, d });
    const turned = footprint(kind as Piece["kind"], Math.PI / 2);
    expect(turned.w).toBeCloseTo(d);
    expect(turned.d).toBeCloseTo(w);
  }
  for (const p of pieces) {
    // A variant is one of the kind's listed models, sized by its own.
    expect([models[p.kind], ...(variants[p.kind] ?? [])]).toContain(p.model);
    const f = footprint(p.kind, p.yaw, p.model);
    expect([p.w, p.h, p.d]).toEqual([f.w, f.h, f.d]);
    expect(manifest.assets.some((a) => a.id === p.model)).toBe(true);
  }
  // Every variant is drawn somewhere.
  for (const id of Object.values(variants).flat())
    expect(
      pieces.some((p) => p.model === id),
      id,
    ).toBe(true);
});
it("passes through no solid and no other piece", () => {
  const all = [
    ...new Set([...solids, ...[...city.values()].flatMap((c) => c.solid)]),
  ].filter((b) => b.w < 100 && b.d < 100);
  const span = (b: Box) => {
    const w = b.cross ? b.d : b.w,
      d = b.cross ? b.w : b.d,
      h = b.h + Math.abs(Math.sin(b.angle)) * d;
    return {
      x0: b.x - w / 2,
      x1: b.x + w / 2,
      z0: b.z - d / 2,
      z1: b.z + d / 2,
      y0: b.y - h / 2,
      y1: b.y + h / 2,
    };
  };
  const boxes = all.map(span);
  const meets = (
    a: ReturnType<typeof rect> & { y0: number; y1: number },
    b: ReturnType<typeof rect> & { y0: number; y1: number },
  ) =>
    a.x0 < b.x1 - 0.005 &&
    b.x0 < a.x1 - 0.005 &&
    a.z0 < b.z1 - 0.005 &&
    b.z0 < a.z1 - 0.005 &&
    a.y0 < b.y1 - 0.005 &&
    b.y0 < a.y1 - 0.005;
  const shapes = pieces.map((p) => ({ ...rect(p), y0: p.y, y1: p.y + p.h }));
  for (const [i, s] of shapes.entries()) {
    const hit = boxes.find((b) => meets(s, b));
    expect(
      hit,
      pieces[i].kind + " at " + pieces[i].x + ", " + pieces[i].z,
    ).toBeUndefined();
    for (let j = i + 1; j < shapes.length; j++)
      if (meets(s, shapes[j]))
        throw Error(
          pieces[i].kind +
            " meets " +
            pieces[j].kind +
            " at " +
            pieces[i].x +
            ", " +
            pieces[i].z,
        );
  }
});
it("keeps clear of spawns, sites, mission marks and the rides", () => {
  for (const p of pieces.filter(ground)) {
    const r = rect(p),
      where = p.kind + " at " + p.x.toFixed(2) + ", " + p.z.toFixed(2);
    for (const s of starts)
      expect(toPoint(r, s.x, s.z), where).toBeGreaterThanOrEqual(4);
    expect(
      toPoint(r, districtSpawn.x, districtSpawn.z),
      where,
    ).toBeGreaterThanOrEqual(4);
    for (const s of sites)
      expect(toPoint(r, s.x, s.z), where).toBeGreaterThanOrEqual(2.2);
    for (const m of missions)
      for (const o of m.objectives)
        if (o.on === "reach")
          expect(
            toPoint(r, o.x, o.z),
            where + " / " + m.id,
          ).toBeGreaterThanOrEqual((o.radius ?? 2) + 1.5);
    for (const l of ladders)
      expect(toPoint(r, l.x, l.z), where).toBeGreaterThanOrEqual(2.5);
    for (const z of zips)
      expect(toLine(p, z.from, z.to), where).toBeGreaterThanOrEqual(2);
    for (const rope of ropes)
      expect(toPoint(r, rope.x, rope.z), where).toBeGreaterThanOrEqual(
        rope.length + 1.5,
      );
    expect(toPoint(r, plate.x, plate.z), where).toBeGreaterThanOrEqual(2);
    for (const s of sweeps())
      expect(
        r.x1 <= s.x - s.w / 2 - 1 ||
          r.x0 >= s.x + s.w / 2 + 1 ||
          r.z1 <= s.z - s.d / 2 - 1 ||
          r.z0 >= s.z + s.d / 2 + 1,
        where,
      ).toBe(true);
    for (const w of waters)
      expect(
        r.x1 <= w.x - w.w / 2 ||
          r.x0 >= w.x + w.w / 2 ||
          r.z1 <= w.z - w.d / 2 ||
          r.z0 >= w.z + w.d / 2,
        where,
      ).toBe(true);
  }
});
it("keeps off the patrol routes and the routes the browser test runs", () => {
  const yardRoutes = new Patrol(new Combat()).agents.map((a) => a.points);
  const trainingRoutes = new Patrol(new Combat(), false, true).agents.map(
    (a) => a.points,
  );
  expect(yardRoutes.length).toBe(5);
  expect(yardRoutes.every((r) => r.length >= 2)).toBe(true);
  const routes = [
    ...patrolRoutes.map((r) => r.map(([x, z]) => ({ x, z }))),
    ...yardRoutes,
    ...trainingRoutes,
  ];
  for (const p of pieces.filter(ground)) {
    const where = p.kind + " at " + p.x.toFixed(2) + ", " + p.z.toFixed(2);
    for (const route of routes)
      for (const [a, b] of loops(route))
        expect(toLine(p, a, b), where).toBeGreaterThanOrEqual(1.75);
    for (const t of testRoutes)
      expect(toLine(p, t.line.a, t.line.b), where).toBeGreaterThanOrEqual(
        t.r - 0.01,
      );
  }
});
it("stays off the roads, inside the walls, and in the yard only where placed by hand", () => {
  for (const p of pieces) {
    const r = rect(p);
    expect(
      Math.max(Math.abs(r.x0), Math.abs(r.x1), Math.abs(r.z0), Math.abs(r.z1)),
    ).toBeLessThanOrEqual(124);
    if (!ground(p)) continue;
    expect(onRoad(r), p.kind + " at " + p.x + ", " + p.z).toBe(false);
    const corners = [
      [r.x0, r.z0],
      [r.x1, r.z1],
      [r.x0, r.z1],
      [r.x1, r.z0],
    ];
    if (corners.some(([x, z]) => yard(x, z)))
      expect(
        yardPieces.some(([k, x, z]) => k === p.kind && x === p.x && z === p.z),
        p.kind + " at " + p.x + ", " + p.z,
      ).toBe(true);
  }
  // Every hand-placed yard piece passed the checks.
  for (const [kind, x, z] of yardPieces)
    expect(
      pieces.some((p) => p.kind === kind && p.x === x && p.z === z),
      kind + " at " + x + ", " + z,
    ).toBe(true);
});
it("hangs wall lights below the first storey ledge, against a wall", () => {
  const walls = [
    ...new Set([...solids, ...[...city.values()].flatMap((c) => c.solid)]),
  ].filter((b) => b.h >= 3.5 && b.w < 100 && b.d < 100 && !b.angle);
  for (const p of pieces.filter(
    (p) => p.kind === "torch" || p.kind === "lantern",
  )) {
    expect(p.y).toBe(mountHeight);
    // Every storey ledge is at least 2.6 m up a wall from the ground.
    expect(p.y + p.h).toBeLessThan(2.6);
    // The back of the bracket is within a few centimetres of a wall face.
    const deep = footprint(p.kind, 0).d / 2,
      backX = p.x + Math.sin(p.yaw) * deep,
      backZ = p.z + Math.cos(p.yaw) * deep;
    const near = walls.some(
      (b) =>
        Math.abs(backX - b.x) <= b.w / 2 + 0.5 &&
        Math.abs(backZ - b.z) <= b.d / 2 + 0.5 &&
        (Math.abs(Math.abs(backX - b.x) - b.w / 2) < 0.5 ||
          Math.abs(Math.abs(backZ - b.z) - b.d / 2) < 0.5),
    );
    expect(near, p.kind + " at " + p.x + ", " + p.z).toBe(true);
  }
});
it("hangs banners and ivy on walls, clear of windows and doors", () => {
  const all = [
    ...new Set([...solids, ...[...city.values()].flatMap((c) => c.solid)]),
  ];
  const walls = all.filter(
    (b) => b.h >= 3.5 && b.w < 100 && b.d < 100 && !b.angle,
  );
  const hung = pieces.filter(
    (p) => p.kind === "wallbanner" || p.kind === "vine",
  );
  expect(hung.filter((p) => p.kind === "wallbanner").length).toBeGreaterThan(5);
  expect(hung.filter((p) => p.kind === "vine").length).toBeGreaterThan(5);
  for (const p of hung) {
    const where = p.kind + " at " + p.x.toFixed(2) + ", " + p.z.toFixed(2);
    // Off the ground, so nothing on foot meets them, and every banner
    // carries one of the three cloths.
    expect(p.y, where).toBeGreaterThan(0.5);
    if (p.kind === "wallbanner")
      expect(["#8e2a22", "#2c4a73", "#b8862b"]).toContain(p.cloth);
    const deep = footprint(p.kind, 0, p.model).d / 2,
      backX = p.x + Math.sin(p.yaw) * deep,
      backZ = p.z + Math.cos(p.yaw) * deep;
    const near = walls.some(
      (b) =>
        Math.abs(backX - b.x) <= b.w / 2 + 0.5 &&
        Math.abs(backZ - b.z) <= b.d / 2 + 0.5 &&
        (Math.abs(Math.abs(backX - b.x) - b.w / 2) < 0.5 ||
          Math.abs(Math.abs(backZ - b.z) - b.d / 2) < 0.5),
    );
    expect(near, where).toBe(true);
    // No window or door behind it, the banner's cloth included.
    const r = pieceRect(p),
      y0 = p.y - (p.kind === "wallbanner" ? 0.8 : 0);
    for (const b of all.filter((b) => b.colour === GLASS || b.colour === PLANK))
      expect(
        b.x + b.w / 2 <= r.x0 - 0.3 ||
          b.x - b.w / 2 >= r.x1 + 0.3 ||
          b.z + b.d / 2 <= r.z0 - 0.3 ||
          b.z - b.d / 2 >= r.z1 + 0.3 ||
          b.y + b.h / 2 <= y0 ||
          b.y - b.h / 2 >= p.y + p.h,
        where,
      ).toBe(true);
  }
});
it("puts a flame on every torch, lantern and brazier", () => {
  const lit = pieces.filter((p) =>
    ["torch", "lantern", "brazier"].includes(p.kind),
  );
  const fire = flames(pieces);
  expect(fire.length).toBe(lit.length);
  fire.forEach((f, i) => {
    const p = lit[i];
    expect(f.kind).toBe(p.kind);
    expect(Math.hypot(f.x - p.x, f.z - p.z)).toBeLessThan(0.4);
    expect(f.y).toBeGreaterThan(p.y);
    expect(f.y).toBeLessThanOrEqual(p.y + p.h + 0.05);
  });
});
