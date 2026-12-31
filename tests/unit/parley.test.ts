import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { anglers } from "../../src/anglers";
import { Combat } from "../../src/combat";
import { spawn, type Player } from "../../src/controller";
import { counters } from "../../src/interiors";
import { installCity } from "../../src/district";
import { installSites } from "../../src/inventory";
import { Parley, parleyTuning, womanly } from "../../src/parley";
import type { Agent } from "../../src/patrol";
import { variantOf } from "../../src/patrolVisuals";
import { Places } from "../../src/place";
import { fresh } from "../../src/progression";
import { riverLife } from "../../src/riverLife";
import { solids } from "../../src/world";

// Talking to people in the game (src/parley.ts): who can be, that they stop
// and turn, and that it ends when it should.
vi.setConfig({ testTimeout: 120_000 });
const before = solids.length;
beforeAll(() => {
  installCity();
  installSites();
});
afterAll(() => {
  solids.splice(before);
});
function game() {
  const c = new Combat(),
    p: Player = { ...spawn() },
    prof = fresh();
  c.equip(0);
  c.conditions.hour = 12;
  // Drawn at once, as in watch.test.ts: how is src/sling.ts's to test.
  const hand = { drawn: false };
  Object.defineProperty(c, "armed", { get: () => hand.drawn });
  const places = new Places(c).begin();
  let kept = 0;
  const parley = new Parley({
    combat: () => c,
    profile: () => prof,
    travellers: () => places.travellers.agents,
    river: riverLife,
    anglers,
    keep: () => void kept++,
  });
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      places.travellers.step(p);
      c.horses?.step(p, new Set(), 0, false, false);
      parley.step(p);
      c.step(p, new Set(), 0, 0, p);
    }
  };
  // Puts the player in front of somebody, looking at them.
  const face = (a: Agent, off = 1.8) => {
    Object.assign(p, {
      x: a.pos.x + Math.sin(a.yaw) * off,
      z: a.pos.z + Math.cos(a.yaw) * off,
      y: a.pos.y,
      vx: 0,
      vz: 0,
      grounded: true,
    });
    return Math.atan2(a.pos.x - p.x, a.pos.z - p.z);
  };
  return { c, p, hand, parley, places, run, face, kept: () => kept };
}
const g = () => {
  const s = game();
  s.run(60);
  return s;
};
// Someone of a sort who can be got at and stood in front of.
function find(
  s: ReturnType<typeof game>,
  sort: (a: Agent) => boolean,
  off = 1.8,
) {
  for (const a of s.c.patrol!.agents) {
    if (!sort(a) || !a.target.hp || a.inside) continue;
    const yaw = s.face(a, off);
    if (s.parley.mark(s.p, yaw)?.agent === a) return { a, yaw };
  }
  throw Error("Nobody of that sort can be talked to");
}

it("stops somebody, who turns to the player and talks, and lets them go", () => {
  const s = g(),
    { a, yaw } = find(
      s,
      (q) =>
        q.role === "Civilian" && q.crowd && !q.mount && q.state === "Patrol",
    );
  expect(s.parley.prompt(s.p, yaw)).toMatch(/^E {2}Talk to the /);
  const first = s.parley.start(s.p, yaw)!;
  expect(first.line.length).toBeGreaterThan(10);
  expect(first.choices.length).toBeGreaterThan(1);
  const at = { ...a.pos };
  s.run(300);
  expect(Math.hypot(a.pos.x - at.x, a.pos.z - at.z)).toBeLessThan(0.3);
  const to = Math.atan2(s.p.x - a.pos.x, s.p.z - a.pos.z);
  expect(Math.cos(a.yaw - to)).toBeGreaterThan(0.95);
  expect(s.parley.turn).toBe(first);
  // To the end of it, taking the way out.
  s.parley.choose(0);
  expect(s.parley.turn!.line).not.toBe(first.line);
  while (s.parley.turn && !s.parley.turn.over)
    s.parley.choose(s.parley.turn.choices.length - 1);
  expect(a.talking).toBeUndefined();
  s.run(1500);
  expect(s.parley.turn).toBeUndefined();
  expect(Math.hypot(a.pos.x - at.x, a.pos.z - at.z)).toBeGreaterThan(1);
  expect(s.kept()).toBeGreaterThan(1);
});
it("can be had with every sort of person there is", () => {
  const s = g(),
    kinds = new Set<string>();
  const sorts: [string, (a: Agent) => boolean, number?][] = [
    ["folk", (a) => a.role === "Civilian" && a.crowd && !a.mount],
    ["watch", (a) => a.role === "Watchman"],
    ["guard", (a) => a.role === "Guard" || a.role === "Melee"],
    ["sentry", (a) => !!a.roof, 1.2],
    ["horseman", (a) => !!a.mount && !a.trek, 4],
    ["walker", (a) => !!a.trek && !a.mount],
    ["rider", (a) => !!a.trek && !!a.mount && !a.mount.cart, 4],
    ["carter", (a) => !!a.mount?.cart, 5],
  ];
  for (const [kind, sort, off] of sorts) {
    const { a, yaw } = find(s, sort, off),
      turn = s.parley.start(s.p, yaw);
    expect(turn, kind).toBeDefined();
    expect(s.parley.talk!.mark.me.kind).toBe(kind);
    kinds.add(kind);
    // They can be answered, and it goes on.
    s.run(30);
    expect(s.parley.turn?.over, kind).toBe(false);
    s.parley.choose(0);
    s.parley.end();
    expect(a.talking).toBeUndefined();
  }
  // And whoever is by the water, and on it.
  const spot = anglers.list[0].spot;
  Object.assign(s.p, {
    x: spot.x - Math.sin(spot.yaw) * 1.2,
    z: spot.z - Math.cos(spot.yaw) * 1.2,
    y: spot.y,
  });
  expect(s.parley.start(s.p, spot.yaw)).toBeDefined();
  expect(s.parley.talk!.mark.me.kind).toBe("angler");
  s.parley.end();
  const boat = riverLife.canoes[0];
  Object.assign(s.p, { x: boat.x, y: 0, z: boat.z + 3 });
  expect(s.parley.start(s.p, Math.PI)).toBeDefined();
  expect(s.parley.talk!.mark.me.kind).toBe("paddler");
  expect(boat.resting).toBe(true);
  s.parley.end();
  expect(boat.resting).toBe(false);
  // And over the counters on Shop Row.
  for (const c of counters) {
    const a = s.c.patrol!.agents.find(
      (q) =>
        q.counter &&
        q.points[0].x === c.keeper[0][0] &&
        q.points[0].z === c.keeper[0][1],
    );
    if (!a) continue;
    Object.assign(s.p, { x: c.customer.x, y: c.customer.y, z: c.customer.z });
    expect(s.parley.start(s.p, 0, a)).toBeDefined();
    expect(s.parley.talk!.mark.me.kind).toBe("keeper");
    expect(s.parley.talk!.mark.me.known).toBeTruthy();
    s.parley.end();
  }
});
it("has a rider rein in, and ride on after", () => {
  const s = g(),
    { a, yaw } = find(s, (q) => !!q.trek && !!q.mount && !q.mount.cart, 4);
  const h = a.mount!;
  s.run(30);
  s.face(a, 4);
  s.parley.start(s.p, yaw);
  s.p.x += 2;
  s.run(150);
  expect(h.speed).toBeLessThan(0.05);
  const at = { ...h.pos };
  s.run(240);
  expect(Math.hypot(h.pos.x - at.x, h.pos.z - at.z)).toBeLessThan(0.1);
  s.parley.end();
  s.p.x += 20;
  s.run(400);
  expect(Math.hypot(h.pos.x - at.x, h.pos.z - at.z)).toBeGreaterThan(3);
});
it("ends when a weapon comes out, when they are hurt, and when the player goes", () => {
  const civilian = (q: Agent) => q.role === "Civilian" && q.crowd && !q.mount;
  {
    const s = g(),
      { a, yaw } = find(s, civilian);
    s.parley.start(s.p, yaw);
    s.hand.drawn = true;
    s.run(1);
    expect(s.parley.turn === undefined || s.parley.turn.over).toBe(true);
    expect(a.talking).toBeUndefined();
  }
  {
    const s = g(),
      { a, yaw } = find(s, civilian);
    s.parley.start(s.p, yaw);
    s.c.damage({ target: a.target, amount: 20, source: "melee", at: a.pos });
    s.run(20);
    expect(a.talking).toBeUndefined();
  }
  {
    const s = g(),
      { a, yaw } = find(s, civilian);
    s.parley.start(s.p, yaw);
    s.p.x += parleyTuning.reach + parleyTuning.slack + 1;
    s.run(2);
    expect(s.parley.turn!.over).toBe(true);
    expect(a.talking).toBeUndefined();
    s.run(800);
    expect(s.parley.turn).toBeUndefined();
  }
  {
    // Nothing said for long enough.
    const s = g(),
      { yaw } = find(s, civilian);
    s.parley.start(s.p, yaw);
    s.run(parleyTuning.silence * 60 + 30);
    expect(s.parley.turn!.over).toBe(true);
  }
});
it("nobody talks to a player with a blade out, or in the middle of a fight", () => {
  const s = g(),
    { a, yaw } = find(s, (q) => q.role === "Watchman");
  a.hostile = true;
  expect(s.parley.mark(s.p, yaw)?.agent).not.toBe(a);
  a.hostile = false;
  s.hand.drawn = true;
  expect(s.parley.mark(s.p, yaw)).toBeUndefined();
});
it("lets the player walk up to townsfolk, who still run from a blade", () => {
  const s = g(),
    { a } = find(s, (q) => q.role === "Civilian" && q.crowd && !q.mount);
  for (let i = 0; i < 30; i++) {
    s.face(a, 2);
    s.run(6);
    expect(a.state).not.toBe("Retreat");
  }
  s.hand.drawn = true;
  let fled = false;
  for (let i = 0; i < 40 && !fled; i++) {
    s.face(a, 3);
    s.run(6);
    fled = a.state === "Retreat";
  }
  expect(fled).toBe(true);
});
it("calls people what they look like, and gives nobody's name twice", () => {
  const s = g(),
    { by, folk } = s.parley.town(s.c.patrol!);
  const agents = s.c.patrol!.agents;
  for (const [key, a] of by) {
    if (a.role !== "Civilian") continue;
    const n = agents.indexOf(a),
      me = [...folk].find((q) => q.key === key);
    if (!me || me.kind === "keeper") continue;
    expect(me.female, key).toBe(variantOf(a, n).dress.model === "peasantf");
    expect(womanly(a.look >= 0 ? a.look : n)).toBe(me.female);
  }
  const names = folk.map((q) => q.first + " " + q.last);
  expect(new Set(names).size).toBe(names.length);
  expect(by.size).toBe(agents.length);
  // The same people the next time the game is played.
  const again = g();
  expect(again.parley.town(again.c.patrol!).folk.map((q) => q.first)).toEqual(
    folk.map((q) => q.first),
  );
});
