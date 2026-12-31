// The course of the river south of the town: where it runs and how wide
// it is. Kept apart from the terrain (src/nature.ts, which exports these
// again) so the riverside quarter (src/riverside.ts), which the district
// builds, can follow the banks without importing the countryside.

// A river winds east to west through the valley south of the town.
export const river = { level: -1.6, half: 9 };
export const riverZ = (x: number) =>
  -238 + 34 * Math.sin(x / 190 + 0.6) + 14 * Math.sin(x / 71 + 2.1);
export const riverSlope = (x: number) =>
  (34 / 190) * Math.cos(x / 190 + 0.6) + (14 / 71) * Math.cos(x / 71 + 2.1);
export const riverDistance = (x: number, z: number) =>
  Math.abs(z - riverZ(x)) / Math.sqrt(1 + riverSlope(x) ** 2);
