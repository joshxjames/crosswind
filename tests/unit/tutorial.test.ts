import { describe, expect, it } from "vitest";
import {
  Tutorial,
  fill,
  look,
  parseTutorial,
  resumeAt,
  steps,
  type Look,
} from "../../src/tutorial";
import { Keymap, actions, defaults } from "../../src/bindings";
import { parse, blank, Vault, memoryStore } from "../../src/save";

const at = (id: string) => steps.findIndex((s) => s.id === id);
// Feed the same look for a number of ticks, returning the last result.
function feed(t: Tutorial, l: Partial<Look>, ticks = 1) {
  let r = t.tick(look(l));
  for (let i = 1; i < ticks; i++) r = t.tick(look(l));
  return r;
}

describe("tutorial steps", () => {
  it("has unique ids and names only real actions", () => {
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    const ids = new Set(actions.map((a) => a.id));
    for (const s of steps)
      for (const [, id] of s.text.matchAll(/\{(\w+)\}/g))
        expect(ids.has(id), s.id + " names " + id).toBe(true);
  });
  it("starts at a station and ends in the city", () => {
    expect(steps[0].station).toBeDefined();
    expect(new Tutorial(steps.length - 1).station.mode).toBe("city");
  });
  it("never teaches the blink", () => {
    for (const s of steps)
      expect(s.text).not.toMatch(/blink|mist|again in the air/i);
  });
  it("covers every feature in order", () => {
    const order = [
      "look",
      "walk",
      "run",
      "sprint",
      "jump",
      "vault",
      "climb",
      "mantle",
      "swing",
      "balance",
      "crouch",
      "sneak",
      "draw",
      "sheathe",
      "combo",
      "heavy",
      "guard",
      "dagger",
      "bow",
      "strain",
      "pull",
      "bomb",
      "hide",
      "takedown",
      "place",
      "unbuild",
      "map",
      "missions",
      "city",
    ];
    const seen = order.map(at);
    expect(seen.every((i) => i >= 0)).toBe(true);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });
});

describe("tutorial progress", () => {
  it("looks and walks before running", () => {
    const t = new Tutorial();
    expect(t.step.id).toBe("look");
    // Turning the view finishes the first step; a jump in the view (a
    // teleport) does not count.
    feed(t, { yaw: 3 });
    expect(t.step.id).toBe("look");
    let yaw = 3,
      r;
    for (let i = 0; i < 20 && t.step.id === "look"; i++)
      r = feed(t, { yaw: (yaw += 0.1) });
    expect(r?.advanced).toBe(true);
    expect(t.step.id).toBe("walk");
    for (let z = 0; z <= 5; z += 0.1) feed(t, { z, state: "Walk" });
    expect(t.step.id).toBe("run");
  });
  it("needs time running and sprinting", () => {
    const t = new Tutorial(at("run"));
    feed(t, { state: "Run" }, 39);
    expect(t.step.id).toBe("run");
    feed(t, { state: "Run" });
    expect(t.step.id).toBe("sprint");
    feed(t, { state: "Sprint" }, 40);
    expect(t.step.id).toBe("jump");
  });
  it("moves to a new station when one begins", () => {
    const t = new Tutorial(at("jump"));
    const r = feed(t, { state: "Jump" });
    expect(r).toEqual({ advanced: true, restage: true, done: false });
    expect(t.step.id).toBe("vault");
    expect(t.station.at).toBeDefined();
  });
  it("counts a climb that goes straight into the mantle", () => {
    const t = new Tutorial(at("climb"));
    feed(t, { state: "Mantle" });
    expect(t.step.id).toBe("mantle");
    // Standing on top finishes the mantle step even without seeing it.
    feed(t, { state: "Idle", y: 4, grounded: true });
    expect(t.step.id).toBe("swing");
  });
  it("draws and sheathes only with the key", () => {
    const t = new Tutorial(at("draw"));
    feed(t, { armed: true, slot: 2 });
    expect(t.step.id).toBe("draw");
    feed(t, { armed: true, slot: 1 });
    expect(t.step.id).toBe("sheathe");
    // Put away by itself is not the lesson.
    feed(t, { armed: false });
    expect(t.step.id).toBe("sheathe");
    feed(t, { armed: true, keys: new Set(["Sheathe"]) });
    feed(t, { armed: false });
    expect(t.step.id).toBe("combo");
  });
  it("reads combat notices", () => {
    const t = new Tutorial(at("combo"));
    feed(t, { slot: 1, notes: ["Combo 2"] });
    expect(t.step.id).toBe("combo");
    feed(t, { slot: 1, notes: ["Combo 3"] });
    expect(t.step.id).toBe("heavy");
    feed(t, { notes: ["Heavy strike"] });
    expect(t.step.id).toBe("guard");
    feed(t, { notes: ["Parried Melee  /  riposte!"] });
    expect(t.step.id).toBe("dagger");
  });
  it("teaches the bow, its strain and pulling arrows", () => {
    const t = new Tutorial(at("bow"));
    expect(t.step.gear?.own).toContain(3);
    feed(t, { slot: 3, flying: 1 });
    expect(t.step.id).toBe("strain");
    feed(t, { slot: 3, strain: 10 });
    expect(t.step.id).toBe("strain");
    feed(t, { slot: 3, strain: 40 });
    expect(t.step.id).toBe("pull");
    feed(t, { notes: ["+1 Arrow"] });
    expect(t.step.id).toBe("bomb");
    feed(t, { notes: ["Bomb lit  /  1 left"] });
    expect(t.step.id).toBe("hide");
  });
  it("finishes the takedown on the event", () => {
    const t = new Tutorial(at("takedown"));
    feed(t, { events: [{ type: "defeat", kind: "npc" }] });
    expect(t.step.id).toBe("takedown");
    const r = feed(t, {
      events: [{ type: "takedown", method: "Assassinate" }],
    });
    expect(r.restage).toBe(true);
    expect(t.station.mode).toBe("workshop");
  });
  it("waits on information steps and then ends", () => {
    const t = new Tutorial(at("missions"));
    feed(t, {}, 7 * 60 - 1);
    expect(t.step.id).toBe("missions");
    feed(t, {});
    expect(t.step.id).toBe("city");
    const r = feed(t, {}, 5 * 60);
    expect(r.done).toBe(true);
    expect(t.finished).toBe(true);
    expect(feed(t, {}).advanced).toBe(false);
  });
  it("skips a step with next and restarts one with again", () => {
    const t = new Tutorial(at("pull"));
    t.tick(look({ state: "Walk" }));
    expect(t.memo.ticks).toBe(1);
    t.again();
    expect(t.memo.ticks).toBe(0);
    t.next();
    expect(t.step.id).toBe("bomb");
  });
  it("keeps the station and its gear through the section", () => {
    const t = new Tutorial(at("bow"));
    expect(t.stationed.id).toBe("draw");
    expect(t.station.mode).toBe("range");
  });
});

describe("tutorial text", () => {
  it("names the bound keys", () => {
    const map = new Keymap(defaults());
    const t = new Tutorial(at("climb"));
    expect(t.text((id) => map.label(id))).toContain("hold W + E");
    const moved = new Keymap({
      ...defaults(),
      assist: "KeyF",
      forward: "KeyZ",
    });
    expect(t.text((id) => moved.label(id))).toContain("hold Z + F");
    expect(fill("{attack}", (id) => map.label(id))).toBe("Left mouse");
    expect(t.heading()).toMatch(/^TUTORIAL {2}7\/\d+ {2}\/ {2}PARKOUR$/);
  });
});

describe("tutorial save", () => {
  it("parses and resumes at the station reached", () => {
    expect(parseTutorial(undefined)).toBeUndefined();
    expect(parseTutorial({ done: true, step: 5 })).toEqual({
      done: true,
      step: "",
    });
    expect(resumeAt(undefined)).toBe(0);
    expect(resumeAt({ done: true, step: "bow" })).toBe(0);
    expect(resumeAt({ done: false, step: "bow" })).toBe(at("draw"));
    expect(resumeAt({ done: false, step: "nonsense" })).toBe(0);
  });
  it("is kept in the save, optional for older ones", async () => {
    const old = blank();
    expect(
      parse(JSON.parse(JSON.stringify(old))).save?.tutorial,
    ).toBeUndefined();
    const saved = parse({ ...old, tutorial: { done: false, step: "vault" } });
    expect(saved.save?.tutorial).toEqual({ done: false, step: "vault" });
    // Erasing the career keeps it, as it does the settings.
    const store = memoryStore();
    const vault = await Vault.open(store);
    vault.save.tutorial = { done: true, step: "" };
    vault.save.profile.xp = 500;
    await vault.erase();
    expect(vault.save.profile.xp).toBe(0);
    expect(vault.save.tutorial).toEqual({ done: true, step: "" });
    const again = await Vault.open(store);
    expect(again.save.tutorial?.done).toBe(true);
  });
});

describe("controls binding", () => {
  it("holds Tab for the controls bar, off Tab when the pack has it", () => {
    expect(defaults().controls).toBe("Tab");
    const map = new Keymap(defaults());
    expect(map.tokens("Tab", false)).toEqual([
      { token: "Controls", build: false },
    ]);
    expect(map.held("Tab")).toEqual(["Controls"]);
  });
});
