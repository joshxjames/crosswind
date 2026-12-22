import { describe, expect, it } from "vitest";
import { Combat, weapons } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { move, spawn, type Player } from "../../src/controller";
import { opportunity } from "../../src/stealth";
import { Keymap, defaults, roadmapLayout } from "../../src/bindings";
import {
  along,
  farthest,
  lying,
  promptText,
  specs,
  styleFor,
  victimMotion,
  witnessRate,
} from "../../src/takedown";
import { AgentDriver, PlayerDriver } from "../../src/characterMotion";
import { mission, Tracker, type Facts } from "../../src/missions";
import { clips } from "../../src/clips";
import { baseClip } from "../../src/animator";
import {
  blade,
  layHands,
  spotOn,
  spots,
  victimSolved,
} from "../../src/takedownPose";
import { recipes } from "../../src/sound";
import { index, makeRig, restPose, solve, type Vec } from "../../src/skeleton";
import { sample } from "../../src/animator";
import { box, solids } from "../../src/world";

// The training yard: the guard stands at (0, -9) facing -Z, paused; the
// player starts in the shrubs 1.75 m behind it.
function setup() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, true));
  const p: Player = { ...spawn(), z: -7.25 };
  const [guard, civilian, melee, archer, elite] = patrol.agents;
  // Keep the others out of the way unless a test brings them in.
  for (const [i, a] of [civilian, melee, archer, elite].entries())
    put(a, 40 + i * 6, 40, 0);
  const tick = (keys: string[] = [], yaw = Math.PI) => {
    const held = new Set(keys);
    move(p, patrol.takedowns.filter(held), yaw, false);
    c.step(p, held, yaw, 0, p);
  };
  const finish = (keys: string[] = []) => {
    for (let i = 0; i < 400 && patrol.takedowns.busy; i++) tick(keys);
  };
  return { c, patrol, p, guard, civilian, melee, archer, elite, tick, finish };
}
// Stand an agent somewhere, facing `yaw`, and keep it there.
function put(a: Patrol["agents"][number], x: number, z: number, yaw: number) {
  a.pos = { x, y: 0, z };
  a.points.splice(0, a.points.length, { ...a.pos }, { ...a.pos });
  a.yaw = yaw;
  Object.assign(a.target.body, { x, y: 0.91, z });
}
const arm = (c: Combat, name: string) => {
  const slot = weapons.findIndex((w) => w.name === name);
  c.bag[slot].owned = true;
  c.equip(slot);
  c.cooldown = 0;
};

describe("the takedown key", () => {
  // Gameplay sees the takedown token whatever key the player bound to it.
  for (const [name, bindings, code, shown] of [
    ["default", defaults(), "KeyJ", "J"],
    ["Roadmap", roadmapLayout(), "KeyF", "F"],
    ["rebound", { ...defaults(), takedown: "KeyT" }, "KeyT", "T"],
  ] as const)
    it("is pressed and named on the prompt in the " + name + " layout", () => {
      const { patrol, p, tick } = setup();
      const map = new Keymap({ ...bindings });
      const offer = opportunity(patrol, p, Math.PI)!;
      expect(promptText(map.label("takedown"), offer.label)).toBe(
        "[" + shown + "] Assassinate",
      );
      const pressed = map.tokens(code, false).map((h) => h.token);
      tick(pressed);
      expect(patrol.takedowns.busy).toBe(true);
    });
  it("is not taken by a key bound to something else", () => {
    const { patrol, tick } = setup();
    const map = new Keymap({ ...defaults(), takedown: "KeyT" });
    tick(map.tokens("KeyJ", false).map((h) => h.token));
    expect(patrol.takedowns.busy).toBe(false);
  });
  it("names the variants and a witness on the prompt", () => {
    expect(promptText("J", "Knock out (watched)")).toBe(
      "[J] Knock out (watched)",
    );
  });
});

describe("eligibility", () => {
  it("offers an assassination behind an unaware target in reach", () => {
    const { patrol, p } = setup();
    expect(opportunity(patrol, p, Math.PI)).toMatchObject({
      kind: "Rear",
      label: "Assassinate",
      watched: false,
    });
  });
  it("needs the player behind, facing the target, close enough", () => {
    const { patrol, p, guard } = setup();
    // The target faces the player.
    guard.yaw = 0;
    expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
    guard.yaw = Math.PI;
    // The player looks away.
    expect(opportunity(patrol, p, 0)).toBeUndefined();
    // Too far back.
    p.z = -9 + 2.4;
    expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
    // Off to the side, outside the cone behind it.
    Object.assign(p, { x: 1.4, z: -8.6 });
    expect(opportunity(patrol, p, -Math.PI / 2)).toBeUndefined();
  });
  it("needs a clear line to the target and room behind it", () => {
    const { patrol, p } = setup();
    const wall = box(0, 1, -8.1, 3, 2, 0.1, "#fff");
    solids.push(wall);
    try {
      expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
    } finally {
      solids.splice(solids.indexOf(wall), 1);
    }
  });
  it("is refused once the target is alert, engaged or the player sprints", () => {
    const { patrol, p, guard, c, tick } = setup();
    guard.alert = 0.85;
    expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
    guard.alert = 0;
    guard.enter("Pursue");
    expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
    tick(["KeyJ"]);
    expect(patrol.takedowns.busy).toBe(false);
    expect(c.feedback).toBe("No stealth opening");
    guard.enter("Idle");
    p.state = "Sprint";
    expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
  });
  it("offers townsfolk a knockout", () => {
    const { patrol, p, civilian, guard } = setup();
    put(guard, 30, 30, 0);
    put(civilian, 0, -9, Math.PI);
    expect(opportunity(patrol, p, Math.PI)).toMatchObject({
      a: civilian,
      label: "Knock out",
    });
  });
  it("says when someone else would see it", () => {
    const { patrol, p, melee } = setup();
    put(melee, 4, -9, -Math.PI / 2);
    expect(opportunity(patrol, p, Math.PI)).toMatchObject({
      watched: true,
      label: "Assassinate (watched)",
    });
  });
});

describe("the takedown", () => {
  it("closes in smoothly, takes hold and plays out", () => {
    const { c, patrol, p, guard, tick } = setup();
    arm(c, "Dagger");
    const spec = specs.dagger;
    tick(["KeyJ"]);
    const t = patrol.takedowns.active!;
    expect(t.style).toBe("dagger");
    let last = { x: p.x, z: p.z };
    let contact = -1,
      struck = -1;
    for (let i = 0; i < 300 && patrol.takedowns.busy; i++) {
      tick(["KeyW", "Space"]);
      // No pop: the player moves at most a short step a tick, and the
      // keys held do nothing.
      expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.12);
      last = { x: p.x, z: p.z };
      if (contact < 0 && t.tick > t.close) {
        contact = i;
        expect(Math.hypot(p.x - guard.pos.x, p.z - guard.pos.z)).toBeCloseTo(
          spec.gap,
          2,
        );
        expect(p.facing).toBeCloseTo(guard.yaw, 3);
      }
      if (struck < 0 && !guard.target.hp) struck = i;
    }
    expect(contact).toBeGreaterThan(0);
    expect(struck - contact).toBeCloseTo(spec.strike, -1);
    expect(patrol.takedowns.busy).toBe(false);
    expect(p.y).toBe(0);
    expect(c.feedback).toBe("Guard assassinated");
  });
  it("leaves the target dead on the ground, held still", () => {
    const { c, patrol, guard, tick, finish } = setup();
    tick(["KeyJ"]);
    finish();
    expect(guard.target.hp).toBe(0);
    expect(patrol.remaining).toBe(3);
    expect(lying(guard)).toBe(true);
    const clip = specs[patrol.takedowns.bodies[0].style].victim;
    expect(victimMotion(guard)).toEqual({ state: clip, speed: 0, step: 1 });
    expect(new AgentDriver().motion(1 / 60, guard).state).toBe(clip);
    expect(baseClip({ state: clip, speed: 0 })).toBe(clip);
    const at = { ...guard.pos };
    for (let i = 0; i < 120; i++) patrol.step(spawn(), 0);
    expect(guard.pos).toEqual(at);
    // The victim's clip ends lying flat.
    const s = solve(makeRig(), sample(clips[clip], 1, makeRig(), restPose()));
    expect(s.at[index.Hips][1]).toBeLessThan(0.3);
    expect(s.at[index.Head][1]).toBeLessThan(0.4);
    expect(c.events).toEqual([
      { type: "defeat", kind: "npc", role: "Guard" },
      { type: "takedown", method: "Rear" },
    ]);
  });
  it("steps back clear of the body even when taken from close by", () => {
    for (const weapon of ["Fists", "Dagger", "Sword"]) {
      const { c, patrol, p, guard, tick } = setup();
      arm(c, weapon);
      // Right up behind it, nearer than the hold stands.
      p.z = -9 + 0.6;
      tick(["KeyJ"]);
      const spec = patrol.takedowns.active!.spec;
      let most = 0;
      for (let i = 0; i < 400 && patrol.takedowns.busy; i++) {
        tick();
        most = Math.max(most, Math.hypot(p.x - guard.pos.x, p.z - guard.pos.z));
      }
      expect(most, weapon).toBeCloseTo(farthest(spec), 2);
      expect(most, weapon).toBeGreaterThan(0.75);
    }
  });
  it("keeps short of a wall behind the player", () => {
    const { patrol, p, guard, tick } = setup();
    p.z = -9 + 0.6;
    const wall = box(0, 1, -9 + 0.62 + 0.35 + 0.05, 3, 2, 0.1, "#fff");
    solids.push(wall);
    try {
      tick(["KeyJ"]);
      let most = 0;
      for (let i = 0; i < 400 && patrol.takedowns.busy; i++) {
        tick();
        most = Math.max(most, Math.hypot(p.x - guard.pos.x, p.z - guard.pos.z));
      }
      expect(most).toBeLessThan(0.7);
    } finally {
      solids.splice(solids.indexOf(wall), 1);
    }
  });
  it("plays its own clips for the player and the target", () => {
    const { c, patrol, p, guard, tick } = setup();
    arm(c, "Sword");
    tick(["KeyJ"]);
    const driver = new PlayerDriver();
    expect(driver.motion(1 / 60, p, c, 0).state).toMatch(/Walk|Sneak/);
    while (patrol.takedowns.active!.tick <= patrol.takedowns.active!.close)
      tick();
    expect(driver.motion(1 / 60, p, c, 0)).toMatchObject({ state: "tdSword" });
    expect(new AgentDriver().motion(1 / 60, guard).state).toBe("tdSwordVictim");
  });
  it("picks the move by weapon, and knocks townsfolk out", () => {
    expect(styleFor("Dagger", false, "Rear")).toBe("dagger");
    expect(styleFor("Sword", false, "Rear")).toBe("sword");
    expect(styleFor("Fists", false, "Ambush")).toBe("snap");
    expect(styleFor("Bow", false, "Rear")).toBe("snap");
    expect(styleFor("Sword", true, "Rear")).toBe("pommel");
    expect(styleFor("Dagger", true, "Rear")).toBe("pommel");
    expect(styleFor("Fists", true, "Rear")).toBe("sleeper");
    expect(styleFor("Bow", true, "Rear")).toBe("sleeper");
    expect(styleFor("Sword", false, "Aerial")).toBe("aerial");
    for (const s of Object.values(specs)) {
      expect(clips[s.player].seconds).toBeCloseTo(s.ticks / 60);
      expect(clips[s.victim].seconds).toBeCloseTo(s.ticks / 60);
      expect(s.strike).toBeLessThan(s.ticks);
      for (const [, name] of s.cues) expect(recipes[name], name).toBeDefined();
    }
  });
  it("slings the bow to free the hands", () => {
    const { c, patrol, tick, finish } = setup();
    arm(c, "Bow");
    // Drawn before it, it comes back to hand after (a holstered bow stays
    // slung).
    c.unsheathe();
    for (let i = 0; i < 30; i++) tick();
    tick(["KeyJ"]);
    expect(patrol.takedowns.active?.style).toBe("snap");
    expect(c.sling.onBack).toBe(true);
    finish();
    // Back in hand once it is over.
    for (let i = 0; i < 60; i++) tick();
    expect(c.sling.ready).toBe(true);
  });
  it("knocks a townsperson out without counting a takedown", () => {
    const { c, patrol, p, civilian, guard, tick } = setup();
    put(guard, 30, 30, 0);
    put(civilian, 0, -9, Math.PI);
    arm(c, "Sword");
    tick(["KeyJ"]);
    expect(patrol.takedowns.active?.style).toBe("pommel");
    const events: string[] = [];
    for (let i = 0; i < 300 && patrol.takedowns.busy; i++) {
      tick();
      events.push(...c.events.splice(0).map((e) => e.type));
    }
    expect(civilian.target.hp).toBe(0);
    expect(events).toEqual(["defeat"]);
    expect(c.notes).toContain("Townsperson knocked out");
    expect(lying(civilian)).toBe(true);
    void p;
  });
  it("drops from above onto a target below", () => {
    const { patrol, p, guard, tick, finish } = setup();
    Object.assign(p, { grounded: false, y: 2, z: -8.4, vy: -3 });
    expect(opportunity(patrol, p, Math.PI)?.kind).toBe("Aerial");
    tick(["KeyJ"]);
    expect(patrol.takedowns.active?.style).toBe("aerial");
    finish();
    expect(guard.target.hp).toBe(0);
    expect(p.y).toBe(0);
    expect(p.grounded).toBe(true);
  });
  it("sounds low: a grab, the blow and the body", () => {
    const { c, tick, finish } = setup();
    arm(c, "Dagger");
    const heard: string[] = [];
    tick(["KeyJ"]);
    for (let i = 0; i < 300; i++) {
      tick();
      heard.push(...c.cues.splice(0).map((q) => q.name));
    }
    finish();
    expect(heard).toEqual(
      expect.arrayContaining(["td.grab", "td.muffle", "td.stab", "td.body"]),
    );
    for (const n of ["td.grab", "td.stab", "td.body"])
      expect(recipes[n].reach).toBeLessThanOrEqual(20);
  });
});

describe("alerts", () => {
  it("goes unnoticed when nobody can see it", () => {
    const { patrol, melee, archer, tick, finish } = setup();
    put(melee, 6, -9, Math.PI / 2);
    tick(["KeyJ"]);
    finish();
    for (let i = 0; i < 60; i++) tick();
    expect(melee.group).toBe("Routine");
    expect(archer.group).toBe("Routine");
    expect(patrol.takedowns.active).toBeUndefined();
  });
  it("is seen by a guard watching close by, who gives chase", () => {
    const { c, melee, tick, finish } = setup();
    put(melee, 4, -9, -Math.PI / 2);
    // Crouched in the shrubs, the player is hidden; the act is not.
    for (let i = 0; i < 6; i++) tick(["KeyC"]);
    tick(["KeyC", "KeyJ"]);
    finish(["KeyC"]);
    expect(melee.group).toBe("Engaged");
    expect(c.notes).toContain("Melee saw the takedown");
  });
  it("only draws a look from far off on their rounds", () => {
    const { patrol, melee, tick } = setup();
    const view = 16 * witnessRate.reach;
    put(melee, view + 0.5, -9, -Math.PI / 2);
    for (let i = 0; i < 6; i++) tick(["KeyC"]);
    tick(["KeyC", "KeyJ"]);
    for (let i = 0; i < 400 && patrol.takedowns.busy; i++) tick(["KeyC"]);
    expect(melee.group).not.toBe("Engaged");
  });
  it("has a body found later, and the finder looks into it", () => {
    const { c, patrol, melee, tick, finish } = setup();
    for (let i = 0; i < 6; i++) tick(["KeyC"]);
    tick(["KeyC", "KeyJ"]);
    finish(["KeyC"]);
    // A guard comes by facing the body; the player keeps low in the shrubs.
    put(melee, 5, -9, -Math.PI / 2);
    for (let i = 0; i < 30; i++) tick(["KeyC"]);
    expect(patrol.takedowns.bodies[0].found.has(melee)).toBe(true);
    expect(melee.group).toBe("Alert");
    expect(c.notes).toContain("Melee found a body");
  });
  it("is broken off when someone else lands a blow", () => {
    const { patrol, p, guard, tick } = setup();
    tick(["KeyJ"]);
    tick();
    p.health -= 14;
    tick();
    expect(patrol.takedowns.busy).toBe(false);
    expect(guard.target.hp).toBe(100);
    expect(guard.group).toBe("Engaged");
    expect(victimMotion(guard)).toBeUndefined();
  });
  it("is heard only right beside it", () => {
    const { patrol, melee, archer, tick } = setup();
    // Close by, facing away: hears the struggle and turns to look. A few
    // metres further off, facing away too: hears nothing.
    put(melee, 1.2, -10.2, Math.PI);
    put(archer, 5, -10, Math.PI / 2);
    tick(["KeyJ"]);
    const states = new Set<string>();
    for (let i = 0; i < 300 && patrol.takedowns.busy; i++) {
      tick();
      states.add(melee.state);
      expect(archer.group).toBe("Routine");
    }
    expect([...states]).toEqual(
      expect.arrayContaining([expect.stringMatching(/Investigate|Pursue/)]),
    );
  });
  it("counts for mission objectives as a takedown and a defeat", () => {
    const { c, tick } = setup();
    const t = new Tracker(mission("district-sweep")!);
    const facts = {
      x: 0,
      y: 0,
      z: 0,
      grounded: true,
      state: "Idle",
      built: false,
      detected: false,
      civilianHurt: false,
    } as unknown as Facts;
    tick(["KeyJ"]);
    for (let i = 0; i < 300; i++) {
      tick();
      t.update(facts, c.events.splice(0));
    }
    expect(t.progress[0]).toBe(1);
    expect(t.done(1)).toBe(true);
  });
});

describe("hands on the target", () => {
  const rig = makeRig();
  const at = (style: keyof typeof specs, step: number, vh = 1.81) => {
    const spec = specs[style],
      v = victimSolved(spec.victim, step, makeRig(vh)),
      pose = sample(clips[spec.player], step, rig, restPose()),
      // Where the player stands behind the target at this point.
      gap = spec.gap + along(spec.path, step);
    const place = (w: Vec): Vec => [w[0], w[1], w[2] + gap];
    layHands(rig, pose, style, step, v, place);
    return { v, s: solve(rig, pose), pose, place, gap };
  };
  const dist = (a: Vec, b: Vec) =>
    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  it("covers the mouth and puts the dagger in the neck", () => {
    for (const vh of [1.68, 1.81, 1.96]) {
      const { v, s, place, pose } = at("dagger", 0.34, vh);
      expect(
        dist(s.at[index.LeftHand], place(spotOn(v, spots.mouth))),
        "height " + vh,
        // The tallest are only just in reach.
      ).toBeLessThan(vh > 1.9 ? 0.07 : 0.03);
      // The blade runs into the neck.
      const b = blade(rig, pose),
        neck = place(v.at[index.Neck]);
      const tip: Vec = [
        b.grip[0] + b.along[0] * 0.22,
        b.grip[1] + b.along[1] * 0.22,
        b.grip[2] + b.along[2] * 0.22,
      ];
      expect(dist(tip, neck)).toBeLessThan(0.08);
    }
  });
  it("takes the chin and the head for the snap, from a step behind", () => {
    for (const vh of [1.76, 1.81, 1.96]) {
      const { v, s, place } = at("snap", 0.3, vh);
      expect(
        dist(s.at[index.RightHand], place(spotOn(v, spots.chin))),
        "height " + vh,
      ).toBeLessThan(0.03);
      expect(
        dist(s.at[index.LeftHand], place(spotOn(v, spots.crown))),
      ).toBeLessThan(0.03);
      // The chest stays well back of the target's head.
      expect(place(v.at[index.Head])[2] - s.at[index.Chest][2]).toBeGreaterThan(
        0.3,
      );
    }
  });
  it("locks the forearm under the chin for the sleeper", () => {
    const { v, s, place } = at("sleeper", 0.3, 1.68);
    expect(
      dist(s.at[index.RightHand], place(spotOn(v, spots.sleeperNeck))),
    ).toBeLessThan(0.03);
    expect(
      dist(s.at[index.LeftHand], place(spotOn(v, spots.sleeperBehindHead))),
    ).toBeLessThan(0.03);
    // The elbow is out at the side of the throat, the forearm across it.
    const neck = place(v.at[index.Neck]);
    expect(s.at[index.RightLowerArm][0] - neck[0]).toBeGreaterThan(0.08);
    expect(s.at[index.RightHand][0] - neck[0]).toBeLessThan(0);
  });
  it("runs the sword through the body and keeps it out of it otherwise", () => {
    const run = at("sword", 0.4),
      b = blade(rig, run.pose),
      chest = run.place(run.v.at[index.Chest]);
    // The chest is close to the line of the blade, ahead of the grip.
    const to: Vec = [
      chest[0] - b.grip[0],
      chest[1] - b.grip[1],
      chest[2] - b.grip[2],
    ];
    const ahead = to[0] * b.along[0] + to[1] * b.along[1] + to[2] * b.along[2];
    expect(ahead).toBeGreaterThan(0.2);
    expect(ahead).toBeLessThan(0.7);
    expect(
      Math.hypot(...to.map((x, i) => x - b.along[i] * ahead)),
    ).toBeLessThan(0.12);
    // Before the thrust the point is turned away from the target.
    const ready = at("sword", 0.06),
      rb = blade(rig, ready.pose);
    expect(rb.along[2]).toBeLessThan(0);
  });
  it("brings the pommel, not the edge, to the back of the head", () => {
    const { v, pose, place } = at("pommel", 0.38, 1.68),
      b = blade(rig, pose),
      head = place(v.at[index.Head]);
    const to = [head[0] - b.grip[0], head[1] - b.grip[1], head[2] - b.grip[2]];
    // The blade points away from the head it is striking.
    expect(
      to[0] * b.along[0] + to[1] * b.along[1] + to[2] * b.along[2],
    ).toBeLessThan(0);
    // The hand stays a hilt's length off, behind a hat's brim.
    expect(Math.hypot(...to)).toBeLessThan(0.32);
  });
});
