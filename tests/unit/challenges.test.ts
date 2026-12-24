import { afterAll, beforeAll, expect, it } from "vitest";
import {
  challenges,
  clear,
  exit,
  gateProgress,
  gateRule,
  isChallenge,
  quarters,
  storyIds,
  top,
  whenGranted,
  type Challenge,
} from "../../src/challenges";
import { mission, missions, Tracker, type Facts } from "../../src/missions";
import { ChallengeWorld, gate, offered } from "../../src/challengeWorld";
import { award, fresh, type Profile } from "../../src/progression";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { installCity } from "../../src/district";
import { ids, Inventory } from "../../src/inventory";
import { parse, blank } from "../../src/save";
import {
  adjust,
  payout,
  price,
  priceFactor,
  recognition,
  title,
  wariness,
  warned,
} from "../../src/standing";
import { watchTuning } from "../../src/watch";
import { solids } from "../../src/world";

const before = solids.length;
beforeAll(() => installCity());
afterAll(() => {
  solids.splice(before);
  restoreRange();
});
const facts = (over: Partial<Facts> = {}): Facts => ({
  x: 0,
  y: 0,
  z: 0,
  state: "Idle",
  grounded: true,
  built: false,
  detected: false,
  civilianHurt: false,
  ...over,
});
const get = (id: string) => mission(id) as Challenge;
const finish = (p: Profile, id: string) => {
  const t = new Tracker(get(id));
  t.status = "complete";
  award(p, t);
};

it("spreads plenty of challenges over every quarter, good and bad", () => {
  expect(challenges.length).toBeGreaterThanOrEqual(25);
  expect(challenges.length).toBeLessThanOrEqual(35);
  for (const c of challenges) {
    expect(missions, c.id).toContain(c);
    expect(isChallenge(c), c.id).toBe(true);
    expect(c.mode, c.id).toBe("city");
    expect(
      quarters.map((q) => q.name as string),
      c.id,
    ).toContain(c.quarter);
  }
  for (const q of quarters) {
    const here = challenges.filter((c) => c.quarter === q.name);
    expect(here.length, q.name).toBeGreaterThanOrEqual(2);
  }
  const kinds = (m: string) => challenges.filter((c) => c.moral === m).length;
  expect(kinds("good")).toBeGreaterThanOrEqual(10);
  expect(kinds("bad")).toBeGreaterThanOrEqual(8);
  expect(kinds("choice")).toBeGreaterThanOrEqual(3);
  // Every choice offers both ways out.
  for (const c of challenges.filter((c) => c.moral === "choice")) {
    const ways = new Set(c.objectives.map((o) => o.branch).filter(Boolean));
    expect([...ways].sort(), c.id).toEqual(["bad", "good"]);
  }
  // A mix of mechanics: parkour, stealth, combat, moral choices.
  const used = new Set<string>(
    challenges.flatMap((c) => c.objectives.map((o) => o.on)),
  );
  for (const on of ["reach", "use", "down", "escort", "wait"])
    expect(used.has(on), on).toBe(true);
  expect(challenges.some((c) => c.seconds)).toBe(true);
  expect(challenges.some((c) => c.fail?.includes("detected"))).toBe(true);
  expect(
    challenges.some((c) =>
      c.objectives.some((o) => o.on === "use" && o.crouch && o.unseen),
    ),
  ).toBe(true);
  expect(challenges.some((c) => c.keep?.length)).toBe(true);
  // Each has its own story, place and name.
  expect(new Set(challenges.map((c) => c.name)).size).toBe(challenges.length);
  expect(new Set(challenges.map((c) => c.brief)).size).toBe(challenges.length);
});
it("names only actors it brings, and its givers stand in the open", () => {
  for (const c of challenges) {
    const tags = new Set((c.actors ?? []).map((a) => a.tag));
    for (const o of c.objectives) {
      const named =
        o.on === "use"
          ? o.actor
            ? [o.actor]
            : []
          : o.on === "escort"
            ? [o.actor]
            : o.on === "down"
              ? o.actors
              : [];
      for (const t of named) expect(tags.has(t), c.id + " " + t).toBe(true);
      if (o.on === "down") expect(o.count, c.id).toBe(o.actors.length);
    }
    for (const t of c.keep ?? []) expect(tags.has(t), c.id).toBe(true);
    expect(clear(c.giver.x, c.giver.z), c.id + " giver").toBe(true);
    for (const a of c.actors ?? [])
      for (const s of a.route)
        expect(clear(s.x, s.z), c.id + " " + a.tag).toBe(true);
    for (const o of c.objectives)
      if (o.on === "use" || o.on === "escort") {
        const y = "y" in o ? o.y : undefined;
        if (y === undefined)
          expect(clear(o.x, o.z), c.id + " " + o.text).toBe(true);
        else expect(top(o.x, o.z, 1), c.id + " " + o.text).toBeCloseTo(y, 1);
      }
  }
});
it("runs a story chain of five to the North Gate", () => {
  expect(storyIds).toHaveLength(5);
  const story = storyIds.map(get);
  story.forEach((c, i) => {
    expect(c.kind).toBe("Main");
    expect(c.requires).toBe(i ? story[i - 1].id : undefined);
  });
  const p = fresh();
  expect(gate(p)).toMatchObject({ story: 0, side: 0, open: false });
  // Only the first story deed is offered at first.
  expect(
    offered(p)
      .filter((c) => c.story)
      .map((c) => c.id),
  ).toEqual(["c-ledger"]);
  for (const id of storyIds) finish(p, id);
  expect(gate(p).open).toBe(false);
  const side = challenges.filter((c) => !c.story);
  for (const c of side.slice(0, gateRule.side - 1)) finish(p, c.id);
  expect(gate(p)).toMatchObject({
    story: 5,
    side: gateRule.side - 1,
    open: false,
  });
  finish(p, side[gateRule.side].id);
  expect(gate(p).open).toBe(true);
  // Hidden challenges do not count towards the gate.
  const hidden = { ...side[0], id: "hidden", hidden: true };
  expect(gateProgress((id) => id === "hidden", [hidden]).side).toBe(0);
  expect(clear(exit().x, exit().z)).toBe(true);
});
it("uses a spot only when pressed there, crouched, unseen or armed as asked", () => {
  const t = new Tracker({
    ...get("c-pepper"),
    objectives: [
      {
        on: "use",
        x: 5,
        z: 5,
        verb: "Take",
        text: "Take",
        crouch: true,
        unseen: true,
      },
    ],
  });
  const at = { x: 5, z: 5.5 };
  t.update(facts({ ...at, crouched: true }));
  expect(t.status).toBe("active");
  t.update(facts({ ...at, pressed: true }));
  t.update(facts({ ...at, pressed: true, crouched: true, seen: true }));
  t.update(facts({ x: 9, z: 9, pressed: true, crouched: true }));
  // On a roof above the spot does not count either.
  t.update(facts({ ...at, y: 6, pressed: true, crouched: true }));
  expect(t.status).toBe("active");
  t.update(facts({ ...at, pressed: true, crouched: true }));
  expect(t.status).toBe("complete");
  const armed = new Tracker({
    ...get("c-dues"),
    objectives: [
      {
        on: "use",
        x: 0,
        z: 0,
        actor: "a",
        verb: "Lean",
        text: "Lean",
        armed: true,
      },
    ],
  });
  const who = { a: { x: 3, y: 0, z: 0, down: false } };
  armed.update(facts({ pressed: true, armed: true, actors: who }));
  expect(armed.status).toBe("active");
  armed.update(facts({ x: 2, pressed: true, actors: who }));
  expect(armed.status).toBe("active");
  armed.update(
    facts({
      x: 2,
      pressed: true,
      armed: true,
      actors: { a: { ...who.a, down: true } },
    }),
  );
  expect(armed.status).toBe("active");
  armed.update(facts({ x: 2, pressed: true, armed: true, actors: who }));
  expect(armed.status).toBe("complete");
});
it("counts actors down, brings an escort home and holds a stage for a time", () => {
  const t = new Tracker({
    ...get("c-stall"),
    keep: undefined,
    objectives: [
      { on: "down", actors: ["a", "b"], count: 2, text: "Down" },
      { on: "wait", seconds: 2, text: "Hold" },
      {
        on: "escort",
        actor: "c",
        x: 10,
        z: 0,
        radius: 2,
        text: "Lead",
        stage: 1,
      },
    ],
  });
  const up = { x: 0, y: 0, z: 0, down: false },
    fell = { ...up, down: true };
  t.update(facts({ actors: { a: fell, b: up, c: up } }));
  expect(t.progress[0]).toBe(1);
  // The same actor still down is not counted again.
  t.update(facts({ actors: { a: fell, b: up, c: up } }));
  expect(t.progress[0]).toBe(1);
  t.update(facts({ actors: { a: fell, b: fell, c: up } }));
  expect(t.done(0)).toBe(true);
  for (let i = 0; i < 120; i++) t.update(facts());
  expect(t.done(1)).toBe(true);
  t.update(facts({ actors: { c: { ...up, x: 6 } } }));
  expect(t.status).toBe("active");
  t.update(facts({ actors: { c: { ...up, x: 9 } } }));
  expect(t.status).toBe("complete");
  // The waiting starts when its stage opens, not when the mission does.
  const late = new Tracker({
    ...get("c-stall"),
    keep: undefined,
    objectives: [
      { on: "use", x: 0, z: 0, verb: "Go", text: "Go" },
      { on: "wait", seconds: 1, text: "Hold", stage: 1 },
    ],
  });
  for (let i = 0; i < 90; i++) late.update(facts());
  late.update(facts({ pressed: true }));
  for (let i = 0; i < 59; i++) late.update(facts());
  expect(late.status).toBe("active");
  late.update(facts());
  late.update(facts());
  expect(late.status).toBe("complete");
});
it("fails when someone to be kept safe falls", () => {
  const t = new Tracker(get("c-stall"));
  t.update(facts({ actors: { keeper: { x: 0, y: 0, z: 0, down: true } } }));
  expect(t.status).toBe("failed");
  expect(t.reason).toMatch(/charge/);
});
it("settles a choice by whichever branch is taken first", () => {
  const c = get("c-odo");
  const t = new Tracker(c);
  const odo = { x: 0, y: 0, z: 0, down: false };
  expect(t.live(0) && t.live(1)).toBe(true);
  t.update(facts({ pressed: true, actors: { odo } }));
  expect(t.status).toBe("complete");
  expect(t.choice?.branch).toBe("good");
  expect(t.settled(0)).toBe(true);
  // The other way: the assassination.
  const k = new Tracker(c);
  k.update(facts({ actors: { odo: { ...odo, down: true } } }));
  expect(k.status).toBe("complete");
  expect(k.choice?.branch).toBe("bad");
  // A two-stage choice opens only after its first stage.
  const ledger = new Tracker(get("c-captain"));
  expect(ledger.live(1)).toBe(false);
  expect(ledger.live(2)).toBe(false);
  ledger.progress[0] = 1;
  expect(ledger.live(1) && ledger.live(2)).toBe(true);
});
it("weighs renown and infamy into prices, the watch and the townsfolk", () => {
  const s = { renown: 0, infamy: 0 };
  expect(priceFactor(s)).toBe(1);
  expect(title(s)).toBe("Stranger");
  expect(wariness(s)).toBe(1);
  expect(recognition(s)).toBe(0);
  expect(warned(s)).toBe(false);
  adjust(s, 0, 150);
  expect(s.infamy).toBe(100);
  expect(priceFactor(s)).toBe(1.5);
  expect(price(s, 10)).toBe(15);
  expect(wariness(s)).toBe(2);
  expect(recognition(s)).toBeGreaterThan(0);
  expect(title(s)).toBe("Most wanted");
  adjust(s, 100, -100);
  expect(s).toEqual({ renown: 100, infamy: 0 });
  expect(priceFactor(s)).toBe(0.8);
  expect(payout(s, 50)).toBe(60);
  expect(warned(s)).toBe(true);
  expect(title(s)).toBe("Hero of Crosswind");
  expect(price({ renown: 100, infamy: 0 }, 1)).toBe(1);
});
it("adds a silver purse that saves and loads with older saves", () => {
  const pack = new Inventory();
  expect(pack.count(ids.silver)).toBe(0);
  expect(pack.give(ids.silver, 30)).toBe(true);
  expect(pack.spend(ids.silver, 45)).toBe(false);
  expect(pack.spend(ids.silver, 12)).toBe(true);
  expect(pack.count(ids.silver)).toBe(18);
  const save = blank();
  save.profile.silver = 77;
  save.profile.renown = 12;
  save.profile.choices["c-odo"] = "bad";
  save.profile.region = { complete: true, at: 5 };
  const back = parse(JSON.parse(JSON.stringify(save))).save!;
  expect(back.profile).toMatchObject({
    silver: 77,
    renown: 12,
    infamy: 0,
    choices: { "c-odo": "bad" },
    region: { complete: true, at: 5 },
  });
  // An older profile without any of it loads at none.
  const old = JSON.parse(JSON.stringify(blank()));
  for (const k of ["silver", "renown", "infamy", "choices"])
    delete old.profile[k];
  expect(parse(old).save!.profile).toMatchObject({
    silver: 0,
    renown: 0,
    choices: {},
  });
});
it("takes up a challenge at its giver, casts its actors and pays out", () => {
  const profile = fresh();
  profile.silver = 5;
  const notes: string[] = [];
  const world = new ChallengeWorld({
    profile: () => profile,
    commit: () => {},
    notify: (t) => notes.push(t),
  });
  restoreRange();
  const c = new Combat();
  c.patrol = new Patrol(c, true);
  world.sync(c);
  expect(c.pack.count(ids.silver)).toBe(5);
  c.pack.give(ids.silver, 3);
  world.sync(c);
  expect(profile.silver).toBe(8);
  const job = get("c-ledger"),
    p = spawn();
  Object.assign(p, { x: job.giver.x + 1, z: job.giver.z, y: 0 });
  expect(world.prompt(p, undefined)).toMatch(/Take up: Maren's ledger/);
  // Not pressed: nothing taken, but the giver speaks.
  expect(world.claim(p, undefined, false)).toBe(false);
  expect(world.step(p, c, undefined).start).toBeUndefined();
  expect(notes.some((n) => n.includes("Maren"))).toBe(true);
  expect(world.claim(p, undefined, true)).toBe(true);
  const { start } = world.step(p, c, undefined);
  expect(start?.id).toBe("c-ledger");
  const t = new Tracker(start!);
  const count = c.patrol.agents.length;
  world.claim(p, t, false);
  world.step(p, c, t);
  expect(c.patrol.agents.length).toBe(count + 2);
  expect(Object.keys(world.facts().actors!).sort()).toEqual([
    "cutpurse",
    "maren",
  ]);
  // Once cast they are not cast again.
  world.step(p, c, t);
  expect(c.patrol.agents.length).toBe(count + 2);
  // Seize the cutpurse where it stands, then hand the ledger to Maren.
  const thief = c.patrol.agents[count + 1];
  Object.assign(p, { x: thief.pos.x + 0.5, z: thief.pos.z });
  expect(world.prompt(p, t)).toMatch(/Seize/);
  expect(world.claim(p, t, true)).toBe(true);
  world.step(p, c, t);
  t.update({ ...facts(p), ...world.facts() });
  expect(t.done(0)).toBe(true);
  const maren = c.patrol.agents[count];
  Object.assign(p, { x: maren.pos.x + 0.5, z: maren.pos.z });
  world.claim(p, t, true);
  world.step(p, c, t);
  t.update({ ...facts(p), ...world.facts() });
  expect(t.status).toBe("complete");
  award(profile, t);
  const text = world.settle(t);
  expect(text).toMatch(/\+40 silver/);
  expect(profile.silver).toBe(48);
  expect(c.pack.count(ids.silver)).toBe(48);
  expect(profile.renown).toBe(6);
  // Done: its giver is gone and the next of the story is offered.
  expect(offered(profile).map((c) => c.id)).not.toContain("c-ledger");
  expect(offered(profile).map((c) => c.id)).toContain("c-petition");
  // A fresh pack is filled from the profile.
  const next = new Combat();
  world.sync(next);
  expect(next.pack.count(ids.silver)).toBe(48);
});
it("keeps bought bombs between sessions, never lent practice ones", () => {
  const profile = fresh();
  const world = new ChallengeWorld({
    profile: () => profile,
    commit: () => {},
    notify: () => {},
  });
  restoreRange();
  // Two bought at a shop are kept in the profile.
  const city = new Combat();
  world.sync(city);
  expect(city.pack.count(ids.bomb)).toBe(0);
  city.pack.give(ids.bomb, 2);
  world.sync(city);
  expect(profile.bombs).toBe(2);
  // A fresh session gets them back.
  const later = new Combat();
  world.sync(later);
  expect(later.pack.count(ids.bomb)).toBe(2);
  // At the range a full pack of lent bombs is not written to the profile,
  // even as they are thrown.
  const range = new Combat();
  range.pack.lend(ids.bomb, 3);
  world.sync(range);
  range.pack.give(ids.bomb, -2);
  world.sync(range);
  expect(profile.bombs).toBe(2);
  // Once the practice ones are taken back, the player's own come back.
  range.pack.settle();
  world.sync(range);
  expect(range.pack.count(ids.bomb)).toBe(2);
  // A save is held to what can be carried.
  expect(
    parse({ ...blank(), profile: { ...blank().profile, bombs: 9 } }).save
      ?.profile.bombs,
  ).toBe(3);
});
it("records the way a choice went and calls grants", () => {
  const profile = fresh();
  const world = new ChallengeWorld({
    profile: () => profile,
    commit: () => {},
    notify: () => {},
  });
  const t = new Tracker(get("c-odo"));
  t.update(facts({ actors: { odo: { x: 0, y: 0, z: 0, down: true } } }));
  world.settle(t);
  expect(profile.choices["c-odo"]).toBe("bad");
  expect(profile.infamy).toBe(14);
  expect(profile.silver).toBe(100);
  const heard: string[] = [];
  whenGranted((name, id) => heard.push(name + "@" + id));
  const g = new Tracker({ ...get("c-letter"), grant: "mist" } as Challenge);
  g.status = "complete";
  world.settle(g);
  expect(heard).toEqual(["mist@c-letter"]);
  const failed = new Tracker(get("c-letter"));
  failed.fail("Time up");
  expect(world.settle(failed)).toMatch(/Find Ilse/);
});
it("makes the infamous watch quicker to anger", () => {
  const profile = fresh();
  profile.infamy = 100;
  const world = new ChallengeWorld({
    profile: () => profile,
    commit: () => {},
    notify: () => {},
  });
  const near = watchTuning.near;
  const c = new Combat();
  world.step(spawn(), c, undefined);
  expect(watchTuning.near).toBeCloseTo(near * 2);
  profile.infamy = 0;
  for (let i = 0; i < 60; i++) world.step(spawn(), c, undefined);
  expect(watchTuning.near).toBeCloseTo(near);
});
