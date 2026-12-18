import type { Box } from "./world";

// Handholds. A wall can only be climbed by its holds: the top edge of every
// box, and on tall walls a ledge between each storey. Climbing goes from
// one hold to the next, never straight up a blank face.
export const storey = 3;
// How far a hand reaches above the feet, and how far one climbing move can
// go between holds.
export const reachUp = 2.5,
  climbGap = 3.2;
// The highest hold a running jump at the wall still catches: the reach plus
// the 1.6 m a jump rises, less a margin. Anything taller has storey ledges.
export const jumpReach = 4;
// How far the body hangs below the hold, and how far out from the wall.
export const hangDrop = 1.58,
  standoff = 0.36;
// The large upright blocks the renderer gives windows.
export const facade = (b: Box) =>
  b.h >= 6 && Math.min(b.w, b.d) >= 4 && !b.angle && !b.feature && !b.built;
// Walls too tall to reach the top of with a jump: buildings, towers, the
// hall walls and gate piers, but not poles, posts or built pieces.
export const storeyed = (b: Box) =>
  b.h > jumpReach &&
  Math.min(b.w, b.d) >= 0.5 &&
  b.w < 100 &&
  b.d < 100 &&
  !b.angle &&
  !b.feature &&
  !b.built;
const top = (b: Box) => b.y + b.h / 2;
// Hold heights on a box, lowest first. Storey ledges are spaced evenly from
// the foot of the wall to the top, so the first is in reach of a jump from
// the ground and no gap is more than one storey, whatever the height.
export function holds(b: Box): number[] {
  if (b.angle || b.feature) return [];
  if (!storeyed(b)) return [top(b)];
  const base = b.y - b.h / 2,
    n = Math.ceil(b.h / storey - 1e-9),
    gap = b.h / n,
    out: number[] = [];
  for (let k = 1; k < n; k++) out.push(base + k * gap);
  out.push(top(b));
  return out;
}
// Visible ledges for the storey holds: a thin band around the building.
export function strips(b: Box, colour = "#6f7c87"): Box[] {
  const w = b.cross ? b.d : b.w,
    d = b.cross ? b.w : b.d,
    out: Box[] = [];
  for (const h of holds(b).slice(0, -1)) {
    const y = h - 0.07,
      band = { h: 0.14, colour, angle: 0 };
    for (const s of [-1, 1]) {
      out.push(
        {
          ...band,
          x: b.x + s * (w / 2 + 0.06),
          y,
          z: b.z,
          w: 0.12,
          d: d + 0.24,
        },
        {
          ...band,
          x: b.x,
          y,
          z: b.z + s * (d / 2 + 0.06),
          w: w + 0.24,
          d: 0.12,
        },
      );
    }
  }
  return out;
}
