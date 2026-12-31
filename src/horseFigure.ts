import { euler, rotate, type Vec } from "./skeleton";
import type { Coat } from "./horses";

// The horse, made in code: its bones, its lofted body and tack, and the
// pose of each stride. No rendering here. Metres, feet at the origin, Y up,
// Z forward, X to the right; every bone rests unturned, as people's do
// (src/skeleton.ts), so a turn of minus X swings a hanging leg forward.
export const horseBones = [
  "Body",
  "Fore",
  "Hind",
  "Neck",
  "Crest",
  "Head",
  "Tail",
  "TailTip",
  "Rein",
  ...["L", "R"].flatMap((s) => [
    "Arm" + s,
    "Cannon" + s,
    "Hoof" + s,
    "Thigh" + s,
    "Gaskin" + s,
    "Hock" + s,
    "HindHoof" + s,
  ]),
];
const id = Object.fromEntries(horseBones.map((n, i) => [n, i]));
const joint: [string, string, Vec][] = [
  ["Body", "", [0, 1.17, 0]],
  ["Fore", "Body", [0, 1.2, 0.2]],
  ["Hind", "Body", [0, 1.22, -0.3]],
  ["Neck", "Fore", [0, 1.3, 0.6]],
  ["Crest", "Neck", [0, 1.6, 0.86]],
  ["Head", "Crest", [0, 1.94, 1.06]],
  ["Tail", "Hind", [0, 1.36, -0.95]],
  ["TailTip", "Tail", [0, 1.02, -1.08]],
  // The ends of the reins, up in a rider's hands or down on the withers.
  ["Rein", "Fore", [0, 1.57, 0.68]],
  ...([-1, 1] as const).flatMap((k): [string, string, Vec][] => {
    const s = k < 0 ? "L" : "R";
    return [
      ["Arm" + s, "Fore", [0.16 * k, 1.28, 0.44]],
      ["Cannon" + s, "Arm" + s, [0.155 * k, 0.51, 0.5]],
      ["Hoof" + s, "Cannon" + s, [0.155 * k, 0.17, 0.5]],
      ["Thigh" + s, "Hind", [0.17 * k, 1.24, -0.6]],
      ["Gaskin" + s, "Thigh" + s, [0.17 * k, 0.86, -0.5]],
      ["Hock" + s, "Gaskin" + s, [0.16 * k, 0.56, -0.79]],
      ["HindHoof" + s, "Hock" + s, [0.16 * k, 0.17, -0.73]],
    ];
  }),
];
export const horseRig = horseBones.map((name) => {
  const [, parent, at] = joint.find((j) => j[0] === name)!,
    up = parent ? id[parent] : -1,
    from = parent ? joint.find((j) => j[0] === parent)![2] : [0, 0, 0];
  return {
    name,
    parent: up,
    at,
    offset: at.map((v, i) => v - from[i]) as Vec,
  };
});

type Tone = [number, number, number];
const tone = (hex: string): Tone =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Tone;
// Each coat: the body, the belly's shade, the points (legs, mane, tail) and
// the muzzle, and whether it has white socks and a blaze.
const dyes: Record<
  Coat,
  { body: string; belly: string; points: string; hair: string; white: boolean }
> = {
  bay: {
    body: "#7a4526",
    belly: "#8a5733",
    points: "#2a1c16",
    hair: "#1d1512",
    white: false,
  },
  chestnut: {
    body: "#8f4a24",
    belly: "#a05f34",
    points: "#7a3d1e",
    hair: "#a5683a",
    white: true,
  },
  black: {
    body: "#2c2624",
    belly: "#3a322e",
    points: "#1c1817",
    hair: "#151212",
    white: false,
  },
  grey: {
    body: "#a9a6a0",
    belly: "#c0bdb6",
    points: "#6b6864",
    hair: "#d5d1c8",
    white: false,
  },
  dun: {
    body: "#b08a58",
    belly: "#c3a274",
    points: "#4b3626",
    hair: "#33261d",
    white: true,
  },
};
// One cross-section of a tube along a line in the plane of the horse: where
// it is, half its width across and half its depth, its colour, and the bones
// that carry it.
type Ring = {
  at: Vec;
  rx: number;
  ry: number;
  tone: Tone;
  bones: [string, number][];
  // The underside's colour, when it differs.
  under?: Tone;
  // How much its upper half narrows to a ridge, as the withers and the
  // crest of the neck do.
  ridge?: number;
};
// More rings between those given, along a smooth curve through them, so a
// tube is rounded and its colours run into each other.
function finer(rings: Ring[], times: number): Ring[] {
  const out: Ring[] = [];
  const at = (i: number) => rings[Math.min(rings.length - 1, Math.max(0, i))];
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < times; k++) {
      const t = k / times,
        [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const curve = (f: (r: Ring) => number) => {
        const [v0, v1, v2, v3] = [f(p), f(a), f(b), f(q)],
          m1 = (v2 - v0) / 2,
          m2 = (v3 - v1) / 2;
        return (
          (2 * t ** 3 - 3 * t ** 2 + 1) * v1 +
          (t ** 3 - 2 * t ** 2 + t) * m1 +
          (-2 * t ** 3 + 3 * t ** 2) * v2 +
          (t ** 3 - t ** 2) * m2
        );
      };
      const line = (f: (r: Ring) => number) => f(a) + (f(b) - f(a)) * t;
      const carried = new Map<string, number>();
      for (const [n, w] of a.bones) carried.set(n, w * (1 - t));
      for (const [n, w] of b.bones)
        carried.set(n, (carried.get(n) ?? 0) + w * t);
      const four = [...carried]
          .filter(([, w]) => w > 0)
          .sort((x, y) => y[1] - x[1])
          .slice(0, 4),
        whole = four.reduce((s, [, w]) => s + w, 0);
      out.push({
        at: [0, 1, 2].map((m) => curve((r) => r.at[m])) as Vec,
        rx: Math.max(
          0.001,
          curve((r) => r.rx),
        ),
        ry: Math.max(
          0.001,
          curve((r) => r.ry),
        ),
        tone: [0, 1, 2].map((m) => line((r) => r.tone[m])) as Tone,
        under:
          a.under && b.under
            ? ([0, 1, 2].map((m) => line((r) => r.under![m])) as Tone)
            : undefined,
        ridge: line((r) => r.ridge ?? 0),
        bones: four.map(([n, w]) => [n, w / whole]),
      });
    }
  out.push(rings[rings.length - 1]);
  return out;
}
// Soft blotches, -1 to 1, over the coat: no hide is one flat colour.
function blotch(x: number, y: number, z: number, size: number) {
  const f = (v: number) => (v / size) * 2 * Math.PI;
  return (
    (Math.sin(f(x) + 1.7 * Math.sin(f(y) * 0.7)) +
      Math.sin(f(y) * 1.1 + 1.3 * Math.sin(f(z) * 0.8 + 2)) +
      Math.sin(f(z) * 0.9 + 1.5 * Math.sin(f(x) * 0.6 + 4))) /
    3
  );
}
export type HorseGeometry = {
  positions: number[];
  normals: number[];
  colours: number[];
  joints: number[];
  weights: number[];
  indices: number[];
};
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
class Build {
  positions: number[] = [];
  colours: number[] = [];
  joints: number[] = [];
  weights: number[] = [];
  indices: number[] = [];
  // How uneven the colour is: hide, not tack; and a grey's dapples.
  hide = 0;
  dapple = 0;
  vertex(p: Vec, c: Tone, bones: [string, number][]) {
    this.positions.push(...p);
    const k =
      1 +
      this.hide * blotch(p[0], p[1], p[2], 0.55) +
      this.dapple * blotch(p[0] + 3, p[1], p[2], 0.17);
    this.colours.push(...c.map((v) => Math.min(1, v * k)), 1);
    for (let i = 0; i < 4; i++) {
      this.joints.push(id[bones[i]?.[0] ?? "Body"]);
      this.weights.push(bones[i]?.[1] ?? 0);
    }
    return this.positions.length / 3 - 1;
  }
  // `arc` keeps only the part of each ring this far, in degrees, either side
  // of its top; `round` above 2 squares the section off.
  tube(rings: Ring[], sides = 14, arc = 180, round = 2) {
    const start: number[] = [],
      closed = arc === 180,
      n = closed ? sides : sides + 1;
    rings.forEach((r, i) => {
      const a = rings[Math.max(0, i - 1)].at,
        b = rings[Math.min(rings.length - 1, i + 1)].at,
        d = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1,
        // Along the tube, and out of its back: up when it runs forward.
        along: Vec = [0, (b[1] - a[1]) / d, (b[2] - a[2]) / d],
        back: Vec = [0, along[2], -along[1]];
      start.push(this.positions.length / 3);
      for (let j = 0; j < n; j++) {
        const th =
            ((closed ? (j / sides) * 360 : -arc + (j / sides) * 2 * arc) *
              Math.PI) /
            180,
          s = Math.sin(th),
          c = Math.cos(th),
          e = 2 / round,
          x =
            Math.sign(s) *
            Math.abs(s) ** e *
            r.rx *
            (1 - (r.ridge ?? 0) * Math.max(0, c) ** 1.5),
          y = Math.sign(c) * Math.abs(c) ** e * r.ry,
          shade = r.under ? Math.max(0, -c) ** 1.5 : 0;
        this.vertex(
          [r.at[0] + x, r.at[1] + back[1] * y, r.at[2] + back[2] * y],
          r.tone.map((v, k) => v + ((r.under?.[k] ?? v) - v) * shade) as Tone,
          r.bones,
        );
      }
    });
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < sides; j++) {
        const a = start[i] + j,
          b = start[i] + ((j + 1) % n),
          c = start[i + 1] + j,
          d = start[i + 1] + ((j + 1) % n);
        this.indices.push(a, b, c, b, d, c);
      }
  }
  finish(): HorseGeometry {
    const { positions: p, indices } = this,
      normals = p.map(() => 0);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => {
          const v = indices[i + k] * 3;
          return [p[v], p[v + 1], p[v + 2]] as Vec;
        }),
        n = cross(
          [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        );
      for (let k = 0; k < 3; k++)
        for (let m = 0; m < 3; m++) normals[indices[i + k] * 3 + m] += n[m];
    }
    for (let i = 0; i < normals.length; i += 3) {
      const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
      for (let m = 0; m < 3; m++) normals[i + m] /= l;
    }
    return {
      positions: p,
      normals,
      colours: this.colours,
      joints: this.joints,
      weights: this.weights,
      indices,
    };
  }
}
const mix = (a: string, b: string, k: number): [string, number][] =>
  k <= 0
    ? [[a, 1]]
    : k >= 1
      ? [[b, 1]]
      : [
          [a, 1 - k],
          [b, k],
        ];
const one = (n: string): [string, number][] => [[n, 1]];
// The trunk's carriers by how far forward it is.
const trunk = (z: number): [string, number][] =>
  z < 0
    ? mix("Body", "Hind", (-z - 0.12) / 0.4)
    : mix("Body", "Fore", (z - 0.05) / 0.35);
// Along the back: the withers, the dip the saddle lies in, the loins and
// the round of the croup down to the dock. Along the belly: deep at the
// girth, tucked up to the flanks. [z, top, bottom, half width, ridge]
const outline: [number, number, number, number, number][] = [
  [-1.0, 1.275, 1.245, 0.015, 0],
  [-0.975, 1.37, 1.14, 0.1, 0],
  [-0.91, 1.44, 1.03, 0.18, 0],
  [-0.79, 1.51, 0.945, 0.25, 0.05],
  [-0.63, 1.545, 0.915, 0.288, 0.08],
  [-0.48, 1.54, 0.9, 0.29, 0.08],
  [-0.32, 1.505, 0.865, 0.276, 0.04],
  [-0.16, 1.465, 0.83, 0.284, 0],
  [0.0, 1.445, 0.808, 0.296, 0],
  [0.14, 1.455, 0.8, 0.29, 0.06],
  [0.26, 1.49, 0.8, 0.27, 0.25],
  [0.37, 1.53, 0.812, 0.25, 0.42],
  [0.48, 1.535, 0.835, 0.236, 0.4],
  [0.58, 1.505, 0.868, 0.217, 0.25],
  [0.68, 1.45, 0.92, 0.182, 0.1],
  [0.77, 1.36, 1.01, 0.122, 0],
  [0.825, 1.25, 1.13, 0.045, 0],
  [0.835, 1.2, 1.18, 0.008, 0],
];
const barrel = outline.map(
  ([z, top, low, rx]): [number, number, number, number] => [
    z,
    (top + low) / 2,
    rx,
    (top - low) / 2,
  ],
);
function barrelAt(z: number) {
  for (let i = 0; i + 1 < barrel.length; i++) {
    const a = barrel[i],
      b = barrel[i + 1];
    if (z >= a[0] && z <= b[0]) {
      const k = (z - a[0]) / (b[0] - a[0]);
      return [1, 2, 3].map((m) => a[m] + (b[m] - a[m]) * k);
    }
  }
  return barrel[0].slice(1);
}
// Where a rider's feet and hands go: the tread of each stirrup, hung from
// the saddle, and the ends of the reins, up over the pommel.
export const stirrup = { x: 0.365, y: 0.745, z: 0.1 };
export const reinEnd = { x: 0.07, y: 1.63, z: 0.2 };
export function horseGeometry(coat: Coat, saddled = true): HorseGeometry {
  const b = new Build(),
    dye = dyes[coat],
    body = tone(dye.body),
    belly = tone(dye.belly),
    points = tone(dye.points),
    hair = tone(dye.hair),
    white = tone("#d9d2c4"),
    horn = tone("#39322c"),
    leather = tone("#4a2c1a"),
    dark = tone("#2b1a11"),
    cloth = tone("#6d2a2a"),
    iron = tone("#7d8287");
  b.hide = 0.07;
  b.dapple = coat === "grey" ? 0.1 : 0;
  b.tube(
    finer(
      barrel.map(([z, y, rx, ry], i) => ({
        at: [0, y, z],
        rx,
        ry,
        tone: body,
        under: belly,
        ridge: outline[i][4],
        bones: trunk(z),
      })),
      2,
    ),
    24,
  );
  // The neck, deep where it leaves the chest, narrow at the poll.
  const neck: [number, number, number, number, [string, number][]][] = [
    [1.18, 0.44, 0.19, 0.31, one("Fore")],
    [1.3, 0.57, 0.17, 0.295, mix("Fore", "Neck", 0.4)],
    [1.445, 0.705, 0.138, 0.258, mix("Fore", "Neck", 0.85)],
    [1.6, 0.83, 0.112, 0.216, mix("Neck", "Crest", 0.45)],
    [1.75, 0.935, 0.095, 0.179, one("Crest")],
    [1.878, 1.015, 0.085, 0.147, mix("Crest", "Head", 0.3)],
    [1.955, 1.06, 0.072, 0.113, mix("Crest", "Head", 0.7)],
    [1.99, 1.095, 0.02, 0.04, one("Head")],
  ];
  b.tube(
    finer(
      neck.map(([y, z, rx, ry, bones], i) => ({
        at: [0, y, z],
        rx,
        ry,
        tone: body,
        ridge: i < 6 ? 0.38 : 0.1,
        bones,
      })),
      2,
    ),
    18,
  );
  // The head: cheek, face and muzzle.
  const head: [number, number, number, number, Tone][] = [
    [2.0, 1.05, 0.02, 0.03, body],
    [1.975, 1.09, 0.062, 0.075, body],
    [1.92, 1.15, 0.088, 0.118, body],
    [1.845, 1.225, 0.092, 0.132, body],
    [1.765, 1.3, 0.077, 0.112, body],
    [1.68, 1.375, 0.06, 0.084, body],
    [1.6, 1.44, 0.054, 0.072, points],
    [1.53, 1.495, 0.058, 0.07, points],
    [1.485, 1.53, 0.05, 0.056, points],
    [1.465, 1.545, 0.01, 0.012, points],
  ];
  b.tube(
    finer(
      head.map(([y, z, rx, ry, c]) => ({
        at: [0, y, z],
        rx,
        ry,
        tone: c,
        bones: one("Head"),
      })),
      2,
    ),
    16,
    180,
    2.3,
  );
  if (dye.white)
    b.tube(
      head.slice(2, 7).map(([y, z, rx, ry]) => ({
        at: [0, y, z],
        rx: rx * 1.03,
        ry: ry * 1.03,
        tone: white,
        bones: one("Head"),
      })),
      4,
      16,
      2.3,
    );
  for (const k of [-1, 1]) {
    // Ears, eyes and nostrils.
    b.tube(
      [
        [1.96, 1.07, 0.03, 0.022],
        [2.02, 1.07, 0.032, 0.02],
        [2.08, 1.08, 0.02, 0.014],
        [2.125, 1.095, 0.003, 0.003],
      ].map(([y, z, rx, ry]) => ({
        at: [k * 0.052, y, z] as Vec,
        rx,
        ry,
        tone: body,
        bones: one("Head"),
      })),
      8,
    );
    const bead = (at: Vec, r: number, c: Tone) =>
      b.tube(
        [-1, -0.7, 0, 0.7, 1].map((u) => ({
          at: [at[0], at[1] + u * r, at[2]] as Vec,
          rx: Math.sqrt(1 - u * u) * r + 0.001,
          ry: Math.sqrt(1 - u * u) * r + 0.001,
          tone: c,
          bones: one("Head"),
        })),
        8,
      );
    bead([k * 0.078, 1.885, 1.225], 0.024, tone("#120d0a"));
    bead([k * 0.043, 1.545, 1.525], 0.016, tone("#140f0d"));
    // The forelegs and the hind, down to the hooves.
    const s = k < 0 ? "L" : "R",
      sock = dye.white ? white : points,
      fore: [number, number, number, number, Tone, [string, number][]][] = [
        // The shoulder blade and the arm, over the ribs, then the forearm.
        [1.4, 0.36, 0.035, 0.08, body, one("Fore")],
        [1.3, 0.4, 0.09, 0.16, body, mix("Fore", "Arm" + s, 0.25)],
        [1.16, 0.45, 0.112, 0.185, body, mix("Fore", "Arm" + s, 0.5)],
        [1.02, 0.47, 0.103, 0.15, body, mix("Fore", "Arm" + s, 0.75)],
        [0.89, 0.478, 0.082, 0.112, body, one("Arm" + s)],
        [0.75, 0.486, 0.062, 0.08, body, one("Arm" + s)],
        [0.65, 0.494, 0.05, 0.059, body, one("Arm" + s)],
        [0.59, 0.5, 0.046, 0.052, points, one("Arm" + s)],
        [0.51, 0.505, 0.05, 0.055, points, mix("Arm" + s, "Cannon" + s, 0.5)],
        [0.44, 0.497, 0.038, 0.042, points, one("Cannon" + s)],
        [0.3, 0.492, 0.032, 0.037, points, one("Cannon" + s)],
        [0.22, 0.492, 0.036, 0.042, sock, one("Cannon" + s)],
        [0.17, 0.497, 0.042, 0.047, sock, mix("Cannon" + s, "Hoof" + s, 0.5)],
        [0.115, 0.52, 0.036, 0.041, sock, one("Hoof" + s)],
        [0.078, 0.535, 0.046, 0.052, sock, one("Hoof" + s)],
        [0.07, 0.538, 0.052, 0.058, horn, one("Hoof" + s)],
        [0.004, 0.56, 0.064, 0.076, horn, one("Hoof" + s)],
        [0, 0.56, 0.01, 0.01, horn, one("Hoof" + s)],
      ],
      hind: typeof fore = [
        // The haunch, the thigh down to the stifle and the gaskin.
        [1.44, -0.6, 0.04, 0.09, body, one("Hind")],
        [1.33, -0.62, 0.11, 0.2, body, mix("Hind", "Thigh" + s, 0.2)],
        [1.18, -0.63, 0.142, 0.252, body, mix("Hind", "Thigh" + s, 0.45)],
        [1.03, -0.615, 0.14, 0.24, body, mix("Hind", "Thigh" + s, 0.75)],
        [0.91, -0.59, 0.114, 0.185, body, one("Thigh" + s)],
        [0.8, -0.6, 0.087, 0.13, body, mix("Thigh" + s, "Gaskin" + s, 0.6)],
        [0.7, -0.67, 0.064, 0.09, body, one("Gaskin" + s)],
        [0.62, -0.745, 0.048, 0.062, body, one("Gaskin" + s)],
        [0.55, -0.79, 0.046, 0.06, points, mix("Gaskin" + s, "Hock" + s, 0.5)],
        [0.48, -0.785, 0.04, 0.048, points, one("Hock" + s)],
        [0.34, -0.76, 0.034, 0.04, points, one("Hock" + s)],
        [0.23, -0.742, 0.037, 0.043, sock, one("Hock" + s)],
        [
          0.17,
          -0.733,
          0.043,
          0.048,
          sock,
          mix("Hock" + s, "HindHoof" + s, 0.5),
        ],
        [0.115, -0.71, 0.036, 0.041, sock, one("HindHoof" + s)],
        [0.078, -0.695, 0.046, 0.052, sock, one("HindHoof" + s)],
        [0.07, -0.692, 0.052, 0.058, horn, one("HindHoof" + s)],
        [0.004, -0.67, 0.064, 0.076, horn, one("HindHoof" + s)],
        [0, -0.67, 0.01, 0.01, horn, one("HindHoof" + s)],
      ];
    for (const [leg, x, top] of [
      [fore, 0.155, 0.148],
      [hind, 0.16, 0.155],
    ] as const) {
      const rings = leg.map(([y, z, rx, ry, c, bones]): Ring => ({
          at: [k * (y > 0.95 ? top : x), y, z],
          rx,
          ry,
          tone: c,
          bones,
        })),
        // Rounded down to the fetlock; the hoof keeps its edges.
        hoof = leg.findIndex(([y]) => y < 0.12);
      b.tube(
        [...finer(rings.slice(0, hoof + 1), 2), ...rings.slice(hoof + 1)],
        14,
      );
    }
  }
  // The mane, locks falling to the right of the crest, and a forelock.
  const crest = neck.slice(1, 7);
  for (let i = 0; i < 15; i++) {
    const u = (i / 14) * (crest.length - 1.001),
      a = crest[Math.floor(u)],
      c = crest[Math.floor(u) + 1],
      k = u % 1,
      at = (m: 0 | 1 | 2 | 3) => a[m] + (c[m] - a[m]) * k,
      // Out along the back of the neck, which leans forward.
      top: Vec = [0, at(0) + at(3) * 0.6, at(1) - at(3) * 0.72],
      long = 0.2 + 0.05 * ((i * 7) % 3),
      bones = k < 0.5 ? a[4] : c[4];
    b.tube(
      [
        [0, 0.015, 0.016, 0.03],
        [0.045, -0.02, 0.022, 0.052],
        [0.075 + at(2) * 0.35, -long * 0.5, 0.016, 0.05],
        [0.07 + at(2) * 0.45, -long, 0.006, 0.02],
      ].map(([x, y, rx, ry]) => ({
        at: [x, top[1] + y, top[2] - y * 0.1] as Vec,
        rx,
        ry,
        tone: hair,
        bones,
      })),
      6,
    );
  }
  b.tube(
    [
      [2.02, 1.06, 0.03, 0.03],
      [1.99, 1.16, 0.034, 0.02],
      [1.9, 1.255, 0.026, 0.014],
      [1.83, 1.32, 0.006, 0.005],
    ].map(([y, z, rx, ry]) => ({
      at: [0, y, z] as Vec,
      rx,
      ry,
      tone: hair,
      bones: one("Head"),
    })),
    8,
  );
  b.tube(
    (
      [
        [1.37, -0.93, 0.035, 0.035, one("Tail")],
        [1.35, -1.0, 0.045, 0.05, one("Tail")],
        [1.24, -1.055, 0.055, 0.065, one("Tail")],
        [1.05, -1.08, 0.075, 0.08, mix("Tail", "TailTip", 0.5)],
        [0.82, -1.09, 0.08, 0.085, one("TailTip")],
        [0.6, -1.085, 0.055, 0.06, one("TailTip")],
        [0.46, -1.08, 0.008, 0.01, one("TailTip")],
      ] as const
    ).map(([y, z, rx, ry, bones]) => ({
      at: [0, y, z],
      rx,
      ry,
      tone: hair,
      bones: [...bones],
    })),
    10,
  );
  if (!saddled) return b.finish();
  b.hide = b.dapple = 0;
  // The tack: a cloth, the saddle with its pommel and cantle, the girth,
  // stirrups, and a bridle with the reins lying on the neck.
  const over = (
    z0: number,
    z1: number,
    grow: (z: number) => number,
    c: Tone,
    arc: number,
    steps = 8,
  ) => {
    const rings: Ring[] = [];
    for (let i = 0; i <= steps; i++) {
      const z = z0 + ((z1 - z0) * i) / steps,
        [y, rx, ry] = barrelAt(z),
        g = grow(z);
      rings.push({
        at: [0, y, z],
        rx: rx + g,
        ry: ry + g,
        tone: c,
        bones: trunk(z),
      });
    }
    b.tube(rings, 18, arc);
  };
  over(-0.42, 0.3, () => 0.014, cloth, 96);
  over(-0.44, -0.41, () => 0.018, tone("#c9a24b"), 96, 1);
  over(
    -0.3,
    0.22,
    (z) =>
      0.026 +
      0.055 * Math.exp(-(((z - 0.2) / 0.05) ** 2)) +
      0.075 * Math.exp(-(((z + 0.28) / 0.06) ** 2)),
    leather,
    34,
    14,
  );
  over(-0.14, 0.16, () => 0.022, leather, 74, 5);
  over(0.16, 0.24, () => 0.012, dark, 179.9, 2);
  for (const k of [-1, 1]) {
    const strap = (y0: number, y1: number, x: number, w: number, t: Tone) =>
      b.tube(
        [y0, y0, y1, y1].map((y, i) => ({
          at: [k * x, y, stirrup.z] as Vec,
          rx: i % 3 ? 0.007 : 0.001,
          ry: i % 3 ? w : 0.001,
          tone: t,
          bones: one("Body"),
        })),
        6,
        180,
        4,
      );
    strap(1.26, 0.84, stirrup.x - 0.01, 0.016, dark);
    strap(0.85, 0.835, stirrup.x, 0.05, iron);
    strap(stirrup.y, stirrup.y - 0.015, stirrup.x, 0.055, iron);
    for (const z of [stirrup.z - 0.05, stirrup.z + 0.05])
      b.tube(
        [0.85, 0.85, 0.735, 0.735].map((y, i) => ({
          at: [k * stirrup.x, y, z] as Vec,
          rx: i % 3 ? 0.008 : 0.001,
          ry: i % 3 ? 0.006 : 0.001,
          tone: iron,
          bones: one("Body"),
        })),
        5,
      );
  }
  const band = (i: number, u: number, width: number) => {
    const p = head[i],
      q = head[i + 1],
      at = (m: 0 | 1 | 2 | 3, k: number) => p[m] + (q[m] - p[m]) * k;
    b.tube(
      [u - width, u + width].map((k) => ({
        at: [0, at(0, k), at(1, k)] as Vec,
        rx: at(2, k) + 0.006,
        ry: at(3, k) + 0.006,
        tone: dark,
        bones: one("Head"),
      })),
      14,
      180,
      2.3,
    );
  };
  band(1, 0.5, 0.16);
  band(4, 0.6, 0.13);
  band(6, 0.4, 0.1);
  for (const k of [-1, 1]) {
    // Cheek strap and rein, thin rounds from point to point.
    const cord = (points: [Vec, [string, number][]][], r: number) =>
      b.tube(
        points.map(([at, bones]) => ({
          at,
          rx: r,
          ry: r,
          tone: dark,
          bones,
        })),
        5,
      );
    cord(
      [
        [[k * 0.075, 1.96, 1.1], one("Head")],
        [[k * 0.1, 1.84, 1.2], one("Head")],
        [[k * 0.075, 1.7, 1.33], one("Head")],
        [[k * 0.064, 1.575, 1.44], one("Head")],
      ],
      0.009,
    );
    cord(
      [
        [[k * 0.066, 1.565, 1.44], one("Head")],
        [[k * 0.12, 1.57, 1.2], mix("Crest", "Head", 0.5)],
        [[k * 0.15, 1.56, 0.95], one("Neck")],
        [[k * 0.15, 1.57, 0.68], mix("Rein", "Neck", 0.5)],
        [[k * 0.11, 1.61, 0.44], one("Rein")],
        [[k * reinEnd.x, reinEnd.y, reinEnd.z], one("Rein")],
      ],
      0.008,
    );
  }
  return b.finish();
}

// How it moves at each pace: ground a stride covers, the part of it each
// foot is down, how high the feet come, when each leg lands (left hind,
// right hind, left fore, right fore), and the body's rise and rock.
type Gait = {
  stride: number;
  duty: number;
  lift: number;
  legs: [number, number, number, number];
  bob: number;
  beats: number;
  rock: number;
  nod: number;
};
const gaits: { [name: string]: Gait } = {
  walk: {
    stride: 1.7,
    duty: 0.6,
    lift: 0.1,
    legs: [0, 0.5, 0.25, 0.75],
    bob: 0.012,
    beats: 2,
    rock: 0.8,
    nod: 7,
  },
  trot: {
    stride: 2.7,
    duty: 0.38,
    lift: 0.2,
    legs: [0, 0.5, 0.5, 0],
    bob: 0.045,
    beats: 2,
    rock: 0.5,
    nod: 1.5,
  },
  canter: {
    stride: 3.8,
    duty: 0.27,
    lift: 0.26,
    legs: [0, 0.25, 0.25, 0.52],
    bob: 0.07,
    beats: 1,
    rock: 5,
    nod: 7,
  },
  gallop: {
    stride: 5.4,
    duty: 0.19,
    lift: 0.34,
    legs: [0, 0.1, 0.42, 0.55],
    bob: 0.07,
    beats: 1,
    rock: 5.5,
    nod: 10,
  },
};
export const gaitFor = (speed: number) =>
  speed < 2.6
    ? "walk"
    : speed < 6
      ? "trot"
      : speed < 10.5
        ? "canter"
        : "gallop";
export const strideOf = (gait: string) => gaits[gait].stride;
export type HorsePose = {
  // Turn about X, and about Y, of each bone, in degrees.
  x: number[];
  y: number[];
  // The body's lift, its pitch and its roll, for whoever sits on it.
  rise: number;
  pitch: number;
};
export const stillPose = (): HorsePose => ({
  x: horseBones.map(() => 0),
  y: horseBones.map(() => 0),
  rise: 0,
  pitch: 0,
});
const deg = 180 / Math.PI;
const breakover = 36;
// Each leg as links in its plane from the joint it hangs by, and how much
// each bends as the leg folds. The hind leg's stifle and hock fold together.
const legs = {
  fore: {
    links: [
      [-0.77, 0.06],
      [-0.34, 0],
    ],
    fold: [-0.5, 1.5],
  },
  hind: {
    links: [
      [-0.38, 0.1],
      [-0.3, -0.29],
      [-0.39, 0.06],
    ],
    fold: [-0.75, 1.75, -0.9],
  },
} as const;
// The turns that put a leg's fetlock at (y, z) from its joint.
export function legTurns(kind: "fore" | "hind", y: number, z: number) {
  const { links, fold } = legs[kind],
    want = Math.hypot(y, z);
  const tip = (f: number) => {
    let a = 0,
      py = 0,
      pz = 0;
    links.forEach(([ly, lz], i) => {
      a += (fold[i] * f) / deg;
      const c = Math.cos(a),
        s = Math.sin(a);
      py += ly * c - lz * s;
      pz += ly * s + lz * c;
    });
    return [py, pz];
  };
  // Folding shortens it: find how far by halves. A little past straight is
  // allowed for a leg stretched out behind.
  let lo = kind === "hind" ? -22 : 0,
    hi = 80;
  for (let i = 0; i < 16; i++) {
    const m = (lo + hi) / 2,
      [ty, tz] = tip(m);
    if (Math.hypot(ty, tz) > want) lo = m;
    else hi = m;
  }
  const f = (lo + hi) / 2,
    [ty, tz] = tip(f),
    turn = (Math.atan2(z, -y) - Math.atan2(tz, -ty)) * -deg;
  return fold.map((k, i) => k * f + (i ? 0 : turn));
}
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
// The pose at a point of the stride. `phase` is the stride's own 0 to 1,
// `time` seconds for its breathing and tail, `rear` 0 to 1 up on its hind
// legs, `leap` 0 to 1 tucked over a jump, `turn` the lean into a bend.
export function horsePose(
  out: HorsePose,
  i: {
    speed: number;
    gait: string;
    phase: number;
    time: number;
    rear: number;
    leap: number;
    turn: number;
    // Standing with nobody up: how far its head is down to the grass.
    graze: number;
    // How far the reins are up in a rider's hands.
    held: number;
  },
) {
  const g = gaits[i.gait],
    v = Math.abs(i.speed),
    // In from standing as it moves off.
    going = smooth(v / 0.8) * (1 - i.leap),
    wave = (n: number, at = 0) => Math.sin(2 * Math.PI * (i.phase * n + at)),
    { x, y } = out;
  x.fill(0);
  y.fill(0);
  const pace =
      v > 0.05 ? Math.min(1.15, Math.max(0.35, v / (g.stride * 0.8))) : 0,
    reachOf = Math.min(1.02, g.duty * g.stride) * Math.min(1, pace + 0.4);
  const rock = going * g.rock * wave(1, 0.18) - i.rear * 34 - i.leap * 5;
  out.rise =
    going * (g.bob * wave(g.beats, 0.1) - 0.035 - 0.025 * reachOf) +
    i.rear * 0.2 +
    0.004 * Math.sin(i.time * 1.7);
  out.pitch = rock;
  x[id.Body] = rock;
  const flex = i.gait === "canter" || i.gait === "gallop" ? going : 0;
  x[id.Fore] = flex * 4 * wave(1, 0.45);
  x[id.Hind] = flex * -7 * wave(1, 0.35);
  // The neck reaches with the stride and goes down to graze.
  const nod =
      going * g.nod * wave(g.beats === 2 && i.gait === "walk" ? 2 : 1, 0.3),
    low = i.graze,
    out2 = flex * (i.gait === "gallop" ? 16 : 7);
  x[id.Neck] =
    nod * 0.6 + low * 62 + out2 + i.rear * 12 + Math.sin(i.time * 0.6) * 1.2;
  x[id.Crest] = nod * 0.4 + low * 38 + out2 * 0.3;
  x[id.Head] = -nod * 0.5 - low * 44 - out2 * 0.8 + i.rear * 16;
  x[id.Rein] = (i.held - 1) * -11;
  y[id.Neck] = i.turn * 9 + (1 - going) * 5 * Math.sin(i.time * 0.37);
  y[id.Crest] = i.turn * 7;
  y[id.Head] = i.turn * 4 + (1 - going) * 6 * Math.sin(i.time * 0.53);
  x[id.Tail] =
    8 + going * Math.min(1, v / 9) * 42 + going * 5 * wave(g.beats, 0.2);
  x[id.TailTip] = -going * Math.min(1, v / 9) * 10;
  y[id.Tail] = 9 * Math.sin(i.time * 1.1) * (1 - 0.6 * going);
  x[id.TailTip] += 4 * Math.sin(i.time * 1.4);
  // The feet, planted while they are down, whatever the body does above.
  const by = (rock * Math.PI) / 180,
    cb = Math.cos(by),
    sb = Math.sin(by);
  // Left hind, right hind, left fore, right fore.
  for (let n = 0; n < 4; n++) {
    const kind = n < 2 ? "hind" : "fore",
      s = n % 2 ? "R" : "L",
      u = (((i.phase - g.legs[n]) % 1) + 1) % 1,
      top = horseRig[id[(kind === "fore" ? "Arm" : "Thigh") + s]].at,
      foot = kind === "fore" ? 0.5 : -0.73;
    let z: number,
      h = 0,
      curl = 0,
      // How far the hoof has tipped up on to its toe, degrees: the heel
      // comes up first and the toe breaks away last.
      tip = 0;
    if (u < g.duty) {
      z = 0.5 - u / g.duty;
      tip = breakover * smooth((u / g.duty - 0.74) / 0.26);
    } else {
      const k = (u - g.duty) / (1 - g.duty);
      z = -0.5 + smooth(k);
      h = Math.sin(Math.PI * Math.min(1, k * 1.05) ** 0.85) * g.lift;
      curl = Math.sin(Math.PI * k ** 0.7) * 46;
      tip = breakover * (1 - smooth(k / 0.45));
    }
    tip *= going;
    // The fetlock goes up and over the toe as it does.
    const over = tip / deg,
      up = 0.17 * Math.cos(over) + 0.12 * Math.sin(over) - 0.17,
      on = 0.12 - 0.12 * Math.cos(over) + 0.17 * Math.sin(over);
    let fy = 0.17 + h * going + up,
      fz = foot + z * reachOf * going * Math.sign(i.speed || 1) + on;
    curl = curl * going + tip;
    // Tucked under for a leap; forefeet folded when it rears.
    if (i.leap) {
      fy += i.leap * (kind === "fore" ? 0.42 : 0.24);
      fz += i.leap * (kind === "fore" ? 0.12 : -0.34);
      curl += i.leap * (kind === "fore" ? 70 : 40);
    }
    if (i.rear && kind === "fore") {
      const paw = 0.12 * Math.sin(i.time * 9 + (n % 2) * Math.PI);
      fy += i.rear * (0.95 + paw);
      fz += i.rear * 0.05;
      curl += i.rear * 60;
    }
    // Where the leg hangs from, with the body moved, and the foot from it,
    // in the body's frame.
    const flexed = kind === "fore" ? x[id.Fore] : x[id.Hind],
      ry = top[1] - 1.17,
      rz = top[2],
      jy = 1.17 + out.rise + ry * cb - rz * sb,
      jz = ry * sb + rz * cb,
      dy = fy - jy,
      dz = fz - jz,
      a = by + flexed / deg,
      ca = Math.cos(a),
      sa = Math.sin(a),
      turns = legTurns(kind, dy * ca + dz * sa, -dy * sa + dz * ca),
      chain =
        kind === "fore"
          ? ["Arm", "Cannon", "Hoof"]
          : ["Thigh", "Gaskin", "Hock", "HindHoof"];
    let total = rock + flexed;
    turns.forEach((t, k) => {
      x[id[chain[k] + s]] = t;
      total += t;
    });
    // The hoof stays flat to the ground, curling back as it comes up.
    x[id[chain[turns.length] + s]] = curl - total;
  }
  return out;
}

// Where a point of the horse, given as it stands, has gone in a pose: in
// the horse's own space, its feet at the origin.
export function carriedTo(pose: HorsePose, bone: string, at: Vec): Vec {
  let i = id[bone],
    p: Vec = at.map((v, k) => v - horseRig[i].at[k]) as Vec;
  while (i >= 0) {
    p = rotate(euler(pose.x[i], pose.y[i]), p);
    p = p.map((v, k) => v + horseRig[i].offset[k]) as Vec;
    i = horseRig[i].parent;
  }
  return [p[0], p[1] + pose.rise, p[2]];
}
