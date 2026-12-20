import type { Key, Source } from "../clips";

// Putting the weapon away to run, each clip scrubbed by the sling's
// progress (src/sling.ts) and played backwards to draw it again. None has a
// key for the weapon held ready: the animator cross-fades from whatever
// holds it (the aim clip in src/clips.ts for the bow, the gait for a blade)
// into the clip and back out of it, so the two cannot drift apart. At 1
// both arms hang free to swing with the run.
type Pose = Omit<Key, "t">;
const at = (t: number, p: Pose): Key => ({ t, ...p });
const free: Pose = {
  armR: [0, 0, 6],
  foreR: [-24],
  armL: [0, 0, -6],
  foreL: [-24],
};
export const sling: { [name: string]: Source } = {
  // The bow goes on over the head. The bow hand lifts it high in front and
  // carries it up over the head, string forward, while the left arm rises
  // so the bow drops over the head and that arm together; by the hand-over
  // (0.6) the hand, high behind the right shoulder and in by the head on
  // the upper limb, lets it settle steeply across the body, and both arms
  // come down.
  bowSling: {
    seconds: 0.3,
    keys: [
      at(0, {
        chest: [2, -4],
        head: [2, -4],
        armR: [-120, -8, 16],
        foreR: [-60],
        armL: [-20, 0, -8],
        foreL: [-40],
      }),
      at(0.22, {
        chest: [-2, -4],
        head: [-4, -4],
        armR: [-168, -6, 12],
        foreR: [-46],
        armL: [-70, 0, -14],
        foreL: [-36],
      }),
      // Over the head: the left arm up through the bow, the head ducking
      // under the string.
      at(0.42, {
        chest: [4, -6],
        head: [14, -6],
        armR: [-178, -10, 20],
        foreR: [-96],
        armL: [-150, 0, -18],
        foreL: [-24],
      }),
      at(0.6, {
        chest: [6, -8],
        spine: [2, -3],
        head: [12, -6],
        armR: [-150, -12, 20],
        foreR: [-130],
        armL: [-104, 0, -22],
        foreL: [-34],
      }),
      at(0.8, {
        chest: [3, -3],
        head: [3],
        armR: [-70, -4, 16],
        foreR: [-80],
        armL: [-36, 0, -12],
        foreL: [-32],
      }),
      at(1, free),
    ],
  },
  // The sword into its scabbard across the back: the hand lifts it up
  // over the right shoulder, the point going down behind it to the mouth
  // by 0.42, slides it home by 0.74 and lets go of the hilt, the arm coming
  // down to the run. Drawn, the same played back: up and out over the
  // shoulder and down into guard. The hand is put on the hilt by
  // src/holster.ts; the clip carries the elbow and the turn of the body.
  swordSheathe: {
    seconds: 0.3,
    keys: [
      at(0, {
        chest: [2, 4],
        armR: [-60, 0, 10],
        foreR: [-70],
        armL: [-8, 0, -10],
        foreL: [-34],
      }),
      at(0.42, {
        chest: [0, 10],
        spine: [0, 3],
        head: [6, -10],
        armR: [-164, -10, 30],
        foreR: [-112],
        armL: [-12, 0, -12],
        foreL: [-40],
      }),
      at(0.74, {
        chest: [2, 8],
        spine: [0, 2],
        head: [6, -8],
        armR: [-172, -12, 26],
        foreR: [-134],
        armL: [-10, 0, -10],
        foreL: [-36],
      }),
      at(0.88, {
        chest: [1, 4],
        armR: [-110, -4, 18],
        foreR: [-90],
        armL: [-4, 0, -8],
        foreL: [-30],
      }),
      at(1, free),
    ],
  },
  // The dagger into its sheath on the right hip: the hand goes down the
  // side to the hilt, the elbow out and a little back, the chest leaning a
  // touch to it, slides the blade home and comes away. Drawn, the hand goes
  // down for it and brings it up and round.
  daggerSheathe: {
    seconds: 0.26,
    keys: [
      at(0, {
        chest: [2, 4],
        armR: [-20, 0, 10],
        foreR: [-60],
        armL: [-6, 0, -8],
        foreL: [-30],
      }),
      at(0.42, {
        chest: [2, 6, 4],
        spine: [1, 2, 2],
        armR: [12, 4, 26],
        foreR: [-56],
        armL: [-10, 0, -8],
        foreL: [-32],
      }),
      at(0.74, {
        chest: [2, 5, 4],
        spine: [1, 2, 2],
        armR: [14, 4, 24],
        foreR: [-46],
        armL: [-8, 0, -8],
        foreL: [-30],
      }),
      at(0.88, {
        chest: [1, 3],
        armR: [10, 0, 14],
        foreR: [-36],
        armL: [-4, 0, -6],
        foreL: [-26],
      }),
      at(1, free),
    ],
  },
};
