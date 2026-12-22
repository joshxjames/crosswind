import { it, expect } from "vitest";
import { gait, gaitTuning, stepGait, type Gait } from "../../src/gait";
import { move, spawn } from "../../src/controller";

const G = gaitTuning;
// Hold the keys for n ticks and return what gameplay saw on the last one.
function hold(g: Gait, keys: string[], n: number) {
  let out = new Set<string>();
  for (let i = 0; i < n; i++) out = stepGait(g, new Set(keys));
  return out;
}
const pace = (out: Set<string>) =>
  out.has("ShiftLeft") ? "sprint" : out.has("Run") ? "run" : "walk";
const tap = (g: Gait, keys: string[] = ["KeyW"]) => {
  hold(g, [...keys, "ShiftLeft"], 3);
  return hold(g, keys, 1);
};

it("walks by default, a tap runs and another walks again", () => {
  const g = gait();
  expect(pace(hold(g, ["KeyW"], 30))).toBe("walk");
  expect(pace(tap(g))).toBe("run");
  expect(pace(hold(g, ["KeyW"], 120))).toBe("run");
  expect(pace(tap(g))).toBe("walk");
  expect(pace(hold(g, ["KeyW"], 30))).toBe("walk");
});
it("sprints while the key is held past the tap time, then keeps running", () => {
  const g = gait();
  hold(g, ["KeyW"], 10);
  // Not yet a hold: runs meanwhile, so the sprint starts from a run.
  expect(pace(hold(g, ["KeyW", "ShiftLeft"], G.tap - 1))).toBe("run");
  expect(pace(hold(g, ["KeyW", "ShiftLeft"], 1))).toBe("sprint");
  expect(pace(hold(g, ["KeyW", "ShiftLeft"], 200))).toBe("sprint");
  // Letting go of the sprint drops to a run, and a tap then walks.
  expect(pace(hold(g, ["KeyW"], 1))).toBe("run");
  expect(pace(hold(g, ["KeyW"], 60))).toBe("run");
  expect(pace(tap(g))).toBe("walk");
});
it("forgets the run after stopping for a second", () => {
  const g = gait();
  tap(g);
  expect(pace(hold(g, [], G.rest))).toBe("run");
  expect(pace(hold(g, [], 1))).toBe("walk");
  expect(pace(hold(g, ["KeyW"], 30))).toBe("walk");
  // A short stop, or turning round, keeps it.
  tap(g);
  hold(g, [], 30);
  expect(pace(hold(g, ["KeyS"], 1))).toBe("run");
  // A run tapped on standing still waits for the first step, even after
  // walking and stopping.
  const s = gait();
  hold(s, ["KeyW"], 30);
  hold(s, [], 10);
  tap(s, []);
  hold(s, [], 300);
  expect(pace(hold(s, ["KeyD"], 1))).toBe("run");
  hold(s, [], G.rest + 1);
  expect(pace(hold(s, [], 1))).toBe("walk");
});
it("only passes the sprint key on while sprinting and leaves the rest", () => {
  const g = gait();
  const out = hold(g, ["KeyW", "ShiftLeft", "KeyC", "Aim"], 2);
  expect([...out].sort()).toEqual(["Aim", "KeyC", "KeyW", "Run"]);
});
it("moves the player at walk, run and sprint speed from the gait", () => {
  const g = gait(),
    p = { ...spawn(), z: -19 };
  const drive = (keys: string[], n: number) => {
    for (let i = 0; i < n; i++) move(p, stepGait(g, new Set(keys)), 0, false);
    return Math.hypot(p.vx, p.vz);
  };
  expect(drive(["KeyD"], 30)).toBe(3);
  expect(p.state).toBe("Walk");
  drive(["KeyD", "ShiftLeft"], 3);
  expect(drive(["KeyD"], 30)).toBe(6);
  expect(p.state).toBe("Run");
  expect(drive(["KeyD", "ShiftLeft"], 40)).toBe(9);
  expect(p.state).toBe("Sprint");
  expect(drive(["KeyD"], 30)).toBe(6);
  // The walk key still forces the slow walk over a run.
  expect(drive(["KeyD", "KeyX"], 30)).toBe(3);
});
