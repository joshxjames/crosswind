import { bounds, type Part, type Source, type Vec3 } from "./model.ts";

// Every model the pipeline builds. Add an entry here, then run
// `npm run assets`.
const ink = "#192e40",
  steel = "#c0e1eb",
  gold = "#ffac37";
// The medieval prop palette. Materials are matched to these by value, so
// each name is one material: woods, metals, fibres, stone and cloth.
export const palette = {
  oak: "#6b4a2f",
  oakDark: "#4a3423",
  timber: "#8a6440",
  plankWorn: "#7a5f45",
  bark: "#5b4330",
  endGrain: "#b48a5a",
  shingle: "#5b4636",
  iron: "#3d3b38",
  ironWorn: "#5a5752",
  brass: "#b08d3c",
  rust: "#7a4a2a",
  straw: "#b99d5c",
  hay: "#a68d52",
  rope: "#a88a5c",
  burlap: "#a68a5e",
  linen: "#d8ccb0",
  leather: "#5b3a24",
  wicker: "#9c7a45",
  stone: "#8b857a",
  stoneDark: "#6e6a62",
  charcoal: "#2a2725",
  ember: "#8a2f12",
  wellDark: "#151c1f",
  sulfur: "#c9b23a",
  madder: "#8e2a22",
  woad: "#2c4a73",
  ochre: "#b8862b",
  apple: "#9b2f24",
  cabbage: "#6f8a3a",
  bread: "#c28a4b",
  // The relic's glass: the carried cell keeps its gold.
  relic: "#ffcf70",
  lanternGlass: "#e9b25a",
};
const c = palette;
const part = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: string,
  pitch = 0,
): Part => ({ at: [x, y, z], size: [w, h, d], colour, pitch });
const quarter = Math.PI / 2;
type Shape = Pick<Part, "segments" | "taper" | "pitch" | "yaw">;
// An upright cylinder, centred at (x, y, z).
const cyl = (
  x: number,
  y: number,
  z: number,
  dx: number,
  h: number,
  dz: number,
  colour: string,
  shape: Shape = {},
): Part => ({
  at: [x, y, z],
  size: [dx, h, dz],
  colour,
  shape: "cylinder",
  ...shape,
});
// A round bar lying along X or along Z: length, then the diameter.
const alongX = (
  x: number,
  y: number,
  z: number,
  length: number,
  d: number,
  colour: string,
  shape: Shape = {},
  tall = d,
) =>
  cyl(x, y, z, d, length, tall, colour, {
    pitch: quarter,
    yaw: quarter,
    ...shape,
  });
const alongZ = (
  x: number,
  y: number,
  z: number,
  length: number,
  d: number,
  colour: string,
  shape: Shape = {},
  tall = d,
) => cyl(x, y, z, d, length, tall, colour, { pitch: quarter, ...shape });
// A plank or bar sloping in the XY plane by `angle`, falling towards +X.
const slant = (
  x: number,
  y: number,
  z: number,
  length: number,
  thick: number,
  deep: number,
  angle: number,
  colour: string,
): Part => ({
  at: [x, y, z],
  size: [deep, thick, length],
  colour,
  pitch: angle,
  yaw: quarter,
});
// Recentre a model over the origin, standing on the ground.
const grounded = (parts: Part[]) => {
  const b = bounds(parts);
  const dx = (b.min[0] + b.max[0]) / 2,
    dz = (b.min[2] + b.max[2]) / 2,
    dy = b.min[1];
  return parts.map((p) => ({
    ...p,
    at: [p.at[0] - dx, p.at[1] - dy, p.at[2] - dz] as Vec3,
  }));
};
// A cask with a bulging belly and iron hoops.
const cask = (d: number, h: number, wood: string, band = c.iron) => {
  const belly = d * 0.965,
    end = d * 0.9;
  return [
    cyl(0, h / 4, 0, end, h / 2, end, wood, { taper: belly / end }),
    cyl(0, (3 * h) / 4, 0, belly, h / 2, belly, wood, { taper: end / belly }),
    cyl(0, h * 0.1, 0, end * 1.04, h * 0.05, end * 1.04, band),
    cyl(0, h * 0.9, 0, end * 1.04, h * 0.05, end * 1.04, band),
    cyl(0, h * 0.38, 0, d, h * 0.045, d, band),
    cyl(0, h * 0.62, 0, d, h * 0.045, d, band),
    cyl(0, h - 0.0125, 0, end * 0.88, 0.025, end * 0.88, c.oakDark),
  ];
};
const grip: { [name: string]: Vec3 } = { grip: [0, 0, 0] };
// Twelve beams along the edges of a box that rests on the ground.
const frame = (size: number, beam: number, colour: string) => {
  const e = size / 2 - beam / 2,
    out: Part[] = [];
  for (const a of [-e, e])
    for (const b of [-e, e])
      out.push(
        part(a, size / 2, b, beam, size, beam, colour),
        part(0, size / 2 + a, b, size, beam, beam, colour),
        part(b, size / 2 + a, 0, beam, beam, size, colour),
      );
  return out;
};
const listed: Source[] = [
  {
    id: "weapon.sword",
    category: "weapons",
    description: "One-handed sword. Origin at the grip, blade along +Z.",
    sockets: grip,
    parts: [
      part(0, 0, 0.59, 0.08, 0.095, 1.12, steel),
      part(0, 0, 0.08, 0.32, 0.07, 0.065, gold),
      part(0, 0, -0.08, 0.06, 0.07, 0.25, ink),
    ],
  },
  {
    id: "weapon.dagger",
    category: "weapons",
    description: "Dagger. Origin at the grip, blade along +Z.",
    sockets: grip,
    parts: [
      part(0, 0, 0.25, 0.07, 0.11, 0.43, steel),
      part(0, 0, 0.05, 0.18, 0.06, 0.055, gold),
      part(0, 0, -0.06, 0.05, 0.06, 0.16, ink),
    ],
  },
  {
    id: "weapon.bow",
    category: "weapons",
    description:
      "Recurve bow held upright. Origin at the grip, arrow along +Z.",
    sockets: grip,
    parts: [
      part(0, 0, 0, 0.06, 0.65, 0.07, gold),
      part(0, -0.46, -0.1, 0.06, 0.41, 0.06, gold, 0.59),
      part(0, 0.46, -0.1, 0.06, 0.41, 0.06, gold, -0.59),
      part(0, 0, -0.215, 0.014, 1.27, 0.014, steel),
    ],
  },
  {
    id: "prop.barrel",
    category: "props",
    description:
      "Black powder keg: an oak cask with iron hoops and a madder-red warning band. Origin at the centre of its base.",
    collision: [0.8, 1.1, 0.8],
    parts: [
      ...cask(0.8, 1.1, c.oak),
      cyl(0, 0.55, 0, 0.79, 0.15, 0.79, c.madder),
      cyl(0.17, 1.09, 0.1, 0.09, 0.02, 0.09, c.charcoal, { segments: 8 }),
    ],
  },
  {
    id: "prop.crate",
    category: "props",
    description:
      "Pushable crate: timber boards in an oak frame with diagonal braces and iron corners. Origin at the centre of its base.",
    collision: [1.2, 1.2, 1.2],
    traversal: ["pushable", "mantle"],
    parts: [
      part(0, 0.6, 0, 1.1, 1.1, 1.1, c.timber),
      ...frame(1.2, 0.1, c.oak),
      ...[-1, 1].flatMap((s) => [
        part(s * 0.565, 0.6, 0, 0.05, 0.09, 1.3, c.oak, Math.PI / 4),
        {
          ...part(0, 0.6, s * 0.565, 0.05, 0.09, 1.3, c.oak, Math.PI / 4),
          yaw: quarter,
        },
      ]),
      ...[0.3, 0.9].map((y) => part(0, y, 0, 1.112, 0.014, 1.112, c.oakDark)),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].flatMap((z) =>
          [0.07, 1.13].map((y) =>
            part(x * 0.53, y, z * 0.53, 0.14, 0.14, 0.14, c.iron),
          ),
        ),
      ),
    ],
  },
  {
    id: "prop.cell",
    category: "props",
    description:
      "The carried relic: a brass and iron reliquary lantern with a glowing amber heart. Origin at the centre of its base.",
    collision: [0.4, 0.5, 0.4],
    traversal: ["carry"],
    sockets: { glow: [0, 0.25, 0] },
    parts: [
      part(0, 0.25, 0, 0.3, 0.36, 0.3, c.relic),
      part(0, 0.03, 0, 0.4, 0.06, 0.4, c.iron),
      part(0, 0.075, 0, 0.34, 0.03, 0.34, c.brass),
      part(0, 0.425, 0, 0.34, 0.03, 0.34, c.brass),
      part(0, 0.47, 0, 0.4, 0.06, 0.4, c.iron),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((z) =>
          part(x * 0.17, 0.25, z * 0.17, 0.05, 0.38, 0.05, c.brass),
        ),
      ),
      part(0, 0.25, 0, 0.312, 0.035, 0.312, c.iron),
    ],
  },
  {
    id: "prop.dummy",
    category: "props",
    description:
      "Training dummy: a straw-stuffed sack body on an oak post and crossbar, with a sackcloth head under an iron kettle helm and a painted mark. Origin at the centre of its base.",
    collision: [1.08, 2, 0.72],
    parts: [
      part(0, 0.05, 0, 0.9, 0.1, 0.18, c.oak),
      part(0, 0.05, 0, 0.18, 0.1, 0.72, c.oak),
      part(0, 0.6, 0, 0.11, 1.1, 0.11, c.timber),
      cyl(0, 1.05, 0, 0.6, 0.78, 0.48, c.straw, { segments: 10, taper: 1.1 }),
      cyl(0, 0.75, 0, 0.62, 0.05, 0.5, c.rope, { segments: 10 }),
      cyl(0, 1.3, 0, 0.67, 0.05, 0.54, c.rope, { segments: 10 }),
      part(0, 1.48, 0, 1.08, 0.1, 0.1, c.oak),
      cyl(0, 1.08, -0.255, 0.32, 0.02, 0.32, c.madder, {
        pitch: quarter,
        segments: 10,
      }),
      cyl(0, 1.08, -0.27, 0.14, 0.02, 0.14, c.linen, {
        pitch: quarter,
        segments: 10,
      }),
      cyl(0, 1.7, 0, 0.32, 0.34, 0.3, c.burlap, { segments: 10, taper: 0.85 }),
      cyl(0, 1.86, 0, 0.44, 0.04, 0.44, c.iron, { segments: 10 }),
      cyl(0, 1.92, 0, 0.3, 0.1, 0.3, c.ironWorn, { segments: 10, taper: 0.7 }),
      part(0, 1.985, 0, 0.06, 0.03, 0.06, c.iron),
    ],
  },
  {
    id: "prop.butt",
    category: "props",
    description:
      "Archery butt: two bound straw bales on a pallet in an oak frame, the target face painted in linen, madder and ochre rings. Origin at the centre of its base.",
    collision: [1.45, 1.44, 1.45],
    parts: [
      part(0, 0.06, 0, 1.45, 0.12, 1.45, c.oak),
      part(0, 0.42, 0, 1.36, 0.6, 1.36, c.hay),
      part(0, 1.03, 0.05, 1.3, 0.62, 1.2, c.straw),
      ...[-0.38, 0.38].flatMap((x) => [
        part(x, 0.42, 0, 0.04, 0.61, 1.37, c.rope),
        part(x, 1.03, 0.05, 0.04, 0.63, 1.21, c.rope),
      ]),
      ...[
        [0.84, c.linen],
        [0.6, c.madder],
        [0.36, c.linen],
        [0.14, c.ochre],
      ].map(([d, colour], i) =>
        cyl(
          0,
          0.98,
          -0.556 - i * 0.008,
          d as number,
          0.012,
          d as number,
          colour as string,
          {
            pitch: quarter,
            segments: 16,
          },
        ),
      ),
      ...[-1, 1].map((s) =>
        part(s * 0.68, 0.72, 0.62, 0.09, 1.44, 0.09, c.oak),
      ),
      part(0, 1.39, 0.62, 1.45, 0.1, 0.09, c.oak),
    ],
  },
  {
    id: "prop.lift",
    category: "props",
    description:
      "Wooden lift: timber deck boards on oak bearers with an iron rim and corner rings. Origin at the centre of its base.",
    collision: [3, 0.24, 3],
    parts: [
      ...Array.from({ length: 7 }, (_, i) =>
        part(
          0,
          0.19,
          -1.29 + i * 0.43,
          2.88,
          0.1,
          0.4,
          i % 2 ? c.timber : c.plankWorn,
        ),
      ),
      ...[-1.1, 0, 1.1].map((x) => part(x, 0.07, 0, 0.16, 0.14, 2.9, c.oak)),
      ...[-1, 1].flatMap((s) => [
        part(0, 0.12, s * 1.47, 3, 0.24, 0.06, c.iron),
        part(s * 1.47, 0.12, 0, 0.06, 0.24, 2.88, c.iron),
      ]),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((z) =>
          part(x * 1.32, 0.23, z * 1.32, 0.16, 0.02, 0.16, c.ironWorn),
        ),
      ),
    ],
  },
  {
    id: "prop.raft",
    category: "props",
    description:
      "Ferry raft: eight lashed logs with rope bindings. Origin at the centre of its base.",
    collision: [2.4, 0.3, 2.4],
    parts: [
      ...Array.from({ length: 8 }, (_, i) =>
        alongZ(
          -1.05 + i * 0.3,
          0.15,
          0,
          2.4 - (i % 2) * 0.12,
          0.3,
          i % 3 ? c.bark : c.oak,
          {
            segments: 8,
          },
        ),
      ),
      ...[-0.8, 0.8].map((z) =>
        alongX(0, 0.15, z, 2.38, 0.31, c.rope, { segments: 8 }, 0.3),
      ),
    ],
  },
  {
    id: "prop.portcullis",
    category: "props",
    description:
      "Vault portcullis: an iron grille hung from an oak beam, its bars pointed at the foot. Origin at the centre of its base.",
    collision: [0.3, 3, 2],
    parts: [
      part(0, 2.85, 0, 0.3, 0.3, 2, c.oak),
      ...Array.from({ length: 7 }, (_, i) =>
        part(0, 1.4, -0.84 + i * 0.28, 0.09, 2.8, 0.09, c.iron),
      ),
      ...[0.45, 1.15, 1.85, 2.45].map((y) =>
        part(0, y, 0, 0.14, 0.08, 1.9, c.ironWorn),
      ),
      part(0, 1.5, -0.97, 0.16, 3, 0.06, c.iron),
      part(0, 1.5, 0.97, 0.16, 3, 0.06, c.iron),
    ],
  },
  {
    id: "prop.chest",
    category: "props",
    description:
      "Iron straps and corner brackets that bind a chest or pallet base of 1.18 by 0.86 m. Origin at the centre of the base's foot.",
    parts: [
      ...[-0.4, 0.4].map((x) => part(x, 0.18, 0, 0.07, 0.36, 0.875, c.iron)),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((z) =>
          part(x * 0.585, 0.18, z * 0.425, 0.03, 0.36, 0.03, c.ironWorn),
        ),
      ),
    ],
  },
  {
    id: "prop.chestlid",
    category: "props",
    description:
      "Domed oak chest lid with iron bands, a brass lock plate and hasp. Origin at the centre of the seam.",
    parts: [
      part(0, 0.06, 0, 1.2, 0.12, 0.9, c.oak),
      alongX(0, 0.12, 0, 1.18, 0.88, c.oak, {}, 0.32),
      ...[-0.4, 0, 0.4].map((x) =>
        alongX(x, 0.12, 0, 0.07, 0.9, c.iron, {}, 0.34),
      ),
      part(0, 0.005, 0, 1.22, 0.03, 0.92, c.iron),
      part(0, 0.06, -0.455, 0.16, 0.16, 0.02, c.brass),
      part(0, -0.04, -0.442, 0.06, 0.12, 0.02, c.iron),
    ],
  },
  {
    id: "prop.logs",
    category: "props",
    description:
      "One layer of a timber pile: four barked logs. Origin at the centre of its base.",
    parts: grounded(
      [-0.27, -0.09, 0.09, 0.27].flatMap((z, i) => [
        alongX(
          0,
          0.085,
          z,
          0.98 + (i % 2) * 0.05,
          0.17,
          i % 2 ? c.bark : c.oak,
          { segments: 8 },
        ),
        alongX(0, 0.085, z, 1.0 + (i % 2) * 0.05, 0.13, c.endGrain, {
          segments: 8,
        }),
      ]),
    ),
  },
  {
    id: "prop.stones",
    category: "props",
    description:
      "One layer of a stone pile: rough dressed blocks. Origin at the centre of its base.",
    parts: grounded([
      { ...part(-0.33, 0.08, -0.17, 0.32, 0.16, 0.34, c.stone), yaw: 0.06 },
      {
        ...part(0.02, 0.075, -0.18, 0.34, 0.15, 0.32, c.stoneDark),
        yaw: -0.05,
      },
      { ...part(0.35, 0.08, -0.16, 0.3, 0.16, 0.36, c.stone), yaw: 0.1 },
      { ...part(-0.3, 0.08, 0.18, 0.38, 0.16, 0.3, c.stoneDark), yaw: -0.08 },
      { ...part(0.08, 0.07, 0.17, 0.3, 0.14, 0.34, c.stone), yaw: 0.04 },
      { ...part(0.38, 0.075, 0.18, 0.26, 0.15, 0.3, c.stoneDark), yaw: -0.12 },
    ]),
  },
  {
    id: "prop.ingots",
    category: "props",
    description:
      "One layer of scrap: iron bars, rusted plate and a broken hoop. Origin at the centre of its base.",
    parts: grounded([
      ...[-0.36, -0.18, 0, 0.18].flatMap((x) => [
        part(x, 0.035, -0.12, 0.15, 0.07, 0.42, c.iron),
        part(x, 0.085, -0.12, 0.11, 0.03, 0.36, c.ironWorn),
      ]),
      {
        ...part(0.12, 0.05, 0.2, 0.62, 0.03, 0.3, c.rust),
        pitch: 0.12,
        yaw: 0.2,
      },
      { ...part(-0.3, 0.06, 0.22, 0.34, 0.04, 0.26, c.rust), yaw: -0.4 },
      cyl(0.4, 0.06, 0.05, 0.3, 0.05, 0.3, c.ironWorn, { segments: 8 }),
    ]),
  },
  {
    id: "prop.sacks",
    category: "props",
    description:
      "One layer of saltpetre: two tied linen sacks lying side by side. Origin at the centre of its base.",
    parts: grounded(
      [-0.26, 0.26].flatMap((x) => [
        alongX(
          x,
          0.085,
          0,
          0.48,
          0.7,
          c.linen,
          { segments: 10, taper: 0.8 },
          0.17,
        ),
        alongX(x + 0.27, 0.085, 0, 0.06, 0.24, c.rope, { segments: 8 }, 0.1),
        part(x - 0.05, 0.172, 0, 0.16, 0.004, 0.16, c.ochre),
      ]),
    ),
  },
  {
    id: "prop.ore",
    category: "props",
    description:
      "One layer of sulfur: yellow ore heaped on an oak tray. Origin at the centre of its base.",
    parts: grounded([
      part(0, 0.025, 0, 1.0, 0.05, 0.7, c.oak),
      ...[-1, 1].map((s) =>
        part(0, 0.07, s * 0.33, 1.0, 0.05, 0.04, c.oakDark),
      ),
      cyl(-0.26, 0.11, -0.02, 0.44, 0.12, 0.5, c.sulfur, {
        segments: 7,
        taper: 0.35,
      }),
      cyl(0.22, 0.1, 0.04, 0.48, 0.1, 0.46, c.sulfur, {
        segments: 7,
        taper: 0.4,
      }),
      { ...part(0.02, 0.1, -0.2, 0.12, 0.08, 0.1, c.sulfur), yaw: 0.6 },
      { ...part(-0.05, 0.1, 0.22, 0.1, 0.07, 0.12, c.sulfur), yaw: -0.3 },
    ]),
  },
  {
    id: "prop.cask",
    category: "props",
    description:
      "Small oak cask for town dressing. Origin at the centre of its base.",
    parts: cask(0.56, 0.8, c.oak),
  },
  {
    id: "prop.sack",
    category: "props",
    description:
      "Upright burlap sack tied at the neck. Origin at the centre of its base.",
    parts: [
      cyl(0, 0.24, 0, 0.46, 0.48, 0.4, c.burlap, { segments: 10, taper: 0.82 }),
      cyl(0, 0.52, 0, 0.26, 0.08, 0.22, c.burlap, { segments: 10, taper: 0.7 }),
      cyl(0, 0.5, 0, 0.24, 0.03, 0.21, c.rope, { segments: 10 }),
      cyl(0, 0.59, 0, 0.14, 0.06, 0.12, c.burlap, { segments: 8, taper: 1.4 }),
    ],
  },
  {
    id: "prop.hay",
    category: "props",
    description:
      "Hay bale bound with two twines. Origin at the centre of its base.",
    parts: [
      part(0, 0.25, 0, 1.0, 0.5, 0.55, c.straw),
      ...[-0.27, 0.27].map((x) => part(x, 0.25, 0, 0.03, 0.505, 0.555, c.rope)),
      part(0.08, 0.505, 0.02, 0.6, 0.01, 0.38, c.hay),
    ],
  },
  {
    id: "prop.cratestack",
    category: "props",
    description:
      "Two banded crates with a third on top. Back to +Z. Origin at the centre of its base.",
    parts: grounded(
      (
        [
          [-0.37, 0.35, 0, 0.7, 0],
          [0.37, 0.35, 0.02, 0.7, 0.06],
          [-0.02, 1.03, 0.04, 0.66, -0.1],
        ] as const
      ).flatMap(([x, y, z, s, yaw]) =>
        [
          part(x, y, z, s, s, s, c.timber),
          part(x, y - s * 0.36, z, s + 0.02, 0.06, s + 0.02, c.iron),
          part(x, y + s * 0.36, z, s + 0.02, 0.06, s + 0.02, c.iron),
          part(x, y, z, s + 0.012, s * 0.04, s + 0.012, c.oakDark),
        ].map((p) => ({ ...p, yaw })),
      ),
    ),
  },
  {
    id: "prop.cart",
    category: "props",
    description:
      "Two-wheeled handcart loaded with sacks, its shafts resting on the ground. Long along X. Origin at the centre of its base.",
    parts: grounded([
      part(-0.1, 0.72, 0, 1.8, 0.08, 1.1, c.timber),
      ...[-1, 1].map((s) => part(-0.1, 0.9, s * 0.53, 1.8, 0.28, 0.05, c.oak)),
      part(-0.98, 0.9, 0, 0.05, 0.28, 1.1, c.oak),
      ...[-1, 1].flatMap((s) => [
        alongZ(0.15, 0.45, s * 0.64, 0.07, 0.9, c.oak, { segments: 14 }),
        alongZ(0.15, 0.45, s * 0.64, 0.09, 0.84, c.oakDark, { segments: 14 }),
        alongZ(0.15, 0.45, s * 0.64, 0.16, 0.18, c.iron, { segments: 8 }),
        ...[0, 1, 2, 3].map((k) => ({
          ...slant(
            0.15,
            0.45,
            s * 0.64,
            0.8,
            0.05,
            0.04,
            (k * Math.PI) / 4,
            c.timber,
          ),
        })),
        slant(1.2, 0.43, s * 0.42, 1.32, 0.07, 0.07, 0.43, c.oak),
        part(-0.85, 0.34, s * 0.45, 0.06, 0.68, 0.06, c.oak),
      ]),
      alongZ(0.15, 0.45, 0, 1.2, 0.07, c.iron, { segments: 8 }),
      cyl(-0.45, 0.98, 0.15, 0.42, 0.45, 0.38, c.burlap, {
        segments: 10,
        taper: 0.8,
      }),
      cyl(0.08, 0.98, -0.12, 0.4, 0.42, 0.36, c.linen, {
        segments: 10,
        taper: 0.8,
      }),
      alongX(
        -0.4,
        0.86,
        -0.25,
        0.5,
        0.4,
        c.burlap,
        { segments: 10, taper: 0.8 },
        0.2,
      ),
    ]),
  },
  {
    id: "prop.well",
    category: "props",
    description:
      "Stone well with an oak winding frame, a shingled roof and a bucket. Origin at the centre of its base.",
    parts: grounded([
      cyl(0, 0.4, 0, 1.6, 0.8, 1.6, c.stone, { segments: 16 }),
      cyl(0, 0.2, 0, 1.64, 0.12, 1.64, c.stoneDark, { segments: 16 }),
      cyl(0, 0.84, 0, 1.7, 0.08, 1.7, c.stoneDark, { segments: 16 }),
      cyl(0, 0.883, 0, 1.24, 0.006, 1.24, c.wellDark, { segments: 16 }),
      ...[-1, 1].map((s) => part(s * 0.92, 1.2, 0, 0.12, 2.4, 0.12, c.oak)),
      alongX(0, 1.85, 0, 1.96, 0.1, c.timber, { segments: 8 }),
      part(1.03, 1.75, 0, 0.04, 0.24, 0.04, c.iron),
      part(1.06, 1.63, -0.08, 0.04, 0.04, 0.2, c.iron),
      ...[-1, 1].map((s) => ({
        ...part(0, 2.43, s * 0.42, 2.2, 0.06, 1.0, c.shingle),
        pitch: s * 0.55,
      })),
      alongX(0, 2.66, 0, 2.3, 0.1, c.oak, { segments: 8 }),
      cyl(0.3, 1.3, 0, 0.26, 0.28, 0.26, c.oak, { taper: 1.15, segments: 10 }),
      cyl(0.3, 1.38, 0, 0.31, 0.03, 0.31, c.iron, { segments: 10 }),
      part(0.3, 1.62, 0, 0.015, 0.4, 0.015, c.rope),
    ]),
  },
  {
    id: "prop.fence",
    category: "props",
    description:
      "Two metre run of split-rail fence along X. Origin at the centre of its base.",
    parts: [
      ...[-1, 1].map((s) => part(s * 0.94, 0.5, 0, 0.12, 1.0, 0.12, c.oak)),
      part(0, 0.8, 0, 2.0, 0.08, 0.05, c.timber),
      part(0, 0.42, 0, 2.0, 0.08, 0.05, c.timber),
      slant(0, 0.61, 0.04, 1.9, 0.06, 0.04, 0.2, c.plankWorn),
    ],
  },
  {
    id: "prop.lantern",
    category: "props",
    description:
      "Iron wall lantern on a bracket, glazed in amber. Back to +Z, against a wall. Origin at the centre of its base.",
    sockets: { flame: [0, 0.24, 0] },
    parts: [
      part(0, 0.58, 0.14, 0.03, 0.03, 0.34, c.iron),
      part(0, 0.52, 0.3, 0.1, 0.24, 0.02, c.iron),
      part(0, 0.49, 0, 0.02, 0.08, 0.02, c.iron),
      cyl(0, 0.41, 0, 0.22, 0.08, 0.22, c.iron, { segments: 6, taper: 0.35 }),
      part(0, 0.24, 0, 0.15, 0.22, 0.15, c.lanternGlass),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((z) =>
          part(x * 0.08, 0.24, z * 0.08, 0.02, 0.24, 0.02, c.iron),
        ),
      ),
      part(0, 0.11, 0, 0.2, 0.04, 0.2, c.iron),
      cyl(0, 0.07, 0, 0.08, 0.04, 0.08, c.iron, { segments: 6, taper: 0.3 }),
    ],
  },
  {
    id: "prop.torch",
    category: "props",
    description:
      "Pitch torch in an iron wall sconce, leaning out from the wall. Back to +Z. Origin at the centre of its base.",
    sockets: { flame: [0, 0.69, -0.02] },
    parts: [
      part(0, 0.28, 0.3, 0.1, 0.28, 0.02, c.iron),
      part(0, 0.3, 0.2, 0.03, 0.03, 0.2, c.iron),
      cyl(0, 0.3, 0.1, 0.11, 0.04, 0.11, c.iron, { segments: 8 }),
      cyl(0, 0.35, 0.1, 0.06, 0.55, 0.06, c.oak, { segments: 6, pitch: -0.35 }),
      cyl(0, 0.585, 0.016, 0.1, 0.13, 0.1, c.charcoal, {
        segments: 8,
        pitch: -0.35,
        taper: 1.2,
      }),
    ],
  },
  {
    id: "prop.brazier",
    category: "props",
    description:
      "Iron fire bowl on a tripod, heaped with glowing coals. Origin at the centre of its base.",
    sockets: { flame: [0, 1.14, 0] },
    parts: grounded([
      ...[0, 1, 2].map((k) => {
        const a = (k * 2 * Math.PI) / 3;
        return {
          ...part(
            Math.sin(a) * 0.17,
            0.46,
            Math.cos(a) * 0.17,
            0.05,
            0.96,
            0.05,
            c.iron,
          ),
          pitch: -0.3,
          yaw: a,
        };
      }),
      cyl(0, 0.55, 0, 0.36, 0.03, 0.36, c.ironWorn, { segments: 12 }),
      cyl(0, 0.98, 0, 0.42, 0.22, 0.42, c.iron, { taper: 1.6, segments: 12 }),
      cyl(0, 1.1, 0, 0.7, 0.03, 0.7, c.ironWorn, { segments: 12 }),
      cyl(0, 1.07, 0, 0.6, 0.04, 0.6, c.ember, { segments: 12 }),
      cyl(0, 1.1, 0, 0.36, 0.06, 0.36, c.charcoal, { segments: 7, taper: 0.4 }),
    ]),
  },
  {
    id: "prop.stall",
    category: "props",
    description:
      "Market stall frame and counter with baskets, bread and crates. Back to +Z, against a wall; the cloth awning is drawn separately. Origin at the centre of its base.",
    sockets: { awning: [0, 2.72, 0.92] },
    parts: [
      ...[-1, 1].flatMap((s) => [
        part(s * 1.42, 1.15, -0.86, 0.12, 2.3, 0.12, c.oak),
        part(s * 1.42, 1.35, 0.86, 0.12, 2.7, 0.12, c.oak),
        part(s * 1.42, 2.22, 0, 0.08, 0.08, 1.8, c.oak),
      ]),
      part(0, 2.27, -0.86, 2.96, 0.1, 0.1, c.oak),
      part(0, 2.67, 0.86, 2.96, 0.1, 0.1, c.oak),
      part(0, 0.45, -0.52, 2.7, 0.9, 0.62, c.timber),
      part(0, 0.92, -0.56, 2.9, 0.05, 0.8, c.plankWorn),
      ...[-0.9, 0].flatMap((x, i) => [
        cyl(x, 1.02, -0.58, 0.44, 0.16, 0.44, c.wicker, {
          taper: 1.2,
          segments: 10,
        }),
        cyl(x, 1.1, -0.58, 0.5, 0.04, 0.5, i ? c.cabbage : c.apple, {
          segments: 10,
          taper: 0.7,
        }),
      ]),
      ...[0.72, 0.98].map((x) => ({
        ...alongX(x, 0.99, -0.6, 0.22, 0.12, c.bread, { segments: 8 }, 0.1),
        yaw: quarter + 0.3,
      })),
      part(-0.75, 0.3, 0.5, 0.6, 0.6, 0.6, c.timber),
      part(-0.75, 0.3, 0.5, 0.62, 0.05, 0.62, c.iron),
      cyl(0.6, 0.3, 0.55, 0.5, 0.6, 0.44, c.burlap, {
        segments: 10,
        taper: 0.8,
      }),
    ],
  },
  {
    id: "prop.bannerpole",
    category: "props",
    description:
      "Banner pole on a stone footing with a crossbar and brass finial; the cloth is drawn separately. Origin at the centre of its base.",
    sockets: { banner: [0, 3.93, -0.07] },
    parts: [
      part(0, 0.12, 0, 0.5, 0.24, 0.5, c.stone),
      part(0, 0.27, 0, 0.32, 0.06, 0.32, c.stoneDark),
      cyl(0, 2.2, 0, 0.12, 3.96, 0.12, c.oak, { segments: 8 }),
      alongX(0, 3.96, -0.07, 1.15, 0.06, c.oak, { segments: 6 }),
      cyl(0, 4.27, 0, 0.12, 0.14, 0.12, c.brass, { segments: 8, taper: 0 }),
      cyl(0, 4.19, 0, 0.16, 0.04, 0.16, c.brass, { segments: 8 }),
    ],
  },
  {
    id: "prop.anvil",
    category: "props",
    description:
      "Smith's corner: a work bench with hammer and tongs, an anvil on an oak stump and a quench tub. Back to +Z. Origin at the centre of its base.",
    parts: grounded([
      part(-0.55, 0.86, 0.12, 1.4, 0.08, 0.6, c.timber),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((z) =>
          part(
            -0.55 + x * 0.62,
            0.41,
            0.12 + z * 0.24,
            0.08,
            0.82,
            0.08,
            c.oak,
          ),
        ),
      ),
      part(-0.55, 0.25, 0.12, 1.3, 0.05, 0.5, c.plankWorn),
      part(-0.8, 0.93, 0.05, 0.06, 0.05, 0.36, c.oak),
      part(-0.8, 0.94, -0.15, 0.16, 0.07, 0.07, c.iron),
      { ...part(-0.3, 0.91, 0.15, 0.03, 0.02, 0.45, c.iron), yaw: 0.25 },
      cyl(0.65, 0.29, -0.02, 0.5, 0.58, 0.5, c.oak, { segments: 10 }),
      cyl(0.65, 0.585, -0.02, 0.46, 0.01, 0.46, c.endGrain, { segments: 10 }),
      part(0.65, 0.64, -0.02, 0.36, 0.1, 0.22, c.iron),
      part(0.65, 0.73, -0.02, 0.2, 0.09, 0.13, c.iron),
      part(0.65, 0.83, -0.02, 0.48, 0.12, 0.2, c.ironWorn),
      cyl(1.02, 0.83, -0.02, 0.17, 0.28, 0.12, c.ironWorn, {
        pitch: quarter,
        yaw: quarter,
        taper: 0,
        segments: 8,
      }),
      cyl(-1.55, 0.28, 0.08, 0.56, 0.56, 0.56, c.oak, {
        segments: 12,
        taper: 1.08,
      }),
      cyl(-1.55, 0.5, 0.08, 0.6, 0.04, 0.6, c.iron, { segments: 12 }),
      cyl(-1.55, 0.545, 0.08, 0.54, 0.01, 0.54, c.wellDark, { segments: 12 }),
    ]),
  },
];
// Town dressing stands centred over its origin on the ground, so its
// footprint is its dimensions. Sockets move with the parts.
export const dressingIds = [
  "prop.cask",
  "prop.sack",
  "prop.hay",
  "prop.cratestack",
  "prop.cart",
  "prop.well",
  "prop.fence",
  "prop.lantern",
  "prop.torch",
  "prop.brazier",
  "prop.stall",
  "prop.bannerpole",
  "prop.anvil",
];
function centred(s: Source): Source {
  const b = bounds(s.parts);
  const shift: Vec3 = [
    (b.min[0] + b.max[0]) / 2,
    b.min[1],
    (b.min[2] + b.max[2]) / 2,
  ];
  const move = (v: Vec3): Vec3 => [
    Math.round((v[0] - shift[0]) * 1e6) / 1e6,
    Math.round((v[1] - shift[1]) * 1e6) / 1e6,
    Math.round((v[2] - shift[2]) * 1e6) / 1e6,
  ];
  return {
    ...s,
    parts: s.parts.map((p) => ({ ...p, at: move(p.at) })),
    sockets: s.sockets
      ? Object.fromEntries(
          Object.entries(s.sockets).map(([k, v]) => [k, move(v)]),
        )
      : undefined,
  };
}
export const sources: Source[] = listed.map((s) =>
  dressingIds.includes(s.id) ? centred(s) : s,
);
