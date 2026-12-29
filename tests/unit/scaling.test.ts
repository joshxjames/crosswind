import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Combat } from "../../src/combat";
import { chaseTuning, Patrol, type Agent } from "../../src/patrol";
import { spawn, type Player, type Point } from "../../src/controller";
import { districtSpawn, installCity } from "../../src/district";
import { installSites } from "../../src/inventory";
import { installRides } from "../../src/rides";
import { solids, type Box } from "../../src/world";
import { cover, plantCover } from "../../src/stealth";
import { dressing } from "../../src/dressing";
import { cellKey } from "../../src/navigation";
import { scalingTuning } from "../../src/scaling";
import { climbTicks, mantleTicks } from "../../src/traversal";

// Guards after the player: sprinting, climbing buildings, and being lost.
vi.setConfig({ testTimeout: 60_000 });
const before = solids.length;
beforeAll(() => {
  installCity();
  installSites();
  installRides();
  plantCover();
});
afterAll(() => {
  solids.splice(before);
});
const top = (b: Box) => b.y + b.h / 2;
const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function chase() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, true)),
    p: Player = { ...spawn(), ...districtSpawn },
    a = patrol.agents[0];
  // One guard, nobody else about.
  patrol.agents.splice(0, patrol.agents.length, a);
  patrol.watchmen = [];
  patrol.nav.sync(c.build.revision);
  const set = (q: Point) => Object.assign(p, { x: q.x, y: q.y, z: q.z });
  const after = (at: Point) => {
    a.pos = { ...at };
    a.hostile = true;
    a.alert = 1;
    a.last = { x: p.x, y: p.y, z: p.z };
    a.enter("Pursue");
  };
  const run = (ticks: number, until?: () => boolean) => {
    for (let i = 0; i < ticks; i++) {
      patrol.step(p, 0);
      p.health = 100;
      if (until?.()) return i + 1;
    }
    return Infinity;
  };
  return { c, patrol, p, a, set, after, run };
}
// Roofs with a way up from the street, of about each height.
function roofs(patrol: Patrol, n: number, low = 5, high = 12.5) {
  const found = solids.filter(
    (b) =>
      !b.angle &&
      !b.built &&
      !b.feature &&
      Math.min(b.w, b.d) > 4 &&
      top(b) > low &&
      top(b) < high &&
      patrol.scaling.under({ x: b.x, y: top(b), z: b.z }) === b &&
      patrol.scaling.spots(b).length > 0,
  );
  return found.filter((_, i) => i % Math.ceil(found.length / n) === 0);
}
const slow = (h: number) =>
  // What the player's own moves would take: a step a storey and over.
  (Math.ceil(h / 3) - 1) * climbTicks + mantleTicks;

it("climbs after a player on a roof, all over the city, slower than they do", () => {
  const { patrol, a, p, set, after, run } = chase(),
    tried = roofs(patrol, 24);
  expect(tried.length).toBeGreaterThan(15);
  const failed: string[] = [];
  for (const b of tried) {
    const spot = patrol.scaling.spots(b)[0];
    a.perch = a.climb = undefined;
    a.traversing = "";
    a.tries = 0;
    set({ x: b.x, y: top(b), z: b.z });
    after(spot.foot);
    let climbing = 0,
      last = a.pos.y,
      jump = 0;
    const took = run(2400, () => {
      if (a.climb) climbing++;
      jump = Math.max(jump, Math.abs(a.pos.y - last));
      last = a.pos.y;
      return a.perch === b;
    });
    if (took === Infinity || Math.abs(a.pos.y - top(b)) > 0.05)
      failed.push([b.x, b.z, top(b), a.state, a.pos.y].join(" "));
    else {
      expect(climbing).toBeGreaterThan(slow(b.h) * 1.3);
      // Smoothly: never more than a leap's pace.
      expect(jump).toBeLessThan(0.25);
    }
    expect(p.y).toBe(top(b));
  }
  expect(failed).toEqual([]);
});

it("comes down again and goes back to its rounds once it has lost the player", () => {
  const { patrol, a, set, after, run } = chase(),
    [b] = roofs(patrol, 4);
  set({ x: b.x, y: top(b), z: b.z });
  after(patrol.scaling.spots(b)[0].foot);
  expect(run(2400, () => a.perch === b)).toBeLessThan(2400);
  // Gone, far across the city.
  set({ x: -110, y: 0, z: -110 });
  expect(run(6000, () => !a.perch && !a.climb)).toBeLessThan(6000);
  expect(a.pos.y).toBe(0);
  expect(a.hostile).toBe(false);
  expect(a.group).toBe("Routine");
});

it("falls from the wall when killed on it", () => {
  const { patrol, a, set, after, run } = chase(),
    [b] = roofs(patrol, 4, 8);
  set({ x: b.x, y: top(b), z: b.z });
  after(patrol.scaling.spots(b)[0].foot);
  run(2400, () => !!a.climb && a.pos.y > 3);
  expect(a.pos.y).toBeGreaterThan(3);
  a.target.hp = 0;
  expect(run(200, () => !a.climb)).toBeLessThan(200);
  expect(a.pos.y).toBe(0);
});

it("sprints when the player gets ahead, but not as fast as they run", () => {
  const { a, p, set, after, run } = chase();
  // Down the lane inside the west wall.
  set({ x: -125, y: 0, z: -80 });
  after({ x: -125, y: 0, z: -95 });
  let far = 0,
    sprinted = 0;
  run(360, () => {
    p.z += 6 / 60;
    a.last = { x: p.x, y: p.y, z: p.z };
    if (a.sprint) sprinted++;
    far = flat(a.pos, p);
    return false;
  });
  expect(sprinted).toBeGreaterThan(300);
  // Six seconds at 6 m/s against 5.6: the lead has grown a little.
  expect(far).toBeGreaterThan(15);
  expect(far).toBeLessThan(20);
  // Standing still they are soon caught, and it eases off close by.
  run(240);
  expect(flat(a.pos, p)).toBeLessThan(chaseTuning.to);
  expect(a.sprint).toBe(false);
});

it("has its hands on the holds as it climbs, one wall to a climber", () => {
  const { patrol } = chase();
  for (const b of roofs(patrol, 40)) {
    const all = patrol.scaling.spots(b);
    for (const s of all) {
      expect(s.holds.at(-1)).toBeCloseTo(top(b));
      expect(s.holds[0]).toBeLessThan(4.1);
      for (let i = 1; i < s.holds.length; i++)
        expect(s.holds[i] - s.holds[i - 1]).toBeLessThan(3.2);
    }
  }
  expect(scalingTuning.slow).toBeGreaterThan(1);
  expect(scalingTuning.elite).toBeGreaterThan(1);
});

it("leaves the yard's patrol and a mission's hostiles at their own pace", () => {
  const { a, set, after, run } = chase();
  a.lawful = false;
  set({ x: -125, y: 0, z: -80 });
  after({ x: -125, y: 0, z: -95 });
  let sprinted = false;
  run(120, () => (sprinted ||= a.sprint));
  expect(sprinted).toBe(false);
});

it("has shrubs to hide in all over the city, in the open and out of the way", () => {
  const { patrol } = chase(),
    reach = patrol.nav.reach({ x: 64, y: 0, z: 14 }),
    pieces = dressing();
  for (const [x, z] of cover.slice(10)) {
    expect(reach.has(cellKey(x, z)), `${x} ${z}`).toBe(true);
    for (const q of pieces)
      expect(
        Math.abs(q.x - x) > 1.6 || Math.abs(q.z - z) > 1.3,
        `${q.kind} in the shrubs at ${x} ${z}`,
      ).toBe(true);
  }
  // Never more than a minute's run from one, anywhere in the streets.
  let far = 0;
  for (let x = -110; x <= 110; x += 10)
    for (let z = -110; z <= 110; z += 10)
      if (reach.has(cellKey(x, z)))
        far = Math.max(
          far,
          Math.min(...cover.map(([a, b]) => Math.hypot(a - x, b - z))),
        );
  expect(far).toBeLessThan(60);
});

it("loses the player in the shrubs once out of sight, but not in plain view", () => {
  for (const seen of [false, true]) {
    const { a, p, patrol, set, after, run } = chase(),
      [x, z] = [2, 62];
    // From up the street, with a clear run at the shrubs. Last seen half way
    // there, or going into them.
    const from = Array.from({ length: 48 }, (_, i) => ({
      x: x + 20 * Math.sin((i * Math.PI) / 24),
      y: 0,
      z: z + 20 * Math.cos((i * Math.PI) / 24),
    })).find((q) => patrol.nav.straight(q, { x, y: 0, z }))!;
    expect(from).toBeDefined();
    set(
      seen
        ? { x, y: 0, z }
        : { x: (x + from.x) / 2, y: 0, z: (z + from.z) / 2 },
    );
    after(from);
    set({ x, y: 0, z });
    p.height = 1;
    p.grounded = true;
    let caught = false;
    run(2400, () => {
      caught ||= a.visible;
      return !a.hostile;
    });
    expect(caught).toBe(seen);
    if (!seen) expect(a.hostile).toBe(false);
  }
});

it("stands at the edge of a roof above the player rather than running there", () => {
  const { patrol, a, p, set, after, run } = chase(),
    // How far it says it has gone against how far it went, second by second.
    onTheSpot = (b: Agent) => {
      let from = { ...b.pos },
        walked = b.travelled,
        most = 0,
        idle = 0;
      run(1200, () => {
        if (patrol.frame % 60) return false;
        const net = flat(b.pos, from);
        if (b.travelled - walked > 1 && net < 0.2 && !b.climb) idle++;
        most = Math.max(most, idle);
        from = { ...b.pos };
        walked = b.travelled;
        return false;
      });
      return most;
    };
  // A guard that has climbed up, the player gone where it cannot follow.
  const [b] = roofs(patrol, 4);
  set({ x: b.x, y: top(b), z: b.z });
  after(patrol.scaling.spots(b)[0].foot);
  run(2400, () => a.perch === b);
  expect(onTheSpot(a)).toBeLessThan(2);
  // A sentry kept to its roof, the player in the street below.
  const sentry = patrol.recruit("Guard", [
    { x: b.x - 1, y: top(b), z: b.z },
    { x: b.x + 1, y: top(b), z: b.z },
  ]);
  sentry.roof = {
    x0: b.x - 1.5,
    x1: b.x + 1.5,
    z0: b.z - 1.5,
    z1: b.z + 1.5,
    y: top(b),
    streets: 9,
  };
  sentry.lawful = sentry.hostile = true;
  set(patrol.scaling.spots(b)[0].foot);
  sentry.last = { x: p.x, y: p.y, z: p.z };
  sentry.alert = 1;
  sentry.enter("Pursue");
  let faced = 0;
  run(120, () => {
    sentry.lost = 0;
    sentry.last = { x: p.x, y: p.y, z: p.z };
    faced = Math.cos(
      sentry.yaw - Math.atan2(p.x - sentry.pos.x, p.z - sentry.pos.z),
    );
    return false;
  });
  expect(sentry.state).toBe("Pursue");
  expect(faced).toBeGreaterThan(0.99);
  const still = sentry.travelled;
  run(60, () => {
    sentry.lost = 0;
    return false;
  });
  expect(sentry.travelled - still).toBeLessThan(0.05);
});
