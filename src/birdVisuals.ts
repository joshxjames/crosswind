import {
  Color3,
  MaterialPluginBase,
  Mesh,
  PBRMaterial,
  ShaderLanguage,
  VertexData,
  type AbstractMesh,
  type Material,
  type MaterialDefines,
  type Scene,
} from "@babylonjs/core";
import {
  Birds,
  species,
  type Bird,
  type BirdKind,
  type Country,
  type Point,
  type Threat,
} from "./birds";
import type { Quality } from "./quality";

// Drawing the birds (src/birds.ts). Each kind is one model drawn many times
// in one call, posed in the vertex shader: the wings beat from the shoulder
// with the hand trailing the arm, flex on the way up, and fold along the
// back; the head bobs and pecks; the legs step and tuck away; the tail fans
// to brake. Models are a metre long and scaled to the kind.

type Rgb = [number, number, number];
const lin = (c: Rgb): Rgb => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];
// Which part a vertex belongs to.
const part = { body: 0, head: 1, wing: 2, tail: 3, leg: 4 };
// Where parts hinge, in model metres. The shader has the same numbers.
const hip = 0.26,
  shoulder = 0.07,
  wingY = 0.43,
  wrist = 0.42,
  neck = { y: 0.4, z: 0.22 };
type Look = {
  span: number;
  // Beak length and thickness, head size, tail length.
  beak: [number, number];
  head: number;
  tail: number;
  // Chord of the wing at the shoulder.
  chord: number;
  // How separate the feathers at the tip are.
  fingers: number;
  body: (z: number, up: number, roll: number) => Rgb;
  crown: (up: number, roll: number) => Rgb;
  wing: (s: number, c: number, roll: number) => Rgb;
  tailColour: (k: number) => Rgb;
  bill: Rgb;
  legs: Rgb;
  // How it carries itself standing.
  stand: number;
};
const looks: Record<BirdKind, Look> = {
  // Black with a blue gloss, a bare pale face and a grey bill.
  rook: {
    span: 0.98,
    beak: [0.13, 0.022],
    head: 0.066,
    tail: 0.27,
    chord: 0.31,
    fingers: 1,
    body: (_z, up, r) => {
      const k = 0.115 + 0.035 * up + 0.03 * r;
      return [k, k * 1.01, k * 1.1];
    },
    crown: (_up, r) => [0.11 + 0.03 * r, 0.11 + 0.03 * r, 0.14 + 0.03 * r],
    wing: (_s, c, r) => {
      const k = 0.1 + 0.03 * r + 0.03 * c;
      return [k, k * 1.02, k * 1.12];
    },
    tailColour: () => [0.1, 0.1, 0.125],
    bill: [0.46, 0.44, 0.42],
    legs: [0.09, 0.09, 0.09],
    stand: 0.36,
  },
  // Dark, glossed green and purple and flecked with buff; yellow bill.
  starling: {
    span: 0.9,
    beak: [0.115, 0.014],
    head: 0.07,
    tail: 0.17,
    chord: 0.29,
    fingers: 0,
    body: (z, _up, r) =>
      r > 0.72
        ? [0.52, 0.47, 0.38]
        : z > 0.05
          ? [0.17, 0.12, 0.2]
          : [0.11, 0.17, 0.15],
    crown: (_up, r) => (r > 0.8 ? [0.45, 0.42, 0.36] : [0.15, 0.12, 0.17]),
    wing: (_s, c, r) =>
      c > 0.6 && r > 0.4 ? [0.36, 0.28, 0.21] : [0.19, 0.17, 0.17],
    tailColour: () => [0.17, 0.155, 0.15],
    bill: [0.74, 0.62, 0.24],
    legs: [0.5, 0.28, 0.2],
    stand: 0.46,
  },
  // Grey, with a pink breast, a white patch on the neck and a white bar
  // across the wing.
  pigeon: {
    span: 0.92,
    beak: [0.055, 0.017],
    head: 0.056,
    tail: 0.31,
    chord: 0.27,
    fingers: 0,
    body: (z, up, r) =>
      z > 0.05 && up < 0.35
        ? [0.6 + 0.04 * r, 0.47, 0.49]
        : z > 0.2
          ? [0.8, 0.82, 0.82]
          : [0.47 + 0.03 * r, 0.51 + 0.03 * r, 0.57],
    crown: () => [0.44, 0.5, 0.57],
    wing: (s, c, r) =>
      s > 0.3 && s < 0.5 && c < 0.75
        ? [0.88, 0.89, 0.89]
        : s >= 0.5
          ? [0.24 + 0.03 * r, 0.25 + 0.03 * r, 0.28]
          : [0.45 + 0.03 * r, 0.48 + 0.03 * r, 0.52],
    tailColour: (k) => (k > 0.72 ? [0.2, 0.21, 0.24] : [0.5, 0.54, 0.59]),
    bill: [0.8, 0.52, 0.38],
    legs: [0.62, 0.3, 0.3],
    stand: 0.16,
  },
  // Yellow below with a dark stripe down it, green above, a black cap and
  // white cheeks.
  tit: {
    span: 0.78,
    beak: [0.06, 0.016],
    head: 0.098,
    tail: 0.3,
    chord: 0.3,
    fingers: 0,
    body: (z, up, r) =>
      up < -0.85
        ? [0.16, 0.16, 0.16]
        : up < 0.15
          ? [0.84, 0.74 + 0.04 * r, 0.26]
          : z > 0.2
            ? [0.62, 0.66, 0.5]
            : [0.42, 0.48 + 0.03 * r, 0.3],
    crown: (up) =>
      up > 0.4 || up < -0.7 ? [0.09, 0.1, 0.14] : [0.93, 0.93, 0.9],
    wing: (_s, c, r) =>
      c > 0.25 && c < 0.45
        ? [0.86, 0.88, 0.88]
        : [0.33 + 0.04 * r, 0.42 + 0.03 * r, 0.5],
    tailColour: () => [0.32, 0.39, 0.47],
    bill: [0.1, 0.1, 0.1],
    legs: [0.3, 0.33, 0.38],
    stand: 0.4,
  },
  // Brown, with a face and breast of orange, grey at the edges.
  robin: {
    span: 0.74,
    beak: [0.07, 0.012],
    head: 0.098,
    tail: 0.28,
    chord: 0.29,
    fingers: 0,
    body: (z, up, r) =>
      up < 0.2
        ? z > 0
          ? [0.83, 0.4 + 0.03 * r, 0.16]
          : [0.86, 0.84, 0.8]
        : [0.44, 0.37 + 0.02 * r, 0.28],
    crown: (up) => (up > 0.45 ? [0.44, 0.38, 0.29] : [0.83, 0.41, 0.16]),
    wing: (_s, _c, r) => [0.42 + 0.04 * r, 0.35 + 0.03 * r, 0.26],
    tailColour: () => [0.4, 0.32, 0.23],
    bill: [0.14, 0.12, 0.1],
    legs: [0.4, 0.28, 0.2],
    stand: 0.5,
  },
  // Pinkish brown with a blue patch at the wrist, white rump, black tail.
  jay: {
    span: 0.8,
    beak: [0.085, 0.022],
    head: 0.082,
    tail: 0.36,
    chord: 0.31,
    fingers: 1,
    body: (z, up, r) =>
      z < -0.2 ? [0.93, 0.93, 0.92] : [0.68 + 0.03 * r, 0.52, 0.47 - 0.03 * up],
    crown: (up, r) =>
      up > 0.6 && r > 0.5
        ? [0.85, 0.82, 0.78]
        : up < -0.2
          ? [0.12, 0.11, 0.11]
          : [0.68, 0.53, 0.47],
    wing: (s, c, r) =>
      s > 0.3 && s < 0.6 && c < 0.35
        ? [0.3, 0.56 + 0.1 * r, 0.86]
        : s > 0.5
          ? [0.12, 0.12, 0.13]
          : c > 0.6
            ? [0.9, 0.9, 0.9]
            : [0.55, 0.43, 0.39],
    tailColour: () => [0.09, 0.09, 0.1],
    bill: [0.14, 0.13, 0.13],
    legs: [0.55, 0.42, 0.36],
    stand: 0.4,
  },
  // Pied black and white, scarlet under the tail and on the nape.
  woodpecker: {
    span: 0.82,
    beak: [0.12, 0.02],
    head: 0.082,
    tail: 0.27,
    chord: 0.31,
    fingers: 0,
    body: (z, up, r) =>
      up < 0.1
        ? z < -0.12
          ? [0.8, 0.13, 0.1]
          : [0.88, 0.85, 0.78 + 0.03 * r]
        : [0.09, 0.09, 0.1],
    crown: (up, r) =>
      up > 0.75
        ? r > 0.3
          ? [0.74, 0.12, 0.1]
          : [0.09, 0.09, 0.1]
        : up > 0.3
          ? [0.09, 0.09, 0.1]
          : [0.9, 0.88, 0.84],
    wing: (s, c, r) =>
      s < 0.28 && c > 0.15 && c < 0.7
        ? [0.93, 0.93, 0.92]
        : r > 0.72
          ? [0.88, 0.88, 0.88]
          : [0.09, 0.09, 0.1],
    tailColour: () => [0.09, 0.09, 0.09],
    bill: [0.2, 0.2, 0.22],
    legs: [0.3, 0.3, 0.3],
    stand: 0.3,
  },
  // Mottled brown, great round head, broad wings.
  owl: {
    span: 1.04,
    beak: [0.02, 0.018],
    head: 0.145,
    tail: 0.2,
    chord: 0.4,
    fingers: 1,
    body: (_z, up, r) =>
      up < 0
        ? r > 0.6
          ? [0.44, 0.32, 0.21]
          : [0.76, 0.66, 0.52]
        : [0.44 + 0.14 * r, 0.33 + 0.1 * r, 0.22 + 0.07 * r],
    crown: (up, r) =>
      up > 0.5 ? [0.36 + 0.1 * r, 0.27 + 0.08 * r, 0.18] : [0.7, 0.6, 0.48],
    wing: (s, c, r) =>
      Math.sin(s * 22) * Math.sin(c * 9) > 0.35
        ? [0.68, 0.58, 0.44]
        : [0.42 + 0.08 * r, 0.31 + 0.06 * r, 0.2],
    tailColour: (k) =>
      Math.sin(k * 16) > 0 ? [0.42, 0.31, 0.2] : [0.6, 0.5, 0.37],
    bill: [0.75, 0.68, 0.45],
    legs: [0.7, 0.62, 0.5],
    stand: 0.95,
  },
};
type Model = {
  p: number[];
  n: number[];
  c: number[];
  // Where a wing's vertex lies when folded; elsewhere the vertex again.
  fold: number[];
  // (part, side, how far out along the wing or down the leg, 0).
  part: number[];
  i: number[];
};
export function birdModel(kind: BirdKind): Model {
  const l = looks[kind],
    m: Model = { p: [], n: [], c: [], fold: [], part: [], i: [] };
  let seed = 7;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const v = (
    at: Rgb,
    normal: Rgb,
    colour: Rgb,
    id: number,
    side = 0,
    out = 0,
    fold: Rgb = at,
  ) => {
    const k = Math.hypot(...normal) || 1;
    m.p.push(...at);
    m.n.push(normal[0] / k, normal[1] / k, normal[2] / k);
    m.c.push(...lin(colour), 1);
    m.fold.push(...fold);
    m.part.push(id, side, out, 0);
    return m.p.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number) =>
    m.i.push(a, b, c, a, c, d);
  // The body, a loft of rings from the root of the tail to the neck.
  const rings: [number, number, number, number][] = [
    // z, height of its middle, half width, half height
    [-0.33, 0.385, 0.026, 0.02],
    [-0.25, 0.375, 0.062, 0.05],
    [-0.14, 0.358, 0.1, 0.088],
    [-0.02, 0.345, 0.122, 0.116],
    [0.09, 0.345, 0.122, 0.12],
    [0.17, 0.362, 0.1, 0.103],
    [0.235, 0.388, 0.066, 0.07],
    [0.275, 0.402, 0.048, 0.05],
  ];
  const sides = 9;
  const loft = (
    list: [number, number, number, number][],
    id: number,
    colour: (z: number, up: number) => Rgb,
  ) => {
    const first = m.p.length / 3;
    list.forEach(([z, y, w, h], r) => {
      const next = list[Math.min(list.length - 1, r + 1)],
        prev = list[Math.max(0, r - 1)],
        rise = -((next[2] + next[3]) - (prev[2] + prev[3])) / 2 / (next[0] - prev[0] || 1);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2,
          x = Math.sin(a),
          up = Math.cos(a);
        v(
          [x * w, y + up * h, z],
          [x, up, rise],
          colour(z, up),
          id,
        );
      }
    });
    for (let r = 0; r + 1 < list.length; r++)
      for (let s = 0; s < sides; s++) {
        const a = first + r * sides + s,
          b = first + r * sides + ((s + 1) % sides);
        quad(a, a + sides, b + sides, b);
      }
  };
  loft(rings, part.body, (z, up) => l.body(z, up, roll()));
  // The head and the bill.
  const hr = l.head,
    hy = neck.y + 0.032,
    hz = 0.31;
  loft(
    [
      [hz - hr * 1.5, hy - 0.026, hr * 0.8, hr * 0.8],
      [hz - hr * 0.7, hy - 0.004, hr * 0.98, hr * 0.98],
      [hz, hy + 0.004, hr, hr],
      [hz + hr * 0.6, hy, hr * 0.78, hr * 0.76],
      [hz + hr * 0.95, hy - 0.006, hr * 0.42, hr * 0.42],
    ],
    part.head,
    (_z, up) => l.crown(up, roll()),
  );
  const base = hz + hr * 0.85,
    [long, thick] = l.beak,
    ring = [0, 1, 2, 3].map((s) => {
      const a = (s / 4) * Math.PI * 2,
        x = Math.sin(a),
        y = Math.cos(a);
      return v(
        [x * thick, hy - 0.006 + y * thick * 1.15, base],
        [x, y, 0.2],
        l.bill,
        part.head,
      );
    }),
    tip = v([0, hy - 0.022, base + long], [0, 0.3, 1], l.bill, part.head);
  for (let s = 0; s < 4; s++) m.i.push(ring[s], tip, ring[(s + 1) % 4]);
  // Eyes.
  for (const side of [-1, 1]) {
    const x = side * hr * 0.93,
      ez = hz + hr * 0.38,
      ey = hy + hr * 0.24,
      e = [
        [0, 0.012],
        [0.012, 0],
        [0, -0.012],
        [-0.012, 0],
      ].map(([z, y]) =>
        v([x, ey + y, ez + z], [side, 0, 0.2], [0.02, 0.02, 0.02], part.head),
      );
    quad(e[0], e[1], e[2], e[3]);
  }
  // The wings, spread flat with where each point goes when folded.
  const edge = (s: number) => {
    const arm = Math.min(1, s / wrist),
      hand = Math.max(0, (s - wrist) / (1 - wrist));
    return {
      lead: 0.13 + 0.1 * Math.sin((arm * Math.PI) / 2) - 0.2 * hand ** 1.7,
      trail:
        0.13 -
        l.chord +
        0.05 * arm +
        hand ** 1.35 * (l.chord - 0.05 - 0.2 - (l.fingers ? 0.07 : 0.02)),
    };
  };
  const outs = l.fingers
      ? [0, 0.13, 0.27, 0.42, 0.55, 0.68, 0.78]
      : [0, 0.13, 0.27, 0.42, 0.55, 0.68, 0.8, 0.91, 1],
    across = [0, 0.3, 0.65, 1];
  for (const side of [-1, 1]) {
    const point = (s: number, c: number) => {
      const { lead, trail } = edge(s),
        z = lead + (trail - lead) * c,
        // Arched across, thickest a third of the way back.
        arch = 0.022 * Math.sin(Math.PI * Math.min(1, c * 1.2) ** 0.7) * (1 - s * 0.6),
        // Along the flank and over the back, the tips crossing on the rump.
        fz = 0.17 - s * (0.5 + l.tail * 0.42) - c * 0.03,
        taper = 1 - 0.75 * Math.max(0, s - 0.35),
        fy = 0.335 + 0.115 * c + 0.03 * s,
        fx = side * (0.128 - 0.07 * c * c) * taper + side * 0.006;
      return v(
        [side * (shoulder + s * l.span), wingY + arch, z],
        [side * 0.05, 1, (0.5 - c) * 0.3],
        l.wing(s, c, roll()),
        part.wing,
        side,
        s,
        [fx, fy, fz],
      );
    };
    const grid = outs.map((s) => across.map((c) => point(s, c)));
    for (let a = 0; a + 1 < grid.length; a++)
      for (let c = 0; c + 1 < across.length; c++)
        quad(grid[a][c], grid[a + 1][c], grid[a + 1][c + 1], grid[a][c + 1]);
    if (l.fingers) {
      // Six long feathers, apart at the ends.
      const s0 = outs[outs.length - 1],
        { lead, trail } = edge(s0);
      for (let q = 0; q < 6; q++) {
        const at = (k: number) => lead + (trail - lead) * k,
          c0 = q / 6,
          c1 = (q + 1.15) / 6,
          reach = [0.93, 1, 1.01, 0.97, 0.91, 0.85][q],
          back = at((q + 0.5) / 6) - 0.012 - q * 0.03,
          colour = l.wing(1, c0, roll()),
          put = (s: number, z: number, c: number) =>
            v(
              [side * (shoulder + s * l.span), wingY + 0.004 * q, z],
              [side * 0.05, 1, 0],
              colour,
              part.wing,
              side,
              s,
              [
                side * 0.03,
                0.37 + 0.01 * c,
                0.17 - s * (0.5 + l.tail * 0.42),
              ],
            ),
          a = put(s0, at(c0), 0),
          b = put(s0, at(Math.min(1, c1)), 1),
          e = put(reach - 0.03, back - 0.02, 1),
          f = put(reach, back + 0.012, 0);
        quad(a, f, e, b);
      }
    }
  }
  // The tail, a fan the shader opens.
  const vanes = 6,
    rows = [0, 0.55, 1].map((k) =>
      Array.from({ length: vanes + 1 }, (_, q) => {
        const t = q / vanes - 0.5,
          z = -0.28 - l.tail * k * (1 - 0.35 * Math.abs(t));
        return v(
          [t * (0.075 + 0.075 * k), 0.388 - 0.02 * k - 0.02 * Math.abs(t), z],
          [t * 0.5, 1, 0],
          l.tailColour(k),
          part.tail,
        );
      }),
    );
  for (let r = 0; r < 2; r++)
    for (let q = 0; q < vanes; q++)
      quad(rows[r][q], rows[r][q + 1], rows[r + 1][q + 1], rows[r + 1][q]);
  // Legs and toes.
  for (const side of [-1, 1]) {
    const x = side * 0.045,
      w = 0.0075,
      ringAt = (y: number, z: number) =>
        [0, 1, 2].map((s) => {
          const a = (s / 3) * Math.PI * 2;
          return v(
            [x + Math.sin(a) * w, y, z + Math.cos(a) * w],
            [Math.sin(a), 0, Math.cos(a)],
            l.legs,
            part.leg,
            side,
            1 - y / hip,
          );
        }),
      a = ringAt(hip, -0.02),
      b = ringAt(0.13, -0.045),
      c = ringAt(0.008, 0);
    for (const [p, q] of [
      [a, b],
      [b, c],
    ])
      for (let s = 0; s < 3; s++)
        quad(p[s], p[(s + 1) % 3], q[(s + 1) % 3], q[s]);
    for (const [dx, dz] of [
      [-0.03, 0.065],
      [0, 0.08],
      [0.03, 0.065],
      [0, -0.045],
    ]) {
      const o = [
        v([x - 0.005, 0.008, 0], [0, 1, 0], l.legs, part.leg, side, 1),
        v([x + 0.005, 0.008, 0], [0, 1, 0], l.legs, part.leg, side, 1),
        v([x + dx, 0.004, dz], [0, 1, 0], l.legs, part.leg, side, 1),
      ];
      m.i.push(o[0], o[1], o[2]);
    }
  }
  return m;
}
// How a bird is held, for the shader: (arm, fold, neck, step) and
// (pitch, bob, tail, tuck).
export function birdPose(kind: BirdKind, b: Bird) {
  const s = species[kind],
    l = looks[kind],
    turn = b.beat * Math.PI * 2,
    // Down hard, up with the wing flexed.
    arm = 0.1 + Math.sin(turn) * 0.92 * Math.min(1.1, b.effort),
    flex = 0.3 * Math.min(1, b.effort) * Math.max(0, Math.cos(turn)),
    fold = Math.max(b.fold, flex * (1 - b.fold)),
    tuck = 1 - b.fold,
    // A walking bird's head stays where it is while the body goes on under
    // it, then darts ahead: held for the better part of each step.
    k = (b.step * 2) % 1,
    sway =
      b.doing === "walk"
        ? (k < 0.68 ? 0.5 - k / 0.68 : (k - 0.68) / 0.32 - 0.5) *
          (s.step / s.length) *
          s.bob
        : 0,
    pitch =
      b.pitch + b.fold * (l.stand * (1 - Math.max(0, b.neck)) - Math.max(0, b.neck) * 0.62),
    brake = b.doing === "land" ? 1 : b.doing === "rise" ? 0.5 : 0.15;
  return {
    // Upright ones, and one that clings to a stem, keep their heads level.
    a: [
      arm,
      fold,
      b.neck + b.fold * (0.9 * Math.max(0, l.stand - 0.36) + 0.75 * Math.max(0, b.pitch)),
      b.step,
    ] as const,
    b: [pitch, sway, 1 + tuck * brake * 1.7, tuck] as const,
    // The hand trails the arm by about a seventh of a beat.
    hand: 0.06 + Math.sin(turn - 0.9) * 1.08 * Math.min(1.1, b.effort),
  };
}

const f = (x: number) => x.toFixed(4);
class BirdPlugin extends MaterialPluginBase {
  constructor(
    material: Material,
    readonly span: number,
  ) {
    super(material, "Bird", 210, { BIRD: false }, false);
    // Joined only now: its code, written out at once, asks the span.
    this._pluginManager._addPlugin(this);
    this._enable(true);
    this.doNotSerialize = true;
  }
  override getClassName() {
    return "BirdPlugin";
  }
  override isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  override prepareDefines(
    defines: MaterialDefines,
    _scene: Scene,
    mesh: AbstractMesh,
  ) {
    defines["BIRD"] = mesh.isVerticesDataPresent("birdPart");
  }
  override getAttributes(attributes: string[]) {
    attributes.push("birdFold", "birdPart", "birdA", "birdB");
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "vertex") return null;
    return {
      CUSTOM_VERTEX_DEFINITIONS: `
#ifdef BIRD
attribute vec3 birdFold;
attribute vec4 birdPart;
attribute vec4 birdA;
attribute vec4 birdB;
void birdTurn(inout vec3 p,inout vec3 n,float y,float z,float a){
 float c=cos(a),s=sin(a);
 vec2 q=vec2(p.y-y,p.z-z);
 p.y=y+q.x*c+q.y*s;p.z=z+q.y*c-q.x*s;
 n.yz=vec2(n.y*c+n.z*s,n.z*c-n.y*s);
}
#endif`,
      CUSTOM_VERTEX_UPDATE_NORMAL: `
#ifdef BIRD
{
 vec3 p=positionUpdated,n=normalUpdated;
 float id=birdPart.x,side=birdPart.y;
 // The hand's lag is packed with the step: whole part and fraction.
 float hand=floor(birdA.w)/100.-4.,stepAt=fract(birdA.w);
 if(id>.5&&id<1.5){
  p.z+=birdB.y;
  birdTurn(p,n,${f(neck.y)},${f(neck.z)},-birdA.z*.95);
 }
 else if(id>1.5&&id<2.5){
  float out1=abs(p.x)-${f(shoulder)},w=${f(wrist * this.span)};
  float a=birdA.x,h=hand;
  float in1=min(out1,w),far=max(out1-w,0.);
  float use=out1>w?h:a;
  vec3 q=vec3(side*(${f(shoulder)}+in1*cos(a)+far*cos(h)),p.y+in1*sin(a)+far*sin(h),p.z-abs(sin(a))*in1*.12);
  vec3 m=vec3(n.x*cos(use)-side*n.y*sin(use),n.y*cos(use)+side*n.x*sin(use),n.z);
  // Folding, the wrist comes forward and the hand swings back along the body.
  float k=birdA.y;
  p=mix(q,birdFold,k*k*(3.-2.*k));
  n=normalize(mix(m,vec3(side*.8,.55,0.),k));
 }
 else if(id>2.5&&id<3.5) p.x*=birdB.z;
 if(id>3.5){
  float t=6.2832*(stepAt+(side>0.?.5:0.)),k=birdPart.z*(1.-birdB.w);
  p.z+=sin(t)*.13*k;
  p.y+=max(0.,cos(t))*.07*k;
  p.y=mix(p.y,${f(hip + 0.03)}+(p.y-${f(hip)})*.12,birdB.w);
  p.z=mix(p.z,p.z-.16*birdPart.z,birdB.w);
  birdTurn(p,n,${f(hip)},0.,birdB.x*birdB.w);
 }
 else birdTurn(p,n,${f(hip)},0.,birdB.x);
 positionUpdated=p;
 normalUpdated=normalize(n);
}
#endif`,
    };
  }
}

const most = 48;
// `wood` has those of the trees (src/woodBirds.ts), drawn along with the rest.
export function createBirds(
  scene: Scene,
  country: () => Country | undefined,
  wood?: { list: { kind: BirdKind; bird: Bird }[] },
) {
  let birds: Birds | undefined,
    share = 0,
    planned = -1;
  const kinds = Object.keys(species) as BirdKind[];
  const views = kinds.map((kind) => {
    const model = birdModel(kind),
      mesh = new Mesh("bird." + kind, scene),
      data = new VertexData(),
      mat = new PBRMaterial("bird." + kind, scene),
      total = species[kind].flock[1] > 7 ? most * 3 : 12;
    data.positions = model.p;
    data.normals = model.n;
    data.colors = model.c;
    data.indices = model.i;
    data.applyToMesh(mesh);
    mesh.setVerticesData("birdFold", new Float32Array(model.fold), false, 3);
    mesh.setVerticesData("birdPart", new Float32Array(model.part), false, 4);
    mat.albedoColor = Color3.White();
    mat.metallic = 0;
    // Plumage has a gloss, black plumage most of all.
    mat.roughness = kind === "rook" || kind === "starling" ? 0.46 : 0.75;
    mat.environmentIntensity = 0.7;
    mat.backFaceCulling = false;
    mat.twoSidedLighting = true;
    new BirdPlugin(mat, looks[kind].span);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.receiveShadows = true;
    const matrices = new Float32Array(total * 16),
      a = new Float32Array(total * 4),
      b = new Float32Array(total * 4);
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
    mesh.thinInstanceRegisterAttribute("birdA", 4);
    mesh.thinInstanceRegisterAttribute("birdB", 4);
    mesh.thinInstanceSetBuffer("birdA", a, 4, false);
    mesh.thinInstanceSetBuffer("birdB", b, 4, false);
    mesh.thinInstanceCount = 0;
    mesh.setEnabled(false);
    return { kind, mesh, matrices, a, b, total };
  });
  // Only birds on screen are posed and sent to be drawn.
  function inView({ x, y, z }: Point) {
    const planes = scene.frustumPlanes;
    if (!planes) return true;
    for (const p of planes)
      if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.d < -1.5)
        return false;
    return true;
  }
  function draw() {
    for (const w of views) {
      let n = 0;
      const put = (bird: Bird) => {
        if (n >= w.total || !inView(bird.pos)) return;
        const pose = birdPose(w.kind, bird),
          s = species[w.kind].length * bird.size;
        setMatrix(w.matrices, n * 16, bird, s);
        w.a.set(pose.a, n * 4);
        // Two numbers in one, to spare the shader an attribute.
        w.a[n * 4 + 3] =
          Math.round((pose.hand + 4) * 100) + Math.min(0.998, bird.step);
        w.b.set(pose.b, n * 4);
        n++;
      };
      for (const flock of birds?.flocks ?? [])
        if (flock.kind === w.kind) flock.birds.forEach(put);
      for (const l of wood?.list ?? []) if (l.kind === w.kind) put(l.bird);
      w.mesh.thinInstanceCount = n;
      w.mesh.setEnabled(n > 0);
      if (!n) continue;
      w.mesh.thinInstanceBufferUpdated("matrix");
      w.mesh.thinInstanceBufferUpdated("birdA");
      w.mesh.thinInstanceBufferUpdated("birdB");
    }
  }
  return {
    get flocks() {
      return birds?.flocks ?? [];
    },
    quality(q: Quality) {
      share = q.birds;
    },
    update(
      seconds: number,
      eye: Point,
      threats: Threat[],
      sky: { night: number; rain: number; dusk: number },
    ) {
      if (!birds) {
        const land = country();
        if (!land) return;
        birds = new Birds(land, 1);
      }
      if (share !== planned || !birds.flocks.length) {
        birds.populate(share, eye);
        planned = share;
      }
      birds.step(seconds, eye, threats, sky);
      draw();
    },
    dispose() {
      for (const w of views) {
        w.mesh.material?.dispose();
        w.mesh.dispose();
      }
    },
  };
}
// Facing, leaning into the turn, and scaled to the kind. The pitch is the
// shader's, as the legs do not take it on the ground.
function setMatrix(out: Float32Array, o: number, b: Bird, s: number) {
  const cy = Math.cos(b.yaw),
    sy = Math.sin(b.yaw),
    // Right wing down in a right turn.
    cr = Math.cos(-b.roll),
    sr = Math.sin(-b.roll),
    // About the body's middle, not the feet.
    mid = hip + 0.1;
  // Rows: the model's right, up and forward in the world.
  out[o] = cy * cr * s;
  out[o + 1] = sr * s;
  out[o + 2] = -sy * cr * s;
  out[o + 3] = 0;
  out[o + 4] = -cy * sr * s;
  out[o + 5] = cr * s;
  out[o + 6] = sy * sr * s;
  out[o + 7] = 0;
  out[o + 8] = sy * s;
  out[o + 9] = 0;
  out[o + 10] = cy * s;
  out[o + 11] = 0;
  out[o + 12] = b.pos.x + cy * sr * mid * s;
  out[o + 13] = b.pos.y + (1 - cr) * mid * s;
  out[o + 14] = b.pos.z - sy * sr * mid * s;
  out[o + 15] = 1;
}
