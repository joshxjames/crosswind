import { afterEach, beforeEach, expect, it } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids, waters, type Box } from "../../src/world";
import {
  anticipation,
  gravity,
  jumpTuning,
  leapRise,
  leapTuning,
  ticksTo,
} from "../../src/jumpArc";
import {
  JumpPose,
  landDepth,
  landDip,
  landTime,
  playerCue,
  type JumpCue,
} from "../../src/jumpPose";
import { index, makeRig, restPose, solve } from "../../src/skeleton";

// A bare floor, so nothing from the yard gets in the way.
let saved: Box[] = [];
beforeEach(() => {
  saved = solids.splice(0);
  solids.push(box(0, -0.5, 0, 256, 1, 256, "#adbdc6"));
});
afterEach(() => {
  solids.splice(0, solids.length, ...saved);
  waters.length = 0;
});
const step = (p: Player, keys: string, jump = false) =>
  move(p, new Set([...keys.split(" ").filter(Boolean), "Run"]), 0, jump);

// The jump as it was before hang time: constant gravity of 20, stepped as
// the controller steps it.
function before(v: number, floor: number) {
  let y = 0,
    vy = v,
    top = 0;
  for (let n = 1; n < 600; n++) {
    vy -= 20 / 60;
    const next = y + vy / 60;
    if (vy <= 0 && next <= floor) return { ticks: n, top };
    y = next;
    top = Math.max(top, y);
  }
  throw Error("never landed");
}
function after(arc: "jump" | "precise", floor: number) {
  let y = 0,
    vy = jumpTuning.arcs[arc].speed,
    top = 0,
    hang = 0;
  for (let n = 1; n < 600; n++) {
    vy -= gravity(arc, vy, y, 0) / 60;
    if (Math.abs(vy) < jumpTuning.arcs[arc].band) hang++;
    const next = y + vy / 60;
    if (vy <= 0 && next <= floor) return { ticks: n, top, hang };
    y = next;
    top = Math.max(top, y);
  }
  throw Error("never landed");
}

it("crouches a moment before a standing jump, less walking, not at all running", () => {
  expect(anticipation(0) / 60).toBeGreaterThanOrEqual(0.08);
  expect(anticipation(0) / 60).toBeLessThanOrEqual(0.12);
  expect(anticipation(3) / 60).toBeGreaterThan(0);
  expect(anticipation(3) / 60).toBeLessThanOrEqual(0.06);
  expect(anticipation(6)).toBe(0);
  expect(anticipation(9)).toBe(0);
});

it("keeps a single press through the crouch and then takes off", () => {
  const p = spawn();
  step(p, "", true);
  expect(p.grounded).toBe(true);
  expect(p.windup).toBe(jumpTuning.standing);
  // Seen by the pose layer as a crouch under way.
  expect(playerCue(p).crouch).toBe(0);
  step(p, "");
  expect(playerCue(p).crouch).toBeGreaterThan(0);
  let ticks = 1;
  while (p.grounded && ticks < 30) {
    step(p, "");
    ticks++;
  }
  expect(ticks).toBe(jumpTuning.standing);
  expect(p.vy).toBeGreaterThan(8);
  expect(p.arc).toBe("jump");
});

it("leaves at once from a run", () => {
  const p = { ...spawn(), z: -60 };
  for (let i = 0; i < 90; i++) step(p, "KeyW ShiftLeft");
  step(p, "KeyW ShiftLeft", true);
  expect(p.grounded).toBe(false);
  expect(p.windup).toBe(0);
});

it("still jumps if the ground goes from under the crouch", () => {
  // Standing at a ledge's edge, then stepping off in the crouch.
  solids.push(box(0, 0.5, 0, 4, 1, 4, "#8ca0af"));
  const p = { ...spawn(), y: 1, z: 1.75 };
  step(p, "", true);
  expect(p.windup).toBeGreaterThan(0);
  let left = 0;
  for (let i = 0; i < 10 && !left; i++) {
    step(p, "KeyW");
    if (!p.grounded) left = p.vy;
  }
  expect(left).toBeGreaterThan(8);
});

it("lets crouching call the jump off", () => {
  const p = spawn();
  step(p, "", true);
  step(p, "KeyC");
  expect(p.windup).toBe(0);
  for (let i = 0; i < 20; i++) step(p, "KeyC");
  expect(p.grounded).toBe(true);
});

it("floats longer at the top of a jump", () => {
  for (const arc of ["jump", "precise"] as const) {
    const { was, band } = jumpTuning.arcs[arc];
    let slow = 0;
    // The old jump's ticks moving slower than the band.
    let vy = was;
    while (vy > -was) {
      vy -= 20 / 60;
      if (Math.abs(vy) < band) slow++;
    }
    expect(after(arc, 0).hang).toBeGreaterThan(slow * 1.25);
  }
  // An ordinary jump spends about a fifth of a second floating at the top,
  // against about a seventh before.
  expect(after("jump", 0).hang / 60).toBeGreaterThanOrEqual(0.2);
  // Gravity is lighter near the apex than on the way up or down.
  expect(gravity("jump", 0.5, 1, 0)).toBeLessThan(gravity("jump", 5, 1, 0));
  expect(gravity("jump", -0.5, 1, 0)).toBeLessThan(gravity("jump", -5, 1, 0));
  // Below where it left from, and off a jump, it is plain gravity.
  expect(gravity("jump", -9, -1, 0)).toBe(20);
  expect(gravity("", 0, 0, 0)).toBe(20);
});

it("keeps the height and the reach of a jump within 3% of before", () => {
  for (const arc of ["jump", "precise"] as const) {
    const was = jumpTuning.arcs[arc].was;
    for (const floor of [-6, -3, -1, 0, 0.5, 0.9]) {
      const a = before(was, floor),
        b = after(arc, floor);
      expect(Math.abs(b.top / a.top - 1)).toBeLessThan(0.03);
      // At a steady run speed the reach is the airtime.
      expect(Math.abs(b.ticks / a.ticks - 1)).toBeLessThan(0.03);
      expect(ticksTo(arc, jumpTuning.arcs[arc].speed, 0, 0, floor)).toBe(
        b.ticks,
      );
    }
  }
  // The same through the controller, against the old constant gravity: a
  // sprint jump and a standing one, over level ground.
  const leap = (keys: string) => {
    const p = { ...spawn(), z: -60 };
    for (let i = 0; i < 90; i++) step(p, keys);
    step(p, keys, true);
    for (let i = 0; i < 30 && p.grounded; i++) step(p, keys);
    const z = p.z;
    let top = 0;
    for (let i = 0; i < 200 && !p.grounded; i++) {
      step(p, keys);
      top = Math.max(top, p.y);
    }
    return { reach: p.z - z, top };
  };
  const A = jumpTuning.arcs.jump,
    kept = { ...A };
  const now = leap("KeyW ShiftLeft"),
    still = leap("");
  Object.assign(A, { speed: 8, band: 0, up: 20, down: 20 });
  const old = leap("KeyW ShiftLeft"),
    oldStill = leap("");
  Object.assign(A, kept);
  expect(Math.abs(now.reach / old.reach - 1)).toBeLessThan(0.03);
  expect(Math.abs(now.top / old.top - 1)).toBeLessThan(0.03);
  expect(Math.abs(still.top / oldStill.top - 1)).toBeLessThan(0.03);
});

it("takes every landing on bent knees, deeper the harder it is", () => {
  expect(landDepth(0.5)).toBe(0);
  expect(landDepth(4)).toBeGreaterThan(0.03);
  expect(landDepth(4)).toBeLessThan(landDepth(8));
  expect(landDepth(8)).toBeLessThan(landDepth(12));
  expect(landDepth(30)).toBeLessThanOrEqual(0.3);
  for (const v of [3, 8, 14]) {
    expect(landTime(v)).toBeGreaterThanOrEqual(0.2);
    expect(landTime(v)).toBeLessThanOrEqual(0.4);
    expect(landDip(v, 0)).toBe(0);
    // Deepest early, back up by the end.
    let deepest = 0,
      at = 0;
    for (let t = 0; t <= landTime(v); t += 1 / 120)
      if (landDip(v, t) > deepest) [deepest, at] = [landDip(v, t), t];
    expect(deepest).toBeCloseTo(landDepth(v), 2);
    expect(at).toBeLessThan(landTime(v) * 0.3);
    expect(landDip(v, landTime(v))).toBe(0);
  }
  // The controller records how hard the feet came down.
  const p = spawn();
  step(p, "", true);
  for (let i = 0; i < 80 && !(p.grounded && p.landed === 0); i++) step(p, "");
  expect(p.landed).toBe(0);
  expect(p.impact).toBeGreaterThan(7.5);
  expect(p.impact).toBeLessThan(8.6);
  // And keeps on running through it.
  expect(playerCue(p).skip).toBe(false);
});

const cue = (over: Partial<JumpCue>): JumpCue => ({
  crouch: 0,
  depth: 1,
  airborne: false,
  apex: 0,
  landed: Infinity,
  impact: 0,
  skip: false,
  ...over,
});
it("drops the hips and folds the legs without moving the feet", () => {
  const rig = makeRig(),
    j = new JumpPose(),
    pose = restPose(),
    was = solve(rig, pose).at[index.LeftFoot];
  j.update(1 / 60, cue({ landed: 0.05, impact: 10 }));
  expect(j.depth).toBeGreaterThan(0.1);
  j.apply(rig, pose);
  const now = solve(rig, pose).at[index.LeftFoot];
  expect(pose.root[1]).toBeCloseTo(-j.depth, 5);
  expect(now[1]).toBeCloseTo(was[1], 3);
  expect(now[2]).toBeCloseTo(was[2], 3);
  // A crouch before the jump, then the push carries it out after take-off.
  const k = new JumpPose();
  k.update(1 / 60, cue({ crouch: 0.9 }));
  const low = k.depth;
  expect(low).toBeGreaterThan(0.08);
  k.update(1 / 60, cue({ airborne: true }));
  expect(k.depth).toBeGreaterThan(0);
  expect(k.depth).toBeLessThanOrEqual(low);
  for (let i = 0; i < 12; i++) k.update(1 / 60, cue({ airborne: true }));
  expect(k.depth).toBe(0);
  // Arms and legs open at the top.
  k.update(1 / 60, cue({ airborne: true, apex: 1 }));
  expect(k.active).toBe(true);
  // A landing roll keeps its own clip.
  k.update(1 / 60, cue({ landed: 0.05, impact: 10, skip: true }));
  expect(k.active).toBe(false);
});

it("has the guards crouch before leaping for a wall", () => {
  const ticks = 26;
  for (let t = 0; t <= leapTuning.crouch; t++)
    expect(leapRise(t, ticks).k).toBe(0);
  expect(leapRise(leapTuning.crouch + 1, ticks).k).toBeGreaterThan(0);
  expect(leapRise(leapTuning.crouch + ticks, ticks).k).toBe(1);
});
