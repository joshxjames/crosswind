import { afterEach, beforeEach, expect, it } from "vitest";
import { move, proneTuning, spawn, type Player } from "../../src/controller";
import { box, solids, waters, type Box } from "../../src/world";
import { baseClip } from "../../src/animator";
import { clips } from "../../src/clips";
import { Cues, recipes } from "../../src/sound";

// A bare floor, so nothing from the yard gets in the way.
let saved: Box[] = [];
beforeEach(() => {
  saved = solids.splice(0);
  solids.push(box(0, -0.5, 0, 256, 1, 256, "#adbdc6"));
});
afterEach(() => {
  solids.splice(0, solids.length, ...saved);
  waters.length = 0;
});

// "Prone" is the token the dive prone key (Ctrl by default) presses.
// "Run" held: the dives start from a run (src/gait.ts).
const step = (p: Player, keys: string, jump = false) =>
  move(p, new Set([...keys.split(" ").filter(Boolean), "Run"]), 0, jump);
const speed = (p: Player) => Math.hypot(p.vx, p.vz);
// Run (or sprint) north up to speed from z.
function run(z = -30, keys = "KeyW") {
  const p = { ...spawn(), z };
  for (let i = 0; i < 90; i++) step(p, keys);
  return p;
}
// Dive out of a run and wait until lying still. Returns the states seen.
function dive(p: Player, keys = "KeyW") {
  step(p, keys + " Prone");
  const seen = [p.state];
  for (let i = 0; i < 200 && p.tr.action !== "Prone"; i++) {
    step(p, "");
    seen.push(p.state);
  }
  expect(p.tr.action).toBe("Prone");
  return seen;
}
const lying = () => {
  const p = run();
  dive(p);
  return p;
};

it("dives forwards out of a run, skids on the chest and lies flat", () => {
  const p = run();
  expect(p.state).toBe("Run");
  const from = speed(p),
    stamina = p.stamina,
    origin = p.z;
  step(p, "KeyW Prone");
  expect(p.state).toBe("ProneDive");
  expect(p.grounded).toBe(false);
  expect(p.vy).toBeCloseTo(proneTuning.hop - 20 / 60, 5);
  expect(speed(p)).toBeGreaterThanOrEqual(from);
  expect(stamina - p.stamina).toBeCloseTo(proneTuning.cost, 0);
  let air = 1,
    landedAt = 0;
  const seen: string[] = [];
  for (let i = 0; i < 200 && p.tr.action !== "Prone"; i++) {
    step(p, "");
    seen.push(p.state);
    if (!p.grounded) air++;
    else if (!landedAt) landedAt = p.z;
  }
  // About half a second off the ground, then a short skid.
  expect(air).toBeGreaterThanOrEqual(24);
  expect(air).toBeLessThanOrEqual(30);
  expect(seen).toContain("ProneLand");
  expect(seen).not.toContain("HardLand");
  const skid = p.z - landedAt;
  expect(skid).toBeGreaterThan(0.2);
  expect(skid).toBeLessThan(2);
  expect(p.state).toBe("Prone");
  expect(p.height).toBeCloseTo(proneTuning.height);
  expect(speed(p)).toBe(0);
  expect(p.health).toBe(100);
  // Lies still with nothing held.
  for (let i = 0; i < 60; i++) step(p, "");
  expect(p.state).toBe("Prone");

  // Out of a sprint too, faster and further, but no faster than the top.
  const s = run(-30, "KeyW ShiftLeft");
  expect(s.state).toBe("Sprint");
  step(s, "KeyW ShiftLeft Prone");
  expect(s.state).toBe("ProneDive");
  expect(speed(s)).toBeLessThanOrEqual(proneTuning.top + 1e-9);
  const start = s.z;
  for (let i = 0; i < 200 && s.tr.action !== "Prone"; i++) step(s, "");
  expect(s.z - start).toBeGreaterThan(p.z - origin);
  expect(s.state).toBe("Prone");
});

it("crawls slowly and turns to the way it crawls", () => {
  const p = lying();
  const z = p.z;
  for (let i = 0; i < 120; i++) step(p, "KeyW");
  expect(p.state).toBe("ProneCrawl");
  expect(speed(p)).toBeCloseTo(proneTuning.crawl, 2);
  expect(p.z - z).toBeGreaterThan(1.8);
  expect(p.z - z).toBeLessThan(2.4);
  expect(p.height).toBeCloseTo(proneTuning.height);
  // Sprint makes no difference lying down, and jumping does not jump.
  for (let i = 0; i < 30; i++) step(p, "KeyD ShiftLeft");
  expect(speed(p)).toBeCloseTo(proneTuning.crawl, 2);
  expect(p.facing).toBeGreaterThan(0.5);
  expect(p.tr.action).toBe("Prone");
  for (let i = 0; i < 30; i++) step(p, "");
  expect(p.state).toBe("Prone");
});

it("fits under a 0.7 m gap that a crouch cannot pass, and stays down there", () => {
  const p = lying();
  // A slab whose underside is 0.7 m up, from a metre ahead to five metres.
  const near = p.z + 1;
  solids.push(box(0, 0.7 + 0.25, near + 2, 8, 0.5, 4, "#475f74"));
  for (let i = 0; i < 360 && p.z < near + 4.5; i++) step(p, "KeyW");
  expect(p.z).toBeGreaterThan(near + 4.5);
  expect(p.y).toBe(0);
  // Halfway under it, no way up: Space, C and Ctrl leave the player down.
  for (let i = 0; i < 240 && p.z > near + 2; i++) step(p, "KeyS");
  expect(p.z).toBeLessThan(near + 2.5);
  for (const keys of ["", "KeyC", "", "Prone", ""]) step(p, keys);
  step(p, "", true);
  expect(p.tr.action).toBe("Prone");
  expect(p.height).toBeCloseTo(proneTuning.height);

  // A crouch-walker is stopped at the edge of the slab.
  const c = { ...spawn(), z: near - 3 };
  for (let i = 0; i < 300; i++) step(c, "KeyW KeyC");
  expect(c.z).toBeLessThan(near - 0.3);
});

it("gets up with Space, C or Ctrl", () => {
  for (const [keys, jump] of [
    ["", true],
    ["KeyC", false],
    ["Prone", false],
  ] as const) {
    const p = lying();
    step(p, keys, jump);
    expect(p.state, keys).toBe("ProneRise");
    expect(p.height).toBeCloseTo(1.12);
    let n = 1;
    while (p.tr.action === "ProneRise" && n < 100) {
      step(p, "");
      n++;
    }
    expect(Math.abs(n - proneTuning.rise)).toBeLessThanOrEqual(1);
    expect(p.state).toBe("Idle");
    expect(p.height).toBeCloseTo(1.81);
  }
  // The key that started the dive, still held, does not get up again.
  const q = run();
  step(q, "KeyW Prone");
  for (let i = 0; i < 120; i++) step(q, "Prone");
  expect(q.tr.action).toBe("Prone");
});

it("rises only into a crouch under a low ceiling, and not at all lower", () => {
  const p = lying();
  // Room to crouch but not to stand.
  solids.push(box(p.x, 1.4 + 0.25, p.z, 4, 0.5, 4, "#475f74"));
  step(p, "", true);
  expect(p.tr.action).toBe("");
  expect(p.state).toBe("Crouch");
  expect(p.height).toBeCloseTo(1.12);

  const q = lying();
  solids.push(box(q.x, 0.9 + 0.25, q.z, 4, 0.5, 4, "#475f74"));
  step(q, "", true);
  step(q, "");
  step(q, "KeyC");
  expect(q.state).toBe("Prone");
});

it("keeps C sliding while sprinting and Ctrl crouching when slow", () => {
  const s = run(-30, "KeyW ShiftLeft");
  step(s, "KeyW ShiftLeft KeyC");
  expect(s.state).toBe("Slide");
  const d = run(-30, "KeyW ShiftLeft");
  step(d, "KeyW ShiftLeft Prone");
  expect(d.state).toBe("ProneDive");

  // Standing still, Ctrl crouches, and held while walking it sneaks.
  const still = spawn();
  step(still, "Prone");
  expect(still.state).toBe("Crouch");
  expect(still.height).toBeCloseTo(1.12);
  for (let i = 0; i < 30; i++) step(still, "Prone KeyW");
  expect(still.state).toBe("Sneak");
  // Walking (X) is too slow to dive: the tap is a crouch.
  const walker = run(-30, "KeyW KeyX");
  expect(walker.state).toBe("Walk");
  step(walker, "KeyW KeyX Prone");
  expect(walker.tr.action).toBe("");
  expect(walker.state).toBe("Sneak");
  // In the air it is nothing.
  const air = run();
  step(air, "KeyW", true);
  step(air, "KeyW Prone");
  expect(air.tr.action).toBe("");
});

it("never dives while carrying or swimming", () => {
  const carrier = run();
  carrier.tr.carry = true;
  for (let i = 0; i < 30; i++) step(carrier, "KeyW");
  carrier.vz = 9;
  step(carrier, "KeyW Prone");
  expect(carrier.tr.action).toBe("");

  waters.push({ x: 0, z: 30, w: 20, d: 20, surface: 0, floor: -4 });
  solids.splice(0);
  solids.push(box(0, -4.5, 30, 256, 1, 256, "#adbdc6"));
  const swimmer = { ...spawn(), y: -2, z: 30, vz: 9 };
  step(swimmer, "KeyW");
  expect(swimmer.tr.swim).toBe(true);
  const y = swimmer.y;
  step(swimmer, "KeyW Prone");
  expect(swimmer.tr.action).toBe("");
  // Ctrl sinks, as it always has.
  for (let i = 0; i < 20; i++) step(swimmer, "KeyW Prone");
  expect(swimmer.y).toBeLessThan(y);
});

it("falls flat off an edge it crawls over and lies down again below", () => {
  solids.push(box(0, 0.5, -20, 8, 1, 8, "#8ca0af"));
  const p = { ...spawn(), y: 1, z: -23.5 };
  for (let i = 0; i < 20; i++) step(p, "KeyW");
  step(p, "KeyW Prone");
  expect(p.state).toBe("ProneDive");
  const seen: string[] = [];
  // Down on the block first, then crawling off its north edge.
  for (let i = 0; i < 100 && p.tr.action !== "Prone"; i++) step(p, "");
  expect(p.y).toBe(1);
  for (let i = 0; i < 400 && !(p.y === 0 && p.tr.action === "Prone"); i++) {
    step(p, "KeyW");
    seen.push(p.state);
  }
  expect(p.y).toBe(0);
  expect(p.tr.action).toBe("Prone");
  expect(seen).toContain("ProneCrawl");
  const after = seen.slice(seen.indexOf("ProneCrawl"));
  expect(after).toContain("ProneDive");
  expect(after).toContain("ProneLand");
  expect(p.health).toBe(100);
});

it("maps the prone states to clips and makes its sounds", () => {
  for (const [state, clip] of [
    ["ProneDive", "diveProne"],
    ["ProneLand", "proneLand"],
    ["Prone", "prone"],
    ["ProneCrawl", "proneCrawl"],
    ["ProneRise", "proneRise"],
  ])
    expect(baseClip({ state, speed: 1 })).toBe(clip);
  for (const name of ["diveProne", "proneLand", "prone", "proneCrawl"])
    expect(clips[name], name).toBeDefined();
  expect(clips.prone.loop).toBe(true);
  expect(clips.proneCrawl.loop).toBe(true);
  expect(clips.proneCrawl.pace).toBeCloseTo(proneTuning.crawl);
  expect(clips.proneRise.loop).toBe(false);
  expect(clips.proneRise.seconds).toBeCloseTo(proneTuning.rise / 60);
  // The belly landing raises dust.
  expect(clips.proneLand.events.map((e) => e[1])).toContain("slide");

  const p = run();
  const cues = new Cues(),
    heard: string[] = [];
  const watch = (keys: string) => {
    step(p, keys);
    heard.push(...cues.watch(p, "concrete").map((c) => c.name));
  };
  watch("KeyW");
  watch("KeyW Prone");
  for (let i = 0; i < 80; i++) watch("");
  for (let i = 0; i < 120; i++) watch("KeyW");
  expect(heard).toContain("thud");
  expect(heard.filter((n) => n === "scuff").length).toBeGreaterThanOrEqual(3);
  // Crawling is not walking: no footsteps.
  expect(heard.slice(heard.indexOf("thud")).join()).not.toMatch(/step\./);
  for (const name of ["thud", "scuff"]) expect(recipes[name]).toBeTruthy();
});
