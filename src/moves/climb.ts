import type { Key, Source } from "../clips";
import { mirror } from "./mirror";

// The hang on a ledge, as in clips.ts: arms up to the hands on the ledge,
// the body drawn a quarter metre lower than gameplay holds it, feet resting
// on the wall. Copied here because clips.ts cannot be imported at load.
const hang: Key = {
  t: 0,
  root: [0, -0.25, 0.06],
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
// The climbing leap from one ledge to the next, led by the left hand and
// played by the progress of the move (see leap in traversal.ts). The body
// loads against the wall, knees up and both feet planted, arms pulling in;
// both legs drive off the wall as the arms throw up overhead, the left one
// highest; the body flies up stretched long; the left hand catches the new
// ledge at the top of the leap and the right a moment later; the legs
// swing out under the ledge and back in, and the body settles in the hang.
// gripHands fits each hand to the ledges, so between letting go and the
// catch the arms here are what shows.
const leapUp: Key[] = [
  { ...hang, t: 0 },
  {
    t: 0.12,
    root: [0, -0.23, 0.07],
    armL: [-164, 0, -8],
    foreL: [-40],
    armR: [-164, 0, 8],
    foreR: [-40],
    spine: [6],
    chest: [10],
    head: [-24],
    legL: [-70, 0, -8],
    shinL: [100],
    footL: [-6],
    legR: [-66, 0, 8],
    shinR: [96],
    footR: [-6],
  },
  // Loaded: crouched on the wall, arms pulled in, looking up.
  {
    t: 0.24,
    root: [0, -0.2, 0.07],
    armL: [-148, 0, -10],
    foreL: [-82],
    armR: [-148, 0, 10],
    foreR: [-82],
    spine: [10],
    chest: [18],
    head: [-32],
    legL: [-96, 0, -8],
    shinL: [122],
    footL: [-20],
    legR: [-92, 0, 8],
    shinR: [118],
    footR: [-20],
  },
  // The push: legs drive straight, toes off the wall, arms flung up.
  {
    t: 0.34,
    root: [0, -0.12, 0.04],
    armL: [-178, 0, -4],
    foreL: [-4],
    armR: [-158, 0, 10],
    foreR: [-24],
    spine: [-2],
    chest: [-6],
    head: [-34],
    legL: [-24, 0, -4],
    shinL: [22],
    footL: [40],
    legR: [-30, 0, 4],
    shinR: [30],
    footR: [36],
  },
  // In flight, stretched long, reaching overhead for the ledge.
  {
    t: 0.48,
    root: [0, -0.1, 0.02],
    armL: [-180, 0, -3],
    foreL: [-2],
    armR: [-174, 0, 6],
    foreR: [-8],
    spine: [-4],
    chest: [-8],
    head: [-30],
    legL: [8, 0, -3],
    shinL: [18],
    footL: [30],
    legR: [4, 0, 3],
    shinR: [26],
    footR: [28],
  },
  // The left hand catches; the legs come forward under the body.
  {
    t: 0.6,
    root: [0, -0.2, 0.01],
    armL: [-172, 0, -6],
    foreL: [-8],
    armR: [-178, 0, 4],
    foreR: [-6],
    chest: [0],
    head: [-22],
    legL: [-20, 0, -4],
    shinL: [30],
    footL: [20],
    legR: [-14, 0, 4],
    shinR: [36],
    footR: [20],
  },
  // The right hand catches as the legs swing out under the ledge...
  {
    t: 0.72,
    root: [0, -0.27, -0.01],
    armL: [-172, 0, -6],
    foreL: [-4],
    armR: [-172, 0, 6],
    foreR: [-4],
    chest: [-4],
    head: [-18],
    legL: [12, 0, -3],
    shinL: [20],
    footL: [30],
    legR: [8, 0, 3],
    shinR: [24],
    footR: [30],
  },
  // ...and back in, the feet finding the wall again.
  {
    t: 0.86,
    root: [0, -0.26, 0.07],
    armL: [-172, 0, -6],
    foreL: [-8],
    armR: [-172, 0, 6],
    foreR: [-8],
    chest: [4],
    head: [-20],
    legL: [-12, 0, -3],
    shinL: [22],
    footL: [28],
    legR: [-8, 0, 3],
    shinR: [20],
    footR: [28],
  },
  { ...hang, t: 1 },
];
// Hand events as each hand catches the new ledge: leap.lead and leap.trail
// in traversal.ts, plus the fade-in of the grip.
const events: [number, string][] = [
  [0.6, "hand"],
  [0.7, "hand"],
];
export const climb: { [name: string]: Source } = {
  // The leap up to the next ledge, the left hand leading, and its mirror.
  leapLeft: { seconds: 0.85, events, keys: leapUp },
  // The mirror starts and ends in the same hang, which is not symmetrical.
  leapRight: {
    seconds: 0.85,
    events,
    keys: leapUp.map((k, i) =>
      i && i < leapUp.length - 1 ? mirror(k) : { ...k },
    ),
  },
};
