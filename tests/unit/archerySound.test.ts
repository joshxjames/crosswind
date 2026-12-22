import { afterEach, beforeEach, expect, it } from "vitest";
import {
  archeryRecipes,
  arrowCue,
  arrowMaterial,
  arrowMaterials,
  creak,
  length,
  recipes,
  twang,
  type ArrowStruck,
} from "../../src/sound";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { box, solids } from "../../src/world";
import { materials } from "../../src/catalog";
import { installPool, tank } from "../../src/pool";
import { fullDraw, trembleAfter } from "../../src/archery";
import { peak, render, rms } from "./recipeRender";

beforeEach(restoreRange);
afterEach(restoreRange);
const at = { x: 3, y: 1, z: 40 };

it("names what an arrow struck by its material", () => {
  const npc = (role: string, shielded = false): ArrowStruck => ({
    at,
    target: { kind: "npc", role, shielded },
  });
  expect(arrowMaterial(npc("Guard"))).toBe("mail");
  expect(arrowMaterial(npc("Melee"))).toBe("cloth");
  expect(arrowMaterial(npc("Melee", true))).toBe("shield");
  expect(arrowMaterial(npc("Elite"))).toBe("plate");
  expect(arrowMaterial(npc("Archer"))).toBe("leather");
  // Dummies and the butts on the range are straw.
  expect(arrowMaterial({ at, target: { kind: "bot" } })).toBe("straw");
  expect(arrowMaterial({ at, target: { kind: "crate" } })).toBe("straw");
  expect(
    arrowMaterial({ at, target: { kind: "prop", note: "Barrel exploded" } }),
  ).toBe("wood");
  expect(
    arrowMaterial({ at, target: { kind: "prop", note: "Glass shattered" } }),
  ).toBe("glass");
  materials.forEach((m, i) => {
    const want = ["wood", "stone", "metal"][i];
    expect(arrowMaterial({ at, target: { kind: "structure", mat: i } })).toBe(
      want,
    );
    // A built box met without its target reads the same from its colour.
    const b = { ...box(3, 1, 40, 2, 2, 0.2, m.colour), built: true };
    expect(arrowMaterial({ at, box: b })).toBe(want);
  });
  // The world: paving, lawn, timber, iron, soft pads, open air.
  const ground = solids[0];
  const top = ground.y + ground.h / 2;
  expect(arrowMaterial({ at: { x: 0, y: top, z: -2 }, box: ground })).toBe(
    "stone",
  );
  expect(arrowMaterial({ at: { x: 0, y: top, z: -27 }, box: ground })).toBe(
    "earth",
  );
  expect(arrowMaterial({ at, box: box(0, 1, 0, 1, 1, 1, "#8a5a2b") })).toBe(
    "wood",
  );
  expect(arrowMaterial({ at, box: box(0, 1, 0, 1, 1, 1, "#ff672d") })).toBe(
    "metal",
  );
  expect(arrowMaterial({ at, box: box(0, 1, 0, 1, 1, 1, "#8ca0af") })).toBe(
    "stone",
  );
  expect(arrowMaterial({ at, box: box(0, 1, 0, 1, 1, 1, "#38bba7") })).toBe(
    "cloth",
  );
  expect(arrowMaterial({ at })).toBe("earth");
  // Below the waterline of the tank, whatever the box.
  installPool();
  expect(
    arrowMaterial({ at: { x: tank.x, y: 1, z: tank.z }, box: ground }),
  ).toBe("water");
});
it("picks a cue with a recipe for every material", () => {
  for (const m of arrowMaterials)
    if (m !== "shield") expect(recipes["arrow." + m], m).toBeTruthy();
  const plate: ArrowStruck = { at, target: { kind: "npc", role: "Elite" } };
  expect(arrowCue(plate)).toBe("arrow.plate");
  expect(arrowCue(plate, true)).toBe("arrow.glance");
  // Only plate glances.
  expect(arrowCue({ at, target: { kind: "npc", role: "Guard" } }, true)).toBe(
    "arrow.mail",
  );
  expect(
    arrowCue({ at, target: { kind: "npc", role: "Melee", shielded: true } }),
  ).toBe("arrow.wood");
  expect(arrowCue({ at, player: true })).toBe("arrow.player");
  expect(recipes["arrow.glance"] && recipes["arrow.player"]).toBeTruthy();
});
it("renders every bow and arrow sound audible, bounded and finished", () => {
  for (const [name, r] of Object.entries(archeryRecipes)) {
    expect(recipes[name], name).toBe(r);
    const a = render(r),
      rate = 44100,
      end = Math.round(length(r) * rate);
    expect(a.every(Number.isFinite), name).toBe(true);
    // Heard, but well inside the master limiter.
    expect(peak(a), name).toBeGreaterThan(0.02);
    expect(peak(a), name).toBeLessThan(1.6);
    expect(rms(a, 0, end), name).toBeGreaterThan(0.003);
    // Silent once its recipe says it is over.
    expect(rms(a, end, a.length), name).toBeLessThan(0.002);
    // Layers vary by no more than a fifth either way.
    for (const l of r.layers)
      expect(l.vary ?? 0, name).toBeLessThanOrEqual(0.2);
  }
  // A draw creak is quiet beside the release, and impacts beside a flyby
  // are of a size.
  const loud = (n: string) => rms(render(recipes[n]), 0, 4410);
  expect(loud("bow.creak")).toBeLessThan(loud("bow"));
  expect(loud("bow.strain")).toBeLessThan(loud("bow.creak") * 1.5);
  expect(loud("arrow.wood")).toBeGreaterThan(loud("bow.nock"));
});
it("raises the creak with the draw and lightens a snap shot", () => {
  expect(creak(1).pitch).toBeGreaterThan(creak(0).pitch);
  expect(creak(1).gain).toBeGreaterThan(creak(0).gain);
  expect(twang(1).gain).toBeGreaterThan(twang(0).gain);
  expect(twang(0).pitch).toBeGreaterThan(twang(1).pitch);
  for (const k of [0, 0.5, 1]) {
    expect(creak(k).gain).toBeLessThanOrEqual(1);
    expect(twang(k).gain).toBeLessThanOrEqual(1);
  }
});

// At the range with the bow, as in bow.test.ts.
function range(z = -17) {
  const p = { ...spawn(), x: -19, z };
  const c = new Combat();
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 10);
  c.equip(bowSlot);
  c.unsheathe();
  c.cues.length = 0;
  const heard: { name: string; gain?: number; pitch?: number; at?: object }[] =
    [];
  function run(n: number, ...keys: string[]) {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: -19, y: 1.2, z: z - 3 });
      heard.push(...c.cues.splice(0));
    }
  }
  const names = () => heard.map((q) => q.name);
  return { p, c, run, heard, names, bot: c.targets[1] };
}
it("creaks through the draw, strains at full draw and trembles", () => {
  const { run, heard, names } = range();
  run(fullDraw - 1, "Fire");
  const creaks = heard.filter((q) => q.name === "bow.creak");
  expect(names()[0]).toBe("draw");
  expect(creaks.length).toBeGreaterThan(6);
  // Higher and louder as the string comes back.
  for (let i = 1; i < creaks.length; i++) {
    expect(creaks[i].pitch!).toBeGreaterThan(creaks[i - 1].pitch!);
    expect(creaks[i].gain!).toBeGreaterThan(creaks[i - 1].gain!);
  }
  heard.length = 0;
  run(trembleAfter - fullDraw, "Fire");
  expect(names().filter((n) => n === "bow.strain").length).toBeGreaterThan(5);
  expect(names()).not.toContain("bow.creak");
  expect(names()).not.toContain("bow.tremble");
  heard.length = 0;
  run(60, "Fire");
  const shakes = heard.filter((q) => q.name === "bow.tremble");
  expect(shakes.length).toBeGreaterThan(8);
  // The tremble wavers.
  expect(new Set(shakes.map((q) => q.pitch!.toFixed(3))).size).toBeGreaterThan(
    3,
  );
});
it("twangs by draw strength, then draws and nocks the next arrow", () => {
  const snap = range();
  snap.run(1, "Fire");
  snap.run(1);
  const quick = snap.heard.find((q) => q.name === "bow")!;
  expect(snap.names()).toContain("bow.quiver");
  expect(snap.names()).not.toContain("bow.ease");
  // The nock clicks home when the next arrow is on the string.
  snap.run(snap.c.reload);
  expect(snap.names().filter((n) => n === "bow.nock").length).toBe(1);
  const full = range();
  full.run(fullDraw + 2, "Fire");
  full.run(1);
  const heavy = full.heard.find((q) => q.name === "bow")!;
  expect(heavy.gain!).toBeGreaterThan(quick.gain!);
  expect(heavy.pitch!).toBeLessThan(quick.pitch!);
});
it("eases a draw let down without a shot", () => {
  const { c, run, names } = range();
  run(20, "Aim");
  run(1);
  expect(c.arrows.length).toBe(0);
  expect(names()).toContain("bow.ease");
  expect(names()).not.toContain("bow");
});
it("sounds an arrow by what it hits, in place of the plain hit", () => {
  const { run, heard, bot } = range();
  run(1, "Fire");
  run(20);
  expect(bot.hp).toBeLessThan(100);
  const strike = heard.find((q) => q.name.startsWith("arrow."))!;
  expect(strike.name).toBe("arrow.straw");
  // Heard where it went in, on the dummy's face.
  expect(strike.at).toMatchObject({ x: expect.closeTo(-19, 0) });
  expect(heard.map((q) => q.name)).not.toContain("hit");
});
it("whizzes an archer's arrow past the player before it thunks home", () => {
  const c = new Combat(),
    p = { ...spawn(), x: 0, z: 0 };
  c.arrowAtPlayer({ x: 10, y: 1.4, z: 0 }, p, false);
  const [fly, thunk] = c.cues.splice(0);
  expect(fly.name).toBe("arrow.flyby");
  // From the archer's side, close by.
  expect(fly.at!.x).toBeGreaterThan(p.x + 1);
  expect(fly.at!.x).toBeLessThan(p.x + 2.5);
  expect(thunk.name).toBe("arrow.player");
  // A blade turns it aside with a glancing ring.
  c.equip(1);
  c.unsheathe();
  c.arrowAtPlayer({ x: 10, y: 1.4, z: 0 }, p, true);
  expect(c.cues.map((q) => q.name)).toContain(
    c.weapon.name === "Sword" || c.weapon.name === "Dagger"
      ? "arrow.glance"
      : "arrow.wood",
  );
});
it("whizzes the player's own arrow coming back down past them", () => {
  const c = new Combat(),
    p = { ...spawn(), x: 0, z: 0 };
  // An arrow falling just beside the head after a long flight.
  c.arrows.push({
    origin: { x: 1, y: 4, z: -8 },
    velocity: { x: 0, y: -20, z: 30 },
    remaining: 20,
    damage: 1,
    flown: 30,
  });
  for (let i = 0; i < 30 && c.arrows.length; i++) c.projectiles(p);
  expect(c.cues.map((q) => q.name)).toContain("arrow.flyby");
});
