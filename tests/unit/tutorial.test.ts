import { describe, expect, it } from "vitest";
import {
  Tutorial,
  fill,
  look,
  parseTutorial,
  praiseTicks,
  settleTicks,
  spots,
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

// Feed a look until the step moves on (through its "Done" pause), up to a
// limit, returning the ticks it took.
function finish(t: Tutorial, l: Partial<Look>, limit = 2000) {
  const from = t.index;
  for (let i = 1; i <= limit; i++) {
    t.tick(look(l));
    if (t.index !== from || t.finished) return i;
  }
  return Infinity;
}

describe("tutorial steps", () => {
  it("has unique ids and names only real actions", () => {
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    const ids = new Set(actions.map((a) => a.id));
    for (const s of steps)
      for (const [, id] of s.text.matchAll(/\{(\w+)\}/g))
        expect(ids.has(id), s.id + " names " + id).toBe(true);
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
  it("is one walk through the grounds into the city", () => {
    // Stations are reached by walking to them, in order, and the last walk
    // ends in the city.
    const walks = steps.filter((s) => s.goal).map((s) => s.goal);
    expect(walks).toEqual([
      spots.vault,
      spots.climb,
      spots.swing,
      spots.beam,
      spots.range,
      spots.stealth,
      spots.workshop,
      spots.city,
    ]);
    expect(steps.at(-1)!.goal).toBe(spots.city);
    // Areas are set up as the walk enters them.
    expect(steps[at("hide")].enter).toBe("stealth");
    expect(steps[at("place")].enter).toBe("workshop");
    expect(steps[at("map")].enter).toBe("city");
    expect(new Tutorial(at("bow")).area).toBe("yard");
    expect(new Tutorial(at("takedown")).area).toBe("stealth");
  });
});

describe("tutorial progress", () => {
  it("needs practice, then shows Done for a moment before moving on", () => {
    const t = new Tutorial();
    expect(t.step.id).toBe("look");
    // A jump in the view (a teleport) is not looking round.
    feed(t, { yaw: 3 });
    let yaw = 3;
    for (let i = 0; i < 20; i++) feed(t, { yaw: (yaw += 0.1) });
    expect(t.step.id).toBe("look");
    let r;
    for (let i = 0; i < 60 && !t.praise; i++)
      r = feed(t, { yaw: (yaw += 0.1) });
    expect(r?.finished).toBe(true);
    // Still on the step, showing Done, until the pause runs out.
    expect(t.step.id).toBe("look");
    expect(t.praise).toBe(praiseTicks);
    feed(t, {}, praiseTicks - 1);
    expect(t.step.id).toBe("look");
    expect(feed(t, {}).advanced).toBe(true);
    expect(t.step.id).toBe("walk");
    for (let z = 0; z <= 9; z += 0.1) feed(t, { z, state: "Walk" });
    expect(t.praise).toBe(0);
    expect(finish(t, { z: 9, state: "Walk" })).toBe(Infinity);
    for (let z = 9; z <= 11; z += 0.1) feed(t, { z, state: "Walk" });
    expect(t.praise).toBeGreaterThan(0);
  });
  it("does not pass a step the moment it appears", () => {
    // Already crouched when the step begins: it still waits a moment.
    const t = new Tutorial(at("crouch"));
    feed(t, { state: "Crouch" }, settleTicks - 1);
    expect(t.praise).toBe(0);
    feed(t, { state: "Crouch" });
    expect(t.praise).toBe(praiseTicks);
  });
  it("needs time running and sprinting", () => {
    const t = new Tutorial(at("run"));
    feed(t, { state: "Run" }, 149);
    expect(t.praise).toBe(0);
    expect(finish(t, { state: "Run" })).toBe(1 + praiseTicks);
    expect(t.step.id).toBe("sprint");
    expect(finish(t, { state: "Sprint" })).toBe(120 + praiseTicks);
    expect(t.step.id).toBe("jump");
  });
  it("counts repeated tries afresh each time", () => {
    const t = new Tutorial(at("jump"));
    // One long jump is one jump.
    feed(t, { state: "Jump" }, 200);
    expect(t.count).toEqual({ reps: 1, times: 3 });
    feed(t, { state: "Idle" });
    feed(t, { state: "Jump" });
    feed(t, { state: "Idle" });
    expect(t.praise).toBe(0);
    feed(t, { state: "Jump" });
    expect(t.praise).toBe(praiseTicks);
  });
  it("walks to the next station instead of moving the player", () => {
    const t = new Tutorial(at("jump"));
    for (let i = 0; i < 3; i++) {
      feed(t, { state: "Jump" });
      feed(t, { state: "Idle" });
    }
    finish(t, {});
    expect(t.step.id).toBe("toVault");
    // Nowhere near: the step waits. Arriving moves straight on.
    expect(finish(t, { x: 0, z: 0 }, 300)).toBe(Infinity);
    const r = feed(t, { x: spots.vault.x + 0.5, z: spots.vault.z });
    expect(r).toMatchObject({ finished: true, advanced: true });
    expect(t.step.id).toBe("vault");
    // A restart here puts the player back at the low wall.
    expect(t.station.at).toBe(spots.vault);
  });
  it("needs the player up on the block for the beam", () => {
    const t = new Tutorial(at("toBeam"));
    const { x, z } = spots.beam;
    expect(finish(t, { x, z, y: 0 }, 100)).toBe(Infinity);
    feed(t, { x, z, y: 3.62 });
    expect(t.step.id).toBe("balance");
  });
  it("counts a climb that goes straight into the mantle", () => {
    const t = new Tutorial(at("climb"));
    finish(t, { state: "Mantle" });
    expect(t.step.id).toBe("mantle");
    // Standing on top finishes the mantle step even without seeing it.
    finish(t, { state: "Idle", y: 4, grounded: true });
    expect(t.step.id).toBe("toSwing");
  });
  it("draws and sheathes only with the key", () => {
    const t = new Tutorial(at("draw"));
    expect(finish(t, { armed: true, slot: 2 }, 200)).toBe(Infinity);
    finish(t, { armed: true, slot: 1 });
    expect(t.step.id).toBe("sheathe");
    // Put away by itself is not the lesson.
    expect(finish(t, { armed: false }, 200)).toBe(Infinity);
    feed(t, { armed: true, keys: new Set(["Sheathe"]) });
    finish(t, { armed: false });
    expect(t.step.id).toBe("combo");
  });
  it("reads combat notices", () => {
    const t = new Tutorial(at("combo"));
    expect(finish(t, { slot: 1, notes: ["Combo 2"] }, 200)).toBe(Infinity);
    finish(t, { slot: 1, notes: ["Combo 3"] });
    expect(t.step.id).toBe("heavy");
    feed(t, { notes: ["Heavy strike"] });
    feed(t, {});
    finish(t, { notes: ["Heavy strike"] });
    expect(t.step.id).toBe("guard");
    finish(t, { notes: ["Parried Melee  /  riposte!"] });
    expect(t.step.id).toBe("dagger");
  });
  it("teaches the bow, its strain and pulling arrows", () => {
    const t = new Tutorial(at("bow"));
    expect(t.step.gear?.own).toContain(3);
    for (let i = 0; i < 3; i++) {
      feed(t, { slot: 3, flying: 1 }, 30);
      feed(t, { slot: 3, flying: 0 });
    }
    finish(t, { slot: 3 });
    expect(t.step.id).toBe("strain");
    expect(finish(t, { slot: 3, strain: 10 }, 200)).toBe(Infinity);
    finish(t, { slot: 3, strain: 40 });
    expect(t.step.id).toBe("pull");
    feed(t, { notes: ["+1 Arrow"] });
    feed(t, {});
    finish(t, { notes: ["+1 Arrow"] });
    expect(t.step.id).toBe("bomb");
    finish(t, { notes: ["Bomb lit  /  1 left"] });
    expect(t.step.id).toBe("toStealth");
  });
  it("enters the stealth yard on arrival and finishes the takedown on the event", () => {
    const t = new Tutorial(at("toStealth"));
    const r = feed(t, spots.stealth);
    expect(r.enter).toBe("stealth");
    expect(t.step.id).toBe("hide");
    finish(t, { concealed: true });
    expect(t.step.id).toBe("takedown");
    expect(finish(t, { events: [{ type: "defeat", kind: "npc" }] }, 200)).toBe(
      Infinity,
    );
    finish(t, { events: [{ type: "takedown", method: "Assassinate" }] });
    expect(t.step.id).toBe("toWorkshop");
  });
  it("waits on information steps and ends on reaching the city", () => {
    const t = new Tutorial(at("missions"));
    feed(t, {}, 7 * 60 - 1);
    expect(t.step.id).toBe("missions");
    feed(t, {});
    expect(t.step.id).toBe("city");
    expect(finish(t, {}, 300)).toBe(Infinity);
    const r = feed(t, spots.city);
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
  it("restarts at the station the walk reached, with its gear", () => {
    const t = new Tutorial(at("bow"));
    expect(t.stationed.id).toBe("draw");
    expect(t.station.at).toBe(spots.range);
    expect(new Tutorial(0).station.at).toBeUndefined();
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
    expect(t.heading()).toMatch(/^TUTORIAL {2}\d+\/\d+ {2}\/ {2}PARKOUR$/);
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
