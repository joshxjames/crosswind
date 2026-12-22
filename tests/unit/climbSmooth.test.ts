import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { modelRig, parseModel } from "../../src/characterRig";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids, type Box } from "../../src/world";
import { strips } from "../../src/holds";
import { Animator } from "../../src/animator";
import { gripHands, limb, PlayerDriver } from "../../src/characterMotion";
import { Combat } from "../../src/combat";
import {
  conjugate,
  euler,
  index,
  makeRig,
  multiply,
  restPose,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "../../src/skeleton";

// Every tick of running or jumping at a wall, catching its ledge, hanging,
// stepping up a storey, a short reach and the pull over the top, drawn as
// the game draws it, for every figure: no joint whips round from one tick
// to the next, and no hand, foot, knee or elbow goes into the wall.
// "Run" held: the approach is a run (src/gait.ts).
const keys = (...k: string[]) => new Set([...k, "Run"]);
const figures: { name: string; rig: Rig }[] = [
  { name: "procedural", rig: makeRig() },
  ...["ranger", "rangerf", "peasant", "peasantf"].map((name) => ({
    name,
    rig: modelRig(
      parseModel(
        new Uint8Array(
          readFileSync(
            resolve(__dirname, `../../assets/models/characters/${name}.glb`),
          ),
        ),
      ),
    ),
  })),
];
// A 9 m block with storey ledges, a 3 m one, or a 3 m one with a 1.5 m one
// flush on top of it: the face at z 96, the player coming at it from z 88
// at a run, or jumping at it from close.
type Wall = "storeys" | "low" | "reach";
function walls(kind: Wall): Box[] {
  if (kind === "reach")
    return [
      box(100, 1.5, 100, 8, 3, 8, "#fff"),
      box(100, 3.75, 100, 8, 1.5, 8, "#fff"),
    ];
  const tall = kind === "low" ? 3 : 9;
  return [box(100, tall / 2, 100, 8, tall, 8, "#fff")];
}
function climb(
  rig: Rig,
  kind: Wall,
  run: boolean,
  each: (p: Player, pose: Pose, label: string) => void,
) {
  const bs = walls(kind);
  solids.push(...bs);
  try {
    const animator = new Animator(rig),
      driver = new PlayerDriver(),
      combat = new Combat(),
      p = { ...spawn(), x: 100.3, z: run ? 88 : 95.3 };
    const step = (k: Set<string>, jump = false) => {
      move(p, k, 0, jump);
      const pose = animator.update(1 / 60, driver.motion(1 / 60, p, combat, 0));
      gripHands(rig, pose, p);
      const m = p.tr.grip?.move;
      each(p, pose, `${p.state} ${m ? (m.tick / m.ticks).toFixed(2) : ""}`);
    };
    for (let i = 0; i < 10; i++) step(keys());
    if (run) for (let i = 0; i < 200 && p.z < 94.2; i++) step(keys("KeyW"));
    step(keys("KeyW", "KeyE"), true);
    for (let i = 0; i < 90 && !p.tr.grip; i++) step(keys("KeyE", "KeyW"));
    expect(p.tr.grip, `${kind}: caught`).toBeTruthy();
    for (let i = 0; i < 30; i++) step(keys("KeyE"));
    // Up every hold to the top and over it.
    for (let n = 0; n < 4 && p.tr.grip; n++) {
      step(keys("KeyE", "KeyW"));
      for (let i = 0; i < 300 && p.tr.grip?.move; i++) step(keys("KeyE"));
      for (let i = 0; i < 15; i++) step(keys("KeyE"));
    }
    expect(p.tr.grip, `${kind}: over the top`).toBeNull();
    for (let i = 0; i < 20; i++) step(keys());
  } finally {
    for (const b of bs) solids.splice(solids.indexOf(b), 1);
  }
}
const cases: [Wall, boolean][] = [
  ["storeys", true],
  ["low", true],
  ["low", false],
  ["reach", false],
];
const angle = (a: Quat, b: Quat) => {
  const r = multiply(a, conjugate(b));
  return (2 * Math.acos(Math.min(1, Math.abs(r[3]))) * 180) / Math.PI;
};
const limbs = [
  "LeftUpperArm",
  "LeftLowerArm",
  "LeftHand",
  "RightUpperArm",
  "RightLowerArm",
  "RightHand",
  "LeftUpperLeg",
  "LeftLowerLeg",
  "LeftFoot",
  "RightUpperLeg",
  "RightLowerLeg",
  "RightFoot",
] as const;
it("climbs without a limb whipping round or a foot jumping between ticks", () => {
  for (const { name, rig } of figures)
    for (const [kind, run] of cases) {
      let last: { turn: Quat[]; at: Vec[]; bend: Vec[] } | undefined,
        spin = { v: 0, at: "" },
        jump = { v: 0, at: "" },
        flip = { v: 0, at: "" },
        held = 99;
      climb(rig, kind, run, (p, pose, label) => {
        const s = solve(rig, pose),
          face = euler(0, (p.facing * 180) / Math.PI),
          turn = s.turn.map((q) => multiply(face, q)),
          at = s.at.map((v) => {
            const r = rotate(face, v);
            return [p.x + r[0], p.y + r[1], p.z + r[2]] as Vec;
          }),
          // Each knee's bend: which way it stands out from the line from
          // the hip to the ankle, when it is bent.
          bend = [index.LeftUpperLeg, index.RightUpperLeg].map((i) => {
            const h = at[i],
              d = at[i + 2].map((x, j) => x - h[j]),
              l = Math.hypot(...d),
              k = at[i + 1].map((x, j) => x - h[j]),
              t = (k[0] * d[0] + k[1] * d[1] + k[2] * d[2]) / (l * l),
              o = k.map((x, j) => x - t * d[j]),
              n = Math.hypot(...o);
            return (n > 0.04 ? o.map((x) => x / n) : [0, 0, 0]) as Vec;
          });
        // On the wall and for a moment after leaving it over the top: the
        // run-up and the jump are the clips' own.
        held = p.tr.grip ? 0 : held + 1;
        if (last && held < 20) {
          for (const n of limbs) {
            const i = index[n],
              v = angle(turn[i], last.turn[i]);
            if (v > spin.v) spin = { v, at: `${n} ${label}` };
          }
          for (const i of [index.LeftFoot, index.RightFoot]) {
            const v = Math.hypot(...at[i].map((x, j) => x - last!.at[i][j]));
            if (v > jump.v) jump = { v, at: `${i} ${label}` };
          }
          bend.forEach((b, j) => {
            if (!b.some((x) => x) || !last!.bend[j].some((x) => x)) return;
            const d = b.reduce((t, x, k) => t + x * last!.bend[j][k], 0),
              v = (Math.acos(Math.min(1, Math.max(-1, d))) * 180) / Math.PI;
            if (v > flip.v) flip = { v, at: `${j} ${label}` };
          });
        }
        last = { turn, at, bend };
      });
      const where = `${name} ${kind} ${run ? "run" : "jump"}`;
      // A catch whips the arms up fastest: under 90° a tick. Before, an
      // arm taken up by the IK turned half round in a tick.
      expect(spin.v, `${where}: ${spin.at}`).toBeLessThan(90);
      // A foot never moves more than 25 cm in a tick, as fast as the high
      // step onto a storey ledge swings it: no teleport between spots, no
      // snap as the IK takes it.
      expect(jump.v, `${where}: ${jump.at}`).toBeLessThan(0.25);
      // A knee never swings across 45° in a tick: no flip from one side
      // to the other.
      expect(flip.v, `${where}: ${flip.at}`).toBeLessThan(45);
    }
}, 60000);
// How far a sphere of radius r at v is inside a box: 0 outside.
function depth(b: Box, v: Vec, r: number) {
  const q = [v[0] - b.x, v[1] - b.y, v[2] - b.z].map(
      (x, i) => Math.abs(x) - [b.w, b.h, b.d][i] / 2,
    ),
    out = Math.hypot(...q.map((x) => Math.max(0, x)));
  return Math.max(0, r - (out > 0 ? out : Math.max(...q)));
}
// Spots on the limbs, each in its bone's frame on the reference figure,
// with the radius of the round of the limb there.
const spots: [string, number, Vec, number][] = (
  ["Left", "Right"] as const
).flatMap((s): [string, number, Vec, number][] => [
  [`${s} wrist`, index[`${s}Hand`], [0, 0, 0], 0.025],
  [`${s} knuckles`, index[`${s}Hand`], [0, -0.09, 0], 0.015],
  [`${s} forearm`, index[`${s}LowerArm`], [0, -0.13, 0], 0.035],
  [`${s} elbow`, index[`${s}LowerArm`], [0, 0, 0], 0.035],
  [`${s} knee`, index[`${s}LowerLeg`], [0, 0, 0], 0.045],
  [`${s} shin`, index[`${s}LowerLeg`], [0, -0.21, 0], 0.04],
  [`${s} ankle`, index[`${s}Foot`], [0, 0, 0], 0.025],
  [`${s} toes`, index[`${s}Foot`], [0, -0.015, 0.19], 0.01],
  [`${s} heel`, index[`${s}Foot`], [0, -0.01, -0.05], 0.02],
]);
it("keeps the hands, feet, knees and elbows out of the wall from the run-up to the top", () => {
  for (const { name, rig } of figures)
    for (const [kind, run] of cases) {
      const boxes = walls(kind).flatMap((b) => [b, ...strips(b)]);
      let worst = { v: 0, at: "" };
      climb(rig, kind, run, (p, pose, label) => {
        // On the wall, and in the jump at it: standing, running and
        // landing, on the ground or the top, are the ground's own fit.
        if (!p.tr.grip && p.state !== "Jump") return;
        const s = solve(rig, pose);
        for (const [n, bone, off, r] of spots) {
          const o = rotate(s.turn[bone], off.map((x) => x * rig.scale) as Vec),
            v: Vec = [
              p.x + s.at[bone][0] + o[0],
              p.y + s.at[bone][1] + o[1],
              p.z + s.at[bone][2] + o[2],
            ];
          const d = Math.max(...boxes.map((b) => depth(b, v, r * rig.scale)));
          if (d > worst.v) worst = { v: d, at: `${n} ${label}` };
        }
      });
      // About a centimetre at most, a forearm resting on the edge its hand
      // presses on. Before, the knees and toes of a short reach went 20 cm
      // into the wall and a hand reaching for the ledge 10 cm.
      expect(
        worst.v,
        `${name} ${kind} ${run ? "run" : "jump"}: ${worst.at}`,
      ).toBeLessThan(0.012);
    }
}, 60000);
it("bends an arm taken up by the IK the way its clip bent it", () => {
  // At no weight the arm is left as it was, and a little weight moves it a
  // little: the IK does not turn it half round about its own length.
  const rig = makeRig(),
    pose = restPose();
  pose.q[index.LeftUpperArm] = euler(-30, 0, -10);
  pose.q[index.LeftLowerArm] = euler(-50);
  const before = solve(rig, pose),
    to: Vec = [-0.25, 1.6, 0.4];
  for (const w of [0.01, 0.1]) {
    const p = {
      q: pose.q.map((q) => [...q] as Quat),
      root: [...pose.root] as Vec,
    };
    limb(rig, p, index.LeftHand, to, [-0.7, -0.4, -0.6], w);
    const after = solve(rig, p);
    expect(
      angle(after.turn[index.LeftUpperArm], before.turn[index.LeftUpperArm]),
    ).toBeLessThan(60 * w + 1);
    const elbow = after.at[index.LeftLowerArm].map(
      (x, i) => x - before.at[index.LeftLowerArm][i],
    );
    expect(Math.hypot(...elbow)).toBeLessThan(0.5 * w + 0.01);
  }
  // At full weight it reaches, bent the clip's way: the forearm comes
  // forward onto the front of the upper arm, as an elbow bends.
  limb(rig, pose, index.LeftHand, to, [-0.7, -0.4, -0.6], 1);
  const s = solve(rig, pose),
    hand = s.at[index.LeftHand];
  expect(Math.hypot(...hand.map((x, i) => x - to[i]))).toBeLessThan(0.01);
  const fore = rotate(s.turn[index.LeftLowerArm], [0, -1, 0]),
    front = rotate(s.turn[index.LeftUpperArm], [0, 0, 1]);
  expect(
    fore[0] * front[0] + fore[1] * front[1] + fore[2] * front[2],
  ).toBeGreaterThan(0);
});
