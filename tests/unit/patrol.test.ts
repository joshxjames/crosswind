import { expect, it, afterEach } from "vitest";
import { Combat } from "../../src/combat";
import { bowSlot } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { Patrol } from "../../src/patrol";
import { Navigation } from "../../src/navigation";
const pos = (x: number, z: number, y = 0) => ({ x, y, z });
let combat: Combat;
function round(index = 0) {
  combat = new Combat();
  const patrol = (combat.patrol = new Patrol(combat));
  const agent = patrol.agents[index];
  for (const a of patrol.agents) if (a !== agent) a.target.hp = 0;
  const p = { ...spawn(), z: -20 };
  function run(frames: number) {
    for (let i = 0; i < frames; i++) combat.step(p, new Set(), 0, 0, p);
  }
  return { patrol, agent, p, run };
}
afterEach(() => combat?.build.clear());
const wall = { ...pos(0, -14), mat: 0, turn: 0, slot: 0 };
it("acquires a visible target and strikes, then respects a timed roll", () => {
  const { agent, p, run } = round();
  run(12);
  expect(agent.state).toBe("Suspicious");
  run(42);
  expect(agent.state).toBe("Pursue");
  run(220);
  expect(p.health).toBeLessThan(100);
  p.state = "Roll";
  const before = p.health;
  run(130);
  expect(p.health).toBe(before);
});
it("uses field of view and reduces the detection range when crouched", () => {
  const { p, agent, patrol } = round();
  expect(patrol.canSee(agent, p)).toBe(true);
  p.height = 1.12;
  expect(patrol.canSee(agent, p)).toBe(false);
  p.z = -4;
  expect(patrol.canSee(agent, p)).toBe(false);
});
it("sees a player lying prone at a shorter range than crouching", () => {
  const { p, agent, patrol } = round();
  const away = (d: number) => {
    p.x = agent.pos.x + Math.sin(agent.yaw) * d;
    p.z = agent.pos.z + Math.cos(agent.yaw) * d;
  };
  p.height = 1.12;
  away(8);
  expect(patrol.canSee(agent, p)).toBe(true);
  p.height = 0.5;
  expect(patrol.canSee(agent, p)).toBe(false);
  away(5);
  expect(patrol.canSee(agent, p)).toBe(true);
});
it("investigates sound behind cover, searches and resumes patrol", () => {
  const { agent, patrol, p, run } = round();
  p.z = -4;
  patrol.hear(p, 9);
  run(7);
  expect(agent.state).toBe("Investigate");
  p.x = 26;
  p.z = 30;
  run(180);
  expect(agent.state).toBe("Search");
  run(300);
  expect(["Return", "Idle", "Patrol"]).toContain(agent.state);
});
it("reroutes around a constructed wall and restores the short route after destruction", () => {
  const { agent, patrol, p } = round();
  const nav = patrol.nav;
  nav.sync(0);
  const direct = nav.route(agent.pos, p);
  expect(direct.length).toBe(11);
  const s = combat.build.place(wall, p)!;
  expect(patrol.canSee(agent, p)).toBe(false);
  nav.sync(combat.build.revision);
  const detour = nav.route(agent.pos, p);
  expect(detour.length).toBeGreaterThan(direct.length);
  expect(detour.some((q) => Math.abs(q.x) >= 3)).toBe(true);
  combat.damage({ target: s.target, amount: s.max });
  nav.sync(combat.build.revision);
  expect(nav.route(agent.pos, p)).toEqual(direct);
  expect(patrol.canSee(agent, p)).toBe(true);
});
it("blocks a shot when a wall is placed during ranged windup", () => {
  const { agent, run, p } = round(3);
  p.x = 14;
  p.z = -18;
  run(54);
  expect(agent.target.windup).toBeGreaterThan(0);
  combat.build.place({ ...wall, x: 14 }, p);
  run(50);
  expect(p.health).toBe(100);
});
it("fires and backs off when approached", () => {
  const { agent, run, p } = round(3);
  p.x = 14;
  p.z = -18;
  run(90);
  expect(p.health).toBe(90);
  p.z = -10;
  run(12);
  expect(agent.state).toBe("Defend");
});
it("has archers draw a bow and loose arrows at a steady pace", () => {
  const { agent, p } = round(3);
  expect(agent.role).toBe("Archer");
  p.x = 14;
  p.z = -18;
  const hits: number[] = [],
    heard = new Set<string>();
  let arrows = 0,
    drawn = 0;
  for (let i = 0; i < 420; i++) {
    const before = p.health;
    combat.step(p, new Set(), 0, 0, p);
    if (agent.target.windup) drawn++;
    for (const q of combat.cues.splice(0)) heard.add(q.name);
    arrows += combat.traces.filter((t) => t.arrow && t.life === 9).length;
    if (p.health < before) {
      expect(before - p.health).toBe(10);
      hits.push(i);
    }
    // Keep the archer from backing off so its pace can be measured.
    p.health = Math.max(p.health, 50);
  }
  expect(hits.length).toBeGreaterThanOrEqual(3);
  expect(arrows).toBe(hits.length);
  for (let i = 1; i < hits.length; i++)
    expect(hits[i] - hits[i - 1]).toBeGreaterThanOrEqual(96);
  expect(drawn).toBeGreaterThan(hits.length * 40);
  expect(heard.has("bow")).toBe(true);
  expect(heard.has("pistol")).toBe(false);
});
it("civilian flees a noise without attacking", () => {
  const { agent, patrol, p, run } = round(1);
  p.x = -4;
  p.z = -15;
  patrol.hear(p, 10);
  run(60);
  expect(agent.state).toBe("Retreat");
  expect(agent.pos.z).toBeGreaterThan(-13);
  expect(p.health).toBe(100);
});
it("routes the elite over both hurdles and up the east stairs", () => {
  const { agent, run, p } = round(4);
  p.x = -24;
  p.z = 30;
  const links = new Set<string>();
  for (let i = 0; i < 900; i++) {
    run(1);
    links.add(agent.traversing);
  }
  expect(links.has("Vault")).toBe(true);
  expect(links.has("Stairs")).toBe(true);
  expect(agent.pos.y).toBe(4);
  // At a stroll (src/locomotion.ts), down the stairs and over the hurdles.
  let returned = false;
  for (let i = 0; i < 1700; i++) {
    run(1);
    if (agent.pos.z < -10 && agent.pos.y === 0) {
      returned = true;
      break;
    }
  }
  expect(returned).toBe(true);
});
it("keeps ordinary guards off the elevated links", () => {
  const nav = new Navigation();
  nav.sync(0);
  expect(nav.route(pos(7, -11), pos(9, 5, 4)).some((n) => n.link)).toBe(false);
});
it("alerts on a hit and retreats at low health", () => {
  const { agent, run, p } = round(2);
  p.x = -9;
  p.z = -9;
  combat.damage({ target: agent.target, amount: 93 });
  run(24);
  expect(agent.state).toBe("Retreat");
});
it("prevents deployment through occupied positions", () => {
  const { p } = round();
  expect(combat.build.check({ ...wall, z: -9 }, p)).toContain("NPC");
});

it("pursues around newly placed cover instead of walking through it", () => {
  const { agent, p, run } = round();
  run(60);
  const cover = combat.build.place(wall, p)!;
  expect(cover).toBeDefined();
  let passed = false;
  for (let i = 0; i < 440; i++) {
    run(1);
    if (Math.abs(agent.pos.z + 14) < 0.4)
      expect(Math.abs(agent.pos.x)).toBeGreaterThan(2.3);
    if (agent.pos.z < -15) passed = true;
  }
  expect(passed).toBe(true);
  expect(p.health).toBeLessThan(100);
});
it("blocks a link when construction cuts off its landing", () => {
  const { patrol, p } = round(4);
  p.x = 4;
  p.z = -8;
  const cover = combat.build.place({ ...wall, x: 8, z: -8 }, p)!;
  expect(cover).toBeDefined();
  patrol.nav.sync(combat.build.revision);
  const route = patrol.nav.route(pos(7, -11), pos(9, 5, 4), true);
  expect(route.some((n) => n.link === "Vault" && n.z === -8)).toBe(false);
});
it("counts only living hostiles and stops defeated agents attacking", () => {
  const { patrol, agent, run, p } = round();
  run(246);
  combat.damage({ target: agent.target, amount: 1000 });
  const health = p.health;
  run(130);
  expect(patrol.remaining).toBe(0);
  expect(p.health).toBe(health);
});
it("hears a bow shot behind its back but ignores crouched movement", () => {
  const { agent, p, run } = round();
  p.z = -5;
  p.height = 1.12;
  p.vx = 2;
  run(18);
  expect(agent.state).toBe("Idle");
  combat.bag[bowSlot].owned = true;
  combat.bag[bowSlot].loaded = 1;
  combat.slot = bowSlot;
  combat.attack(p, 0, 0, { x: 0, y: 1.2, z: -7 }, false);
  run(7);
  expect(agent.state).toBe("Investigate");
});

it("reopens a direct route and sightline when a built door opens", () => {
  const { agent, patrol, p } = round();
  const door = combat.build.place({ ...wall, slot: 8 }, p)!;
  const nav = patrol.nav;
  nav.sync(combat.build.revision);
  expect(nav.route(agent.pos, p).length).toBeGreaterThan(11);
  expect(patrol.canSee(agent, p)).toBe(false);
  combat.build.manage(door, "KeyU", p);
  nav.sync(combat.build.revision);
  expect(nav.route(agent.pos, p).length).toBe(11);
  expect(patrol.canSee(agent, p)).toBe(true);
});
