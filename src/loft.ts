import type { Vec } from "./skeleton";

// Bodies made of tubes: rings strung along the back, the neck and the legs,
// rounded off between, each carried by the bones it is near. Horses
// (src/horseFigure.ts) and the wild animals (src/animalFigure.ts) are built
// with it. No rendering here.

export type Tone = [number, number, number];
export const tone = (hex: string): Tone =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Tone;
// One cross-section of a tube along a line in the plane of the horse: where
// it is, half its width across and half its depth, its colour, and the bones
// that carry it.
export type Ring = {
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
export function finer(rings: Ring[], times: number): Ring[] {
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
export function blotch(x: number, y: number, z: number, size: number) {
  const f = (v: number) => (v / size) * 2 * Math.PI;
  return (
    (Math.sin(f(x) + 1.7 * Math.sin(f(y) * 0.7)) +
      Math.sin(f(y) * 1.1 + 1.3 * Math.sin(f(z) * 0.8 + 2)) +
      Math.sin(f(z) * 0.9 + 1.5 * Math.sin(f(x) * 0.6 + 4))) /
    3
  );
}
export type LoftGeometry = {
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
export class Build {
  // `bones` is each bone's place in the rig, by name.
  private bones: Record<string, number>;
  constructor(bones: Record<string, number>) {
    this.bones = bones;
  }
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
      this.joints.push(this.bones[bones[i]?.[0] ?? "Body"]);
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
  finish(): LoftGeometry {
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
      // Out of the body: the corners run round as the engine likes them,
      // which is the other way about.
      for (let m = 0; m < 3; m++) normals[i + m] /= -l;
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
export const mix = (a: string, b: string, k: number): [string, number][] =>
  k <= 0
    ? [[a, 1]]
    : k >= 1
      ? [[b, 1]]
      : [
          [a, 1 - k],
          [b, k],
        ];
export const one = (n: string): [string, number][] => [[n, 1]];
