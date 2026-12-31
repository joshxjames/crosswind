import { afterAll, beforeAll, expect, it } from "vitest";
import {
  archSpring,
  architecture,
  bounds,
  gripBelow,
  gripRelief,
  ornaments,
  palette,
  relief,
  ribbon,
  unreachable,
} from "../../src/architecture";
import { city, installCity } from "../../src/district";
import { facade, holds, storeyed } from "../../src/holds";
import { decor, solids, type Box } from "../../src/world";

const before = solids.length;
let snapshot = "";
let dressed: ReturnType<typeof ornaments> = [];
beforeAll(() => {
  installCity();
  snapshot = JSON.stringify(solids);
  // The yard and the whole city, each building against everything else.
  dressed = ornaments(solids, solids);
});
afterAll(() => {
  solids.splice(before);
});
const eps = 1e-6;
// How far a piece stands out beyond the owner's faces, the most of x or z.
function proud(p: Box, owner: Box) {
  const q = bounds(p),
    o = bounds(owner);
  return Math.max(0, o.x0 - q.x0, q.x1 - o.x1, o.z0 - q.z0, q.z1 - o.z1);
}
const overlap = (a: number, b: number, c: number, d: number) =>
  Math.min(b, d) - Math.max(a, c);

it("dresses the yard, the city, the gates and the town wall", () => {
  const count = (kind: string) =>
    dressed.filter((d) => d.kind === kind && d.pieces.length).length;
  expect(count("house")).toBeGreaterThan(100);
  expect(count("keep")).toBeGreaterThanOrEqual(4);
  expect(count("masonry")).toBeGreaterThanOrEqual(8);
  // The market gate, the Watch Keep's, and the four in the town wall.
  expect(count("gate")).toBe(6);
  // The south wall in two lengths either side of the South Gate.
  expect(count("wall")).toBe(5);
  // Every building of the training yard is dressed too.
  const bare = solids
    .slice(0, before)
    .filter(facade)
    .filter((b) => !dressed.some((d) => d.owner === b && d.pieces.length));
  expect(bare).toEqual([]);
});

it("never changes the solids that collision, holds and navigation use", () => {
  architecture(solids, solids);
  expect(JSON.stringify(solids)).toBe(snapshot);
  for (const { pieces } of dressed)
    for (const p of pieces) {
      expect(solids.includes(p)).toBe(false);
      expect(decor.includes(p)).toBe(false);
    }
});

it("uses well-formed pieces in the named palette", () => {
  const colours = new Set<string>(Object.values(palette)),
    bad: Box[] = [];
  for (const { pieces } of dressed)
    for (const p of pieces)
      if (
        ![p.x, p.y, p.z, p.w, p.h, p.d, p.angle].every(Number.isFinite) ||
        Math.min(p.w, p.h, p.d) <= 0 ||
        !colours.has(p.colour) ||
        bounds(p).y0 < -eps
      )
        bad.push(p);
  expect(bad).toEqual([]);
});

it("keeps climbable faces thin and the ledges clear for hands", () => {
  let checked = 0;
  const bad: string[] = [];
  for (const { owner, kind, pieces } of dressed) {
    if (kind === "wall" || kind === "gate") continue;
    const top = owner.y + owner.h / 2,
      grips = holds(owner);
    for (const p of pieces) {
      const q = bounds(p),
        out = proud(p, owner);
      // No more than a hand's thickness off the wall.
      if (out > relief + eps) bad.push("proud " + JSON.stringify(p));
      // Nothing rises above the roof the player walks on.
      if (q.y1 > top + eps) bad.push("above roof " + JSON.stringify(p));
      // The grip band under every ledge, and just over it, stays flat.
      if (out > gripRelief + eps)
        for (const h of grips)
          if (q.y1 > h - gripBelow + eps && q.y0 < h + 0.05)
            bad.push("in grip band " + h + " " + JSON.stringify(p));
      checked++;
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
  expect(checked).toBeGreaterThan(10000);
});

it("never clashes with another solid or stands on a walkable top", () => {
  const others = solids.filter((s) => Math.max(s.w, s.d) < 100),
    bad: string[] = [];
  for (const { owner, kind, pieces } of dressed) {
    const near = others.filter((o) => {
      const a = bounds(o),
        b = bounds(owner);
      return (
        o !== owner &&
        overlap(a.x0, a.x1, b.x0 - 2, b.x1 + 2) > 0 &&
        overlap(a.z0, a.z1, b.z0 - 2, b.z1 + 2) > 0 &&
        overlap(a.y0, a.y1, b.y0 - 2, b.y1 + 2) > 0
      );
    });
    for (const p of pieces) {
      const q = bounds(p);
      for (const o of near) {
        const a = bounds(o),
          ox = overlap(q.x0, q.x1, a.x0, a.x1),
          oy = overlap(q.y0, q.y1, a.y0, a.y1),
          oz = overlap(q.z0, q.z1, a.z0, a.z1);
        // An arch meets its piers flush; nothing else touches.
        const tolerance = kind === "gate" ? 0.011 : 0.005;
        if (Math.min(ox, oy, oz) >= tolerance)
          bad.push("clash " + JSON.stringify([p, o]));
        // On top of a walkable surface, beyond the strip along its wall,
        // nothing is taller than a low kerb.
        if (
          ox > relief + 0.01 &&
          oz > relief + 0.01 &&
          q.y0 >= a.y1 - 0.01 &&
          q.y1 - a.y1 >= 0.15 &&
          q.y0 - a.y1 <= 2.2
        )
          bad.push("on top " + JSON.stringify([p, o]));
      }
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
});

it("raises gate arches over the road between the piers", () => {
  const gates = dressed.filter((d) => d.kind === "gate");
  for (const { owner, pieces } of gates) {
    const o = bounds(owner);
    expect(pieces.length).toBeGreaterThan(20);
    for (const p of pieces) {
      const q = bounds(p);
      expect(q.y0).toBeGreaterThanOrEqual(archSpring - eps);
      expect(q.y1).toBeLessThanOrEqual(o.y0 + eps);
      // Along the road between the piers; across it within the faces of
      // the gate, a hand's thickness proud at most. Gates in the town
      // wall's east and west sides run along z.
      const [a, b] = o.x1 - o.x0 >= o.z1 - o.z0 ? ["x", "z"] : ["z", "x"];
      const lo = (k: string) => q[(k + "0") as "x0" | "z0"],
        hi = (k: string) => q[(k + "1") as "x1" | "z1"],
        olo = (k: string) => o[(k + "0") as "x0" | "z0"],
        ohi = (k: string) => o[(k + "1") as "x1" | "z1"];
      expect(lo(a)).toBeGreaterThanOrEqual(olo(a) - eps);
      expect(hi(a)).toBeLessThanOrEqual(ohi(a) + eps);
      expect(lo(b)).toBeGreaterThanOrEqual(olo(b) - relief);
      expect(hi(b)).toBeLessThanOrEqual(ohi(b) + relief);
    }
  }
});

it("puts battlements only on walls nobody can climb", () => {
  const bad: Box[] = [];
  let battlements = 0;
  for (const { owner, kind, pieces } of dressed) {
    if (kind === "gate") continue;
    const top = owner.y + owner.h / 2;
    for (const p of pieces) {
      const q = bounds(p);
      if (q.y1 > top + eps) {
        battlements++;
        if (top < unreachable || storeyed(owner)) bad.push(p);
      }
      // Deep relief, like the corbelled parapet, is far out of reach.
      if (proud(p, owner) > relief + eps && q.y0 <= 20) bad.push(p);
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
  expect(battlements).toBeGreaterThan(300);
});

it("replaces ribbon windows and stays within a draw budget", () => {
  let ribbons = 0;
  for (const c of city.values()) ribbons += c.detail.filter(ribbon).length;
  expect(ribbons).toBeGreaterThan(100);
  for (const c of city.values())
    for (const b of c.detail.filter(ribbon)) expect(b.colour).toBe("#556979");
  const total = dressed.reduce((n, d) => n + d.pieces.length, 0);
  expect(total).toBeLessThan(150000);
  let most = 0;
  for (const c of city.values())
    most = Math.max(most, architecture(c.solid, solids).length);
  expect(most).toBeLessThan(6000);
});
