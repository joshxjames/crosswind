import type { Key, Source } from "../clips";
import { mirror } from "./mirror";

// The hang on a ledge, as in clips.ts: arms up to the hands on the ledge,
// the body drawn a quarter metre lower than gameplay holds it, feet resting
// on the wall. Copied here because clips.ts cannot be imported at load.
const root: [number, number, number] = [0, -0.25, 0.06];
const hang: Key = {
  t: 0,
  root,
  armL: [-172, 0, -6],
  armR: [-172, 0, 6],
  foreL: [-6],
  foreR: [-6],
  head: [-20],
  legL: [-4, 0, -3],
  shinL: [14],
  footL: [26],
  legR: [0, 0, 3],
  shinR: [12],
  footR: [26],
};
// Stepping up from one ledge to the next with the left leg, played by the
// progress of the move (see leap and upPath in traversal.ts, which carry the
// body; the root here stays at the hang). The arms pull the body up as the
// left knee lifts high and out, and the left foot is set on the ledge the
// hands hold. The leg drives straight, the body rising past the hands as
// they press down and let go, the right arm reaching first. The foot
// pushes off the ledge, the body flies the last stretch with both arms
// overhead, the right hand catches the next ledge and the left after it,
// and the legs swing out under the ledge and back in to the hang.
// gripHands fits the hands to the ledges and the planted foot to its ledge,
// so this is what shows while they are free.
const stepUp: Key[] = [
  { ...hang, t: 0 },
  // The pull begins, the left knee coming up.
  {
    t: 0.12,
    root,
    armL: [-160, 0, -10],
    foreL: [-50],
    armR: [-160, 0, 10],
    foreR: [-50],
    spine: [4],
    chest: [8],
    head: [-26],
    legL: [-70, 0, -22],
    shinL: [100],
    footL: [0],
    legR: [2, 0, 4],
    shinR: [16],
    footR: [24],
  },
  // Pulled up on bent arms, the left foot set on the ledge, knee high and
  // out to the side.
  {
    t: 0.24,
    root,
    armL: [-140, 0, -16],
    foreL: [-100],
    armR: [-140, 0, 16],
    foreR: [-100],
    spine: [10],
    chest: [16],
    head: [-30],
    legL: [-118, 0, -30],
    shinL: [128],
    footL: [-24],
    legR: [8, 0, 5],
    shinR: [22],
    footR: [26],
  },
  // The drive: the leg starts to straighten, the hands press down.
  {
    t: 0.34,
    root,
    armL: [-156, 0, -16],
    foreL: [-40],
    armR: [-160, 0, 14],
    foreR: [-32],
    spine: [12],
    chest: [14],
    head: [-34],
    legL: [-100, 0, -26],
    shinL: [110],
    footL: [-18],
    legR: [12, 0, 5],
    shinR: [30],
    footR: [28],
  },
  // Risen past the hands, which have let go: the right arm reaches up.
  {
    t: 0.44,
    root,
    armL: [-150, 0, -10],
    foreL: [-40],
    armR: [-176, 0, 6],
    foreR: [-10],
    spine: [2],
    chest: [0],
    head: [-36],
    legL: [-56, 0, -16],
    shinL: [64],
    footL: [0],
    legR: [16, 0, 4],
    shinR: [40],
    footR: [30],
  },
  // The left leg straight, pushing off the ledge from the toes.
  {
    t: 0.54,
    root,
    armL: [-172, 0, -6],
    foreL: [-14],
    armR: [-180, 0, 4],
    foreR: [-2],
    spine: [-4],
    chest: [-6],
    head: [-32],
    legL: [-24, 0, -8],
    shinL: [70],
    footL: [40],
    legR: [4, 0, 4],
    shinR: [44],
    footR: [30],
  },
  // At the top of the flight the right hand catches.
  {
    t: 0.66,
    root,
    armL: [-180, 0, -3],
    foreL: [-4],
    armR: [-174, 0, 6],
    foreR: [-4],
    chest: [-4],
    head: [-26],
    legL: [-8, 0, -4],
    shinL: [24],
    footL: [34],
    legR: [-14, 0, 4],
    shinR: [40],
    footR: [28],
  },
  // Both hands on, the legs swing out under the ledge...
  {
    t: 0.76,
    root,
    armL: [-172, 0, -6],
    foreL: [-6],
    armR: [-172, 0, 6],
    foreR: [-6],
    chest: [-2],
    head: [-20],
    legL: [10, 0, -3],
    shinL: [22],
    footL: [30],
    legR: [8, 0, 3],
    shinR: [26],
    footR: [30],
  },
  // ...and back in, the feet finding the wall again.
  {
    t: 0.88,
    root,
    armL: [-172, 0, -6],
    foreL: [-8],
    armR: [-172, 0, 6],
    foreR: [-8],
    chest: [4],
    head: [-20],
    legL: [-12, 0, -3],
    shinL: [24],
    footL: [28],
    legR: [-8, 0, 3],
    shinR: [22],
    footR: [28],
  },
  { ...hang, t: 1 },
];
// Climbing down a ledge with the left leg, played by the progress of the
// move (see descent and downPath in traversal.ts). The body crouches on the
// wall, both knees up; the hands let go as the left leg reaches down and the
// body drops, the hands sliding down the face overhead, until the left foot
// lands on the lower ledge. The knee gives and the body sinks on it, then
// the foot slips off, the body drops past the ledge and the hands, left
// first, catch it. The legs swing under and settle in the hang.
const stepDown: Key[] = [
  { ...hang, t: 0 },
  // Crouched on the wall, knees pulled up, looking down.
  {
    t: 0.18,
    root,
    armL: [-172, 0, -6],
    foreL: [-4],
    armR: [-172, 0, 6],
    foreR: [-4],
    spine: [8],
    chest: [10],
    head: [-6],
    legL: [-58, 0, -18],
    shinL: [100],
    footL: [-10],
    legR: [-55, 0, 18],
    shinR: [96],
    footR: [-10],
  },
  // The hands let go as the left leg starts down.
  {
    t: 0.26,
    root,
    armL: [-160, 0, -10],
    foreL: [-30],
    armR: [-162, 0, 10],
    foreR: [-28],
    spine: [6],
    chest: [8],
    head: [6],
    legL: [-30, 0, -8],
    shinL: [40],
    footL: [20],
    legR: [-55, 0, 16],
    shinR: [94],
    footR: [-10],
  },
  // Dropping, the left leg reaching straight down for the ledge.
  {
    t: 0.38,
    root,
    armL: [-150, 0, -14],
    foreL: [-50],
    armR: [-150, 0, 14],
    foreR: [-50],
    chest: [10],
    head: [22],
    legL: [-12, 0, -4],
    shinL: [8],
    footL: [24],
    legR: [-44, 0, 8],
    shinR: [70],
    footR: [0],
  },
  // The left foot lands on the lower ledge.
  {
    t: 0.46,
    root,
    armL: [-158, 0, -14],
    foreL: [-60],
    armR: [-158, 0, 14],
    foreR: [-60],
    chest: [14],
    head: [26],
    legL: [-16, 0, -6],
    shinL: [12],
    footL: [10],
    legR: [-30, 0, 8],
    shinR: [60],
    footR: [10],
  },
  // Sunk on the bent left knee, the hands sliding down the face above.
  {
    t: 0.6,
    root,
    armL: [-150, 0, -18],
    foreL: [-80],
    armR: [-150, 0, 18],
    foreR: [-80],
    spine: [14],
    chest: [24],
    head: [30],
    legL: [-86, 0, -20],
    shinL: [112],
    footL: [-20],
    legR: [4, 0, 6],
    shinR: [20],
    footR: [26],
  },
  // The foot slips off and the body drops past the ledge.
  {
    t: 0.7,
    root,
    armL: [-160, 0, -10],
    foreL: [-40],
    armR: [-160, 0, 10],
    foreR: [-40],
    chest: [12],
    head: [0],
    legL: [-40, 0, -10],
    shinL: [60],
    footL: [10],
    legR: [2, 0, 5],
    shinR: [18],
    footR: [26],
  },
  // Caught, the legs swinging under.
  {
    t: 0.8,
    root,
    armL: [-168, 0, -6],
    foreL: [-16],
    armR: [-168, 0, 6],
    foreR: [-16],
    chest: [4],
    head: [-14],
    legL: [8, 0, -3],
    shinL: [22],
    footL: [30],
    legR: [6, 0, 3],
    shinR: [22],
    footR: [30],
  },
  {
    t: 0.9,
    root,
    armL: [-172, 0, -6],
    foreL: [-8],
    armR: [-172, 0, 6],
    foreR: [-8],
    chest: [4],
    head: [-18],
    legL: [-10, 0, -3],
    shinL: [20],
    footL: [28],
    legR: [-6, 0, 3],
    shinR: [18],
    footR: [28],
  },
  { ...hang, t: 1 },
];
// The mirror starts and ends in the same hang, which is not symmetrical.
const mirrored = (keys: Key[]) =>
  keys.map((k, i) => (i && i < keys.length - 1 ? mirror(k) : { ...k }));
// Hand events as each hand catches: leap.lead and leap.trail, and
// descent.lead and descent.trail, in traversal.ts.
const up: [number, string][] = [
  [0.66, "hand"],
  [0.74, "hand"],
];
const down: [number, string][] = [
  [0.74, "hand"],
  [0.8, "hand"],
];
export const climb: { [name: string]: Source } = {
  // One storey up, stepping with the left leg, and its mirror.
  leapLeft: { seconds: 1.05, events: up, keys: stepUp },
  leapRight: { seconds: 1.05, events: up, keys: mirrored(stepUp) },
  // One storey down, stepping with the left leg, and its mirror.
  climbDownLeft: { seconds: 1, events: down, keys: stepDown },
  climbDownRight: { seconds: 1, events: down, keys: mirrored(stepDown) },
};
