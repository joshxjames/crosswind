import type { Part, Vec3 } from "./model.ts";

// Medieval arms: an arming sword, a rondel dagger, a yew longbow and a
// round shield. Each keeps the grip, reach and orientation the game's
// clips and hit tests were made for: the grip at the origin, the business
// end along +Z, the bow upright with its string 0.215 m behind the grip
// and its tips 0.635 m above and below it.
//
// Colours pick materials in the game (src/materials.ts): the two steels are
// metallic there, the rest plain. One draw per colour per model.
export const arms = {
  // Polished blade steel and the darker, duller steel of hilts.
  steel: "#b4b3ae",
  hilt: "#6c6a66",
  leather: "#5b3a24",
  oak: "#6b4a2f",
  // A cudgel of ash, darkened with handling.
  ash: "#8b6b45",
  // Yew: orange-brown heartwood on the belly, pale sapwood on the back.
  heartwood: "#8a4a22",
  sapwood: "#d9c49a",
  // Linen bowstring, its own colour so the game can find and bend it.
  string: "#e6dcc4",
  // The shield: painted boards, an oak back, an iron rim and boss.
  paint: "#8e2a22",
  pale: "#b8862b",
  iron: "#5a5752",
};
const a = arms;
const quarter = Math.PI / 2;
type Shape = Pick<Part, "segments" | "taper" | "facets">;
const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: string,
  pitch = 0,
): Part => ({ at: [x, y, z], size: [w, h, d], colour, pitch });
// A rod along +Z: its length, its width across X and thickness across Y.
// A taper scales the +Z end. Four faceted segments make a blade's lozenge.
const alongZ = (
  z: number,
  length: number,
  width: number,
  thick: number,
  colour: string,
  shape: Shape = {},
): Part => ({
  at: [0, 0, z],
  size: [width, length, thick],
  colour,
  shape: "cylinder",
  pitch: quarter,
  segments: 10,
  ...shape,
});
// A rod along X: length, then its depth across Z and height across Y.
const alongX = (
  x: number,
  z: number,
  length: number,
  deep: number,
  tall: number,
  colour: string,
  segments = 8,
): Part => ({
  at: [x, 0, z],
  size: [deep, length, tall],
  colour,
  shape: "cylinder",
  pitch: quarter,
  yaw: quarter,
  segments,
});
// A disc or dome facing -X (a shield's front): its diameter across Y and
// Z, its depth along X. The taper scales the outer, -X end.
const facing = (
  x: number,
  diameter: number,
  depth: number,
  colour: string,
  shape: Shape = {},
): Part => ({
  at: [x, 0, 0],
  size: [diameter, depth, diameter],
  colour,
  shape: "cylinder",
  pitch: quarter,
  yaw: -quarter,
  segments: 16,
  ...shape,
});
const lozenge = { segments: 4, facets: true };

// An arming sword: a lozenge-section blade with a dark fuller, tapering to
// its point 1.15 m from the grip; a straight cross-guard with knobbed
// quillons; a leather-wrapped grip; a wheel pommel and its peen.
export const sword: Part[] = [
  alongZ(0.495, 0.81, 0.048, 0.011, a.steel, { ...lozenge, taper: 0.75 }),
  alongZ(1.025, 0.25, 0.036, 0.00825, a.steel, { ...lozenge, taper: 0 }),
  // The fuller: a dark groove down each flat, narrowing with the blade.
  box(0, 0, 0.3, 0.012, 0.0114, 0.32, a.hilt),
  box(0, 0, 0.6, 0.01, 0.0098, 0.28, a.hilt),
  alongX(0, 0.078, 0.25, 0.02, 0.022, a.hilt),
  ...[-1, 1].map((s) => alongX(s * 0.128, 0.078, 0.02, 0.03, 0.03, a.hilt)),
  box(0, 0, 0.078, 0.036, 0.026, 0.03, a.hilt),
  // The grip swells a little in the middle, bound with raised turns.
  alongZ(-0.1155, 0.119, 0.028, 0.025, a.leather, { taper: 1.12 }),
  alongZ(0.0035, 0.119, 0.0314, 0.028, a.leather, { taper: 0.88 }),
  ...[-0.15, -0.11, -0.07, -0.03, 0.01].map((z) =>
    alongZ(z, 0.007, 0.0342, 0.0308, a.leather),
  ),
  alongZ(0.058, 0.012, 0.034, 0.03, a.hilt),
  // Wheel pommel, its face in the blade's plane.
  {
    ...box(0, 0, -0.2, 0.058, 0.024, 0.058, a.hilt),
    shape: "cylinder",
    segments: 16,
  },
  {
    ...box(0, 0, -0.2, 0.032, 0.036, 0.032, a.hilt),
    shape: "cylinder",
    segments: 10,
  },
  alongZ(-0.233, 0.014, 0.013, 0.013, a.hilt, { segments: 6, taper: 0.6 }),
];

// A rondel dagger: a stiff, narrow blade to its point 0.465 m out, iron
// discs for guard and pommel, and an oak grip with a leather band.
export const dagger: Part[] = [
  alongZ(0.219, 0.322, 0.026, 0.014, a.steel, { ...lozenge, taper: 0.72 }),
  alongZ(0.4225, 0.085, 0.0187, 0.0101, a.steel, { ...lozenge, taper: 0 }),
  alongZ(0.05, 0.014, 0.072, 0.072, a.hilt, { segments: 16 }),
  alongZ(-0.0775, 0.085, 0.026, 0.026, a.oak, { taper: 1.2 }),
  alongZ(0.004, 0.078, 0.0312, 0.0312, a.oak, { taper: 0.83 }),
  alongZ(-0.035, 0.016, 0.034, 0.034, a.leather),
  ...[0.039, -0.116].map((z) => alongZ(z, 0.008, 0.03, 0.03, a.hilt)),
  alongZ(-0.131, 0.014, 0.058, 0.058, a.hilt, { segments: 16 }),
  alongZ(-0.145, 0.014, 0.022, 0.022, a.hilt, { taper: 0.6 }),
];

// The watch's baton: a turned ash cudgel, 0.62 m, thicker towards the
// striking end, shod with two iron bands, its grip wound with leather
// between a small stop and a knob.
export const baton: Part[] = [
  alongZ(0.27, 0.4, 0.031, 0.031, a.ash, { taper: 1.26 }),
  alongZ(0.482, 0.024, 0.039, 0.039, a.ash, { taper: 0.72 }),
  ...[0.4, 0.452].map((z) => alongZ(z, 0.018, 0.042, 0.042, a.iron)),
  alongZ(0.066, 0.012, 0.04, 0.04, a.ash),
  alongZ(0, 0.13, 0.031, 0.031, a.leather),
  ...[-0.045, -0.015, 0.015, 0.045].map((z) =>
    alongZ(z, 0.007, 0.0335, 0.0335, a.leather),
  ),
  alongZ(-0.077, 0.026, 0.04, 0.04, a.ash, { taper: 1.05 }),
  alongZ(-0.094, 0.01, 0.028, 0.028, a.ash, { taper: 1.4 }),
];

// A yew longbow, braced: the limbs bend back from the handle in one arc to
// tips 0.635 m out and 0.215 m behind the grip, where the string runs.
const tip = 0.635,
  back = -0.215,
  handle = 0.075,
  pieces = 6;
const widthAt = (u: number) => 0.03 - 0.017 * u;
const zAt = (u: number) => back * u ** 1.7;
// A tapered round between two points in the YZ plane, lower end first.
function between(
  lo: [number, number],
  hi: [number, number],
  wLo: number,
  wHi: number,
  deep: number,
  colour: string,
  out = 0,
): Part {
  const dy = hi[0] - lo[0],
    dz = hi[1] - lo[1],
    pitch = Math.atan2(dz, dy);
  // Shifted towards the back (+Z), square to the limb.
  const ny = -Math.sin(pitch) * out,
    nz = Math.cos(pitch) * out;
  return {
    at: [0, (lo[0] + hi[0]) / 2 + ny, (lo[1] + hi[1]) / 2 + nz],
    size: [wLo, Math.hypot(dy, dz) + 0.004, wLo * deep],
    colour,
    shape: "cylinder",
    segments: 8,
    taper: wHi / wLo,
    pitch,
  };
}
function limb(sign: 1 | -1) {
  const parts: Part[] = [];
  for (let i = 0; i < pieces; i++) {
    const u0 = i / pieces,
      u1 = (i + 1) / pieces;
    const p0: [number, number] = [
        sign * (handle + u0 * (tip - handle)),
        zAt(u0),
      ],
      p1: [number, number] = [sign * (handle + u1 * (tip - handle)), zAt(u1)];
    const [lo, hi, wLo, wHi] =
      sign > 0
        ? [p0, p1, widthAt(u0), widthAt(u1)]
        : [p1, p0, widthAt(u1), widthAt(u0)];
    const w = Math.max(wLo, wHi);
    parts.push(
      between(lo, hi, wLo, wHi, 1.12, a.heartwood),
      between(lo, hi, wLo * 0.94, wHi * 0.94, 0.5, a.sapwood, w * 0.34),
    );
  }
  // A horn nock at the tip, along the limb's last bend.
  const end = zAt(1),
    before = zAt((pieces - 1) / pieces),
    run = (tip - handle) / pieces,
    pitch = Math.atan2(sign * (end - before), run);
  const length = 0.036,
    narrow = 0.45;
  const centre: Vec3 = [
    0,
    sign * tip + sign * Math.cos(pitch) * length * 0.3,
    end + Math.sin(pitch) * length * 0.3 * sign,
  ];
  const w = widthAt(1) * 1.05;
  parts.push({
    at: centre,
    size:
      sign > 0 ? [w, length, w * 1.1] : [w * narrow, length, w * narrow * 1.1],
    colour: a.sapwood,
    shape: "cylinder",
    segments: 8,
    taper: sign > 0 ? narrow : 1 / narrow,
    pitch,
  });
  return parts;
}
export const bow: Part[] = [
  // The handle, heartwood with its sapwood back, under a leather grip.
  {
    ...box(0, 0, 0, 0.032, handle * 2 + 0.01, 0.038, a.heartwood),
    shape: "cylinder",
    segments: 10,
  },
  {
    ...box(0, 0, 0.011, 0.03, handle * 2 + 0.01, 0.018, a.sapwood),
    shape: "cylinder",
    segments: 10,
  },
  {
    ...box(0, 0, 0.002, 0.038, 0.12, 0.044, a.leather),
    shape: "cylinder",
    segments: 10,
  },
  ...[-1, 1].map((s): Part => ({
    ...box(0, s * 0.062, 0.002, 0.041, 0.009, 0.047, a.leather),
    shape: "cylinder",
    segments: 10,
  })),
  ...limb(1),
  ...limb(-1),
  // The string, served where the arrow nocks.
  box(0, 0, back, 0.006, tip * 2, 0.006, a.string),
  box(0, 0, back, 0.009, 0.12, 0.009, a.string),
];

// A round shield of painted boards: the face towards -X, a pale stripe
// down it, an oak back, an iron rim and a domed iron boss.
const radius = 0.25,
  rim = 20;
export const shield: Part[] = [
  facing(0.006, radius * 2 - 0.012, 0.014, a.oak),
  facing(-0.004, radius * 2 - 0.01, 0.01, a.paint),
  box(-0.009, 0, 0, 0.003, radius * 2 - 0.03, 0.11, a.pale),
  ...Array.from({ length: rim }, (_, i): Part => {
    const turn = (2 * Math.PI * i) / rim;
    return box(
      0,
      Math.cos(turn) * (radius - 0.007),
      Math.sin(turn) * (radius - 0.007),
      0.03,
      0.016,
      ((2 * Math.PI * radius) / rim) * 1.08,
      a.iron,
      turn,
    );
  }),
  facing(-0.0125, 0.15, 0.008, a.iron),
  facing(-0.038, 0.11, 0.044, a.iron, { taper: 0.5 }),
  facing(-0.063, 0.045, 0.01, a.iron, { taper: 0.6 }),
];
