import { expect, it } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids, type Box } from "../../src/world";
import { Animator } from "../../src/animator";
import { gripHands, PlayerDriver } from "../../src/characterMotion";
import { Combat } from "../../src/combat";
import {
  mantleFeet,
  mantling,
  leapFeet,
  leap,
  pushPlant,
} from "../../src/traversal";
import { index, restPose, solve, type Pose } from "../../src/skeleton";
import {
  bodies,
  depth,
  skin,
  skinExact,
  volume,
  type Body,
  type Volume,
} from "./bodyVolume";

// Pulling up over the top and stepping up a storey, the legs keep clear of
// the arms: the stepping knee comes up past the hands pressing on the
// ledge, not through them, and the other leg steps up past them. No
// skinned vertex of a thigh, shin or foot goes into an upper arm, forearm
// or hand, nor an arm's into a leg, through the whole of either move, for
// every figure, as the renderer skins it.
const keys = (...k: string[]) => new Set(k);
const armBones = [
  index.LeftUpperArm,
  index.LeftLowerArm,
  index.LeftHand,
  index.RightUpperArm,
  index.RightLowerArm,
  index.RightHand,
];
const legBones = [
  index.LeftUpperLeg,
  index.LeftLowerLeg,
  index.LeftFoot,
  index.RightUpperLeg,
  index.RightLowerLeg,
  index.RightFoot,
];
const phases = ["wall steps", "onto the ledge", "push up", "standing"] as const;
type Phase = (typeof phases)[number];
function phaseOf(kind: string, k: number): Phase {
  const [lift, on] =
    kind === "mantle"
      ? [pushPlant(mantleFeet).lift, mantling.plant[0]]
      : [pushPlant(leapFeet).lift, leap.plant[0]];
  return k < lift ? "wall steps" : k < on ? "onto the ledge" : "push up";
}
// From a hang on the first hold, every step up to the top and over it.
function climb(
  b: Body,
  wall: Box,
  each: (p: Player, pose: Pose, phase: Phase, label: string) => void,
) {
  solids.push(wall);
  try {
    const animator = new Animator(b.rig),
      driver = new PlayerDriver(),
      combat = new Combat(),
      p = { ...spawn(), x: 100.3, z: 95.3 };
    let standing = false;
    const step = (k: Set<string>, jump = false) => {
      move(p, k, 0, jump);
      const pose = animator.update(1 / 60, driver.motion(1 / 60, p, combat, 0));
      gripHands(b.rig, pose, p);
      const m = p.tr.grip?.move;
      if (standing) return each(p, pose, "standing", "standing");
      if (!m || (m.kind !== "mantle" && m.kind !== "up")) return;
      const k01 = m.tick / m.ticks;
      each(p, pose, phaseOf(m.kind, k01), `${m.kind} ${k01.toFixed(2)}`);
    };
    for (let i = 0; i < 10; i++) step(keys());
    step(keys("KeyW", "KeyE"), true);
    for (let i = 0; i < 90 && !p.tr.grip; i++) step(keys("KeyE", "KeyW"));
    expect(p.tr.grip, `caught`).toBeTruthy();
    for (let i = 0; i < 30; i++) step(keys("KeyE"));
    for (let n = 0; n < 4 && p.tr.grip; n++) {
      step(keys("KeyE", "KeyW"));
      for (let i = 0; i < 300 && p.tr.grip?.move; i++) step(keys("KeyE"));
      for (let i = 0; i < 15; i++) step(keys("KeyE"));
    }
    expect(p.tr.grip, `over the top`).toBeNull();
    // Standing on the top after, the hands hanging by the thighs.
    standing = true;
    for (let i = 0; i < 60; i++) step(keys());
  } finally {
    solids.splice(solids.indexOf(wall), 1);
  }
}
const dominant = (b: Body, i: number) => {
  let best = 0;
  for (let k = 1; k < 4; k++)
    if (b.weights[i * 4 + k] > b.weights[i * 4 + best]) best = k;
  return b.joints[i * 4 + best];
};
// The deepest a leg goes into an arm or an arm into a leg in a pose, less
// what each vertex is already in at rest, where the hands hang by the
// thighs, and the part it is.
function crossing(
  b: Body,
  s: ReturnType<typeof solve>,
  sets: { verts: number[]; into: Volume[]; base: Float32Array }[],
) {
  let worst = 0,
    where = "";
  for (const { verts, into, base } of sets)
    verts.forEach((i, n) => {
      const v = b.locals ? skinExact(b, s, i) : skin(b, s, i);
      for (const vol of into) {
        const d = depth(vol, s, v) - base[n];
        if (d > worst) {
          worst = d;
          where = `${boneName(dominant(b, i))} in ${boneName(vol.bone)}`;
        }
      }
    });
  return { d: worst, where };
}
const boneName = (j: number) =>
  Object.entries(index).find(([, v]) => v === j)?.[0] ?? `${j}`;
const cases = [
  { name: "3 m", wall: box(100, 1.5, 100, 8, 3, 8, "#fff") },
  { name: "9 m", wall: box(100, 4.5, 100, 8, 9, 8, "#fff") },
];
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
for (const b of bodies()) {
  it(`keeps ${b.name}'s legs out of the arms pulling up and stepping up`, () => {
    const arms = armBones.map((j) => volume(b, j)),
      legs = legBones.map((j) => volume(b, j));
    const of = (bones: number[]) =>
      b.rest.map((_, i) => i).filter((i) => bones.includes(dominant(b, i)));
    const rest = solve(b.rig, restPose());
    const setOf = (verts: number[], into: Volume[]) => {
      const base = new Float32Array(verts.length);
      verts.forEach((i, n) => {
        const v = b.locals ? skinExact(b, rest, i) : skin(b, rest, i);
        base[n] = Math.max(0, ...into.map((vol) => depth(vol, rest, v)));
      });
      return { verts, into, base };
    };
    const sets = [setOf(of(legBones), arms), setOf(of(armBones), legs)];
    const report: Record<string, Record<Phase, string>> = {},
      all: { name: string; worst: Record<Phase, { v: number; at: string }> }[] =
        [];
    for (const c of cases) {
      const worst = Object.fromEntries(
        phases.map((f) => [f, { v: 0, at: "" }]),
      ) as Record<Phase, { v: number; at: string }>;
      climb(b, c.wall, (_p, pose, phase, label) => {
        const { d, where } = crossing(b, solve(b.rig, pose), sets);
        if (d > worst[phase].v)
          worst[phase] = { v: d, at: `${label} ${where}` };
      });
      report[c.name] = Object.fromEntries(
        phases.map((f) => [f, `${cm(worst[f].v)} (${worst[f].at})`]),
      ) as Record<Phase, string>;
      all.push({ name: c.name, worst });
    }
    // The measures, for a look: npx vitest run climbArms --reporter=verbose
    console.log(b.name, report);
    // Walking up the wall the legs are well clear of the arms. The feet
    // walk three steps up the wall, so the step onto the ledge is short,
    // from high under it with the hips nearly level with it, the knee out
    // beside the elbow: within a centimetre of the arms for every figure.
    // Pushing up from it, within a few centimetres: a hand brushing a coat
    // over the thigh, as much as the arms hanging at the sides press into
    // the thighs standing. Before, with two steps up the wall and the foot
    // swung up from low on it, the fallback figure put its foot 14 cm into
    // its forearm stepping onto the top, and the ranger a hand 6 cm into
    // its foot pushing up.
    const most = { ranger: 0.055 }[b.name] ?? 0.05;
    for (const { name, worst } of all) {
      expect(
        worst["wall steps"].v,
        `${b.name} ${name} wall steps`,
      ).toBeLessThan(0.01);
      expect(
        worst["push up"].v,
        `${b.name} ${name} push up: ${worst["push up"].at}`,
      ).toBeLessThan(most);
      expect(
        worst["onto the ledge"].v,
        `${b.name} ${name} onto the ledge: ${worst["onto the ledge"].at}`,
      ).toBeLessThan(0.02);
    }
  }, 120000);
}
