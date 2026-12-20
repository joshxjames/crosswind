import { afterAll, beforeAll, expect, it } from "vitest";
import { Combat } from "../../src/combat";
import { Patrol, trainingStart } from "../../src/patrol";
import { move, spawn } from "../../src/controller";
import { installCity } from "../../src/district";
import { installSites } from "../../src/inventory";
import { installRides } from "../../src/rides";
import { opportunity, plantCover } from "../../src/stealth";
import { solids } from "../../src/world";

// Stealth training run through the sim as the game sets it up (src/main.ts
// reset): the world in place, the player in the starting foliage facing the
// first guard's back with the dagger drawn.
const before = solids.length;
beforeAll(() => {
  installCity();
  installSites();
  installRides();
  plantCover();
});
afterAll(() => {
  solids.splice(before);
});
function training() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, true));
  c.bag[2].owned = true;
  c.equip(2);
  const p = { ...spawn(), x: trainingStart.x, z: trainingStart.z };
  let yaw = Math.PI;
  const step = (keys: string[], turn = yaw) => {
    yaw = turn;
    const held = new Set(keys);
    move(p, patrol.takedowns.filter(held), yaw, false);
    c.step(p, held, yaw, 0.18, p);
  };
  const [guard] = patrol.agents;
  const unaware = () =>
    patrol.agents.every(
      (a) => !a.target.hp || (a.group === "Routine" && a.alert === 0),
    );
  return { c, patrol, p, step, guard, unaware, yaw: () => yaw };
}

it("leaves a player crouched still in the starting foliage unnoticed", () => {
  const { p, step, unaware } = training();
  for (let i = 0; i < 660; i++) {
    step(["KeyC"]);
    expect(unaware(), "tick " + i).toBe(true);
  }
  expect(p.health).toBe(100);
});

it("gives a player who has not crouched yet the opening ten seconds", () => {
  const { p, step, unaware } = training();
  for (let i = 0; i < 600; i++) {
    step([]);
    expect(unaware(), "tick " + i).toBe(true);
  }
  expect(p.health).toBe(100);
});

it("lets the player sneak up behind the first guard and assassinate it", () => {
  const { c, patrol, p, step, guard, unaware, yaw } = training();
  // Crouch, then creep forward until the prompt offers the takedown.
  for (let i = 0; i < 20; i++) step(["KeyC"]);
  let offer = opportunity(patrol, p, yaw());
  for (let i = 0; i < 120 && offer?.a !== guard; i++) {
    step(["KeyC", "KeyW"]);
    offer = opportunity(patrol, p, yaw());
  }
  expect(offer).toMatchObject({ a: guard, kind: "Rear", watched: false });
  expect(offer!.label).toBe("Assassinate");
  expect(unaware()).toBe(true);
  step(["KeyC", "KeyJ"]);
  expect(patrol.takedowns.busy).toBe(true);
  for (let i = 0; i < 400 && patrol.takedowns.busy; i++) step(["KeyC"]);
  expect(guard.target.hp).toBe(0);
  expect(c.feedback).toMatch(/assassinated/i);
  // Nobody else saw it or heard it.
  expect(
    patrol.agents.every((a) => !a.target.hp || a.group === "Routine"),
  ).toBe(true);
});

it("still notices a player walking upright into a guard's view", () => {
  const { p, step, guard } = training();
  // Round the foliage and walk at the first guard from in front of it.
  Object.assign(p, { x: 0, z: -14 });
  let noticed = false;
  for (let i = 0; i < 90 && !noticed; i++) {
    step(["KeyW"], 0);
    noticed = guard.group !== "Routine";
  }
  expect(noticed).toBe(true);
});

it("still hears a player sprinting near a guard's back", () => {
  const { p, step, guard } = training();
  Object.assign(p, { x: 3, z: -1 });
  let noticed = false;
  for (let i = 0; i < 120 && !noticed; i++) {
    step(["KeyW", "ShiftLeft"], Math.atan2(-3, -6));
    noticed = guard.group !== "Routine";
  }
  expect(noticed).toBe(true);
});
