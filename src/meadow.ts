import {
  beyond,
  cropIn,
  fieldAt,
  fbm,
  hash,
  landAt,
  noise,
  river,
  riverDistance,
  smooth,
  woodAt,
} from "./nature";
import { roadDistance, spurDistance, yardDistance } from "./realm";
import { rockTop } from "./rocks";
import { shaderFbm, shaderNoise } from "./wind";
import { lattice, sheer } from "./terrain";

// Where grass and crops stand in the open country, how tall and what
// colour. Pure arithmetic: src/meadowVisuals.ts draws it, and the birds
// (src/birds.ts) look here for somewhere short enough to walk.

type Rgb = [number, number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
// The colour of the sward, in display terms: natSward in src/landShading.ts.
export function swardAt(x: number, z: number): Rgb {
  const a = shaderFbm(x * 0.045, z * 0.045),
    b = shaderNoise(x * 0.006 + 3.1, z * 0.006 + 3.1);
  return blend(
    blend([0.28, 0.355, 0.135], [0.43, 0.475, 0.205], a),
    [0.49, 0.455, 0.255],
    smooth(0.5, 0.85, b) * 0.75,
  );
}
export type Growth = {
  // The ground there and its rise per metre.
  y: number;
  gx: number;
  gz: number;
  // How tall it stands, in metres, and how much of the ground it covers.
  tall: number;
  cover: number;
  colour: Rgb;
  // Whether it is meadow, where flowers grow too.
  wild: boolean;
};
// What stands at a place, or nothing.
export function growthAt(x: number, z: number): Growth | undefined {
  const e = beyond(x, z);
  if (e <= 0.5 || sheer(x, z)) return;
  const way = Math.min(roadDistance(x, z), spurDistance(x, z)),
    ragged = way + (noise(x * 0.8, z * 0.8, 81) - 0.5) * 1.1;
  if (ragged < 2.6) return;
  const { h, gx, gz } = lattice(x, z),
    slope = Math.hypot(gx, gz),
    dr = riverDistance(x, z);
  if (h < river.level + 0.12 && dr < river.half + 8) return;
  if (slope > 0.95) return;
  // None out of the top of a rock.
  if (rockTop(x, z) > h + 0.12) return;
  const land = landAt(x, z, h, slope),
    yard = yardDistance(x, z);
  // Sheep have been over some of it, and some has been left to stand.
  const lush = fbm(x / 38, z / 38, 2, 83),
    tuft = noise(x / 2.3, z / 2.3, 84);
  let tall = mix(0.21, 0.64, smooth(0.32, 0.72, lush)) * (0.72 + 0.56 * tuft),
    cover = 1,
    colour = swardAt(x, z),
    wild = true;
  // Trodden along the road and in the yards, thin on the crags and under
  // trees.
  const trod = smooth(2.6, 6.5, ragged) * smooth(7, 15, yard) * smooth(0.5, 4, e);
  tall *= mix(0.3, 1, trod);
  cover *= mix(0.45, 1, trod);
  cover *= 1 - smooth(0.5, 0.95, slope);
  // Under a wood's leaves only wisps of it, and long and rank in the glades.
  const wood = woodAt(x, z, land.forest);
  cover *= 1 - 0.95 * smooth(0.15, 0.6, wood);
  tall *= 1 + 0.2 * land.forest * (1 - wood);
  if (wood > 0.05) {
    colour = blend(colour, [0.27, 0.36, 0.12], Math.min(1, wood * 1.5));
    wild = wood < 0.3;
  }
  if (land.farm > 0.5) {
    const f = fieldAt(x, z);
    if (f.edge < 1.7) {
      // The bank between fields is never cut.
      tall = 0.55 + 0.4 * tuft;
      colour = blend(colour, [0.24, 0.29, 0.12], 0.5);
    } else {
      wild = false;
      const shade = 0.88 + 0.24 * tuft;
      const as = (c: Rgb): Rgb => [c[0] * shade, c[1] * shade, c[2] * shade];
      switch (cropIn(f.col, f.row)) {
        case "wheat":
          tall = 0.74 + 0.12 * tuft;
          colour = as([0.63, 0.515, 0.275]);
          break;
        case "plough":
          return;
        case "greens":
          tall = 0.26 + 0.08 * tuft;
          cover = 0.75;
          colour = as([0.265, 0.36, 0.13]);
          break;
        case "stubble":
          tall = 0.11 + 0.05 * tuft;
          cover = 0.8;
          colour = as([0.58, 0.505, 0.32]);
          break;
        case "fallow":
          tall = 0.24 + 0.34 * tuft;
          cover = 0.8;
          colour = as([0.4, 0.37, 0.2]);
          break;
        case "ley":
          tall = 0.2 + 0.1 * tuft;
      }
    }
  }
  // Rushes in the wet ground by the river.
  if (land.wet > 0.05) {
    tall = mix(tall, 0.95 + 0.4 * tuft, land.wet);
    cover *= mix(1, 0.6 * smooth(0.45, 0.6, tuft), land.wet);
    colour = blend(colour, [0.31, 0.36, 0.17], land.wet);
    wild = false;
  }
  if (cover < 0.04) return;
  return { y: h, gx, gz, tall, cover, colour, wild };
}
// One clump to a square of a lattice `gap` metres wide, the same whenever it
// is come upon. Calls back for each that stands in the square tile.
export function clumps(
  x0: number,
  z0: number,
  size: number,
  gap: number,
  seed: number,
  each: (x: number, z: number, g: Growth, pick: number, turn: number) => void,
) {
  // A tile all in town has none.
  const mid = beyond(x0 + size / 2, z0 + size / 2);
  if (mid < -size * 0.75) return;
  for (let i = Math.ceil(x0 / gap - 0.5); (i + 0.5) * gap < x0 + size; i++)
    for (let j = Math.ceil(z0 / gap - 0.5); (j + 0.5) * gap < z0 + size; j++) {
      const x = (i + 0.5 + (hash(i, j, seed) - 0.5) * 0.95) * gap,
        z = (j + 0.5 + (hash(i, j, seed + 1) - 0.5) * 0.95) * gap,
        g = growthAt(x, z);
      if (!g || hash(i, j, seed + 2) > g.cover) continue;
      each(x, z, g, hash(i, j, seed + 3), hash(i, j, seed + 4) * Math.PI * 2);
    }
}
