import { gravity } from "../../src/jumpArc";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  aerialSpeed,
  Combat,
  movesets,
  restoreRange,
  weapons,
  type Move,
  type Moveset,
} from "../../src/combat";
import { clips } from "../../src/clips";
import { Animator, sample } from "../../src/animator";
import { PlayerDriver } from "../../src/characterMotion";
import { move, spawn as start } from "../../src/controller";
import {
  index,
  makeRig,
  restPose,
  rotate,
  solve,
  type Pose,
} from "../../src/skeleton";
import { daggerMoves } from "../../src/moves/dagger";
import { fistMoves, frontKick } from "../../src/moves/fists";
import { swordMoves } from "../../src/moves/sword";
import { flyingLeap, flyingRise } from "../../src/moves/kicks";

beforeEach(restoreRange);
afterEach(restoreRange);
const rig = makeRig();
const fists = weapons.findIndex((w) => w.name === "Fists"),
  dagger = weapons.findIndex((w) => w.name === "Dagger"),
  sword = weapons.findIndex((w) => w.name === "Sword");
const every = (s: Moveset) =>
  [...s.combo, s.heavy, s.link, s.run, s.aerial, s.air]
    .flat()
    .filter(Boolean) as Move[];
const all = [...every(fistMoves), ...every(daggerMoves)];
// Every kick of every weapon, the sword's too.
const kicks = [
  ...new Set([...all, ...every(swordMoves)].filter((m) => m.limb[0] === "f")),
];
const limbs = {
  handR: index.RightHand,
  handL: index.LeftHand,
  footR: index.RightFoot,
  footL: index.LeftFoot,
};
// Where a move's striking limb is at a phase of its clip, in the figure's
// own frame: +z ahead, +x to its right side, y up from the feet.
const limb = (m: Move, phase: number) =>
  solve(rig, sample(clips[m.clip], phase, rig, restPose())).at[limbs[m.limb]];

// A round at the training bots with the given weapon in hand, the player
// facing the middle bot from `z`.
function round(slot: number, z = -17) {
  const p = { ...start(), x: -19, z };
  const c = new Combat();
  c.bag[slot].owned = true;
  c.equip(slot);
  c.unsheathe();
  const run = (n: number, ...buttons: string[]) => {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(buttons), 0, 0, { x: -19, y: 1.2, z: z - 3 });
  };
  // Attack, then wait out the move's recovery: the next is in the window.
  const attack = (button = "Fire") => {
    run(1, button);
    const m = c.move!;
    run(m.recover! - 1);
    return m;
  };
  return { p, c, run, attack, bot: c.targets[1] };
}

it("gives the dagger and fists move sets and leaves the sword its swings", () => {
  expect(movesets.Dagger).toBe(daggerMoves);
  expect(movesets.Fists).toBe(fistMoves);
  for (const m of all) {
    expect(clips[m.clip], m.clip).toBeDefined();
    expect(m.clip).toMatch(/^(dagger|fist)[A-Z]/);
  }
});
it.each([
  [
    "dagger",
    dagger,
    ["daggerStab", "daggerSlash", "daggerBackhand", "daggerGut"],
  ],
  ["fists", fists, ["fistJab", "fistCross", "fistHook", "fistUppercut"]],
])("cycles four distinct %s strikes in a combo", (_, slot, names) => {
  const { c, attack } = round(slot);
  const seen = [1, 2, 3, 4, 5].map(() => attack().clip);
  expect(seen.slice(0, 4)).toEqual(names);
  expect(new Set(seen.slice(0, 4)).size).toBe(4);
  // The combo starts over after the finisher.
  expect(seen[4]).toBe(names[0]);
  expect(c.combo).toBe(1);
});
it("varies the fists' combo with kicks: a leg kick, a roundhouse, a teep", () => {
  const { attack } = round(fists);
  const thirds: string[] = [],
    finishers: string[] = [];
  for (let i = 0; i < 12; i++) {
    const m = attack();
    if (i % 4 === 2) thirds.push(m.clip);
    if (i % 4 === 3) finishers.push(m.clip);
  }
  expect(thirds).toEqual(["fistHook", "fistLegKick", "fistHook"]);
  expect(finishers).toEqual(["fistUppercut", "fistRoundhouse", "fistTeep"]);
  expect(fistMoves.combo[3]).toContainEqual(
    expect.objectContaining({ limb: "footR" }),
  );
});
it("starts the combo again when the window lapses", () => {
  const { c, run, attack } = round(dagger);
  attack();
  attack();
  run(60);
  expect(attack().clip).toBe("daggerStab");
  expect(c.combo).toBe(1);
});
it.each([
  ["dagger", dagger, ["daggerDouble", "daggerSpin", "daggerDouble"]],
  [
    "fists",
    fists,
    [
      "fistHaymaker",
      "fistSideKick",
      "fistBackfist",
      "fistAxeKick",
      "fistFrontKick",
      "fistSpinKick",
      "fistHaymaker",
    ],
  ],
])("alternates the %s heavies", (_, slot, names) => {
  const { c, p, attack } = round(slot);
  const seen = names.map(() => {
    p.stamina = 100;
    return attack("KeyH").clip;
  });
  expect(seen).toEqual(names);
  expect(c.heavy).toBe(true);
  expect(c.combo).toBe(0);
});
it.each([
  ["dagger", dagger, "daggerFlyingKick", "daggerDrop"],
  ["fists", fists, "fistFlyingKick", "fistHammer"],
])("has the %s attack from a sprint and in the air", (_, slot, dash, air) => {
  const { c, p, run } = round(slot);
  p.state = "Sprint";
  run(1, "Fire");
  expect(c.move?.clip).toBe(dash);
  // The last stride plants first, then a leap that carries the player on
  // along the facing (+z here).
  expect(p.grounded).toBe(true);
  expect(p.vy).toBe(0);
  run(flyingRise);
  expect(p.vz).toBeGreaterThan(1);
  expect(p.vy).toBe(flyingLeap);
  expect(p.grounded).toBe(false);
  expect(c.combo).toBe(0);
  run(40);
  p.state = "Fall";
  p.grounded = false;
  p.vy = 1;
  run(1, "Fire");
  expect(c.move?.clip).toBe(air);
  expect(p.vy).toBeLessThan(-4);
});
it("lands each blow on its hit tick, not before", () => {
  const { c, run, bot } = round(dagger, -12.8);
  run(1, "Fire");
  const stab = c.move!;
  expect(stab.hits[0]).toBeGreaterThan(0);
  run(stab.hits[0] - 1);
  expect(bot.hp).toBe(100);
  run(1);
  expect(bot.hp).toBe(100 - Math.round(weapons[dagger].damage * stab.damage));
});
it("lands both stabs of the lunging double stab", () => {
  const { c, run, bot } = round(dagger, -12.8);
  run(1, "KeyH");
  expect(c.move?.clip).toBe("daggerDouble");
  run(c.move!.ticks);
  expect(bot.hp).toBe(100 - 2 * weapons[dagger].damage);
});
it("drops a pending blow when the player starts to roll or climb", () => {
  const { c, p, run, bot } = round(fists, -12.8);
  run(1, "KeyH");
  p.tr.dive = true;
  run(c.move!.ticks);
  expect(bot.hp).toBe(100);
});
it("marks each blow in its clip and strikes with the limb out in front", () => {
  for (const m of all) {
    const strikes = clips[m.clip].events.filter(([, e]) => e === "strike");
    expect(
      strikes.map(([t]) => t),
      m.clip,
    ).toEqual(m.hits.map((h) => h / m.ticks));
    for (const h of m.hits) {
      expect(h, m.clip).toBeGreaterThan(0);
      expect(h, m.clip).toBeLessThan(m.ticks);
      const at = limb(m, h / m.ticks),
        start = limb(m, 0);
      // Out ahead of the chest, not off to one side.
      expect(at[2], m.clip).toBeGreaterThan(0.25);
      expect(Math.abs(at[0]), m.clip).toBeLessThan(0.55);
      // Driven forward from where the move began.
      expect(at[2] - start[2], m.clip).toBeGreaterThan(m.body ? 0.1 : 0.02);
      if (m.limb.startsWith("foot"))
        expect(at[1], m.clip).toBeGreaterThan(0.45);
      else expect(at[1], m.clip).toBeGreaterThan(0.7);
    }
    // The move recovers no sooner than its last blow.
    expect(m.recover ?? 0, m.clip).toBeGreaterThan(Math.max(...m.hits));
  }
});
it("kicks with the leg: the roundhouse foot is up at the ribs", () => {
  const kick = (fistMoves.combo[3] as Move[])[1];
  expect(kick.body).toBe(true);
  const at = limb(kick, kick.hits[0] / kick.ticks);
  expect(at[1]).toBeGreaterThan(0.5);
});
it("keeps the fists' off hand up by the chin while the other punches", () => {
  const [jab, cross] = fistMoves.combo as Move[];
  const at = (m: Move, bone: number) =>
    solve(rig, sample(clips[m.clip], m.hits[0] / m.ticks, rig, restPose())).at[
      bone
    ];
  expect(at(jab, index.RightHand)[1]).toBeGreaterThan(1.3);
  expect(at(cross, index.LeftHand)[1]).toBeGreaterThan(1.3);
});
it("makes the dagger quicker than the sword, with less reach", () => {
  const combo = daggerMoves.combo.flat();
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const sw = movesets.Sword;
  const swordTicks = sw ? mean(sw.combo.flat().map((m) => m.ticks)) : 12;
  const swordRecover = sw
    ? mean(sw.combo.flat().map((m) => m.recover ?? weapons[sword].interval))
    : weapons[sword].interval;
  expect(mean(combo.map((m) => m.ticks))).toBeLessThan(swordTicks);
  expect(mean(combo.map((m) => m.recover!))).toBeLessThan(swordRecover);
  expect(weapons[dagger].range).toBeLessThan(weapons[sword].range);
});
it.each([
  ["dagger", dagger, daggerMoves],
  ["fists", fists, fistMoves],
])(
  "keeps the %s damage per second within 15% of the old swings",
  (_, slot, set) => {
    const w = weapons[slot];
    const dealt = (m: Move) => m.hits.length * Math.round(w.damage * m.damage);
    // Every way through the combo, its alternatives in turn.
    const ways = Math.max(
      ...set.combo.map((m) => (Array.isArray(m) ? m.length : 1)),
    );
    for (let i = 0; i < ways; i++) {
      const combo = set.combo.map((m) =>
        Array.isArray(m) ? m[i % m.length] : m,
      );
      const rate =
        combo.reduce((a, m) => a + dealt(m), 0) /
        combo.reduce((a, m) => a + m.recover!, 0);
      const old = (w.damage * (1 + 1 + 1.6)) / 3 / w.interval;
      expect(rate / old).toBeGreaterThan(0.85);
      expect(rate / old).toBeLessThan(1.15);
    }
    const old = (2 * w.damage) / Math.round(w.interval * 1.65);
    for (const m of [set.heavy].flat()) {
      expect(dealt(m) / m.recover! / old, m.clip).toBeGreaterThan(0.85);
      expect(dealt(m) / m.recover! / old, m.clip).toBeLessThan(1.15);
    }
  },
);
it("plays the move's clip, stepping the feet only when standing", () => {
  const { c, p, run } = round(fists);
  const d = new PlayerDriver();
  d.motion(1 / 60, p, c, 0);
  run(1, "Fire");
  run(2);
  const m = d.motion(1 / 60, p, c, 0);
  expect(m.upper).toBe("fistJab");
  expect(m.scrub).toBeCloseTo(2 / 10);
  expect(m.legs).toBe(1);
  p.vz = 4;
  expect(d.motion(1 / 60, p, c, 0).legs).toBe(0);
  // A kick owns the legs even on the move.
  c.move = (fistMoves.combo[3] as Move[])[1];
  c.swing = 10;
  expect(d.motion(1 / 60, p, c, 0).legs).toBe(1);
});
it("lifts the kicking foot in the animated figure", () => {
  const kick = frontKick;
  const a = new Animator(rig);
  const foot = () => solve(rig, a.pose).at[index.RightFoot][1];
  for (let i = 0; i <= kick.hits[0]; i++)
    a.update(1 / 60, {
      state: "Idle",
      speed: 0,
      upper: kick.clip,
      scrub: i / kick.ticks,
      legs: 1,
    });
  expect(foot()).toBeGreaterThan(0.6);
  // Without the legs the base clip keeps the feet on the ground.
  const b = new Animator(rig);
  for (let i = 0; i <= kick.hits[0]; i++)
    b.update(1 / 60, {
      state: "Idle",
      speed: 0,
      upper: kick.clip,
      scrub: i / kick.ticks,
    });
  expect(solve(rig, b.pose).at[index.RightFoot][1]).toBeLessThan(0.15);
});

// The player sprinting at the middle training bot with the weapon in hand,
// stepped by the controller as in the game.
function sprint(slot: number) {
  const p = { ...start(), x: -19, z: -24 },
    c = new Combat();
  c.bag[slot].owned = true;
  c.equip(slot);
  c.unsheathe();
  const keys = new Set(["KeyW", "ShiftLeft"]);
  const tick = (held: Set<string>) => {
    move(p, held, 0, false);
    c.step(p, held, 0, 0, p);
  };
  return { p, c, keys, tick, bot: c.targets[1] };
}
it.each([
  ["fists", fists, "fistFlyingKick"],
  ["dagger", dagger, "daggerFlyingKick"],
  ["sword", sword, "swordFlyingKick"],
])(
  "flying-kicks out of a sprint with the %s, landing it in the air",
  (_, slot, clip) => {
    const { p, c, keys, tick, bot } = sprint(slot);
    // Close in until the bot's face is a leap away.
    while (p.z < bot.body.z - bot.body.d / 2 - 4) tick(keys);
    expect(p.state).toBe("Sprint");
    const pace = p.vz;
    tick(new Set([...keys, "Fire"]));
    const kick = c.move!;
    expect(kick.clip).toBe(clip);
    expect(kick.body).toBe(true);
    expect(kick.limb).toBe("footR");
    // A planted stride, then off the ground in one push: up and a little
    // on from the sprint, no faster across the ground before it.
    for (let i = 0; i < flyingRise; i++) {
      expect(p.grounded).toBe(true);
      expect(p.vz).toBeCloseTo(pace, 5);
      tick(keys);
    }
    expect(p.vy).toBe(flyingLeap);
    expect(p.vz).toBeGreaterThan(pace + 1);
    expect(p.vz).toBeLessThan(pace + 2);
    // Still in the air when the blow lands.
    for (let i = flyingRise + 1; i < kick.hits[0]; i++) tick(keys);
    expect(p.grounded).toBe(false);
    expect(bot.hp).toBe(100);
    tick(keys);
    expect(p.grounded).toBe(false);
    expect(bot.hp).toBe(100 - Math.round(weapons[slot].damage * kick.damage));
    // The kick owns the legs in the air.
    const driven = () => new PlayerDriver().motion(1 / 60, p, c, 0);
    expect(driven().upper).toBe(clip);
    expect(driven().legs).toBe(1);
    // Back on the feet before the move is over, with no flip on the way,
    // still running, and handing the legs back to the run.
    for (let i = 0; i < kick.ticks - kick.hits[0] - 2; i++) tick(keys);
    expect(p.grounded).toBe(true);
    expect(p.flip).toBe(0);
    expect(p.state).toBe("Sprint");
    expect(c.touchdown).toBeGreaterThan(kick.hits[0]);
    const landed = driven().legs!;
    tick(keys);
    expect(driven().upper).toBe(clip);
    expect(driven().legs).toBeLessThan(landed);
  },
);
it.each([
  ["fists", fists, "fistFlyingKick"],
  ["dagger", dagger, "daggerFlyingKick"],
  ["sword", sword, "swordFlyingKick"],
])(
  "side-kicks in the air with the %s: side on, chambered, then shot out",
  (_, slot, clip) => {
    const kick = movesets[weapons[slot].name]!.run as Move;
    expect(kick.clip).toBe(clip);
    const at = (i: number) =>
      solve(rig, sample(clips[clip], i / kick.ticks, rig, restPose()));
    // The facing of a bone, in degrees: 0 straight ahead, negative turned
    // to the right so the right side leads.
    const yaw = (s: ReturnType<typeof at>, bone: number) => {
      const f = rotate(s.turn[bone], [0, 0, 1]);
      return (Math.atan2(f[0], f[2]) * 180) / Math.PI;
    };
    const hit = kick.hits[0];
    // The chamber, before the blow: the right knee up above the hips, the
    // foot drawn in by the hip at its height.
    const chambered = (i: number) => {
      const s = at(i),
        hips = s.at[index.Hips],
        knee = s.at[index.RightLowerLeg],
        foot = s.at[index.RightFoot];
      return (
        knee[1] > hips[1] &&
        knee[2] - hips[2] > 0.35 &&
        Math.abs(foot[1] - hips[1]) < 0.15 &&
        Math.hypot(foot[0] - hips[0], foot[2] - hips[2]) < 0.4
      );
    };
    const chamber = [...Array(hit).keys()].filter(chambered);
    expect(chamber.length, clip).toBeGreaterThanOrEqual(2);
    expect(hit - chamber[0], clip).toBeGreaterThanOrEqual(3);
    // Side on from the chamber through the blow, hips and chest turned the
    // right side forward, leaning back away from the mark.
    for (let i = chamber[0]; i <= hit + 2; i++) {
      const s = at(i);
      expect(yaw(s, index.Hips), clip + " @" + i).toBeLessThan(-60);
      expect(yaw(s, index.Chest), clip + " @" + i).toBeLessThan(-60);
      expect(s.at[index.Head][2], clip + " @" + i).toBeLessThan(
        s.at[index.Hips][2],
      );
    }
    // At the blow the leg is shot out straight ahead, the foot far out in
    // front of the hips at their height, well past where it was chambered.
    const blow = at(hit),
      hips = blow.at[index.Hips],
      foot = blow.at[index.RightFoot];
    expect(foot[2] - hips[2], clip).toBeGreaterThan(0.85);
    expect(Math.abs(foot[0] - hips[0]), clip).toBeLessThan(0.2);
    expect(foot[1] - hips[1], clip).toBeGreaterThan(-0.3);
    expect(
      foot[2] - at(chamber[0]).at[index.RightFoot][2],
      clip,
    ).toBeGreaterThan(0.6);
    // In the game: the blow lands with the player still in the air, and the
    // body is turned square again before the feet come down.
    const { p, c, keys, tick } = sprint(slot);
    for (let i = 0; i < 40; i++) tick(keys);
    expect(p.state).toBe("Sprint");
    tick(new Set([...keys, "Fire"]));
    expect(c.move).toBe(kick);
    // The clip's tick on each step, as the motion driver scrubs it.
    const played = () => kick.ticks - c.swing;
    let struck = false;
    // The planted stride before the feet leave.
    for (let i = 0; i < flyingRise; i++) tick(keys);
    expect(p.grounded).toBe(false);
    while (!p.grounded) {
      const was = played();
      tick(keys);
      expect(c.move, clip).toBe(kick);
      if (!struck && kick.ticks - c.swing >= hit) {
        struck = true;
        expect(p.grounded, clip).toBe(false);
      }
      if (p.grounded) {
        // The last tick played in the air, and the tick touching down.
        expect(played() - hit, clip).toBeGreaterThan(6);
        const square = yaw(at(0), index.Hips);
        for (const i of [was, played()])
          for (const bone of [index.Hips, index.Chest])
            expect(
              Math.abs(yaw(at(i), bone) - square),
              clip + " @" + i,
            ).toBeLessThan(15);
      }
    }
    expect(struck, clip).toBe(true);
  },
);
// The largest turn of any joint between two poses, in degrees.
const turn = (a: Pose, b: Pose) =>
  Math.max(
    ...a.q.map((q, i) => {
      const d = Math.abs(
        q[0] * b.q[i][0] +
          q[1] * b.q[i][1] +
          q[2] * b.q[i][2] +
          q[3] * b.q[i][3],
      );
      return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI;
    }),
  );
it.each([
  ["fists", fists],
  ["dagger", dagger],
  ["sword", sword],
])("flies the %s flying kick without a jolt in speed or pose", (_, slot) => {
  const kick = movesets[weapons[slot].name]!.run as Move;
  // The clip itself flows: no joint turns more than 45 degrees in a tick
  // (the knee snapping out is the fastest), and none turns a corner, its
  // speed changing by no more than 24 degrees a tick from one to the next.
  const clip = clips[kick.clip],
    poses = [...Array(kick.ticks + 1).keys()].map((i) =>
      sample(clip, i / kick.ticks, rig, restPose()),
    );
  const speeds = poses.slice(1).map((q, i) => turn(q, poses[i]));
  expect(Math.max(...speeds), kick.clip).toBeLessThan(45);
  for (let i = 1; i < speeds.length; i++)
    expect(
      Math.abs(speeds[i] - speeds[i - 1]),
      kick.clip + " @" + i,
    ).toBeLessThan(24);
  // In the game, from whatever stride of the sprint it starts in: the
  // velocity changes by no more than gravity and a little steering in any
  // tick, except the one push off the ground and the feet meeting it, and
  // the pose as drawn never jumps more than 50 degrees in a tick.
  for (let lead = 40; lead < 52; lead += 3) {
    // Out in the open, clear of the bots.
    const { p, c, keys, tick } = sprint(slot);
    Object.assign(p, { x: -40, z: -60 });
    const a = new Animator(rig),
      d = new PlayerDriver();
    const frame = () => {
      const pose = a.update(1 / 60, d.motion(1 / 60, p, c, 0));
      return { q: pose.q.map((q) => [...q]), root: [...pose.root] } as Pose;
    };
    for (let i = 0; i < lead; i++) {
      tick(keys);
      frame();
    }
    let last = frame(),
      v = [p.vx, p.vy, p.vz],
      pushes = 0;
    const pace = Math.hypot(p.vx, p.vz);
    for (let i = 0; i < kick.ticks + 12; i++) {
      const air = !p.grounded;
      tick(i ? keys : new Set([...keys, "Fire"]));
      const across = Math.hypot(p.vx - v[0], p.vz - v[2]),
        up = p.vy - v[1] + (p.grounded ? 0 : 20 / 60);
      if (across > 0.75 || (Math.abs(up) > 0.01 && !(air && p.grounded)))
        pushes++;
      expect(Math.hypot(p.vx, p.vz)).toBeGreaterThan(pace * 0.95);
      v = [p.vx, p.vy, p.vz];
      const now = frame();
      expect(turn(now, last), kick.clip + " @" + i).toBeLessThan(50);
      last = now;
    }
    // Just the take-off.
    expect(pushes, kick.clip).toBe(1);
    expect(p.state).toBe("Sprint");
  }
});
it.each([
  ["fists", fists, "fistAirKick", "fistHammer"],
  ["dagger", dagger, "daggerAirKick", "daggerDrop"],
  ["sword", sword, "swordAirKick", "swordPlunge"],
])(
  "kicks on through a sprint jump with the %s, and drops only when slow or crouched",
  (_, slot, aerial, drop) => {
    const { p, c, keys, tick, bot } = sprint(slot);
    // Late in a sprint jump, the bot a jump and a kick away.
    while (p.z < bot.body.z - bot.body.d / 2 - 7.6) tick(keys);
    expect(p.state).toBe("Sprint");
    move(p, keys, 0, true);
    c.step(p, keys, 0, 0, p);
    for (let i = 0; i < 30; i++) tick(keys);
    expect(p.grounded).toBe(false);
    const pace = Math.hypot(p.vx, p.vz);
    expect(pace).toBeGreaterThan(aerialSpeed);
    // Let go of the keys: the kick carries the jump on regardless.
    tick(new Set(["Fire"]));
    const kick = c.move!;
    expect(kick.clip).toBe(aerial);
    expect(kick.carry).toBe(true);
    // The jump's own arc: gravity alone on the way down, no slam, the speed
    // across held, until the feet are down.
    // That gravity is the jump's own, lighter at the top (src/jumpArc.ts).
    let vy = p.vy,
      y = p.y,
      ticks = 0;
    while (!p.grounded) {
      expect(Math.hypot(p.vx, p.vz)).toBeGreaterThanOrEqual(pace * 0.8);
      const g = gravity(p.arc, vy, y, p.arcFrom);
      tick(new Set());
      if (!p.grounded) expect(p.vy).toBeCloseTo(vy - g / 60, 5);
      vy = p.vy;
      y = p.y;
      expect(++ticks).toBeLessThan(60);
    }
    expect(bot.hp).toBe(100 - Math.round(weapons[slot].damage * kick.damage));
    // Down running, no stumble.
    expect(Math.hypot(p.vx, p.vz)).toBeGreaterThanOrEqual(pace * 0.8);
    expect(p.tr.action).toBe("");
    // Slow in the air, or with crouch held however fast: down onto the mark.
    for (const [speed, held] of [
      [aerialSpeed - 1, []],
      [9, ["KeyC"]],
    ] as const) {
      const r = sprint(slot);
      for (let i = 0; i < 40; i++) r.tick(new Set());
      Object.assign(r.p, { grounded: false, vy: 1, vz: speed, state: "Fall" });
      r.c.step(r.p, new Set(["Fire", ...held]), 0, 0, r.p);
      expect(r.c.move?.clip).toBe(drop);
      expect(r.p.vy).toBeLessThan(-4);
      // The speed across is never cut by more than a third in a tick.
      expect(Math.hypot(r.p.vx, r.p.vz)).toBeGreaterThan(speed * 0.65);
    }
  },
);
it("carries the sprint on through the flying kick", () => {
  const { p, c, keys, tick } = sprint(fists);
  for (let i = 0; i < 40; i++) tick(keys);
  expect(p.state).toBe("Sprint");
  tick(new Set([...keys, "Fire"]));
  expect(c.move?.clip).toBe("fistFlyingKick");
  // Let go of the keys: the leap still carries the player on further than
  // a sprinter coming to a stop.
  const stop = { ...p, vy: 0, grounded: true, tr: { ...p.tr } };
  stop.vz = 9;
  const from = p.z;
  for (let i = 0; i < 30; i++) {
    tick(new Set());
    move(stop, new Set(), 0, false);
  }
  expect(p.z - from).toBeGreaterThan(stop.z - from + 0.5);
});
it("links a kick off each weapon's combo finisher", () => {
  for (const [slot, names] of [
    [fists, ["fistSpinKick", "fistSpinKick"]],
    [dagger, ["daggerTeep", "daggerSpinKick"]],
    [sword, ["swordTeep", "swordSideKick"]],
  ] as const) {
    const { c, p, attack } = round(slot);
    for (const name of names) {
      for (let i = 0; i < 4; i++) {
        p.stamina = 100;
        attack();
        // The combo starts over after the kick.
        if (!i) expect(c.combo).toBe(1);
      }
      p.stamina = 100;
      const m = attack("KeyH");
      expect(m.clip).toBe(name);
      expect(c.heavy).toBe(true);
      expect(c.combo).toBe(0);
    }
    // A heavy out of the combo's middle is the plain heavy, or the set's
    // own heavy for the middle of the combo.
    attack();
    p.stamina = 100;
    const set = movesets[c.weapon.name]!,
      heavies = [set.mid ?? set.heavy].flat();
    expect(heavies.map((m) => m.clip)).toContain(attack("KeyH").clip);
  }
});
it("kicks with the foot out in front, the other planted unless airborne", () => {
  expect(kicks.length).toBeGreaterThanOrEqual(12);
  for (const m of kicks) {
    const at = (phase: number) =>
      solve(rig, sample(clips[m.clip], phase, rig, restPose())).at;
    const kicking = limbs[m.limb],
      support = m.limb === "footR" ? index.LeftFoot : index.RightFoot;
    const hit = at(m.hits[0] / m.ticks);
    // The kicking foot extended well out ahead at the blow, off the ground.
    expect(hit[kicking][2], m.clip).toBeGreaterThan(0.55);
    expect(hit[kicking][1], m.clip).toBeGreaterThan(0.45);
    if (m.leap || m.carry) continue;
    // Standing kicks keep the support foot down where it started.
    const first = at(0)[support];
    for (let i = 0; i <= m.ticks; i++) {
      const foot = at(i / m.ticks)[support];
      expect(foot[1], m.clip + " @" + i).toBeLessThan(0.1);
      expect(
        Math.hypot(foot[0] - first[0], foot[2] - first[2]),
        m.clip + " @" + i,
      ).toBeLessThan(0.15);
    }
  }
});
it("turns the spinning kick a full circle on the support foot", () => {
  for (const m of kicks.filter((k) => k.clip.endsWith("SpinKick"))) {
    let turned = 0,
      last = 0;
    for (let i = 0; i <= m.ticks; i++) {
      const s = solve(rig, sample(clips[m.clip], i / m.ticks, rig, restPose()));
      const f = rotate(s.turn[index.Hips], [0, 0, 1]),
        yaw = Math.atan2(f[0], f[2]);
      if (i) turned += Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last));
      last = yaw;
    }
    expect(Math.abs((turned * 180) / Math.PI), m.clip).toBeGreaterThan(330);
    // Slower and stronger than any other kick of its weapon, and wider.
    expect(m.arc, m.clip).toBe(0);
    for (const k of kicks.filter(
      (k) => k.clip.slice(0, 4) === m.clip.slice(0, 4),
    ))
      if (k !== m) {
        expect(k.ticks, k.clip).toBeLessThan(m.ticks);
        expect(k.damage, k.clip).toBeLessThan(m.damage);
      }
  }
});
it("sweeps the spinning kick wide enough to catch enemies to either side", () => {
  // Between two bots, each well off to one side of the facing.
  const { c, p, attack, run } = round(fists, -12.6);
  p.x = -17;
  const [, middle, right] = c.targets;
  for (let i = 0; i < 4; i++) {
    p.stamina = 100;
    attack();
  }
  expect(middle.hp + right.hp).toBe(200);
  p.stamina = 100;
  run(1, "KeyH");
  expect(c.move?.clip).toBe("fistSpinKick");
  run(c.move!.ticks);
  const blow = Math.round(weapons[fists].damage * c.move!.damage);
  expect(middle.hp).toBe(100 - blow);
  expect(right.hp).toBe(100 - blow);
});
