import { holds } from "./holds";
import { wallBoxes, wallTrim } from "./riverside";
export type Box = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  colour: string;
  angle: number;
  cross?: boolean;
  built?: boolean;
  feature?: "bar" | "soft" | "beam" | "bot";
};
export const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: string,
  angle = 0,
): Box => ({ x, y, z, w, h, d, colour, angle });
// The most that paint drawn over a top the player stands on (stripes,
// plates, edge bands) may rise above it: enough to keep it from flickering
// with the top, too little to bury the feet.
export const skin = 0.004;
const ice = "#cedae0",
  stone = "#8ca0af",
  dark = "#475f74",
  orange = "#ff672d",
  mint = "#38bba7";
export const solids: Box[] = [
  box(0, -0.5, 0, 256, 1, 256, "#adbdc6"),
  box(-9, 3, 7, 6, 6, 10, stone),
  box(-14, 5, 15, 6, 10, 6, dark),
  box(9, 2, 7, 6, 4, 9, ice),
  box(13, 4, 17, 8, 8, 6, stone),
  box(0, 0.45, 6, 4, 0.9, 3, ice),
  box(0, 0.9, 11, 4, 1.8, 3, stone),
  box(0, 1.35, 16, 4, 2.7, 3, ice),
  box(0, 1.8, 21, 6, 3.6, 3, dark),
  box(-5.6, 3, 7, 0.8, 0.25, 8, orange),
  box(6, 2, 16, 1, 4, 6, orange),
  box(0, 1.6, 28, 6, 0.4, Math.hypot(10, 3.6), ice, Math.atan(0.36)),
  box(-10, 0.18, 23, 7, 0.36, 4, mint),
  box(-5, 1.6, -4, 0.25, 3.2, 0.25, dark),
  box(-10, 1.6, -4, 0.25, 3.2, 0.25, dark),
  box(-7.5, 3.2, -4, 5.3, 0.18, 0.18, orange),
  box(7, 0.5, -5, 4, 1, 0.5, orange),
  box(7, 0.35, -9, 4, 0.7, 0.5, stone),
];
for (let i = 0; i < 16; i++)
  solids.push(
    box(9, (i + 1) / 8, -3.3125 + i * 0.375, 2, (i + 1) / 4, 0.375, stone),
  );
for (const sign of [-1, 1]) {
  solids.push(box(128 * sign, 18, 0, 1, 36, 256, stone));
  if (sign > 0) solids.push(box(0, 18, 128, 256, 36, 1, stone));
  // The south wall is open at the South Gate, the way down to the river
  // (src/riverside.ts): a length either side of it and, over the arch, a
  // panel set back in the wall's thickness, too thin to climb.
  else
    solids.push(
      box(-65.75, 18, -128, 124.5, 36, 1, stone),
      box(65.75, 18, -128, 124.5, 36, 1, stone),
      box(0, 21.3, -128, 7, 29.4, 0.45, stone),
    );
}
// Clearance tunnel and west tower access.
solids.push(box(-4, 1.47, 5, 3, 0.24, 4, orange));
for (const x of [-5.4, -2.6]) solids.push(box(x, 0.68, 5, 0.2, 1.36, 4, dark));
for (let i = 0; i < 40; i++)
  solids.push(
    box(-14, (i + 1) / 8, -3.8 + i * 0.4, 2, (i + 1) / 4, 0.4, stone),
  );
solids[12].feature = "soft";
solids[15].feature = "bar";
solids.push(
  { ...box(0, 5.9, 13.5, 5, 0.12, 0.15, orange), feature: "bar" },
  { ...box(-5.5, 3.48, 21, 5, 0.24, 0.55, orange), feature: "beam" },
  box(-9, 1.8, 21, 2, 3.6, 2, stone),
  { ...box(-10, 0.18, 27, 7, 0.36, 4, mint), feature: "soft" },
  box(7, 0.72, -13, 4, 1.44, 0.55, orange),
  box(7, 0.23, -17, 4, 0.46, 0.42, ice),
);
for (const x of [-2.45, 2.45])
  solids.push(box(x, 2.95, 13.5, 0.12, 5.9, 0.15, dark));
// Twin walls with aligned outer lips for lateral grip transfers.
solids.push(box(17, 2, 5, 3, 4, 3, stone), box(21.6, 2, 5, 3, 4, 3, stone));
export const decor: Box[] = [];
// Bodies of water: a footprint, the surface height and the bed below it.
export type Water = {
  x: number;
  z: number;
  w: number;
  d: number;
  surface: number;
  floor: number;
};
export const waters: Water[] = [];
for (let i = -28; i <= 28; i += 2) {
  decor.push(
    box(i, 0.003, 6, 0.018, 0.005, 62, stone),
    box(0, 0.003, 6 + i, 59, 0.005, 0.018, stone),
  );
}
for (const b of solids.slice(1, 9)) {
  decor.push(
    box(
      b.x,
      b.y + b.h / 2 + skin - 0.015,
      b.z - b.d / 2 + 0.11,
      b.w,
      0.03,
      0.22,
      orange,
    ),
  );
  // A dark band under each storey ledge, so the ledge reads from afar.
  for (const h of holds(b).slice(0, -1))
    decor.push(box(b.x, h - 0.23, b.z, b.w + 0.03, 0.32, b.d + 0.03, dark));
}
for (const x of [-19, 19]) {
  decor.push(box(x, 0.012, -12, 14, 0.02, 14, x < 0 ? "#d2a790" : "#bfb39c"));
  for (let i = -1; i <= 1; i++)
    if (x < 0) solids.push(box(x + i * 4, 1, -9, 1, 2, 1, dark));
}
for (let i = 0; i < 4; i++)
  decor.push(box(0, 0.014, i, 0.26, 0.02, 0.55, orange));
// The riverside quarter's own walls and water gates stand with the town
// wall, always there (src/riverside.ts).
solids.push(...wallBoxes);
decor.push(...wallTrim);
export function avatar(x: number, y: number, z: number) {
  return [
    box(x, y + 0.96, z, 0.62, 0.81, 0.41, "#182e42"),
    box(x, y + 1.6, z + 0.21, 0.38, 0.12, 0.04, dark),
    box(x, y + 1.59, z, 0.42, 0.44, 0.42, orange),
    box(x, y + 1.21, z, 0.67, 0.13, 0.44, orange),
    ...[-1, 1].flatMap((s) => [
      box(x + s * 0.17, y + 0.3, z, 0.24, 0.6, 0.3, dark),
      box(x + s * 0.39, y + 0.99, z, 0.15, 0.62, 0.28, "#253d51"),
    ]),
  ];
}
