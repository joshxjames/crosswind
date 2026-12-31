import {
  Color3,
  Mesh,
  PBRMaterial,
  VertexData,
  type AbstractMesh,
  type Scene,
} from "@babylonjs/core";
import type { Threat } from "./birds";
import type { Quality } from "./quality";
import { scatter } from "./scatter";
import { sight } from "./sight";
import { Squirrels, type BoughsOf, type Squirrel, type Vec } from "./squirrels";

// Drawing the squirrels (src/squirrels.ts): every one of them in one mesh,
// laid over its bones each frame. A squirrel is a dozen tubes: a body from
// rump to nose, a brush of a tail, two joints to a leg and tufted ears. Its
// back bows and stretches as it bounds, its tail streams behind it, curls up
// over its back when it sits and flicks when it is alarmed.

type Rgb = [number, number, number];
const lin = (c: Rgb): Rgb => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];
const mix = (a: number, b: number, k: number) => a + (b - a) * k,
  blend = (a: Vec, b: Vec, k: number): Vec => [
    mix(a[0], b[0], k),
    mix(a[1], b[1], k),
    mix(a[2], b[2], k),
  ];
// Metres from nose to rump, a little over life so that one shows among trees.
const length = 0.27;
// A joint: where it is, half its width and half its height.
type Joint = { at: Vec; w: number; h: number };
// Bones for how one is held, in lengths of its body: x to its right, y up
// from its feet, z ahead.
export function bones(q: Squirrel, time: number) {
  const phase = ((q.gait / 0.62) % 1) * Math.PI * 2,
    going = Math.min(1, q.pace / 2) * (1 - q.sat),
    steep = q.pose.up[1] < 0.6,
    air = q.place.on === "air",
    // 1 stretched out, -1 gathered up.
    reach = air ? 1 : Math.cos(phase) * going,
    hop = air ? 0 : Math.max(0, Math.sin(phase)) * going * (steep ? 0.1 : 0.32),
    bow = 0.09 * -reach * going,
    n = q.nose,
    low = steep ? -0.06 : 0,
    breathe = 0.006 * Math.sin(time * 9 + q.seed * 9);
  const run: Joint[] = [
      { at: [0, 0.2 + low, -0.46 - 0.05 * reach], w: 0.05, h: 0.05 },
      { at: [0, 0.23 + low, -0.36 - 0.05 * reach], w: 0.13, h: 0.14 },
      { at: [0, 0.27 + low + bow, -0.17], w: 0.145 + breathe, h: 0.155 },
      { at: [0, 0.27 + low + bow * 0.8 - 0.05 * n, 0.03], w: 0.12 + breathe, h: 0.13 },
      { at: [0, 0.24 + low - 0.08 * n, 0.2 + 0.05 * reach], w: 0.1, h: 0.115 },
      { at: [0, 0.29 + low - 0.17 * n, 0.31 + 0.06 * reach], w: 0.075, h: 0.08 },
      { at: [0, 0.33 + low - 0.24 * n, 0.4 + 0.06 * reach], w: 0.1, h: 0.102 },
      { at: [0, 0.31 + low - 0.27 * n, 0.5 + 0.06 * reach], w: 0.062, h: 0.062 },
      { at: [0, 0.28 + low - 0.27 * n, 0.58 + 0.06 * reach], w: 0.02, h: 0.02 },
    ],
    nibble = q.doing === "eat" ? 0.012 * Math.sin(time * 31) : 0,
    sat: Joint[] = [
      { at: [0, 0.06, -0.24], w: 0.06, h: 0.06 },
      { at: [0, 0.15, -0.2], w: 0.15, h: 0.15 },
      { at: [0, 0.29, -0.15], w: 0.15 + breathe, h: 0.15 },
      { at: [0, 0.44, -0.09], w: 0.12 + breathe, h: 0.125 },
      { at: [0, 0.57, -0.03], w: 0.095, h: 0.1 },
      { at: [0, 0.65, 0.02], w: 0.07, h: 0.072 },
      { at: [0, 0.72, 0.08 + nibble], w: 0.1, h: 0.1 },
      { at: [0, 0.7, 0.18 + nibble], w: 0.062, h: 0.062 },
      { at: [0, 0.67, 0.26 + nibble], w: 0.02, h: 0.02 },
    ];
  const body = run.map((j, i): Joint => ({
    at: blend(j.at, sat[i].at, q.sat),
    w: mix(j.w, sat[i].w, q.sat),
    h: mix(j.h, sat[i].h, q.sat),
  }));
  for (const j of body) j.at[1] += hop;
  // ---- Tail ----
  // Streaming while it runs, resting on the way up a stem, up along the back
  // and over at the tip when it sits.
  const beat = time * (10 + 3 * q.seed),
    tail: Joint[] = Array.from({ length: 9 }, (_, i): Joint => {
      const k = i / 8,
        wave = 0.09 * Math.sin(phase - k * 3) * going * k,
        flick =
          q.flick * k * k * (0.3 * Math.max(0, Math.sin(beat)) ** 3 + 0.06 * Math.sin(beat * 2 + k * 2)),
        still = 0.34 * (1 - going) * (steep ? 0.35 : 1),
        out: Vec = [
          0.02 * Math.sin(time * 1.3 + q.seed * 20) * k,
          0.2 + low + hop + 0.1 * k * going + wave + still * Math.sin(k * 2.4) + flick,
          -0.48 - 0.05 * reach - (0.98 - 0.3 * still) * k,
        ],
        up: Vec = [
          0,
          0.05 + 0.98 * Math.sin(k * 1.62) + flick * 0.3,
          -0.26 - 0.17 * Math.sin(k * 3.6) * (1 - 0.3 * k) - 0.24 * k ** 5 - flick * 0.8,
        ];
      const fat = Math.min(1, 0.32 + 1.9 * k) * Math.sqrt(Math.max(0.02, 1 - k ** 5));
      return {
        at: blend(out, up, q.sat),
        w: 0.16 * fat,
        h: 0.15 * fat,
      };
    });
  // ---- Legs ----
  const legs: Joint[][] = [];
  for (const side of [-1, 1]) {
    // Hind: a thigh and a long foot. They land together, ahead of where the
    // fore feet were.
    const swing = 0.2 * -reach * going,
      hip = blend([side * 0.1, 0.2 + low + hop, -0.3], [side * 0.12, 0.13, -0.14], q.sat),
      wide = steep ? 0.2 : 0.13,
      foot = blend(
        [side * wide, 0.012 + hop * 1.1, -0.22 + swing],
        [side * 0.12, 0.012, 0.06],
        q.sat,
      ),
      knee = blend(
        [side * (wide + 0.03), 0.12 + low + hop, -0.16 + swing * 0.6],
        [side * 0.17, 0.12, 0.07],
        q.sat,
      );
    legs.push([
      { at: hip, w: 0.075, h: 0.085 },
      { at: knee, w: 0.055, h: 0.06 },
      { at: blend(foot, [foot[0], foot[1] + 0.02, foot[2] - 0.1], 1), w: 0.026, h: 0.026 },
      { at: [foot[0], foot[1], foot[2] + 0.07], w: 0.022, h: 0.014 },
    ]);
    // Fore: down to the ground, or up at its mouth.
    const chest = body[4].at,
      at = 0.23 + 0.26 * reach * going,
      hand = blend(
        [side * (steep ? 0.17 : 0.075), 0.012 + hop, at],
        [side * 0.035, chest[1] + 0.06, chest[2] + 0.2],
        q.sat,
      ),
      elbow = blend(
        [side * (steep ? 0.15 : 0.1), 0.12 + low + hop, at - 0.07],
        [side * 0.1, chest[1] - 0.06, chest[2] + 0.12],
        q.sat,
      );
    legs.push([
      { at: [side * 0.07, chest[1] - 0.02, chest[2]], w: 0.045, h: 0.05 },
      { at: elbow, w: 0.03, h: 0.032 },
      { at: hand, w: 0.02, h: 0.02 },
      { at: [hand[0], hand[1], hand[2] + 0.035], w: 0.014, h: 0.01 },
    ]);
  }
  // ---- Ears ----
  const head = body[6].at,
    ears = [-1, 1].map((side): Joint[] => [
      { at: [head[0] + side * 0.05, head[1] + 0.055, head[2] - 0.01], w: 0.026, h: 0.018 },
      { at: [head[0] + side * 0.066, head[1] + 0.12, head[2] - 0.02], w: 0.022, h: 0.012 },
      // The tuft.
      { at: [head[0] + side * 0.075, head[1] + 0.2, head[2] - 0.035], w: 0.004, h: 0.004 },
    ]);
  return { body, tail, legs, ears };
}
// ---- The mesh ----
const sides = { body: 8, tail: 7, leg: 4, ear: 4 };
const eyes = 2 * 4;
export const count = {
  points: 9 * sides.body + 9 * sides.tail + 4 * 4 * sides.leg + 2 * 3 * sides.ear + eyes,
  get triangles() {
    return shape().length / 3;
  },
};
export function shape() {
  const out: number[] = [];
  let at = 0;
  const tube = (rings: number, n: number) => {
    for (let r = 0; r + 1 < rings; r++)
      for (let s = 0; s < n; s++) {
        const a = at + r * n + s,
          b = at + r * n + ((s + 1) % n);
        out.push(a, b, a + n, b, b + n, a + n);
      }
    at += rings * n;
  };
  tube(9, sides.body);
  tube(9, sides.tail);
  for (let i = 0; i < 4; i++) tube(4, sides.leg);
  for (let i = 0; i < 2; i++) tube(3, sides.ear);
  for (let i = 0; i < 2; i++) {
    out.push(at, at + 1, at + 2, at, at + 2, at + 3);
    at += 4;
  }
  return out;
}
// Fox red above and cream below, the tail and ear tufts darker; some are
// nearly brown.
export function colours(seed: number) {
  const out: number[] = [],
    k = seed < 0.25 ? 0.62 : 0.88 + 0.24 * seed,
    red: Rgb = [0.52 * k, 0.31 * k, 0.19 * k],
    cream: Rgb = [0.86, 0.79, 0.68],
    brush: Rgb = [0.45 * k, 0.25 * k, 0.15 * k];
  const put = (c: Rgb, dim = 1) =>
    out.push(...(lin(c).map((v) => v * dim) as Rgb), 1);
  for (let r = 0; r < 9; r++)
    for (let s = 0; s < sides.body; s++) {
      const under = -Math.cos((s / sides.body) * Math.PI * 2);
      put(under > 0.6 ? cream : under > 0 && r > 5 ? [0.7, 0.48, 0.32] : red, 0.92 + 0.12 * ((s * 7 + r * 3) % 3) * 0.5);
    }
  for (let r = 0; r < 9; r++)
    for (let s = 0; s < sides.tail; s++)
      put(r > 6 ? [brush[0] * 1.25, brush[1] * 1.3, brush[2] * 1.4] : brush, 0.75 + 0.5 * ((s * 5 + r * 3) % 4) * 0.33);
  for (let l = 0; l < 4; l++)
    for (let r = 0; r < 4; r++)
      for (let s = 0; s < sides.leg; s++) put(r > 1 ? [0.5 * k, 0.25 * k, 0.13 * k] : red);
  for (let e = 0; e < 2; e++)
    for (let r = 0; r < 3; r++)
      for (let s = 0; s < sides.ear; s++) put(r === 2 ? [0.16, 0.09, 0.06] : brush);
  for (let e = 0; e < eyes; e++) put([0.03, 0.025, 0.02]);
  return out;
}
// Lays one over its bones, into the lists from vertex `o` on.
export function lay(
  q: Squirrel,
  time: number,
  p: Float32Array,
  n: Float32Array,
  o: number,
) {
  const { at, up, ahead } = q.pose,
    right: Vec = [
      up[1] * ahead[2] - up[2] * ahead[1],
      up[2] * ahead[0] - up[0] * ahead[2],
      up[0] * ahead[1] - up[1] * ahead[0],
    ],
    size = length * q.size;
  let i = o * 3;
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    for (let a = 0; a < 3; a++) {
      p[i + a] = at[a] + (right[a] * x + up[a] * y + ahead[a] * z) * size;
      n[i + a] = right[a] * nx + up[a] * ny + ahead[a] * nz;
    }
    i += 3;
  };
  const tube = (line: Joint[], sides: number) => {
    let ox = 0,
      oy = 1,
      oz = 0;
    for (let k = 0; k < line.length; k++) {
      const a = line[Math.max(0, k - 1)].at,
        b = line[Math.min(line.length - 1, k + 1)].at,
        { at: c, w, h } = line[k];
      let wx = b[0] - a[0],
        wy = b[1] - a[1],
        wz = b[2] - a[2];
      const l = Math.hypot(wx, wy, wz) || 1;
      wx /= l;
      wy /= l;
      wz /= l;
      // Its own up, carried along from ring to ring so it never twists.
      if (k === 0 && Math.abs(wy) > 0.9) {
        oy = 0;
        oz = -Math.sign(wy);
      }
      const d = ox * wx + oy * wy + oz * wz;
      ox -= d * wx;
      oy -= d * wy;
      oz -= d * wz;
      const m = Math.hypot(ox, oy, oz) || 1;
      ox /= m;
      oy /= m;
      oz /= m;
      const rx = oy * wz - oz * wy,
        ry = oz * wx - ox * wz,
        rz = ox * wy - oy * wx,
        // Ends face along the tube.
        end = k === 0 ? -0.8 : k === line.length - 1 ? 0.8 : 0;
      for (let s = 0; s < sides; s++) {
        const t = (s / sides) * Math.PI * 2,
          x = Math.sin(t),
          y = Math.cos(t),
          nx = rx * x + ox * y + wx * end,
          ny = ry * x + oy * y + wy * end,
          nz = rz * x + oz * y + wz * end,
          q = Math.hypot(nx, ny, nz);
        put(
          c[0] + rx * x * w + ox * y * h,
          c[1] + ry * x * w + oy * y * h,
          c[2] + rz * x * w + oz * y * h,
          nx / q,
          ny / q,
          nz / q,
        );
      }
    }
  };
  const { body, tail, legs, ears } = bones(q, time);
  tube(body, sides.body);
  tube(tail, sides.tail);
  for (const l of legs) tube(l, sides.leg);
  for (const e of ears) tube(e, sides.ear);
  // Eyes, on the sides of its head.
  const h = blend(body[6].at, body[7].at, 0.35);
  for (const side of [-1, 1])
    for (const [y, z] of [
      [0.018, 0],
      [0, 0.02],
      [-0.018, 0],
      [0, -0.02],
    ])
      put(h[0] + side * 0.093, h[1] + 0.022 + y, h[2] + z, side, 0.2, 0.2);
}

const most = 9;
export function createSquirrels(
  scene: Scene,
  boughs: BoughsOf,
  cast?: (m: AbstractMesh) => void,
) {
  const mesh = new Mesh("squirrels", scene),
    data = new VertexData(),
    one = shape(),
    indices: number[] = [],
    p = new Float32Array(most * count.points * 3),
    n = new Float32Array(p.length),
    c = new Float32Array(most * count.points * 4);
  for (let k = 0; k < most; k++)
    for (const i of one) indices.push(i + k * count.points);
  data.positions = p;
  data.normals = n;
  data.colors = c;
  data.indices = indices;
  data.applyToMesh(mesh, true);
  const fur = new PBRMaterial("squirrels", scene);
  fur.albedoColor = Color3.White();
  fur.metallic = 0;
  fur.roughness = 0.9;
  fur.environmentIntensity = 0.8;
  fur.backFaceCulling = false;
  // Light comes softly round fur.
  fur.sheen.isEnabled = false;
  scatter(fur, "canopy");
  mesh.material = fur;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  cast?.(mesh);
  const woods = new Squirrels({
      boughs,
      sees: (x, y, z) => sight.sees(x, y, z, 0.6),
    }),
    dyed: number[] = [];
  let share = 0,
    time = 0,
    shown = 0;
  return {
    woods,
    get list() {
      return woods.list;
    },
    quality(q: Quality) {
      share = q.birds > 0 ? Math.min(most, Math.round(2 + (q.woodland / 32) * 3.4)) : 0;
    },
    update(
      seconds: number,
      eye: { x: number; y: number; z: number },
      threats: Threat[],
      sky: { night: number; rain: number },
    ) {
      time += seconds;
      woods.step(seconds, eye, threats, sky, share);
      let k = 0;
      for (const q of woods.list) {
        if (k >= most) break;
        const [x, y, z] = q.pose.at;
        if (!sight.sees(x, y, z, 0.6, 6)) continue;
        lay(q, time, p, n, k * count.points);
        if (dyed[k] !== q.id) {
          c.set(colours(q.seed), k * count.points * 4);
          dyed[k] = q.id;
          mesh.updateVerticesData("color", c);
        }
        k++;
      }
      if (k) {
        // Those there are none of lie folded away in one point.
        if (k < shown) p.fill(0, k * count.points * 3, shown * count.points * 3);
        mesh.updateVerticesData("position", p);
        mesh.updateVerticesData("normal", n);
      }
      shown = k;
      mesh.setEnabled(k > 0);
    },
    dispose() {
      mesh.dispose();
      fur.dispose();
    },
  };
}
