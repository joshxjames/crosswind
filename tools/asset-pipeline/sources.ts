import type { Part, Source, Vec3 } from "./model.ts";

// Every model the pipeline builds. Add an entry here, then run
// `npm run assets`.
const ink = "#192e40",
  steel = "#c0e1eb",
  gold = "#ffac37",
  red = "#c8402f",
  wood = "#b9834d",
  plank = "#8f6238",
  cellGold = "#ffcf70",
  dark = "#475f74";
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
export const sources: Source[] = [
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
    id: "weapon.pistol",
    category: "weapons",
    description: "Pistol. Origin at the grip, barrel along +Z.",
    sockets: { ...grip, muzzle: [0, 0, 0.345] },
    parts: [
      part(0, 0, 0.13, 0.12, 0.14, 0.43, ink),
      part(0, -0.1, 0, 0.1, 0.25, 0.11, gold),
      part(0, 0.085, 0.3, 0.03, 0.03, 0.04, steel),
    ],
  },
  {
    id: "weapon.rifle",
    category: "weapons",
    description: "Rifle. Origin at the trigger grip, barrel along +Z.",
    sockets: { ...grip, muzzle: [0, 0, 0.895], support: [0, -0.03, 0.3] },
    parts: [
      part(0, 0, 0.2, 0.14, 0.18, 0.71, ink),
      part(0, 0, 0.7, 0.07, 0.075, 0.39, steel),
      part(0, -0.13, 0.16, 0.115, 0.3, 0.14, gold),
      part(0, 0, -0.26, 0.11, 0.15, 0.24, ink),
      part(0, 0.12, 0.2, 0.04, 0.06, 0.2, steel),
    ],
  },
  {
    id: "prop.barrel",
    category: "props",
    description: "Explosive barrel. Origin at the centre of its base.",
    collision: [0.8, 1.1, 0.8],
    parts: [
      part(0, 0.55, 0, 0.72, 1.02, 0.72, red),
      part(0, 0.3, 0, 0.8, 0.1, 0.8, gold),
      part(0, 0.8, 0, 0.8, 0.1, 0.8, gold),
      part(0, 0.02, 0, 0.76, 0.04, 0.76, ink),
      part(0, 1.08, 0, 0.76, 0.04, 0.76, ink),
      part(0.2, 1.09, 0.2, 0.12, 0.02, 0.12, steel),
    ],
  },
  {
    id: "prop.crate",
    category: "props",
    description: "Pushable wooden crate. Origin at the centre of its base.",
    collision: [1.2, 1.2, 1.2],
    traversal: ["pushable", "mantle"],
    parts: [part(0, 0.6, 0, 1.1, 1.1, 1.1, wood), ...frame(1.2, 0.1, plank)],
  },
  {
    id: "prop.cell",
    category: "props",
    description:
      "Power cell that can be carried. Origin at the centre of its base.",
    collision: [0.4, 0.5, 0.4],
    traversal: ["carry"],
    parts: [
      part(0, 0.25, 0, 0.32, 0.4, 0.32, cellGold),
      part(0, 0.025, 0, 0.4, 0.05, 0.4, dark),
      part(0, 0.475, 0, 0.4, 0.05, 0.4, dark),
      part(0, 0.25, 0, 0.34, 0.06, 0.34, steel),
    ],
  },
];
