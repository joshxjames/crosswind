import { river, riverDistance, riverSlope, riverZ } from "./nature";
import { onLand } from "./riverside";
import { terrainAt } from "./terrain";

// The river south of the town as a body of water: where it is, how deep,
// and the current. Pure arithmetic over src/nature.ts's course, so the
// swimmer, the fish, the canoes and the shader all agree.
//
// It flows east to west. The current is quickest in the middle and slows
// towards the banks.
export const riverFlow = { middle: 1.2, bank: 0.25 };
// The way downstream at x, a unit vector on the ground.
export function downstream(x: number) {
  const s = riverSlope(x),
    n = Math.hypot(1, s);
  return { x: -1 / n, z: -s / n };
}
// The current at a point on the water, in metres a second, zero beyond the
// banks.
export function current(x: number, z: number) {
  const d = riverDistance(x, z);
  if (d >= river.half) return { x: 0, z: 0 };
  const k = 1 - (d / river.half) ** 2,
    speed = riverFlow.bank + (riverFlow.middle - riverFlow.bank) * k,
    t = downstream(x);
  return { x: t.x * speed, z: t.z * speed };
}
// The water over a point: its surface and the bed below, or nothing where
// the ground stands above the surface.
export function riverWater(x: number, z: number) {
  if (Math.abs(z - riverZ(x)) > river.half * 2 + 4) return;
  // The riverside quarter's quays and land are dry (src/riverside.ts).
  if (onLand(x, z)) return;
  const floor = terrainAt(x, z);
  if (floor >= river.level - 0.02) return;
  return { surface: river.level, floor };
}
