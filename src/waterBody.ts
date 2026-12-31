import { waters, type Water } from "./world";
import { current, riverWater } from "./river";

// One answer to "what water is here?" for everything that cares: the
// swimmer, the lungs, horses, footsteps, arrows and the underwater view.
// The bodies of water are the tanks in `waters` (boxes, still) and the
// river south of the town (src/river.ts), which flows.
export type WaterHere = {
  // The height of the surface and of the bed below it.
  surface: number;
  floor: number;
  // The current, metres a second on the ground; still in a tank.
  flow: { x: number; z: number };
  // The tank this is, or none for the river.
  tank?: Water;
};
const still = { x: 0, z: 0 };
// The water over a point, or nothing. With a height given, water whose bed
// is well above it (a tank on a floor overhead) does not count. `pad`
// widens a tank's footprint, for keeping clear of its edge.
export function waterAt(
  x: number,
  z: number,
  y?: number,
  pad = 0,
): WaterHere | undefined {
  for (const w of waters)
    if (
      Math.abs(x - w.x) < w.w / 2 + pad &&
      Math.abs(z - w.z) < w.d / 2 + pad &&
      (y === undefined || y > w.floor - 0.5)
    )
      return { surface: w.surface, floor: w.floor, flow: still, tank: w };
  const r = riverWater(x, z);
  if (r && (y === undefined || y > r.floor - 0.5))
    return { ...r, flow: current(x, z) };
}
// Whether a point is under water, and which water.
export function submerged(p: { x: number; y: number; z: number }) {
  const w = waterAt(p.x, p.z, p.y);
  return w && p.y < w.surface ? w : undefined;
}
