// The procedural surfaces each material is generated from: pure data, so
// that workers can make them (src/surfaceWorker.ts) while the page loads.
import {
  ashlar,
  canvas,
  cobbles,
  earth,
  flagstones,
  glazing,
  houseFacade,
  iron,
  keepstone,
  leaves,
  oak,
  painted,
  planks,
  rooftiles,
  rubble,
  turf,
  type Surface,
} from "./textures";

export const recipes = {
  ashlar: { make: ashlar, size: 512 },
  keep: { make: keepstone, size: 512 },
  rubble: { make: rubble, size: 512 },
  cobbles: { make: cobbles, size: 512 },
  flags: { make: flagstones, size: 512 },
  planks: { make: planks, size: 512 },
  oak: { make: oak, size: 512 },
  painted: { make: painted, size: 256 },
  tiles: { make: rooftiles, size: 512 },
  earth: { make: earth, size: 512 },
  turf: { make: turf, size: 512 },
  iron: { make: iron, size: 256 },
  gilt: { make: iron, size: 256 },
  canvas: { make: canvas, size: 256 },
  leaves: { make: leaves, size: 256 },
  glass: { make: glazing, size: 256 },
  house: { make: houseFacade, size: 384 },
} satisfies Record<string, { make: (size: number) => Surface; size: number }>;
export type SurfaceKind = keyof typeof recipes;
