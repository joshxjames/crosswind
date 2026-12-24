import { bombTuning } from "../../src/bombThrow";
import { expect, it } from "vitest";
import {
  audible,
  barSeconds,
  Cues,
  length,
  phrase,
  pitch,
  recipes,
  surfaces,
  surfaceUnder,
  Voices,
} from "../../src/sound";
import { project, reach } from "../../src/minimap";
import { Toasts, resources } from "../../src/hud";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { Patrol } from "../../src/patrol";
import { move, spawn, type Player } from "../../src/controller";
import { surface } from "../../src/traversal";
import { box, solids } from "../../src/world";
import { materials } from "../../src/catalog";
import { tank } from "../../src/pool";
import { installPool } from "../../src/pool";

const names = (cues: { name: string }[]) => cues.map((c) => c.name);
// Run the real controller and collect every cue the watcher reports.
function drive(
  p: Player,
  keys: string[],
  ticks: number,
  jumpAt = -1,
  yaw = Math.PI,
) {
  const cues = new Cues(),
    heard: string[] = [];
  for (let i = 0; i < ticks; i++) {
    move(p, new Set(keys), yaw, i === jumpAt);
    heard.push(...names(cues.watch(p, surfaceUnder(p, surface(p)))));
  }
  return heard;
}

it("names the material underfoot from the box and the place", () => {
  installPool();
  const ground = solids[0];
  expect(surfaceUnder({ x: 0, y: 0, z: -2 }, ground)).toBe("concrete");
  // The lawn south of the yard and the two parks are grass.
  expect(surfaceUnder({ x: 0, y: 0, z: -27 }, ground)).toBe("grass");
  expect(surfaceUnder({ x: -64, y: 0, z: -64 }, ground)).toBe("grass");
  // A roof above a lawn is not grass.
  expect(surfaceUnder({ x: 0, y: 4, z: -27 })).toBe("concrete");
  expect(surfaceUnder({ x: -10, y: 0.36, z: 23 }, solids[12])).toBe("soft");
  const beam = solids.find((b) => b.colour === "#ff672d")!;
  expect(surfaceUnder({ x: beam.x, y: 3, z: beam.z }, beam)).toBe("metal");
  materials.forEach((m, i) => {
    const built = { ...box(20, 1, -18, 4, 0.2, 4, m.colour), built: true };
    expect(surfaceUnder({ x: 20, y: 1.1, z: -18 }, built)).toBe(
      ["wood", "concrete", "metal"][i],
    );
  });
  // Standing in the tank below the waterline.
  expect(surfaceUnder({ x: tank.x, y: 1, z: tank.z })).toBe("water");
  expect(surfaceUnder({ x: tank.x, y: tank.surface + 1, z: tank.z })).toBe(
    "concrete",
  );
});
it("reports footsteps by distance, faster and louder at a sprint", () => {
  const walk = drive(spawn(), ["KeyW", "Run"], 180);
  const sprint = drive(spawn(), ["KeyW", "ShiftLeft"], 180);
  const steps = (heard: string[]) =>
    heard.filter((n) => n.startsWith("step.")).length;
  expect(steps(walk)).toBeGreaterThan(8);
  // A sprint covers more ground, with a longer stride.
  expect(steps(sprint)).toBeGreaterThan(8);
  expect(steps(sprint)).toBeLessThan(steps(walk) * 1.35);
  const still = drive(spawn(), [], 120);
  expect(still).toEqual([]);
  // Loudness follows the gait.
  const cues = new Cues(),
    p = { ...spawn(), x: 40, z: -60 };
  const gains = new Map<string, number>();
  for (const keys of [
    ["KeyW", "KeyC"],
    ["KeyW"],
    ["KeyW", "Run"],
    ["KeyW", "ShiftLeft"],
  ])
    for (let i = 0; i < 240; i++) {
      move(p, new Set(keys), 0, false);
      for (const c of cues.watch(p, "concrete"))
        if (c.name.startsWith("step.")) gains.set(p.state, c.gain!);
    }
  expect(gains.get("Sneak")!).toBeLessThan(gains.get("Walk")!);
  expect(gains.get("Walk")!).toBeLessThan(gains.get("Run")!);
  expect(gains.get("Run")!).toBeLessThan(gains.get("Sprint")!);
});
it("reports a jump and a landing, and a hard landing from a height", () => {
  const hop = drive(spawn(), [], 90, 5);
  expect(hop.filter((n) => n === "jump")).toHaveLength(1);
  expect(hop.filter((n) => n === "land")).toHaveLength(1);
  // Seven metres hurts. The controller calls that a hard landing.
  const fall = drive({ ...spawn(), y: 7, grounded: false }, [], 200);
  expect(fall).toContain("landHard");
  expect(fall).not.toContain("land");
  expect(fall).not.toContain("jump");
  // A fatal fall respawns the player without a sound at the spawn point.
  expect(drive({ ...spawn(), y: 14, grounded: false }, [], 200)).toEqual([]);
});
it("stays silent across a respawn or a checkpoint jump", () => {
  const cues = new Cues(),
    p = spawn();
  cues.watch(p, "concrete");
  p.x = 40;
  p.respawns++;
  expect(cues.watch(p, "concrete")).toEqual([]);
  p.z += 30;
  expect(cues.watch(p, "concrete")).toEqual([]);
});
it("reports the splash on entering water and strokes while swimming", () => {
  installPool();
  const p = { ...spawn(), x: tank.x, y: tank.surface + 2, z: tank.z };
  p.grounded = false;
  const heard = drive(p, ["KeyW"], 400);
  expect(heard).toContain("splash");
  expect(heard).toContain("stroke");
  expect(heard).not.toContain("land");
});
it("gives patrol agents footsteps where they walk", () => {
  restoreRange();
  const c = new Combat();
  c.patrol = new Patrol(c);
  // Other people's footsteps carry 28 m, so listen from among the patrol
  // but up on a perch out of their way.
  const a = c.patrol.agents[0].pos;
  const p = { ...spawn(), x: a.x + 8, z: a.z + 8, y: 40 },
    cues = new Cues(),
    heard: { name: string; at?: { x: number; z: number } }[] = [];
  for (let i = 0; i < 600; i++) {
    p.x = a.x + 8;
    p.z = a.z + 8;
    p.y = 40;
    p.vy = 0;
    c.step(p, new Set(), 0, 0, { x: p.x, y: 42, z: p.z - 5 });
    heard.push(...cues.watch(p, "concrete", c.patrol.agents));
  }
  const steps = heard.filter((h) => h.name.startsWith("step."));
  expect(steps.length).toBeGreaterThan(10);
  // Each one is placed at an agent, not at the player.
  for (const s of steps)
    expect(Math.hypot(s.at!.x - p.x, s.at!.z - p.z)).toBeGreaterThan(1);
});
it("has combat, building and pickups report their sounds", () => {
  restoreRange();
  const c = new Combat(),
    p = { ...spawn(), x: -19, z: -17 },
    eye = { x: -19, y: 1.6, z: -20 };
  const heard: string[] = [];
  const tick = (...keys: string[]) => {
    c.step(p, new Set(keys), 0, 0, eye);
    heard.push(...names(c.cues.splice(0)));
    c.step(p, new Set(), 0, 0, eye);
    heard.push(...names(c.cues.splice(0)));
  };
  // A sword swing, then the bow shot until the quiver is empty.
  c.unsheathe();
  tick("Fire");
  expect(heard).toContain("whoosh");
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.equip(bowSlot);
  // The drawn sword goes home as the bow is taken up.
  expect(names(c.cues.splice(0))).toEqual(["sword.sheathe"]);
  c.unsheathe();
  c.cooldown = 0;
  tick("Fire");
  expect(heard).toContain("bow");
  c.ammo.loaded = 0;
  c.cooldown = 0;
  tick("Fire");
  expect(heard).toContain("dry");
  // A lit bomb hisses from when its fuse catches off the match, as it
  // leaves the hand and while its fuse burns.
  c.pack.give(ids.bomb, 1);
  tick("KeyK");
  expect(heard).not.toContain("fuse");
  // Each tick here is two of the simulation.
  for (let i = 1; i < bombTuning.catchTick / 2; i++) tick();
  expect(heard).toContain("fuse");
  for (let i = 0; i < 60; i++) tick();
  expect(heard.filter((n) => n === "fuse").length).toBeGreaterThan(3);
  c.bombs.length = 0;
  // Damage sounds at the target, and a kill sounds different from a hit.
  const bot = c.targets[0];
  c.damage({ target: bot, amount: 10 });
  expect(c.cues.pop()).toMatchObject({ name: "hit", at: { x: bot.body.x } });
  c.damage({ target: bot, amount: 500 });
  expect(c.cues.pop()?.name).toBe("down");
  c.damage({ target: c.targets[3], amount: 500 });
  expect(c.cues.pop()?.name).toBe("break");
  c.explode({ x: 30, y: 1, z: 30 });
  expect(names(c.cues)).toContain("blast");
  c.cues.length = 0;
  const wall = c.build.place(
    { slot: 0, turn: 0, mat: 0, x: 20, z: -14, y: 0 },
    {
      ...spawn(),
      x: 20,
      z: -18,
    },
  );
  expect(wall).toBeTruthy();
  expect(names(c.cues)).toEqual(["build"]);
  // Every name the game reports has a recipe to play.
  for (const name of [...heard, "down", "break", "blast", "build", "equip"])
    expect(recipes[name], name).toBeTruthy();
  // Notices queue for the HUD and the queue is bounded.
  expect(c.notes.length).toBeGreaterThan(0);
  for (let i = 0; i < 100; i++) c.notify("x");
  expect(c.notes.length).toBeLessThanOrEqual(16);
  for (let i = 0; i < 100; i++) c.cue("hit");
  expect(c.cues.length).toBeLessThanOrEqual(64);
});
it("has no gun sounds left", () => {
  for (const name of ["pistol", "rifle", "reload"])
    expect(recipes[name], name).toBeUndefined();
  expect(recipes.fuse.reach).toBeGreaterThan(10);
});
it("defines a playable recipe for every surface and cue name", () => {
  for (const s of surfaces) expect(recipes["step." + s]).toBeTruthy();
  for (const [name, r] of Object.entries(recipes)) {
    expect(r.layers.length, name).toBeGreaterThan(0);
    expect(length(r), name).toBeGreaterThan(0.01);
    expect(length(r), name).toBeLessThan(2.5);
    for (const l of r.layers) {
      // Pitch slides are exponential, so both ends must be above zero.
      expect(l.from, name).toBeGreaterThan(20);
      expect(l.to ?? l.from, name).toBeGreaterThan(20);
      expect(l.from, name).toBeLessThan(12000);
      expect(l.gain, name).toBeGreaterThan(0);
      expect(l.gain, name).toBeLessThanOrEqual(1.2);
      expect(l.decay, name).toBeGreaterThan(0);
    }
  }
});
it("limits voices and stops one sound stacking on itself", () => {
  const v = new Voices(3);
  expect(v.admit("a", 0, 1)).toBe(true);
  // The same sound again within its gap is refused.
  expect(v.admit("a", 0.01, 1)).toBe(false);
  expect(v.admit("a", 0.2, 1)).toBe(true);
  expect(v.admit("b", 0.2, 1)).toBe(true);
  // The budget is full until a voice ends.
  expect(v.admit("c", 0.3, 1)).toBe(false);
  expect(v.active).toBe(3);
  expect(v.admit("c", 1.1, 1)).toBe(true);
  expect(v.played).toBe(4);
  expect(v.dropped).toBe(2);
  expect(audible({ x: 0, y: 0, z: 40 }, { x: 0, y: 0, z: 0 })).toBe(true);
  expect(audible({ x: 0, y: 0, z: 50 }, { x: 0, y: 0, z: 0 })).toBe(false);
  expect(audible({ x: 0, y: 0, z: 50 }, { x: 0, y: 0, z: 0 }, 90)).toBe(true);
});
it("composes music that repeats exactly and stays in the bar", () => {
  expect(pitch(69)).toBe(440);
  expect(pitch(57)).toBe(220);
  expect(phrase(5)).toEqual(phrase(5));
  expect(phrase(0).chord).toEqual(phrase(4).chord);
  expect(phrase(0).chord).not.toEqual(phrase(1).chord);
  let total = 0;
  for (let bar = 0; bar < 64; bar++) {
    const { chord, notes } = phrase(bar);
    total += notes.length;
    for (const n of notes) {
      expect(n.at).toBeGreaterThanOrEqual(0);
      expect(n.at).toBeLessThan(barSeconds);
      // Melody notes come from the chord, an octave up.
      expect(chord).toContain(n.midi - 12);
    }
  }
  expect(total).toBeGreaterThan(64);
});
it("projects the minimap with the view direction up", () => {
  const p = { x: 10, y: 0, z: 10 },
    size = 176;
  const centre = project(p, 0, { x: 10, z: 10 }, size)!;
  expect(centre).toMatchObject({ x: 88, y: 88 });
  // Looking north, a point to the north is above and one to the east right.
  expect(project(p, 0, { x: 10, z: 20 }, size)!.y).toBeLessThan(88);
  expect(project(p, 0, { x: 20, z: 10 }, size)!.x).toBeGreaterThan(88);
  // Turned to face east, the eastern point is now straight up.
  const east = project(p, Math.PI / 2, { x: 20, z: 10 }, size)!;
  expect(east.x).toBeCloseTo(88);
  expect(east.y).toBeLessThan(88);
  // Out of range: dropped, or held on the rim for a waypoint.
  const far = { x: 10, z: 10 + reach * 3 };
  expect(project(p, 0, far, size)).toBeUndefined();
  const held = project(p, 0, far, size, true)!;
  expect(Math.hypot(held.x - 88, held.y - 88)).toBeLessThan(88);
  expect(held.far).toBeCloseTo(reach * 3);
});
it("stacks notices, refreshes repeats and expires them", () => {
  const t = new Toasts(2, 3);
  expect(t.push("one", 0)).toBe(true);
  expect(t.push("", 0)).toBe(false);
  expect(t.push("two", 500)).toBe(true);
  // A repeat keeps its place and stays longer.
  expect(t.push("one", 1500)).toBe(false);
  expect(t.expire(2100)).toBe(false);
  expect(t.expire(2600)).toBe(true);
  expect(t.items.map((i) => i.text)).toEqual(["one"]);
  for (const text of ["a", "b", "c"]) t.push(text, 2600);
  expect(t.items.map((i) => i.text)).toEqual(["a", "b", "c"]);
  expect(t.clear()).toBe(true);
  expect(t.clear()).toBe(false);
});
it("counts carried resources", () => {
  const c = new Combat();
  expect(resources(c)).toEqual([
    { name: "Wood", count: 180 },
    { name: "Stone", count: 120 },
    { name: "Metal", count: 90 },
    { name: "Bandage", count: 2 },
    { name: "Medkit", count: 0 },
    { name: "Bomb", count: "0/3" },
    { name: "Silver", count: 0 },
  ]);
  c.pack.give(ids.bomb, 2);
  expect(resources(c)[5].count).toBe("2/3");
  // Bombs stop at the cap of three.
  c.pack.give(ids.bomb, 5);
  expect(resources(c)[5].count).toBe("3/3");
});
