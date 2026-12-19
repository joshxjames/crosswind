import {
  index,
  makeRig,
  names,
  parents,
  type BoneName,
  type Rig,
  type Vec,
} from "./skeleton";

// The figure's shaped pieces and how they are bound to the skeleton. Pure
// data and arithmetic, shared by the in-game mesh and the asset pipeline.
// Pieces are written in metres on the 1.81 m reference figure, in character
// space (feet at the origin, +Y up, +Z forward, the left side at -X), and
// moved onto a rig's proportions at the end.

// What each vertex is made of, for the character shader.
export const surfaces = {
  skin: 0,
  cloth: 1,
  wool: 2,
  leather: 3,
  mail: 4,
  plate: 5,
  hair: 6,
  straw: 7,
  wood: 8,
} as const;
export type Surface = keyof typeof surfaces;
// A colour and the material it is.
export type Tone = readonly [colour: string, surface: Surface];
// A garment band around the torso, the arms or the legs, between two
// heights on the reference figure. Later bands are worn over earlier ones.
export type Wrap = { tone: Tone; from: number; to: number; thick?: number };
export type Hat = "kettle" | "sallet" | "conical" | "straw" | "kerchief";
export type Outfit = {
  skin: string;
  // Short hair, brows and beard. Hidden under hoods and coifs.
  hair: string;
  beard?: boolean;
  torso: Wrap[];
  arms: Wrap[];
  legs: Wrap[];
  // Gloves or gauntlets. Bare hands otherwise.
  hands?: Tone;
  feet: Tone;
  belt?: { tone: Tone; buckle: Tone; pouch?: Tone };
  // Skirts hanging from the waist, inside out, each to a hem height.
  skirts?: { tone: Tone; hem: number; trim?: Tone }[];
  // A tabard: panels front and back with a badge on the chest.
  tabard?: { tone: Tone; hem: number; trim: Tone; badge: Tone };
  apron?: { tone: Tone; hem: number };
  hood?: { tone: Tone; lining: Tone; scarf?: Tone };
  coif?: Tone;
  hat?: { kind: Hat; tone: Tone; crest?: Tone };
  cloak?: { tone: Tone; lining: Tone; hem: number };
  pauldrons?: Tone;
  quiver?: { tone: Tone; rim: Tone; fletch: Tone };
};

// Rest position of every joint in character space.
export function restPositions(rig: Rig) {
  const rest: Vec[] = [];
  rig.offsets.forEach(([x, y, z], i) => {
    const from = parents[i] < 0 ? [0, 0, 0] : rest[parents[i]];
    rest.push([from[0] + x, from[1] + y, from[2] + z]);
  });
  return rest;
}

// --- Skinning -------------------------------------------------------------
type Weights = [BoneName, number][];
type Skin = (p: Vec) => Weights;
const reference = restPositions(makeRig());
const jointY = (b: BoneName) => reference[index[b]][1];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
// Bones that point up their chain: the parent is below them.
const upward = new Set<BoneName>(["Spine", "Chest", "Neck", "Head"]);
// Within this distance of a joint a vertex shares weight with the parent
// joint, so elbows, knees and the waist bend without opening a gap.
const reach = 0.07;
const limbSkin =
  (bone: BoneName, rigid = false): Skin =>
  (p) => {
    const parent = parents[index[bone]];
    if (rigid || parent < 0) return [[bone, 1]];
    let t = (p[1] - jointY(bone)) / reach;
    if (upward.has(bone)) t = -t;
    const share = t < 0 ? 0.5 * Math.max(0, 1 + t) : 0.5;
    return [
      [bone, 1 - share],
      [names[parent], share],
    ];
  };
// Hips, spine and chest by height, and the neck above the shoulders.
const torsoSkin: Skin = ([, y]) => {
  const hips = clamp((1.06 - y) / 0.08),
    chest = clamp((y - 1.12) / 0.1),
    neck = 0.5 * clamp((y - 1.44) / 0.08);
  return [
    ["Hips", hips],
    ["Spine", Math.max(0, 1 - hips - chest)],
    ["Chest", chest * (1 - neck)],
    ["Neck", chest * neck],
  ];
};
// Cloth below the waist follows the hips and, further down, the thigh on
// its side: the middle of the front and back splits between both.
const skirtSkin: Skin = ([x, y]) => {
  const leg = 0.8 * clamp((0.95 - y) / 0.25),
    left = clamp(0.5 - x / 0.12);
  return [
    ["Hips", 1 - leg],
    ["LeftUpperLeg", leg * left],
    ["RightUpperLeg", leg * (1 - left)],
  ];
};
const bodySkin: Skin = (p) => (p[1] >= 0.96 ? torsoSkin(p) : skirtSkin(p));
// A cloak hangs from the shoulders and its hem moves with the hips.
const cloakSkin: Skin = ([, y]) => {
  const hips = clamp((1.2 - y) / 0.45, 0, 0.6);
  return [
    ["Chest", 1 - hips],
    ["Hips", hips],
  ];
};
// Hoods and coifs: the mantle with the chest, the crown with the head.
const hoodSkin: Skin = ([, y]) => {
  const chest = clamp((1.5 - y) / 0.06),
    head = clamp((y - 1.53) / 0.06);
  return [
    ["Chest", chest],
    ["Neck", Math.max(0, 1 - chest - head)],
    ["Head", head],
  ];
};

// --- Building -------------------------------------------------------------
// Where a vertex goes on a rig with other proportions: the torso widens with
// the shoulders and each arm moves out with its shoulder joint.
type Anchor = "torso" | "left" | "right" | "fixed";
type Vertex = { p: Vec; tone: Tone; weights: Weights; anchor: Anchor };
class Build {
  vertices: Vertex[] = [];
  indices: number[] = [];
  add(p: Vec, tone: Tone, skin: Skin, anchor: Anchor) {
    this.vertices.push({ p, tone, weights: skin(p), anchor });
  }
  triangle(a: number, b: number, c: number) {
    const [pa, pb, pc] = [a, b, c].map((i) => this.vertices[i].p);
    const n = cross(sub(pb, pa), sub(pc, pa));
    if (Math.hypot(...n) > 1e-9) this.indices.push(a, b, c);
  }
  // A triangle turned to face along a direction.
  facing(a: number, b: number, c: number, d: Vec) {
    const [pa, pb, pc] = [a, b, c].map((i) => this.vertices[i].p);
    if (dot(cross(sub(pb, pa), sub(pc, pa)), d) >= 0) this.triangle(a, b, c);
    else this.triangle(a, c, b);
  }
  // Turns a piece's triangles to face outward (inward for linings): the
  // volume they enclose about the piece's centre is positive when they do.
  orient(vertexStart: number, indexStart: number, inside = false) {
    const o: Vec = [0, 0, 0];
    const count = this.vertices.length - vertexStart;
    for (let i = vertexStart; i < this.vertices.length; i++)
      for (let a = 0; a < 3; a++) o[a] += this.vertices[i].p[a] / count;
    let volume = 0;
    const at = (i: number) => sub(this.vertices[this.indices[i]].p, o);
    for (let t = indexStart; t < this.indices.length; t += 3)
      volume += dot(at(t), cross(at(t + 1), at(t + 2)));
    if (volume < 0 !== inside)
      for (let t = indexStart; t < this.indices.length; t += 3)
        [this.indices[t + 1], this.indices[t + 2]] = [
          this.indices[t + 2],
          this.indices[t + 1],
        ];
  }
}
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

// One cross-section of a lofted piece: at a height (or a depth, for pieces
// lofted along Z), with half-widths rx and rz about a centre. A ring of zero
// size closes the end. Tilt slopes the ring front to back; gap leaves the
// front open by that many degrees either side (hoods, cloaks).
type Ring = {
  at: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  tilt?: number;
  gap?: number;
  tone: Tone;
};
type Loft = {
  sides: number;
  // Superellipse exponent: 2 is an ellipse, larger is squarer.
  round?: number;
  axis?: "y" | "z";
  // An open arc instead of a closed ring, round the back from the front gap
  // (or round the front, turned).
  arc?: boolean;
  turned?: boolean;
  inside?: boolean;
  skin: Skin;
  anchor?: Anchor;
};
function loft(b: Build, rings: Ring[], o: Loft) {
  const v0 = b.vertices.length,
    i0 = b.indices.length;
  const n = o.arc ? o.sides + 1 : o.sides,
    e = 2 / (o.round ?? 2);
  for (const r of rings) {
    const gap = ((r.gap ?? 0) * Math.PI) / 180;
    for (let j = 0; j < n; j++) {
      let th = o.arc
        ? Math.PI / 2 + gap + ((2 * Math.PI - 2 * gap) * j) / o.sides
        : Math.PI / 2 + (2 * Math.PI * j) / o.sides;
      if (o.turned) th += Math.PI;
      const c = Math.cos(th),
        s = Math.sin(th);
      const X = Math.sign(c) * Math.abs(c) ** e,
        Z = Math.sign(s) * Math.abs(s) ** e;
      const u = (r.cx ?? 0) + r.rx * X,
        w = (r.cz ?? 0) + r.rz * Z;
      const p: Vec =
        o.axis === "z" ? [u, w, r.at] : [u, r.at + (r.tilt ?? 0) * r.rz * Z, w];
      b.add(p, r.tone, o.skin, o.anchor ?? "torso");
    }
  }
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < o.sides; j++) {
      const a = v0 + i * n + j,
        next = v0 + i * n + ((j + 1) % n);
      b.triangle(a, a + n, next);
      b.triangle(next, a + n, next + n);
    }
  b.orient(v0, i0, o.inside);
}
// A flat-faced block, for small details.
function block(
  b: Build,
  centre: Vec,
  size: Vec,
  tone: Tone,
  skin: Skin,
  anchor: Anchor = "torso",
) {
  const v0 = b.vertices.length,
    i0 = b.indices.length;
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-0.5, 0.5]) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3,
        start = b.vertices.length;
      for (const [a, c] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ]) {
        const p: Vec = [...centre];
        p[axis] += side * size[axis];
        p[u] += a * size[u];
        p[v] += c * size[v];
        b.add(p, tone, skin, anchor);
      }
      b.triangle(start, start + 1, start + 2);
      b.triangle(start, start + 2, start + 3);
    }
  b.orient(v0, i0);
}

// A tube whose rings follow a body shape and whose colour and girth follow
// the garment bands worn over it. Where the outer band changes, the ring is
// doubled: a crisp edge with the outer layer standing proud.
type Shape = [at: number, rx: number, rz: number, cz?: number, cx?: number];
const cover = (wraps: Wrap[], y: number, bare: Tone) => {
  let tone = bare,
    thick = 0;
  for (const w of wraps)
    if (y >= Math.min(w.from, w.to) && y <= Math.max(w.from, w.to)) {
      tone = w.tone;
      thick += w.thick ?? 0.01;
    }
  return { tone, thick };
};
const girth = (wraps: Wrap[], y: number) => cover(wraps, y, ["", "skin"]).thick;
function shapeAt(shape: Shape[], y: number) {
  for (let i = 0; i + 1 < shape.length; i++) {
    const a = shape[i],
      b = shape[i + 1];
    if ((y - a[0]) * (y - b[0]) <= 0 && a[0] !== b[0]) {
      const t = (y - a[0]) / (b[0] - a[0]);
      const lerp = (k: number) => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * t;
      return { rx: lerp(1), rz: lerp(2), cz: lerp(3), cx: lerp(4) };
    }
  }
  const first = shape[0],
    last = shape.at(-1)!;
  const end = Math.abs(y - first[0]) < Math.abs(y - last[0]) ? first : last;
  return { rx: end[1], rz: end[2], cz: end[3] ?? 0, cx: end[4] ?? 0 };
}
function tube(
  b: Build,
  shape: Shape[],
  wraps: Wrap[],
  bare: Tone,
  o: Loft,
  cx = 0,
) {
  const ats = shape.map((s) => s[0]);
  const stations: number[] = [];
  for (let i = 0; i < ats.length; i++) {
    stations.push(ats[i]);
    if (i + 1 === ats.length) break;
    const lo = Math.min(ats[i], ats[i + 1]),
      hi = Math.max(ats[i], ats[i + 1]);
    const inner = [
      ...new Set(
        wraps
          .flatMap((w) => [w.from, w.to])
          .filter((y) => y > lo + 1e-4 && y < hi - 1e-4),
      ),
    ].sort((p, q) => (ats[i + 1] > ats[i] ? p - q : q - p));
    stations.push(...inner);
  }
  const rings: Ring[] = [];
  const ring = (at: number, c: { tone: Tone; thick: number }) => {
    const s = shapeAt(shape, at),
      grow = s.rx > 0 ? c.thick : 0;
    rings.push({
      at,
      rx: s.rx && s.rx + grow,
      rz: s.rz && s.rz + grow,
      cz: s.cz,
      cx: cx + s.cx,
      tone: c.tone,
    });
  };
  for (let i = 0; i < stations.length; i++) {
    const y = stations[i];
    const before =
        i > 0 ? cover(wraps, (stations[i - 1] + y) / 2, bare) : undefined,
      after =
        i + 1 < stations.length
          ? cover(wraps, (stations[i + 1] + y) / 2, bare)
          : undefined;
    if (
      before &&
      after &&
      (before.tone !== after.tone || before.thick !== after.thick)
    ) {
      ring(y, before);
      // A step in girth gets its own creased ledge.
      if (before.thick !== after.thick) {
        ring(y, before);
        ring(y, after);
      }
      ring(y, after);
    } else ring(y, (before ?? after)!);
  }
  loft(b, rings, o);
}

// --- Body shapes (reference figure) ---------------------------------------
const torsoShape: Shape[] = [
  [0.83, 0, 0],
  [0.835, 0.13, 0.095],
  [0.87, 0.165, 0.115, -0.005],
  [0.92, 0.172, 0.118, -0.005],
  [0.98, 0.158, 0.108],
  [1.05, 0.155, 0.108, 0.003],
  [1.13, 0.17, 0.115, 0.006],
  [1.22, 0.19, 0.125, 0.008],
  [1.3, 0.205, 0.128, 0.006],
  [1.37, 0.21, 0.122],
  [1.42, 0.2, 0.11, -0.005],
  [1.455, 0.14, 0.085, -0.01],
  [1.47, 0.075, 0.065, -0.01],
  [1.475, 0, 0, -0.01],
];
const upperArmShape: Shape[] = [
  [1.49, 0, 0],
  [1.478, 0.042, 0.045],
  [1.455, 0.064, 0.066],
  [1.41, 0.068, 0.068],
  [1.35, 0.06, 0.062],
  [1.27, 0.054, 0.057],
  [1.19, 0.048, 0.05],
  [1.15, 0.045, 0.047],
  [1.13, 0, 0],
];
const lowerArmShape: Shape[] = [
  [1.18, 0, 0],
  [1.172, 0.041, 0.043],
  [1.15, 0.047, 0.049],
  [1.09, 0.051, 0.052, 0.003],
  [1.0, 0.043, 0.043],
  [0.92, 0.034, 0.036],
  [0.895, 0.032, 0.034],
  [0.885, 0, 0],
];
const upperLegShape: Shape[] = [
  [0.97, 0, 0],
  [0.955, 0.07, 0.075],
  [0.92, 0.092, 0.1],
  [0.85, 0.093, 0.098, 0.005],
  [0.75, 0.085, 0.09, 0.01],
  [0.62, 0.074, 0.078, 0.008],
  [0.52, 0.064, 0.068, 0.005],
  [0.46, 0.06, 0.064],
  [0.43, 0, 0],
];
const lowerLegShape: Shape[] = [
  [0.5, 0, 0],
  [0.49, 0.057, 0.062],
  [0.46, 0.06, 0.065, 0.005],
  [0.39, 0.062, 0.07, -0.01],
  [0.3, 0.056, 0.062, -0.012],
  [0.2, 0.046, 0.05, -0.005],
  [0.12, 0.04, 0.044],
  [0.07, 0.042, 0.045],
  [0.04, 0.043, 0.046],
  [0.03, 0, 0],
];
// Along Z: depth, half-width, half-height and height of the centre.
const footShape: [number, number, number, number][] = [
  [-0.095, 0, 0, 0.06],
  [-0.09, 0.04, 0.045, 0.055],
  [-0.07, 0.05, 0.055, 0.06],
  [-0.02, 0.052, 0.06, 0.065],
  [0.04, 0.054, 0.045, 0.05],
  [0.11, 0.052, 0.033, 0.038],
  [0.17, 0.046, 0.027, 0.032],
  [0.2, 0.036, 0.022, 0.03],
  [0.21, 0, 0, 0.03],
];
const headShape: Shape[] = [
  [1.565, 0, 0, 0.02],
  [1.575, 0.05, 0.055, 0.02],
  [1.6, 0.075, 0.085, 0.03],
  [1.63, 0.092, 0.1, 0.02],
  [1.67, 0.102, 0.108, 0.008],
  [1.71, 0.106, 0.112],
  [1.75, 0.104, 0.112, -0.005],
  [1.785, 0.088, 0.1, -0.012],
  [1.808, 0.056, 0.068, -0.018],
  [1.818, 0, 0, -0.02],
];
const rings = (
  list: [number, number, number, number?, number?][],
  tone: Tone,
  extra: Partial<Ring> = {},
): Ring[] =>
  list.map(([at, rx, rz, cz = 0, gap = 0]) => ({
    at,
    rx,
    rz,
    cz,
    gap,
    tone,
    ...extra,
  }));
const darker = (t: Tone, k = 0.6): Tone => {
  const c = [1, 3, 5].map((i) =>
    Math.round(parseInt(t[0].slice(i, i + 2), 16) * k)
      .toString(16)
      .padStart(2, "0"),
  );
  return ["#" + c.join(""), t[1]];
};

// --- Pieces ---------------------------------------------------------------
function head(b: Build, o: Outfit) {
  const skin: Tone = [o.skin, "skin"],
    hair: Tone = [o.hair, "hair"],
    rigid = limbSkin("Head", true),
    fixed = "fixed" as const;
  tube(b, headShape, [], skin, { sides: 12, round: 2.2, skin: rigid });
  // Neck, from inside the collar up into the jaw.
  loft(
    b,
    rings(
      [
        [1.43, 0, 0, 0],
        [1.44, 0.056, 0.055, 0],
        [1.52, 0.052, 0.05, 0.004],
        [1.6, 0.05, 0.05, 0.012],
        [1.61, 0, 0, 0.012],
      ],
      skin,
    ),
    { sides: 8, skin: hoodSkin },
  );
  // A face: brow ridge, nose, eyes, mouth and ears.
  const face: [Vec, Vec, Tone][] = [
    [[0, 1.726, 0.106], [0.15, 0.02, 0.024], skin],
    [[0, 1.69, 0.118], [0.03, 0.05, 0.03], skin],
    [[0, 1.671, 0.132], [0.026, 0.022, 0.018], skin],
    [[0, 1.637, 0.114], [0.046, 0.009, 0.012], darker(skin, 0.62)],
  ];
  for (const s of [-1, 1]) {
    face.push([
      [s * 0.038, 1.711, 0.104],
      [0.03, 0.013, 0.012],
      ["#1d1712", "hair"],
    ]);
    face.push([[s * 0.104, 1.7, -0.006], [0.022, 0.052, 0.036], skin]);
    face.push([[s * 0.038, 1.727, 0.117], [0.042, 0.009, 0.01], hair]);
  }
  for (const [c, s, t] of face) block(b, c, s, t, rigid, fixed);
  const covered = o.hood || o.coif || o.hat?.kind === "kerchief";
  if (!covered)
    loft(
      b,
      [
        ...rings([[1.7, 0.111, 0.118, -0.004]], hair, { tilt: 0.55 }),
        ...rings([[1.75, 0.11, 0.118, -0.006]], hair, { tilt: 0.2 }),
        ...rings(
          [
            [1.785, 0.094, 0.106, -0.013],
            [1.811, 0.062, 0.076, -0.019],
            [1.826, 0, 0, -0.02],
          ],
          hair,
        ),
      ],
      { sides: 12, round: 2.2, skin: rigid, anchor: fixed },
    );
  if (o.beard) {
    loft(
      b,
      rings(
        [
          [1.583, 0.06, 0.07, 0.036, 95],
          [1.6, 0.083, 0.095, 0.034, 95],
          [1.632, 0.099, 0.108, 0.023, 100],
          [1.66, 0.1, 0.109, 0.012, 105],
        ],
        hair,
      ),
      { sides: 8, arc: true, turned: true, skin: rigid, anchor: fixed },
    );
    block(b, [0, 1.649, 0.112], [0.064, 0.013, 0.016], hair, rigid, fixed);
  }
}

function hood(b: Build, o: NonNullable<Outfit["hood"]>) {
  const { tone, lining } = o,
    scarf = o.scarf ?? tone;
  const outer: Ring[] = [
    ...rings(
      [
        [1.25, 0.3, 0.19, -0.012],
        [1.25, 0.3, 0.19, -0.012],
        [1.34, 0.33, 0.185, -0.012],
        [1.41, 0.31, 0.165, -0.014],
        [1.455, 0.22, 0.142, -0.015],
      ],
      tone,
    ).map((r, i) => (i ? r : { ...r, tone: darker(tone, 0.7) })),
    ...rings(
      [
        [1.455, 0.21, 0.138, -0.015],
        [1.5, 0.135, 0.128, -0.008],
        [1.53, 0.13, 0.13, -0.006, 18],
        [1.53, 0.13, 0.13, -0.006, 18],
      ],
      scarf,
    ),
    ...rings(
      [
        [1.53, 0.122, 0.13, -0.006, 18],
        [1.53, 0.122, 0.13, -0.006, 18],
        [1.57, 0.12, 0.132, -0.005, 30],
        [1.62, 0.126, 0.142, -0.005, 50],
        [1.7, 0.129, 0.144, -0.01, 57],
        [1.77, 0.121, 0.137, -0.018, 52],
        [1.81, 0.096, 0.117, -0.03, 40],
        [1.832, 0.056, 0.078, -0.05, 20],
        [1.842, 0, 0, -0.07, 0],
      ],
      tone,
    ),
  ];
  loft(b, outer, { sides: 12, arc: true, skin: hoodSkin });
  // The lining shows round the face.
  loft(
    b,
    outer
      .filter((r) => r.at >= 1.53 && r.gap)
      .map((r) => ({ ...r, rx: r.rx - 0.01, rz: r.rz - 0.01, tone: lining })),
    { sides: 12, arc: true, inside: true, skin: hoodSkin },
  );
}

function coif(b: Build, tone: Tone, kerchief = false) {
  const list: [number, number, number, number, number][] = kerchief
    ? [
        [1.6, 0.104, 0.112, 0.005, 62],
        [1.64, 0.112, 0.12, 0.0, 62],
        [1.72, 0.116, 0.122, -0.002, 64],
        [1.78, 0.106, 0.116, -0.01, 55],
        [1.815, 0.07, 0.084, -0.018, 30],
        [1.83, 0, 0, -0.02, 0],
      ]
    : [
        [1.35, 0.25, 0.16, -0.01, 0],
        [1.43, 0.215, 0.14, -0.012, 0],
        [1.5, 0.11, 0.105, -0.006, 0],
        [1.56, 0.106, 0.115, 0.0, 30],
        [1.64, 0.114, 0.122, 0.0, 55],
        [1.72, 0.117, 0.123, -0.002, 58],
        [1.78, 0.108, 0.118, -0.01, 45],
        [1.815, 0.07, 0.085, -0.018, 20],
        [1.83, 0, 0, -0.02, 0],
      ];
  loft(b, rings(list, tone), {
    sides: 12,
    arc: true,
    skin: kerchief ? limbSkin("Head", true) : hoodSkin,
    anchor: kerchief ? "fixed" : "torso",
  });
  // A kerchief is knotted at the nape.
  if (kerchief)
    block(
      b,
      [0, 1.66, -0.13],
      [0.06, 0.05, 0.04],
      tone,
      limbSkin("Head", true),
      "fixed",
    );
}

// Brim: a flat ring from its inner edge out, drooping toward the rim.
const brim = (
  y: number,
  inner: number,
  outer: number,
  droop: number,
  thick: number,
  tone: Tone,
  cz = -0.005,
): Ring[] =>
  rings(
    [
      [y, inner, inner + 0.006, cz],
      [y - droop, outer, outer + 0.006, cz],
      [y - droop, outer, outer + 0.006, cz],
      [y - droop + thick, outer, outer + 0.006, cz],
      [y - droop + thick, outer, outer + 0.006, cz],
      [y + thick, inner, inner + 0.006, cz],
    ],
    tone,
  );
function hat(b: Build, h: NonNullable<Outfit["hat"]>) {
  const rigid = limbSkin("Head", true),
    o: Loft = { sides: 14, skin: rigid, anchor: "fixed" },
    t = h.tone;
  if (h.kind === "kerchief") return coif(b, t, true);
  if (h.kind === "straw") {
    loft(
      b,
      rings(
        [
          [1.765, 0.118, 0.125, -0.005],
          [1.835, 0.113, 0.12, -0.006],
          [1.858, 0.096, 0.102, -0.008],
          [1.866, 0, 0, -0.008],
        ],
        t,
      ),
      o,
    );
    loft(b, brim(1.775, 0.116, 0.255, 0.045, 0.012, t), o);
    loft(
      b,
      rings(
        [
          [1.772, 0.12, 0.127, -0.005],
          [1.79, 0.12, 0.127, -0.005],
        ],
        darker(t, 0.55),
      ),
      o,
    );
    return;
  }
  if (h.kind === "conical") {
    loft(
      b,
      rings(
        [
          [1.735, 0.122, 0.128, -0.006],
          [1.8, 0.116, 0.122, -0.008],
          [1.85, 0.078, 0.084, -0.01],
          [1.89, 0, 0, -0.012],
        ],
        t,
      ),
      { ...o, sides: 8, round: 2 },
    );
    loft(
      b,
      rings(
        [
          [1.73, 0.126, 0.132, -0.006],
          [1.755, 0.126, 0.132, -0.006],
        ],
        darker(t, 0.8),
      ),
      { ...o, sides: 8 },
    );
    block(b, [0, 1.7, 0.13], [0.022, 0.075, 0.012], t, rigid, "fixed");
    return;
  }
  // Kettle helm and sallet: a rounded crown over a brim.
  const sallet = h.kind === "sallet";
  loft(
    b,
    rings(
      [
        [1.75, 0.125, 0.131, -0.006],
        [1.81, 0.12, 0.126, -0.008],
        [1.855, sallet ? 0.1 : 0.094, sallet ? 0.108 : 0.1, -0.01],
        [1.88, 0.05, 0.055, -0.012],
        [1.886, 0, 0, -0.012],
      ],
      t,
    ),
    o,
  );
  if (sallet) {
    // A narrow brim, swept back into a tail over the nape.
    loft(
      b,
      rings(
        [
          [1.76, 0.128, 0.134, -0.006],
          [1.73, 0.15, 0.16, -0.035],
          [1.73, 0.15, 0.16, -0.035],
          [1.742, 0.15, 0.16, -0.035],
          [1.742, 0.15, 0.16, -0.035],
          [1.775, 0.128, 0.134, -0.006],
        ],
        darker(t, 0.85),
      ),
      o,
    );
  } else loft(b, brim(1.765, 0.124, 0.2, 0.035, 0.01, darker(t, 0.85)), o);
  if (h.crest) {
    // A plume from brow to crown.
    loft(
      b,
      [
        [0.09, 0, 0, 1.87],
        [0.07, 0.018, 0.03, 1.885],
        [0, 0.024, 0.055, 1.915],
        [-0.09, 0.022, 0.05, 1.91],
        [-0.15, 0.016, 0.035, 1.88],
        [-0.165, 0, 0, 1.865],
      ].map(([at, rx, rz, cz]) => ({ at, rx, rz, cz, tone: h.crest! })),
      { sides: 8, axis: "z", skin: rigid, anchor: "fixed" },
    );
  }
}

function cloak(b: Build, c: NonNullable<Outfit["cloak"]>) {
  const list: [number, number, number, number, number][] = [
    [1.43, 0.235, 0.14, -0.012, 95],
    [1.3, 0.27, 0.172, -0.03, 100],
    [1.1, 0.255, 0.19, -0.05, 100],
    [0.92, 0.245, 0.2, -0.06, 100],
    [c.hem + 0.03, 0.25, 0.21, -0.07, 100],
  ];
  const outer = [
    ...rings(list, c.tone),
    ...rings([[c.hem, 0.252, 0.212, -0.07, 100]], darker(c.tone, 0.75)),
  ];
  loft(b, outer, { sides: 12, arc: true, skin: cloakSkin });
  loft(
    b,
    outer.map((r) => ({
      ...r,
      rx: r.rx - 0.012,
      rz: r.rz - 0.012,
      tone: c.lining,
    })),
    { sides: 12, arc: true, inside: true, skin: cloakSkin },
  );
}

// The torso's outer surface (body plus garments) at a height.
function surfaceAt(o: Outfit, y: number) {
  const s = shapeAt(torsoShape, y),
    g = girth(o.torso, y);
  return { rx: s.rx + g, rz: s.rz + g, cz: s.cz };
}
function skirts(b: Build, o: Outfit) {
  (o.skirts ?? []).forEach((k, i) => {
    const top = surfaceAt(o, 0.975),
      grow = 0.004 + i * 0.013;
    const hem = k.hem,
      flare = (0.9 - hem) * 0.1;
    const list: [number, number, number, number][] = [
      [0.975, top.rx + grow, top.rz + grow, 0],
      [0.92, 0.208 + grow, 0.138 + grow, -0.004],
      [0.84, 0.215 + grow, 0.146 + grow, -0.002],
    ];
    if (hem < 0.75) list.push([0.72, 0.222 + grow, 0.152 + grow, 0]);
    if (hem < 0.6) list.push([0.6, 0.23 + grow, 0.158 + grow, 0]);
    const at = list.at(-1)!;
    const edge: [number, number, number, number] = [
      hem,
      at[1] + flare,
      at[2] + flare,
      0,
    ];
    const trim = k.trim ?? darker(k.tone, 0.8);
    loft(
      b,
      [
        ...rings(
          list.filter((l) => l[0] > hem + 0.04),
          k.tone,
        ),
        ...rings([[hem + 0.04, edge[1] - 0.004, edge[2] - 0.004]], k.tone),
        ...rings([[hem + 0.04, edge[1] - 0.004, edge[2] - 0.004]], trim),
        ...rings([edge], trim),
        ...rings([edge], trim),
        // Turned up inside: the hem has a thickness.
        ...rings([[hem + 0.006, edge[1] - 0.01, edge[2] - 0.01]], trim),
      ],
      { sides: 14, round: 2.2, skin: bodySkin },
    );
  });
}
// A bent slab through stations down its length, flat-shaded on each side.
type Station = { y: number; x: number; z: number; tone: Tone };
function sheet(b: Build, list: Station[], thick: number, skin: Skin) {
  const corner = (s: Station, fx: number, fz: number): Vec => [
    fx * s.x,
    s.y,
    s.z + (fz * thick) / 2,
  ];
  const sides: [number, number][] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let k = 0; k < 4; k++) {
    const [fa, fb] = [sides[k], sides[(k + 1) % 4]],
      d: Vec = [(fa[0] + fb[0]) / 2, 0, (fa[1] + fb[1]) / 2];
    const start = b.vertices.length;
    for (const s of list) {
      b.add(corner(s, ...fa), s.tone, skin, "torso");
      b.add(corner(s, ...fb), s.tone, skin, "torso");
    }
    for (let i = 0; i + 1 < list.length; i++) {
      const a = start + 2 * i;
      b.facing(a, a + 1, a + 3, d);
      b.facing(a, a + 3, a + 2, d);
    }
  }
  for (const [s, dy] of [
    [list[0], 1],
    [list.at(-1)!, -1],
  ] as const) {
    const start = b.vertices.length;
    for (const f of sides) b.add(corner(s, ...f), s.tone, skin, "torso");
    b.facing(start, start + 1, start + 2, [0, dy, 0]);
    b.facing(start, start + 2, start + 3, [0, dy, 0]);
  }
}
// A flat panel hung in front (and behind) that follows the body down.
function panel(
  b: Build,
  o: Outfit,
  top: number,
  hem: number,
  tone: Tone,
  trim: Tone,
  back: boolean,
  width = 0.15,
) {
  const skirted = o.skirts?.length ?? 0;
  const station = (y: number) => {
    let depth: number;
    if (y > 0.97) {
      const s = surfaceAt(o, y);
      depth = s.cz + s.rz;
    } else depth = 0.14 + 0.013 * skirted + (0.92 - y) * 0.06;
    return depth + 0.012;
  };
  const ys = [top, 1.36, 1.25, 1.12, 1.0, 0.9, 0.78, 0.66].filter(
    (y) => y <= top && y > hem + 0.04,
  );
  for (const s of back ? [1, -1] : [1]) {
    const list: Station[] = [];
    const add = (y: number, t: Tone) =>
      list.push({
        y,
        x: width + (0.95 - y) * 0.02,
        z: s * station(y),
        tone: t,
      });
    for (const y of ys) add(y, tone);
    add(hem + 0.04, tone);
    add(hem + 0.04, trim);
    add(hem, trim);
    sheet(b, list, 0.012, bodySkin);
  }
  return station;
}

function figureParts(o: Outfit) {
  const b = new Build();
  const skin: Tone = [o.skin, "skin"];
  // Torso, then the arms and legs on each side.
  tube(b, torsoShape, o.torso, skin, {
    sides: 12,
    round: 2.4,
    skin: torsoSkin,
  });
  for (const s of [-1, 1] as const) {
    const side = s < 0 ? "Left" : "Right",
      anchor = s < 0 ? "left" : "right";
    const ax = s * 0.24,
      lx = s * 0.11;
    tube(
      b,
      upperArmShape,
      o.arms,
      skin,
      { sides: 8, skin: limbSkin(`${side}UpperArm`), anchor },
      ax,
    );
    tube(
      b,
      lowerArmShape,
      o.arms,
      skin,
      { sides: 8, skin: limbSkin(`${side}LowerArm`), anchor },
      ax,
    );
    // Hand: palm, fingers together and a thumb toward the front.
    const hand = o.hands ?? skin,
      handSkin = limbSkin(`${side}Hand`),
      hl: Loft = { sides: 8, round: 3, skin: handSkin, anchor };
    loft(
      b,
      [
        [0.905, 0, 0],
        [0.9, 0.022, 0.032],
        [0.872, 0.025, 0.044],
        [0.835, 0.022, 0.046],
        [0.815, 0.02, 0.043],
        [0.812, 0, 0],
      ].map(([at, rx, rz]) => ({ at, rx, rz, cx: ax, tone: hand })),
      hl,
    );
    loft(
      b,
      [
        [0.822, 0, 0, 0],
        [0.818, 0.018, 0.041, 0],
        [0.79, 0.017, 0.039, 0.004],
        [0.766, 0.014, 0.033, 0.009],
        [0.759, 0, 0, 0.01],
      ].map(([at, rx, rz, dx]) => ({
        at,
        rx,
        rz,
        cx: ax - s * dx,
        cz: 0.002,
        tone: hand,
      })),
      hl,
    );
    loft(
      b,
      [
        [0.885, 0, 0, 0.012, 0.038],
        [0.88, 0.011, 0.012, 0.012, 0.04],
        [0.85, 0.011, 0.011, 0.015, 0.048],
        [0.826, 0.009, 0.009, 0.02, 0.046],
        [0.82, 0, 0, 0.021, 0.045],
      ].map(([at, rx, rz, dx, cz]) => ({
        at,
        rx,
        rz,
        cx: ax - s * dx,
        cz,
        tone: hand,
      })),
      { ...hl, sides: 6, round: 2 },
    );
    tube(
      b,
      upperLegShape,
      o.legs,
      skin,
      { sides: 10, skin: limbSkin(`${side}UpperLeg`), anchor: "fixed" },
      lx,
    );
    tube(
      b,
      lowerLegShape,
      o.legs,
      skin,
      { sides: 10, skin: limbSkin(`${side}LowerLeg`), anchor: "fixed" },
      lx,
    );
    // Boot: the foot lofted along its length, a sole and a heel.
    const foot = limbSkin(`${side}Foot`, true);
    loft(
      b,
      footShape.map(([at, rx, rz, cz]) => ({
        at,
        rx,
        rz,
        cz,
        cx: lx,
        tone: o.feet,
      })),
      { sides: 8, round: 2.4, axis: "z", skin: foot, anchor: "fixed" },
    );
    const sole = darker(o.feet, 0.55);
    block(b, [lx, 0.008, 0.055], [0.106, 0.016, 0.305], sole, foot, "fixed");
    block(b, [lx, 0.024, -0.058], [0.092, 0.03, 0.07], sole, foot, "fixed");
    if (o.pauldrons) {
      const shoulder = (): Weights => [
        [`${side}UpperArm`, 0.75],
        ["Chest", 0.25],
      ];
      const lames = darker(o.pauldrons, 0.82);
      loft(
        b,
        [
          [1.35, 0.088, 0.09, 0.255, lames],
          [1.385, 0.092, 0.094, 0.253, lames],
          [1.385, 0.092, 0.094, 0.253, lames],
          [1.385, 0.086, 0.088, 0.25, o.pauldrons],
          [1.385, 0.086, 0.088, 0.25, o.pauldrons],
          [1.44, 0.084, 0.088, 0.247, o.pauldrons],
          [1.48, 0.056, 0.062, 0.237, o.pauldrons],
          [1.497, 0, 0, 0.23, o.pauldrons],
        ].map(([at, rx, rz, x, tone]) => ({
          at: at as number,
          rx: rx as number,
          rz: rz as number,
          cx: s * (x as number),
          tone: tone as Tone,
        })),
        { sides: 10, skin: shoulder, anchor },
      );
    }
  }
  head(b, o);
  skirts(b, o);
  if (o.belt) {
    const s = surfaceAt(o, 0.98),
      front = s.cz + s.rz;
    block(
      b,
      [0, 0.98, front + 0.004],
      [0.046, 0.04, 0.012],
      o.belt.buckle,
      torsoSkin,
    );
    if (o.belt.pouch)
      block(
        b,
        [0.135, 0.92, 0.085],
        [0.07, 0.085, 0.045],
        o.belt.pouch,
        bodySkin,
      );
  }
  if (o.tabard) {
    const t = o.tabard;
    const station = panel(b, o, 1.43, t.hem, t.tone, t.trim, true);
    // A cross on the chest.
    const z = station(1.28) + 0.009;
    block(b, [0, 1.27, z], [0.036, 0.18, 0.006], t.badge, torsoSkin);
    block(b, [0, 1.3, z], [0.13, 0.036, 0.006], t.badge, torsoSkin);
  }
  if (o.apron)
    panel(
      b,
      o,
      0.99,
      o.apron.hem,
      o.apron.tone,
      darker(o.apron.tone, 0.85),
      false,
      0.14,
    );
  if (o.cloak) cloak(b, o.cloak);
  if (o.coif) coif(b, o.coif);
  if (o.hood) hood(b, o.hood);
  if (o.hat) hat(b, o.hat);
  if (o.quiver) {
    // Slung across the back, top over the right shoulder, arrows showing.
    const q = o.quiver;
    loft(
      b,
      rings(
        [
          [1.0, 0, 0, -0.232],
          [1.01, 0.04, 0.038, -0.232],
          [1.4, 0.046, 0.043, -0.235],
          [1.4, 0.046, 0.043, -0.235],
          [1.4, 0.05, 0.047, -0.235],
          [1.4, 0.05, 0.047, -0.235],
          [1.45, 0.05, 0.047, -0.235],
        ],
        q.tone,
      ).map((r, i) => ({
        ...r,
        cx: -0.03 + (r.at - 1) * 0.3,
        tone: i < 4 ? q.tone : q.rim,
      })),
      { sides: 8, skin: torsoSkin },
    );
    for (const [dx, dz] of [
      [-0.018, 0.01],
      [0.016, 0.012],
      [0, -0.016],
    ])
      block(
        b,
        [0.105 + dx, 1.5, -0.235 + dz],
        [0.012, 0.07, 0.03],
        q.fletch,
        torsoSkin,
      );
  }
  return b;
}

const tint = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
// Skinned geometry in the rest pose. Each vertex is weighted to up to four
// joints and carries its colour and its surface (see `surfaces`). Triangles
// wind counter-clockwise about their normals.
export function figureGeometry(rig: Rig, outfit: Outfit) {
  const b = figureParts(outfit);
  const jointRest = restPositions(rig);
  const k = rig.scale,
    shoulders = rig.offsets[index.RightUpperArm][0] / (0.24 * k);
  const positions: number[] = [],
    normals: number[] = [],
    colours: number[] = [],
    surface: number[] = [],
    joints: number[] = [],
    weights: number[] = [];
  for (const v of b.vertices) {
    let [x, y, z] = v.p;
    if (v.anchor === "torso")
      x *= 1 + (shoulders - 1) * 0.75 * clamp((y - 1.0) / 0.35);
    else if (v.anchor !== "fixed")
      x += (v.anchor === "left" ? -1 : 1) * 0.24 * (shoulders - 1);
    positions.push(x * k, y * k, z * k);
    const [r, g, bl] = tint(v.tone[0]);
    colours.push(r, g, bl, 1);
    surface.push(surfaces[v.tone[1]]);
    const w = v.weights
      .filter(([, x]) => x > 1e-4)
      .sort((p, q) => q[1] - p[1])
      .slice(0, 4);
    const total = w.reduce((t, [, x]) => t + x, 0);
    for (let i = 0; i < 4; i++) {
      joints.push(w[i] ? index[w[i][0]] : 0);
      weights.push(w[i] ? w[i][1] / total : 0);
    }
  }
  // Smooth normals within each piece; doubled rings keep their creases.
  const acc = new Float64Array(positions.length);
  const P = (i: number): Vec => [
    positions[i * 3],
    positions[i * 3 + 1],
    positions[i * 3 + 2],
  ];
  for (let t = 0; t < b.indices.length; t += 3) {
    const [a, c, d] = [b.indices[t], b.indices[t + 1], b.indices[t + 2]];
    const n = cross(sub(P(c), P(a)), sub(P(d), P(a)));
    for (const i of [a, c, d])
      for (let j = 0; j < 3; j++) acc[i * 3 + j] += n[j];
  }
  for (let i = 0; i < acc.length; i += 3) {
    const l = Math.hypot(acc[i], acc[i + 1], acc[i + 2]);
    // The last point of a closed arc is not in any triangle.
    if (l < 1e-12) normals.push(0, 1, 0);
    else normals.push(acc[i] / l, acc[i + 1] / l, acc[i + 2] / l);
  }
  return {
    positions,
    normals,
    colours,
    surface,
    // Rest-pose position of each vertex, for object-space patterns.
    rest: positions.slice(),
    joints,
    weights,
    indices: b.indices,
    jointRest,
  };
}

// --- Outfits --------------------------------------------------------------
const linen: Tone = ["#cdbf9f", "cloth"],
  bleached: Tone = ["#d9d0b9", "cloth"],
  leather: Tone = ["#6f4a2c", "leather"],
  darkLeather: Tone = ["#3e2a1b", "leather"],
  bootLeather: Tone = ["#4a3020", "leather"],
  brass: Tone = ["#b08d4a", "plate"],
  iron: Tone = ["#5f6266", "plate"],
  steel: Tone = ["#a3a7aa", "plate"],
  mail: Tone = ["#8a8d90", "mail"],
  madder: Tone = ["#9b2f26", "wool"],
  woad: Tone = ["#2f4f7a", "wool"],
  ochre: Tone = ["#b8862b", "wool"],
  forest: Tone = ["#2f4b33", "wool"],
  lincoln: Tone = ["#4a5e2c", "wool"],
  brownWool: Tone = ["#6a4b33", "wool"],
  russet: Tone = ["#7b4a32", "wool"],
  greyWool: Tone = ["#6d6860", "wool"],
  straw: Tone = ["#c9a961", "straw"],
  wood: Tone = ["#8a5f38", "wood"];
// Padded cloth stitched in bands.
const quilted = (
  tone: Tone,
  from: number,
  to: number,
  thick: number,
): Wrap[] => {
  const list: Wrap[] = [{ tone, from, to, thick }];
  for (let y = from + 0.05; y < to - 0.02; y += 0.08)
    list.push({ tone: darker(tone, 0.85), from: y, to: y + 0.012, thick: 0 });
  return list;
};
const hose = (tone: Tone, boots: Tone, cuff = true): Wrap[] => [
  { tone, from: 0.97, to: 0.03, thick: 0 },
  { tone: boots, from: 0.03, to: 0.3, thick: 0.012 },
  ...(cuff ? [{ tone: boots, from: 0.27, to: 0.32, thick: 0.02 }] : []),
];
export const outfits = {
  // A hooded traveller: forest-green hood and cloak lined with madder red,
  // a madder scarf, leather jerkin over a linen shirt, bracers and boots.
  hero: {
    skin: "#c48d68",
    hair: "#3b2a1d",
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: leather, from: 0.95, to: 1.43, thick: 0.012 },
      { tone: darkLeather, from: 0.955, to: 1.0, thick: 0.01 },
    ],
    arms: [
      { tone: linen, from: 1.5, to: 0.93, thick: 0 },
      { tone: darkLeather, from: 0.935, to: 1.07, thick: 0.012 },
    ],
    legs: hose(["#35302b", "wool"], bootLeather),
    feet: bootLeather,
    belt: { tone: darkLeather, buckle: brass, pouch: leather },
    skirts: [{ tone: leather, hem: 0.79, trim: darkLeather }],
    hood: { tone: forest, lining: madder, scarf: madder },
    cloak: { tone: forest, lining: madder, hem: 0.7 },
  },
  // Town watch: mail coif and hauberk under a woad tabard, kettle helm.
  Guard: {
    skin: "#c08a66",
    hair: "#4a3424",
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: mail, from: 0.9, to: 1.46, thick: 0.016 },
      { tone: darkLeather, from: 0.955, to: 1.0, thick: 0.01 },
    ],
    arms: [
      { tone: mail, from: 1.5, to: 1.06, thick: 0.01 },
      { tone: brownWool, from: 1.06, to: 0.93, thick: 0.004 },
    ],
    legs: hose(brownWool, bootLeather),
    hands: leather,
    feet: bootLeather,
    belt: { tone: darkLeather, buckle: iron },
    skirts: [{ tone: mail, hem: 0.7, trim: mail }],
    tabard: { tone: woad, hem: 0.64, trim: ochre, badge: ochre },
    coif: mail,
    hat: { kind: "kettle", tone: iron },
  },
  // Man-at-arms: quilted gambeson under a madder tabard, nasal helm.
  Melee: {
    skin: "#b47d5a",
    hair: "#2c221b",
    beard: true,
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      ...quilted(["#b4a07a", "cloth"], 0.9, 1.45, 0.024),
      { tone: darkLeather, from: 0.955, to: 1.0, thick: 0.01 },
    ],
    arms: [{ tone: ["#b4a07a", "cloth"], from: 1.5, to: 0.93, thick: 0.014 }],
    legs: hose(["#4f4236", "wool"], bootLeather),
    hands: leather,
    feet: bootLeather,
    belt: { tone: darkLeather, buckle: iron, pouch: leather },
    skirts: [{ tone: ["#b4a07a", "cloth"], hem: 0.66 }],
    tabard: {
      tone: madder,
      hem: 0.62,
      trim: ["#d8c7a0", "wool"],
      badge: ["#d8c7a0", "wool"],
    },
    hat: { kind: "conical", tone: iron },
  },
  // Knight: mail, steel pauldrons, vambraces, gauntlets and greaves, an
  // ochre surcoat and a plumed sallet.
  Elite: {
    skin: "#c99572",
    hair: "#6b4a2b",
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: mail, from: 0.9, to: 1.46, thick: 0.016 },
      { tone: ochre, from: 0.95, to: 1.43, thick: 0.008 },
      { tone: darkLeather, from: 0.955, to: 1.0, thick: 0.008 },
    ],
    arms: [
      { tone: mail, from: 1.5, to: 0.93, thick: 0.01 },
      { tone: steel, from: 0.935, to: 1.1, thick: 0.014 },
      { tone: steel, from: 1.13, to: 1.19, thick: 0.02 },
    ],
    legs: [
      { tone: mail, from: 0.97, to: 0.03, thick: 0.006 },
      { tone: steel, from: 0.03, to: 0.4, thick: 0.016 },
      { tone: steel, from: 0.41, to: 0.51, thick: 0.024 },
      { tone: steel, from: 0.55, to: 0.8, thick: 0.014 },
    ],
    hands: steel,
    feet: steel,
    belt: { tone: darkLeather, buckle: brass },
    skirts: [{ tone: ochre, hem: 0.58, trim: madder }],
    pauldrons: steel,
    hat: { kind: "sallet", tone: steel, crest: madder },
  },
  // Archer: Lincoln-green hood, leather jerkin, bracers and a quiver.
  Archer: {
    skin: "#bf8863",
    hair: "#3a2a1e",
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: leather, from: 0.95, to: 1.43, thick: 0.012 },
      { tone: darkLeather, from: 0.955, to: 1.0, thick: 0.01 },
    ],
    arms: [
      { tone: ["#5b5a3c", "wool"], from: 1.5, to: 0.93, thick: 0 },
      { tone: leather, from: 0.935, to: 1.08, thick: 0.012 },
    ],
    legs: hose(["#4b4a33", "wool"], bootLeather, false),
    feet: bootLeather,
    belt: { tone: darkLeather, buckle: brass, pouch: leather },
    skirts: [{ tone: leather, hem: 0.76, trim: darkLeather }],
    hood: { tone: lincoln, lining: brownWool },
    quiver: { tone: leather, rim: wood, fletch: bleached },
  },
} satisfies { [name: string]: Outfit };
// Townsfolk: undyed linen and brown wool, a straw hat or a kerchief.
export const townsfolk: Outfit[] = [
  {
    skin: "#c08b67",
    hair: "#5a4029",
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: brownWool, from: 0.9, to: 1.45, thick: 0.01 },
      { tone: ["#8a6a45", "leather"], from: 0.965, to: 0.995, thick: 0.006 },
    ],
    arms: [{ tone: linen, from: 1.5, to: 0.93, thick: 0 }],
    legs: [
      { tone: greyWool, from: 0.97, to: 0.03, thick: 0 },
      { tone: linen, from: 0.08, to: 0.4, thick: 0.008 },
      ...[0.14, 0.22, 0.3].map((y) => ({
        tone: darker(linen, 0.8),
        from: y,
        to: y + 0.012,
        thick: 0,
      })),
    ],
    feet: darkLeather,
    belt: { tone: ["#8a6a45", "leather"], buckle: iron, pouch: leather },
    skirts: [{ tone: brownWool, hem: 0.7 }],
    hat: { kind: "straw", tone: straw },
  },
  {
    skin: "#d3a07c",
    hair: "#3b2a1d",
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: russet, from: 0.9, to: 1.44, thick: 0.008 },
      { tone: bleached, from: 0.97, to: 0.995, thick: 0.01 },
    ],
    arms: [
      { tone: russet, from: 1.5, to: 0.95, thick: 0.004 },
      { tone: linen, from: 0.95, to: 0.93, thick: 0.004 },
    ],
    legs: hose(greyWool, darkLeather, false),
    feet: darkLeather,
    skirts: [{ tone: russet, hem: 0.46 }],
    apron: { tone: bleached, hem: 0.54 },
    hat: { kind: "kerchief", tone: ["#6f7f8f", "cloth"] },
  },
  {
    skin: "#a87352",
    hair: "#2a2522",
    beard: true,
    torso: [
      { tone: linen, from: 0.83, to: 1.48, thick: 0 },
      { tone: ["#5d5f48", "wool"], from: 0.9, to: 1.45, thick: 0.01 },
    ],
    arms: [{ tone: ["#5d5f48", "wool"], from: 1.5, to: 1.2, thick: 0.004 }],
    legs: hose(brownWool, bootLeather, false),
    feet: bootLeather,
    belt: { tone: darkLeather, buckle: iron },
    skirts: [{ tone: ["#5d5f48", "wool"], hem: 0.72 }],
    apron: { tone: leather, hem: 0.6 },
  },
];
