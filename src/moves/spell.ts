import type { Key, Source } from "../clips";

// Casting black magic (src/spells.ts): the left hand comes up from the hip
// and is thrust up and out in front of the face, the wrist bent back so the
// open palm faces where the spell goes, the chest turning a little into it
// and the head back; then it is pulled down again. Upper body only, played
// by the cast gesture's progress, so the gait keeps the legs and the right
// hand stays low out of the way. The figure has no finger joints: the hand
// is open at rest, which reads as fingers spread.
type Pose = Omit<Key, "t">;
const at = (t: number, p: Pose): Key => ({ t, ...p });
const raised: Pose = {
  spine: [-2, 4],
  chest: [-6, 12],
  neck: [-4, 4],
  head: [-8, 6],
  armL: [-104, -14, -16],
  foreL: [-40],
  handL: [-72, 0, -8],
  armR: [-12, 0, 16],
  foreR: [-34],
};
export const spell: { [name: string]: Source } = {
  cast: {
    seconds: 0.6,
    events: [[0.3, "cast"]],
    keys: [
      at(0, {
        chest: [-1, 2],
        armL: [-16, 0, -14],
        foreL: [-40],
        handL: [-10],
        armR: [-6, 0, 10],
        foreR: [-20],
      }),
      at(0.28, raised),
      // Held, pushed a touch further out as the spell leaves the hand.
      at(0.62, {
        ...raised,
        chest: [-3, 9],
        armL: [-98, -18, -12],
        foreL: [-26],
        handL: [-82, 0, -8],
      }),
      at(1, {
        spine: [-1],
        chest: [-2],
        armL: [-8, 0, -10],
        foreL: [-20],
        armR: [-6, 0, 10],
        foreR: [-20],
      }),
    ],
  },
};
