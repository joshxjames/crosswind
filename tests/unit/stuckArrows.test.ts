import { afterEach, beforeEach, expect, it } from "vitest";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { stuckArrows } from "../../src/archery";
import { StuckArrows } from "../../src/stuckArrows";
import { box } from "../../src/world";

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
  expect(c.stuck.list.length).toBe(0);
  expect(c.pack.count(ids.arrows)).toBe(before + 1);
});
