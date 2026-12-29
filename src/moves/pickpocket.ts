import type { Source } from "../clips";

// A hand dipped into someone's purse: the right arm reaches out low and
// slow, works the strings, and slips back to the belt with the takings. The
// legs keep walking or crouching with the mark.
// Ticks it takes, and the tick the purse comes away.
export const pocketTicks = 54,
  lifting = 34;
const grab = lifting / pocketTicks;
export const pickpocket: { [name: string]: Source } = {
  pickpocket: {
    seconds: pocketTicks / 60,
    events: [[grab, "lift"]],
    keys: [
      { t: 0, armL: [2, 0, -5], foreL: [-12], armR: [2, 0, 5], foreR: [-8] },
      {
        t: 0.3,
        spine: [8, 4],
        chest: [6, 10],
        head: [8, -12],
        armL: [-8, 0, -12],
        foreL: [-42],
        armR: [-46, 0, 2],
        foreR: [-26],
        handR: [10],
      },
      {
        t: 0.45,
        spine: [9, 5],
        chest: [7, 12],
        head: [10, -10],
        armL: [-8, 0, -12],
        foreL: [-44],
        armR: [-52, 0, 0],
        foreR: [-18],
        handR: [20],
      },
      {
        t: grab,
        spine: [9, 5],
        chest: [7, 12],
        head: [10, -10],
        armL: [-8, 0, -12],
        foreL: [-44],
        armR: [-50, 0, 0],
        foreR: [-22],
        handR: [2],
      },
      {
        t: 0.8,
        spine: [3],
        chest: [2, -4],
        head: [4, 14],
        armL: [-4, 0, -8],
        foreL: [-26],
        armR: [-4, 0, 8],
        foreR: [-84],
        handR: [-8],
      },
      { t: 1, armL: [2, 0, -5], foreL: [-12], armR: [2, 0, 5], foreR: [-8] },
    ],
  },
};
