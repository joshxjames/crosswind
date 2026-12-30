import { guardCuts } from "../../src/guardMotions";
import { afterEach, expect, it } from "vitest";
import {
  euler,
  handShape,
  index,
  length,
  makeRig,
  names,
  parents,
  reach,
  restPose,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Vec,
} from "../../src/skeleton";
import { clips, retarget } from "../../src/clips";
import { BowForm } from "../../src/bowForm";
import {
  Animator,
  baseClip,
  sample,
  upperMask,
  type Motion,
} from "../../src/animator";
import {
  AgentDriver,
  Grounding,
  PlayerDriver,
  floorAt,
  gripHands,
  hookOffset,
  ledgeGrip,
  swingMount,
} from "../../src/characterMotion";
import { Combat } from "../../src/combat";
import { bowSlot } from "../../src/inventory";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { box, solids } from "../../src/world";

const rig = makeRig();
const count = solids.length;
afterEach(() => {
  solids.splice(count);
});
const angle = (a: Quat, b: Quat) =>
  2 *
  near(
    Math.min(
      1,
      Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]),
    ),
  );
// acos loses eight digits next to one, so treat a near-perfect match as exact.
function near(dot: number) {
  return dot > 1 - 1e-12 ? 0 : Math.acos(dot);
}
const spread = (a: Pose, b: Pose) =>
  Math.max(...a.q.map((q, i) => angle(q, b.q[i])));
const gap = (a: Vec, b: Vec) => length([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
const run = (a: Animator, m: Motion, seconds: number, dt = 1 / 60) => {
  const events: string[] = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    a.update(dt, m);
    events.push(...a.events);
  }
  return events;
};

it("defines a humanoid with parents before children and a 1.81 m stance", () => {
  expect(names.length).toBe(17);
  parents.forEach((p, i) => expect(p).toBeLessThan(i));
  const s = solve(rig, restPose());
  expect(s.at[index.Head][1] + 0.24).toBeCloseTo(1.81, 2);
  expect(s.at[index.LeftFoot][1]).toBeCloseTo(0.04);
  expect(s.at[index.LeftHand][0]).toBeCloseTo(-s.at[index.RightHand][0]);
  expect(s.at[index.RightHand][0]).toBeGreaterThan(0);
});
it("follows the documented rotation conventions", () => {
  const down: Vec = [0, -1, 0];
  expect(rotate(euler(-90), down)[2]).toBeCloseTo(1);
  expect(rotate(euler(90), down)[2]).toBeCloseTo(-1);
  expect(rotate(euler(0, 0, 90), down)[0]).toBeCloseTo(1);
  expect(rotate(euler(0, 90), [0, 0, 1])[0]).toBeCloseTo(1);
  const bent = restPose();
  bent.q[index.LeftLowerLeg] = euler(90);
  expect(solve(rig, bent).at[index.LeftFoot][2]).toBeCloseTo(-0.42);
});
it("solves a leg to its target with the knee forward", () => {
  const pose = restPose(),
    foot = index.LeftFoot;
  const rest = solve(rig, pose).at[foot];
  const target: Vec = [rest[0] + 0.05, rest[1] + 0.3, rest[2] + 0.15];
  reach(rig, pose, foot, target, [0, 0.2, 1]);
  const s = solve(rig, pose);
  expect(gap(s.at[foot], target)).toBeLessThan(1e-6);
  const hip = s.at[index.LeftUpperLeg],
    knee = s.at[index.LeftLowerLeg];
  expect(knee[2]).toBeGreaterThan((hip[2] + target[2]) / 2);
  expect(gap(hip, knee)).toBeCloseTo(0.42);
  expect(gap(knee, s.at[foot])).toBeCloseTo(0.42);
  // The foot keeps the orientation it had before the solve.
  expect(angle(s.turn[foot], [0, 0, 0, 1])).toBeLessThan(1e-6);
});
it("leaves a limb alone at its own position and clamps beyond its length", () => {
  const pose = restPose(),
    hand = index.RightHand;
  const before = solve(rig, pose);
  reach(rig, pose, hand, before.at[hand], [0.7, -0.4, -0.6]);
  expect(gap(solve(rig, pose).at[hand], before.at[hand])).toBeLessThan(1e-3);
  const shoulder = before.at[index.RightUpperArm];
  reach(
    rig,
    pose,
    hand,
    [shoulder[0], shoulder[1], shoulder[2] + 5],
    [0, -1, 0],
  );
  const s = solve(rig, pose);
  expect(gap(s.at[hand], shoulder)).toBeCloseTo(0.54, 3);
  expect(s.at[hand][2] - shoulder[2]).toBeCloseTo(0.54, 2);
  const half = restPose(),
    goal: Vec = [0.24, 1.2, 0.3];
  reach(rig, half, hand, goal, [0.7, -0.4, -0.6], 0.5);
  const moved = solve(rig, half).at[hand];
  expect(gap(moved, goal)).toBeCloseTo(gap(before.at[hand], goal) / 2, 3);
});
// An arm solved back onto the hand and elbow a clip already gives it
// keeps the clip's turn about its own length: the elbow's crease forward,
// not turned half round within the mesh. Near-straight arms, whose bend
// the clip barely shows, are left out.
it("solves an arm to the turn the clips give it", () => {
  const turns: number[] = [];
  for (const clip of ["swordChop", "swordSlash1", "idle", "run", "bowDraw"])
    for (let i = 0; i <= 10; i++) {
      const pose = sample(clips[clip], i / 10, rig, restPose());
      for (const hand of [index.LeftHand, index.RightHand]) {
        const s = solve(rig, pose),
          upper = parents[parents[hand]],
          a = s.at[upper],
          e = s.at[parents[hand]],
          h = s.at[hand];
        const d: Vec = [h[0] - a[0], h[1] - a[1], h[2] - a[2]],
          m: Vec = [e[0] - a[0], e[1] - a[1], e[2] - a[2]],
          t = (m[0] * d[0] + m[1] * d[1] + m[2] * d[2]) / length(d) ** 2,
          pole: Vec = [m[0] - t * d[0], m[1] - t * d[1], m[2] - t * d[2]];
        if (length(pole) < 0.05) continue;
        const solved = { q: pose.q.slice(), root: pose.root };
        reach(rig, solved, hand, h, pole);
        turns.push(angle(s.turn[upper], solve(rig, solved).turn[upper]));
      }
    }
  turns.sort((x, y) => x - y);
  expect(turns.length).toBeGreaterThan(40);
  expect(turns[Math.floor(turns.length / 2)]).toBeLessThan(Math.PI / 4);
});
it("ships every animation the design lists, with valid data", () => {
  for (const name of [
    "idle",
    "walk",
    "run",
    "sprint",
    "strafe",
    "crouch",
    "jump",
    "fall",
    "land",
    "hardLand",
    "roll",
    "slide",
    "vault",
    "mantle",
    "climb",
    "leapLeft",
    "leapRight",
    "hang",
    "shimmy",
    "swing",
    "dive",
    "light1",
    "heavy",
    "block",
    "parry",
    "aim",
    "shoot",
    "nock",
    "switch",
    "takedown",
    "hurt",
    "defeat",
  ])
    expect(clips[name], name).toBeDefined();
  for (const clip of Object.values(clips)) {
    expect(clip.seconds, clip.name).toBeGreaterThan(0);
    clip.tracks.forEach((track, i) => {
      expect(track.t).toBeGreaterThanOrEqual(0);
      expect(track.t).toBeLessThanOrEqual(1);
      if (i) expect(track.t).toBeGreaterThan(clip.tracks[i - 1].t);
      for (const q of track.q) expect(Math.hypot(...q)).toBeCloseTo(1);
    });
    for (const [t] of clip.events) expect(t >= 0 && t <= 1).toBe(true);
  }
});
it("maps every movement state to a clip", () => {
  for (const state of [
    "Idle",
    "Walk",
    "Run",
    "Sprint",
    "Crouch",
    "Sneak",
    "Jump",
    "PrecisionJump",
    "WallJump",
    "Fall",
    "ControlledDrop",
    "Land",
    "SoftLanding",
    "HardLand",
    "Roll",
    "Slide",
    "Vault",
    "StepOver",
    "LowVault",
    "HighVault",
    "SprintVault",
    "Mantle",
    "Climb",
    "LeapLeft",
    "LeapRight",
    "LedgeHang",
    "Shimmy",
    "ShimmyLeft",
    "ShimmyRight",
    "Swing",
    "LedgeSwing",
    "WallRun",
    "Balance",
    "Dive",
    "Defeat",
  ]) {
    const name = baseClip({ state, speed: 3 });
    expect(clips[name], state).toBeDefined();
    if (state !== "Idle") expect(name, state).not.toBe("idle");
  }
  expect(baseClip({ state: "Run", speed: 6, strafe: true })).toBe("strafe");
  expect(baseClip({ state: "Unknown", speed: 0 })).toBe("idle");
});
it("samples loops seamlessly and holds the last key of one-shot clips", () => {
  const a = restPose(),
    b = restPose();
  for (const name of ["run", "idle", "climb"]) {
    sample(clips[name], 0.9999, rig, a);
    sample(clips[name], 0, rig, b);
    expect(spread(a, b), name).toBeLessThan(0.02);
  }
  sample(clips.roll, 1, rig, a);
  sample(clips.roll, 0.98, rig, b);
  expect(spread(a, b)).toBeLessThan(0.2);
  const end = clips.land.tracks.at(-1)!;
  sample(clips.land, 1, rig, a);
  expect(spread(a, { q: end.q, root: end.root })).toBe(0);
});
it("cross-fades between states without a jump", () => {
  const a = new Animator(rig);
  run(a, { state: "Sprint", speed: 9 }, 0.4);
  const states = ["Jump", "Fall", "HardLand", "Idle", "Run", "Crouch", "Roll"];
  for (const state of states) {
    const m = { state, speed: state === "Run" ? 6 : 0 };
    const before = {
      q: a.pose.q.map((q) => [...q] as Quat),
      root: a.pose.root,
    };
    // The first instant of a new state still shows the old pose.
    a.update(0.0005, m);
    expect(spread(a.pose, before), state).toBeLessThan(0.02);
    expect(gap(a.pose.root, before.root), state).toBeLessThan(0.005);
    run(a, m, 0.2);
  }
  expect(a.label).toBe("roll");
  // Once the fade has run, the pose is the clip's own.
  const settled = new Animator(rig),
    direct = restPose();
  run(settled, { state: "Crouch", speed: 0 }, 0.5);
  sample(clips.crouch, (0.5 / clips.crouch.seconds) % 1, rig, direct);
  expect(spread(settled.pose, direct)).toBeLessThan(1e-3);
});
it("plays combat on the upper body without disturbing the legs", () => {
  const plain = new Animator(rig),
    armed = new Animator(rig);
  const moving = { state: "Run", speed: 6 };
  run(plain, moving, 0.5);
  run(armed, { ...moving, upper: "block" }, 0.5);
  expect(armed.label).toBe("run + block");
  names.forEach((name, i) => {
    const moved = angle(plain.pose.q[i], armed.pose.q[i]);
    if (upperMask[i] === 0) expect(moved, name).toBeLessThan(1e-9);
  });
  // The guard takes the sword arm up and across, whatever the stride. (The
  // shoulder rather than the elbow: running, the elbow already bends near
  // the guard's angle.)
  expect(
    angle(plain.pose.q[index.RightUpperArm], armed.pose.q[index.RightUpperArm]),
  ).toBeGreaterThan(0.5);
  expect(armed.pose.root).toEqual(plain.pose.root);
  // The action fades out instead of snapping back.
  armed.update(1 / 60, moving);
  const fading = angle(
    plain.pose.q[index.RightUpperArm],
    armed.pose.q[index.RightUpperArm],
  );
  run(plain, moving, 1 / 60);
  expect(fading).toBeGreaterThan(0.3);
  run(armed, moving, 0.3);
  run(plain, moving, 0.3);
  expect(spread(armed.pose, plain.pose)).toBeLessThan(1e-6);
});
it("paces locomotion to ground speed and reports alternating footsteps", () => {
  const steps = (speed: number) =>
    run(new Animator(rig), { state: "Run", speed }, 1.92).filter((e) =>
      e.startsWith("foot"),
    );
  const normal = steps(6);
  expect(normal.length).toBe(6);
  normal.forEach((e, i) => i && expect(e).not.toBe(normal[i - 1]));
  expect(steps(8.4).length).toBeGreaterThan(normal.length);
  // Slower, the steps come less often, though the cadence falls less than
  // the speed: the steps shorten too (src/stride.ts).
  expect(steps(3).length).toBeLessThan(normal.length);
  expect(run(new Animator(rig), { state: "Idle", speed: 0 }, 2)).toEqual([]);
});
it("fires each event of a scrubbed attack exactly once", () => {
  const a = new Animator(rig),
    seen: string[] = [];
  for (let swing = 12; swing > 0; swing--) {
    a.update(1 / 60, {
      state: "Idle",
      speed: 0,
      upper: "light1",
      scrub: 1 - swing / 12,
    });
    seen.push(...a.events);
  }
  expect(seen).toEqual(["strike"]);
  expect(run(a, { state: "HardLand", speed: 0 }, 0.1)).toEqual(["hardLand"]);
});
it("lifts the arms with the aim pitch", () => {
  // The bow's clips are pitched by the archer's form after the animator.
  const aimed = (pitch: number) => {
    const a = new Animator(rig),
      form = new BowForm();
    const m: Motion = { state: "Idle", speed: 0, upper: "aim", pitch };
    for (let t = 0; t < 0.4; t += 1 / 60) {
      a.update(1 / 60, m);
      form.apply(rig, a.pose, 1 / 60, "aim", pitch, { arrow: true, pull: 0 });
    }
    return solve(rig, a.pose).at[index.RightHand];
  };
  const level = aimed(0),
    high = aimed(-0.6);
  expect(high[1]).toBeGreaterThan(level[1] + 0.1);
  expect(level[2]).toBeGreaterThan(0.4);
});
it("retargets the same clips onto other proportions and naming schemes", () => {
  const tall = makeRig(1.96, 1.16),
    a = restPose(),
    b = restPose();
  sample(clips.crouch, 0.3, rig, a);
  sample(clips.crouch, 0.3, tall, b);
  expect(spread(a, b)).toBe(0);
  expect(b.root[1]).toBeCloseTo(a.root[1] * tall.scale);
  const feet = (r: typeof rig, p: Pose) => solve(r, p).at[index.LeftFoot][1];
  // The taller figure still plants its feet near the ground when crouched.
  expect(Math.abs(feet(tall, b) - feet(rig, a) * tall.scale)).toBeLessThan(
    1e-9,
  );
  expect(solve(tall, restPose()).at[index.RightUpperArm][0]).toBeCloseTo(
    0.24 * tall.scale * 1.16,
  );
  const wave = retarget(
    "wave",
    1,
    true,
    [
      { t: 0, joints: { "mixamorig:RightArm": [-150], Tail: [40] } },
      { t: 0.5, joints: { "mixamorig:RightArm": [-170, 0, 20] } },
    ],
    { "mixamorig:RightArm": "RightUpperArm" },
  );
  sample(wave, 0, rig, a);
  expect(solve(rig, a).at[index.RightHand][1]).toBeGreaterThan(1.7);
  expect(a.q.filter((q) => q[3] < 0.9999).length).toBe(1);
});
it("leaves level ground alone and fits the feet to steps", () => {
  const stance = { ...spawn(), x: 60, z: -100 };
  const pose = restPose(),
    untouched = restPose();
  const ground = new Grounding();
  for (let i = 0; i < 60; i++)
    ground.apply(rig, pose, 1 / 60, stance, "Idle", true);
  expect(spread(pose, untouched)).toBe(0);
  expect(pose.root).toEqual([0, 0, 0]);
  // A 20 cm block under the left foot only.
  const left = solve(rig, pose).at[index.LeftFoot];
  solids.push(box(60 + left[0] - 0.14, 0.1, -100, 0.3, 0.2, 0.6, "#fff"));
  expect(floorAt(60 + left[0], -100, 0)).toBeCloseTo(0.2);
  expect(floorAt(60 + left[0], -100, 0, 0.1)).toBeCloseTo(0);
  let fitted = restPose();
  for (let i = 0; i < 90; i++) {
    fitted = restPose();
    ground.apply(rig, fitted, 1 / 60, stance, "Idle", true);
  }
  const s = solve(rig, fitted);
  expect(s.at[index.LeftFoot][1]).toBeCloseTo(0.24, 2);
  expect(s.at[index.RightFoot][1]).toBeCloseTo(0.04, 2);
  expect(s.at[index.LeftLowerLeg][2]).toBeGreaterThan(0.05);
  // Standing on the block with the right foot hanging lower sinks the hips.
  const raised = { ...stance, y: 0.2 };
  for (let i = 0; i < 90; i++) {
    fitted = restPose();
    ground.apply(rig, fitted, 1 / 60, raised, "Idle", true);
  }
  expect(fitted.root[1]).toBeCloseTo(-0.2, 2);
  expect(solve(rig, fitted).at[index.RightFoot][1]).toBeCloseTo(-0.16, 2);
  // Airborne states release the feet.
  for (let i = 0; i < 90; i++) {
    fitted = restPose();
    ground.apply(rig, fitted, 1 / 60, raised, "Fall", false);
  }
  expect(spread(fitted, untouched)).toBeLessThan(1e-3);
});
it("puts both hands on the ledge while hanging", () => {
  const p = { ...spawn(), x: 12.34, z: 6, y: 2.42, state: "LedgeHang" };
  const pose = restPose();
  expect(gripHands(rig, pose, p)).toBe(false);
  p.facing = -Math.PI / 2;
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
  sample(clips.ledge, 0, rig, pose);
  expect(gripHands(rig, pose, p)).toBe(true);
  const s = solve(rig, pose);
  // The root knuckles hooked over the edge of the roof, 0.34 m in front,
  // the palm's thickness off it.
  const knuckle = (hand: number) => {
    const k = rotate(
      s.turn[hand],
      handShape(rig, hand === index.LeftHand ? -1 : 1).knuckle,
    );
    return s.at[hand].map((v, i) => v + k[i]);
  };
  const hooked = hookOffset(rig, -1);
  for (const hand of [index.LeftHand, index.RightHand]) {
    expect(p.y + knuckle(hand)[1]).toBeCloseTo(4 + hooked[1], 2);
    expect(knuckle(hand)[2]).toBeCloseTo(0.34 + hooked[2], 2);
    expect(p.y + s.at[hand][1]).toBeLessThan(4);
  }
  expect(knuckle(index.RightHand)[0] - knuckle(index.LeftHand)[0]).toBeCloseTo(
    0.4 - 2 * hooked[0],
    2,
  );
});
it("translates player combat state into upper-body actions", () => {
  const c = new Combat(),
    p = spawn(),
    d = new PlayerDriver();
  const upper = () => d.motion(1 / 60, p, c, 0.2);
  expect(upper().upper).toBeUndefined();
  c.swing = 9;
  c.combo = 2;
  expect(upper()).toMatchObject({ upper: "light2", scrub: 0.25 });
  c.heavy = true;
  c.swing = 12;
  expect(upper()).toMatchObject({ upper: "heavy", scrub: 0.5 });
  c.swing = 0;
  // The parry window plays the weapon's own parry; a held guard blocks,
  // the sword two-handed in its own guard.
  c.guard = 5;
  expect(upper().upper).toBe("parrySword");
  c.guard = 40;
  expect(upper().upper).toBe("blockSword");
  c.guard = 0;
  c.bag[bowSlot].owned = true;
  c.equip(bowSlot);
  c.unsheathe();
  expect(upper()).toMatchObject({ upper: "switch" });
  for (let i = 0; i < 20; i++) upper();
  expect(upper().upper).toBe("aim");
  // The bow's own release and nocking clips (tests/unit/bow.test.ts).
  c.recoil = c.recoilTicks = 8;
  expect(upper()).toMatchObject({ upper: "bowQuickShot", scrub: 0 });
  c.recoil = 0;
  c.reload = 30;
  expect(upper().upper).toBe("bowNock");
  c.reload = 0;
  c.finisher = 15;
  expect(upper()).toMatchObject({ upper: "takedown", scrub: 0.5 });
  c.finisher = 0;
  p.health = 70;
  expect(upper().upper).toBe("hurt");
  for (let i = 0; i < 20; i++) upper();
  p.tr.action = "Roll";
  p.state = "Roll";
  expect(upper()).toMatchObject({ state: "Roll" });
  expect(upper().upper).toBeUndefined();
  // Sideways movement while aiming is a strafe.
  p.tr.action = "";
  p.vx = 3;
  c.aiming = true;
  expect(upper().strafe).toBe(true);
  p.facing = Math.PI / 2;
  expect(upper().strafe).toBe(false);
});
it("sets the combat presentation timers from real actions", () => {
  const c = new Combat(),
    p = { ...spawn(), x: -19, z: -17 };
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.equip(bowSlot);
  c.unsheathe();
  c.step(p, new Set(["Fire", "Aim"]), 0, 0, { x: p.x, y: 1.2, z: p.z });
  expect([c.recoil, c.aiming]).toEqual([8, true]);
  c.step(p, new Set(), 0, 0, p);
  expect([c.recoil, c.aiming]).toEqual([7, false]);
  const quiet = new Combat();
  quiet.patrol = new Patrol(quiet, false, true);
  const q = { ...spawn(), z: -7.25 };
  quiet.step(q, new Set(["KeyJ"]), Math.PI, 0, q);
  // A rear takedown is a paired move of its own (src/takedown.ts).
  expect(quiet.patrol.takedowns.busy).toBe(true);
});
it("drives NPC figures from patrol state", () => {
  const c = new Combat(),
    patrol = new Patrol(c);
  const guard = patrol.agents[0],
    d = new AgentDriver();
  expect(d.motion(1 / 60, guard)).toMatchObject({ state: "Idle" });
  for (let i = 0; i < 30; i++) {
    guard.travelled += 1.65 / 60;
    d.motion(1 / 60, guard);
  }
  const walking = d.motion(1 / 60, guard);
  expect(walking.state).toBe("Walk");
  expect(walking.speed).toBeGreaterThan(1.2);
  guard.enter("Pursue");
  guard.travelled += 4 / 60;
  expect(d.motion(1 / 60, guard).state).toBe("Run");
  for (let i = 0; i < 40; i++) d.motion(1 / 60, guard);
  expect(d.motion(1 / 60, guard).state).toBe("Idle");
  guard.target.windup = 15;
  const wind = d.motion(1 / 60, guard);
  // A guard's own blows (src/guardMotions.ts).
  const cut = guardCuts.find((g) => g.clip === wind.upper)!;
  expect(wind.scrub).toBeLessThan(cut.contact);
  guard.target.windup = 0;
  const strike = d.motion(1 / 60, guard);
  expect(strike.upper).toBe(cut.clip);
  expect(strike.scrub).toBeGreaterThanOrEqual(cut.contact);
  guard.target.flash = 8;
  expect(d.motion(1 / 60, guard).upper).toBe("guardHit");
  guard.target.hp = 0;
  expect(d.motion(1 / 60, guard)).toEqual({
    state: "Defeat",
    speed: expect.any(Number),
    facing: guard.yaw,
  });
});
it("keeps the hands on the ledge while pulling up", () => {
  const p = { ...spawn(), x: 12.34, z: 6, y: 2.9, state: "Mantle" };
  p.facing = -Math.PI / 2;
  p.tr.grip = {
    kind: "path",
    b: solids[3],
    x: -1,
    z: 0,
    path: [],
    pivot: spawn(),
    reach: 0,
    angle: 0,
    omega: 0,
  };
  const pose = restPose();
  expect(gripHands(rig, pose, p)).toBe(true);
  // The shoulders above the ledge, the heel of the hand presses on it.
  const wrist = p.y + solve(rig, pose).at[index.LeftHand][1];
  expect(wrist).toBeGreaterThan(4);
  expect(wrist).toBeLessThan(4 + ledgeGrip.palmThick + 0.005);
  // Once the body is above the ledge the clip takes over again.
  p.y = 3.6;
  expect(gripHands(rig, restPose(), p)).toBe(false);
  p.state = "HighVault";
  p.y = 2.9;
  expect(gripHands(rig, restPose(), p)).toBe(false);
});
it("hangs the figure from a swing bar that is further than its reach", () => {
  const bar = {
    ...box(0, 5.9, 13.5, 5, 0.12, 0.15, "#fff"),
    feature: "bar" as const,
  };
  const p = spawn();
  expect(swingMount(p, rig)).toBeUndefined();
  const angle = 0.5,
    reachTo = 2.8;
  Object.assign(p, {
    y: bar.y - reachTo * Math.cos(angle),
    z: bar.z + reachTo * Math.sin(angle),
    state: "Swing",
  });
  p.tr.grip = {
    kind: "swing",
    b: bar,
    x: 0,
    z: 1,
    path: [],
    pivot: spawn(),
    reach: reachTo,
    angle,
    omega: 0,
  };
  const mount = swingMount(p, rig)!;
  const pose = restPose();
  sample(clips.swing, 0, rig, pose);
  expect(gripHands(rig, pose, p)).toBe(true);
  // Hands in the tilted, lifted frame land on the bar.
  const s = solve(rig, pose);
  const mid = [0, 1, 2].map(
    (i) => (s.at[index.LeftHand][i] + s.at[index.RightHand][i]) / 2,
  ) as Vec;
  const turned = rotate(euler((mount.tilt * 180) / Math.PI), mid);
  expect(p.y + mount.y + turned[1]).toBeCloseTo(bar.y, 1);
  expect(p.z + mount.z + turned[2]).toBeCloseTo(bar.z, 1);
  expect(Math.hypot(mount.y, mount.z)).toBeCloseTo(reachTo - 1.93);
  // A bar within reach needs no lift.
  p.tr.grip.reach = 1.9;
  expect(swingMount(p, rig)).toMatchObject({ y: 0 });
  p.facing = Math.PI;
  expect(swingMount(p, rig)!.tilt).toBeCloseTo(angle);
});
