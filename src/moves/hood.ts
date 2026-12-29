import type { Source } from "../clips";

// Pulling the hood up: both hands back to the nape for the cowl, over the
// crown with it, and down to settle the brim at the brow. Pushing it back is
// the same played backwards (src/hood.ts scrubs it).
const at: Source["keys"][number] = {
  t: 0,
  armL: [2, 0, -5],
  foreL: [-8],
  armR: [2, 0, 5],
  foreR: [-8],
};
export const hood: { [name: string]: Source } = {
  hoodUp: {
    seconds: 0.67,
    keys: [
      at,
      {
        t: 0.3,
        chest: [4],
        neck: [8],
        head: [14],
        armL: [-128, 0, -34],
        foreL: [-128],
        armR: [-128, 0, 34],
        foreR: [-128],
      },
      {
        t: 0.42,
        chest: [4],
        neck: [8],
        head: [16],
        armL: [-134, 0, -34],
        foreL: [-126],
        armR: [-134, 0, 34],
        foreR: [-126],
      },
      {
        t: 0.62,
        chest: [2],
        neck: [6],
        head: [10],
        armL: [-142, 0, -28],
        foreL: [-92],
        armR: [-142, 0, 28],
        foreR: [-92],
      },
      {
        t: 0.8,
        head: [6],
        armL: [-104, 0, -20],
        foreL: [-104],
        armR: [-104, 0, 20],
        foreR: [-104],
      },
      { ...at, t: 1 },
    ],
  },
};
