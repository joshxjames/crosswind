import { afterEach, expect, it } from "vitest";
import {
  blowOf,
  guardCue,
  heavyBlow,
  impactCue,
  impactMaterials,
  impactRecipes,
  materialOf,
  playerMaterial,
  shieldFaces,
  swingCue,
  type Blow,
} from "../../src/impacts";
import { recipes } from "../../src/sound";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { fistMoves } from "../../src/moves/fists";
import { swordMoves } from "../../src/moves/sword";
import { daggerMoves } from "../../src/moves/dagger";
import { brightness, measure, render, ring, seeded } from "../../tools/render";

let combat: Combat | undefined;
afterEach(() => {
  combat?.build.clear();
  combat = undefined;
  restoreRange();
});

it("reads each target's material from its kind, role and make", () => {
  const npc = (role: string, shielded = false) =>
    materialOf({ kind: "npc", role, shielded });
  expect(npc("Guard")).toBe("mail");
  expect(npc("Melee")).toBe("cloth");
  expect(npc("Melee", true)).toBe("shield");
  expect(npc("Elite")).toBe("plate");
  expect(npc("Archer")).toBe("leather");
  expect(npc("Civilian")).toBe("cloth");
  expect(materialOf({ kind: "npc" })).toBe("flesh");
  expect(materialOf({ kind: "bot" })).toBe("straw");
  expect(materialOf({ kind: "crate" })).toBe("straw");
  expect(materialOf({ kind: "prop", note: "Glass shattered" })).toBe("glass");
  expect(materialOf({ kind: "prop", note: "Barrel exploded" })).toBe("wood");
  expect(
    [0, 1, 2].map((mat) => materialOf({ kind: "structure", mat })),
  ).toEqual(["wood", "stone", "metal"]);
  expect(playerMaterial).toBe("leather");
});
it("turns the shield to blows from in front when not swinging", () => {
  const at = { x: 0, z: 0 };
  // Facing +z: a blow from in front, from the side and from behind.
  expect(shieldFaces(0, at, { x: 0.3, z: 1 }, false)).toBe(true);
  expect(shieldFaces(0, at, { x: 1, z: 0 }, false)).toBe(false);
  expect(shieldFaces(0, at, { x: 0, z: -1 }, false)).toBe(false);
  expect(shieldFaces(0, at, { x: 0, z: 1 }, true)).toBe(false);
});
it("names the blow by limb and weapon, and its weight by the move", () => {
  expect(blowOf("Fists", "handR")).toBe("fist");
  expect(blowOf("Sword", "footR")).toBe("kick");
  expect(blowOf("Sword", "handR")).toBe("blade");
  expect(blowOf("Dagger")).toBe("dagger");
  expect(heavyBlow("fistJab")).toBe(false);
  expect(heavyBlow("fistCross")).toBe(false);
  expect(heavyBlow("fistHook")).toBe(true);
  expect(heavyBlow("fistUppercut")).toBe(true);
  expect(heavyBlow("fistHaymaker")).toBe(true);
  expect(heavyBlow("fistSpinKick")).toBe(true);
  expect(heavyBlow("swordFlyingKick")).toBe(true);
  expect(heavyBlow("swordSlash1")).toBe(false);
  expect(heavyBlow("swordSlash1", true)).toBe(true);
});
it("picks a sound for every blow on every material, each one defined", () => {
  const blows: Blow[] = ["fist", "kick", "blade", "dagger"];
  for (const blow of blows)
    for (const material of impactMaterials)
      for (const heavy of [false, true]) {
        const { name, gain } = impactCue(blow, material, heavy);
        expect(recipes[name], blow + " on " + material).toBeTruthy();
        expect(gain).toBeGreaterThan(0.4);
        expect(gain).toBeLessThan(1.4);
      }
  const name = (b: Blow, m: (typeof impactMaterials)[number], heavy = false) =>
    impactCue(b, m, heavy).name;
  // Punches: meaty, a drier slap on leather, a crunch when heavy, a dull
  // and quieter knock on armour.
  expect(name("fist", "flesh")).toBe("melee.punch");
  expect(name("fist", "leather")).toBe("melee.punch.leather");
  expect(name("fist", "cloth", true)).toBe("melee.punch.heavy");
  expect(name("fist", "mail")).toBe("melee.knock.mail");
  expect(name("fist", "plate")).toBe("melee.knock.plate");
  expect(impactCue("fist", "plate").gain).toBeLessThan(
    impactCue("kick", "plate").gain,
  );
  // Kicks: a deeper thump, heavier for the big kicks, a boom on a shield.
  expect(name("kick", "cloth")).toBe("melee.kick");
  expect(name("kick", "mail", true)).toBe("melee.knock.mail");
  expect(name("kick", "cloth", true)).toBe("melee.kick.heavy");
  expect(name("kick", "shield")).toBe("melee.boom.shield");
  // Blades: by what they meet.
  expect(name("blade", "cloth")).toBe("melee.slice");
  expect(name("blade", "flesh", true)).toBe("melee.slice.heavy");
  expect(name("blade", "leather")).toBe("melee.slice.leather");
  for (const m of [
    "mail",
    "plate",
    "shield",
    "straw",
    "wood",
    "stone",
    "metal",
  ] as const)
    expect(name("blade", m)).toBe("melee.blade." + m);
  expect(name("dagger", "cloth")).toBe("melee.stab");
  expect(impactCue("dagger", "plate").gain).toBeLessThan(
    impactCue("blade", "plate").gain,
  );
  expect(name("fist", "straw")).toBe("melee.thump.straw");
  expect(name("blade", "glass")).toBe("melee.tink.glass");
});
it("tells a parry from a block, and steel from fists and straw", () => {
  expect(guardCue("Sword", true)).toBe("clang");
  expect(guardCue("Sword", false)).toBe("melee.block.steel");
  expect(guardCue("Dagger", true)).toBe("melee.clang.light");
  expect(guardCue("Dagger", false)).toBe("melee.block.dagger");
  expect(guardCue("Fists", true)).toBe("deflect");
  expect(guardCue("Fists", false)).toBe("block");
  expect(guardCue("Sword", true, "straw")).toBe("melee.blade.straw");
  for (const w of ["Sword", "Dagger", "Fists"])
    for (const parry of [true, false])
      for (const arms of ["steel", "straw"] as const)
        expect(recipes[guardCue(w, parry, arms)]).toBeTruthy();
});
it("swishes by weapon, limb and weight", () => {
  expect(swingCue("Dagger", "handR", false)).toBe("melee.whip");
  expect(swingCue("Fists", "handL", false)).toBe("melee.whip.fist");
  expect(swingCue("Fists", "footR", false)).toBe("melee.whoosh.kick");
  expect(swingCue("Sword", "handR", false)).toBe("whoosh");
  expect(swingCue("Sword", "handR", true)).toBe("swingHeavy");
  // Every move's own swing sound exists.
  for (const set of [fistMoves, swordMoves, daggerMoves])
    for (const m of Object.values(set).flat(2) as { cue?: string }[])
      if (m.cue) expect(recipes[m.cue], m.cue).toBeTruthy();
});

const play = (name: string, seed = 1) =>
  render(recipes[name], { rand: seeded(seed) });
it("renders every melee sound audible, bounded and dying away", () => {
  for (const name of [...Object.keys(impactRecipes), "clang"]) {
    const data = play(name),
      m = measure(data);
    expect(Number.isFinite(m.rms), name).toBe(true);
    expect(m.peak, name).toBeGreaterThan(0.1);
    // Before the limiter: as loud as the blast at most, which peaks at 1.7.
    expect(m.peak, name).toBeLessThan(1.5);
    expect(m.late, name).toBeLessThan(0.05);
    expect(recipes[name].layers.length, name).toBeGreaterThan(0);
  }
  // Repeats vary: each play moves every layer by its own amount.
  const a = play("melee.blade.plate", 1),
    b = play("melee.blade.plate", 2);
  expect(a.some((v, i) => Math.abs(v - b[i]) > 0.01)).toBe(true);
});
it("shapes each sound to what it is", () => {
  const sound = (name: string) => {
    const data = play(name);
    return { ...measure(data), bright: brightness(data), ring: ring(data) };
  };
  const clang = sound("clang"),
    block = sound("melee.block.steel"),
    plate = sound("melee.blade.plate"),
    mail = sound("melee.blade.mail"),
    knock = sound("melee.knock.plate"),
    punch = sound("melee.punch"),
    kick = sound("melee.kick"),
    straw = sound("melee.thump.straw"),
    slice = sound("melee.slice");
  // A parry rings brighter and longer than a block.
  expect(clang.ring).toBeGreaterThan(block.ring * 1.5);
  expect(clang.bright).toBeGreaterThan(block.bright);
  // Plate rings on; mail rattles and stops; a fist on plate only knocks.
  expect(plate.ring).toBeGreaterThan(mail.ring * 1.5);
  expect(plate.bright).toBeGreaterThan(knock.bright * 4);
  expect(knock.peak).toBeLessThan(plate.peak);
  // A boot lands deeper than a fist.
  expect(kick.bright).toBeLessThan(punch.bright);
  // Straw rustles on after its thump; a blade in flesh is short.
  expect(straw.ring).toBeGreaterThan(slice.ring);
  // Heavy versions land harder.
  expect(sound("melee.punch.heavy").rms).toBeGreaterThan(punch.rms);
  expect(sound("melee.kick.heavy").rms).toBeGreaterThan(kick.rms);
  expect(sound("melee.slice.heavy").rms).toBeGreaterThan(slice.rms);
});

// The player squares up to one patrol agent, held still, the rest out.
function duel(index: number, slot = 1) {
  const c = (combat = new Combat());
  const patrol = (c.patrol = new Patrol(c));
  const agent = patrol.agents[index];
  for (const a of patrol.agents) if (a !== agent) a.target.hp = 0;
  c.equip(slot);
  c.unsheathe();
  agent.target.stun = 400;
  const p = { ...spawn(), x: agent.pos.x, z: agent.pos.z - 1.2 };
  const heard: { name: string; at?: { x: number; z: number } }[] = [];
  const run = (n: number, ...keys: string[]) => {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: p.x, y: 1.6, z: p.z - 3 });
      heard.push(...c.cues.splice(0));
    }
  };
  return { c, p, agent, run, heard };
}
it("sounds a blow by what it struck, where it struck", () => {
  for (const [index, expected] of [
    [0, "melee.blade.mail"],
    [4, "melee.blade.plate"],
    [3, "melee.slice.leather"],
    [1, "melee.slice"],
  ] as const) {
    const { agent, run, heard } = duel(index);
    run(1, "Fire");
    run(40);
    const names = heard.map((h) => h.name);
    expect(agent.target.hp, agent.role).toBeLessThan(agent.profile.hp);
    expect(names, agent.role).toContain(expected);
    // The plain hit sound gives way to the material's.
    expect(names, agent.role).not.toContain("hit");
    const at = heard.find((h) => h.name === expected)!.at!;
    expect(Math.abs(at.z - agent.pos.z), agent.role).toBeLessThan(0.6);
    combat!.build.clear();
    restoreRange();
  }
});
it("rings the man-at-arms' shield from in front, his gambeson when he swings", () => {
  const { c, p, agent } = duel(2);
  agent.yaw = Math.PI;
  agent.target.stun = 0;
  agent.target.windup = 0;
  c.move = swordMoves.combo[0] as never;
  expect(c.impact(p, agent.target).name).toBe("melee.blade.shield");
  agent.target.windup = 10;
  expect(c.impact(p, agent.target).name).toBe("melee.slice");
  agent.target.windup = 0;
  agent.yaw = 0;
  expect(c.impact(p, agent.target).name).toBe("melee.slice");
  // A kick into the shield booms.
  agent.yaw = Math.PI;
  c.move = swordMoves.run as never;
  expect(c.impact(p, agent.target).name).toBe("melee.boom.shield");
});
it("thumps a training dummy's straw with a fist", () => {
  const c = (combat = new Combat());
  c.equip(0);
  c.unsheathe();
  const p = { ...spawn(), x: -19, z: -13 },
    heard: { name: string; at?: { z: number } }[] = [];
  c.step(p, new Set(["Fire"]), 0, 0, { x: -19, y: 1.2, z: -16 });
  for (let i = 0; i < 20; i++) {
    heard.push(...c.cues.splice(0));
    c.step(p, new Set(), 0, 0, { x: -19, y: 1.2, z: -16 });
  }
  heard.push(...c.cues.splice(0));
  const names = heard.map((h) => h.name);
  expect(names).toContain("melee.whip.fist");
  expect(names).toContain("melee.thump.straw");
  expect(names).not.toContain("hit");
});
it("schwings a riposte off the parried blade", () => {
  const { agent, run, heard } = duel(0);
  agent.target.stun = 0;
  agent.enter("Attack");
  agent.target.windup = 3;
  agent.cooldown = 0;
  run(3, "Aim");
  expect(heard.map((h) => h.name)).toContain("clang");
  run(1);
  run(1, "Fire");
  expect(heard.map((h) => h.name)).toContain("melee.schwing");
});
