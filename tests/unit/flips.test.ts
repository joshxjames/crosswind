import { afterEach, beforeEach, expect, it } from "vitest";
import { flipTuning, move, spawn, type Player } from "../../src/controller";
import { rollTuning } from "../../src/traversal";
import { box, solids, waters, type Box } from "../../src/world";
import { baseClip } from "../../src/animator";
import { clips } from "../../src/clips";
import { Cues } from "../../src/sound";

// A bare floor, so nothing from the yard gets in the way.
let saved: Box[] = [];
beforeEach(() => {
  saved = solids.splice(0);
  solids.push(box(0, -0.5, 0, 256, 1, 256, "#adbdc6"));
});
afterEach(() => {
  solids.splice(0, solids.length, ...saved);
  waters.length = 0;
  flipTuning.dropMin = 1.8;
});

// "Run" held: these moves start from a run (src/gait.ts), as the default was.
const step = (p: Player, keys: string, jump = false) =>
  move(p, new Set([...keys.split(" ").filter(Boolean), "Run"]), 0, jump);
const speed = (p: Player) => Math.hypot(p.vx, p.vz);
// A block `top` metres high whose north edge is at z = 4.
const block = (top: number) =>
  solids.push(box(0, top / 2, 0, 8, top, 8, "#8ca0af"));
// Standing on top of the block, a few metres back from its north edge.
const onTop = (top: number, z = 1): Player => ({ ...spawn(), y: top, z });
// Every state seen until the player is on the ground and out of any action.
function run(p: Player, keys: string, limit = 400) {
  const seen: string[] = [];
  let left = false;
  for (let i = 0; i < limit; i++) {
    step(p, keys);
    seen.push(p.state);
    if (!p.grounded) left = true;
    else if (left && !p.tr.action) return seen;
  }
  throw Error("never landed: " + p.state);
}
// How many separate times a state was entered.
const entries = (seen: string[], state: string) =>
  seen.filter((s, i) => s === state && seen[i - 1] !== state).length;

it("front flips on its own off a low edge, but not off a small step", () => {
  for (const top of [2, 3, 4]) {
    solids.splice(1);
    block(top);
    const p = onTop(top);
    const seen = run(p, "KeyW");
    expect(entries(seen, "Flip")).toBe(1);
    // Timed to the drop: done just before the feet land, never cut short.
    const flipping = seen.filter((s) => s === "Flip").length;
    expect(flipping).toBeGreaterThanOrEqual(flipTuning.least);
    expect(flipping).toBeLessThanOrEqual(flipTuning.ticks);
    expect(seen.slice(seen.lastIndexOf("Flip") + 1)).toContain("Fall");
    expect(seen).not.toContain("HardLand");
  }
  // Higher drops take longer to flip through.
  const ticks = (top: number) => {
    solids.splice(1);
    block(top);
    return run(onTop(top), "KeyW").filter((s) => s === "Flip").length;
  };
  expect(ticks(4)).toBeGreaterThan(ticks(2.5));
  // Jumping off does it too, slower, with the longer airtime.
  solids.splice(1);
  block(3);
  const q = onTop(3, 2);
  for (let i = 0; i < 20; i++) step(q, "KeyW");
  step(q, "KeyW", true);
  const jumped = run(q, "KeyW");
  expect(entries(jumped, "Flip")).toBe(1);
  expect(jumped.filter((s) => s === "Flip").length).toBe(flipTuning.ticks);

  // A metre is only a step down.
  solids.splice(1);
  block(1);
  expect(run(onTop(1), "KeyW ShiftLeft")).not.toContain("Flip");
  // Nor a running jump across a gap onto another roof.
  solids.splice(1);
  block(3);
  solids.push(box(0, 1.5, 10.5, 8, 3, 8, "#8ca0af"));
  const gap = onTop(3, -3);
  for (let i = 0; i < 400 && gap.z < 3.6; i++) step(gap, "KeyW ShiftLeft");
  step(gap, "KeyW ShiftLeft", true);
  const across = run(gap, "KeyW ShiftLeft");
  expect(gap.y).toBeCloseTo(3);
  expect(across).not.toContain("Flip");
});

it("does not flip off a high building, where the blink is the move", () => {
  for (const top of [6, 9, 12]) {
    solids.splice(1);
    block(top);
    // Running off and jumping off, at a run and at a sprint.
    for (const keys of ["KeyW", "KeyW ShiftLeft"])
      for (const jump of [false, true]) {
        const p = onTop(top, 2);
        const seen: string[] = [];
        let off = false;
        for (let i = 0; i < 400 && !(off && p.grounded); i++) {
          step(p, keys, jump && p.grounded && p.z > 3.4);
          if (!p.grounded) off = true;
          seen.push(p.state);
          if (p.respawns) break;
        }
        expect(seen).toContain("Fall");
        expect(seen).not.toContain("Flip");
      }
  }
});

it("blinks off a high building, as the jump key is pressed in the air", () => {
  block(12);
  // Space is a one-tick press, as main.ts sends it: just off the edge,
  // early and late in the fall, running off and jumping off.
  for (const jumpOff of [false, true])
    for (const at of [1, 3, 8, 15, 25, 40]) {
      const p = onTop(12, 0);
      let air = 0,
        pressed = false;
      for (let i = 0; i < 400 && !pressed; i++) {
        const take = jumpOff && p.grounded && p.z > 3.4;
        if (!p.grounded) air++;
        const press = air === at;
        const warps = p.tr.warps;
        step(p, "KeyW ShiftLeft", take || press);
        if (press) {
          pressed = true;
          expect(p.tr.warps).toBe(warps + 1);
          expect(p.state).toBe("Blink");
          expect(p.flip).toBe(0);
        }
      }
      expect(pressed).toBe(true);
    }
});

it("blinks out of a dive roll carried off a roof", () => {
  block(12);
  const p = onTop(12, -2);
  for (let i = 0; i < 400 && p.z < 3.2; i++) step(p, "KeyW ShiftLeft");
  step(p, "KeyW ShiftLeft KeyF");
  expect(p.state).toBe("DiveRoll");
  for (let i = 0; i < 400 && p.y > 11.5; i++) step(p, "KeyW ShiftLeft");
  expect(p.tr.action).toBe("DiveRoll");
  expect(p.grounded).toBe(false);
  step(p, "KeyW ShiftLeft", true);
  expect(p.tr.warps).toBe(1);
  expect(p.tr.action).toBe("");
  expect(p.state).toBe("Blink");
});

it("does not flip dropping from a ledge", () => {
  block(10);
  // Back up to the south edge and lower down onto it, then let go.
  const p = { ...spawn(), y: 10, z: -3.7 };
  step(p, "KeyS KeyE");
  expect(p.state).toBe("ControlledDrop");
  for (let i = 0; i < 40; i++) step(p, "KeyE");
  expect(p.state).toBe("LedgeHang");
  // C lets go, however the grip is held.
  const seen = run(p, "KeyC");
  expect(seen).toContain("Fall");
  expect(seen).not.toContain("Flip");
});

it("never changes the path of the fall", () => {
  block(3);
  const path = () => {
    const p = onTop(3, 0);
    const out: number[][] = [];
    let flipped = false;
    for (let i = 0; i < 160; i++) {
      step(p, "KeyW ShiftLeft", i === 20);
      flipped ||= p.state === "Flip";
      out.push([p.x, p.y, p.z, p.vx, p.vy, p.vz, p.health]);
    }
    return { out, flipped };
  };
  const flipping = path();
  flipTuning.dropMin = Infinity;
  const plain = path();
  expect(flipping.flipped).toBe(true);
  expect(plain.flipped).toBe(false);
  expect(flipping.out).toEqual(plain.out);
});

it("lets a blink cut the flip short", () => {
  block(4);
  const p = onTop(4);
  for (let i = 0; i < 200 && p.state !== "Flip"; i++) step(p, "KeyW");
  expect(p.state).toBe("Flip");
  for (let i = 0; i < 5; i++) step(p, "KeyW");
  const warps = p.tr.warps;
  step(p, "KeyW", true);
  expect(p.tr.warps).toBe(warps + 1);
  expect(p.state).toBe("Blink");
  const seen = run(p, "KeyW");
  expect(seen).not.toContain("Flip");
});

it("dive rolls out of a sprint and comes up running", () => {
  const p = { ...spawn(), z: -40 };
  for (let i = 0; i < 120; i++) step(p, "KeyW ShiftLeft");
  expect(p.state).toBe("Sprint");
  const before = p.stamina,
    from = speed(p);
  step(p, "KeyW ShiftLeft KeyF");
  expect(p.state).toBe("DiveRoll");
  expect(p.grounded).toBe(false);
  expect(p.vy).toBeGreaterThan(4);
  expect(speed(p)).toBeGreaterThanOrEqual(from);
  expect(before - p.stamina).toBeGreaterThanOrEqual(8);
  expect(before - p.stamina).toBeLessThan(9);
  let air = 0,
    ticks = 1;
  while (p.tr.action === "DiveRoll" && ticks < 200) {
    step(p, "KeyW ShiftLeft");
    if (!p.grounded) air++;
    // The roll keeps the sprint's speed.
    expect(speed(p)).toBeGreaterThan(7.5);
    ticks++;
  }
  // A real hop, then rolling on along the ground.
  expect(air).toBeGreaterThan(15);
  expect(Math.abs(ticks - rollTuning.diveFrames)).toBeLessThanOrEqual(1);
  expect(p.grounded).toBe(true);
  expect(p.health).toBe(100);
  step(p, "KeyW ShiftLeft");
  expect(p.state).toBe("Sprint");
});

it("keeps the ordinary roll when not sprinting", () => {
  const p = { ...spawn(), z: -40 };
  for (let i = 0; i < 60; i++) step(p, "KeyW");
  expect(p.state).toBe("Run");
  step(p, "KeyW KeyF");
  expect(p.state).toBe("Roll");
  expect(p.grounded).toBe(true);
  // Sprint held but barely moving: still the ground roll.
  const still = spawn();
  step(still, "ShiftLeft KeyF");
  expect(still.state).toBe("Roll");
});

it("rolls out of a running landing from a small building", () => {
  block(4);
  const p = onTop(4);
  const seen = run(p, "KeyW");
  expect(seen).toContain("LandRoll");
  expect(seen).not.toContain("HardLand");
  // A flip on the way down, then the roll.
  expect(seen.indexOf("Flip")).toBeLessThan(seen.indexOf("LandRoll"));
  // Half the damage of the same landing taken on the feet.
  const hard = { ...spawn(), y: 4, z: -20, grounded: false };
  expect(run(hard, "")).toContain("HardLand");
  expect(hard.health).toBeLessThan(100);
  expect(100 - p.health).toBeLessThanOrEqual(
    Math.ceil((100 - hard.health) / 2),
  );
  // Up and running afterwards, without having stopped.
  expect(speed(p)).toBeGreaterThan(3.5);
  step(p, "KeyW");
  expect(p.state).toBe("Run");

  // A metre is just a landing.
  solids.splice(1);
  block(1);
  const low = onTop(1);
  const small = run(low, "KeyW");
  expect(small).not.toContain("LandRoll");
  expect(low.health).toBe(100);
});

it("does not roll a standing landing, and big falls still kill", () => {
  const still = { ...spawn(), y: 5, grounded: false };
  const seen = run(still, "");
  expect(seen).not.toContain("LandRoll");
  expect(seen).toContain("HardLand");

  // Eight metres on the run hurts but rolls out.
  block(8);
  const p = onTop(8);
  const fall = run(p, "KeyW");
  expect(fall).toContain("LandRoll");
  expect(p.respawns).toBe(0);
  expect(p.health).toBeLessThan(100);

  solids.splice(1);
  block(12);
  const high = onTop(12);
  for (let i = 0; i < 300 && !high.respawns; i++) step(high, "KeyW");
  expect(high.respawns).toBe(1);
});

// Sprint north on the flat and jump. Returns the player one tick into the air.
function sprintJump() {
  const p = { ...spawn(), z: -60 };
  for (let i = 0; i < 90; i++) step(p, "KeyW ShiftLeft");
  expect(p.state).toBe("Sprint");
  step(p, "KeyW ShiftLeft", true);
  expect(p.grounded).toBe(false);
  return p;
}

it("front flips when the roll key is pressed in a sprint jump", () => {
  const p = sprintJump();
  step(p, "KeyW ShiftLeft");
  step(p, "KeyW ShiftLeft KeyF");
  expect(p.state).toBe("Flip");
  expect(p.flipped).toBe(true);
  const seen = ["Flip", ...run(p, "KeyW ShiftLeft")];
  expect(entries(seen, "Flip")).toBe(1);
  expect(seen.filter((s) => s === "Flip").length).toBe(flipTuning.ticks);
  // Done in the air: the falling pose, then straight on sprinting.
  expect(seen.slice(seen.lastIndexOf("Flip") + 1)).toContain("Fall");
  expect(seen).not.toContain("LandRoll");
  expect(seen).not.toContain("HardLand");
  expect(p.health).toBe(100);
  step(p, "KeyW ShiftLeft");
  expect(p.state).toBe("Sprint");

  // A standing jump has too little speed for it.
  const still = spawn();
  step(still, "", true);
  // It crouches first (src/jumpArc.ts): F once the feet have left.
  for (let i = 0; i < 20 && still.grounded; i++) step(still, "");
  expect(still.grounded).toBe(false);
  step(still, "KeyF");
  expect(run(still, "")).not.toContain("Flip");
});

it("flips once an airtime, and rolls out if still flipping on landing", () => {
  const p = sprintJump();
  const seen: string[] = [];
  // Late in the jump, then pressed again and again.
  for (let i = 0; i < 20; i++) {
    step(p, "KeyW ShiftLeft");
    seen.push(p.state);
  }
  for (let i = 0; i < 40 && !p.grounded; i++) {
    step(p, "KeyW ShiftLeft" + (i % 4 ? "" : " KeyF"));
    seen.push(p.state);
  }
  expect(entries(seen, "Flip")).toBe(1);
  // Landed before the turn was done: a landing roll that keeps the speed.
  expect(p.state).toBe("LandRoll");
  expect(p.health).toBe(100);
  expect(speed(p)).toBeGreaterThan(rollTuning.least - 0.01);
  // The next jump can flip again.
  for (let i = 0; i < 40; i++) step(p, "KeyW ShiftLeft");
  step(p, "KeyW ShiftLeft", true);
  step(p, "KeyW ShiftLeft KeyF");
  expect(p.state).toBe("Flip");
});

it("adds no second flip to the automatic one off a low edge", () => {
  block(4);
  const p = onTop(4, 2);
  for (let i = 0; i < 20; i++) step(p, "KeyW");
  step(p, "KeyW", true);
  const seen: string[] = [];
  for (let i = 0; i < 300; i++) {
    step(p, "KeyW" + (p.grounded || i % 3 ? "" : " KeyF"));
    seen.push(p.state);
    if (p.respawns || (p.grounded && seen.includes("Fall") && !p.tr.action))
      break;
  }
  expect(entries(seen, "Flip")).toBe(1);
  expect(seen.filter((s) => s === "Flip").length).toBe(flipTuning.ticks);
});

it("keeps the blink working around an air flip", () => {
  // A blink cuts the air flip short...
  const p = sprintJump();
  step(p, "KeyW ShiftLeft KeyF");
  expect(p.state).toBe("Flip");
  const warps = p.tr.warps;
  step(p, "KeyW ShiftLeft", true);
  expect(p.tr.warps).toBe(warps + 1);
  expect(p.state).toBe("Blink");
  expect(run(p, "KeyW ShiftLeft")).not.toContain("Flip");
  // ...and after a blink there is no flip.
  const q = sprintJump();
  step(q, "KeyW ShiftLeft", true);
  expect(q.tr.warps).toBe(1);
  for (let i = 0; i < 12; i++) step(q, "KeyW ShiftLeft");
  step(q, "KeyW ShiftLeft KeyF");
  expect(q.flipped).toBe(false);
  expect(run(q, "KeyW ShiftLeft")).not.toContain("Flip");
});

it("never changes the path of a flipping jump", () => {
  const path = (flip: boolean) => {
    const p = sprintJump();
    const out: number[][] = [];
    let flipped = false;
    for (let i = 0; i < 200 && !p.grounded; i++) {
      step(p, "KeyW ShiftLeft" + (flip && i === 3 ? " KeyF" : ""));
      flipped ||= p.state === "Flip";
      out.push([p.x, p.y, p.z, p.vx, p.vy, p.vz, p.health]);
    }
    return { out, flipped };
  };
  const flipping = path(true),
    plain = path(false);
  expect(flipping.flipped).toBe(true);
  expect(plain.flipped).toBe(false);
  expect(flipping.out).toEqual(plain.out);
  expect(flipping.out.length).toBeGreaterThan(30);
});

it("maps the new states to their clips and cues", () => {
  expect(baseClip({ state: "Flip", speed: 0 })).toBe("flip");
  expect(baseClip({ state: "DiveRoll", speed: 9 })).toBe("diveRoll");
  expect(baseClip({ state: "LandRoll", speed: 6 })).toBe("landRoll");
  for (const name of ["flip", "diveRoll", "landRoll"]) {
    const clip = clips[name];
    expect(clip.loop).toBe(false);
    // Keys no more than a half turn apart, so the rotation goes forwards.
    expect(clip.tracks.length).toBeGreaterThanOrEqual(6);
  }
  expect(clips.flip.seconds).toBeCloseTo(flipTuning.ticks / 60);
  expect(clips.diveRoll.seconds).toBeCloseTo(rollTuning.diveFrames / 60);
  expect(clips.landRoll.seconds).toBeCloseTo(rollTuning.landFrames / 60);

  block(3);
  const p = onTop(3);
  const cues = new Cues(),
    heard: string[] = [];
  for (let i = 0; i < 200; i++) {
    step(p, "KeyW");
    heard.push(...cues.watch(p, "concrete").map((c) => c.name));
  }
  expect(heard).toContain("flip");
  expect(heard).toContain("roll");
});
