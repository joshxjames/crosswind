import type { Angles, Key, Source } from "../clips";

// Clips for bow moves, merged into the clip table by name. The right hand
// holds the bow out towards the target and the left hand draws the string.
// Drawing turns the archer side-on, the bow shoulder towards the target:
// the bow arm straight out along the arrow, the string hand coming back
// along the arrow to the jaw with its elbow high and behind, the head
// turned back over the bow shoulder to look down the arrow. The archer's
// form (src/bowForm.ts) pitches all of it to the aim and puts the string
// hand on the nock exactly; the arm angles here were fitted so that the
// reference figure's hand is already there.
type Pose = Omit<Key, "t">;
// The arrow on the string, the bow out in front: the ready stance, square
// enough that the string hand reaches the string.
const brace: Pose = {
  head: [0, -2],
  armR: [-89, -14],
  foreR: [-4],
  armL: [-27, 87, -89],
  foreL: [-72],
  handL: [20, -180, -117],
};
// Half way: the shoulders coming round, the string hand passing the chin.
const half: Pose = {
  spine: [0, -12],
  chest: [0, -14],
  neck: [0, 8],
  head: [0, 12],
  armR: [-101, -5],
  foreR: [-4],
  armL: [-8, 76, -114],
  foreL: [-79],
  handL: [17, 71, -85],
};
// Full draw: side-on, the string hand anchored at the jaw, the drawing
// elbow up and back in line with the arrow, the head along the arrow.
const full: Pose = {
  spine: [0, -30],
  chest: [0, -45],
  neck: [0, 24],
  head: [0, 36, -4],
  armR: [-104, 45],
  foreR: [-4],
  armL: [-14, 97, -122],
  foreL: [-87],
  handL: [11, 77, -50],
};
// Just after the release: the string hand flies back and out past the ear
// while the bow arm holds still.
const followThrough: Pose = {
  ...full,
  armL: [-40, 2, -82],
  foreL: [-130],
  handL: [30, 134, -130],
};
// A snap shot: loosed from half way through the draw.
const hip: Pose = { ...half, head: [4, 12] };
// On the run, and in the air leaning back with the bow up.
const run: Pose = { ...half, chest: [4, -14], spine: [2, -12] };
const lean: Pose = { chest: [-12, -45], spine: [-6, -30], head: [-6, 36, -4] };
const air: Pose = { ...full, ...lean };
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
    armR: [-104 + r, 45 - r / 2],
    chest: [l / 2, -45],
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
      at(0.5, { ...full, chest: [-1, -45], armR: [-105, 45] }),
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
      at(0.6, { ...followThrough, armR: [-100, 45] }),
      at(1, brace),
    ],
  },
  // A tap: snap draw from the hip and loose at once.
  bowQuickShot: {
    seconds: 0.15,
    events: [[0, "shot"]],
    keys: [at(0, hip), at(0.3, flick(hip)), at(1, brace)],
  },
  // On the move: a half draw, the shoulders turned less, leaning into the
  // stride so the legs keep running beneath.
  bowRunShot: {
    seconds: 0.15,
    events: [[0, "shot"]],
    keys: [
      at(0, run),
      at(0.3, flick({ ...run, chest: [4, -10], spine: [2, -8] })),
      at(1, brace),
    ],
  },
  // In the air: leaning back with the bow up, loosed from the top.
  bowAirShot: {
    seconds: 0.2,
    events: [[0, "shot"]],
    keys: [
      at(0, air),
      at(0.3, { ...followThrough, ...lean }),
      at(1, { ...brace, chest: [-4] }),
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
        armL: [-42, 160, 138],
        foreL: [-84],
        handL: [-46, 104, -152],
      }),
      at(0.5, {
        chest: [2, -6],
        head: [8, -8],
        armR: [-42, -2, 6],
        foreR: [-34],
        armL: [-49, 116, -179],
        foreL: [-72],
        handL: [-10, 116, -159],
      }),
      // The arrow laid on the string at the bow, the head down to it.
      at(0.75, { ...brace, head: [14, -2] }),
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
        chest: [6, -20],
        spine: [3, -12],
        armR: [-60, -8, -14],
        foreR: [-20],
        armL: [-20, 0, -20],
        foreL: [-50],
      }),
    ],
  },
};
