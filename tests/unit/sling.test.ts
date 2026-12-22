import { afterEach, beforeEach, expect, it } from "vitest";
import {
  Sling,
  backMount,
  bowPlacement,
  slingTuning,
  slingUpper,
  slungApex,
  slungBow,
  type SlingInput,
} from "../../src/sling";
import { figureBody, modelBody, skin } from "./bodyVolume";
import { segment, trunk as torso } from "./torsoDepth";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { PlayerDriver } from "../../src/characterMotion";
import { Animator } from "../../src/animator";
import { clips } from "../../src/clips";
import { bowString } from "../../src/archery";
import {
  conjugate,
  euler,
  index,
  rotate,
  solve,
  type Quat,
  type Vec,
} from "../../src/skeleton";

const t = slingTuning;
const running: SlingInput = {
  weapon: "bow",
  speed: 6,
  grounded: true,
  wants: false,
};
const standing: SlingInput = { ...running, speed: 0 };
function steps(s: Sling, n: number, i: SlingInput) {
  for (let k = 0; k < n; k++) s.step(i);
}

it("slings the bow on the back after a moment of running", () => {
  const s = new Sling();
  steps(s, t.settle - 1, running);
  expect(s.pos).toBe(0);
  expect(s.ready).toBe(true);
  steps(s, 1, running);
  expect(s.pos).toBeGreaterThan(0);
  expect(s.ready).toBe(false);
  // About a third of a second to put it away, the hand-over on the way.
  let last = s.pos,
    handed = 0;
  for (let k = 1; k < t.stow; k++) {
    s.step(running);
    expect(s.pos).toBeGreaterThanOrEqual(last);
    last = s.pos;
    if (s.onBack && !handed) handed = k;
  }
  expect(t.stow / 60).toBeCloseTo(0.3, 1);
  expect(handed).toBeGreaterThan(0);
  expect(s.pos).toBe(1);
  expect(s.onBack).toBe(true);
});
it("does not sling it walking, aiming or in the air", () => {
  const s = new Sling();
  steps(s, 200, { ...running, speed: 3 });
  expect(s.pos).toBe(0);
  steps(s, 200, { ...running, wants: true });
  expect(s.pos).toBe(0);
  steps(s, 200, { ...running, grounded: false });
  expect(s.pos).toBe(0);
});
it("holds steady near the threshold instead of flickering", () => {
  const s = new Sling();
  steps(s, 60, running);
  expect(s.pos).toBe(1);
  // Between the two thresholds nothing changes, whichever way it crosses.
  for (let k = 0; k < 120; k++) {
    s.step({ ...running, speed: k % 2 ? t.on - 0.01 : t.off + 0.01 });
    expect(s.pos).toBe(1);
  }
  // A dip under the lower one shorter than the linger is ignored.
  steps(s, t.linger - 1, standing);
  steps(s, 5, running);
  expect(s.pos).toBe(1);
  // And from in hand, a speed that wavers about the upper threshold does
  // not set it off.
  const h = new Sling();
  for (let k = 0; k < 120; k++)
    h.step({ ...running, speed: k % 4 ? t.on + 0.1 : t.on - 0.1 });
  expect(h.pos).toBe(0);
});
it("draws it from the back on slowing down, and at once when wanted", () => {
  const s = new Sling();
  steps(s, 60, running);
  steps(s, t.linger - 1, standing);
  expect(s.pos).toBe(1);
  steps(s, 1, standing);
  expect(s.pos).toBeLessThan(1);
  steps(s, t.draw, standing);
  expect(s.pos).toBe(0);
  expect(s.ready).toBe(true);
  // Still running, a press brings it straight round.
  steps(s, 60, running);
  s.step({ ...running, wants: true });
  expect(s.pos).toBeLessThan(1);
  steps(s, t.draw, { ...running, wants: true });
  expect(s.ready).toBe(true);
  // In the air it stays where it is.
  steps(s, 60, running);
  steps(s, 60, { ...standing, grounded: false });
  expect(s.pos).toBe(1);
});
it("turns round part way without jumping", () => {
  const s = new Sling();
  steps(s, t.settle + 5, running);
  const mid = s.pos;
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(1);
  s.step({ ...running, wants: true });
  expect(mid - s.pos).toBeCloseTo(1 / t.draw);
});
it("puts the bow back in hand when it is put away", () => {
  const s = new Sling();
  steps(s, 60, running);
  s.step({ ...running, weapon: undefined });
  expect(s.pos).toBe(0);
  // A frame of an enemy's clock advances it by fractions of a tick.
  const f = new Sling();
  for (let k = 0; k < 120; k++) f.step(running, 0.5);
  expect(f.pos).toBe(1);
});
it("leaves the arms to the run while slung and plays the sling between", () => {
  const s = new Sling();
  expect(slingUpper(s)).toBeUndefined();
  steps(s, t.settle + 8, running);
  expect(slingUpper(s)).toEqual({ upper: "bowSling", scrub: s.pos });
  steps(s, 60, running);
  expect(slingUpper(s)).toEqual({});
  expect(clips.bowSling).toBeDefined();
});
it("hands the bow from the palm to the back without a jump", () => {
  const hand = { at: [0.3, 1.2, 0.4] as Vec, turn: euler(0, 0, 0) };
  const back = { at: [0, 1.3, -0.4] as Vec, turn: euler(0, 180, 30) };
  expect(bowPlacement(0, hand, back)).toEqual(hand);
  expect(bowPlacement(1, hand, back)).toEqual(back);
  let last = bowPlacement(0, hand, back).at;
  for (let k = 1; k <= 100; k++) {
    const at = bowPlacement(k / 100, hand, back).at;
    expect(Math.hypot(...at.map((v, i) => v - last[i]))).toBeLessThan(0.05);
    last = at;
  }
});

// The slung bow against each figure's skinned body as it runs: worn across
// the body in the steep carry, the string lying on the chest and the stave
// outside the back, the head and the left arm through the bow and the right
// arm not, the top limb up close beside the head without touching it or a
// swinging arm. Each figure in what it wears on its head: the hood, or the
// hair, beard and buns of the townsfolk.
it("is worn steeply across the body, string on the chest and head and arm through", () => {
  const b = slungBow;
  // The bow as it is worn, in its own frame: the flexed limbs from tip to
  // tip through the grip, and the string from each tip to its apex.
  const limb: Vec[] = [],
    string: Vec[] = [];
  const apex = slungApex();
  for (let k = -12; k <= 12; k++) {
    const y = (k / 12) * b.tip,
      tip: Vec = [0, Math.sign(y) * b.tip, -b.brace * b.flex];
    limb.push([0, y, -b.brace * b.flex * (y / b.tip) ** 2]);
    const u = Math.abs(k / 12);
    const from = k < 0 ? [0, -b.tip, tip[2]] : tip;
    string.push(apex.map((v, i) => v + (from[i] - v) * u) as Vec);
  }
  // Whether a segment passes through the bow: crosses its plane inside the
  // loop of stave and string.
  const through = (m: { at: Vec; turn: Quat }, p: Vec, q: Vec) => {
    const inv = conjugate(m.turn);
    const l = (v: Vec) => rotate(inv, v.map((x, i) => x - m.at[i]) as Vec);
    const a = l(p),
      c = l(q);
    if (Math.sign(a[0]) === Math.sign(c[0])) return false;
    const k = a[0] / (a[0] - c[0]),
      y = a[1] + (c[1] - a[1]) * k,
      z = a[2] + (c[2] - a[2]) * k;
    if (Math.abs(y) >= b.tip) return false;
    const stave = -b.brace * b.flex * (y / b.tip) ** 2;
    const u =
      y > b.apex
        ? (y - b.apex) / (b.tip - b.apex)
        : (b.apex - y) / (b.tip + b.apex);
    const str = apex[2] + (-b.brace * b.flex - apex[2]) * u;
    return z < stave && z > str;
  };
  for (const body of [
    modelBody("ranger"),
    modelBody("rangerf"),
    modelBody("peasant", undefined, ["hair", "beard"]),
    modelBody("peasantf", undefined, ["hair"]),
    modelBody("peasantf", undefined, ["buns"]),
    figureBody(),
  ]) {
    const animator = new Animator(body.rig),
      imported = body.name !== "procedural",
      hooded = body.name.startsWith("ranger");
    // The head and what is worn on it: the vertices the head bone carries.
    const crown = body.rest.flatMap((_, i) => {
      let best = 0;
      for (let k = 1; k < 4; k++)
        if (body.weights[i * 4 + k] > body.weights[i * 4 + best]) best = k;
      return body.joints[i * 4 + best] === index.Head ? [i] : [];
    });
    let inside = -1,
      off = 0,
      stave = -1,
      head = Infinity,
      near = Infinity,
      arm = Infinity;
    for (let f = 0; f < 100; f++) {
      // Standing for the first frames, the arms hanging, then running.
      const standing = f < 10;
      const pose = animator.update(
        1 / 60,
        standing ? { state: "Idle", speed: 0 } : { state: "Run", speed: 6 },
      );
      if ((f > 2 && f < 50) || f % 3) continue;
      const s = solve(body.rig, pose),
        m = backMount(body.rig, s),
        trunk = torso(body, s);
      const world = (v: Vec) => {
        const r = rotate(m.turn, v);
        return [m.at[0] + r[0], m.at[1] + r[1], m.at[2] + r[2]] as Vec;
      };
      const limbs = limb.map(world),
        strings = string.map(world);
      for (const p of strings) inside = Math.max(inside, trunk.depth(p));
      off = Math.min(off, trunk.depth(world(apex)));
      for (const p of limbs) stave = Math.max(stave, trunk.depth(p));
      // Steep: the bow leans 22 to 32 degrees from upright seen from
      // behind, standing and running.
      const axis = rotate(m.turn, [0, 1, 0]);
      const lean = (Math.atan2(Math.abs(axis[0]), axis[1]) * 180) / Math.PI;
      expect(lean, body.name).toBeGreaterThan(22);
      expect(lean, body.name).toBeLessThan(32);
      expect(axis[0], body.name).toBeGreaterThan(0);
      const top: Vec = [...s.at[index.Head]];
      top[1] += 0.14;
      const hair = crown.map((i) => skin(body, s, i));
      for (const p of [...limbs, ...strings])
        for (const h of hair)
          near = Math.min(
            near,
            Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]),
          );
      for (const p of [...limbs, ...strings]) {
        head = Math.min(head, segment(p, s.at[index.Head], top));
        for (const [a, c] of [
          [index.LeftUpperArm, index.LeftLowerArm],
          [index.LeftLowerArm, index.LeftHand],
          [index.RightUpperArm, index.RightLowerArm],
          [index.RightLowerArm, index.RightHand],
        ])
          arm = Math.min(arm, segment(p, s.at[a], s.at[c]));
      }
      // The body up through the neck and the left arm go through the bow
      // (the arm hanging at the side, down to the fingers: the bow's lower
      // limb now rides steeply by the hip, so it is the hand that is in the
      // loop; running, the hand swings up above the lower limb); the right
      // arm and the legs do not.
      const goes = (...chain: Vec[]) =>
        chain.slice(1).some((v, i) => through(m, chain[i], v));
      const j = (...bones: number[]) => bones.map((k) => s.at[k]);
      // The generated figure is checked for the head and the arms only:
      // its outfit has a broad shoulder cape and collar that stand well out
      // from its chest, and the string lies over them.
      if (!imported) continue;
      expect(
        goes(...j(index.Spine, index.Chest, index.Neck, index.Head), top),
      ).toBe(true);
      if (standing) {
        const [elbow, wrist] = j(index.LeftLowerArm, index.LeftHand);
        const along = wrist.map((v, i) => v - elbow[i]),
          reach = (0.15 * body.rig.scale) / Math.hypot(...along);
        const fingers = wrist.map((v, i) => v + along[i] * reach) as Vec;
        expect(
          goes(...j(index.LeftUpperArm, index.LeftLowerArm), wrist, fingers),
          body.name,
        ).toBe(true);
      }
      expect(
        goes(...j(index.RightUpperArm, index.RightLowerArm, index.RightHand)),
        body.name,
      ).toBe(false);
      for (const leg of [index.LeftUpperLeg, index.RightUpperLeg])
        expect(goes(...j(leg, leg + 1, leg + 2)), body.name).toBe(false);
    }
    expect(head, body.name).toBeGreaterThan(0.12);
    expect(arm, body.name).toBeGreaterThan(0.04);
    // Close by the head but clear of it: the nearest of the bow within a
    // few centimetres of the hood (or the hair), and never on it.
    expect(near, body.name).toBeGreaterThan(hooded ? 0.03 : 0.02);
    expect(near, body.name).toBeLessThan(hooded ? 0.08 : 0.1);
    if (!imported) continue;
    // On the chest, not in it: the string's deepest point no more than a
    // fold of cloth in, its apex resting on the chest within a few
    // centimetres.
    expect(inside, body.name).toBeLessThan(0.017);
    expect(off, body.name).toBeGreaterThan(-0.07);
    // The stave outside the back and the shoulder.
    expect(stave, body.name).toBeLessThan(0.002);
  }
}, 30_000);

// The sling in play, through the combat tick.
beforeEach(restoreRange);
afterEach(restoreRange);
function range() {
  const p = { ...spawn(), x: -19, z: -17 };
  const c = new Combat();
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 10);
  c.equip(bowSlot);
  const run = (n: number, ...keys: string[]) => {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(keys), 0, 0, { x: -19, y: 1.2, z: -20 });
  };
  return { p, c, run };
}
it("slings the player's bow on the run and draws it back to shoot", () => {
  const { p, c, run } = range();
  const d = new PlayerDriver();
  p.state = "Run";
  p.vz = 6;
  run(60);
  expect(c.sling.pos).toBe(1);
  expect(d.motion(1 / 60, p, c, 0).upper).toBeUndefined();
  // The arrow comes off the string while the bow is on the back.
  expect(bowString(c).arrow).toBe(false);
  // Holding attack brings it round first, then draws.
  run(1, "Fire");
  expect(c.pulling).toBe(true);
  expect(c.draw).toBe(0);
  run(1, "Fire");
  expect(d.motion(1 / 60, p, c, 0).upper).toBe("bowSling");
  run(t.draw, "Fire");
  expect(c.sling.ready).toBe(true);
  expect(c.draw).toBeGreaterThan(0);
  expect(bowString(c).arrow).toBe(true);
  expect(d.motion(1 / 60, p, c, 0).upper).toBe("bowDraw");
  // Held, it stays in hand however long the run goes on.
  run(120, "Fire");
  expect(c.sling.pos).toBe(0);
  expect(c.arrows.length).toBe(0);
  run(1);
  expect(c.arrows.length).toBe(1);
});
it("does not lose a tap made with the bow on the back", () => {
  const { p, c, run } = range();
  p.state = "Run";
  p.vz = 6;
  run(60);
  expect(c.sling.pos).toBe(1);
  run(1, "Fire");
  run(1);
  // Waiting for the bow to come round, the shot goes as soon as it is in
  // hand.
  expect(c.arrows.length).toBe(0);
  run(t.draw + 2);
  expect(c.arrows.length).toBe(1);
  expect(c.loose).toBe("bowRunShot");
});
it("brings the bow round when aiming, and only then looses", () => {
  const { p, c, run } = range();
  p.state = "Run";
  p.vz = 6;
  run(60);
  // Aim and attack together from the back: no arrow from the back.
  run(1, "Aim", "Fire");
  expect(c.arrows.length).toBe(0);
  run(t.draw + 1, "Aim", "Fire");
  run(1, "Aim");
  expect(c.arrows.length).toBe(1);
});
it("keeps the bow in hand on the run once drawn, and slings it on a sprint", () => {
  const { p, c, run } = range();
  c.unsheathe();
  p.state = "Run";
  p.vz = 6;
  run(1, "Fire");
  run(1);
  expect(c.arrows.length).toBe(1);
  // Recoil and the nock keep it in hand, and so does the run after them.
  run(c.reload);
  expect(c.sling.pos).toBe(0);
  run(60);
  expect(c.sling.pos).toBe(0);
  // A sprint puts it on the back.
  p.state = "Sprint";
  p.vz = 8;
  run(60);
  expect(c.sling.pos).toBe(1);
  // Slowing to a stop leaves it there.
  p.state = "Idle";
  p.vz = 0;
  run(t.linger + t.draw);
  expect(c.sling.pos).toBe(1);
});
it("nocks an arrow picked up on the run once the bow is round", () => {
  const { p, c, run } = range();
  p.state = "Run";
  p.vz = 6;
  c.ammo.loaded = 0;
  c.ammo.reserve = 0;
  run(60);
  expect(c.sling.pos).toBe(1);
  // Arrows come into the quiver while the bow is on the back.
  c.ammo.reserve = 5;
  run(5);
  expect(c.reload).toBe(0);
  run(1, "Fire");
  expect(c.feedback).not.toBe("No arrows");
  run(t.draw + 1, "Fire");
  expect(c.reload).toBeGreaterThan(0);
  run(c.reload + 2, "Fire");
  expect(c.draw).toBeGreaterThan(0);
});
