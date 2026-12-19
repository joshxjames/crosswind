import type { Angles, Key, Source } from "../clips";

// Clips for bow moves, merged into the clip table by name. The right hand
// holds the bow out towards the target and the left hand draws the string,
// so the draw pulls the left hand back to the cheek with its elbow high and
// out behind, the shoulders turned a little side-on.
type Pose = Omit<Key, "t">;
// The arrow on the string, the bow at arm's length: the ready stance.
const brace: Pose = {
  chest: [2, 6],
  armR: [-84, -6, 2],
  foreR: [-4],
  armL: [-76, 30, -4],
  foreL: [-26],
};
// Half way: the string hand passing the chest, the back starting to work.
const half: Pose = {
  chest: [-1, 10],
  spine: [-1, 4],
  head: [0, -6],
  armR: [-72, -12, -13],
  foreR: [-22],
  armL: [-50, 18, 29],
  foreL: [-72],
};
// Full draw: string hand anchored at the cheek, drawing elbow high and
// back, the chest opened and turned side-on, the head along the arrow.
const full: Pose = {
  chest: [-3, 16],
  spine: [-2, 8],
  head: [2, -14],
  armR: [-71, -13, -21],
  foreR: [-19],
  armL: [-13, 53, 93],
  foreL: [-104],
  handL: [0, 0, -10],
};
// Just after the release: the string hand flies back and out past the ear
// while the bow arm holds still.
const followThrough: Pose = {
  ...full,
  armL: [-68, -90, -65],
  foreL: [-67],
  handL: [-20],
};
// A snap draw low at the hip, the string hand at the belly.
const hip: Pose = {
  chest: [2, -8],
  spine: [0, -4],
  head: [6],
  armR: [-48, 1, 0],
  foreR: [-21],
  armL: [-6, 48, 9],
  foreL: [-74],
};
// The string hand flicking off the string to the side after a snap shot.
const flick = (p: Pose): Pose => ({
  ...p,
  armL: [-20, 0, -30] as Angles,
  foreL: [-40] as Angles,
  handL: [-10] as Angles,
});
const at = (t: number, p: Pose): Key => ({ t, ...p });
// Small offsets on the arms for a breath or a tremble at full draw.
const shake = (t: number, r: number, l: number): Key =>
  at(t, {
    ...full,
    armR: [-71 + r, -13 - r / 2, -21],
    armL: [-13 + l, 53, 93 - l],
  });
export const bow: { [name: string]: Source } = {
  // Drawing the string, scrubbed by how far through the draw it is.
  bowDraw: {
    seconds: 0.75,
    events: [[0.05, "draw"]],
    keys: [at(0, brace), at(0.5, half), at(1, full)],
  },
  // Holding at full draw: a slow breath.
  bowHold: {
    seconds: 2,
    loop: true,
    keys: [
      at(0, full),
      at(0.5, { ...full, chest: [-4, 16], armR: [-72, -13, -21] }),
    ],
  },
  // Held too long: the arms tremble under the weight of the draw.
  bowTremble: {
    seconds: 0.3,
    loop: true,
    keys: [
      shake(0, 0, 0),
      shake(0.25, 1.6, -1.2),
      shake(0.5, -1, 1.4),
      shake(0.75, 1.2, 0.8),
    ],
  },
  // The release from a full draw, with its follow-through.
  bowRelease: {
    seconds: 0.25,
    events: [[0, "shot"]],
    keys: [
      at(0, full),
      at(0.15, followThrough),
      at(0.6, { ...followThrough, armR: [-74, -13, -20] }),
      at(1, brace),
    ],
  },
  // A tap: snap draw from the hip and loose at once.
  bowQuickShot: {
    seconds: 0.15,
    events: [[0, "shot"]],
    keys: [at(0, hip), at(0.3, flick(hip)), at(1, brace)],
  },
  // On the move: the bow held across the chest, the shoulders turned
  // against the stride so the legs keep running beneath.
  bowRunShot: {
    seconds: 0.15,
    events: [[0, "shot"]],
    keys: [
      at(0, {
        chest: [4, -14],
        spine: [2, -8],
        head: [0, 10],
        armR: [-66, -8, -6],
        foreR: [-16],
        armL: [-30, 40, 30],
        foreL: [-80],
      }),
      at(
        0.3,
        flick({
          chest: [4, -10],
          spine: [2, -6],
          armR: [-68, -8, -6],
          foreR: [-16],
        }),
      ),
      at(1, brace),
    ],
  },
  // In the air: leaning back with the bow up, loosed from the top.
  bowAirShot: {
    seconds: 0.2,
    events: [[0, "shot"]],
    keys: [
      at(0, {
        chest: [-12, 16],
        spine: [-6, 8],
        head: [-6, -12],
        armR: [-79, -13, -18],
        foreR: [-18],
        armL: [-99, 40, 27],
        foreL: [-62],
      }),
      at(0.3, {
        chest: [-10, 14],
        spine: [-5, 6],
        armR: [-80, -13, -18],
        foreR: [-18],
        armL: [-80, -60, -60],
        foreL: [-50],
      }),
      at(1, { ...brace, chest: [-4, 6] }),
    ],
  },
  // Nocking the next arrow: reach over the shoulder to the quiver on the
  // back, draw the arrow out and bring it down onto the string.
  bowNock: {
    seconds: 0.53,
    events: [
      [0.3, "quiver"],
      [0.75, "nock"],
    ],
    keys: [
      at(0, brace),
      at(0.3, {
        chest: [4, -10],
        head: [6, -12],
        armR: [-40, 0, 10],
        foreR: [-30],
        armL: [-101, 67, 57],
        foreL: [-89],
        handL: [20],
      }),
      at(0.5, {
        chest: [2, -6],
        head: [8, -8],
        armR: [-42, -2, 6],
        foreR: [-34],
        armL: [-120, 50, 40],
        foreL: [-60],
      }),
      at(0.75, {
        chest: [2],
        head: [14],
        armR: [-46, -5, -8],
        foreR: [-41],
        armL: [-37, 17, 37],
        foreL: [-42],
      }),
      at(1, brace),
    ],
  },
  // Not aiming, close in: a swipe with the bow stave across the body.
  bowBash: {
    seconds: 0.3,
    events: [[0.45, "strike"]],
    keys: [
      at(0, {
        chest: [0, 30],
        spine: [0, 14],
        armR: [-39, 6, 26],
        foreR: [-68],
        armL: [-40, 20, -10],
        foreL: [-70],
      }),
      at(0.45, {
        chest: [4, -20],
        spine: [2, -10],
        armR: [-69, -5, -7],
        foreR: [-36],
        handR: [0, 0, -30],
        armL: [-30, 10, -20],
        foreL: [-60],
      }),
      at(1, {
        chest: [6, -28],
        spine: [3, -12],
        armR: [-55, -30, -10],
        foreR: [-30],
        armL: [-20, 0, -20],
        foreL: [-50],
      }),
    ],
  },
};
