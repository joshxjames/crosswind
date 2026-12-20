import { afterEach, beforeEach, expect, it } from "vitest";
import {
  Sling,
  backMount,
  bowPlacement,
  slingTuning,
  slingUpper,
  slungBow,
  type SlingInput,
} from "../../src/sling";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { PlayerDriver } from "../../src/characterMotion";
import { Animator } from "../../src/animator";
import { clips } from "../../src/clips";
import { bowString } from "../../src/archery";
import {
  euler,
  index,
  makeRig,
  rotate,
  solve,
  type Vec,
} from "../../src/skeleton";

const t = slingTuning;
const running: SlingInput = {
  bow: true,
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
  s.step({ ...running, bow: false });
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

// The slung bow against a running figure: the limbs and string stay behind
// the back, clear of the head, and the swinging arms never pass through it.
it("rides behind the back, clear of the head and the swinging arms", () => {
  const rig = makeRig();
  const animator = new Animator(rig);
  // The limb as points from tip to tip through the grip, in bow space.
  const limb: Vec[] = [];
  for (let k = -10; k <= 10; k++) {
    const y = (k / 10) * slungBow.tip;
    limb.push([0, y, -slungBow.brace * (y / slungBow.tip) ** 2]);
  }
  const distance = (p: Vec, a: Vec, b: Vec) => {
    const ab = b.map((v, i) => v - a[i]),
      ap = p.map((v, i) => v - a[i]);
    const k = Math.max(
      0,
      Math.min(
        1,
        (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) /
          (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2),
      ),
    );
    return Math.hypot(...ap.map((v, i) => v - ab[i] * k));
  };
  let nearestArm = Infinity,
    nearestHead = Infinity,
    shallowest = Infinity;
  for (let f = 0; f < 120; f++) {
    const pose = animator.update(1 / 60, { state: "Run", speed: 6 });
    const s = solve(rig, pose),
      m = backMount(rig, s);
    const points = limb.map((p) => {
      const r = rotate(m.turn, p);
      return [m.at[0] + r[0], m.at[1] + r[1], m.at[2] + r[2]] as Vec;
    });
    // How far behind the chest the string side lies, in the chest's frame.
    const chest = s.turn[index.Chest],
      back = rotate(chest, [0, 0, -1]);
    for (const p of [points[0], points[10], points[20]]) {
      const d = p.map((v, i) => v - s.at[index.Chest][i]);
      shallowest = Math.min(
        shallowest,
        d[0] * back[0] + d[1] * back[1] + d[2] * back[2],
      );
    }
    const head = s.at[index.Head];
    const top: Vec = [head[0], head[1] + 0.12, head[2]];
    for (const p of points)
      nearestHead = Math.min(nearestHead, distance(p, head, top));
    for (const [a, b] of [
      [index.LeftUpperArm, index.LeftLowerArm],
      [index.LeftLowerArm, index.LeftHand],
      [index.RightUpperArm, index.RightLowerArm],
      [index.RightLowerArm, index.RightHand],
    ])
      for (const p of points)
        nearestArm = Math.min(nearestArm, distance(p, s.at[a], s.at[b]));
  }
  // The deepest of the figures' backs, hoods and cloaks is 0.23 m.
  expect(shallowest).toBeGreaterThan(0.23);
  // Room for the head and an arm's thickness.
  expect(nearestHead).toBeGreaterThan(0.14);
  expect(nearestArm).toBeGreaterThan(0.07);
});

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
it("keeps the bow in hand on the run once a shot is under way", () => {
  const { p, c, run } = range();
  p.state = "Run";
  p.vz = 6;
  run(1, "Fire");
  run(1);
  expect(c.arrows.length).toBe(1);
  // Recoil and the nock keep it in hand; only after them does it go on
  // the back.
  run(c.reload);
  expect(c.sling.pos).toBe(0);
  run(60);
  expect(c.sling.pos).toBe(1);
  // Slowing to a stop brings it back.
  p.vz = 0;
  run(t.linger + t.draw);
  expect(c.sling.ready).toBe(true);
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
