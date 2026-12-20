import type { Key, Source } from "../clips";

// Putting the bow on the back to run, scrubbed by the sling's progress
// (src/sling.ts): early on the bow hand swings the bow up past the face; by
// the hand-over it has carried it over the right shoulder to the back; at 1
// both arms hang free to swing with the run. Drawing the bow from the back
// plays the same clip backwards. The clip has no key for the bow held
// ready: the animator cross-fades from whatever holds it (the aim clip in
// src/clips.ts) into the sling and back out of it again, so the two
// cannot drift apart.
type Pose = Omit<Key, "t">;
const at = (t: number, p: Pose): Key => ({ t, ...p });
// The bow swung up past the face, the string hand dropping away. The
// cross-fade from the held bow plays over the first fifth.
const raised: Pose = {
  chest: [4, -6],
  head: [4, -6],
  armR: [-150, -8, 18],
  foreR: [-70],
  armL: [-24, 0, -8],
  foreL: [-40],
};
export const sling: { [name: string]: Source } = {
  bowSling: {
    seconds: 0.3,
    keys: [
      at(0, raised),
      at(0.2, raised),
      // Over the right shoulder: the hand behind the head lays the bow on
      // the back, the chest bowed a little to take it.
      at(0.6, {
        chest: [8, -12],
        spine: [3, -4],
        head: [10, -8],
        armR: [-184, -12, 24],
        foreR: [-138],
        armL: [-12, 0, -6],
        foreL: [-34],
      }),
      // The hand coming back down past the shoulder.
      at(0.82, {
        chest: [3, -4],
        head: [3],
        armR: [-90, -4, 16],
        foreR: [-70],
        armL: [-4, 0, -6],
        foreL: [-28],
      }),
      // Both arms free, as the run carries them.
      at(1, {
        armR: [0, 0, 6],
        foreR: [-24],
        armL: [0, 0, -6],
        foreL: [-24],
      }),
    ],
  },
};
