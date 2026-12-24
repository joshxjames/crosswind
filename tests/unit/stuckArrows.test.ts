import { afterEach, beforeEach, expect, it } from "vitest";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { stuckArrows } from "../../src/archery";
import { StuckArrows, pluckTuning } from "../../src/stuckArrows";
import { box, type Box } from "../../src/world";
import { move, type Point } from "../../src/controller";
import { Animator } from "../../src/animator";
import { PlayerDriver, pluckHand } from "../../src/characterMotion";
import { index, makeRig, rotate, solve } from "../../src/skeleton";

beforeEach(restoreRange);
afterEach(restoreRange);
// At the range with the bow, facing the middle bot along +z.
function range(z = -17) {
  const p = { ...spawn(), x: -19, z };
  const c = new Combat();
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 10);
  c.equip(bowSlot);
  function run(n: number, keys: string[] = [], pitch = 0) {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, pitch, { x: -19, y: 1.2, z: z - 3 });
      c.cues.length = 0;
    }
  }
  return { p, c, run, bot: c.targets[1] };
}

it("leaves an arrow shot into the ground where it landed, point in", () => {
  const { c, run } = range();
  // Aimed well down, a snap shot goes into the ground a few metres on.
  run(1, ["Fire"], 0.25);
  run(90, [], 0.25);
  expect(c.arrows.length).toBe(0);
  expect(c.stuck.list.length).toBe(1);
  const { at, dir } = c.stuck.place(c.stuck.list[0]);
  // Ahead of the player, along the line it flew in, pointing down.
  expect(at.z).toBeGreaterThan(-17);
  expect(Math.abs(at.x + 19)).toBeLessThan(0.3);
  expect(dir.y).toBeLessThan(-0.3);
  expect(Math.hypot(dir.x, dir.y, dir.z)).toBeCloseTo(1);
  // A little way under the surface, and staying there.
  expect(at.y).toBeLessThan(0.01);
  expect(at.y).toBeGreaterThan(-0.15);
  run(300);
  expect(c.stuck.place(c.stuck.list[0]).at).toEqual(at);
});
it("keeps an arrow in a target and carries it when the target moves", () => {
  const { c, run, bot } = range();
  run(1, ["Fire"]);
  run(1);
  run(30);
  expect(bot.hp).toBe(45);
  expect(c.stuck.list.length).toBe(1);
  const s = c.stuck.list[0];
  expect(s.target).toBe(bot);
  const before = c.stuck.place(s).at;
  // The point is in the body, past its near face.
  expect(before.z).toBeGreaterThan(bot.body.z - bot.body.d / 2);
  bot.body.x += 1.5;
  bot.body.y += 0.4;
  const after = c.stuck.place(s).at;
  expect(after.x - before.x).toBeCloseTo(1.5);
  expect(after.y - before.y).toBeCloseTo(0.4);
  expect(after.z).toBeCloseTo(before.z);
  // Gone with the target once it is destroyed.
  bot.hp = 0;
  run(1);
  expect(c.stuck.list.length).toBe(0);
});
it("turns an arrow in an agent with him and keeps it in his body", () => {
  const arrows = new StuckArrows();
  const body = box(0, 0.91, 0, 0.78, 1.82, 0.258, "#fff"),
    target = { hp: 50, kind: "npc" },
    agent = { yaw: 0 };
  // Struck in the chest from in front (he faces +z), flying along -z.
  const s = arrows.add(
    { x: 0, y: 1.3, z: 0.34 },
    { x: 0, y: 0, z: -1 },
    stuckArrows.depth.body,
    body,
    target,
    agent,
  );
  expect(arrows.place(s).at.z).toBeCloseTo(0.34 - stuckArrows.depth.body);
  // He turns to face +x and walks on: it is in his front still.
  agent.yaw = Math.PI / 2;
  body.x = 3;
  const { at, dir } = arrows.place(s);
  expect(at.x).toBeCloseTo(3 + 0.34 - stuckArrows.depth.body);
  expect(at.z).toBeCloseTo(0);
  expect(dir.x).toBeCloseTo(-1);
  // Dead, he keeps it.
  target.hp = 0;
  arrows.step();
  expect(arrows.list).toHaveLength(1);
});
it("keeps only the newest arrows", () => {
  const arrows = new StuckArrows();
  for (let i = 0; i < stuckArrows.keep + 10; i++)
    arrows.add({ x: i, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }, 0.05);
  expect(arrows.list).toHaveLength(stuckArrows.keep);
  expect(arrows.list[0].at.x).toBe(10);
});
it("pulls a spent arrow back into the quiver with the collect key", () => {
  const { p, c, run } = range();
  run(1, ["Fire"], 0.25);
  run(90, [], 0.25);
  const before = c.pack.count(ids.arrows);
  const { at } = c.stuck.place(c.stuck.list[0]);
  // Too far to reach from where it was shot.
  Object.assign(p, { x: at.x, z: at.z - 0.8 });
  run(1, ["KeyG"]);
  // The hand reaches for it first: it comes out on the tug.
  expect(c.pluck).toBeDefined();
  run(pluckTuning.tug - 2);
  expect(c.stuck.list.length).toBe(1);
  expect(c.pack.count(ids.arrows)).toBe(before);
  run(1);
  expect(c.stuck.list.length).toBe(0);
  expect(c.pack.count(ids.arrows)).toBe(before + 1);
  run(pluckTuning.ticks);
  expect(c.pluck).toBeUndefined();
});
// One arrow stuck with its point at `tip`, flown along `dir`, and the
// player `back` metres behind it facing away to the side.
function pulling(
  tip: Point,
  dir: Point,
  back = 1.1,
  on?: Box,
  target?: { hp: number; kind: string },
) {
  const c = new Combat(),
    rig = makeRig(),
    a = new Animator(rig),
    d = new PlayerDriver();
  const s = c.stuck.add(tip, dir, 0, on, target);
  const p = { ...spawn(), x: tip.x + 0.3, y: 0, z: tip.z - back, facing: 2 };
  const before = c.pack.count(ids.arrows);
  const ticks: {
    tick: number;
    there: boolean;
    gained: boolean;
    note: string;
    clip?: string;
    gap: number;
    moved: boolean;
  }[] = [];
  for (let i = 0; i < pluckTuning.ticks + 4; i++) {
    const at = { x: p.x, z: p.z };
    // Walking keys held all through: they do not move the player.
    const keys = new Set(i ? ["KeyW"] : ["KeyG", "KeyW"]);
    move(p, c.holdStill(keys), 0, false);
    c.step(p, keys, 0, 0, { x: p.x, y: 1.5, z: p.z - 3 });
    const m = d.motion(1 / 60, p, c, 0),
      pose = a.update(1 / 60, m);
    pluckHand(rig, pose, p, c);
    // The grip in the right palm, in the world, against the shaft.
    const sv = solve(rig, pose),
      h = sv.at[index.RightHand],
      o = rotate(sv.turn[index.RightHand], [0, -0.07, 0.02]),
      x = h[0] + o[0],
      z = h[2] + o[2],
      cos = Math.cos(p.facing),
      sin = Math.sin(p.facing);
    const g = c.stuck.grip(s),
      gap = Math.hypot(
        p.x + x * cos + z * sin - g.x,
        p.y + h[1] + o[1] - g.y,
        p.z - x * sin + z * cos - g.z,
      );
    ticks.push({
      tick: c.pluck?.tick ?? -1,
      there: c.stuck.list.includes(s),
      gained: c.pack.count(ids.arrows) > before,
      note: c.feedback,
      clip: m.upper,
      gap,
      moved: Math.hypot(p.x - at.x, p.z - at.z) > 1e-4,
    });
  }
  return ticks;
}
it.each([
  [
    "in the ground",
    { x: 0, y: -0.05, z: 0 },
    { x: 0, y: -0.8, z: 0.6 },
    "pluckLow",
  ],
  [
    "in a wall at chest height",
    { x: 0, y: 1.3, z: 0 },
    { x: 0, y: -0.1, z: 1 },
    "pluckMid",
  ],
  ["high up", { x: 0, y: 2.1, z: 0 }, { x: 0, y: 0.3, z: 0.95 }, "pluckHigh"],
] as const)(
  "reaches for an arrow %s, the hand on its shaft, and it comes free on the tug",
  (_, tip, d, clip) => {
    const l = Math.hypot(d.x, d.y, d.z),
      dir = { x: d.x / l, y: d.y / l, z: d.z / l };
    const ticks = pulling(tip, dir);
    const { tug, ticks: all } = pluckTuning;
    for (const t of ticks.filter((t) => t.tick > 0)) {
      expect(t.clip).toBe(clip);
      // In the quiver on the tug frame and not before.
      expect(t.there).toBe(t.tick < tug);
      expect(t.gained).toBe(t.tick >= tug);
      expect(t.note === "+1 Arrow").toBe(t.tick >= tug);
    }
    // Closed on the shaft through the grip, up to the tug.
    for (const t of ticks.filter((t) => t.tick >= 0.75 * tug && t.tick < tug))
      expect(t.gap).toBeLessThan(clip === "pluckHigh" ? 0.05 : 0.01);
    // Stepped in and turned to it during the reach, and held still after.
    expect(ticks.slice(0, pluckTuning.step).some((t) => t.moved)).toBe(true);
    expect(ticks.slice(pluckTuning.step + 1, all).some((t) => t.moved)).toBe(
      false,
    );
    expect(ticks[all].tick).toBe(-1);
  },
);
it("pulls one from a body down on the ground the same way", () => {
  const body = box(0, 0.15, 0, 1.8, 0.3, 0.5, "#fff"),
    bot = { hp: 0, kind: "npc" };
  const ticks = pulling(
    { x: 0, y: 0.25, z: 0 },
    { x: 0, y: -0.6, z: 0.8 },
    1.1,
    body,
    bot,
  );
  const t = ticks.find((t) => t.tick === pluckTuning.tug - 1)!;
  expect(t.clip).toBe("pluckLow");
  expect(t.gap).toBeLessThan(0.01);
  expect(ticks.find((t) => t.tick === pluckTuning.tug)!.gained).toBe(true);
});
it("leaves an arrow in a living foe and one out of reach above", () => {
  const arrows = new StuckArrows(),
    p = { x: 0, y: 0, z: 0 };
  arrows.add({ x: 0, y: 1, z: 0.5 }, { x: 0, y: 0, z: 1 }, 0, undefined, {
    hp: 10,
    kind: "bot",
  });
  arrows.add({ x: 0.2, y: 2.9, z: 0.3 }, { x: 0, y: 0, z: 1 }, 0);
  expect(arrows.nearest(p)).toBe(arrows.list[1]);
  expect(arrows.nearest(p, pluckTuning.top)).toBeUndefined();
});
