import { afterEach, beforeEach, expect, it } from "vitest";
import {
  bladePlacement,
  holding,
  inHand,
  seat,
  sheathHands,
  sheaths,
  type Blade,
} from "../../src/holster";
import { Sling, sheathTuning, slingTuning, slingUpper } from "../../src/sling";
import { Combat, restoreRange } from "../../src/combat";
import { move, spawn } from "../../src/controller";
import { PlayerDriver } from "../../src/characterMotion";
import { Animator } from "../../src/animator";
import { clips } from "../../src/clips";
import { parryWindow } from "../../src/archery";
import { recipes } from "../../src/sound";
import {
  euler,
  index,
  makeRig,
  rotate,
  solve,
  type Quat,
  type Vec,
} from "../../src/skeleton";
import { bodies } from "./bodyVolume";
import { segment, trunk } from "./torsoDepth";

const t = slingTuning,
  k = sheathTuning;
const blades: Blade[] = ["sword", "dagger"];
const distance = (a: Vec, b: Vec) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const point = (m: { at: Vec; turn: Quat }, z: number): Vec => {
  const r = rotate(m.turn, [0, 0, z]);
  return [m.at[0] + r[0], m.at[1] + r[1], m.at[2] + r[2]];
};

it("sheathes a blade on the run and draws it on slowing, like the bow", () => {
  for (const blade of blades) {
    const s = new Sling();
    const run = { weapon: blade, speed: 6, grounded: true, wants: false };
    for (let i = 0; i < t.settle - 1; i++) s.step(run);
    expect(s.pos).toBe(0);
    expect(s.step(run)).toBe("stow");
    for (let i = 0; i < t.stow; i++) s.step(run);
    expect(s.pos).toBe(1);
    expect(s.onBack).toBe(true);
    expect(slingUpper(s)).toEqual({});
    // Slowing, it comes out after the linger.
    const stop = { ...run, speed: 0 };
    for (let i = 0; i < t.linger - 1; i++) s.step(stop);
    expect(s.step(stop)).toBe("draw");
    expect(slingUpper(s)?.upper).toBe(blade + "Sheathe");
    for (let i = 0; i < t.draw; i++) s.step(stop);
    expect(s.ready).toBe(true);
    // Wanted for a guard, it comes at the quicker pace.
    for (let i = 0; i < 60; i++) s.step(run);
    let n = 0;
    while (!s.ready) {
      s.step({ ...run, wants: true, hurry: true });
      n++;
    }
    expect(n).toBe(t.hurry);
    expect(t.hurry).toBeLessThan(t.draw);
    expect(clips[blade + "Sheathe"]).toBeDefined();
  }
});
it("starts a blade taken up in its sheath, drawn standing and kept running", () => {
  const s = new Sling();
  s.sheathed("sword", false);
  expect(s.pos).toBe(1);
  const stand = { weapon: "sword" as const, speed: 0, grounded: true };
  s.step({ ...stand, wants: false });
  expect(s.pos).toBeLessThan(1);
  const r = new Sling();
  r.sheathed("dagger", true);
  for (let i = 0; i < 30; i++)
    r.step({ ...stand, weapon: "dagger", speed: 6, wants: false });
  expect(r.pos).toBe(1);
});

it("slides the blade home along its sheath from the hand without a jump", () => {
  const hand = { at: [0.3, 1.1, 0.4] as Vec, turn: euler(20, 0, 0) };
  const home = { at: [-0.2, 1, 0.05] as Vec, turn: euler(150, -20, 90) };
  for (const blade of blades) {
    expect(bladePlacement(blade, 0, hand, home)).toEqual(hand);
    expect(
      bladePlacement(blade, k.seated, home === home ? hand : hand, home),
    ).toEqual(home);
    expect(bladePlacement(blade, 1, hand, home)).toEqual(home);
    let last = hand.at;
    for (let i = 1; i <= 200; i++) {
      const pos = i / 200,
        at = bladePlacement(blade, pos, hand, home);
      expect(distance(at.at, last)).toBeLessThan(0.03);
      last = at.at;
      // From the mouth on it runs straight down the sheath's axis.
      if (pos >= k.mouth) {
        const back = rotate(home.turn, [0, 0, -1]),
          off = at.at.map((v, j) => v - home.at[j]) as Vec;
        const along = off[0] * back[0] + off[1] * back[1] + off[2] * back[2];
        expect(distance(off, back.map((v) => v * along) as Vec)).toBeLessThan(
          1e-9,
        );
        expect(along).toBeLessThanOrEqual(k.pull[blade] + 1e-9);
      }
    }
  }
  // The hand keeps hold of the hilt until it is home, then lets go.
  expect(holding(0)).toBe(0);
  expect(holding(0.3)).toBe(1);
  expect(holding(k.seated)).toBe(1);
  expect(holding(k.release)).toBe(0);
});

// The sheaths on each figure's skinned body as it stands and runs: outside
// the trunk, and clear of the swinging arms and legs.
it("wears the sheaths outside the body, clear of the arms and legs", () => {
  for (const body of bodies()) {
    const animator = new Animator(body.rig);
    const worst = {
      sword: { trunk: -1, arm: Infinity, leg: Infinity },
      dagger: { trunk: -1, arm: Infinity, leg: Infinity },
    };
    for (let f = 0; f < 110; f++) {
      const pose = animator.update(
        1 / 60,
        f < 10 ? { state: "Idle", speed: 0 } : { state: "Run", speed: 6 },
      );
      if ((f > 2 && f < 50) || f % 3) continue;
      const s = solve(body.rig, pose),
        torso = trunk(body, s);
      for (const blade of blades) {
        const sh = sheaths[blade],
          home = seat(body.rig, s, blade),
          w = worst[blade];
        // The sheath down its middle, and the hilt.
        const along: Vec[] = [];
        for (let i = 0; i <= 12; i++)
          along.push(point(home, sh.guard + (sh.length * i) / 12));
        const hilt = [point(home, -0.2), point(home, 0)];
        for (const p of along) {
          const d = torso.depth(p) + sh.thick / 2;
          if (d > 0.005 && process.env.DBG)
            console.log(
              "IN",
              body.name,
              blade,
              f,
              along.indexOf(p),
              d.toFixed(3),
            );
          w.trunk = Math.max(w.trunk, d);
        }
        for (const p of [...along, ...hilt]) {
          for (const [a, b] of [
            [index.LeftUpperArm, index.LeftLowerArm],
            [index.LeftLowerArm, index.LeftHand],
            [index.RightUpperArm, index.RightLowerArm],
            [index.RightLowerArm, index.RightHand],
          ])
            w.arm = Math.min(w.arm, segment(p, s.at[a], s.at[b]));
          for (const [a, b] of [
            [index.LeftUpperLeg, index.LeftLowerLeg],
            [index.RightUpperLeg, index.RightLowerLeg],
          ])
            w.leg = Math.min(w.leg, segment(p, s.at[a], s.at[b]));
        }
      }
    }
    for (const blade of blades) {
      const w = worst[blade];
      // Outside the trunk, hood and cloak.
      expect(w.trunk, body.name + " " + blade).toBeLessThan(0.005);
      // An arm's and a thigh's thickness past the bones.
      expect(w.arm, body.name + " " + blade).toBeGreaterThan(0.05);
      expect(w.leg, body.name + " " + blade).toBeGreaterThan(0.075);
    }
  }
});

// The right hand on the hilt all the way into the sheath and out again,
// the sheathing clip playing over the run.
it("keeps the hand on the hilt as the blade goes in and comes out", () => {
  const rig = makeRig();
  for (const blade of blades) {
    const animator = new Animator(rig);
    for (let f = 0; f < 40; f++)
      animator.update(1 / 60, { state: "Run", speed: 6 });
    for (let i = 1; i <= 30; i++) {
      const pos = i / 30;
      const pose = animator.update(1 / 60, {
        state: "Run",
        speed: 6,
        ...slingUpper(Object.assign(new Sling(), { pos, weapon: blade })),
      });
      const placed = sheathHands(rig, pose, blade, pos);
      const after = inHand(solve(rig, pose));
      if (pos <= k.seated)
        expect(
          distance(after.at, placed.blade.at),
          blade + " " + pos,
        ).toBeLessThan(0.03);
      if (pos >= k.seated) expect(placed.blade).toEqual(placed.sheath);
    }
  }
});

// Through the combat tick.
beforeEach(restoreRange);
afterEach(restoreRange);
function yard(blade: Blade) {
  const p = { ...spawn(), x: 0, z: -2 };
  const c = new Combat();
  const slot = blade === "sword" ? 1 : 2;
  c.bag[slot].owned = true;
  const names: string[] = [];
  const run = (n: number, ...keys: string[]) => {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: p.x, y: 1.6, z: p.z - 3 });
      names.push(...c.cues.splice(0).map((q) => q.name));
    }
  };
  c.equip(0);
  run(1);
  names.length = 0;
  c.equip(slot);
  names.push(...c.cues.splice(0).map((q) => q.name));
  return { p, c, run, names, slot };
}
it("draws a blade taken up from the hotbar with its ring, not the switch", () => {
  for (const blade of blades) {
    const { p, c, run, names } = yard(blade);
    expect(names).toContain(blade + ".draw");
    expect(names).not.toContain("equip");
    expect(c.sling.pos).toBe(1);
    const d = new PlayerDriver();
    d.motion(1 / 60, p, c, 0);
    // The draw plays, and no switch after it.
    for (let i = 0; i < t.draw + 8; i++) {
      run(1);
      const upper = d.motion(1 / 60, p, c, 0).upper;
      expect(upper).not.toBe("switch");
      if (i > 2 && !c.sling.ready) expect(upper).toBe(blade + "Sheathe");
    }
    expect(c.sling.ready).toBe(true);
    // Fists come out with no sheath.
    c.equip(0);
    run(1);
    expect(c.sling.weapon).toBeUndefined();
    expect(c.sling.pos).toBe(0);
  }
  // Taken up on the run, it stays in its sheath, silent.
  const { p, c, run } = yard("sword");
  run(t.draw + 1);
  c.equip(0);
  p.vz = 6;
  run(2);
  const names: string[] = [];
  c.equip(1);
  names.push(...c.cues.splice(0).map((q) => q.name));
  run(20);
  expect(c.sling.pos).toBe(1);
  expect(names).not.toContain("sword.draw");
});
it("sheathes on the run, rings drawing on the stop, and slides home", () => {
  for (const blade of blades) {
    const { p, c, run, names } = yard(blade);
    run(t.draw + 2);
    names.length = 0;
    p.state = "Run";
    p.vz = 6;
    run(60);
    expect(c.sling.pos).toBe(1);
    expect(names).toContain(blade + ".sheathe");
    expect(names).not.toContain(blade + ".draw");
    // Running, the arms are the gait's.
    expect(new PlayerDriver().motion(1 / 60, p, c, 0).upper).toBeUndefined();
    p.vz = 0;
    p.state = "Idle";
    run(t.linger + t.draw);
    expect(c.sling.ready).toBe(true);
    expect(names.filter((n) => n === blade + ".draw").length).toBe(1);
    expect(recipes[blade + ".draw"]).toBeDefined();
    expect(recipes[blade + ".sheathe"]).toBeDefined();
  }
});
it("does not lose a blow pressed with the blade sheathed", () => {
  for (const heavy of [false, true]) {
    const { p, c, run } = yard("sword");
    p.vz = 6;
    run(60);
    expect(c.sling.pos).toBe(1);
    run(1, heavy ? "KeyH" : "Fire");
    expect(c.swing).toBe(0);
    run(1);
    // No blow until the blade is out; then it goes.
    let n = 0;
    while (!c.swing && n < 40) {
      expect(c.sling.ready || c.swing === 0).toBe(true);
      run(1);
      n++;
    }
    expect(c.swing).toBeGreaterThan(0);
    expect(c.heavy).toBe(heavy);
    expect(n).toBeLessThanOrEqual(t.draw + 1);
    // And the blade stays out through the blow, on the run.
    run(8);
    expect(c.sling.pos).toBeLessThan(0.2);
  }
});
it("draws fast for a guard, and keeps a tapped parry", () => {
  const { p, c, run } = yard("sword");
  p.vz = 6;
  run(60);
  // Held: the guard goes up as soon as the blade is out, at the quick pace.
  let n = 0;
  while (!c.guard && n < 30) {
    run(1, "Aim");
    n++;
  }
  expect(n).toBeLessThanOrEqual(t.hurry + 1);
  expect(c.guard).toBe(1);
  expect(c.parrying).toBe(true);
  run(5);
  expect(c.guard).toBe(0);
  // Tapped and let go while sheathed: the parry still comes up for its
  // window once the blade is out.
  run(60);
  expect(c.sling.pos).toBe(1);
  run(1, "Aim");
  n = 0;
  while (!c.guard && n < 30) {
    run(1);
    n++;
  }
  expect(c.guard).toBeGreaterThan(0);
  expect(c.parrying).toBe(true);
  let up = 0;
  while (c.guard && up < 60) {
    run(1);
    up++;
  }
  expect(up).toBeGreaterThanOrEqual(parryWindow - 2);
});
it("keeps the blade out on the run in a fight, and takes it up at once", () => {
  const { p, c, run, names } = yard("sword");
  run(t.draw + 2);
  // By the training bots.
  Object.assign(p, { x: -19, z: -24 });
  p.vz = 6;
  for (let i = 0; i < 60; i++) {
    run(1);
    p.z = -24;
    expect(c.sling.pos).toBe(0);
  }
  names.length = 0;
  c.bag[2].owned = true;
  c.equip(2);
  names.push(...c.cues.splice(0).map((q) => q.name));
  expect(c.sling.ready).toBe(true);
  expect(names).toContain("dagger.draw");
  run(1, "Fire");
  expect(c.swing).toBeGreaterThan(0);
});
it("kicks off a sprint at once with the blade left in its sheath", () => {
  const p = { ...spawn(), z: -40 },
    c = new Combat();
  const keys = new Set(["KeyW", "ShiftLeft"]);
  const tick = (held: Set<string>) => {
    move(p, held, 0, false);
    c.step(p, held, 0, 0, p);
  };
  for (let i = 0; i < 60; i++) tick(keys);
  expect(p.state).toBe("Sprint");
  expect(c.sling.pos).toBe(1);
  tick(new Set([...keys, "Fire"]));
  expect(c.move?.carry).toBe(true);
  for (let i = 0; i < 10; i++) {
    tick(keys);
    expect(c.sling.pos).toBe(1);
  }
});
