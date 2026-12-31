import { expect, it, vi } from "vitest";
import {
  blank,
  defaultVolumes,
  memoryStore,
  migrations,
  parse,
  Vault,
  VERSION,
  type Store,
} from "../../src/save";
import { capture, restore } from "../../src/checkpoint";
import { defaultCustom } from "../../src/quality";
import { defaults } from "../../src/bindings";
import { fresh, need } from "../../src/progression";
import { mission, Tracker } from "../../src/missions";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { bombCap, bowSlot, ids, Inventory, sites } from "../../src/inventory";
import { solids } from "../../src/world";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
function career() {
  const save = blank();
  save.profile.xp = need(4);
  save.profile.weapons[1] = 2;
  save.profile.reinforced = 1;
  save.profile.missions["first-run"] = { runs: 2, best: 480 };
  save.profile.found = ["Bell Court"];
  save.settings = {
    sensitivity: 4.5,
    field: 80,
    graphics: "ultra",
    custom: {
      shadows: "high",
      grass: false,
      post: true,
      resolution: 75,
      adaptive: false,
    },
    audio: { master: 1, music: 0, environment: 0.35, effects: 0.6 },
    bindings: { ...defaults(), jump: "KeyX", attack: "Mouse1" },
  };
  return save;
}
// A mid-mission session with something changed in every stored system.
function session() {
  restoreRange();
  const c = new Combat();
  c.patrol = new Patrol(c);
  const p = { ...spawn(), x: 20, z: -18, health: 64, stamina: 40 };
  c.damage({ target: c.targets[0], amount: 100 });
  c.damage({ target: c.targets[4], amount: 25 });
  c.damage({ target: c.patrol.agents[2].target, amount: 500 });
  c.pack.collect(sites[0]);
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.equip(bowSlot);
  c.pack.give(ids.bomb, 2);
  c.pack.drop(p, ids.stone);
  const wall = c.build.place(
    { slot: 8, turn: 1, mat: 2, x: 20, z: -14, y: 0 },
    p,
  )!;
  c.damage({ target: wall.target, amount: 50 });
  const t = new Tracker(mission("district-sweep")!, {
    progress: [1, 0],
    elapsed: 1234,
  });
  return { c, p, t };
}
it("round-trips a full career through storage form", () => {
  const save = career();
  expect(parse(clone(save)).save).toEqual(save);
  expect(parse(clone(blank())).save).toEqual(blank());
});
it.each([
  ["nothing", null],
  ["text", "save"],
  ["a list", [1, 2]],
  ["no version", { profile: fresh() }],
  ["a bad version", { ...blank(), version: "1" }],
  ["missing settings", { version: VERSION, profile: fresh() }],
  ["negative experience", { ...blank(), profile: { ...fresh(), xp: -5 } }],
  ["fractional ranks", { ...blank(), profile: { ...fresh(), thrift: 0.5 } }],
  ["short weapon list", { ...blank(), profile: { ...fresh(), weapons: [1] } }],
  ["non-finite numbers", { ...blank(), profile: { ...fresh(), xp: Infinity } }],
])("rejects %s as corrupt", (_, raw) => {
  expect(parse(raw)).toEqual({ issue: "corrupt" });
});
it("refunds ranks the level has not earned and drops unknown records", () => {
  const raw = clone(career());
  raw.profile.xp = 10;
  raw.profile.missions.retired = { runs: 3, best: 1 };
  raw.profile.found.push("Atlantis", "Bell Court");
  const p = parse(raw).save!.profile;
  expect([p.weapons[1], p.reinforced]).toEqual([0, 0]);
  expect(Object.keys(p.missions)).toEqual(["first-run"]);
  expect(p.found).toEqual(["Bell Court"]);
});
it("refuses data from a newer version", () => {
  expect(parse({ ...blank(), version: VERSION + 1 })).toEqual({
    issue: "newer",
  });
});
it("upgrades old data one version at a time", () => {
  const legacy = { version: 1, experience: 450, look: 5 };
  const steps = {
    1: (old: { [key: string]: unknown }) => ({
      version: 2,
      profile: { ...fresh(), xp: old.experience },
      look: old.look,
    }),
    2: (old: { [key: string]: unknown }) => ({
      version: 3,
      profile: old.profile,
      settings: {
        sensitivity: old.look,
        field: 65,
        graphics: "low",
        custom: defaultCustom(),
        audio: defaultVolumes(),
        bindings: defaults(),
      },
    }),
  };
  const save = parse(legacy, steps, 3).save!;
  expect(save.version).toBe(3);
  expect(save.profile.xp).toBe(450);
  expect(save.settings.sensitivity).toBe(5);
  expect(parse(legacy, { 1: steps[1] }, 3)).toEqual({ issue: "corrupt" });
  expect(parse(legacy, { ...steps, 2: () => ({}) }, 3)).toEqual({
    issue: "corrupt",
  });
  // A version 2 save had no graphics setting and gains the automatic one.
  const two = {
    ...blank(),
    version: 2,
    settings: { sensitivity: 6, field: 70 },
  };
  expect(parse(two).save?.settings).toEqual({
    sensitivity: 6,
    field: 70,
    graphics: "auto",
    custom: defaultCustom(),
    audio: defaultVolumes(),
    bindings: defaults(),
  });
  expect(
    parse({ ...blank(), settings: { ...blank().settings, graphics: "epic" } }),
  ).toEqual({ issue: "corrupt" });
  // A version 4 save had no custom graphics options and gains the defaults.
  const { custom: __, ...plain } = blank().settings;
  const four = {
    ...blank(),
    version: 4,
    settings: { ...plain, graphics: "high" },
  };
  expect(parse(four).save?.settings).toEqual({
    ...blank().settings,
    graphics: "high",
  });
  // A version 5 save had no key bindings and gains the defaults. A bad
  // binding is refused, and an action the save has never heard of takes
  // its default key.
  const { bindings: ___, ...unbound } = blank().settings;
  expect(
    parse({ ...blank(), version: 5, settings: unbound }).save?.settings
      .bindings,
  ).toEqual(defaults());
  const bound = (bindings: unknown) =>
    parse({ ...blank(), settings: { ...blank().settings, bindings } });
  expect(bound({ ...defaults(), jump: "Escape" })).toEqual({
    issue: "corrupt",
  });
  expect(bound({ ...defaults(), jump: 7 })).toEqual({ issue: "corrupt" });
  expect(
    bound({ jump: "KeyX", nonsense: "KeyQ" }).save?.settings.bindings,
  ).toEqual({
    ...defaults(),
    jump: "KeyX",
  });
  // Custom options are checked like everything else.
  for (const bad of [{ shadows: "epic" }, { resolution: 20 }])
    expect(
      parse({
        ...blank(),
        settings: {
          ...blank().settings,
          custom: { ...defaultCustom(), ...bad },
        },
      }),
    ).toEqual({ issue: "corrupt" });
  // A version 3 save had no volumes and gains the defaults.
  const { audio: _, ...silent } = blank().settings;
  const three = { ...blank(), version: 3, settings: { ...silent, field: 72 } };
  expect(parse(three).save?.settings).toEqual({
    ...blank().settings,
    field: 72,
  });
  // A volume outside 0 to 1 is not trusted.
  const loud = {
    ...blank().settings,
    audio: { ...defaultVolumes(), music: 4 },
  };
  expect(parse({ ...blank(), settings: loud })).toEqual({ issue: "corrupt" });
  // The shipped chain has a step for every version before the current one.
  for (let v = 1; v < VERSION; v++)
    expect(migrations[v]).toBeTypeOf("function");
});
it("captures and restores a checkpoint through storage form", () => {
  const { c, p, t } = session();
  const run = capture(c, p, 1.5, 0.3, t);
  c.build.clear();
  const save = parse(clone({ ...blank(), run })).save!;
  expect(save.run).toEqual(run);

  restoreRange();
  const next = new Combat();
  next.patrol = new Patrol(next);
  const q = spawn();
  restore(save.run!, next, q);
  expect([q.x, q.z, q.health, q.stamina]).toEqual([20, -18, 64, 40]);
  expect(next.slot).toBe(bowSlot);
  expect(next.ammo.loaded).toBe(1);
  expect(next.pack.count(ids.bomb)).toBe(2);
  expect(next.pack.stock).toEqual(c.pack.stock);
  expect(next.pack.other).toEqual(c.pack.other);
  expect(next.pack.remaining[0]).toBe(0);
  expect(next.pack.drops).toEqual(run.drops);
  expect(run.drops.length).toBe(c.pack.drops.length);
  expect(next.targets[0].hp).toBe(0);
  expect(solids.includes(next.targets[0].body)).toBe(false);
  expect(next.targets[4].hp).toBe(35);
  expect(next.patrol.remaining).toBe(3);
  const door = next.build.pieces[0];
  expect([door.slot, door.turn, door.mat]).toEqual([8, 1, 2]);
  expect(door.target.hp).toBe(run.builds[0].health * door.max);
  expect(door.bodies.every((b) => solids.includes(b))).toBe(true);
  const resumed = new Tracker(mission(save.run!.mission)!, save.run);
  expect([resumed.progress, resumed.elapsed]).toEqual([[1, 0], 1234]);
  next.build.clear();
  restoreRange();
});
it("upgrades a version 6 save: guns out, grenades to bombs, ids shifted", () => {
  const { c, p, t } = session();
  const run = capture(c, p, 1.5, 0.3, t);
  c.build.clear();
  restoreRange();
  const spot = { x: 20, y: 0, z: -18 };
  // A save as version 6 wrote it: six weapons with the rifle in hand,
  // arrows, pistol rounds, rifle rounds, bandages, medkits and grenades,
  // fifteen loot sites, and dropped stacks numbered the old way.
  const six = clone({
    ...career(),
    version: 6,
    profile: { ...career().profile, weapons: [0, 1, 0, 0, 1, 0] },
    settings: {
      ...career().settings,
      bindings: {
        ...career().settings.bindings,
        reload: "KeyT",
        weapon5: "Digit5",
        weapon6: "Digit6",
        grenade: "KeyO",
      },
    },
    run: {
      ...run,
      slot: 5,
      gear: [
        { owned: true, loaded: 0 },
        { owned: true, loaded: 0 },
        { owned: false, loaded: 0 },
        { owned: true, loaded: 1 },
        { owned: true, loaded: 6 },
        { owned: true, loaded: 20 },
      ],
      other: [5, 24, 12, 3, 1, 2],
      remaining: run.remaining.slice(0, 15),
      drops: [
        { ...spot, id: 3, qty: 1, loaded: 1, bonus: 0, own: true },
        { ...spot, id: 4, qty: 1, loaded: 8, bonus: 32 },
        { ...spot, id: 7, qty: 10, own: true },
        { ...spot, id: 10, qty: 8 },
        { ...spot, id: 11, qty: 24 },
        { ...spot, id: 13, qty: 1 },
        { ...spot, id: 14, qty: 1 },
      ],
    },
  });
  delete (six.settings.bindings as { bomb?: string }).bomb;
  const save = parse(six).save!;
  expect(save.version).toBe(VERSION);
  expect(VERSION).toBe(7);
  // Gun ranks are dropped and their points handed back.
  expect(save.profile.weapons).toEqual([0, 1, 0, 0]);
  // The grenade key carries over to the bomb.
  expect(save.settings.bindings.bomb).toBe("KeyO");
  expect(save.settings.bindings).not.toHaveProperty("reload");
  const r = save.run!;
  expect(r.slot).toBe(0);
  expect(r.gear).toEqual(six.run.gear.slice(0, 4));
  // Arrows, bandages, medkits and bombs, five empty bomb materials, and the
  // silver purse and what hunting yields added since, padded in empty.
  expect(r.other).toEqual([5, 3, 1, 2, ...Array(10).fill(0)]);
  // Version 7 added four mineral piles; they have since gone again.
  expect(r.remaining).toEqual(run.remaining.slice(0, 15));
  expect(r.remaining.length).toBe(sites.length);
  expect(r.drops.map((d) => [d.id, d.qty])).toEqual([
    [bowSlot, 1],
    [ids.stone, 10],
    [ids.medkit, 1],
    [ids.bomb, 1],
  ]);
  expect(r.drops[0]).toMatchObject({ loaded: 1, own: true });
  // And it loads into a session as the new shape.
  restoreRange();
  const next = new Combat();
  next.patrol = new Patrol(next);
  restore(r, next, spawn());
  expect(next.slot).toBe(0);
  expect(next.bag.length).toBe(4);
  expect(next.bag[bowSlot]).toMatchObject({ owned: true, loaded: 1 });
  expect(
    [ids.arrows, ids.bandage, ids.medkit, ids.bomb].map((id) =>
      next.pack.count(id),
    ),
  ).toEqual([5, 3, 1, 2]);
  expect(next.pack.other.length).toBe(new Inventory().other.length);
  next.build.clear();
  restoreRange();
});
it("cuts bombs back to the cap and drops the old mineral piles on load", () => {
  const { c, p, t } = session();
  const run = capture(c, p, 1.5, 0.3, t);
  c.build.clear();
  restoreRange();
  const other = [...run.other];
  other[ids.bomb - ids.arrows] = 9;
  // A checkpoint from before the cap: nine bombs and the four saltpetre
  // and sulfur piles at the end of the loot sites.
  const old = clone({
    ...career(),
    run: { ...run, other, remaining: [...run.remaining, 2, 3, 0, 1] },
  });
  const r = parse(old).save!.run!;
  expect(r.other[ids.bomb - ids.arrows]).toBe(bombCap);
  expect(r.remaining).toEqual(run.remaining);
  // Nothing else is touched.
  expect(r.other.filter((_, i) => i !== ids.bomb - ids.arrows)).toEqual(
    run.other.filter((_, i) => i !== ids.bomb - ids.arrows),
  );
  // Any other length of the site list is still damage.
  const wrong = clone({
    ...career(),
    run: { ...run, remaining: [...run.remaining, 1] },
  });
  expect(parse(wrong).save?.run).toBeUndefined();
  restoreRange();
});
it("keeps the career when only the checkpoint is damaged", () => {
  const { c, p, t } = session();
  const run = capture(c, p, 0, 0.2, t);
  c.build.clear();
  restoreRange();
  for (const damage of [
    { mission: "retired" },
    { progress: [1] },
    { player: { ...run.player, x: 9000 } },
    { stock: [1, 2] },
    { builds: [{ ...run.builds[0], slot: 99 }] },
    { drops: [{ x: 0, y: 0, z: 0, id: 6, qty: -1 }] },
  ]) {
    const parsed = parse(clone({ ...career(), run: { ...run, ...damage } }));
    expect(parsed.save?.run).toBeUndefined();
    expect(parsed.save?.profile).toEqual(career().profile);
  }
});
it("persists across sessions and serialises overlapping commits", async () => {
  const data = new Map<string, unknown>();
  const first = await Vault.open(memoryStore(data));
  expect(first.status).toBe("new");
  first.save = career();
  first.commit();
  first.save.profile.xp += 5;
  await first.commit();
  const second = await Vault.open(memoryStore(data));
  expect(second.status).toBe("ready");
  expect(second.save.profile.xp).toBe(need(4) + 5);
  await second.erase();
  const third = await Vault.open(memoryStore(data));
  expect(third.save.profile).toEqual(fresh());
  expect(third.save.settings).toEqual(career().settings);
});
it("starts fresh over a corrupt record and keeps a copy of it", async () => {
  const data = new Map<string, unknown>([["save", { version: 1, profile: 7 }]]);
  const vault = await Vault.open(memoryStore(data));
  expect(vault.status).toBe("recovered");
  expect(vault.save).toEqual(blank());
  expect(data.get("save.corrupt")).toEqual({ version: 1, profile: 7 });
  await vault.commit();
  expect((await Vault.open(memoryStore(data))).status).toBe("ready");
});
it("never overwrites a newer save", async () => {
  const newer = { ...blank(), version: VERSION + 1, extra: true };
  const data = new Map<string, unknown>([["save", newer]]);
  const vault = await Vault.open(memoryStore(data));
  expect(vault.status).toBe("newer");
  vault.save.profile.xp = 999;
  await vault.commit();
  await vault.erase();
  expect(data.get("save")).toBe(newer);
});
it("plays on in memory when storage cannot be read or written", async () => {
  const broken: Store = {
    read: () => Promise.reject(Error("denied")),
    write: () => Promise.reject(Error("denied")),
  };
  const blind = await Vault.open(broken);
  expect(blind.status).toBe("unavailable");
  blind.save.profile.xp = 150;
  await expect(blind.commit()).resolves.toBeUndefined();
  expect(blind.save.profile.xp).toBe(150);

  let writes = 0;
  const full: Store = {
    read: async () => undefined,
    write: () => (writes++, Promise.reject(Error("quota"))),
  };
  const vault = await Vault.open(full);
  await vault.commit();
  expect(vault.status).toBe("unavailable");
  await vault.commit();
  expect(writes).toBe(1);
});

it("keeps saving after a write that is slow but succeeds", async () => {
  vi.useFakeTimers();
  try {
    const kept: unknown[] = [];
    const slow: Store = {
      read: async () => undefined,
      write: (_key, value) =>
        new Promise((done) =>
          setTimeout(() => {
            kept.push(value);
            done();
          }, 6000),
        ),
    };
    const vault = await Vault.open(slow);
    const first = vault.commit();
    await vi.advanceTimersByTimeAsync(6000);
    await first;
    expect(vault.status).not.toBe("unavailable");
    vault.save.profile.xp = 70;
    const second = vault.commit();
    await vi.advanceTimersByTimeAsync(6000);
    await second;
    expect(kept).toHaveLength(2);
    expect((kept[1] as { profile: { xp: number } }).profile.xp).toBe(70);
  } finally {
    vi.useRealTimers();
  }
});
it("keeps the touch camera setting, follow when absent or unknown", () => {
  const camera = (value: unknown) =>
    parse({ ...blank(), settings: { ...blank().settings, camera: value } }).save
      ?.settings.camera ?? "follow";
  expect(camera(undefined)).toBe("follow");
  expect(camera("free")).toBe("free");
  expect(camera("follow")).toBe("follow");
  expect(camera("orbit")).toBe("follow");
});
