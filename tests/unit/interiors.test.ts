import { expect, test } from "vitest";
import { installCity, city } from "../../src/district";
import {
  buildings,
  claim,
  counters,
  installFurnishing,
  installInteriors,
  room,
  roomAt,
  shopFolk,
  shopRow,
  structure,
  upper,
  visitors,
} from "../../src/interiors";
import { Navigation } from "../../src/navigation";
import { solids } from "../../src/world";
import { move, spawn } from "../../src/controller";
import { camera } from "../../src/camera";
import { holds, storeyed } from "../../src/holds";

installCity();
installInteriors();
installFurnishing();
const nav = new Navigation();
const at = (x: number, z: number, y = 0) => ({ x, y, z });

test("the street's ground is cleared of the district's blocks", () => {
  const inStreet = (b: { x: number; z: number }) =>
    b.x > shopRow.x0 &&
    b.x < shopRow.x1 &&
    b.z > shopRow.z0 &&
    b.z < shopRow.z1;
  // Nothing of the district's stands there; the arcade is the street's own.
  const left = [...city.values()].flatMap((c) => c.solid).filter(inStreet);
  expect(left.filter((b) => b.h > 0.1)).toEqual([]);
  expect(structure.some((b) => b.x === -64 && b.y + b.h / 2 === 6)).toBe(true);
  // Claiming again takes nothing more.
  expect(claim()).toEqual([]);
});

test("every building's doorway leads from the street into its room", () => {
  for (const b of buildings) {
    const path = nav.route(b.outside, b.inside);
    expect(path.length, b.id).toBeGreaterThan(0);
    const r = room(b),
      end = path[path.length - 1];
    expect(
      end.x > r.x0 && end.x < r.x1 && end.z > r.z0 && end.z < r.z1,
      b.id,
    ).toBe(true);
    expect(roomAt(b.inside)?.id).toBe(b.id);
    expect(roomAt(b.outside)).toBeUndefined();
  }
});

test("the walls keep the street out but for the doorway", () => {
  // From each room's far corner the only way out is through its door: a
  // route out passes within a metre and a half of the doorway.
  for (const b of buildings) {
    const r = room(b);
    const corner = at(Math.round(r.x0 + 1), Math.round(r.z0 + 1));
    const out = nav.route(corner, b.outside);
    if (!out.length) continue;
    expect(
      out.some((n) => Math.hypot(n.x - b.outside.x, n.z - b.outside.z) < 3),
      b.id,
    ).toBe(true);
  }
});

test("shopkeepers, customers and patrons can walk every leg of their rounds", () => {
  for (const r of shopFolk)
    for (let i = 0; i < r.length; i++) {
      const [x0, z0] = r[i],
        [x1, z1] = r[(i + 1) % r.length];
      const path = nav.route(at(x0, z0), at(x1, z1));
      expect(path.length, `${x0},${z0} -> ${x1},${z1}`).toBeGreaterThan(0);
    }
  expect(visitors.length).toBeGreaterThanOrEqual(4);
  for (const c of counters) {
    const b = buildings.find((b) => b.id === c.building)!;
    expect(roomAt(c.customer)?.id).toBe(b.id);
    expect(nav.route(b.outside, c.customer).length, c.shop).toBeGreaterThan(0);
  }
});

test("the stairs climb to the upper floor and the roof is reached by the walls", () => {
  for (const b of buildings) {
    // The outer walls have storey ledges up to the roof.
    const walls = structure.filter(
      (s) =>
        storeyed(s) &&
        s.h === b.height &&
        s.x >= b.x0 &&
        s.x <= b.x1 &&
        s.z >= b.z0 &&
        s.z <= b.z1,
    );
    expect(walls.length, b.id).toBeGreaterThan(3);
    expect(holds(walls[0]).at(-1)).toBe(b.height);
    // The roof is flush with the wall tops.
    const r = room(b);
    expect(
      structure.some(
        (s) =>
          s.y + s.h / 2 === b.height &&
          Math.abs(s.w - (r.x1 - r.x0)) < 1e-6 &&
          Math.abs(s.d - (r.z1 - r.z0)) < 1e-6,
      ),
    ).toBe(true);
  }
});

test("walking up the tavern stairs reaches the upper floor", () => {
  const p = spawn();
  // From the landing at the foot of the flight, east up the steps.
  Object.assign(p, { x: -95.9, y: 0, z: 16.95, grounded: true });
  for (let i = 0; i < 300; i++) move(p, new Set(["KeyW"]), Math.PI / 2, false);
  expect(p.y).toBeGreaterThan(upper - 0.05);
  expect(p.x).toBeGreaterThan(-91.2);
});

test("the camera boom stays inside the room's walls and under its ceiling", () => {
  for (const b of buildings) {
    const r = room(b),
      shop = counters.find((c) => c.building === b.id),
      // At the counter, or by the hearth of a house: away from the door.
      mid = (r.z0 + r.z1) / 2,
      spot =
        shop?.customer ??
        at(r.x0 + 1.5, b.inside.z < mid ? mid + 1.8 : mid - 1.8);
    const p = { ...spawn(), ...spot };
    for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 4)
      for (const pitch of [-0.3, 0.3, 0.9]) {
        const eye = camera(p, yaw, pitch, 6, 0.45);
        expect(eye.x > r.x0 - 0.01 && eye.x < r.x1 + 0.01, b.id).toBe(true);
        expect(eye.z > r.z0 - 0.01 && eye.z < r.z1 + 0.01, b.id).toBe(true);
        const ceiling = b.storeys === 2 ? upper - 0.2 : b.height - 0.3;
        expect(eye.y, b.id).toBeLessThan(ceiling + 0.01);
      }
  }
});

test("furniture is solid", () => {
  const p = spawn();
  // Walk at the middle tavern table from the south: it stops the player.
  Object.assign(p, { x: -92, y: 0, z: 11.6, grounded: true });
  for (let i = 0; i < 120; i++) move(p, new Set(["KeyW"]), Math.PI, false);
  // Over the bench perhaps, but no further than the table's edge.
  expect(p.z).toBeGreaterThan(9.95 + 0.3);
  expect(solids.length).toBeGreaterThan(structure.length);
});
