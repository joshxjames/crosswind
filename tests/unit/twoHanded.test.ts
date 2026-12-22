import { afterEach, beforeEach, expect, it } from "vitest";
import {
  Combat,
  movesets,
  movingSpeed,
  restoreRange,
  weapons,
  type Move,
} from "../../src/combat";
import { move, spawn } from "../../src/controller";
import { clips } from "../../src/clips";
import { sample } from "../../src/animator";
import { PlayerDriver } from "../../src/characterMotion";
import { fist, palmGrip } from "../../src/holster";
import { recipes } from "../../src/sound";
import { heavyBlow } from "../../src/impacts";
import { parryUpper } from "../../src/archery";
import {
  index,
  makeRig,
  multiply,
  restPose,
  rotate,
  solve,
  type Vec,
} from "../../src/skeleton";
import {
  gripSpacing,
  gripWeight,
  hilt,
  holdHilt,
  TwoHands,
  twoHanded,
} from "../../src/twoHand";
import {
  chop,
  cleave,
  overhead,
  plunge,
  slash1,
  slash1b,
  slash2,
  slash3,
  spin,
  swordMoves,
} from "../../src/moves/sword";
import { bodies, clearance, probe } from "./bodyVolume";

// The longsword's two-handed moves: which take the off hand, the hands on
// the hilt through them on every figure, the arms clear of the body, and
// the overhead strike and the spin as moves: their inputs, timing, reach
// and the spin's turn and planted pivot.

beforeEach(restoreRange);
afterEach(restoreRange);
const rig = makeRig();
const sword = weapons.findIndex((w) => w.name === "Sword");
const power = weapons[sword].damage;
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec) => Math.hypot(...a);

const twoHandedMoves = [chop, cleave, overhead, spin, plunge];
const guards = ["blockSword", "parrySword"];

it("takes the off hand for the heavy blows and the guard, not the cuts", () => {
  for (const m of twoHandedMoves) {
    const w = twoHanded[m.clip];
    expect(w, m.clip).toBeDefined();
    // Both hands hold through the blow itself.
    for (const h of m.hits) expect(gripWeight(m.clip, h / m.ticks)).toBe(1);
  }
  for (const name of guards) expect(gripWeight(name, 0.5)).toBe(1);
  // The light cuts and the kicks leave it free.
  for (const m of [slash1, slash1b, slash2, slash3, swordMoves.run].flat())
    expect(gripWeight((m as Move).clip, 0.5)).toBe(0);
  // It comes on and lets go smoothly, over at least 0.06 of the clip: no
  // step bigger than a quarter between phases 1/100 apart.
  for (const name of Object.keys(twoHanded))
    for (let i = 0; i < 100; i++)
      expect(
        Math.abs(gripWeight(name, (i + 1) / 100) - gripWeight(name, i / 100)),
        name,
      ).toBeLessThan(0.25);
  // The sword holds its guard two-handed; the other blades keep theirs.
  const c = new Combat();
  c.equip(sword);
  c.unsheathe();
  c.guard = 30;
  expect(parryUpper(c)?.upper).toBe("blockSword");
  const d = new Combat(),
    dagger = weapons.findIndex((w) => w.name === "Dagger");
  d.bag[dagger].owned = true;
  d.equip(dagger);
  d.unsheathe();
  d.guard = 30;
  expect(parryUpper(d)?.upper).toBe("block");
});

// The phases of a clip sampled where the off hand holds fully.
const held = (clip: string) =>
  Array.from({ length: 41 }, (_, i) => i / 40).filter(
    (t) => gripWeight(clip, t) === 1,
  );
const all = [...twoHandedMoves.map((m) => m.clip), ...guards];
const figures = bodies();

it("keeps both hands on the hilt through the two-handed moves", () => {
  for (const body of figures)
    for (const clip of all)
      for (const t of held(clip)) {
        const where = `${body.name} ${clip}@${t}`;
        const pose = sample(clips[clip], t, body.rig, restPose());
        const { gap } = holdHilt(body.rig, pose, 1);
        // The left hand's grip is on its place on the hilt within 2 cm.
        expect(gap, where).toBeLessThan(0.02);
        const s = solve(body.rig, pose),
          h = hilt(body.rig, pose);
        const left = sub(
          [0, 1, 2].map(
            (i) =>
              s.at[index.LeftHand][i] +
              rotate(s.turn[index.LeftHand], palmGrip)[i],
          ) as Vec,
          h.at,
        );
        // Below the right hand toward the pommel, a hand's breadth apart:
        // on the leather, clear of the guard and the blade (the guard
        // 0.078 m above the right hand's place, the pommel 0.2 m below).
        const along = dot(left, h.axis);
        expect(along, where).toBeLessThan(-0.08);
        expect(along, where).toBeGreaterThan(-0.15);
        // On the grip's line, not beside it.
        const off = sub(left, h.axis.map((v) => v * along) as Vec);
        expect(len(off), where).toBeLessThan(0.025);
        // The hands themselves apart: wrist to wrist more than a palm.
        expect(
          len(sub(s.at[index.LeftHand], s.at[index.RightHand])),
          where,
        ).toBeGreaterThan(0.07);
        // The left hand closes the same way round the grip as the right:
        // its turn differs from the right's only by a roll about the grip.
        const lAxis = rotate(multiply(s.turn[index.LeftHand], fist), [0, 0, 1]);
        expect(dot(lAxis, h.axis), where).toBeGreaterThan(0.99);
      }
  expect(gripSpacing).toBeGreaterThan(0.09);
});

// How deep a part may go: the top of the arm presses into the side of the
// chest as skinned meshes do when an arm comes forward and across (arms
// straight out and 20 degrees in already go 4.4 cm into the peasant), the
// heavy peasant's more: 9.3 cm at the top of the cleave, measured with the
// arms turned as the clips turn them, where a half-turned arm's crushed
// shoulder had read shallower.
const allowed = (part: string) =>
  part.endsWith("Head")
    ? 0.05
    : part.startsWith("upperArm")
      ? 0.095
      : part.startsWith("hand")
        ? 0.04
        : 0.045;
for (const body of figures)
  it(`keeps ${body.name}'s arms out of the body holding the sword in both hands`, () => {
    const pr = probe(body);
    const faults: string[] = [];
    for (const clip of all)
      for (let i = 0; i <= 20; i++) {
        const t = i / 20,
          w = gripWeight(clip, t);
        if (w < 0.5) continue;
        const pose = sample(clips[clip], t, body.rig, restPose());
        holdHilt(body.rig, pose, w);
        for (const [part, depth] of Object.entries(clearance(pr, pose, 0, -1)))
          if (depth > allowed(part))
            faults.push(`${clip}@${t}: ${part} ${(depth * 100).toFixed(1)} cm`);
      }
    expect(faults).toEqual([]);
  }, 60000);

it("eases the off hand on and off with the clip that takes it", () => {
  const hands = new TwoHands();
  for (let i = 0; i < 3; i++) hands.update(1 / 60, "swordSlash1", 0.5);
  expect(hands.weight).toBe(0);
  let last = 0;
  for (let i = 0; i < 20; i++) {
    hands.update(1 / 60, "blockSword");
    expect(hands.weight - last).toBeLessThan(0.25);
    last = hands.weight;
  }
  expect(hands.weight).toBe(1);
  hands.update(1 / 60, undefined);
  expect(hands.weight).toBeGreaterThan(0.7);
  // Applied to a pose, it holds and leaves the right arm where the hilt
  // can be reached.
  const pose = sample(clips.blockSword, 0, rig, restPose());
  expect(hands.apply(rig, pose)).toBeLessThan(0.08);
});

// A round at the training bots, sword in hand, facing the middle bot.
function round(z = -13.6, x = -19) {
  const p = { ...spawn(), x, z };
  const c = new Combat();
  c.equip(sword);
  c.unsheathe();
  const run = (n: number, ...buttons: string[]) => {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(buttons), 0, 0, { x, y: 1.2, z: z - 3 });
  };
  return { p, c, run, bot: c.targets[1] };
}
it("strikes overhead two-handed as the standing heavy", () => {
  const { c, p, run, bot } = round();
  expect(swordMoves.heavy).toBe(overhead);
  p.stamina = 100;
  run(1, "KeyH");
  expect(c.move).toBe(overhead);
  expect(c.heavy).toBe(true);
  expect(p.stamina).toBe(100 - overhead.cost!);
  expect(c.cues.map((q) => q.name)).toContain("swishOverhead");
  run(overhead.hits[0] - 1);
  expect(bot.hp).toBe(100);
  run(1);
  expect(bot.hp).toBe(100 - Math.round(power * overhead.damage));
  // The heaviest single blow of the sword, and the slowest to recover.
  for (const m of [slash1, slash2, slash3, chop, cleave])
    expect(overhead.damage).toBeGreaterThan(m.damage);
  expect(overhead.recover!).toBeGreaterThan(cleave.recover!);
  // As much damage a second as the old heavy swing, within 15%.
  const heavy = (2 * power) / Math.round(weapons[sword].interval * 1.65);
  const rate = Math.round(power * overhead.damage) / overhead.recover!;
  expect(rate / heavy).toBeGreaterThan(0.85);
  expect(rate / heavy).toBeLessThan(1.15);
  expect(heavyBlow(overhead.clip)).toBe(true);
  expect(recipes.swishOverhead).toBeTruthy();
});
it("winds the overhead up over the head and cleaves down to the ground", () => {
  const at = (t: number) => {
    const pose = sample(clips.swordOverhead, t, rig, restPose());
    const h = hilt(rig, pose),
      s = solve(rig, pose);
    return {
      hilt: h.at,
      tip: h.at.map((v, i) => v + h.axis[i] * 1.15) as Vec,
      head: s.at[index.Head],
      foot: s.at[index.LeftFoot],
    };
  };
  // The top of the wind-up: the hilt above the head, the blade laid back.
  const top = at(0.36);
  expect(top.hilt[1]).toBeGreaterThan(top.head[1] + 0.1);
  expect(top.tip[2]).toBeLessThan(top.hilt[2] - 0.5);
  // The front foot steps in before the blow.
  expect(at(overhead.hits[0] / overhead.ticks).foot[2]).toBeGreaterThan(
    at(0).foot[2] + 0.15,
  );
  // The blow comes straight down the middle, the tip in front.
  const hit = at(overhead.hits[0] / overhead.ticks);
  expect(Math.abs(hit.tip[0])).toBeLessThan(0.15);
  expect(hit.tip[2]).toBeGreaterThan(1.2);
  // Followed through to the ground, the tip just above it.
  const low = at(0.66);
  expect(low.tip[1]).toBeGreaterThan(-0.02);
  expect(low.tip[1]).toBeLessThan(0.2);
});
it("cleaves as the heavy in the middle of the combo", () => {
  const { c, p, run } = round(-17);
  p.stamina = 100;
  run(1, "Fire");
  run(slash1.recover! - 1);
  p.stamina = 100;
  run(1, "KeyH");
  expect(c.move).toBe(cleave);
  expect(swordMoves.mid).toBe(cleave);
});

// A run straight ahead, then the heavy.
function running(keys = ["KeyW", "Run"]) {
  const p = { ...spawn(), x: -19, z: -40 },
    c = new Combat();
  c.equip(sword);
  c.unsheathe();
  const held = new Set(keys);
  for (let i = 0; i < 50; i++) {
    move(p, held, 0, false);
    c.step(p, held, 0, 0, p);
  }
  return { p, c, held };
}
it("spins on the run, planted where it starts", () => {
  const { p, c, held } = running();
  expect(Math.hypot(p.vx, p.vz)).toBeGreaterThanOrEqual(movingSpeed);
  expect(swordMoves.moving).toBe(spin);
  p.stamina = 100;
  // The blade sheathed for the run comes out, and the spin goes.
  for (let i = 0; i < 30 && c.move !== spin; i++) {
    const k = new Set(held);
    if (!i) k.add("KeyH");
    move(p, k, 0, false);
    c.step(p, k, 0, 0, p);
  }
  expect(c.move).toBe(spin);
  expect(p.stamina).toBe(100 - spin.cost!);
  // Shed the speed in a few ticks, then held still while it lasts, the
  // movement keys still down, the gait stopped.
  for (let i = 0; i < 4; i++) {
    move(p, held, 0, false);
    c.step(p, held, 0, 0, p);
  }
  const at = { x: p.x, z: p.z };
  for (let i = 0; i < spin.ticks - 8; i++) {
    move(p, held, 0, false);
    c.step(p, held, 0, 0, p);
    expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeLessThan(1e-9);
    expect(p.state).toBe("Idle");
  }
  // The legs and hips are the spin's own.
  c.swing = 20;
  const m = new PlayerDriver().motion(1 / 60, p, c, 0);
  expect(m.upper).toBe("swordSpin");
  expect(m.legs).toBe(1);
  expect(heavyBlow(spin.clip)).toBe(true);
  expect(recipes.swishSpin).toBeTruthy();
});
it("strikes everything round the spin once, each as the blade passes", () => {
  const { c, p, run } = round(-13.6, -19);
  // Bots ahead, to the left, behind and to the right, all in reach.
  const bot = c.targets[1].body;
  const ring = [
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 0],
  ].map(([sx, sz]) => ({ x: p.x + sx * 1.6, z: p.z + sz * 1.6 }));
  c.targets.slice(0, 3).forEach((t, i) => {
    t.body.x = ring[i].x;
    t.body.z = ring[i].z;
  });
  // The fourth: a crate moved round to the right.
  const crate = c.targets[3];
  crate.body.x = ring[3].x;
  crate.body.z = ring[3].z;
  crate.body.y = 0.72;
  p.vx = 6;
  p.stamina = 100;
  // Moving: the heavy spins.
  run(1, "KeyH");
  expect(c.move).toBe(spin);
  expect(bot).toBeDefined();
  const hp = () => c.targets.slice(0, 4).map((t) => t.hp);
  const before = hp();
  const order: number[] = [];
  for (let i = 1; i < spin.ticks; i++) {
    const was = hp();
    run(1);
    hp().forEach((h, k) => h < was[k] && order.push(k));
  }
  // Each struck once, by the blow of its quarter, in the order the blade
  // comes round: ahead, left, behind, right.
  expect(order).toEqual([0, 1, 2, 3]);
  const dealt = Math.round(power * spin.damage);
  hp().forEach((h, k) => expect(before[k] - h, String(k)).toBe(dealt));
});
it("turns the spin a full circle on the left foot, the blade level", () => {
  const at = (t: number) => {
    const pose = sample(clips.swordSpin, t, rig, restPose());
    const s = solve(rig, pose),
      h = hilt(rig, pose);
    return {
      s,
      tip: h.at.map((v, i) => v + h.axis[i] * 1.15) as Vec,
      forward: rotate(s.turn[index.Hips], [0, 0, 1]),
    };
  };
  const start = at(0);
  // The left foot pivots where it stands: within 2 cm all the way round.
  // The right foot leaves the ground for the turn.
  let lifted = 0,
    turned = 0,
    lastYaw = 0;
  for (let i = 0; i <= 100; i++) {
    const t = i / 100,
      a = at(t);
    const foot = a.s.at[index.LeftFoot];
    expect(
      Math.hypot(
        foot[0] - start.s.at[index.LeftFoot][0],
        foot[2] - start.s.at[index.LeftFoot][2],
      ),
      String(t),
    ).toBeLessThan(0.02);
    expect(Math.abs(foot[1] - start.s.at[index.LeftFoot][1])).toBeLessThan(
      0.02,
    );
    if (t > 0.35 && t < 0.7)
      lifted = Math.max(lifted, a.s.at[index.RightFoot][1]);
    // Unwrapped yaw of the hips.
    const yaw = Math.atan2(a.forward[0], a.forward[2]);
    let d = yaw - lastYaw;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turned += d;
    lastYaw = yaw;
  }
  expect(lifted).toBeGreaterThan(0.08);
  // A full turn to the left, and back where it began.
  expect(turned).toBeCloseTo(-2 * Math.PI, 1);
  // At each blow the blade is where the blow strikes, level at the waist
  // or chest, well out from the body.
  spin.hits.forEach((h, i) => {
    const a = at(h / spin.ticks);
    const bearing = (Math.atan2(a.tip[0], a.tip[2]) * 180) / Math.PI;
    let d = bearing - spin.sweep![i];
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    expect(Math.abs(d), String(h)).toBeLessThan(25);
    expect(a.tip[1]).toBeGreaterThan(0.9);
    expect(a.tip[1]).toBeLessThan(1.4);
    expect(Math.hypot(a.tip[0], a.tip[2])).toBeGreaterThan(1.3);
  });
  // The four quarters cover the circle and do not overlap.
  expect(spin.sweep).toEqual([0, -90, -180, -270]);
  expect(spin.arc).toBeCloseTo(Math.cos(Math.PI / 4), 5);
});
it("keeps a walk's heavy the overhead and a run's the spin", () => {
  const walk = running(["KeyW", "KeyX"]);
  expect(Math.hypot(walk.p.vx, walk.p.vz)).toBeLessThan(movingSpeed);
  walk.p.stamina = 100;
  for (let i = 0; i < 30 && !walk.c.move; i++) {
    const k = new Set(walk.held);
    if (!i) k.add("KeyH");
    move(walk.p, k, 0, false);
    walk.c.step(walk.p, k, 0, 0, walk.p);
  }
  expect(walk.c.move).toBe(overhead);
  expect(movesets.Sword).toBe(swordMoves);
});
