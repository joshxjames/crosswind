// The rules behind how water is drawn, kept free of the renderer so they can
// be unit tested: which surfaces lie in a body of water and take its
// caustics, how strong the caustics are under a given sky, and the rings
// a swimmer leaves on the surface.
import type { Sky } from "./daylight";
import type { Water } from "./world";

type Point = { x: number; y: number; z: number };
// Light thrown back off the water dances on walls up to this far above it.
export const causticBand = 1.2;
// Walls stand exactly on a pool's edge: allow for them.
export const causticMargin = 0.08;
// Where a point is relative to a body of water: under its surface (and above
// its bed), in the band of reflected light just above it, or neither.
export function wetZone(
  w: Water,
  p: Point,
  band = causticBand,
  margin = causticMargin,
): "under" | "above" | undefined {
  if (
    Math.abs(p.x - w.x) > w.w / 2 + margin ||
    Math.abs(p.z - w.z) > w.d / 2 + margin
  )
    return undefined;
  if (p.y <= w.surface && p.y >= w.floor - margin) return "under";
  if (p.y > w.surface && p.y <= w.surface + band) return "above";
  return undefined;
}
// Whether a box (a mesh's world bounds) reaches into a body of water or the
// band above it, and so needs the caustic shading.
export function touchesWater(
  min: Point,
  max: Point,
  w: Water,
  band = causticBand,
  margin = causticMargin,
) {
  return (
    max.x >= w.x - w.w / 2 - margin &&
    min.x <= w.x + w.w / 2 + margin &&
    max.z >= w.z - w.d / 2 - margin &&
    min.z <= w.z + w.d / 2 + margin &&
    max.y >= w.floor - margin &&
    min.y <= w.surface + band
  );
}
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
// Strength of the caustics, 0 to 1: they need the sun well up and a clear
// sky, and fade out as cloud and rain come over.
export function causticStrength(s: Sky, rain: number) {
  const clear = Math.pow(1 - Math.min(1, Math.max(0, rain)), 2);
  return s.daylight * smooth((s.sun[1] - 0.04) / 0.3) * clear;
}
// A ring spreading out over the water from where a swimmer stirred it.
export type Ring = { x: number; z: number; t: number; amp: number };
export const ringCount = 4;
// The newest few rings left by the player: one on entering the water, then
// one every so often while swimming, more often on the move.
export class Wake {
  rings: Ring[] = [];
  private last = -Infinity;
  private was = false;
  private at?: { x: number; z: number };
  step(time: number, p: Point, swimming: boolean, seconds: number) {
    const speed =
      this.at && seconds > 0
        ? Math.hypot(p.x - this.at.x, p.z - this.at.z) / seconds
        : 0;
    this.at = { x: p.x, z: p.z };
    if (swimming && !this.was) this.add({ x: p.x, z: p.z, t: time, amp: 1.6 });
    else if (swimming) {
      const moving = speed > 0.4;
      if (time - this.last > (moving ? 0.32 : 1.2))
        this.add({ x: p.x, z: p.z, t: time, amp: moving ? 1 : 0.45 });
    }
    this.was = swimming;
  }
  private add(r: Ring) {
    this.last = r.t;
    this.rings.push(r);
    if (this.rings.length > ringCount) this.rings.shift();
  }
}
