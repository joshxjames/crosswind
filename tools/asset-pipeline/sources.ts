import { bounds, type Part, type Source, type Vec3 } from "./model.ts";
import { bow, dagger, shield, sword } from "./weapons.ts";

// Every model the pipeline builds. Add an entry here, then run
// `npm run assets`.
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
const grip: { [name: string]: Vec3 } = { grip: [0, 0, 0] };
const listed: Source[] = [
  {
    id: "weapon.sword",
    category: "weapons",
    description:
      "Arming sword: a fullered steel blade, cross-guard, leather-wrapped grip and wheel pommel. Origin at the grip, blade along +Z.",
    sockets: grip,
    parts: sword,
  },
  {
    id: "weapon.dagger",
    category: "weapons",
    description:
      "Rondel dagger: a stiff steel blade between iron discs, on an oak grip. Origin at the grip, blade along +Z.",
    sockets: grip,
    parts: dagger,
  },
  {
    id: "weapon.bow",
    category: "weapons",
    description:
      "Yew longbow held upright, braced, with a leather grip, horn nocks and a linen string. Origin at the grip, arrow along +Z.",
    sockets: grip,
    parts: bow,
  },
  {
    id: "prop.shield",
    category: "props",
    description:
      "Round shield of painted boards with an iron rim and boss, its face towards -X. Origin at its centre.",
    parts: shield,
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
];
// Town dressing stands centred over its origin on the ground, so its
// footprint is its dimensions. Sockets move with the parts.
export const dressingIds = [
  "prop.hay",
  "prop.well",
  "prop.brazier",
  "prop.bannerpole",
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
