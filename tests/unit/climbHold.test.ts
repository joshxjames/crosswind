import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  fingerTurns,
  modelJoints,
  modelRig,
  parseModel,
  skinPoint,
  type Model,
} from "../../src/characterRig";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids, type Box } from "../../src/world";
import { strips } from "../../src/holds";
import { leap, leapFeet, mantleFeet, mantling } from "../../src/traversal";
import { Animator } from "../../src/animator";
import {
  ankleHeight,
  footToe,
  gripHands,
  handCurl,
  ledgeGrip,
  PlayerDriver,
  stripDepth,
} from "../../src/characterMotion";
import { Combat } from "../../src/combat";
import {
  handShape,
  index,
  makeRig,
  parents,
  rotate,
  solve,
  type Pose,
  type Rig,
  type Vec,
} from "../../src/skeleton";

// How the hands hold a ledge and the stepping foot stands on it, measured
// on every figure: the hands' own mesh against the corner of the ledge, the
// foot against the top, and the whole body against the ledge's boxes.
const keys = (...k: string[]) => new Set(k);
const load = (name: string) =>
  parseModel(
    new Uint8Array(
      readFileSync(
        resolve(__dirname, `../../assets/models/characters/${name}.glb`),
      ),
    ),
  );
const figures: { name: string; model?: Model; rig: Rig }[] = [
  { name: "procedural", rig: makeRig() },
  ...["ranger", "rangerf", "peasant", "peasantf"].map((name) => {
    const model = load(name);
    return { name, model, rig: modelRig(model) };
  }),
];
// A 12 m block with storey ledges, its face at z 96, or a 3 m one with only
// its top, and the boxes a body must keep out of.
function wall(tall: number) {
  const block = box(100, tall / 2, 100, 8, tall, 8, "#fff");
  return { block, boxes: [block, ...strips(block)] };
}
// Hang from the first hold, then start one move up with W, and call `each`
// with the pose at every tick of it.
function climb(
  rig: Rig,
  tall: number,
  each: (p: Player, pose: Pose, k: number) => void,
  hang?: (p: Player, pose: Pose) => void,
) {
  const { block } = wall(tall);
  solids.push(block);
  try {
    const animator = new Animator(rig),
      driver = new PlayerDriver(),
      combat = new Combat(),
      p = { ...spawn(), x: 100, z: 95.6 };
    let pose = animator.pose;
    const draw = () => {
      pose = animator.update(1 / 60, driver.motion(1 / 60, p, combat, 0));
      gripHands(rig, pose, p, held);
    };
    move(p, keys("KeyE", "KeyW"), 0, true);
    for (let i = 0; i < 60 && !p.tr.grip; i++) {
      move(p, keys("KeyE", "KeyW"), 0, false);
      draw();
    }
    for (let i = 0; i < 40; i++) {
      move(p, keys("KeyE"), 0, false);
      draw();
    }
    hang?.(p, pose);
    move(p, keys("KeyE", "KeyW"), 0, false);
    const m = p.tr.grip!.move!;
    for (let i = 0; i < m.ticks && p.tr.grip?.move; i++) {
      draw();
      each(p, pose, m.tick / m.ticks);
      move(p, keys("KeyE"), 0, false);
    }
    return m;
  } finally {
    solids.splice(solids.indexOf(block), 1);
  }
}
// How firmly each hand held a ledge at the last pose drawn.
const held = [0, 0];
const world = (p: Player, v: Vec): Vec => [p.x + v[0], p.y + v[1], p.z + v[2]];
// A model's hand, skinned: every vertex bound to it or its fingers, in the
// world, with whether it is the thumb's.
function handMesh(model: Model, rig: Rig, pose: Pose, p: Player, side: number) {
  const prefix = side < 0 ? "Left" : "Right",
    bones = new Set(
      model.names
        .map((n, i) => (n.startsWith(prefix) && i >= 17 ? i : -1))
        .filter((i) => i >= 0),
    ),
    hand = index[`${prefix}Hand`];
  bones.add(hand);
  const curl = handCurl(p),
    joints = modelJoints(model, rig, pose, fingerTurns(model, curl, curl)),
    out: { at: Vec; thumb: boolean }[] = [];
  for (const prim of model.primitives) {
    if (prim.group !== "body") continue;
    for (let v = 0; v < prim.positions.length / 3; v++) {
      const js = prim.joints.slice(v * 4, v * 4 + 4),
        ws = prim.weights.slice(v * 4, v * 4 + 4);
      if (js.reduce((t, j, i) => t + (bones.has(j) ? ws[i] : 0), 0) < 0.9)
        continue;
      const rest = prim.positions.slice(v * 3, v * 3 + 3) as Vec,
        at: Vec = [0, 0, 0];
      js.forEach((j, i) => {
        if (!ws[i]) return;
        const q = skinPoint(model, rig, joints, j, rest);
        for (let a = 0; a < 3; a++) at[a] += q[a] * ws[i];
      });
      out.push({
        at: world(p, at),
        thumb: model.names[js[0]].includes("Thumb"),
      });
    }
  }
  return out;
}
// How far a point is inside a box, or 0 outside it.
const inside = (b: Box, v: Vec) =>
  Math.max(
    0,
    Math.min(
      b.w / 2 - Math.abs(v[0] - b.x),
      b.h / 2 - Math.abs(v[1] - b.y),
      b.d / 2 - Math.abs(v[2] - b.z),
    ),
  );
// The corner of the hold a hand is on: a storey ledge's strip, or a top.
const corner = (h: number, top: boolean) => [h, 96 - (top ? 0 : stripDepth)];
const fromCorner = (v: Vec, c: number[]) =>
  Math.hypot(v[1] - c[0], v[2] - c[1]);
it("finds where the knuckles are from each figure's forearm", () => {
  // The rig's estimate of the hand is within a few millimetres of each
  // model's own middle finger.
  for (const { model, rig } of figures) {
    if (!model) continue;
    const k = rig.height / model.height;
    for (const side of [-1, 1]) {
      const real = model.offsets[
        model.names.indexOf(`${side < 0 ? "Left" : "Right"}Middle1`)
      ].map((v) => v * k);
      const { knuckle } = handShape(rig, side);
      expect(Math.hypot(...knuckle.map((v, i) => v - real[i]))).toBeLessThan(
        0.006,
      );
    }
  }
});
it("hooks every figure's fingers over the corner of the ledge, hanging and pulling up", () => {
  for (const { name, model, rig } of figures)
    for (const tall of [12, 3]) {
      // The hands let go of the ledge part way through the move.
      const off = (tall === 3 ? mantling.letGo : leap.letGo[0]) - 0.1,
        c = corner(3, tall === 3);
      let checked = 0;
      const check = (p: Player, pose: Pose, k: number) => {
        if (k > off) return;
        checked++;
        const s = solve(rig, pose);
        for (const side of [-1, 1]) {
          const hand = side < 0 ? index.LeftHand : index.RightHand;
          // Only while the hand holds the ledge: it lets go as the body
          // rises over it out of the arm's reach.
          if (held[side < 0 ? 0 : 1] < 1) continue;
          // The palm side of the hand, from the heel to the knuckles: some
          // of it is on the corner.
          const { knuckle, palm } = handShape(rig, side),
            thick = ledgeGrip.palmThick * rig.scale,
            out = rotate(s.turn[hand], palm).map((v) => v * thick),
            k0 = rotate(s.turn[hand], knuckle);
          const contact = Math.min(
            ...[0, 0.25, 0.5, 0.75, 1].map((f) =>
              fromCorner(
                world(
                  p,
                  s.at[hand].map((x, i) => x + k0[i] * f + out[i]) as Vec,
                ),
                c,
              ),
            ),
          );
          expect(contact, `${name} ${tall} m at ${k.toFixed(2)}`).toBeLessThan(
            0.02,
          );
          if (!model) continue;
          const mesh = handMesh(model, rig, pose, p, side),
            boxes = wall(tall).boxes;
          // The peasant's hands are skinned to its forearms, not its hands.
          if (!mesh.length && name === "peasant") continue;
          // Some of the hand's own skin is on the corner, none of the
          // fingers is more than a squeeze into the ledge, nor the thumb.
          const nearest = Math.min(...mesh.map((v) => fromCorner(v.at, c)));
          expect(nearest, `${name} ${tall} m at ${k.toFixed(2)}`).toBeLessThan(
            0.02,
          );
          for (const v of mesh) {
            const deep = Math.max(...boxes.map((b) => inside(b, v.at)));
            expect(deep, `${name} ${v.thumb ? "thumb" : "hand"}`).toBeLessThan(
              v.thumb ? 0.05 : 0.02,
            );
          }
        }
      };
      climb(rig, tall, check, (p, pose) => check(p, pose, 0));
      expect(checked).toBeGreaterThan(20);
    }
}, 60000);
it("walks the feet up the wall, toes on the face, then stands them on the ledge", () => {
  for (const { name, rig } of figures)
    for (const tall of [12, 3]) {
      const plan = tall === 3 ? mantleFeet : leapFeet,
        ankle = ankleHeight(rig),
        spots: Vec[][] = plan.map(() => []);
      let both = 0;
      climb(rig, tall, (p, pose, k) => {
        const s = solve(rig, pose),
          m = p.tr.grip!.move!;
        const feet = plan.map((q) => {
          const side = m.leg * q.leg < 0 ? -1 : 1;
          return side < 0 ? index.LeftFoot : index.RightFoot;
        });
        plan.forEach((q, i) => {
          if (k < q.on + 0.02 || k > (q.off > 1 ? 1 : q.off - 0.06)) return;
          const foot = feet[i],
            at = world(p, s.at[foot]),
            up = rotate(s.turn[foot], [0, 1, 0]),
            toe = world(
              p,
              s.at[foot].map(
                (v, j) =>
                  v + rotate(s.turn[foot], [0, -ankle, footToe * rig.scale])[j],
              ) as Vec,
            );
          spots[i].push(at);
          const what = `${name} ${tall} m plant ${i} at ${k.toFixed(2)}`;
          if (!q.ledge) {
            // Tipped up, the sole to the face and the toes on it, the
            // ankle where the plan sets it below the hold.
            expect(up[2], what).toBeLessThan(-0.9);
            expect(toe[2], what).toBeGreaterThan(95.98);
            expect(toe[2], what).toBeLessThanOrEqual(96);
            expect(at[1], what).toBeCloseTo(3 - q.drop! * rig.scale, 2);
          } else {
            // Flat on the ledge at the ankle's own height.
            expect(up[1], what).toBeGreaterThan(0.995);
            expect(at[1], what).toBeCloseTo(3 + ankle, 2);
            if (tall === 3) expect(at[2], what).toBeGreaterThan(96.05);
            else {
              // On the strip, the toes to the face and the heel out over
              // its edge.
              expect(toe[2], what).toBeGreaterThan(95.97);
              expect(toe[2], what).toBeLessThanOrEqual(96);
              expect(at[2], what).toBeLessThan(96 - stripDepth);
            }
          }
        });
        // Both feet on the ledge before the spring for the next.
        if (tall === 12 && k > leap.stand && k < leap.plant[1] - 0.02) {
          both++;
          for (const foot of [index.LeftFoot, index.RightFoot])
            expect(world(p, s.at[foot])[1], name).toBeCloseTo(3 + ankle, 2);
        }
      });
      if (tall === 12) expect(both, name).toBeGreaterThan(20);
      // Each foot stays where it was set while it bears the body.
      spots.forEach((list, i) => {
        expect(list.length, `${name} ${tall} plant ${i}`).toBeGreaterThan(2);
        for (const v of list)
          for (let a = 0; a < 3; a++)
            expect(Math.abs(v[a] - list[0][a]), name).toBeLessThan(0.005);
      });
    }
}, 60000);
it("pushes the hips out from the wall as the feet walk up it, then pushes slowly", () => {
  for (const tall of [12, 3]) {
    const zs: number[] = [],
      hips: number[] = [],
      ys: number[] = [],
      ks: number[] = [];
    let hang = 0;
    const rig = makeRig();
    climb(
      rig,
      tall,
      (p, pose, k) => {
        zs.push(p.z);
        ys.push(p.y);
        ks.push(k);
        hips.push(p.z + solve(rig, pose).at[index.Hips][2]);
      },
      (p, pose) => (hang = p.z + solve(rig, pose).at[index.Hips][2]),
    );
    const at = (k: number) => ks.findIndex((v) => v >= k);
    const feet = tall === 3 ? mantleFeet : leapFeet;
    // Both feet on the wall: the body out from its hang on the arms,
    // the hips 10 to 30 cm further from the face, never into it, and a
    // little further where the head would lean into a ledge's strip.
    for (let i = at(feet[1].on); i < at(feet[1].off - 0.02); i++) {
      expect(zs[i]).toBeLessThan(95.64 - 0.06);
      expect(hang - hips[i]).toBeGreaterThan(0.1);
      expect(hang - hips[i], `${tall} k ${ks[i]}`).toBeLessThan(0.35);
    }
    for (const z of zs.slice(0, at(0.6))) expect(z).toBeLessThan(95.64 + 1e-9);
    // The push is slowest early on, as the weight comes onto the foot.
    const on = (tall === 3 ? mantling : leap).plant[0],
      rate = (a: number, b: number) =>
        (ys[at(b)] - ys[at(a)]) / (at(b) - at(a));
    expect(rate(on, on + 0.06)).toBeLessThan(0.75 * rate(on + 0.14, on + 0.22));
  }
});
it("keeps every part of the body out of the ledge through the climb", () => {
  // The joints and points along every bone, for the reference figure and
  // an imported one, through the step up and the pull over the top.
  for (const { name, rig } of [figures[0], figures[1]])
    for (const tall of [12, 3]) {
      const { boxes } = wall(tall);
      let worst = 0,
        where = "";
      climb(rig, tall, (p, pose, k) => {
        const s = solve(rig, pose).at;
        for (let b = 1; b < s.length; b++)
          for (const f of [0, 0.25, 0.5, 0.75, 1]) {
            const a = s[parents[b]],
              v = world(p, a.map((x, i) => x + (s[b][i] - x) * f) as Vec);
            const deep = Math.max(...boxes.map((x) => inside(x, v)));
            if (deep > worst) {
              worst = deep;
              where = `${b} at ${k.toFixed(2)}`;
            }
          }
        // And the toes, from each ankle.
        for (const foot of [index.LeftFoot, index.RightFoot]) {
          const t = rotate(solve(rig, pose).turn[foot], [
              0,
              -0.5 * ankleHeight(rig),
              footToe * rig.scale,
            ]),
            v = world(p, s[foot].map((x, i) => x + t[i]) as Vec);
          const deep = Math.max(...boxes.map((x) => inside(x, v)));
          if (deep > worst) {
            worst = deep;
            where = `toes ${foot} at ${k.toFixed(2)}`;
          }
        }
      });
      expect(worst, `${name} ${tall} m: ${where}`).toBeLessThan(0.02);
    }
}, 60000);
