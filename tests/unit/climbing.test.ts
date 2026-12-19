import { expect, it } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids } from "../../src/world";
import {
  climbGap,
  facade,
  hangDrop,
  holds,
  jumpReach,
  reachUp,
  standoff,
  storey,
  storeyed,
  strips,
} from "../../src/holds";
import {
  climbTicks,
  descendTicks,
  leap,
  mantleTicks,
  settleTicks,
  shimmyLead,
  shimmyStep,
  shimmyTicks,
  shimmyTrail,
} from "../../src/traversal";
import { Animator, sample } from "../../src/animator";
import { clips } from "../../src/clips";
import { gripHands, PlayerDriver } from "../../src/characterMotion";
import { Combat } from "../../src/combat";
import { index, makeRig, restPose, solve } from "../../src/skeleton";

const keys = (...k: string[]) => new Set(k);
// Facing west at the yard's west tower: 6 m tall, a storey ledge at 3 m.
const tower = () => ({ ...spawn(), x: -9, z: 1.6 });
function run(p: Player, k: Set<string>, ticks: number, jump = false) {
  for (let i = 0; i < ticks; i++) move(p, k, 0, jump && i === 0);
}
// Jump at the wall in front and catch the first hold.
function catchFirst(p: Player) {
  run(p, keys("KeyE", "KeyW"), 1, true);
  for (let i = 0; i < 60 && !p.tr.grip; i++)
    move(p, keys("KeyE", "KeyW"), 0, false);
}
// Run until the current climbing move ends, recording the height each tick.
function finish(p: Player, k: Set<string>) {
  const ys: number[] = [];
  for (let i = 0; i < 200 && p.tr.grip?.move; i++) {
    move(p, k, 0, false);
    ys.push(p.y);
  }
  return ys;
}
it("puts a ledge at every storey of a tall building, and only the top elsewhere", () => {
  const tall = box(0, 9, 0, 10, 18, 10, "#fff");
  expect(facade(tall)).toBe(true);
  expect(storeyed(tall)).toBe(true);
  const h = holds(tall);
  expect(h.at(-1)).toBe(18);
  expect(h).toHaveLength(6);
  for (let i = 1; i < h.length; i++)
    expect(h[i] - h[i - 1]).toBeLessThanOrEqual(storey + 1e-9);
  // An awkward height still gets evenly spaced ledges within one storey.
  const odd = holds(box(0, 5, 0, 6, 10, 6, "#fff"));
  expect(odd.at(-1)).toBe(10);
  for (let i = 1; i < odd.length; i++)
    expect(odd[i] - odd[i - 1]).toBeLessThanOrEqual(storey);
  // A box a jump reaches the top of, or a thin pole, has only its top edge.
  // Ramps and features none.
  expect(holds(box(0, 1, 0, 2, 2, 2, "#fff"))).toEqual([2]);
  expect(holds(box(0, 2, 0, 6, 4, 6, "#fff"))).toEqual([4]);
  expect(holds(box(0, 4, 0, 0.3, 8, 0.3, "#fff"))).toEqual([8]);
  expect(holds({ ...box(0, 1, 0, 2, 2, 2, "#fff"), angle: 0.3 })).toEqual([]);
  // A narrow tall wall, such as a gate pier, is climbable too.
  expect(holds(box(0, 3, 0, 1, 6, 2, "#fff"))).toEqual([3, 6]);
  // Each storey ledge is drawn as four thin bands around the building.
  expect(strips(tall)).toHaveLength(4 * 5);
  expect(strips(box(0, 1, 0, 2, 2, 2, "#fff"))).toEqual([]);
});
it("spaces ledges in reach for any height of wall", () => {
  for (let height = 0.5; height <= 40; height += 0.37) {
    const b = box(0, height / 2 + 1, 0, 8, height, 8, "#fff"),
      base = 1,
      h = holds(b);
    // The first hold is in reach of a jump from the foot of the wall...
    expect(h[0] - base, "height " + height).toBeLessThanOrEqual(jumpReach);
    // ...each is one climbing move from the last...
    for (let i = 1; i < h.length; i++)
      expect(h[i] - h[i - 1]).toBeLessThanOrEqual(Math.min(storey, climbGap));
    // ...and the top edge is always the last, to pull up onto.
    expect(h.at(-1)).toBeCloseTo(base + height, 9);
  }
  // A running jump really does catch a hold that high.
  expect(jumpReach).toBeLessThanOrEqual(reachUp + 8 ** 2 / 40 - 0.05);
});
it("catches the first ledge with both hands, then steps up ledge to ledge", () => {
  // Standing, the 3 m ledge is out of reach: E and W do nothing.
  const p = tower();
  run(p, keys("KeyE", "KeyW"), 60);
  expect(p.tr.grip).toBeNull();
  expect(p.y).toBe(0);
  // A jump catches it. The body hangs in against the wall below the ledge
  // and holds still a moment before it will move.
  catchFirst(p);
  expect(p.tr.grip?.hold).toBeCloseTo(3);
  for (let i = 0; i < 30 && p.tr.grip?.path.length; i++)
    move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.y).toBeCloseTo(3 - hangDrop);
  expect(p.z).toBeCloseTo(2 - standoff);
  expect(p.x).toBe(-9);
  for (let i = 0; i < settleTicks; i++) {
    move(p, keys("KeyE", "KeyW"), 0, false);
    expect(p.tr.grip?.move).toBeUndefined();
    expect(p.state).toBe("LedgeHang");
  }
  // Then W starts one timed leap up to the roof edge at 6 m: load against
  // the wall, spring off and catch the next ledge, in under a second.
  const stamina = p.stamina,
    hangZ = p.z;
  move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.state).toBe("Climb");
  const m = p.tr.grip!.move!;
  expect(m).toMatchObject({ kind: "up", release: 3, grab: 6 });
  expect(m.ticks).toBe(climbTicks);
  expect(climbTicks / 60).toBeGreaterThanOrEqual(0.8);
  expect(climbTicks / 60).toBeLessThanOrEqual(0.9);
  expect(p.stamina).toBeLessThan(stamina - 5 + 0.01);
  const ys = [p.y],
    zs = [p.z];
  for (let i = 0; i < 200 && p.tr.grip?.move; i++) {
    move(p, keys("KeyE"), 0, false);
    ys.push(p.y);
    zs.push(p.z);
  }
  expect(ys.length).toBe(climbTicks + 1);
  const at = (k: number) => Math.round(climbTicks * k),
    load = at(leap.load),
    apex = at(leap.apex),
    hang = 6 - hangDrop;
  const steps = ys.slice(1).map((y, i) => y - ys[i]);
  // Loading, the body barely rises.
  expect(ys[load] - ys[0]).toBeGreaterThan(0);
  expect(ys[load] - ys[0]).toBeLessThan(0.2);
  // The flight does nearly all the rising, fastest in the middle, and
  // never drops on the way up.
  for (let i = 1; i <= apex; i++) expect(steps[i - 1]).toBeGreaterThan(-1e-9);
  expect(ys[apex] - ys[load]).toBeGreaterThan(2.6);
  const fastest = Math.max(...steps);
  expect(steps.indexOf(fastest)).toBeGreaterThan(load);
  expect(steps.indexOf(fastest)).toBeLessThan(apex);
  expect(fastest).toBeGreaterThan(4 * Math.max(...steps.slice(0, load)));
  for (const d of steps) expect(Math.abs(d)).toBeLessThan(0.3);
  // It springs out from the wall in flight and comes back in, never closer
  // to the wall than the hang.
  expect(Math.min(...zs.slice(load, apex))).toBeLessThan(hangZ - 0.1);
  for (const z of zs) expect(z).toBeLessThanOrEqual(hangZ + 1e-9);
  // A small overshoot past the new hang at the top, then it settles.
  const peak = Math.max(...ys);
  expect(peak - hang).toBeGreaterThan(0.05);
  expect(peak - hang).toBeLessThan(0.15);
  expect(Math.abs(ys.indexOf(peak) - apex)).toBeLessThanOrEqual(3);
  for (const y of ys.slice(at(leap.settle)))
    expect(Math.abs(y - hang)).toBeLessThan(0.01);
  expect(p.y).toBeCloseTo(hang);
  expect(p.z).toBeCloseTo(hangZ);
  move(p, keys("KeyE"), 0, false);
  expect(p.state).toBe("LedgeHang");
  // At the top, W pulls up onto the roof over one timed move.
  move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.state).toBe("Mantle");
  expect(p.tr.grip?.move?.ticks).toBe(mantleTicks);
  for (let i = 0; i < 80 && !p.grounded; i++)
    move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.grounded).toBe(true);
  expect(p.y).toBeCloseTo(6);
  expect(p.z).toBeGreaterThan(2);
});
it("chains moves while W is held, stepping with alternate legs", () => {
  // A 12 m block: ledges at 3, 6 and 9, and the roof at 12.
  const block = box(100, 6, 100, 8, 12, 8, "#fff");
  solids.push(block);
  try {
    expect(holds(block)).toEqual([3, 6, 9, 12]);
    const p = { ...spawn(), x: 100, z: 95.6 };
    catchFirst(p);
    const legs: number[] = [];
    let ticks = 0,
      between = 0,
      seen: unknown;
    for (; ticks < 600 && !p.grounded; ticks++) {
      move(p, keys("KeyE", "KeyW"), 0, false);
      const m = p.tr.grip?.move;
      if (m && m !== seen) legs.push(m.leg);
      seen = m;
      // After the first catch, the climber never stops to hang.
      if (legs.length && p.state === "LedgeHang") between++;
    }
    expect(p.y).toBeCloseTo(12);
    expect(between).toBe(0);
    // Three steps up and the pull over the top, legs alternating.
    expect(legs).toHaveLength(4);
    for (let i = 1; i < legs.length; i++) expect(legs[i]).toBe(-legs[i - 1]);
    expect(ticks).toBeLessThan(settleTicks + 3 * climbTicks + mantleTicks + 40);
  } finally {
    solids.splice(solids.indexOf(block), 1);
  }
});
it("keeps a leap to a straight line when something behind is in the way of its arc", () => {
  // A thin screen just behind a climber hanging at the 3 m ledge: clear of
  // the hang and the straight line up, but in the way of the push out.
  const block = box(100, 6, 100, 8, 12, 8, "#fff"),
    screen = box(100, 3.75, 95.24, 2, 2.5, 0.06, "#fff");
  solids.push(block, screen);
  try {
    const p = { ...spawn(), x: 100, z: 95.6 };
    catchFirst(p);
    run(p, keys("KeyE"), 30);
    move(p, keys("KeyE", "KeyW"), 0, false);
    const m = p.tr.grip!.move!;
    finish(p, keys("KeyE"));
    expect(m.plain).toBe(true);
    expect(p.tr.grip?.hold).toBe(6);
    expect(p.y).toBeCloseTo(6 - hangDrop);
  } finally {
    solids.splice(solids.indexOf(block), 1);
    solids.splice(solids.indexOf(screen), 1);
  }
});
it("takes a tap of W during a move as the next move", () => {
  const block = box(100, 6, 100, 8, 12, 8, "#fff");
  solids.push(block);
  try {
    const p = { ...spawn(), x: 100, z: 95.6 };
    catchFirst(p);
    run(p, keys("KeyE"), 30);
    move(p, keys("KeyE", "KeyW"), 0, false);
    expect(p.tr.grip?.hold).toBe(6);
    // Let go of W, then tap it again part way through.
    run(p, keys("KeyE"), 10);
    move(p, keys("KeyE", "KeyW"), 0, false);
    finish(p, keys("KeyE"));
    move(p, keys("KeyE"), 0, false);
    expect(p.state).toBe("Climb");
    expect(p.tr.grip?.hold).toBe(9);
  } finally {
    solids.splice(solids.indexOf(block), 1);
  }
});
it("climbs down the same way with S, then lets go", () => {
  const p = tower();
  catchFirst(p);
  run(p, keys("KeyE"), 30);
  move(p, keys("KeyE", "KeyW"), 0, false);
  finish(p, keys("KeyE"));
  expect(p.y).toBeCloseTo(6 - hangDrop);
  // Down one ledge with S, smoothly.
  move(p, keys("KeyE", "KeyS"), 0, false);
  expect(p.tr.grip?.move).toMatchObject({ kind: "down", ticks: descendTicks });
  const ys = finish(p, keys("KeyE"));
  expect(ys.length).toBe(descendTicks);
  for (let i = 1; i < ys.length; i++) {
    expect(ys[i]).toBeLessThanOrEqual(ys[i - 1] + 1e-9);
    expect(ys[i - 1] - ys[i]).toBeLessThan(0.12);
  }
  run(p, keys("KeyE"), 2);
  expect(p.y).toBeCloseTo(3 - hangDrop);
  expect(p.state).toBe("LedgeHang");
  // No ledge below that: S lets go.
  move(p, keys("KeyE", "KeyS"), 0, false);
  expect(p.tr.grip).toBeNull();
});
it("finishes a move once started, but C still lets go", () => {
  const p = tower();
  catchFirst(p);
  run(p, keys("KeyE"), 30);
  move(p, keys("KeyE", "KeyW"), 0, false);
  // Releasing every key part way does not drop the climber.
  run(p, keys(), 10);
  expect(p.tr.grip?.move).toBeDefined();
  move(p, keys("KeyC"), 0, false);
  expect(p.tr.grip).toBeNull();
});
it("cannot climb a blank pole with no ledge in reach", () => {
  // A thin 5 m pole: one hold, at the top, out of reach of a jump.
  const column = box(30, 2.5, 30, 0.4, 5, 0.4, "#fff");
  solids.push(column);
  try {
    expect(storeyed(column)).toBe(false);
    const p = { ...spawn(), x: 30, z: 29.4 };
    run(p, keys("KeyE", "KeyW"), 1, true);
    run(p, keys("KeyE", "KeyW"), 120);
    expect(p.tr.grip).toBeNull();
    expect(p.y).toBe(0);
    expect(5).toBeGreaterThan(jumpReach);
  } finally {
    solids.splice(solids.indexOf(column), 1);
  }
});
it("hangs at a ledge when the next one is too far to reach", () => {
  // A thin 7 m wall flush with the face of a 3 m step: from the step's
  // top the wall's top is more than one climbing move away.
  const step = box(40, 1.5, 40, 4, 3, 4, "#fff"),
    pillar = box(40, 3.5, 38.2, 4, 7, 0.4, "#fff");
  solids.push(step, pillar);
  try {
    expect(7 - 3).toBeGreaterThan(climbGap);
    const p = { ...spawn(), x: 40, z: 37.4 };
    catchFirst(p);
    run(p, keys("KeyE"), 30);
    expect(p.tr.grip?.hold).toBeCloseTo(3);
    run(p, keys("KeyE", "KeyW"), 30);
    expect(p.state).toBe("LedgeHang");
    expect(p.tr.grip?.hold).toBeCloseTo(3);
  } finally {
    solids.splice(solids.indexOf(step), 1);
    solids.splice(solids.indexOf(pillar), 1);
  }
});

// Draw the player as the renderer does: the driver, the animator, then the
// hands fitted to the ledge. Returns joint positions in world space.
function figure() {
  const rig = makeRig(),
    animator = new Animator(rig),
    driver = new PlayerDriver(),
    combat = new Combat();
  return (p: Player) => {
    const motion = driver.motion(1 / 60, p, combat, 0);
    const pose = animator.update(1 / 60, motion);
    const clip = solve(rig, pose).at;
    gripHands(rig, pose, p);
    const s = solve(rig, pose).at;
    // Whether the grip holds a hand, rather than leaving it to the clip.
    const held = (bone: number) =>
      Math.hypot(...[0, 1, 2].map((i) => s[bone][i] - clip[bone][i])) > 1e-6;
    // Facing +z: character space is world space moved to the feet.
    const at = (bone: number) => ({
      x: p.x + s[bone][0],
      y: p.y + s[bone][1],
      z: p.z + s[bone][2],
    });
    return { motion, at, held, label: animator.label };
  };
}
it("hangs from the first ledge with both hands on the ledge strip", () => {
  const draw = figure(),
    p = tower();
  catchFirst(p);
  for (let i = 0; i < 40; i++) {
    move(p, keys("KeyE"), 0, false);
    draw(p);
  }
  const { at, label } = draw(p);
  expect(label).toBe("ledge");
  for (const hand of [index.LeftHand, index.RightHand]) {
    // At the ledge height, on the strip that stands out from the face.
    expect(at(hand).y).toBeCloseTo(3.02, 2);
    expect(at(hand).z).toBeGreaterThan(2 - 0.12);
    expect(at(hand).z).toBeLessThan(2);
  }
  // The body hangs below the ledge with the arms nearly straight.
  expect(at(index.Head).y).toBeLessThan(3);
  expect(at(index.RightHand).x - at(index.LeftHand).x).toBeCloseTo(0.4, 2);
});
it("leaps for the next ledge: both feet push, both hands fly free, the leading hand catches first", () => {
  const block = box(100, 6, 100, 8, 12, 8, "#fff");
  solids.push(block);
  try {
    const draw = figure(),
      p = { ...spawn(), x: 100, z: 95.6 };
    catchFirst(p);
    for (let i = 0; i < 30; i++) {
      move(p, keys("KeyE"), 0, false);
      draw(p);
    }
    const hands = [index.LeftHand, index.RightHand],
      feet = [index.LeftFoot, index.RightFoot];
    const leads: number[] = [];
    for (let n = 0; n < 2; n++) {
      // The feet as they rest on the wall in the hang.
      const rest = draw(p);
      const hangFeet = feet.map((f) => rest.at(f).y - p.y);
      move(p, keys("KeyE", "KeyW"), 0, false);
      const m = p.tr.grip!.move!;
      const side = m.leg < 0 ? "Left" : "Right",
        lead = m.leg < 0 ? index.LeftHand : index.RightHand,
        trail = m.leg < 0 ? index.RightHand : index.LeftHand;
      let loaded = false,
        flew = 0,
        first = 0;
      for (let i = 0; i < m.ticks; i++) {
        const { motion, at, held, label } = draw(p);
        expect(motion.state).toBe("Leap" + side);
        expect(motion.step).toBeCloseTo(m.tick / m.ticks, 9);
        if (m.tick > 8) expect(label).toBe("leap" + side);
        const k = m.tick / m.ticks;
        // Loading: both hands still on the old ledge.
        if (k < leap.letGo[0] - 0.1)
          for (const hand of hands) {
            expect(held(hand)).toBe(true);
            expect(at(hand).y).toBeCloseTo(m.release + 0.02, 1);
          }
        // Loaded: knees up, both feet planted high on the wall.
        if (m.tick === Math.round(m.ticks * leap.load)) {
          loaded = true;
          feet.forEach((f, j) =>
            expect(at(f).y - p.y - hangFeet[j]).toBeGreaterThan(0.25),
          );
        }
        // In flight both hands are off, reaching up above the head.
        if (k > leap.letGo[1] + 0.02 && k < leap.lead) {
          flew++;
          for (const hand of hands) {
            expect(held(hand)).toBe(false);
            expect(at(hand).y).toBeGreaterThan(at(index.Head).y);
            expect(at(hand).y).toBeGreaterThan(m.release + 0.3);
          }
        }
        // The leading hand catches first, the other a moment later.
        if (k > leap.lead && k < leap.trail) {
          expect(held(lead)).toBe(true);
          expect(held(trail)).toBe(false);
          if (k > leap.lead + 0.08) {
            first++;
            expect(at(lead).y).toBeCloseTo(m.grab + 0.02, 1);
          }
        }
        move(p, keys("KeyE"), 0, false);
      }
      expect(loaded).toBe(true);
      expect(flew).toBeGreaterThan(8);
      expect(first).toBeGreaterThan(0);
      // At the end both hands hold the next ledge and the body hangs.
      const { at, held } = draw(p);
      for (const hand of hands) {
        expect(held(hand)).toBe(true);
        expect(at(hand).y).toBeCloseTo(m.grab + 0.02, 1);
      }
      expect(p.y).toBeCloseTo(m.grab - hangDrop, 9);
      leads.push(m.leg);
    }
    // The leading hand alternates from leap to leap.
    expect(leads[1]).toBe(-leads[0]);
  } finally {
    solids.splice(solids.indexOf(block), 1);
  }
});
it("keeps hold of a caught ledge with no key held, until told to let go", () => {
  const block = box(100, 6, 100, 8, 12, 8, "#fff");
  solids.push(block);
  try {
    const caught = () => {
      const p = { ...spawn(), x: 100, z: 95.6 };
      catchFirst(p);
      return p;
    };
    // Twelve seconds hanging with nothing pressed: still on the ledge, in
    // the same place, and hanging costs no stamina.
    const p = caught(),
      stamina = p.stamina;
    run(p, keys(), 30);
    const y = p.y;
    run(p, keys(), 60 * 12);
    expect(p.tr.grip).toBeTruthy();
    expect(p.state).toBe("LedgeHang");
    expect(p.y).toBeCloseTo(y, 9);
    expect(p.stamina).toBe(stamina);
    // W climbs without E held too.
    move(p, keys("KeyW"), 0, false);
    expect(p.tr.grip?.move?.kind).toBe("up");
    // C lets go.
    const c = caught();
    run(c, keys(), 60);
    move(c, keys("KeyC"), 0, false);
    expect(c.tr.grip).toBeNull();
    expect(c.state).toBe("Fall");
    // S at the lowest ledge lets go.
    const s = caught();
    run(s, keys(), 60);
    move(s, keys("KeyS"), 0, false);
    expect(s.tr.grip).toBeNull();
    // Space jumps away from the wall.
    const j = caught();
    run(j, keys(), 60);
    move(j, keys(), 0, true);
    expect(j.tr.grip).toBeNull();
    expect(j.vz).toBeLessThan(0);
    expect(j.vy).toBeGreaterThan(0);
  } finally {
    solids.splice(solids.indexOf(block), 1);
  }
});
it("shimmies hand over hand in timed steps, and chains them while D is held", () => {
  const block = box(100, 6, 100, 8, 12, 8, "#fff");
  solids.push(block);
  try {
    const draw = figure(),
      p = { ...spawn(), x: 100, z: 95.6 };
    catchFirst(p);
    for (let i = 0; i < 30; i++) {
      move(p, keys(), 0, false);
      draw(p);
    }
    const ledge = 3.02,
      x0 = p.x,
      y0 = p.y;
    // D starts one step to the right, led by the right hand.
    move(p, keys("KeyD"), 0, false);
    const m = p.tr.grip!.move!;
    expect(m).toMatchObject({ kind: "shimmy", ticks: shimmyTicks, leg: 1 });
    expect(m.to.x - m.from.x).toBeCloseTo(shimmyStep, 9);
    expect(p.state).toBe("Shimmy");
    const xs = [p.x];
    let leadOff = 0,
      trailOff = 0;
    for (let i = 0; i < shimmyTicks; i++) {
      const { motion, at, label } = draw(p);
      expect(motion.state).toBe("ShimmyRight");
      expect(label).toBe("shimmyRight");
      expect(motion.step).toBeCloseTo(m.tick / m.ticks, 9);
      const right = at(index.RightHand),
        left = at(index.LeftHand);
      const up = (h: { y: number }) => h.y - ledge > 0.02;
      // Never both hands off the ledge at once.
      expect(up(right) && up(left)).toBe(false);
      if (up(right)) leadOff++;
      if (up(left)) trailOff++;
      const k = m.tick / m.ticks;
      if (Math.abs(k - (shimmyLead[0] + shimmyLead[1]) / 2) < 0.02) {
        // The right hand is up and on its way; the left holds where it was.
        expect(up(right)).toBe(true);
        expect(left.y).toBeCloseTo(ledge, 1);
        expect(left.x).toBeCloseTo(x0 - 0.2, 1);
      }
      if (Math.abs(k - 0.5) < 0.02) {
        // The body slides under hands that both grip the ledge, the right
        // one a step further along.
        expect(right.y).toBeCloseTo(ledge, 1);
        expect(left.y).toBeCloseTo(ledge, 1);
        expect(right.x).toBeCloseTo(x0 + 0.2 + shimmyStep, 1);
        expect(left.x).toBeCloseTo(x0 - 0.2, 1);
      }
      if (Math.abs(k - (shimmyTrail[0] + shimmyTrail[1]) / 2) < 0.02) {
        expect(up(left)).toBe(true);
        expect(right.y).toBeCloseTo(ledge, 1);
      }
      move(p, keys(), 0, false);
      xs.push(p.x);
      expect(p.y).toBeCloseTo(y0, 9);
    }
    expect(leadOff).toBeGreaterThan(5);
    expect(trailOff).toBeGreaterThan(5);
    // The body moves smoothly the length of one step, never backwards.
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1] - 1e-9);
      expect(xs[i] - xs[i - 1]).toBeLessThan(0.06);
    }
    expect(p.x).toBeCloseTo(x0 + shimmyStep, 9);
    // With no key held the step ends in a hang, both hands on the ledge.
    expect(p.tr.grip?.move).toBeUndefined();
    expect(p.state).toBe("LedgeHang");
    const { at } = draw(p);
    expect(at(index.RightHand).x - at(index.LeftHand).x).toBeCloseTo(0.4, 1);
    // Holding D chains steps without a pause between them.
    const start = p.x;
    let hung = 0,
      steps = 0,
      seen: unknown;
    for (let i = 0; i < 3 * shimmyTicks; i++) {
      move(p, keys("KeyD"), 0, false);
      const mv = p.tr.grip?.move;
      if (mv && mv !== seen) steps++;
      seen = mv;
      if (!mv) hung++;
    }
    expect(steps).toBe(3);
    expect(hung).toBe(0);
    expect(p.x).toBeCloseTo(start + 3 * shimmyStep, 1);
    // A, the other way, is led by the left hand.
    run(p, keys(), shimmyTicks);
    move(p, keys("KeyA"), 0, false);
    expect(p.tr.grip?.move).toMatchObject({ kind: "shimmy", leg: -1 });
  } finally {
    solids.splice(solids.indexOf(block), 1);
  }
});
it("stops a shimmy at the end of a ledge with no corner to go round", () => {
  // A 4 m wall with a pillar beside it: no room to step past the end.
  const block = box(100, 6, 100, 4, 12, 8, "#fff"),
    pillar = box(102.5, 6, 95, 1, 12, 2, "#fff");
  solids.push(block, pillar);
  try {
    const p = { ...spawn(), x: 101, z: 95.6 };
    catchFirst(p);
    run(p, keys(), 30);
    run(p, keys("KeyD"), 4 * shimmyTicks);
    expect(p.tr.grip).toBeTruthy();
    expect(p.y).toBeCloseTo(3 - hangDrop);
    // Short of the pillar's face at x 102, the body's half-width away.
    expect(p.x).toBeLessThan(102);
    expect(p.x).toBeGreaterThan(101.2);
  } finally {
    solids.splice(solids.indexOf(block), 1);
    solids.splice(solids.indexOf(pillar), 1);
  }
});
it("starts and ends the leap clips in the ledge hang, one the mirror of the other", () => {
  const rig = makeRig(),
    pose = (name: string, t: number) => {
      const out = restPose();
      sample(clips[name], t, rig, out);
      return solve(rig, out).at;
    };
  const near = (a: number[], b: number[]) =>
    expect(Math.hypot(...a.map((v, i) => v - b[i]))).toBeLessThan(1e-3);
  // The hang every ledge move starts and ends in.
  const hang = pose("climbDownLeft", 0);
  for (const name of ["leapLeft", "leapRight"]) {
    expect(clips[name].loop).toBe(false);
    expect(clips[name].seconds).toBeCloseTo(climbTicks / 60, 9);
    for (const t of [0, 1])
      for (const bone of [index.Head, index.LeftHand, index.RightFoot])
        near(pose(name, t)[bone], hang[bone]);
  }
  // Mid-flight the left hand leads higher in leapLeft, the right in
  // leapRight, mirrored across the body.
  const left = pose("leapLeft", 0.34),
    right = pose("leapRight", 0.34);
  expect(left[index.LeftHand][1]).toBeGreaterThan(left[index.RightHand][1]);
  near(
    [-right[index.RightHand][0], ...right[index.RightHand].slice(1)],
    left[index.LeftHand],
  );
});
