import { expect, it } from "vitest";
import { Agent, Patrol } from "../../src/patrol";
import { Combat } from "../../src/combat";
import { spawn } from "../../src/controller";
import { corner, passing, steerTuning, turnTo, wrap } from "../../src/steering";

const pt = (x: number, z: number) => ({ x, y: 0, z });
// Townsfolk on the open ground of the yard, each on a path of its own.
function meeting(routes: [number, number][][], role: "Civilian" | "Guard") {
  const patrol = new Patrol(new Combat()),
    p = { ...spawn(), x: 200, z: 200 };
  patrol.agents = routes.map((r) => {
    const a = new Agent(
      role,
      r.map(([x, z]) => pt(x, z)),
    );
    a.state = "Patrol";
    return a;
  });
  return { patrol, agents: patrol.agents, step: () => patrol.step(p, 0) };
}
it("comes round to a heading without a jerk or going past it", () => {
  let t = { yaw: 0, spin: 0 },
    before = 0,
    ticks = 0;
  const goal = 2.5;
  while (t.yaw !== goal && ticks < 600) {
    t = turnTo(t.yaw, goal, t.spin, steerTuning.still);
    expect(t.yaw - before).toBeLessThanOrEqual(steerTuning.still / 60 + 1e-6);
    expect(t.yaw).toBeLessThanOrEqual(goal);
    before = t.yaw;
    ticks++;
  }
  expect(t.yaw).toBe(goal);
  // About as long as a person takes over it.
  expect(ticks / 60).toBeGreaterThan(1);
  expect(ticks / 60).toBeLessThan(2);
  // The short way round.
  expect(turnTo(3, -3, 0, 3).yaw).toBeGreaterThan(3);
});
it("slows for a corner and stops for a turn about", () => {
  expect(corner(0)).toBe(1);
  expect(corner(0.8)).toBeLessThan(0.6);
  expect(corner(Math.PI)).toBe(0);
});
it("sends two who meet head on past each other on their own right", () => {
  const at = { x: 0, y: 0, z: 0 },
    one = passing(at, 0, 1.35, [{ x: 0, z: 3, vx: 0, vz: -1.35 }]);
  expect(one.shift).toBeGreaterThan(0.1);
  // Nobody coming, or going away: straight on.
  expect(passing(at, 0, 1.35, [{ x: 0, z: -2, vx: 0, vz: 0 }]).shift).toBe(0);
  expect(passing(at, 0, 1.35, [{ x: 3, z: 0, vx: 1, vz: 0 }]).shift).toBe(0);
});
for (const [name, routes] of [
  [
    "head on",
    [
      [
        [-4, -12],
        [4, -12],
      ],
      [
        [4, -12],
        [-4, -12],
      ],
    ],
  ],
  [
    "crossing",
    [
      [
        [-3, -13],
        [3, -13],
      ],
      [
        [0, -16],
        [0, -10],
      ],
    ],
  ],
  [
    "four at once",
    [
      [
        [-3, -12],
        [3, -12],
      ],
      [
        [3, -12],
        [-3, -12],
      ],
      [
        [0, -15],
        [0, -9],
      ],
      [
        [0, -9],
        [0, -15],
      ],
    ],
  ],
] as [string, [number, number][][]][])
  it(`has people meeting ${name} walk round each other, smoothly`, () => {
    for (const role of ["Civilian", "Guard"] as const) {
      const { agents, step } = meeting(routes, role);
      let least = Infinity,
        halted = 0;
      const arrived = new Set<Agent>();
      for (let i = 0; i < 480; i++) {
        const before = agents.map((a) => ({ ...a.pos, yaw: a.yaw }));
        step();
        agents.forEach((a, k) => {
          const b = before[k],
            moved = Math.hypot(a.pos.x - b.x, a.pos.z - b.z);
          // Never a jump, nor a snap of the body round.
          expect(moved).toBeLessThan(1.6 / 60);
          expect(Math.abs(wrap(a.yaw - b.yaw))).toBeLessThan(5.6 / 60);
          if (a.state === "Idle") arrived.add(a);
          if (!arrived.has(a) && i > 40 && a.going < 0.05) halted++;
          for (const o of agents)
            if (o !== a)
              least = Math.min(
                least,
                Math.hypot(a.pos.x - o.pos.x, a.pos.z - o.pos.z),
              );
        });
      }
      expect(arrived.size, role).toBe(agents.length);
      expect(least, role).toBeGreaterThan(0.55);
      expect(halted, role).toBeLessThan(60);
    }
  });
it("rounds a corner facing the way it goes", () => {
  const { agents, step } = meeting(
    [
      [
        [0, -9],
        [0, -15],
        [4, -15],
        [4, -9],
      ],
    ],
    "Guard",
  );
  const [a] = agents;
  for (let i = 0; i < 900; i++) {
    const b = { ...a.pos };
    step();
    const dx = a.pos.x - b.x,
      dz = a.pos.z - b.z;
    // Off by no more than the last of a stop on the point itself.
    if (Math.hypot(dx, dz) > 0.6 / 60)
      expect(Math.cos(Math.atan2(dx, dz) - a.yaw)).toBeGreaterThan(0.9);
  }
});
