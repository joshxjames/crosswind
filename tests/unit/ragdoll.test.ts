import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Animator } from "../../src/animator";
import { modelRig, parseModel } from "../../src/characterRig";
import {
  bodyFalling,
  bodyReaction,
  hasBody,
  restoreBody,
} from "../../src/ragdollVisuals";
import {
  HitReaction,
  Ragdoll,
  RagdollPool,
  blowStrength,
  lastBlow,
  noteBlow,
  struckBone,
  type World,
} from "../../src/ragdoll";
import {
  copyPose,
  euler,
  index,
  makeRig,
  restPose,
  solve,
  type Pose,
  type Rig,
  type Vec,
} from "../../src/skeleton";

const rig = makeRig();
// A figure standing with the arms a little out and the knees soft, as idle.
function standing(): Pose {
  const p = restPose();
  p.q[index.LeftUpperArm] = euler(0, 0, -8);
  p.q[index.RightUpperArm] = euler(0, 0, 8);
  p.q[index.LeftLowerArm] = euler(-15);
  p.q[index.RightLowerArm] = euler(-15);
  return p;
}
const flat: World = { floor: () => 0 };
const angleBetween = (a: Vec, b: Vec) => {
  const d =
    (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) /
    (Math.hypot(...a) * Math.hypot(...b));
  return Math.acos(Math.min(1, Math.max(-1, d)));
};
const up = (s: ReturnType<typeof solve>, from: number, to: number): Vec => [
  s.at[to][0] - s.at[from][0],
  s.at[to][1] - s.at[from][1],
  s.at[to][2] - s.at[from][2],
];
// Run the reaction for `seconds`, returning the pose it gives each step.
function play(r: HitReaction, base: Pose, seconds: number) {
  const out: Pose[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    r.update(1 / 60);
    const p = restPose();
    copyPose(base, p);
    r.apply(p);
    out.push(p);
  }
  return out;
}

describe("hit reaction", () => {
  it("drives the struck chest back along the blow, the spine bending away", () => {
    const base = standing(),
      s = solve(rig, base),
      r = new HitReaction(rig);
    // A cut to the front of the chest from in front: the blow goes -Z.
    const at: Vec = [0, s.at[index.Chest][1] + 0.05, 0.15];
    expect(struckBone(s, at)).toBe(index.Chest);
    r.strike(s, at, [0, 0, -1], 1);
    const poses = play(r, base, 0.25);
    // The neck (top of the chest) furthest back in the first quarter second.
    const back = Math.min(...poses.map((p) => solve(rig, p).at[index.Neck][2]));
    expect(back).toBeLessThan(s.at[index.Neck][2] - 0.1);
    // Bent back from the hips, not forward.
    const peak = poses.reduce((a, p) => {
      const n = solve(rig, p).at[index.Neck][2];
      return n < solve(rig, a).at[index.Neck][2] ? p : a;
    });
    const spine = up(solve(rig, peak), index.Spine, index.Neck);
    expect(spine[2]).toBeLessThan(0);
    expect(angleBetween(spine, up(s, index.Spine, index.Neck))).toBeGreaterThan(
      0.2,
    );
  });
  it("bends the struck side away: a blow from the left turns the body right", () => {
    const base = standing(),
      s = solve(rig, base),
      r = new HitReaction(rig);
    const shoulder = s.at[index.LeftUpperArm];
    r.strike(s, [shoulder[0] - 0.05, shoulder[1] - 0.05, 0], [1, 0, 0], 0.8);
    const poses = play(r, base, 0.25);
    const most = Math.max(
      ...poses.map((p) => solve(rig, p).at[index.LeftUpperArm][0]),
    );
    expect(most).toBeGreaterThan(shoulder[0] + 0.06);
  });
  it("whips the head back on a blow to the face", () => {
    const base = standing(),
      s = solve(rig, base),
      r = new HitReaction(rig);
    const head = s.at[index.Head];
    r.strike(s, [head[0], head[1] + 0.1, 0.1], [0, 0, -1], 0.7);
    const poses = play(r, base, 0.3);
    const crown = (p: Pose) => {
      const k = solve(rig, p);
      return k.at[index.Head][2] + (k.at[index.Head][2] - k.at[index.Neck][2]);
    };
    expect(Math.min(...poses.map(crown))).toBeLessThan(crown(base) - 0.05);
  });
  it("buckles the knees on a heavy blow but not a light one, the feet kept", () => {
    const base = standing(),
      s = solve(rig, base);
    const at: Vec = [0, 1.25, 0.15];
    const heavy = new HitReaction(rig),
      light = new HitReaction(rig);
    heavy.strike(s, at, [0, 0, -1], 1.4);
    light.strike(s, at, [0, 0, -1], 0.25);
    const hipsOf = (ps: Pose[]) => Math.min(...ps.map((p) => p.root[1]));
    const heavyPoses = play(heavy, base, 0.4);
    expect(hipsOf(heavyPoses)).toBeLessThan(-0.05);
    expect(hipsOf(play(light, base, 0.4))).toBeGreaterThan(-0.01);
    // The feet stay on the ground where they stood.
    for (const p of heavyPoses) {
      const k = solve(rig, p);
      for (const f of [index.LeftFoot, index.RightFoot]) {
        expect(Math.abs(k.at[f][1] - s.at[f][1])).toBeLessThan(0.03);
        expect(Math.abs(k.at[f][2] - s.at[f][2])).toBeLessThan(0.06);
      }
    }
  });
  it("muscles pull the body back to the animated pose within 0.6 s", () => {
    const base = standing(),
      s = solve(rig, base),
      r = new HitReaction(rig);
    r.strike(s, [0, 1.25, 0.15], [0, 0, -1], 1);
    const poses = play(r, base, 1);
    const err = (p: Pose) => {
      const k = solve(rig, p);
      return Math.max(
        ...k.at.map((v, i) =>
          Math.hypot(v[0] - s.at[i][0], v[1] - s.at[i][1], v[2] - s.at[i][2]),
        ),
      );
    };
    expect(err(poses[8])).toBeGreaterThan(0.08);
    expect(err(poses[Math.round(0.6 * 60)])).toBeLessThan(0.03);
    expect(r.active).toBe(false);
  });
  it("weakens the muscles more for a harder blow, so it carries further", () => {
    const base = standing(),
      s = solve(rig, base);
    const peak = (strength: number) => {
      const r = new HitReaction(rig);
      r.strike(s, [0, 1.25, 0.15], [0, 0, -1], strength);
      const m = r.muscle;
      const poses = play(r, base, 0.4);
      return {
        muscle: m,
        back: Math.min(...poses.map((p) => solve(rig, p).at[index.Neck][2])),
      };
    };
    const soft = peak(0.3),
      hard = peak(1);
    expect(hard.muscle).toBeLessThan(soft.muscle);
    expect(hard.back).toBeLessThan(soft.back - 0.05);
  });
});

describe("passive ragdoll", () => {
  const stance = { x: 3, y: 0, z: -2, facing: 0.7 };
  function fall(blow?: { at: Vec; dir: Vec; strength: number }, world = flat) {
    const r = new Ragdoll(rig, stance, standing(), blow);
    let worst = 0;
    for (let i = 0; i < 60 * 5 && !r.settled; i++) {
      r.update(1 / 60, world);
      const e = r.extent(world);
      worst = Math.min(worst, e.low);
      // Never blown apart.
      for (const v of r.at)
        expect(Number.isFinite(v[0] + v[1] + v[2])).toBe(true);
      expect(e.high).toBeLessThan(2.3);
    }
    return { r, worst };
  }
  it("comes to rest lying on the ground, neither sunk nor exploded", () => {
    const { r, worst } = fall({
      at: [0, 1.25, 0.15],
      dir: [0, 0, -1],
      strength: 1,
    });
    expect(r.settled).toBe(true);
    // Nothing more than a centimetre into the ground at any time.
    expect(worst).toBeGreaterThan(-0.01);
    const e = r.extent(flat);
    expect(e.low).toBeLessThan(0.01);
    // Lying down: no part of the body much above knee height.
    expect(e.high).toBeLessThan(0.55);
    // Bones kept their lengths.
    const p = r.pose(),
      k = solve(rig, p);
    for (const [a, b] of [
      [index.LeftUpperLeg, index.LeftLowerLeg],
      [index.Chest, index.Neck],
      [index.RightUpperArm, index.RightLowerArm],
    ]) {
      const d = Math.hypot(
        r.at[a][0] - r.at[b][0],
        r.at[a][1] - r.at[b][1],
        r.at[a][2] - r.at[b][2],
      );
      const rest = Math.hypot(...rig.offsets[b]);
      expect(Math.abs(d - rest)).toBeLessThan(0.02);
    }
    // The pose it gives puts the joints where its particles are.
    for (const i of [
      index.Head,
      index.LeftFoot,
      index.RightHand,
      index.Chest,
    ]) {
      const d = Math.hypot(
        k.at[i][0] - r.at[i][0],
        k.at[i][1] - r.at[i][1],
        k.at[i][2] - r.at[i][2],
      );
      expect(d).toBeLessThan(0.05);
    }
  });
  it("falls the way the blow carries it, and stays near where it stood", () => {
    const { r } = fall({ at: [0, 1.25, 0.15], dir: [0, 0, -1], strength: 1.2 });
    // Knocked back: the head lies behind the feet.
    const head = r.at[index.Head][2],
      feet = (r.at[index.LeftFoot][2] + r.at[index.RightFoot][2]) / 2;
    expect(head).toBeLessThan(feet);
    expect(Math.hypot(r.at[index.Hips][0], r.at[index.Hips][2])).toBeLessThan(
      1.25,
    );
  });
  it("stays where it settled", () => {
    const { r } = fall({ at: [0, 1.25, 0.15], dir: [0, 0, -1], strength: 1 });
    const before = r.pose();
    for (let i = 0; i < 120; i++) r.update(1 / 60, flat);
    expect(r.pose()).toEqual(before);
  });
  it("lands on a raised floor and is pushed out of a wall", () => {
    // A step 0.4 m up everywhere, and a wall 0.5 m behind the figure.
    const wallZ = stance.z - 0.5;
    const world: World = {
      floor: () => 0.4,
      push(p, r) {
        if (p[2] < wallZ + r) p[2] = wallZ + r;
      },
    };
    const r = new Ragdoll(rig, { ...stance, y: 0.4, facing: 0 }, standing(), {
      at: [0, 1.25, 0.15],
      dir: [0, 0, -1],
      strength: 1,
    });
    for (let i = 0; i < 300 && !r.settled; i++) r.update(1 / 60, world);
    expect(r.extent(world).low).toBeGreaterThan(-0.01);
    for (const v of r.at) expect(v[2]).toBeGreaterThan(-0.5);
  });
  it("is deterministic", () => {
    const a = fall({
      at: [0, 1.25, 0.15],
      dir: [0, 0, -1],
      strength: 1,
    }).r.pose();
    const b = fall({
      at: [0, 1.25, 0.15],
      dir: [0, 0, -1],
      strength: 1,
    }).r.pose();
    expect(a).toEqual(b);
  });
});

describe("ragdoll pool", () => {
  it("lets no more than its cap fall at once, the oldest coming to rest", () => {
    const pool = new RagdollPool(6),
      bodies: Ragdoll[] = [];
    for (let i = 0; i < 9; i++) {
      const r = new Ragdoll(rig, { x: i, y: 0, z: 0, facing: 0 }, standing());
      pool.admit(r);
      bodies.push(r);
      expect(pool.count).toBeLessThanOrEqual(6);
    }
    expect(pool.count).toBe(6);
    expect(bodies.slice(0, 3).every((r) => r.settled && r.final)).toBe(true);
    expect(bodies.slice(3).every((r) => !r.settled)).toBe(true);
  });
});

describe("blows", () => {
  it("are kept per struck thing and grow with damage", () => {
    const a = {},
      b = {};
    noteBlow(a, { strength: 0.5, source: "melee", killed: false });
    noteBlow(b, { strength: 1, source: "shot", killed: true });
    noteBlow(a, { strength: 0.7, source: "melee", killed: false });
    expect(lastBlow(a)!.strength).toBe(0.7);
    expect(lastBlow(a)!.seq).toBeGreaterThan(lastBlow(b)!.seq);
    expect(blowStrength(10)).toBeLessThan(blowStrength(30));
    expect(blowStrength(30, "melee", true)).toBeGreaterThan(blowStrength(30));
    expect(blowStrength(90, "blast")).toBeGreaterThan(1);
  });
});

describe("on the figures (src/ragdollVisuals.ts)", () => {
  // Far from the yard's boxes, on the ground slab (a solid, as in the city).
  const X = 60,
    Z = -60;
  const stance = { x: X, y: 0, z: Z, facing: 0.4 };
  const blowAt = (key: object, killed: boolean, amount = 40) =>
    noteBlow(key, {
      at: { x: X + 0.05, y: 1.3, z: Z + 0.2 },
      from: { x: X + 0.3, y: 1.3, z: Z + 1.3 },
      strength: blowStrength(amount, "melee", true),
      source: "melee",
      killed,
    });
  function run(
    key: object,
    figureRig: Rig,
    frames: number,
    o: { alive: boolean; held?: boolean },
    before?: () => void,
  ) {
    const anim = new Animator(figureRig);
    let pose = anim.update(1 / 60, { state: "Idle", speed: 0 });
    const opts = { alive: true, held: false, fall: true };
    bodyReaction(key, figureRig, 1 / 60, stance, pose, opts);
    before?.();
    const out: Pose[] = [];
    for (let i = 0; i < frames; i++) {
      pose = anim.update(1 / 60, { state: "Idle", speed: 0 });
      const clip = restPose();
      copyPose(pose, clip);
      const changed = bodyReaction(key, figureRig, 1 / 60, stance, pose, {
        ...opts,
        alive: o.alive,
        held: !!o.held,
      });
      const drawn = restPose();
      copyPose(pose, drawn);
      out.push(drawn);
      restoreBody(key, pose);
      // Put back as the animation left it.
      expect(pose).toEqual(clip);
      if (!changed) expect(drawn).toEqual(clip);
    }
    return out;
  }
  it("a killing blow lays the body down to stay, without sliding off", () => {
    const key = {};
    const poses = run(key, rig, 300, { alive: false }, () => blowAt(key, true));
    expect(hasBody(key)).toBe(true);
    expect(bodyFalling(key)).toBe(false);
    const hips = (p: Pose) => solve(rig, p).at[index.Hips];
    const last = hips(poses[299]);
    expect(last[1]).toBeLessThan(0.25);
    // Still for the last second, within reach of where it stood.
    expect(hips(poses[240])).toEqual(last);
    expect(Math.hypot(last[0], last[2])).toBeLessThan(1.25);
  });
  it("leaves a body felled with no blow (a takedown) to its clip", () => {
    const key = {};
    run(key, rig, 30, { alive: false });
    expect(hasBody(key)).toBe(false);
  });
  it("a blow that does not kill only rocks the body", () => {
    const key = {};
    const poses = run(key, rig, 90, { alive: true }, () => blowAt(key, false));
    expect(hasBody(key)).toBe(false);
    const neck = poses.map((p) => solve(rig, p).at[index.Neck][2]);
    expect(Math.min(...neck)).toBeLessThan(neck[89] - 0.08);
  });
  it("a figure held in a takedown takes no reaction", () => {
    const key = {};
    const poses = run(key, rig, 20, { alive: true, held: true }, () =>
      blowAt(key, false),
    );
    const s = solve(rig, poses[0]).at[index.Neck][2];
    for (const p of poses)
      expect(Math.abs(solve(rig, p).at[index.Neck][2] - s)).toBeLessThan(0.02);
  });
  for (const name of ["ranger", "peasantf"])
    it(`falls and rests convincingly on the ${name} model`, () => {
      const figureRig = modelRig(
        parseModel(
          new Uint8Array(
            readFileSync(
              resolve(__dirname, `../../assets/models/characters/${name}.glb`),
            ),
          ),
        ),
      );
      const key = {};
      const poses = run(key, figureRig, 300, { alive: false }, () =>
        blowAt(key, true),
      );
      const k = solve(figureRig, poses[299]);
      // Lying: every joint low, none under the ground.
      for (const v of k.at) {
        expect(v[1]).toBeGreaterThan(0);
        expect(v[1]).toBeLessThan(0.5);
      }
    });
});
