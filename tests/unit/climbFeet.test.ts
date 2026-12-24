import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, expect, it } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids, type Box } from "../../src/world";
import { strips } from "../../src/holds";
import { Animator } from "../../src/animator";
import { gripHands, PlayerDriver } from "../../src/characterMotion";
import { Combat } from "../../src/combat";
import {
  leapFeet,
  mantleFeet,
  mantling,
  leap,
  pushPlant,
} from "../../src/traversal";
import { Facades, parseKit } from "../../src/facades";
import { setDrawnRelief } from "../../src/drawnRelief";
import { index, solve, type Pose, type Vec } from "../../src/skeleton";
import { bodies, skin, skinExact, type Body } from "./bodyVolume";

// Walking up the wall before the pull over the top and the step up a
// storey, the feet press on the face of the wall, soles to it, and swing
// clear of it between steps: no skinned vertex of a foot or shin goes into
// the wall or the ledge strips standing out from it, for every figure, as
// the renderer skins it. On a house front from the village kit, which is
// drawn up to 12 cm proud of the box the sim climbs, they keep out of the
// drawn front as well.
afterAll(() => setDrawnRelief());
const keys = (...k: string[]) => new Set(k);
const legs = new Set([
  index.LeftLowerLeg,
  index.LeftFoot,
  index.RightLowerLeg,
  index.RightFoot,
]);
// The two steps up the wall, until the third lifts for the ledge; that
// step onto the ledge; and the push up and over, or up to the next ledge.
const phases = ["wall steps", "onto the ledge", "push up"] as const;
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
    const step = (k: Set<string>, jump = false) => {
      move(p, k, 0, jump);
      const pose = animator.update(1 / 60, driver.motion(1 / 60, p, combat, 0));
      gripHands(b.rig, pose, p);
      const m = p.tr.grip?.move;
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
  } finally {
    solids.splice(solids.indexOf(wall), 1);
  }
}
// How far a point is inside a box through any face but its top: a foot
// standing on a ledge or the top is the stand's own business.
function sink(b: Box, v: Vec) {
  const q = [v[0] - b.x, v[1] - b.y, v[2] - b.z].map(
    (x, i) => [b.w, b.h, b.d][i] / 2 - Math.abs(x),
  );
  if (q.some((x) => x <= 0)) return 0;
  const top = b.y + b.h / 2 - v[1];
  const least = Math.min(...q);
  return top <= least + 1e-9 ? 0 : least;
}
// The kit's front on the 9 m wall, as its triangles, and how far it stands
// proud of the face at z 96 on a centimetre grid, read straight off them.
const tall = box(100, 4.5, 100, 8, 9, 8, "#fff"),
  low = box(100, 1.5, 100, 8, 3, 8, "#fff");
const kit = new Facades(
  parseKit(
    readFileSync(resolve(__dirname, "../../assets/models/village/kit.glb")),
  ),
);
const front: number[][] = [...kit.house(tall, [tall]).sets.values()].map((g) =>
  g.i.flatMap((v) => g.p.slice(v * 3, v * 3 + 3)),
);
const face = 96,
  grid = { x0: 95.8, y0: 0, nx: 840, ny: 910, cell: 0.01 },
  drawn = new Float32Array(grid.nx * grid.ny);
for (const t of front)
  for (let k = 0; k + 8 < t.length; k += 9) {
    const c = [0, 1, 2].map((j) => t.slice(k + j * 3, k + j * 3 + 3)),
      pr = c.map((v) => face - v[2]);
    if (Math.max(...pr) <= 0) continue;
    const [a, b, e] = c,
      det = (b[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-9) continue;
    const cellOf = (v: number, o: number) => Math.floor((v - o) / grid.cell),
      i0 = Math.max(0, cellOf(Math.min(a[0], b[0], e[0]), grid.x0)),
      i1 = Math.min(grid.nx - 1, cellOf(Math.max(a[0], b[0], e[0]), grid.x0)),
      j0 = Math.max(0, cellOf(Math.min(a[1], b[1], e[1]), grid.y0)),
      j1 = Math.min(grid.ny - 1, cellOf(Math.max(a[1], b[1], e[1]), grid.y0));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const x = grid.x0 + (i + 0.5) * grid.cell,
          y = grid.y0 + (j + 0.5) * grid.cell,
          l1 = ((x - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (y - a[1])) / det,
          l2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det,
          l0 = 1 - l1 - l2;
        if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
        const v = l0 * pr[0] + l1 * pr[1] + l2 * pr[2],
          at = i * grid.ny + j;
        if (v > drawn[at]) drawn[at] = v;
      }
  }
// How far a point in front of the face is inside the drawn front.
function intoFront(v: Vec) {
  const out = face - v[2],
    i = Math.floor((v[0] - grid.x0) / grid.cell),
    j = Math.floor((v[1] - grid.y0) / grid.cell);
  // Over the top, or standing on it at the edge, is the top's.
  if (out < 0 || v[1] > 8.99) return 0;
  if (i < 0 || j < 0 || i >= grid.nx || j >= grid.ny) return 0;
  return Math.max(0, drawn[i * grid.ny + j] - out);
}
type Case = { name: string; wall: Box; dressed: boolean };
const cases: Case[] = [
  { name: "3 m bare", wall: low, dressed: false },
  { name: "9 m bare", wall: tall, dressed: false },
  { name: "9 m house front", wall: tall, dressed: true },
];
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
for (const b of bodies()) {
  it(`keeps ${b.name}'s feet and shins out of the wall as it walks up it`, () => {
    const pick = b.rest
      .map((_, i) => i)
      .filter((i) => {
        let best = 0;
        for (let k = 1; k < 4; k++)
          if (b.weights[i * 4 + k] > b.weights[i * 4 + best]) best = k;
        return legs.has(b.joints[i * 4 + best]);
      });
    const at = (s: ReturnType<typeof solve>, i: number) =>
      b.locals ? skinExact(b, s, i) : skin(b, s, i);
    const report: Record<string, Record<Phase, string>> = {},
      all: { c: Case; worst: Record<string, { v: number; at: string }> }[] = [];
    for (const c of cases) {
      setDrawnRelief(
        c.dressed ? (o) => (o === c.wall ? front : undefined) : undefined,
      );
      const boxes = [c.wall, ...strips(c.wall)],
        worst = Object.fromEntries(phases.map((f) => [f, { v: 0, at: "" }]));
      climb(b, c.wall, (p, pose, phase, label) => {
        const s = solve(b.rig, pose),
          cos = Math.cos(p.facing),
          sin = Math.sin(p.facing);
        let d = 0;
        for (const i of pick) {
          const v = at(s, i),
            w: Vec = [
              p.x + v[0] * cos + v[2] * sin,
              p.y + v[1],
              p.z - v[0] * sin + v[2] * cos,
            ];
          for (const x of boxes) d = Math.max(d, sink(x, w));
          if (c.dressed) d = Math.max(d, intoFront(w));
        }
        if (d > worst[phase].v) worst[phase] = { v: d, at: label };
      });
      setDrawnRelief();
      report[c.name] = Object.fromEntries(
        phases.map((f) => [f, `${cm(worst[f].v)} (${worst[f].at})`]),
      ) as Record<Phase, string>;
      all.push({ c, worst });
    }
    // The measures, for a look: npx vitest run climbFeet --reporter=verbose
    console.log(b.name, report);
    for (const { c, worst } of all) {
      // The two steps up the wall: the soles on the face, under a
      // centimetre and a half into it at most. Before, the toes of the
      // second step went 7 cm into a house front, and a knee guard 4 cm
      // into a bare wall as the first step lifted.
      expect(
        worst["wall steps"].v,
        `${b.name} ${c.name} wall steps: ${worst["wall steps"].at}`,
      ).toBeLessThan(0.015);
      // Onto the ledge and up over it: under 5 cm, a boot's heel or a calf
      // brushing the very edge of the top, or the beam drawn along it.
      // Before, up to 10 cm into a house front.
      for (const f of phases)
        expect(
          worst[f].v,
          `${b.name} ${c.name} ${f}: ${worst[f].at}`,
        ).toBeLessThan(0.05);
    }
    // Posing every figure through a long climb takes well over a minute
    // when the whole suite runs at once.
  }, 180_000);
}
