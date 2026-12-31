import { expect, it } from "vitest";
import { Combat } from "../../src/combat";
import { spawn, type Player } from "../../src/controller";
import { ids } from "../../src/inventory";
import { Patrol, type Agent } from "../../src/patrol";
import { pocketTuning } from "../../src/pickpocket";
import { lifting } from "../../src/moves/pickpocket";
import { foldHood, hoodTuning } from "../../src/hood";
import { PlayerDriver } from "../../src/characterMotion";

// The open ground of the yard, one mark standing with its back to the
// player, and at will a watchman looking on.
function street(crouched = true) {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, false, true)),
    a = patrol.agents.find((x) => x.role === "Civilian")!,
    guard = patrol.watchmen[0];
  patrol.agents.splice(0, patrol.agents.length, a);
  const place = (b: Agent, x: number, z: number, yaw: number) => {
    b.pos = { x, y: 0, z };
    b.yaw = yaw;
    b.points.splice(0, b.points.length, { ...b.pos }, { ...b.pos, x: x + 0.1 });
    b.dwell = 1e6;
    b.age = 0;
    b.path = [];
    Object.assign(b.target.body, { x, y: 0.91, z });
  };
  place(a, 20, -20, 0);
  const p: Player = { ...spawn(), x: 20, y: 0, z: -21, facing: 0 };
  if (crouched) p.height = 1.1;
  const step = (n: number, ...keys: string[]) => {
    for (let i = 0; i < n; i++) c.step(p, new Set(keys), 0, 0, p);
  };
  return {
    c,
    patrol,
    a,
    p,
    step,
    look() {
      patrol.agents.push(guard);
      place(guard, 20, -28, 0);
      return guard;
    },
  };
}

it("lifts a purse from behind, once, and unfelt from a crouch", () => {
  const { c, patrol, a, p, step } = street(),
    had = c.pack.count(ids.silver);
  expect(c.pockets.opening(patrol, p, 0)?.a).toBe(a);
  step(1, "KeyG");
  expect(c.pockets.job?.a).toBe(a);
  expect(new PlayerDriver().motion(1 / 60, p, c, 0).upper).toBe("pickpocket");
  // The feet may follow the mark, but nothing quicker.
  expect([...c.holdStill(new Set(["KeyW", "Space", "ShiftLeft"]))]).toEqual([
    "KeyW",
  ]);
  step(lifting);
  expect(c.pack.count(ids.silver)).toBeGreaterThan(had);
  step(pocketTuning.ticks);
  expect(c.pockets.job).toBeUndefined();
  expect(c.pockets.opening(patrol, p, 0)).toBeUndefined();
  step(pocketTuning.felt + 60);
  expect(c.infamy).toBe(0);
  expect(a.group).toBe("Routine");
});

it("cannot rob someone looking, too far off or at a run", () => {
  const { c, patrol, a, p } = street();
  a.yaw = Math.PI;
  expect(c.pockets.opening(patrol, p, 0)).toBeUndefined();
  a.yaw = 0;
  p.z -= 1;
  expect(c.pockets.opening(patrol, p, 0)).toBeUndefined();
  p.z += 1;
  p.vz = 6;
  expect(c.pockets.opening(patrol, p, 0)).toBeUndefined();
});

it("loses a mark that walks off before the purse is out", () => {
  const { c, a, step } = street(),
    had = c.pack.count(ids.silver);
  step(1, "KeyG");
  step(10);
  a.pos.z += 3;
  step(1);
  expect(c.pockets.job).toBeUndefined();
  expect(c.pack.count(ids.silver)).toBe(had);
});

it("is felt a moment later when done standing up", () => {
  const { c, a, step } = street(false);
  step(1, "KeyG");
  step(pocketTuning.ticks);
  expect(c.infamy).toBe(0);
  step(pocketTuning.felt);
  expect(c.infamy).toBe(pocketTuning.infamy);
  expect(a.state).toBe("Retreat");
});

it("turns a watchman who sees the hand go in on the thief", () => {
  const { c, patrol, p, step, look } = street(),
    guard = look();
  expect(c.pockets.opening(patrol, p, 0)?.prompt).toContain("(watched)");
  step(1, "KeyG");
  step(lifting + 1);
  expect(guard.hostile).toBe(true);
  expect(c.infamy).toBe(pocketTuning.infamy);
});

it("wears the hood down until it is pulled up, and is harder to know", () => {
  const { c, patrol, p, step, look } = street(false),
    guard = look();
  expect(c.hood.up).toBe(false);
  expect(c.hood.pos).toBe(0);
  // At the edge of its sight.
  let far = 0;
  for (let d = 6; d < 30; d += 0.25) {
    guard.pos.z = p.z - d;
    if (patrol.canSee(guard, p)) far = d;
  }
  guard.pos.z = p.z - far;
  step(1, "Hood");
  expect(new PlayerDriver().motion(1 / 60, p, c, 0).upper).toBe("hoodUp");
  // Still in view until it is right up.
  guard.pos.z = p.z - far;
  guard.yaw = 0;
  expect(patrol.canSee(guard, p)).toBe(true);
  step(hoodTuning.ticks);
  expect(c.hood.pos).toBe(1);
  guard.pos.z = p.z - far;
  guard.yaw = 0;
  expect(patrol.canSee(guard, p)).toBe(false);
  // One already after the player is not fooled.
  guard.enter("Pursue");
  guard.pos.z = p.z - far;
  guard.yaw = 0;
  expect(patrol.canSee(guard, p)).toBe(true);
  step(1);
  step(1, "Hood");
  step(hoodTuning.ticks);
  expect(c.hood.pos).toBe(0);
});

it("lays the hood back between the shoulders and swings it over the head", () => {
  const brow: [number, number, number] = [0, 1.79, 0.12],
    n: [number, number, number] = [0, 1, 0];
  // Up, it is where the model has it, a little clear of the crown.
  expect(foldHood(brow, n, 1)[0][1]).toBeCloseTo(1.802);
  expect(foldHood(brow, n, 1)[0][2]).toBe(0.12);
  const down = foldHood(brow, n, 0)[0];
  expect(down[2]).toBeLessThan(-0.1);
  expect(down[1]).toBeLessThan(1.65);
  expect(down[1]).toBeGreaterThan(1.3);
  // Over the crown, not through the face.
  let top = 0;
  for (let t = 0; t <= 1; t += 0.05)
    top = Math.max(top, foldHood(brow, n, t)[0][1]);
  expect(top).toBeGreaterThan(1.75);
  // The collar stays where it is.
  const collar: [number, number, number] = [0.1, 1.53, 0];
  expect(foldHood(collar, n, 0)[0]).toEqual(collar);
});
