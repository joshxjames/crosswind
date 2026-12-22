import { afterEach, beforeEach, expect, it } from "vitest";
import {
  bladePlacement,
  fitSheaths,
  holding,
  inHand,
  seat,
  sheathBars,
  sheathHands,
  sheaths,
  wearing,
  type Blade,
  type Fits,
} from "../../src/holster";
import { baldric } from "../../src/baldric";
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
  restPose,
  rotate,
  solve,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "../../src/skeleton";
import { segment } from "./torsoDepth";
import {
  castAt,
  nearestTo,
  skinPoint,
  skinned,
  wornFigures,
} from "./wornSurface";

const t = slingTuning,
  k = sheathTuning;
const blades: Blade[] = ["sword", "dagger"];
const distance = (a: Vec, b: Vec) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const point = (m: { at: Vec; turn: Quat }, z: number, y = 0): Vec => {
  const r = rotate(m.turn, [0, y, z]);
  return [m.at[0] + r[0], m.at[1] + r[1], m.at[2] + r[2]];
};
const unitOf = (v: Vec): Vec => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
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

// Each figure (the imported models with the hero's hood, and the generated
// one), the sheaths fitted to it, and its poses standing and through the
// run cycle, with the arms swung clear of the sheathed blade as the game
// does it (sheathHands with the blade home).
const figures = wornFigures().map((f) => ({
  ...f,
  fits: fitSheaths(f.surface, f.rig),
}));
const trunkBones = [index.Hips, index.Spine, index.Chest, index.Neck],
  hipBones = [index.Hips, index.Spine, index.RightUpperLeg],
  bodyBones = [...trunkBones, index.LeftUpperLeg, index.RightUpperLeg];
function* poses(rig: Rig, blade: Blade, fits: Fits) {
  const animator = new Animator(rig);
  for (let f = 0; f < 130; f++) {
    const pose = animator.update(
      1 / 60,
      f < 10 ? { state: "Idle", speed: 0 } : { state: "Run", speed: 6 },
    );
    if (f !== 5 && (f < 50 || f % 3)) continue;
    const swung = { q: pose.q.map((q) => [...q] as Quat), root: pose.root };
    const home = sheathHands(rig, swung, blade, 1, fits).sheath;
    yield { f, before: pose, pose: swung, home, s: solve(rig, swung) };
  }
}
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];
// Flat on the body: the face of the sheath that lies against it, from the
// mouth down the stretch it lies along (for the sword, the back down to
// where the baldric holds it; for the dagger, the hip), as near the
// clothing as a straight scabbard can lie on a curved back, and never
// under it anywhere along its length.
it("lays the sword flat on the back and the dagger flat on the hip", () => {
  for (const { name, rig, surface, fits } of figures) {
    for (const blade of blades) {
      const k = sheaths[blade],
        lies = blade === "sword" ? fits.sword.band : wearing.dagger.flush,
        against = blade === "sword" ? trunkBones : hipBones;
      const gaps: number[] = [];
      let stand = 0,
        run = 0,
        under = 0;
      for (const { f, home, s } of poses(rig, blade, fits)) {
        const at = skinned(surface, s),
          out = rotate(home.turn, [0, 1, 0]);
        for (let z = k.guard; z <= k.guard + k.length + 1e-9; z += 0.025) {
          const face = point(home, z, -k.thick / 2);
          if (z <= k.guard + lies + 1e-9) {
            const g = nearestTo(surface, at, face, against);
            gaps.push(g);
            if (f === 5) stand = Math.max(stand, g);
            else run = Math.max(run, g);
          }
          // Clothing just outside the face means the face is under it.
          const over = castAt(surface, at, face, out, bodyBones, 0.1);
          if (over < Infinity) under = Math.max(under, over);
        }
      }
      if (process.env.DBG)
        console.log(
          name,
          blade,
          "gap standing",
          stand.toFixed(3),
          "running",
          run.toFixed(3),
          "median",
          median(gaps).toFixed(3),
          "under",
          under.toFixed(3),
        );
      const id = name + " " + blade;
      // Mostly touching; the worst is the hollow of the back it bridges.
      expect(median(gaps), id).toBeLessThan(blade === "sword" ? 0.04 : 0.03);
      expect(stand, id).toBeLessThan(blade === "sword" ? 0.075 : 0.04);
      expect(run, id).toBeLessThan(blade === "sword" ? 0.08 : 0.07);
      expect(under, id).toBeLessThan(0.02);
    }
  }
}, 120000);
// Where they are worn: the sword's hilt up behind the right shoulder and
// the scabbard down across the back to the left, its point still behind
// the hips; the dagger on the right hip, near upright with its point back.
it("wears the sword across the back and the dagger at the right hip", () => {
  for (const { name, rig, fits } of figures) {
    const s = solve(rig, restPose()),
      hips = s.at[index.Hips],
      neck = s.at[index.Neck];
    const sword = seat(rig, s, "sword", fits),
      k = sheaths.sword;
    const grip = sword.at,
      tip = point(sword, k.guard + k.length);
    expect(grip[0], name).toBeGreaterThan(0.1 * rig.scale);
    expect(grip[1], name).toBeGreaterThan(neck[1] - 0.05);
    expect(grip[2], name).toBeLessThan(-0.08);
    expect(tip[0], name).toBeLessThan(-0.3 * rig.scale);
    expect(tip[2], name).toBeLessThan(hips[2] - 0.08);
    // The baldric holds it from the top of the back to the waist.
    expect(fits.sword.band, name).toBeGreaterThan(0.3 * rig.scale);
    const dagger = seat(rig, s, "dagger", fits),
      down = rotate(dagger.turn, [0, 0, 1]);
    const mouth = point(dagger, sheaths.dagger.guard);
    expect(mouth[0], name).toBeGreaterThan(0.14 * rig.scale);
    expect(Math.abs(mouth[1] - hips[1]), name).toBeLessThan(0.1);
    // Near upright, leaning back 10 to 20 degrees, and flat to the hip.
    const lean = (Math.acos(-down[1]) * 180) / Math.PI;
    expect(lean, name).toBeGreaterThan(8);
    expect(lean, name).toBeLessThan(25);
    expect(down[2], name).toBeLessThan(0);
    expect(rotate(dagger.turn, [0, 1, 0])[0], name).toBeGreaterThan(0.9);
  }
});
// Swinging past as the figure runs, the arms come no nearer the sheathed
// blade than a brush of the sleeve, swinging a little wide of it, and the
// thighs never reach it.
it("keeps the swinging arms and legs off the sheathed blade", () => {
  const arms = [
      [index.LeftUpperArm, index.LeftLowerArm],
      [index.LeftLowerArm, index.LeftHand],
      [index.RightUpperArm, index.RightLowerArm],
      [index.RightLowerArm, index.RightHand],
    ],
    legs = [
      [index.LeftUpperLeg, index.LeftLowerLeg],
      [index.RightUpperLeg, index.RightLowerLeg],
    ];
  const limb = new Set([...arms.flat(), ...legs.flat(), index.LeftLowerLeg]);
  for (const { name, rig, surface, fits } of figures) {
    for (const blade of blades) {
      const w = {
        arm: Infinity,
        leg: Infinity,
        skinArm: Infinity,
        skinLeg: Infinity,
        swing: 0,
        brushes: 0,
      };
      for (const { before, pose, home, s } of poses(rig, blade, fits)) {
        const bars = sheathBars(home, blade);
        const was = w.arm;
        w.arm = Infinity;
        for (const bar of bars)
          for (let i = 0; i <= 12; i++) {
            const p = bar.a.map((v, c) => v + ((bar.b[c] - v) * i) / 12) as Vec;
            for (const [a, b] of arms)
              w.arm = Math.min(
                w.arm,
                segment(p, s.at[a], s.at[b]) - bar.radius,
              );
            for (const [a, b] of legs)
              w.leg = Math.min(
                w.leg,
                segment(p, s.at[a], s.at[b]) - bar.radius,
              );
          }
        if (w.arm < 0.01) w.brushes++;
        w.arm = Math.min(w.arm, was);
        // The skinned sleeves and legs, past the top of the upper arm.
        const at = skinned(surface, s);
        surface.bone.forEach((j, v) => {
          if (!limb.has(j) || v % 2) return;
          const p: Vec = [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]];
          if (j === index.LeftUpperArm || j === index.RightUpperArm) {
            const sh = s.at[j],
              el = s.at[j + 1];
            if (distance(p, sh) < 0.6 * distance(el, sh)) return;
          }
          const arm = j < index.LeftUpperLeg;
          for (const bar of bars) {
            const d = segment(p, bar.a, bar.b) - bar.radius;
            if (arm) w.skinArm = Math.min(w.skinArm, d);
            else w.skinLeg = Math.min(w.skinLeg, d);
          }
        });
        for (const j of [index.LeftUpperArm, index.RightUpperArm]) {
          const d = Math.abs(
            before.q[j].reduce((a, v, i) => a + v * pose.q[j][i], 0),
          );
          w.swing = Math.max(
            w.swing,
            (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI,
          );
        }
      }
      if (process.env.DBG)
        console.log(
          name,
          blade,
          Object.entries(w)
            .map(([k, v]) => k + " " + v.toFixed(3))
            .join(" "),
        );
      const id = name + " " + blade;
      // The thigh bones stay clear of it, and the arm's but for a brush
      // of the hand or a bracer past the dagger's hilt, a frame or two of
      // the swing; the arms swing no more than a little wide of it.
      expect(w.leg, id).toBeGreaterThan(0.06);
      expect(w.arm, id).toBeGreaterThan(blade === "sword" ? 0.03 : -0.04);
      expect(w.brushes, id).toBeLessThanOrEqual(blade === "sword" ? 0 : 3);
      expect(w.skinArm, id).toBeGreaterThan(-0.045);
      expect(w.skinLeg, id).toBeGreaterThan(-0.025);
      expect(w.swing, id).toBeLessThan(19);
    }
  }
}, 120000);
// The baldric on each figure as it stands and runs: on the clothing, never
// under it, from under the scabbard's mouth over the right shoulder, across
// the chest to the left hip and round to the scabbard's band.
it("lays the baldric on the clothing and buckles it to the scabbard", () => {
  const torso = [...trunkBones, index.LeftUpperArm, index.RightUpperArm];
  for (const { name, rig, under: surface, fits } of figures) {
    const g = baldric(surface, fits.plane, fits.sword.band),
      n = g.positions.length / 12;
    const corner = (s: Solved, i: number, c: number) => {
      const v = i * 4 + c;
      return skinPoint(
        surface,
        s,
        g.positions.slice(v * 3, v * 3 + 3) as Vec,
        g.joints.slice(v * 4, v * 4 + 4),
        g.weights.slice(v * 4, v * 4 + 4),
      );
    };
    let off = 0,
      under = 0,
      ends = 0,
      shoulder = false,
      hip = false;
    const rest = solve(rig, restPose());
    for (let i = 0; i < n; i++) {
      const p = corner(rest, i, 0);
      if (p[0] > 0.05 && p[1] > rest.at[index.Chest][1] + 0.08 && p[2] > -0.04)
        shoulder = true;
      if (
        p[0] < -0.08 &&
        p[1] < (rest.at[index.Spine][1] + rest.at[index.Chest][1]) / 2
      )
        hip = true;
    }
    let frame = 0;
    for (const { s, home } of poses(rig, "sword", fits)) {
      if (frame++ % 3) continue;
      const at = skinned(surface, s);
      for (let i = 0; i < n; i++)
        for (const [inner, outer] of [
          [0, 1],
          [3, 2],
        ]) {
          const a = corner(s, i, inner),
            b = corner(s, i, outer);
          const out = unitOf(b.map((v, c) => v - a[c]) as Vec);
          off = Math.max(off, nearestTo(surface, at, a, torso));
          const over = castAt(surface, at, a, out, torso, 0.05);
          if (over < Infinity) under = Math.max(under, over);
        }
      // Its two ends tucked under the scabbard.
      const k = sheaths.sword;
      for (const i of [0, n - 1]) {
        const mid = corner(s, i, 0).map(
          (v, c) => (v + corner(s, i, 3)[c]) / 2,
        ) as Vec;
        ends = Math.max(
          ends,
          segment(
            mid,
            point(home, k.guard - 0.02),
            point(home, k.guard + fits.sword.band + 0.03),
          ),
        );
      }
    }
    if (process.env.DBG)
      console.log(
        name,
        "shoulder",
        shoulder,
        "hip",
        hip,
        "stations",
        n,
        "off",
        off.toFixed(3),
        "under",
        under.toFixed(3),
        "ends",
        ends.toFixed(3),
      );
    expect(n, name).toBeGreaterThan(40);
    expect(shoulder && hip, name).toBe(true);
    // Taut over the hollows, a few centimetres off at most.
    expect(off, name).toBeLessThan(0.05);
    expect(under, name).toBeLessThan(0.015);
    // (The generated hero's under its cloak, the scabbard on the cloak.)
    expect(ends, name).toBeLessThan(name === "procedural" ? 0.11 : 0.08);
  }
}, 120000);

// The right hand on the hilt all the way into the sheath and out again,
// the sheathing clip playing over the run.
it("keeps the hand on the hilt as the blade goes in and comes out", () => {
  const all = [
    { name: "reference", rig: makeRig(), fits: undefined as Fits | undefined },
    ...figures,
  ];
  for (const { name, rig, fits } of all)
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
        const placed = sheathHands(rig, pose, blade, pos, fits);
        const after = inHand(solve(rig, pose));
        if (pos <= k.seated)
          expect(
            distance(after.at, placed.blade.at),
            name + " " + blade + " " + pos,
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
it("holsters a blade taken up from the hotbar, and draws it with its ring, not the switch", () => {
  for (const blade of blades) {
    const { p, c, run, names } = yard(blade);
    expect(names).not.toContain(blade + ".draw");
    expect(c.sling.pos).toBe(1);
    const d = new PlayerDriver();
    d.motion(1 / 60, p, c, 0);
    run(30);
    expect(c.sling.pos).toBe(1);
    // Standing holstered, the arms are the idle's.
    expect(d.motion(1 / 60, p, c, 0).upper).toBeUndefined();
    run(1, "Fire");
    // The draw plays, and no switch after it.
    for (let i = 0; i < t.draw + 8; i++) {
      run(1);
      const upper = d.motion(1 / 60, p, c, 0).upper;
      expect(upper).not.toBe("switch");
      if (i > 2 && !c.sling.ready && !c.swing)
        expect(upper).toBe(blade + "Sheathe");
    }
    expect(c.sling.ready).toBe(true);
    expect(names.filter((n) => n === blade + ".draw").length).toBe(1);
    // Fists come out with no sheath.
    c.equip(0);
    run(1);
    expect(c.sling.weapon).toBeUndefined();
    expect(c.sling.pos).toBe(0);
  }
});
it("sheathes a drawn blade on the sprint, keeps it there on the stop, and slides home", () => {
  for (const blade of blades) {
    const { p, c, run, names } = yard(blade);
    run(1, "Aim");
    run(t.draw + 2);
    expect(c.sling.ready).toBe(true);
    names.length = 0;
    // Running, it stays out.
    p.state = "Run";
    p.vz = 6;
    run(60);
    expect(c.sling.ready).toBe(true);
    p.state = "Sprint";
    p.vz = 8;
    run(60);
    expect(c.sling.pos).toBe(1);
    expect(names).toContain(blade + ".sheathe");
    expect(names).not.toContain(blade + ".draw");
    // Sprinting, the arms are the gait's.
    expect(new PlayerDriver().motion(1 / 60, p, c, 0).upper).toBeUndefined();
    p.vz = 0;
    p.state = "Idle";
    run(t.linger + t.draw);
    expect(c.sling.pos).toBe(1);
    // A press brings it back, ringing.
    run(1, "Aim");
    run(t.draw);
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
  run(1, "Sheathe");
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
it("keeps a drawn blade out on the run in a fight, and holsters the next", () => {
  const { p, c, run, names } = yard("sword");
  run(1, "Fire");
  run(t.draw + 30);
  expect(c.sling.ready).toBe(true);
  // By the training bots.
  Object.assign(p, { x: -19, z: -24 });
  p.state = "Run";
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
  expect(c.sling.pos).toBe(1);
  expect(names).toContain("sword.sheathe");
  run(1, "Fire");
  expect(c.swing).toBe(0);
  run(t.draw + 1);
  expect(c.swing).toBeGreaterThan(0);
  expect(names).toContain("dagger.draw");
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
