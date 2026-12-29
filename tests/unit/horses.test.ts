import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Combat } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn, type Player } from "../../src/controller";
import { districtSpawn, installCity } from "../../src/district";
import { ids, installSites } from "../../src/inventory";
import { installRides } from "../../src/rides";
import { plantCover } from "../../src/stealth";
import { solids } from "../../src/world";
import {
  dismountTicks,
  footing,
  Horses,
  horseTuning,
  mountTicks,
  playerRide,
  thrownTicks,
  type Horse,
} from "../../src/horses";
import {
  horseBones,
  horseGeometry,
  horsePose,
  horseRig,
  stillPose,
} from "../../src/horseFigure";
import { AgentDriver } from "../../src/characterMotion";
import { clips } from "../../src/clips";
import { baseClip } from "../../src/animator";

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
// A city with its horses and nobody else about but their people.
function stable() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, true).populate(districtSpawn, {
      townsfolk: 0,
      pairs: 0,
      sentries: 0,
    })),
    horses = (c.horses = new Horses(c).populate(districtSpawn)),
    p: Player = { ...spawn(), ...districtSpawn };
  const keys = new Set<string>();
  let yaw = 0;
  const tick = (use = false, jump = false) => {
    const riding = horses.step(p, keys, yaw, jump, use);
    c.step(p, new Set(), yaw, 0, p);
    return riding;
  };
  // Beside a horse, facing it.
  const beside = (h: Horse) => {
    for (const k of [1, -1]) {
      const x = h.pos.x + Math.cos(h.yaw) * k,
        z = h.pos.z - Math.sin(h.yaw) * k;
      Object.assign(p, { x, y: 0, z });
      yaw = p.facing = Math.atan2(h.pos.x - x, h.pos.z - z);
      if (footing(x, z, h.yaw, 0) !== undefined && horses.opening(p, yaw) === h)
        return;
    }
    throw Error("No way to its side");
  };
  const mount = (h: Horse) => {
    beside(h);
    tick(true);
    for (let i = 0; i < mountTicks; i++) tick();
  };
  return {
    c,
    patrol,
    horses,
    p,
    keys,
    tick,
    beside,
    mount,
    look: (y: number) => (yaw = y),
  };
}

it("ties horses up about the city by their owners, and has some ridden", () => {
  const { horses, patrol } = stable();
  const tied = horses.list.filter((h) => h.tied),
    ridden = horses.list.filter((h) => h.rider);
  expect(tied.length).toBeGreaterThanOrEqual(5);
  expect(ridden.length).toBeGreaterThanOrEqual(3);
  for (const h of tied) {
    expect(footing(h.pos.x, h.pos.z, h.yaw, 0)).toBeDefined();
    expect(
      Math.hypot(h.owner!.pos.x - h.pos.x, h.owner!.pos.z - h.pos.z),
    ).toBeLessThan(2.5);
    expect(patrol.agents).toContain(h.owner);
  }
  // One is near where the player sets out.
  expect(
    Math.min(
      ...tied.map((h) =>
        Math.hypot(h.pos.x - districtSpawn.x, h.pos.z - districtSpawn.z),
      ),
    ),
  ).toBeLessThan(40);
});

it("rides the city's riders round the roads without going through walls", () => {
  const { horses, tick } = stable(),
    ridden = horses.list.filter((h) => h.rider),
    gone = ridden.map((h) => h.travelled);
  for (let i = 0; i < 60 * 60; i++) {
    tick();
    if (i % 30) continue;
    for (const h of ridden) {
      expect(
        footing(h.pos.x, h.pos.z, h.yaw, 0),
        h.pos.x + "," + h.pos.z,
      ).toBeDefined();
      expect(h.rider!.pos.x).toBe(h.pos.x);
      // Hit where it is seen: up in the saddle.
      expect(h.rider!.target.body.y).toBeGreaterThan(1.4);
    }
  }
  ridden.forEach((h, i) => expect(h.travelled - gone[i]).toBeGreaterThan(60));
  expect(new AgentDriver().motion(1 / 60, ridden[0].rider!).state).toMatch(
    /^Ride/,
  );
});

it("mounts a tied horse, trots, gallops, jumps and gets down", () => {
  const { horses, p, keys, tick, beside, look, c } = stable(),
    h = horses.list.find((x) => x.tied)!;
  h.owner!.inside = true;
  beside(h);
  expect(horses.prompt(p, p.facing)).toContain("Steal the horse");
  expect(tick(true)).toBe(true);
  let last = p.x,
    leap = 0;
  for (let i = 0; i < mountTicks; i++) {
    const lift = horses.lift;
    tick();
    expect(horses.lift).toBeGreaterThanOrEqual(lift - 1e-9);
    leap = Math.max(leap, Math.abs(p.x - last));
    last = p.x;
  }
  expect(leap).toBeLessThan(0.15);
  expect(horses.mounted).toBe(true);
  expect(p.state).toBe("Ride");
  expect(h.stolen).toBe(true);
  // Nobody saw, so nobody minds.
  expect(c.infamy).toBe(0);
  // Out on a long clear road.
  Object.assign(h.pos, { x: 0, y: 0, z: -45 });
  h.yaw = Math.PI;
  look(Math.PI);
  keys.add("KeyW");
  const pace = (n: number) => {
    for (let i = 0; i < n; i++) tick();
    return h.speed;
  };
  expect(pace(90)).toBeCloseTo(horseTuning.trot, 1);
  keys.add("ShiftLeft");
  expect(pace(120)).toBeGreaterThan(12);
  expect(playerRide(horses)!.state).toBe("RideGallop");
  tick(false, true);
  let top = 0;
  for (let i = 0; i < 60; i++) {
    tick();
    top = Math.max(top, p.y);
  }
  expect(top).toBeGreaterThan(0.7);
  expect(h.grounded).toBe(true);
  // The key reins it in first, then the rider gets down beside it.
  keys.clear();
  tick(true);
  for (let i = 0; i < 200 && horses.mine; i++) tick();
  expect(horses.mine).toBeUndefined();
  expect(p.tr.action).toBe("");
  expect(Math.hypot(p.x - h.pos.x, p.z - h.pos.z)).toBeGreaterThan(0.6);
  // It waits where it was left, and is now the player's to take.
  expect(tick()).toBe(false);
  const at = { ...h.pos };
  for (let i = 0; i < 60; i++) tick();
  expect(h.pos).toEqual(at);
  expect(dismountTicks).toBeGreaterThan(0);
});

it("is stopped by a wall and can turn away from it again", () => {
  const { horses, p, keys, tick, mount, look } = stable(),
    h = horses.list.find((x) => x.tied)!;
  h.owner!.inside = true;
  mount(h);
  Object.assign(h.pos, { x: 0, y: 0, z: -110 });
  h.yaw = Math.PI;
  look(Math.PI);
  keys.add("KeyW").add("ShiftLeft");
  for (let i = 0; i < 300; i++) {
    tick();
    expect(footing(h.pos.x, h.pos.z, h.yaw, h.pos.y)).toBeDefined();
  }
  expect(p.z).toBeGreaterThan(-127.5);
  expect(p.z).toBeLessThan(-122);
  look(0);
  for (let i = 0; i < 300; i++) tick();
  expect(p.z).toBeGreaterThan(-115);
});

it("pulls a rider off to steal the horse, and is known for it", () => {
  const { horses, p, tick, mount, c } = stable(),
    h = horses.list.find((x) => x.rider)!,
    a = h.rider!,
    hp = a.target.hp;
  mount(h);
  expect(horses.mine).toBe(h);
  expect(h.rider).toBeUndefined();
  expect(a.mount).toBeUndefined();
  expect(a.target.hp).toBe(hp);
  expect(c.infamy).toBe(horseTuning.infamy);
  expect(new AgentDriver().motion(1 / 60, a).state).toBe("Thrown");
  // Up again and running, on its own feet.
  for (let i = 0; i < thrownTicks + 60; i++) tick();
  expect(a.thrown).toBe(0);
  expect(a.state).toBe("Retreat");
  expect(a.target.body.y).toBeCloseTo(0.91, 1);
  expect(p.state).toBe("Ride");
});

it("turns the law on a horse thief it can see", () => {
  const { horses, mount, patrol } = stable(),
    h = horses.list.find((x) => x.tied)!,
    guard = patrol.agents.find((a) => a.lawful && a.role === "Watchman")!;
  guard.pos = {
    x: h.pos.x + Math.sin(h.yaw) * 5,
    y: 0,
    z: h.pos.z + Math.cos(h.yaw) * 5,
  };
  guard.yaw = h.yaw + Math.PI;
  mount(h);
  expect(guard.hostile).toBe(true);
});

it("does not ride through another horse", () => {
  const { horses, p, keys, tick, mount, look } = stable(),
    h = horses.list.find((x) => x.tied)!,
    other = horses.list.filter((x) => x.tied)[1];
  h.owner!.inside = other.owner!.inside = true;
  mount(h);
  Object.assign(h.pos, { x: 0, y: 0, z: -30 });
  Object.assign(other.pos, { x: 0, y: 0, z: -48 });
  h.yaw = Math.PI;
  other.yaw = Math.PI / 2;
  look(Math.PI);
  keys.add("KeyW").add("ShiftLeft");
  for (let i = 0; i < 240; i++) tick();
  // Brought up short of its side.
  expect(p.z).toBeGreaterThan(-46.7);
  expect(p.z).toBeLessThan(-44);
});

it("lets nobody on foot walk through a horse", () => {
  const { horses, p, tick } = stable(),
    h = horses.list.find((x) => x.tied)!;
  Object.assign(p, { x: h.pos.x + 0.05, y: 0, z: h.pos.z });
  tick();
  expect(Math.hypot(p.x - h.pos.x, p.z - h.pos.z)).toBeGreaterThan(0.5);
  expect(
    horses.blocking({ x: h.pos.x + 3, y: 0, z: h.pos.z }, { ...h.pos }),
  ).toBe(true);
});

it("builds a sound mesh and plants its feet at every pace", () => {
  const g = horseGeometry("bay"),
    n = g.positions.length / 3;
  expect(n).toBeLessThan(6000);
  expect(g.positions.every(Number.isFinite)).toBe(true);
  expect(g.normals.every(Number.isFinite)).toBe(true);
  expect(Math.max(...g.indices)).toBeLessThan(n);
  for (let i = 0; i < n; i++)
    expect(
      g.weights.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0),
    ).toBeCloseTo(1, 5);
  // Where each bone gets to in the plane of the horse.
  const place = (pose: ReturnType<typeof stillPose>) => {
    const at: { y: number; z: number; a: number }[] = [];
    horseRig.forEach((j, i) => {
      const up = at[j.parent] ?? { y: 0, z: 0, a: 0 },
        c = Math.cos(up.a),
        s = Math.sin(up.a),
        oy = j.offset[1] + (i ? 0 : pose.rise),
        oz = j.offset[2];
      at.push({
        y: up.y + oy * c - oz * s,
        z: up.z + oy * s + oz * c,
        a: up.a + (pose.x[i] * Math.PI) / 180,
      });
    });
    return at;
  };
  for (const [gait, speed] of [
    ["walk", 0],
    ["walk", 1.8],
    ["trot", 4.4],
    ["canter", 8],
    ["gallop", 13],
  ] as const) {
    let least = 1,
      last: number[] | undefined;
    for (let k = 0; k <= 120; k++) {
      const pose = horsePose(stillPose(), {
          gait,
          speed,
          phase: k / 120,
          time: k / 60,
          rear: 0,
          leap: 0,
          turn: 0,
          graze: 0,
          held: 1,
        }),
        at = place(pose),
        feet = ["HoofL", "HoofR", "HindHoofL", "HindHoofR"].map(
          (f) => at[horseBones.indexOf(f)].y,
        );
      least = Math.min(least, ...feet);
      if (speed < 5)
        // Somebody is always on the ground at a walk and a trot, nearly.
        expect(Math.min(...feet)).toBeLessThan(speed < 3 ? 0.21 : 0.3);
      if (last)
        for (const [i, y] of feet.entries())
          expect(Math.abs(y - last[i])).toBeLessThan(0.09);
      last = feet;
    }
    // Never through it.
    expect(least).toBeGreaterThan(0.12);
  }
});

it("has a clip for every way of riding", () => {
  for (const state of [
    "Ride",
    "RideTrot",
    "RideGallop",
    "MountLeft",
    "MountRight",
    "DismountLeft",
    "DismountRight",
    "Thrown",
  ])
    expect(clips[baseClip({ state, speed: 0 })], state).toBeDefined();
  expect(ids.silver).toBeGreaterThan(0);
});
