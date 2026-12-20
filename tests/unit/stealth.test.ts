import { it, expect } from "vitest";
import { Combat } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { opportunity, coverStatus, distract } from "../../src/stealth";
import { move, spawn } from "../../src/controller";
import { box, solids } from "../../src/world";

function setup() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, true));
  const p = { ...spawn(), z: -7.25 };
  const [a, civilian, , , elite] = patrol.agents;
  const act = () => c.step(p, new Set(["KeyJ"]), Math.PI, 0, p);
  // A takedown plays out over a second or two (src/takedown.ts).
  const finish = () => {
    for (let i = 0; i < 400 && patrol.takedowns.busy; i++)
      c.step(p, new Set(), Math.PI, 0, p);
  };
  return { p, a, c, patrol, civilian, elite, act, finish };
}
it("requires facing, rear position and an unengaged target", () => {
  const { p, a, patrol, act } = setup();
  expect(opportunity(patrol, p, 0)).toBeUndefined();
  a.enter("Attack");
  act();
  expect(a.target.hp).toBe(100);
  a.enter("Idle");
  a.yaw = 0;
  expect(opportunity(patrol, p, Math.PI)).toBeUndefined();
  a.yaw = Math.PI;
  expect(opportunity(patrol, p, Math.PI)?.kind).toBe("Rear");
});
it("uses combat damage and prevents repeated kills", () => {
  const { act, finish, c, patrol } = setup();
  act();
  act();
  finish();
  expect(c.feedback).toBe("Guard assassinated");
  expect(patrol.remaining).toBe(3);
  act();
  finish();
  expect(patrol.remaining).toBe(3);
});
it("rejects a strike through cover", () => {
  const { act, a } = setup();
  solids.push(box(0, 1, -8, 3, 2, 0.1, "#fff"));
  try {
    act();
    expect(a.target.hp).toBe(100);
  } finally {
    solids.pop();
  }
});
it("knocks civilians out instead of killing them", () => {
  const { p, civilian, patrol, act, finish } = setup();
  p.x = -4;
  p.z = -11.5;
  civilian.yaw = Math.PI;
  expect(opportunity(patrol, p, Math.PI)?.label).toMatch(/^Knock out/);
  act();
  expect(civilian.target.hp).toBe(60);
  finish();
  expect(civilian.target.hp).toBe(0);
  expect(patrol.takedowns.bodies[0]).toMatchObject({ lethal: false });
});
it("hides crouched players until inspected up close", () => {
  const { p, a, patrol } = setup();
  a.yaw = 0;
  expect(patrol.canSee(a, p)).toBe(true);
  p.height = 1.12;
  expect(coverStatus(p)).toBe("Concealed");
  expect(patrol.canSee(a, p)).toBe(false);
  p.z = -7.55;
  expect(opportunity(patrol, p, Math.PI)?.kind).toBe("Ambush");
  p.z = -7.8;
  expect(patrol.canSee(a, p)).toBe(true);
});
it("limits aerial attacks to descending players within reach", () => {
  const { p, a, patrol, act, finish } = setup();
  Object.assign(p, { grounded: false, y: 2, z: -9, vy: 1 });
  expect(opportunity(patrol, p, 0)).toBeUndefined();
  p.vy = -3;
  expect(opportunity(patrol, p, 0)?.kind).toBe("Aerial");
  act();
  finish();
  expect(a.target.hp).toBe(0);
});
it("requires a real grip at the rooftop lip", () => {
  const { p, elite, patrol, act } = setup();
  Object.assign(p, {
    grounded: false,
    x: 12.4,
    z: 6,
    y: 2.42,
    state: "LedgeHang",
  });
  expect(opportunity(patrol, p, 0)).toBeUndefined();
  p.tr.grip = {
    kind: "wall",
    b: solids[3],
    x: -1,
    z: 0,
    path: [],
    pivot: spawn(),
    reach: 0,
    angle: 0,
    omega: 0,
  };
  expect(opportunity(patrol, p, 0)?.kind).toBe("Ledge");
  act();
  expect(elite.target.hp).toBe(0);
});
it("sends investigators to a sound away from the player and enforces cooldown", () => {
  const { p, patrol, a, c } = setup();
  distract(patrol, p, Math.PI / 2);
  distract(patrol, p, 0);
  expect(c.traces.length).toBe(1);
  for (let i = 0; i < 6; i++) patrol.step(p, 0);
  expect(a.state).toBe("Investigate");
  expect(a.last.x).toBeGreaterThan(7);
});
it("drops pursuit after losing sight in shrubs", () => {
  const { p, patrol, a } = setup();
  a.enter("Pursue");
  a.alert = 1;
  a.yaw = 0;
  p.height = 1.12;
  for (let i = 0; i < 60; i++) patrol.step(p, 0);
  expect(a.group).toBe("Alert");
});

it("climbs the east face and strikes from a live hang", () => {
  const { p, c, elite } = setup();
  Object.assign(p, { x: 12.45, z: 6 });
  const yaw = -Math.PI / 2;
  for (let i = 0; i < 55; i++) {
    const keys = new Set(["KeyE"]);
    if (p.y < 2.419) keys.add("KeyW");
    move(p, keys, yaw, i === 0);
    c.step(p, keys, yaw, 0, p);
  }
  expect(p.state).toBe("LedgeHang");
  c.step(p, new Set(["KeyE", "KeyJ"]), yaw, 0, p);
  expect(elite.target.hp).toBe(0);
});
