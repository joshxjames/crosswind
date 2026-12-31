import { afterAll, beforeAll, expect, it } from "vitest";
import { Combat } from "../../src/combat";
import { capture, restore } from "../../src/checkpoint";
import { clearAt, spawn, type Player } from "../../src/controller";
import { clear, top, type Challenge } from "../../src/challenges";
import { allChallenges, ChallengeWorld, gate } from "../../src/challengeWorld";
import { installCity, districtSpawn } from "../../src/district";
import { dressing, pieceRect } from "../../src/dressing";
import { cartShape, footing, saddleOf } from "../../src/horses";
import { installInteriors } from "../../src/interiors";
import { ids, installSites } from "../../src/inventory";
import { leewardChallenges } from "../../src/leewardChallenges";
import { leewardMark, leewardSolids, leewardSpawn } from "../../src/leeward";
import { Tracker } from "../../src/missions";
import { Places } from "../../src/place";
import { installPool } from "../../src/pool";
import { award, fresh, type Profile } from "../../src/progression";
import { installProps } from "../../src/props";
import { crosswind, leeward, outOf, play } from "../../src/realm";
import { installRides } from "../../src/rides";
import { blank, parse } from "../../src/save";
import { groundAt } from "../../src/terrain";
import {
  lineOf,
  pointOn,
  roadTuning,
  stations,
} from "../../src/travellers";
import { counter, Entry, register, wardenTuning } from "../../src/wardens";
import { solids } from "../../src/world";

// The next city and the way there (src/place.ts, src/travellers.ts,
// src/wardens.ts, src/leewardChallenges.ts).
const before = solids.length;
let combat: Combat, places: Places, city: typeof solids;
const eye = (p: Player) => ({ x: p.x, y: p.y + 1.6, z: p.z });
beforeAll(() => {
  installSites();
  installInteriors();
  installRides();
  installProps();
  installPool();
  installCity();
  city = solids.slice();
  combat = new Combat();
  combat.conditions.hour = 11;
  places = new Places(combat).begin();
});
afterAll(() => {
  places.home();
  solids.splice(before);
});
const stand = (x: number, z: number) => {
  const p = Object.assign(spawn(), { x, z, grounded: true }) as Player;
  p.y = groundAt(x, z);
  return p;
};
const tick = (p: Player, n = 1) => {
  for (let i = 0; i < n; i++) {
    combat.horses!.step(p, new Set(), 0, false, false);
    combat.step(p, new Set(), 0, 0, eye(p));
    places.step(p);
  }
};
const others = () => places.travellers.agents;

it("has a clear road from one market to the other, both ways", () => {
  const use = (boxes: typeof solids) => {
    solids.length = 0;
    for (const b of boxes) solids.push(b);
  };
  try {
    for (const boxes of [city, leewardSolids]) {
      use(boxes);
      for (const way of [1, -1] as const)
        for (const side of [roadTuning.walk, roadTuning.ride]) {
          const line = lineOf(way, side);
          expect(line.length).toBeGreaterThan(700);
          for (let d = 0; d < line.length; d += 0.5) {
            const q = pointOn(line, d);
            if (q.z > 440 !== (boxes === leewardSolids)) continue;
            const y = groundAt(q.x, q.z),
              name = way + " at " + q.x.toFixed(1) + "," + q.z.toFixed(1);
            expect(clearAt({ x: q.x, y: y + 0.05, z: q.z }), name).toBe(true);
            if (side === roadTuning.ride)
              expect(footing(q.x, q.z, q.yaw, y + 0.1), name).toBeDefined();
          }
        }
    }
  } finally {
    use(city);
  }
});
it("keeps horses and a cart by the gates of both cities, free to take", () => {
  const kept = combat.horses!.list.filter((h) => h.post);
  expect(kept).toHaveLength(stations.length * 4);
  for (const s of stations) {
    expect(s.stalls.filter((q) => q.cart)).toHaveLength(1);
    for (const q of s.stalls) {
      expect(
        Math.min(outOf(crosswind, q.x, q.z), outOf(leeward, q.x, q.z)),
      ).toBeGreaterThan(8);
      const y = groundAt(q.x, q.z);
      expect(footing(q.x, q.z, q.yaw, y + 0.1), s.name).toBeDefined();
    }
  }
  const cart = kept.find((h) => h.cart)!,
    at = saddleOf(cart),
    p = stand(
      at.x + Math.cos(at.yaw) * 1.6,
      at.z - Math.sin(at.yaw) * 1.6,
    );
  expect(
    combat.horses!.prompt(p, Math.atan2(at.x - p.x, at.z - p.z)),
  ).toContain("drive the cart");
});
it("drives a cart that follows round behind its horse", () => {
  const horses = combat.horses!,
    cart = horses.list.find((h) => h.cart && h.post)!,
    at = saddleOf(cart),
    p = stand(at.x + Math.cos(at.yaw) * 1.6, at.z - Math.sin(at.yaw) * 1.6),
    aim = Math.atan2(at.x - p.x, at.z - p.z);
  horses.step(p, new Set(), aim, false, true);
  for (let i = 0; i < 120; i++) horses.step(p, new Set(), aim, false, false);
  expect(horses.mounted).toBe(true);
  // Up on the bench.
  const bench = cart.cart!.seat;
  expect(Math.hypot(p.x - bench.x, p.z - bench.z)).toBeCloseTo(0, 1);
  const from = cart.travelled,
    out = cart.yaw;
  for (let i = 0; i < 300; i++) {
    // Away from the rail, then weaving about.
    const yaw = out + Math.sin(i / 40) * 0.6;
    horses.step(p, new Set(["KeyW"]), yaw, false, false);
    const c = cart.cart!,
      hitch = {
        x: cart.pos.x - Math.sin(cart.yaw) * cartShape.hitch,
        z: cart.pos.z - Math.cos(cart.yaw) * cartShape.hitch,
      };
    // The pole neither stretches nor folds up against the horse.
    expect(Math.hypot(hitch.x - c.pos.x, hitch.z - c.pos.z)).toBeCloseTo(
      cartShape.pole,
      2,
    );
    const bend = Math.atan2(
      Math.sin(cart.yaw - c.yaw),
      Math.cos(cart.yaw - c.yaw),
    );
    expect(Math.abs(bend)).toBeLessThanOrEqual(cartShape.lock + 0.01);
    expect(Math.abs(c.pos.y - groundAt(c.pos.x, c.pos.z))).toBeLessThan(0.3);
  }
  horses.release(p);
  expect(cart.travelled - from).toBeGreaterThan(8);
});
it("changes towns over the moor, keeping travellers and what was left", () => {
  const mine = combat.patrol!,
    count = mine.agents.length,
    boxes = solids.length;
  expect(play.town).toBe(crosswind);
  const p = stand(88, 470);
  tick(p);
  expect(play.town).toBe(leeward);
  const theirs = combat.patrol!;
  expect(theirs).not.toBe(mine);
  expect(solids.length).toBe(leewardSolids.length);
  // All its guards are Wardens, better men than the watch.
  const guards = theirs.agents.filter((a) => a.lawful);
  expect(guards.length).toBeGreaterThanOrEqual(15);
  for (const a of guards) expect(a.warden).toBe(true);
  expect(guards.some((a) => a.mount)).toBe(true);
  expect(
    Math.max(...guards.map((a) => a.profile.hp)),
  ).toBeGreaterThan(Math.max(...mine.watchmen.map((a) => a.profile.hp)));
  for (const a of others()) {
    expect(theirs.agents).toContain(a);
    expect(mine.agents).not.toContain(a);
    expect(combat.targets.filter((t) => t === a.target)).toHaveLength(1);
  }
  for (const a of theirs.agents)
    if (!a.trek) expect(outOf(leeward, a.pos.x, a.pos.z)).toBeLessThan(1);
  // And back: Crosswind as it was.
  Object.assign(p, stand(70, 380));
  tick(p);
  expect(play.town).toBe(crosswind);
  expect(combat.patrol).toBe(mine);
  expect(mine.agents.length).toBe(count);
  expect(solids.length).toBe(boxes);
  // Nobody is counted twice among what can be hit.
  expect(new Set(combat.targets).size).toBe(combat.targets.length);
});
it("walks its travellers along the road, in either town's care", () => {
  const p = stand(60, 330),
    was = others().map((a) => ({ ...a.pos }));
  tick(p, 240);
  const gone = others().filter(
    (a, i) => Math.hypot(a.pos.x - was[i].x, a.pos.z - was[i].z) > 2,
  );
  expect(gone.length).toBeGreaterThan(others().length * 0.7);
  for (const a of others()) {
    const y = a.mount?.cart ? a.mount.cart.pos.y : a.pos.y;
    expect(Math.abs(y - groundAt(a.pos.x, a.pos.z))).toBeLessThan(0.6);
  }
  const ways = new Set(others().map((a) => a.trek!.way));
  expect(ways.size).toBe(2);
});

function gatekeeper(over: Partial<Profile> = {}, sealed = false) {
  const profile = { ...fresh(), ...over },
    said: string[] = [];
  const entry = new Entry({
    profile: () => profile,
    sealed: () => sealed,
    commit() {},
    notify: (t) => void said.push(t),
  });
  return { profile, said, entry };
}
it("asks leave of whoever comes in: silver, the writ or the register", () => {
  const p = stand(88, 470);
  tick(p);
  Object.assign(p, stand(counter.x, counter.z));
  expect(clearAt({ ...p, y: 0.02 } as Player)).toBe(true);
  // Without the money, nothing.
  const poor = gatekeeper();
  combat.pack.give(ids.silver, -combat.pack.count(ids.silver));
  expect(poor.entry.prompt(p)).toContain("Pay the toll");
  expect(poor.entry.claim(p, true)).toBe(true);
  poor.entry.step(p, combat);
  expect(poor.profile.leave).toBeUndefined();
  combat.pack.give(ids.silver, 30);
  poor.entry.claim(p, true);
  expect(poor.entry.step(p, combat)).toMatchObject({ leave: "toll" });
  expect(combat.pack.count(ids.silver)).toBe(30 - wardenTuning.toll);
  expect(poor.entry.prompt(p)).toBe("");
  // The writ costs nothing and closes Crosswind's story.
  const sealed = gatekeeper({}, true);
  sealed.entry.claim(p, true);
  expect(sealed.entry.step(p, combat)).toEqual({ leave: "writ", writ: true });
  expect(combat.pack.count(ids.silver)).toBe(30 - wardenTuning.toll);
  // The register, crouched and with nobody looking.
  Object.assign(p, stand(register.x, register.z));
  expect(clearAt({ ...p, y: 0.02 } as Player)).toBe(true);
  for (const a of combat.patrol!.agents) a.visible = false;
  const sly = gatekeeper();
  sly.entry.claim(p, true);
  sly.entry.step(p, combat);
  expect(sly.profile.leave).toBeUndefined();
  p.height = 1.2;
  sly.entry.claim(p, true);
  expect(sly.entry.step(p, combat)).toMatchObject({ leave: "stamp" });
});
it("has the Wardens stop a stranger in the streets, and then take them", () => {
  const patrol = combat.patrol!,
    warden = patrol.watchmen.find((a) => !a.mount && a.target.hp > 0)!,
    p = stand(leeward.x + 1, leeward.z - 30);
  for (const a of patrol.agents) a.visible = false;
  warden.pos = { x: p.x, y: 0, z: p.z + 6 };
  warden.yaw = Math.PI;
  warden.enter("Idle");
  const { entry } = gatekeeper();
  let ticks = 0;
  while (!warden.hostile && ticks++ < wardenTuning.grace + 60) {
    warden.visible = true;
    entry.step(p, combat);
    if (ticks < wardenTuning.grace - 60) expect(warden.hostile).toBe(false);
  }
  expect(warden.hostile).toBe(true);
  expect(ticks).toBeGreaterThan(wardenTuning.grace - 60);
  // With leave they pay no mind.
  patrol.rest();
  expect(warden.hostile).toBe(false);
  const paid = gatekeeper({ leave: "toll" });
  for (let i = 0; i < wardenTuning.grace * 2; i++) {
    warden.visible = true;
    paid.entry.step(p, combat);
  }
  expect(warden.hostile).toBe(false);
});
it("gives Leeward six challenges of its own, on clear ground", () => {
  expect(leewardChallenges).toHaveLength(6);
  const givers = new Set<string>();
  for (const c of leewardChallenges) {
    expect(allChallenges(), c.id).toContain(c);
    expect(c.town).toBe("leeward");
    givers.add(c.giver.name);
    expect(outOf(leeward, c.giver.x, c.giver.z), c.id).toBeLessThan(0);
    expect(clear(c.giver.x, c.giver.z), c.id + " giver").toBe(true);
    for (const a of c.actors ?? [])
      for (const s of a.route)
        expect(clear(s.x, s.z), c.id + " " + a.tag).toBe(true);
    for (const o of c.objectives) {
      if (o.on !== "use" && o.on !== "escort") continue;
      const y = "y" in o ? o.y : undefined;
      if (y === undefined)
        expect(clear(o.x, o.z), c.id + " " + o.text).toBe(true);
      else expect(top(o.x, o.z, 1), c.id + " " + o.text).toBeCloseTo(y, 1);
    }
  }
  expect(givers.size).toBe(6);
  // The beacon is lit from the top of its tower.
  const lit = leewardChallenges[0].objectives[1] as { y?: number };
  expect(lit.y).toBeGreaterThan(20);
  expect(leewardMark("The Beacon")).toBeDefined();
  // They do not count towards Crosswind's writ.
  const p = fresh();
  for (const c of leewardChallenges) {
    const t = new Tracker(c);
    t.status = "complete";
    award(p, t);
  }
  expect(gate(p)).toMatchObject({ story: 0, side: 0, open: false });
});
it("puts a challenge's people among those of its own town, once", () => {
  const p = stand(leeward.x, leeward.z - 60),
    world = new ChallengeWorld({
      profile: () => fresh(),
      commit() {},
      notify() {},
    }),
    job = leewardChallenges.find((c) => c.id === "l-yard") as Challenge,
    t = new Tracker(job);
  expect(play.town).toBe(leeward);
  const theirs = combat.patrol!,
    n = theirs.agents.length;
  world.step(p, combat, t);
  expect(theirs.agents.length).toBe(n + 3);
  // Off to Crosswind and back with it still in hand: the same three.
  const over = stand(70, 380);
  tick(over);
  expect(play.town).toBe(crosswind);
  const ours = combat.patrol!.agents.length;
  world.step(over, combat, t);
  expect(combat.patrol!.agents.length).toBe(ours);
  Object.assign(over, stand(88, 470));
  tick(over);
  world.step(p, combat, t);
  expect(combat.patrol).toBe(theirs);
  expect(theirs.agents.length).toBe(n + 3);
});
it("puts a checkpoint taken in Leeward back in Leeward", () => {
  const p = stand(leeward.x + 1, leeward.z - 60),
    t = new Tracker(leewardChallenges[0]),
    fallen = combat.patrol!.watchmen.at(-1)!;
  fallen.target.hp = 0;
  const run = capture(combat, p, 0, 0, t);
  expect(run.town).toBe("leeward");
  const save = blank();
  save.run = run;
  const back = parse(JSON.parse(JSON.stringify(save))).save!.run!;
  expect(back.town).toBe("leeward");
  expect(back.player.z).toBe(p.z);
  // Everyone else is on their feet, the travellers among them.
  const down = combat
    .patrol!.agents.filter((a) => !a.trek)
    .findIndex((a) => a === fallen);
  expect(back.agents[down]).toBe(0);
  fallen.target.hp = fallen.profile.hp;
  restore(back, combat, p);
  expect(fallen.target.hp).toBe(0);
  for (const a of others()) expect(a.target.hp).toBeGreaterThan(0);
  fallen.target.hp = fallen.profile.hp;
});
it("starts whoever falls there outside its gate, clear of everything", () => {
  expect(play.town).toBe(leeward);
  const at = { ...leewardSpawn, y: groundAt(leewardSpawn.x, leewardSpawn.z) };
  expect(clearAt({ ...at, y: at.y + 0.02 })).toBe(true);
  places.home();
  expect(play.town).toBe(crosswind);
  expect(clearAt({ ...districtSpawn, y: 0.02 })).toBe(true);
});
it("dresses Leeward's streets, off its roads and through nothing", () => {
  const pieces = dressing(undefined, "leeward");
  expect(pieces.length).toBeGreaterThan(400);
  expect(dressing(undefined, "leeward")).toBe(pieces);
  const boxes = leewardSolids.filter((b) => b.w < 100 && !b.angle);
  for (const p of pieces) {
    const r = pieceRect(p),
      name = p.kind + " at " + p.x.toFixed(1) + "," + p.z.toFixed(1);
    expect(outOf(leeward, p.x, p.z), name).toBeLessThan(0);
    // Nobody on the way to the market walks through it.
    if (p.y < 0.5 && p.z < leeward.z)
      expect(r.x1 < leeward.x - 2.5 || r.x0 > leeward.x + 2.5, name).toBe(true);
    const through = boxes.some(
      (b) =>
        b.x + b.w / 2 > r.x0 + 0.02 &&
        b.x - b.w / 2 < r.x1 - 0.02 &&
        b.z + b.d / 2 > r.z0 + 0.02 &&
        b.z - b.d / 2 < r.z1 - 0.02 &&
        b.y + b.h / 2 > p.y + 0.02 &&
        b.y - b.h / 2 < p.y + p.h - 0.02,
    );
    expect(through, name).toBe(false);
  }
});
it("saves leave to enter and Leeward's landmarks", () => {
  const save = blank();
  save.profile.leave = "toll";
  save.profile.found = ["The Beacon", "Spice Market", "Nowhere"];
  const back = parse(JSON.parse(JSON.stringify(save))).save!;
  expect(back.profile.leave).toBe("toll");
  expect([...back.profile.found].sort()).toEqual([
    "Spice Market",
    "The Beacon",
  ]);
  // One from before there was a Leeward has none, and is as good as it was.
  const old = JSON.parse(JSON.stringify(blank()));
  expect(parse(old).save!.profile.leave).toBeUndefined();
  old.profile.leave = "bribed";
  expect(parse(old).save!.profile.leave).toBeUndefined();
});
