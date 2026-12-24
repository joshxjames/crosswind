import { afterEach, expect, it } from "vitest";
import { Combat } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { opportunity } from "../../src/stealth";
import {
  Grimoire,
  crosses,
  dread,
  known,
  lacking,
  learn,
  ravens,
  spell,
  spellbook,
  spellIds,
  spells,
  spellTuning,
  veilDeed,
  whisper,
  type SpellId,
} from "../../src/spells";
import { grimoire, soot, sootMission } from "../../src/spellShop";
import { mission, missions, Tracker } from "../../src/missions";
import { blank, parse } from "../../src/save";
import { actions, defaults, Keymap, roadmapLayout } from "../../src/bindings";
import { recipes } from "../../src/sound";
import { clips } from "../../src/clips";
import { PlayerDriver } from "../../src/characterMotion";
import { installCity } from "../../src/district";
import {
  counters,
  installFurnishing,
  installInteriors,
} from "../../src/interiors";
import { solids } from "../../src/world";

let combat: Combat | undefined;
afterEach(() => {
  combat?.build.clear();
  spellbook.granted = false;
});
// One guard of the yard patrol facing the player 11 m off, the rest down,
// and a grimoire that knows every spell, hooked in.
function round(index = 0) {
  const c = (combat = new Combat());
  const patrol = (c.patrol = new Patrol(c));
  const agent = patrol.agents[index];
  for (const a of patrol.agents) if (a !== agent) a.target.hp = 0;
  const p = { ...spawn(), z: -20 };
  const g = new Grimoire();
  g.learn([...spellIds]);
  const cast = (id: SpellId, more: { infamy?: (n: number) => void } = {}) => {
    g.selected = id;
    return g.cast({
      p,
      combat: c,
      eye: { ...p, y: 1.6 },
      yaw: 0,
      pitch: 0,
      ...more,
    });
  };
  function run(frames: number) {
    for (let i = 0; i < frames; i++) {
      c.step(p, new Set(), 0, 0, p);
      g.step({ p, combat: c });
    }
  }
  g.step({ p, combat: c });
  return { c, patrol, agent, p, g, cast, run };
}
const learner = (more = {}) => ({
  mist: true,
  renown: 0,
  infamy: 0,
  missions: {} as { [id: string]: { runs: number } },
  ...more,
});

it("offers a small set of spells, each with costs and timings in one table", () => {
  expect(spells.length).toBeGreaterThanOrEqual(4);
  expect(spells.length).toBeLessThanOrEqual(6);
  for (const s of spells) {
    const t = spellTuning[s.id];
    expect(t.cost, s.id).toBeGreaterThan(0);
    expect(t.cost).toBeLessThanOrEqual(spellTuning.essence.max);
    expect(t.cooldown).toBeGreaterThan(0);
    expect(s.silver).toBeGreaterThan(0);
    expect(recipes["spell." + s.id], s.id).toBeDefined();
  }
  for (const name of ["fizzle", "hexed", "torn"])
    expect(recipes["spell." + name]).toBeDefined();
});
it("teaches only after the draught, for silver and what each asks", () => {
  const p = learner({ mist: false });
  expect(lacking(p, spell("whisper")!)).toMatch(/draught/);
  expect(known(p)).toEqual([]);
  p.mist = true;
  expect(lacking(p, spell("whisper")!)).toBe("");
  expect(lacking(p, spell("veil")!)).toMatch(/deed/);
  expect(lacking(p, spell("raven")!)).toMatch(/Renown/);
  expect(lacking(p, spell("dread")!)).toMatch(/Infamy/);
  let silver = 25;
  const purse = {
    count: () => silver,
    spend: (n: number) => (silver >= n ? ((silver -= n), true) : false),
  };
  expect(learn(p, purse, "veil")).toBe(false);
  expect(learn(p, purse, "whisper")).toBe(true);
  expect(silver).toBe(25 - spell("whisper")!.silver);
  expect(known(p)).toEqual(["whisper"]);
  expect(lacking(p, spell("whisper")!)).toBe("Learned");
  // Too poor: nothing changes.
  p.missions[veilDeed] = { runs: 1 };
  expect(learn(p, purse, "veil")).toBe(false);
  expect(known(p)).toEqual(["whisper"]);
  silver = 100;
  expect(learn(p, purse, "veil")).toBe(true);
  p.infamy = 30;
  expect(lacking(p, spell("dread")!)).toBe("");
  // The developer grant gives them all.
  spellbook.granted = true;
  expect(known(learner({ mist: false }))).toEqual(spellIds);
});
it("lists the spells at the witch's counter, and her deed until it is done", () => {
  const p = learner({ infamy: 16 });
  let silver = 40,
    took = "";
  const learned: string[] = [];
  const view = () =>
    grimoire({
      profile: () => p,
      silver: () => silver,
      spend: (n) => (silver >= n ? ((silver -= n), true) : false),
      factor: () => 1,
      active: () => undefined,
      accept: (m) => ((took = m.id), true),
      learned: (s) => void learned.push(s.id),
      back: () => {},
      leave: () => {},
    });
  const v = view(),
    pick = (label: RegExp) => v.choices.find((c) => label.test(c.label))!;
  expect(v.choices.length).toBeLessThanOrEqual(9);
  expect(pick(/Whisper/).disabled).toBe(false);
  expect(pick(/Smoke Veil/).disabled).toBe(true);
  expect(pick(/Shadow Cloak/).disabled).toBe(true);
  expect(pick(/Shadow Cloak/).note).toMatch(/Not enough silver/);
  expect(pick(/Hex/).disabled).toBe(false);
  pick(/Whisper/).act();
  expect(learned).toEqual(["whisper"]);
  expect(silver).toBe(20);
  pick(/soot/).act();
  expect(took).toBe(veilDeed);
  p.missions[veilDeed] = { runs: 1 };
  expect(view().choices.some((c) => /soot/.test(c.label))).toBe(false);
  expect(view().choices[0].label).toMatch(/Known: Whisper/);
});
it("keeps the witch's deed hidden, on the rooftops, and walkable", () => {
  installCity();
  installInteriors();
  installFurnishing();
  expect(mission(veilDeed)).toBe(sootMission);
  expect(missions).toContain(sootMission);
  expect(sootMission.hidden).toBe(true);
  for (const s of soot)
    expect(
      solids.some(
        (b) =>
          Math.abs(b.x - s.x) <= b.w / 2 &&
          Math.abs(b.z - s.z) <= b.d / 2 &&
          Math.abs(b.y + b.h / 2 - s.y) < 0.02 &&
          !b.angle,
      ),
      s.name,
    ).toBe(true);
  const t = new Tracker(sootMission),
    home = counters.find((c) => c.shop === "witch")!.customer;
  const at = (x: number, y: number, z: number) => ({
    x,
    y,
    z,
    state: "Idle",
    grounded: true,
    built: false,
    detected: false,
    civilianHurt: false,
  });
  t.update(at(home.x, 0, home.z));
  expect(t.status).toBe("active");
  for (const s of soot) t.update(at(s.x, s.y, s.z));
  t.update(at(home.x, 0, home.z));
  expect(t.status).toBe("complete");
});
it("saves the spells learned and drops what it does not know", () => {
  const save = blank();
  const again = () =>
    parse(JSON.parse(JSON.stringify(save))).save!.profile.spells;
  expect(again()).toBeUndefined();
  save.profile.spells = ["whisper", "veil", "fireball"];
  // Without the draught nothing is kept.
  expect(again()).toBeUndefined();
  save.profile.mist = true;
  expect(again()).toEqual(["whisper", "veil"]);
});
it("spends essence, keeps a cooldown and refills slowly", () => {
  const { g, cast, run } = round();
  expect(cast("cloak")).toMatch(/Shadow Cloak/);
  expect(g.essence).toBe(spellTuning.essence.max - spellTuning.cloak.cost);
  expect(g.gesture).toBe(spellTuning.gesture);
  run(spellTuning.gesture);
  expect(cast("cloak")).toMatch(/in \d+s/);
  g.essence = 5;
  expect(cast("hex")).toBe("Not enough essence");
  const before = g.essence;
  run(60);
  expect(g.essence).toBeCloseTo(before + 60 * spellTuning.essence.regen);
  // Choosing goes round the spells known.
  g.learn(["whisper", "dread"]);
  g.selected = "whisper";
  expect(g.next()).toBe("dread");
  expect(g.next()).toBe("whisper");
});
it("lets no hands cast while climbing, building or carrying", () => {
  const { c, p, cast } = round();
  c.build.active = true;
  expect(cast("veil")).toBe("Hands not free");
  c.build.active = false;
  p.tr.swim = true;
  expect(cast("veil")).toBe("Hands not free");
});
it("blocks the watch's sight through a smoke veil until it thins", () => {
  const { agent, patrol, p, cast, run } = round();
  // Held still, so only the smoke changes what it sees.
  patrol.frozen = true;
  expect(patrol.canSee(agent, p)).toBe(true);
  expect(cast("veil")).toMatch(/Smoke Veil/);
  run(spellTuning.veil.swell);
  expect(patrol.canSee(agent, p)).toBe(false);
  // The player in the smoke is hidden from every side.
  expect(
    crosses(
      { x: 0, y: 1.5, z: -9 },
      { x: p.x, y: 1.2, z: p.z },
      { ...p, y: 1 },
      1,
    ),
  ).toBe(true);
  run(spellTuning.veil.ticks);
  expect(patrol.canSee(agent, p)).toBe(true);
});
it("throws a voice that draws the watch to where it lands", () => {
  const { agent, patrol, p, run } = round();
  // Out of its sight, behind it.
  p.z = 10;
  run(3);
  expect(agent.visible).toBe(false);
  const at = { x: 3, y: 0, z: -12 };
  expect(whisper(patrol, at)).toBe(1);
  run(8);
  expect(agent.state).toBe("Investigate");
  expect(Math.hypot(agent.last.x - at.x, agent.last.z - at.z)).toBeLessThan(
    0.01,
  );
  // Too far off, nobody hears it.
  expect(whisper(patrol, { x: 60, y: 0, z: 60 })).toBe(0);
});
it("casts Whisper where the camera looks", () => {
  const { agent, p, g, c, run } = round();
  p.z = 10;
  run(3);
  g.selected = "whisper";
  // Looking down the yard towards the guard.
  const said = g.cast({
    p,
    combat: c,
    eye: { x: 0, y: 1.7, z: 4 },
    yaw: Math.PI,
    pitch: 0.15,
  });
  expect(said).toMatch(/listen/);
  run(8);
  expect(agent.state).toBe("Investigate");
});
it("makes guards flee in dread, and townsfolk cower for infamy", () => {
  const { agent, patrol, p, cast, run } = round();
  p.z = agent.pos.z - 3;
  let infamy = 0;
  expect(cast("dread", { infamy: (n) => (infamy += n) })).toMatch(/falter/);
  expect(agent.state).toBe("Retreat");
  expect(infamy).toBe(0);
  const start = Math.hypot(agent.pos.x - p.x, agent.pos.z - p.z);
  run(120);
  expect(agent.state).toBe("Retreat");
  expect(Math.hypot(agent.pos.x - p.x, agent.pos.z - p.z)).toBeGreaterThan(
    start + 1,
  );
  run(spellTuning.dread.flee);
  expect(agent.state).not.toBe("Retreat");
  // Townsfolk near by take fright, and that is talked of.
  const folk = patrol.agents[1];
  folk.target.hp = 60;
  folk.enter("Idle");
  const r = dread(patrol, folk.pos);
  expect(r.frightened).toBe(1);
  expect(folk.state).toBe("Retreat");
});
it("leaves an elite reeling rather than running", () => {
  const { agent, patrol } = round(4);
  const r = dread(patrol, agent.pos);
  expect(r.fled).toBe(1);
  expect(agent.state).not.toBe("Retreat");
  expect(agent.target.stun).toBeGreaterThan(0);
});
it("marks the watch through walls with Raven's Eye, never townsfolk", () => {
  const { patrol, p, g, cast, run } = round();
  patrol.agents[1].target.hp = 60;
  expect(ravens(patrol, p).map((a) => a.role)).toEqual(["Guard"]);
  cast("raven");
  expect(g.marks.map((m) => m.agent)).toEqual([patrol.agents[0]]);
  run(spellTuning.raven.ticks);
  expect(g.marks).toEqual([]);
});
it("hides the cloaked player at range, crouched or still, and tears on a blow", () => {
  const { agent, patrol, p, g, c, cast, run } = round();
  expect(patrol.canSee(agent, p)).toBe(true);
  cast("cloak");
  expect(patrol.canSee(agent, p)).toBe(false);
  // Close enough, it still sees.
  p.z = agent.pos.z - 1;
  expect(patrol.canSee(agent, p)).toBe(true);
  p.z = -20;
  c.swing = 5;
  run(1);
  expect(g.cloak).toBe(0);
  expect(patrol.canSee(agent, p)).toBe(true);
});
it("withers the next blow with a hex, once", () => {
  const { agent, c, g, cast } = round();
  cast("hex");
  // A blast is not a blow: the hex waits.
  c.damage({ target: agent.target, amount: 10, source: "blast" });
  expect(agent.target.hp).toBe(90);
  c.damage({ target: agent.target, amount: 10, source: "melee" });
  const t = spellTuning.hex;
  expect(agent.target.hp).toBe(90 - (10 * t.factor + t.bonus));
  expect(agent.target.stun).toBeGreaterThan(0);
  expect(g.hex).toBe(0);
  c.damage({ target: agent.target, amount: 10, source: "shot" });
  expect(agent.target.hp).toBe(90 - (10 * t.factor + t.bonus) - 10);
});
it("leaves stealth takedowns to work with the magic hooked in", () => {
  const c = (combat = new Combat()),
    patrol = (c.patrol = new Patrol(c, false, true));
  const p = { ...spawn(), z: -7.25 },
    g = new Grimoire();
  g.learn(["whisper"]);
  g.step({ p, combat: c });
  expect(patrol.magic).toBe(g);
  expect(opportunity(patrol, p, Math.PI)?.kind).toBe("Rear");
  c.step(p, new Set(["KeyJ"]), Math.PI, 0, p);
  for (let i = 0; i < 400 && patrol.takedowns.busy; i++) {
    c.step(p, new Set(), Math.PI, 0, p);
    g.step({ p, combat: c });
  }
  expect(c.feedback).toBe("Guard assassinated");
});
it("binds cast and next spell to free keys in both layouts", () => {
  const cast = actions.find((a) => a.id === "cast")!,
    next = actions.find((a) => a.id === "nextSpell")!;
  expect([cast.key, next.key]).toEqual(["Digit5", "Digit6"]);
  for (const layout of [defaults(), roadmapLayout()]) {
    const map = new Keymap(layout);
    expect(map.tokens("Digit5", false).map((h) => h.token)).toEqual(["Cast"]);
    expect(map.tokens("Digit6", false).map((h) => h.token)).toEqual([
      "NextSpell",
    ]);
    expect(map.shared().has("cast")).toBe(false);
    expect(map.shared().has("nextSpell")).toBe(false);
  }
});
it("raises the left hand to cast", () => {
  expect(clips.cast).toBeDefined();
  const { c, p, cast } = round();
  const driver = new PlayerDriver();
  cast("cloak");
  const m = driver.motion(1 / 60, p, c, 0);
  expect(m.upper).toBe("cast");
  expect(m.scrub).toBeGreaterThanOrEqual(0);
  expect(m.scrub).toBeLessThan(0.1);
});
