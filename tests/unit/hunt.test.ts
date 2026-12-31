import { beforeAll, describe, expect, it } from "vitest";
import { resting, type Tribe, type WildLand } from "../../src/animals";
import { fullDraw } from "../../src/archery";
import { challenges, isChallenge, type Challenge } from "../../src/challenges";
import { ChallengeWorld, gate } from "../../src/challengeWorld";
import { Combat } from "../../src/combat";
import { spawn, type Player } from "../../src/controller";
import { installCity } from "../../src/district";
import { bodyOf, Hunt, huntTuning, yields } from "../../src/hunt";
import { huntChallenges } from "../../src/huntChallenges";
import { bowSlot, capOf, ids, spoils } from "../../src/inventory";
import { Tracker, type Facts } from "../../src/missions";
import { fresh, hunted, huntXp } from "../../src/progression";
import { blank, parse } from "../../src/save";
import { buy, offerOf, refusal, sell, shop } from "../../src/shops";
import { recipes } from "../../src/sound";
import { trunkAt } from "../../src/nature";
import { groundAt } from "../../src/terrain";
import { wildLand } from "../../src/wild";

beforeAll(() => installCity());
// A level field, high over the moor, for arrows to fly over.
const field = { x: 0, y: 300, z: 420 };
const plain = (over: Partial<WildLand> = {}): WildLand => ({
  ground: () => field.y,
  open: () => true,
  forest: () => 0,
  growth: () => 0,
  site: () => undefined,
  wind: () => ({ x: 0, z: 0 }),
  ...over,
});
function out(tribe: Tribe, off = 25, over: Partial<WildLand> = {}, seed = 3) {
  const c = new Combat(),
    p = spawn(),
    h = new Hunt(plain(over), () => false, seed);
  c.hunt = h;
  Object.assign(p, { x: field.x, y: field.y, z: field.z, grounded: true });
  const g = h.wild.settle(tribe, { x: field.x, z: field.z + off, radius: 5 });
  // One alone, side on, unless more are wanted.
  g.members.splice(1);
  const m = g.members[0];
  Object.assign(m.pos, { x: field.x, y: field.y, z: field.z + off });
  Object.assign(m, { yaw: Math.PI / 2, heading: Math.PI / 2, doing: "look" });
  m.time = 1e6;
  return { c, p, h, g, m };
}
const run = (s: { c: Combat; p: Player; h: Hunt }, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) s.h.step(s.p, s.c);
};
const part = (s: ReturnType<typeof out>, zone: string) =>
  bodyOf(s.m, s.h.land).find((q) => q.zone === zone)!;

describe("an arrow at an animal", () => {
  it("behind the shoulder, brings it down where it stands", () => {
    for (const tribe of ["deer", "boar", "fox", "rabbit"] as const) {
      const s = out(tribe),
        heart = part(s, "heart").a;
      const from = { x: heart.x, y: heart.y, z: heart.z - 20 };
      const hit = s.h.meets(from, { x: 0, y: 0, z: 1 }, 40)!;
      expect(hit.m, tribe).toBe(s.m);
      expect(["heart", "head"], tribe).toContain(hit.zone);
      expect(s.h.hit(s.c, s.m, 88, "arrow", hit.zone, from), tribe).toBe(true);
      expect(s.m.doing).toBe("down");
      expect(s.h.tales.get(s.m)!.clean).toBe(true);
    }
  });
  it("goes over, under and past what it does not touch", () => {
    const s = out("deer"),
      heart = part(s, "heart").a,
      at = (x: number, y: number) =>
        s.h.meets(
          { x: heart.x + x, y: heart.y + y, z: heart.z - 20 },
          { x: 0, y: 0, z: 1 },
          40,
        );
    expect(at(0, 1.4)).toBeUndefined();
    expect(at(3, 0)).toBeUndefined();
    // Short of it.
    expect(
      s.h.meets({ ...heart, z: heart.z - 20 }, { x: 0, y: 0, z: 1 }, 15),
    ).toBeUndefined();
    // Well back along the body it is not a clean shot.
    expect(at(-0.75, 0.08)?.zone).toBe("haunch");
  });
  it("shot for real from a full draw, lands where the pin says", () => {
    for (const off of [20, 30, 40]) {
      const s = out("deer", off),
        { c, p, h, m } = s;
      h.calm = true;
      const bow = c.bag[bowSlot];
      Object.assign(bow, { owned: true, loaded: 1 });
      c.equip(bowSlot);
      c.unsheathe();
      c.draw = fullDraw;
      const heart = part(s, "heart").a,
        // Behind the shoulder and well to one side, as the camera is.
        eye = { x: p.x + 0.75, y: p.y + 1.9, z: p.z - 2.4 },
        pin = h.pins(fullDraw).find((q) => q.d === off)!,
        level = Math.atan2(eye.y - heart.y, heart.z - eye.z),
        yaw = Math.atan2(heart.x - eye.x, heart.z - eye.z);
      c.attack(p, yaw, level - pin.angle, eye, false);
      for (let i = 0; i < 120 && c.arrows.length; i++) c.projectiles(p);
      expect(h.tales.get(m)?.arrows, off + " m").toBe(1);
      expect(m.doing, off + " m").toBe("down");
    }
  });
  it("anywhere else, sets it running till it tires, with tracks to it", () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = out("deer", 25, {}, seed),
        { c, p, h, m } = s;
      expect(h.hit(c, m, 60, "arrow", "haunch", p)).toBe(false);
      expect(m.doing).toBe("flee");
      const from = { ...m.pos };
      run(s, 40);
      expect(m.doing).toBe("down");
      const far = Math.hypot(m.pos.x - from.x, m.pos.z - from.z);
      expect(far).toBeGreaterThan(20);
      expect(far).toBeLessThan(190);
      expect(h.tales.get(m)!.clean).toBe(false);
      // Each track is within sight of the next, all the way.
      const trail = h.signs.filter((q) => q.hurt);
      expect(trail.length).toBeGreaterThan(8);
      let at: { x: number; z: number } = from;
      for (const q of trail) {
        expect(Math.hypot(q.x - at.x, q.z - at.z)).toBeLessThan(3.5);
        at = q;
      }
      expect(Math.hypot(m.pos.x - at.x, m.pos.z - at.z)).toBeLessThan(3.5);
      expect(c.notes.join()).toMatch(/is down/);
    }
  });
  it("leaves the rest of the herd running, and it by itself", () => {
    const { c, p, h, g, m } = out("deer");
    h.wild.settle("deer", { x: field.x, z: field.z + 25, radius: 5 });
    const herd = h.wild.groups[1];
    g.members.push(...herd.members.splice(0));
    h.hit(c, m, 60, "arrow", "ribs", p);
    expect(g.members).not.toContain(m);
    expect(h.wild.groupOf(m)!.stray).toBe(true);
    for (const o of g.members) expect(o.doing).toBe("flee");
  });
  it("in the turf close by sends them off, and further off only alarms", () => {
    const near = out("deer");
    near.h.thud({ ...near.m.pos, x: near.m.pos.x + 4 });
    expect(near.m.doing).toBe("flee");
    const far = out("deer");
    far.h.thud({ ...far.m.pos, x: far.m.pos.x + 14 });
    expect(far.m.doing).toBe("alert");
  });
});

describe("stalking", () => {
  // How near a herd lets somebody creeping come, from the south.
  const nearest = (over: Partial<WildLand>, tribe: Tribe = "deer") => {
    const s = out(tribe, 45, over);
    Object.assign(s.m, { doing: "feed", yaw: Math.PI / 2 });
    s.p.height = 1.2;
    s.p.vz = 1.5;
    for (let i = 0; i < 60 * 40; i++) {
      s.p.z += 1.5 / 60;
      s.h.step(s.p, s.c);
      if (s.m.doing === "flee")
        return Math.hypot(s.m.pos.x - s.p.x, s.m.pos.z - s.p.z);
    }
    return 0;
  };
  it("depends on the wind, most of all for the ones with a nose", () => {
    const into = { wind: () => ({ x: 0, z: -1 }) },
      behind = { wind: () => ({ x: 0, z: 1 }) };
    for (const tribe of ["deer", "boar"] as const)
      expect(nearest(behind, tribe)).toBeGreaterThan(
        nearest(into, tribe) * 1.5,
      );
    // Well within the bow's reach, with the wind right.
    expect(nearest(into)).toBeLessThan(18);
  });
  it("goes better in long grass", () => {
    expect(nearest({ growth: () => 0.6 })).toBeLessThan(nearest({}) * 0.85);
  });
  it("tells the hunter the wind, the noise, the animal and the tracks", () => {
    const s = out("deer", 25, { wind: () => ({ x: 0, z: -1 }) });
    s.p.height = 1.2;
    run(s, 0.2);
    const eye = { x: s.p.x, y: s.p.y + 1.4, z: s.p.z },
      said = s.h.panel(s.p, s.c, eye, 0, 0.02);
    expect(said).toMatch(/Wind ↓ {2}in your face/);
    expect(said).toMatch(/Stag, 25 m/);
    // Not standing about with nothing in hand.
    s.p.height = 1.8;
    expect(s.h.panel(s.p, s.c, eye, 0, 0)).toBe("");
    // Tracks led in to the herd before it was ever seen.
    expect(s.h.signs.length).toBeGreaterThan(20);
    const t = s.h.signs.at(-1)!,
      read = s.h.reading({ x: t.x, y: t.y, z: t.z })!;
    expect(read.text).toMatch(/^Deer tracks, /);
  });
});

describe("a boar", () => {
  const charge = (off = 14) => {
    const s = out("boar", off);
    run(s, 0.05);
    s.m.size = 1;
    s.h.hit(s.c, s.m, 60, "arrow", "ribs", s.p);
    return s;
  };
  it("that is hurt comes for whoever did it", () => {
    const s = charge();
    expect(s.m.doing).toBe("charge");
    run(s, 4);
    expect(s.p.health).toBe(100 - huntTuning.butt.damage);
    expect(s.m.doing).not.toBe("charge");
  });
  it("goes by somebody who rolls or steps out of its way", () => {
    const rolled = charge();
    rolled.p.state = "Roll";
    run(rolled, 4);
    expect(rolled.p.health).toBe(100);
    const stepped = charge();
    for (let i = 0; i < 240; i++) {
      const { m, p } = stepped;
      if (
        m.doing === "charge" &&
        Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 4.4 &&
        p.x < 2.4
      )
        p.x += 6 / 60;
      stepped.h.step(p, stepped.c);
    }
    expect(stepped.p.health).toBe(100);
  });
  it("lets be, never does", () => {
    const s = out("boar", 14);
    s.p.vz = 3;
    for (let i = 0; i < 60 * 20; i++) {
      s.p.z += 3 / 60;
      s.h.step(s.p, s.c);
      expect(s.m.doing).not.toBe("charge");
    }
    expect(s.p.health).toBe(100);
  });
  it("cannot follow somebody up on a rock", () => {
    const s = charge();
    s.p.y += 2;
    run(s, 8);
    expect(s.p.health).toBe(100);
  });
});

describe("what it comes to", () => {
  it("is taken with the collect key, arrows and all", () => {
    const s = out("deer", 1.2),
      { c, p, h, m } = s;
    c.unsheathe();
    h.calm = true;
    h.hit(c, m, 88, "arrow", "heart", p);
    c.events.length = 0;
    const had = c.pack.count(ids.arrows);
    expect(h.prompt(p, c)).toBe("G  Take the stag");
    const eye = { x: p.x, y: p.y + 1.6, z: p.z - 2 };
    c.step(p, new Set(["KeyG"]), 0, 0, eye);
    expect(c.pluck?.quarry).toBe(m);
    for (let i = 0; i < 90; i++) c.step(p, new Set(), 0, 0, eye);
    expect(c.pluck).toBeUndefined();
    expect(h.wild.list).not.toContain(m);
    expect(c.pack.count(ids.game)).toBe(4);
    expect(c.pack.count(ids.pelt)).toBe(1);
    expect(c.pack.count(ids.antlers)).toBe(1);
    expect(c.pack.count(ids.arrows)).toBe(had + 1);
    expect(c.events).toContainEqual({
      type: "hunt",
      tribe: "deer",
      kind: "stag",
      clean: true,
    });
  });
  it("is left lying when there is no room for any of it", () => {
    const s = out("rabbit", 1.2);
    s.c.pack.give(ids.game, capOf(ids.game));
    s.h.hit(s.c, s.m, 88, "arrow", "heart", s.p);
    expect(s.h.canTake(s.p, s.c)).toBeUndefined();
    expect(s.h.prompt(s.p, s.c)).toMatch(/12 cuts of game/);
    s.c.pack.spend(ids.game, 1);
    expect(s.h.canTake(s.p, s.c)).toBe(s.m);
  });
  it("is worth most when it was cleanly done", () => {
    const worth = (list: { id: number; qty: number }[]) =>
      list.reduce(
        (n, s) =>
          n +
          s.qty *
            [...shop("tavern")!.buys!, ...shop("fletcher")!.buys!].find(
              (o) => o.id === s.id,
            )!.price,
        0,
      );
    for (const kind of ["hind", "stag", "boar", "fox"] as const) {
      expect(worth(yields(kind, 1, true))).toBeGreaterThan(
        worth(yields(kind, 1, false)),
      );
      // About a city errand's pay at the most.
      expect(worth(yields(kind, 1, true))).toBeLessThan(60);
    }
    expect(worth(yields("hind", 0.68, true))).toBeLessThan(5);
  });
  it("sells on Shop Row, for more to the well thought of, or is cooked", () => {
    const { pack } = new Combat(),
      p = spawn(),
      [pelt] = shop("fletcher")!.buys!.filter((o) => o.id === ids.pelt);
    expect(sell(pelt, pack).ok).toBe(false);
    pack.give(ids.pelt, 1);
    const had = pack.count(ids.silver);
    expect(sell(pelt, pack).ok).toBe(true);
    expect(pack.count(ids.silver)).toBe(had + pelt.price);
    expect(offerOf(pelt, 0.8)).toBeGreaterThan(offerOf(pelt, 1.5));
    const roast = shop("tavern")!.wares.find((w) => w.takes)!;
    p.health = 20;
    expect(refusal(roast, pack, p)).toBe("Needs 1 game");
    pack.give(ids.game, 2);
    const purse = pack.count(ids.silver);
    expect(buy(roast, pack, p).ok).toBe(true);
    expect(p.health).toBe(80);
    expect(pack.count(ids.game)).toBe(1);
    expect(pack.count(ids.silver)).toBe(purse);
  });
  it("leaves the place quiet for a while, and then they come back", () => {
    const home = { x: field.x, z: field.z + 60, radius: 5 },
      s = out("deer", 60, { site: (kind) => (kind === "deer" ? home : undefined) });
    s.h.wild.populate(0.25);
    s.h.calm = true;
    s.h.hit(s.c, s.m, 88, "arrow", "heart", s.p);
    s.h.wild.remove(s.m);
    run(s, 60);
    expect(s.h.wild.groups).toHaveLength(0);
    run(s, resting.seconds - 50);
    expect(s.h.wild.groups.map((g) => g.tribe)).toEqual(["deer"]);
  });
  it("counts the first clean one of each kind for more", () => {
    const p = fresh();
    expect(hunted(p, "stag", false)).toBeUndefined();
    expect(hunted(p, "stag", true)!.xp).toBe(huntXp);
    expect(hunted(p, "stag", true)).toBeUndefined();
    expect(p.hunted).toEqual({ stag: { taken: 3, clean: 2 } });
  });
  it("every cry they make can be heard", () => {
    for (const n of ["bark", "grunt", "squeal", "yap", "thump", "fall"])
      expect(recipes["beast." + n], n).toBeDefined();
  });
});

describe("kept between sessions", () => {
  it("with what is unsold, and none in a save from before", () => {
    const save = blank();
    expect(parse(JSON.parse(JSON.stringify(save))).save!.profile).toEqual(
      save.profile,
    );
    save.profile.spoils = [3, 1, 2, 1];
    save.profile.hunted = { boar: { taken: 2, clean: 1 } };
    const back = parse(JSON.parse(JSON.stringify(save))).save!.profile;
    expect(back.spoils).toEqual([3, 1, 2, 1]);
    expect(back.hunted).toEqual({ boar: { taken: 2, clean: 1 } });
    // More than can be carried is cut back, not taken for damage.
    save.profile.spoils = [99, 1];
    expect(
      parse(JSON.parse(JSON.stringify(save))).save!.profile.spoils,
    ).toEqual([capOf(ids.game), 1, 0, 0]);
  });
  it("and carried over a death or a new day", () => {
    const profile = fresh(),
      deeds = new ChallengeWorld({
        profile: () => profile,
        commit() {},
        notify() {},
      });
    const first = new Combat();
    deeds.sync(first);
    first.pack.give(ids.pelt, 2);
    deeds.sync(first);
    const second = new Combat();
    deeds.sync(second);
    expect(second.pack.count(ids.pelt)).toBe(2);
    second.pack.spend(ids.pelt, 2);
    deeds.sync(second);
    expect(profile.spoils).toEqual(spoils.map(() => 0));
  });
});

describe("a hunter's errands", () => {
  const facts = (over: Partial<Facts>): Facts => ({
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
  const by = (id: string) => huntChallenges.find((c) => c.id === id)!;
  it("are the city's, with givers in the open, and open the gate no sooner", () => {
    for (const c of huntChallenges) {
      expect(isChallenge(c)).toBe(true);
      expect(challenges.map((q) => q.id)).not.toContain(c.id);
      expect(c.town).toBeUndefined();
    }
    const p = fresh();
    for (const c of huntChallenges) p.missions[c.id] = { runs: 1, best: 1 };
    expect(gate(p).open).toBe(false);
    expect(gate(p).side).toBe(3);
  });
  it("for the pot: what is in the pack counts, and is handed over", () => {
    const c = by("h-pot"),
      t = new Tracker(c),
      held = { n: 1 };
    const f = (over: Partial<Facts> = {}) =>
      facts({ held: () => held.n, ...over });
    t.update(f());
    expect(t.progress[0]).toBe(1);
    held.n = 3;
    t.update(f());
    expect(t.done(0)).toBe(true);
    const at = c.giver;
    // Sold on the way there: nothing to hand over.
    held.n = 2;
    t.update(f({ x: at.x, z: at.z, pressed: true }));
    expect(t.status).toBe("active");
    held.n = 3;
    t.update(f({ x: at.x, z: at.z, pressed: true }));
    expect(t.status).toBe("complete");
    // It leaves the pack.
    const combat = new Combat(),
      deeds = new ChallengeWorld({
        profile: fresh,
        commit() {},
        notify() {},
      });
    combat.pack.give(ids.game, 5);
    deeds.step(spawn(), combat, undefined);
    deeds.handOver((c as Challenge).objectives[1]);
    expect(combat.pack.count(ids.game)).toBe(2);
  });
  it("the boar: only a boar will do", () => {
    const t = new Tracker(by("h-boar"));
    t.update(facts({}), [
      { type: "hunt", tribe: "deer", kind: "hind", clean: true },
    ]);
    expect(t.done(0)).toBe(false);
    t.update(facts({}), [
      { type: "hunt", tribe: "boar", kind: "boar", clean: false },
    ]);
    expect(t.done(0)).toBe(true);
  });
});

describe("out in the real country", () => {
  it("a tree in the way takes the arrow", () => {
    let t: ReturnType<typeof trunkAt>;
    for (let x = -300; x < 300 && !t; x += 0.7) t = trunkAt(x, 330, 0.2);
    const y = groundAt(t!.x, t!.z - 12) + 1.5,
      { c } = out("deer");
    c.hunt = undefined;
    const loose = (x: number) => {
      c.arrows = [];
      c.stuck.list.length = 0;
      c.arrows.push({
        origin: { x, y: Math.max(y, t!.y + 1.5), z: t!.z - 4 },
        velocity: { x: 0, y: 1, z: 45 },
        damage: 55,
        remaining: 6,
      });
      for (let i = 0; i < 6; i++) c.projectiles();
      return c.stuck.list.map((s) => c.stuck.place(s).at);
    };
    const [at] = loose(t!.x);
    expect(Math.hypot(at.x - t!.x, at.z - t!.z)).toBeLessThan(t!.r + 0.01);
    expect(at.z).toBeLessThan(t!.z);
    expect(loose(t!.x + t!.r + 0.1)).toEqual([]);
  });
  it("there are always some of each kind to be found, on any preset", () => {
    const h = new Hunt(wildLand(), () => false, 5),
      c = new Combat(),
      kinds = new Set<Tribe>();
    h.populate(0.25);
    for (const [x, z] of [
      [60, 334],
      [112, 362],
      [200, 420],
    ]) {
      const p = { ...spawn(), x, z, y: groundAt(x, z) };
      for (let i = 0; i < 60 * 25; i++) h.step(p, c);
      for (const g of h.wild.groups) kinds.add(g.tribe);
      for (const s of h.signs)
        expect(s.y).toBeCloseTo(h.land.ground(s.x, s.z), 0);
    }
    expect([...kinds].sort()).toEqual(["boar", "deer", "fox", "rabbit"]);
  });
});
