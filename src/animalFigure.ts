import { Build, finer, mix, tone, type Ring, type Tone } from "./loft";
import { reachTurns } from "./horseFigure";
import type { Vec } from "./skeleton";

// The wild animals, made in code as the horses are (src/horseFigure.ts): the
// bones, the body lofted about them, and the pose of each stride. No
// rendering here. Metres, feet at the origin, Y up, Z forward.
//
// How they go follows what was measured of the real ones. Animals of any size
// change gait at about the same Froude number, speed squared over leg length
// (Alexander and Jayes, 1983): a walk lands hind before fore on each side, a
// trot in crossed pairs, and flat out a deer or a fox gallops, gathering and
// stretching its back, while a rabbit bounds, both hind feet landing together
// ahead of where the fore ones were (Hildebrand, 1977).

export type Beast = "hind" | "stag" | "boar" | "fox" | "rabbit";
export const beasts: Beast[] = ["hind", "stag", "boar", "fox", "rabbit"];
export const beastBones = [
  "Body",
  "Fore",
  "Hind",
  "Neck",
  "Crest",
  "Head",
  "EarL",
  "EarR",
  "Tail",
  "TailTip",
  ...["L", "R"].flatMap((s) => [
    "Arm" + s,
    "Cannon" + s,
    "Hoof" + s,
    "Thigh" + s,
    "Gaskin" + s,
    "Hock" + s,
    "HindHoof" + s,
  ]),
];
const id: Record<string, number> = Object.fromEntries(
  beastBones.map((n, i) => [n, i]),
);
// Where each kind's joints are: (y, z), with x for those off the middle.
type Joints = {
  body: [number, number];
  fore: [number, number];
  hind: [number, number];
  neck: [number, number];
  crest: [number, number];
  head: [number, number];
  ear: Vec;
  tail: [number, number];
  tailTip: [number, number];
  // From the shoulder to the ground, and from the hip.
  arm: Vec;
  knee: [number, number];
  fetlock: [number, number];
  hip: Vec;
  stifle: [number, number];
  hock: [number, number];
  hindFetlock: [number, number];
  // How far apart the feet are, from the middle.
  stance: number;
};
// A ring of a leg, a neck or a head: y, z, half its width, half its depth,
// and its colour by name.
type Slice = [number, number, number, number, string?];
type Plan = {
  joints: Joints;
  // Along the back and belly: z, top, bottom, half width, ridge.
  trunk: [number, number, number, number, number][];
  neck: Slice[];
  head: Slice[];
  foreleg: Slice[];
  hindleg: Slice[];
  tail: Slice[];
  // Length and half width of an ear, how far it leans out, and how round.
  ear: [number, number, number];
  // Radius of an eye, and where it is.
  eye: [number, Vec];
  nose: [number, Vec];
  dyes: Record<string, string>;
  extra?: "antlers" | "tusks";
};
const deer = (stag: boolean): Plan => {
  const g = stag ? 1.06 : 1;
  return {
    joints: {
      body: [0.92, 0],
      fore: [0.94, 0.18],
      hind: [0.95, -0.24],
      neck: [1.02, 0.44],
      crest: [1.27, 0.64],
      head: [1.53, 0.785],
      ear: [0.06, 1.58, 0.755],
      tail: [1.0, -0.7],
      tailTip: [0.93, -0.75],
      arm: [0.1, 0.96, 0.36],
      knee: [0.42, 0.37],
      fetlock: [0.12, 0.36],
      hip: [0.105, 0.95, -0.44],
      stifle: [0.69, -0.34],
      hock: [0.47, -0.59],
      hindFetlock: [0.12, -0.55],
      stance: 0.095,
    },
    trunk: [
      [-0.75, 0.97, 0.94, 0.01, 0],
      [-0.72, 1.03, 0.85, 0.075, 0],
      [-0.64, 1.08, 0.77, 0.13, 0.05],
      [-0.52, 1.105, 0.72, 0.168, 0.1],
      [-0.38, 1.1, 0.69, 0.172, 0.12],
      [-0.22, 1.08, 0.66, 0.166, 0.1],
      [-0.05, 1.07, 0.632, 0.176, 0.08],
      [0.1, 1.078, 0.62, 0.178, 0.12],
      [0.24, 1.1, 0.618, 0.168 * g, 0.26],
      [0.36, 1.11, 0.64, 0.152 * g, 0.34],
      [0.46, 1.085, 0.69, 0.13 * g, 0.24],
      [0.54, 1.03, 0.77, 0.095 * g, 0.1],
      [0.585, 0.95, 0.86, 0.03, 0],
    ],
    neck: [
      [0.92, 0.36, 0.115 * g, 0.19 * g],
      [1.0, 0.46, 0.1 * g, 0.168 * g],
      [
        1.11,
        0.55,
        (stag ? 0.098 : 0.074) * g,
        (stag ? 0.16 : 0.125) * g,
        stag ? "mane" : "coat",
      ],
      [
        1.24,
        0.628,
        stag ? 0.092 : 0.061,
        stag ? 0.145 : 0.098,
        stag ? "mane" : "coat",
      ],
      [
        1.38,
        0.7,
        stag ? 0.078 : 0.055,
        stag ? 0.115 : 0.084,
        stag ? "mane" : "coat",
      ],
      [1.495, 0.755, 0.052, 0.072],
      [1.555, 0.79, 0.04, 0.05],
      [1.57, 0.81, 0.01, 0.015],
    ],
    head: [
      [1.6, 0.755, 0.012, 0.016],
      [1.592, 0.78, 0.044, 0.05],
      [1.567, 0.82, 0.06, 0.072],
      [1.532, 0.87, 0.0585, 0.074],
      [1.49, 0.925, 0.046, 0.06, "face"],
      [1.447, 0.98, 0.034, 0.045, "face"],
      [1.408, 1.03, 0.0295, 0.037, "face"],
      [1.38, 1.065, 0.03, 0.033, "muzzle"],
      [1.364, 1.087, 0.022, 0.022, "muzzle"],
      [1.358, 1.095, 0.004, 0.005, "muzzle"],
    ],
    foreleg: [
      [1.05, 0.3, 0.03, 0.06],
      [0.97, 0.335, 0.066, 0.115],
      [0.86, 0.365, 0.07, 0.115],
      [0.76, 0.375, 0.055, 0.08],
      [0.65, 0.375, 0.037, 0.05],
      [0.55, 0.373, 0.028, 0.035],
      [0.47, 0.373, 0.0245, 0.029, "leg"],
      [0.42, 0.374, 0.026, 0.03, "leg"],
      [0.37, 0.368, 0.02, 0.023, "leg"],
      [0.26, 0.363, 0.0165, 0.02, "leg"],
      [0.16, 0.361, 0.018, 0.0225, "leg"],
      [0.12, 0.363, 0.0215, 0.026, "leg"],
      [0.082, 0.376, 0.018, 0.022, "leg"],
      [0.056, 0.386, 0.0215, 0.027, "leg"],
      [0.05, 0.388, 0.0245, 0.031, "horn"],
      [0.004, 0.404, 0.028, 0.04, "horn"],
      [0, 0.404, 0.005, 0.006, "horn"],
    ],
    hindleg: [
      [1.05, -0.44, 0.03, 0.07],
      [0.97, -0.45, 0.08, 0.15],
      [0.87, -0.445, 0.096, 0.17],
      [0.77, -0.425, 0.09, 0.15],
      [0.69, -0.41, 0.07, 0.115],
      [0.62, -0.445, 0.05, 0.078],
      [0.55, -0.51, 0.034, 0.05],
      [0.49, -0.57, 0.027, 0.041, "leg"],
      [0.455, -0.59, 0.026, 0.038, "leg"],
      [0.4, -0.584, 0.021, 0.029, "leg"],
      [0.28, -0.567, 0.0175, 0.022, "leg"],
      [0.165, -0.552, 0.019, 0.024, "leg"],
      [0.12, -0.549, 0.0215, 0.027, "leg"],
      [0.082, -0.536, 0.018, 0.022, "leg"],
      [0.056, -0.526, 0.0215, 0.027, "leg"],
      [0.05, -0.524, 0.0245, 0.031, "horn"],
      [0.004, -0.508, 0.028, 0.04, "horn"],
      [0, -0.508, 0.005, 0.006, "horn"],
    ],
    tail: [
      [1.02, -0.7, 0.02, 0.025, "rump"],
      [0.985, -0.735, 0.026, 0.026, "rump"],
      [0.925, -0.758, 0.024, 0.022],
      [0.87, -0.765, 0.006, 0.007],
    ],
    ear: [0.165, 0.042, 0.95],
    eye: [0.0145, [0.051, 1.552, 0.86]],
    nose: [0.0085, [0.017, 1.388, 1.077]],
    dyes: {
      coat: stag ? "#734c32" : "#825739",
      under: "#b39a78",
      back: "#5f3c26",
      mane: "#54392a",
      face: stag ? "#80593c" : "#91694a",
      muzzle: "#2c211c",
      leg: "#75553c",
      horn: "#1d1816",
      rump: "#c3a878",
      inner: "#cdb79a",
      bone: "#8b7355",
    },
    extra: stag ? "antlers" : undefined,
  };
};
const plans: Record<Beast, Plan> = {
  hind: deer(false),
  stag: deer(true),
  // High in the shoulder and low behind, a wedge of a head, bristles along
  // the back.
  boar: {
    joints: {
      body: [0.56, 0],
      fore: [0.58, 0.16],
      hind: [0.56, -0.2],
      neck: [0.6, 0.4],
      crest: [0.6, 0.52],
      head: [0.6, 0.6],
      ear: [0.075, 0.76, 0.62],
      tail: [0.66, -0.6],
      tailTip: [0.52, -0.64],
      arm: [0.115, 0.5, 0.3],
      knee: [0.24, 0.31],
      fetlock: [0.075, 0.3],
      hip: [0.11, 0.52, -0.38],
      stifle: [0.38, -0.3],
      hock: [0.24, -0.47],
      hindFetlock: [0.075, -0.44],
      stance: 0.115,
    },
    trunk: [
      [-0.64, 0.63, 0.6, 0.015, 0],
      [-0.61, 0.7, 0.48, 0.1, 0.05],
      [-0.53, 0.765, 0.38, 0.165, 0.12],
      [-0.4, 0.805, 0.33, 0.19, 0.2],
      [-0.24, 0.825, 0.29, 0.198, 0.26],
      [-0.06, 0.85, 0.265, 0.208, 0.32],
      [0.1, 0.885, 0.258, 0.21, 0.4],
      [0.24, 0.905, 0.27, 0.202, 0.46],
      [0.36, 0.895, 0.305, 0.186, 0.44],
      [0.46, 0.86, 0.36, 0.162, 0.34],
      [0.54, 0.8, 0.44, 0.125, 0.2],
      [0.6, 0.7, 0.54, 0.05, 0],
    ],
    neck: [
      [0.6, 0.36, 0.165, 0.265],
      [0.605, 0.46, 0.15, 0.235],
      [0.61, 0.56, 0.128, 0.196],
      [0.61, 0.63, 0.105, 0.16],
      [0.61, 0.665, 0.03, 0.05],
    ],
    head: [
      [0.7, 0.56, 0.02, 0.03],
      [0.685, 0.6, 0.092, 0.115],
      [0.645, 0.67, 0.102, 0.13],
      [0.59, 0.745, 0.086, 0.112],
      [0.535, 0.82, 0.064, 0.086, "face"],
      [0.488, 0.89, 0.05, 0.064, "face"],
      [0.452, 0.95, 0.043, 0.052, "face"],
      [0.43, 0.988, 0.044, 0.05, "muzzle"],
      [0.42, 1.004, 0.045, 0.05, "disc"],
      [0.417, 1.008, 0.006, 0.007, "disc"],
    ],
    foreleg: [
      [0.62, 0.26, 0.04, 0.08],
      [0.54, 0.29, 0.082, 0.135],
      [0.44, 0.305, 0.08, 0.115],
      [0.35, 0.31, 0.056, 0.074],
      [0.28, 0.31, 0.04, 0.05, "leg"],
      [0.235, 0.311, 0.037, 0.045, "leg"],
      [0.18, 0.304, 0.03, 0.036, "leg"],
      [0.11, 0.3, 0.027, 0.033, "leg"],
      [0.075, 0.302, 0.031, 0.036, "leg"],
      [0.05, 0.31, 0.028, 0.034, "leg"],
      [0.045, 0.312, 0.031, 0.038, "horn"],
      [0.004, 0.326, 0.034, 0.047, "horn"],
      [0, 0.326, 0.006, 0.007, "horn"],
    ],
    hindleg: [
      [0.62, -0.38, 0.04, 0.09],
      [0.55, -0.385, 0.09, 0.15],
      [0.46, -0.38, 0.1, 0.155],
      [0.38, -0.365, 0.08, 0.125],
      [0.32, -0.4, 0.055, 0.08],
      [0.265, -0.452, 0.038, 0.054, "leg"],
      [0.235, -0.472, 0.035, 0.048, "leg"],
      [0.18, -0.462, 0.029, 0.036, "leg"],
      [0.11, -0.444, 0.027, 0.033, "leg"],
      [0.075, -0.44, 0.031, 0.036, "leg"],
      [0.05, -0.431, 0.028, 0.034, "leg"],
      [0.045, -0.429, 0.031, 0.038, "horn"],
      [0.004, -0.415, 0.034, 0.047, "horn"],
      [0, -0.415, 0.006, 0.007, "horn"],
    ],
    tail: [
      [0.68, -0.6, 0.016, 0.018],
      [0.62, -0.635, 0.012, 0.013],
      [0.54, -0.648, 0.01, 0.011],
      [0.47, -0.65, 0.016, 0.016, "back"],
      [0.41, -0.65, 0.004, 0.004, "back"],
    ],
    ear: [0.115, 0.046, 0.55],
    eye: [0.011, [0.073, 0.665, 0.755]],
    nose: [0.01, [0.016, 0.421, 1.004]],
    dyes: {
      coat: "#54402f",
      under: "#453527",
      back: "#241d19",
      mane: "#241d19",
      face: "#5e4a38",
      muzzle: "#3b2f29",
      disc: "#6d544b",
      leg: "#2a221e",
      horn: "#171412",
      rump: "#54402f",
      inner: "#5a483d",
      bone: "#d8cba8",
    },
    extra: "tusks",
  },
  // Light and long, on black stockings, with a brush as long as its back.
  fox: {
    joints: {
      body: [0.335, 0],
      fore: [0.34, 0.08],
      hind: [0.345, -0.1],
      neck: [0.365, 0.2],
      crest: [0.41, 0.255],
      head: [0.455, 0.295],
      ear: [0.036, 0.5, 0.285],
      tail: [0.365, -0.275],
      tailTip: [0.28, -0.46],
      arm: [0.042, 0.335, 0.165],
      knee: [0.165, 0.165],
      fetlock: [0.04, 0.16],
      hip: [0.044, 0.345, -0.18],
      stifle: [0.24, -0.135],
      hock: [0.15, -0.25],
      hindFetlock: [0.04, -0.225],
      stance: 0.04,
    },
    trunk: [
      [-0.295, 0.365, 0.35, 0.008, 0],
      [-0.28, 0.39, 0.305, 0.036, 0],
      [-0.24, 0.408, 0.275, 0.058, 0.05],
      [-0.17, 0.415, 0.262, 0.07, 0.08],
      [-0.08, 0.41, 0.25, 0.07, 0.06],
      [0.02, 0.405, 0.236, 0.075, 0.06],
      [0.1, 0.41, 0.23, 0.075, 0.12],
      [0.16, 0.416, 0.238, 0.07, 0.16],
      [0.21, 0.41, 0.262, 0.06, 0.1],
      [0.245, 0.39, 0.3, 0.04, 0],
      [0.26, 0.36, 0.33, 0.01, 0],
    ],
    neck: [
      [0.33, 0.165, 0.058, 0.08],
      [0.365, 0.207, 0.054, 0.072],
      [0.4, 0.243, 0.049, 0.062],
      [0.435, 0.275, 0.044, 0.053],
      [0.465, 0.302, 0.036, 0.04],
      [0.475, 0.315, 0.01, 0.012],
    ],
    head: [
      [0.492, 0.272, 0.01, 0.014],
      [0.489, 0.29, 0.043, 0.036],
      [0.476, 0.318, 0.054, 0.045],
      [0.462, 0.345, 0.046, 0.039],
      [0.447, 0.372, 0.029, 0.028, "face"],
      [0.435, 0.402, 0.019, 0.02, "face"],
      [0.427, 0.43, 0.0145, 0.0155, "face"],
      [0.424, 0.446, 0.011, 0.011, "muzzle"],
      [0.424, 0.453, 0.003, 0.003, "muzzle"],
    ],
    foreleg: [
      [0.375, 0.145, 0.014, 0.03],
      [0.34, 0.158, 0.03, 0.048],
      [0.29, 0.165, 0.03, 0.042],
      [0.24, 0.166, 0.021, 0.028],
      [0.195, 0.165, 0.0155, 0.0195, "leg"],
      [0.165, 0.165, 0.0145, 0.018, "leg"],
      [0.12, 0.161, 0.0125, 0.0145, "leg"],
      [0.065, 0.16, 0.012, 0.0145, "leg"],
      [0.04, 0.163, 0.0145, 0.0185, "leg"],
      [0.018, 0.176, 0.0165, 0.026, "leg"],
      [0.004, 0.18, 0.0155, 0.026, "leg"],
      [0, 0.18, 0.004, 0.005, "leg"],
    ],
    hindleg: [
      [0.385, -0.18, 0.014, 0.035],
      [0.35, -0.182, 0.036, 0.062],
      [0.3, -0.178, 0.04, 0.066],
      [0.245, -0.165, 0.032, 0.05],
      [0.2, -0.195, 0.021, 0.031],
      [0.165, -0.236, 0.0145, 0.021, "leg"],
      [0.147, -0.251, 0.0135, 0.02, "leg"],
      [0.11, -0.243, 0.0115, 0.0155, "leg"],
      [0.065, -0.23, 0.0115, 0.0145, "leg"],
      [0.04, -0.224, 0.014, 0.018, "leg"],
      [0.018, -0.21, 0.016, 0.026, "leg"],
      [0.004, -0.206, 0.015, 0.026, "leg"],
      [0, -0.206, 0.004, 0.005, "leg"],
    ],
    tail: [
      [0.375, -0.27, 0.016, 0.018],
      [0.36, -0.31, 0.024, 0.026],
      [0.33, -0.37, 0.043, 0.044],
      [0.29, -0.44, 0.052, 0.052],
      [0.245, -0.52, 0.049, 0.048],
      [0.21, -0.585, 0.037, 0.036, "tip"],
      [0.185, -0.635, 0.019, 0.018, "tip"],
      [0.175, -0.655, 0.003, 0.003, "tip"],
    ],
    ear: [0.082, 0.031, 0.32],
    eye: [0.0068, [0.0315, 0.476, 0.352]],
    nose: [0.0052, [0.004, 0.428, 0.449]],
    dyes: {
      coat: "#a95829",
      under: "#e0d3c0",
      back: "#9a4b20",
      mane: "#a95829",
      face: "#cf8a55",
      muzzle: "#1a1514",
      leg: "#2a1e19",
      horn: "#1a1514",
      rump: "#a95829",
      inner: "#e3d8c8",
      tip: "#e8e0d2",
      bone: "#ffffff",
    },
  },
  // Round-backed over long hind legs, all ears.
  rabbit: {
    joints: {
      body: [0.13, 0],
      fore: [0.12, 0.04],
      hind: [0.135, -0.04],
      neck: [0.145, 0.09],
      crest: [0.165, 0.108],
      head: [0.182, 0.12],
      ear: [0.015, 0.212, 0.112],
      tail: [0.115, -0.135],
      tailTip: [0.125, -0.15],
      arm: [0.024, 0.115, 0.078],
      knee: [0.055, 0.07],
      fetlock: [0.014, 0.078],
      hip: [0.03, 0.128, -0.075],
      stifle: [0.078, -0.012],
      hock: [0.036, -0.105],
      hindFetlock: [0.014, -0.03],
      stance: 0.028,
    },
    trunk: [
      [-0.148, 0.115, 0.1, 0.004, 0],
      [-0.138, 0.15, 0.06, 0.036, 0],
      [-0.112, 0.18, 0.038, 0.057, 0],
      [-0.075, 0.197, 0.034, 0.066, 0.05],
      [-0.03, 0.197, 0.037, 0.063, 0.05],
      [0.015, 0.184, 0.042, 0.055, 0.03],
      [0.055, 0.17, 0.05, 0.047, 0.02],
      [0.088, 0.16, 0.064, 0.038, 0],
      [0.108, 0.145, 0.09, 0.02, 0],
      [0.114, 0.13, 0.11, 0.004, 0],
    ],
    neck: [
      [0.125, 0.07, 0.038, 0.045],
      [0.146, 0.093, 0.034, 0.039],
      [0.166, 0.11, 0.03, 0.033],
      [0.18, 0.122, 0.024, 0.025],
      [0.186, 0.13, 0.006, 0.008],
    ],
    head: [
      [0.213, 0.1, 0.006, 0.008],
      [0.211, 0.111, 0.026, 0.026],
      [0.201, 0.13, 0.0315, 0.033],
      [0.189, 0.15, 0.028, 0.0305],
      [0.178, 0.168, 0.021, 0.0245, "face"],
      [0.17, 0.182, 0.0155, 0.018, "face"],
      [0.166, 0.19, 0.008, 0.009, "muzzle"],
      [0.165, 0.193, 0.002, 0.002, "muzzle"],
    ],
    foreleg: [
      [0.13, 0.07, 0.008, 0.018],
      [0.112, 0.076, 0.016, 0.024],
      [0.09, 0.077, 0.0145, 0.019],
      [0.068, 0.073, 0.0105, 0.013],
      [0.05, 0.071, 0.009, 0.011],
      [0.03, 0.075, 0.008, 0.0095],
      [0.014, 0.08, 0.0085, 0.012],
      [0.004, 0.089, 0.0085, 0.0165],
      [0, 0.089, 0.002, 0.003],
    ],
    hindleg: [
      [0.15, -0.072, 0.01, 0.026],
      [0.13, -0.07, 0.026, 0.048],
      [0.1, -0.06, 0.03, 0.05],
      [0.078, -0.045, 0.025, 0.038],
      [0.058, -0.066, 0.016, 0.022],
      [0.042, -0.095, 0.011, 0.014],
      [0.034, -0.103, 0.01, 0.0125],
      [0.024, -0.078, 0.0095, 0.0105],
      [0.015, -0.045, 0.0105, 0.011],
      [0.01, -0.02, 0.011, 0.01],
      [0.007, -0.002, 0.007, 0.006],
      [0.006, 0.004, 0.002, 0.002],
    ],
    tail: [
      [0.112, -0.132, 0.012, 0.012, "back"],
      [0.12, -0.147, 0.017, 0.018, "tip"],
      [0.137, -0.158, 0.016, 0.016, "tip"],
      [0.152, -0.158, 0.004, 0.004, "tip"],
    ],
    ear: [0.082, 0.0145, 0.22],
    eye: [0.0062, [0.0265, 0.2, 0.147]],
    nose: [0.002, [0.003, 0.169, 0.191]],
    dyes: {
      coat: "#80694f",
      under: "#b8a88f",
      back: "#69543e",
      mane: "#80694f",
      face: "#8d765b",
      muzzle: "#4d3b32",
      leg: "#8d765b",
      horn: "#6a5844",
      rump: "#8d765b",
      inner: "#b59483",
      tip: "#ece6da",
      bone: "#ffffff",
    },
  },
};
export type BeastRig = {
  name: string;
  parent: number;
  at: Vec;
  offset: Vec;
}[];
const rigs = new Map<Beast, BeastRig>();
export function beastRig(kind: Beast): BeastRig {
  let rig = rigs.get(kind);
  if (rig) return rig;
  const j = plans[kind].joints,
    mid = ([y, z]: [number, number]): Vec => [0, y, z];
  const at: Record<string, [string, Vec]> = {
    Body: ["", mid(j.body)],
    Fore: ["Body", mid(j.fore)],
    Hind: ["Body", mid(j.hind)],
    Neck: ["Fore", mid(j.neck)],
    Crest: ["Neck", mid(j.crest)],
    Head: ["Crest", mid(j.head)],
    EarL: ["Head", [-j.ear[0], j.ear[1], j.ear[2]]],
    EarR: ["Head", j.ear],
    Tail: ["Hind", mid(j.tail)],
    TailTip: ["Tail", mid(j.tailTip)],
  };
  for (const [s, k] of [
    ["L", -1],
    ["R", 1],
  ] as const) {
    const x = (v: number) => v * k;
    at["Arm" + s] = ["Fore", [x(j.arm[0]), j.arm[1], j.arm[2]]];
    at["Cannon" + s] = ["Arm" + s, [x(j.stance), ...j.knee]];
    at["Hoof" + s] = ["Cannon" + s, [x(j.stance), ...j.fetlock]];
    at["Thigh" + s] = ["Hind", [x(j.hip[0]), j.hip[1], j.hip[2]]];
    at["Gaskin" + s] = ["Thigh" + s, [x(j.hip[0]), ...j.stifle]];
    at["Hock" + s] = ["Gaskin" + s, [x(j.stance), ...j.hock]];
    at["HindHoof" + s] = ["Hock" + s, [x(j.stance), ...j.hindFetlock]];
  }
  rig = beastBones.map((name) => {
    const [parent, p] = at[name],
      from = parent ? at[parent][1] : [0, 0, 0];
    return {
      name,
      parent: parent ? id[parent] : -1,
      at: p,
      offset: p.map((v, i) => v - from[i]) as Vec,
    };
  });
  rigs.set(kind, rig);
  return rig;
}
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
// The body of a kind. `detail` 1 is for close by, 0 for further off.
export function beastGeometry(kind: Beast, detail = 1) {
  const plan = plans[kind],
    j = plan.joints,
    b = new Build(id),
    dye = Object.fromEntries(
      Object.entries(plan.dyes).map(([k, v]) => [k, tone(v)]),
    ) as Record<string, Tone>,
    coat = (n?: string) => dye[n ?? "coat"] ?? dye.coat,
    round = (n: number) => (detail ? n : Math.max(5, Math.round(n * 0.55))),
    fine = detail ? 2 : 1,
    size = j.arm[1];
  b.hide = 0.07;
  // The trunk, the back darker and the belly paler.
  b.tube(
    finer(
      plan.trunk.map(([z, top, low, rx, ridge]): Ring => {
        const k = clamp((z - j.hind[1]) / (j.fore[1] - j.hind[1]));
        return {
          at: [0, (top + low) / 2, z],
          rx,
          ry: (top - low) / 2,
          tone: z < j.tail[1] + size * 0.13 && dye.rump ? dye.rump : dye.coat,
          under: dye.under,
          ridge,
          bones:
            k < 0.5
              ? mix("Hind", "Body", k * 2)
              : mix("Body", "Fore", k * 2 - 1),
        };
      }),
      fine,
    ),
    round(20),
  );
  const trunkEnd = b.positions.length / 3;
  // A stripe down the back: bristles on a boar.
  {
    const lift = kind === "boar" ? 0.028 : size * 0.006,
      wide = kind === "boar" ? 0.03 : size * 0.05;
    b.tube(
      finer(
        plan.trunk.slice(2, -2).map(([z, top, , , ridge], i, all): Ring => {
          const k = clamp((z - j.hind[1]) / (j.fore[1] - j.hind[1]));
          return {
            at: [0, top - size * 0.014, z],
            rx: wide * (1 - ridge * 0.4),
            // Sunk into the back at either end.
            ry:
              i && i + 1 < all.length
                ? size * 0.012 + lift * smooth((z + size * 0.6) / size)
                : size * 0.004,
            tone: dye.back,
            bones:
              k < 0.5
                ? mix("Hind", "Body", k * 2)
                : mix("Body", "Fore", k * 2 - 1),
          };
        }),
        fine,
      ),
      round(8),
    );
  }
  const along = (y: number, z: number): [string, number][] => {
    // How far up the neck a point is, by the joints it lies between.
    const between = (a: [number, number], c: [number, number]) => {
      const dy = c[0] - a[0],
        dz = c[1] - a[1];
      return ((y - a[0]) * dy + (z - a[1]) * dz) / (dy * dy + dz * dz);
    };
    const u = between(j.neck, j.crest);
    if (u < 0.5) return mix("Fore", "Neck", smooth(u + 0.55));
    const w = between(j.crest, j.head);
    return w < 0.5
      ? mix("Neck", "Crest", smooth(w + 0.5))
      : mix("Crest", "Head", smooth(w - 0.35));
  };
  b.tube(
    finer(
      plan.neck.map(([y, z, rx, ry, c], i): Ring => ({
        at: [0, y, z],
        rx,
        ry,
        tone: coat(c),
        under: c === "mane" ? undefined : dye.under,
        ridge: i < plan.neck.length - 2 ? (kind === "boar" ? 0.4 : 0.25) : 0,
        bones: along(y, z),
      })),
      fine,
    ),
    round(16),
  );
  b.tube(
    finer(
      plan.head.map(([y, z, rx, ry, c]): Ring => ({
        at: [0, y, z],
        rx,
        ry,
        tone: coat(c),
        under:
          c === "muzzle" || c === "disc" || kind === "boar"
            ? undefined
            : dye.under,
        bones: [["Head", 1]],
      })),
      fine,
    ),
    round(14),
    180,
    2.25,
  );
  // Legs, each ring carried by the joints it is near.
  const limb = (
    rings: Slice[],
    top: string,
    chain: [string, number][],
    x: number,
    x1: number,
    k: number,
  ) => {
    const list = rings.map(([y, z, rx, ry, c]): Ring => {
      let bones: [string, number][];
      const first = chain[0][1];
      if (y > first - size * 0.32 && y > chain[1][1] + size * 0.08) {
        const t = smooth((first + size * 0.1 - y) / (size * 0.36));
        bones = mix(top, chain[0][0], clamp(t, 0, 1));
      } else {
        let i = 0;
        while (i + 1 < chain.length && y < chain[i + 1][1]) i++;
        // Bent over a little way either side of a joint.
        const soft = size * 0.035,
          next = chain[i + 1],
          down = next ? smooth((next[1] + soft - y) / (2 * soft)) : 0,
          up = i > 0 ? smooth((y - chain[i][1] + soft) / (2 * soft)) : 0;
        bones =
          down > 0 && next
            ? mix(chain[i][0], next[0], down)
            : up > 0
              ? mix(chain[i][0], chain[i - 1][0], up)
              : [[chain[i][0], 1]];
      }
      const t = clamp((y - chain[1][1]) / (first - chain[1][1]));
      return {
        at: [k * (x1 + (x - x1) * t), y, z],
        rx,
        ry,
        tone: coat(c),
        bones,
      };
    });
    const hoof = rings.findIndex((r) => r[4] === "horn"),
      cut = hoof > 0 ? hoof : list.length;
    b.tube([...finer(list.slice(0, cut), fine), ...list.slice(cut)], round(10));
  };
  for (const [s, k] of [
    ["L", -1],
    ["R", 1],
  ] as const) {
    limb(
      plan.foreleg,
      "Fore",
      [
        ["Arm" + s, j.arm[1]],
        ["Cannon" + s, j.knee[0]],
        ["Hoof" + s, j.fetlock[0]],
      ],
      j.arm[0],
      j.stance,
      k,
    );
    limb(
      plan.hindleg,
      "Hind",
      [
        ["Thigh" + s, j.hip[1]],
        ["Gaskin" + s, j.stifle[0]],
        ["Hock" + s, j.hock[0]],
        ["HindHoof" + s, j.hindFetlock[0]],
      ],
      j.hip[0],
      j.stance,
      k,
    );
    // An ear: a leaf curled into a cup, paler inside.
    const [long, wide, lean] = plan.ear,
      ear: [number, number][] = [
        [-0.08, 0.5],
        [0.12, 0.86],
        [0.35, 1],
        [0.62, 0.82],
        [0.85, 0.45],
        [1, 0.05],
      ];
    for (const [inside, c] of [
      [0, coat(kind === "boar" ? "back" : undefined)],
      [1, dye.inner],
    ] as const)
      b.tube(
        ear.map(([u, w]) => ({
          at: [
            k * (j.ear[0] + Math.sin(lean) * long * u),
            j.ear[1] + Math.cos(lean) * long * u,
            j.ear[2] - long * 0.08 * u + (inside ? wide * 0.22 : 0),
          ] as Vec,
          rx: wide * w * (inside ? 0.68 : 1),
          ry: wide * w * (inside ? 0.2 : 0.34),
          tone: c,
          bones: [["Ear" + s, 1]] as [string, number][],
        })),
        round(8),
      );
    const bead = ([r, p]: [number, Vec], c: Tone, sides: number) =>
      b.tube(
        [-1, -0.7, 0, 0.7, 1].map((u) => ({
          at: [k * p[0], p[1] + u * r, p[2]] as Vec,
          rx: Math.sqrt(1 - u * u) * r + r * 0.04,
          ry: Math.sqrt(1 - u * u) * r + r * 0.04,
          tone: c,
          bones: [["Head", 1]] as [string, number][],
        })),
        sides,
      );
    b.hide = 0;
    bead(plan.eye, tone("#0e0a08"), round(8));
    if (detail) bead(plan.nose, tone("#120d0b"), 6);
    const rod = (points: [number, number, number, number][], c: Tone) =>
      b.tube(
        finer(
          points.map(([x, y, z, r]) => ({
            at: [
              k * x,
              y + (kind === "stag" ? 0.08 : 0),
              z + (kind === "stag" ? 0.045 : 0),
            ] as Vec,
            rx: r,
            ry: r,
            tone: c,
            bones: [["Head", 1]] as [string, number][],
          })),
          fine,
        ),
        round(7),
      );
    if (plan.extra === "antlers") {
      // The beam sweeping back, out and up, with its points off the front.
      const bone = dye.bone,
        tip = tone("#cbb994");
      rod(
        [
          [0.034, 1.5, 0.75, 0.021],
          [0.05, 1.57, 0.73, 0.019],
          [0.115, 1.69, 0.665, 0.0175],
          [0.215, 1.82, 0.62, 0.016],
          [0.29, 1.98, 0.63, 0.015],
          [0.31, 2.12, 0.68, 0.012],
          [0.29, 2.24, 0.73, 0.003],
        ],
        bone,
      );
      for (const [from, by, out] of [
        [
          [0.05, 1.57, 0.73],
          [0.07, 1.6, 0.86],
          [0.08, 1.71, 0.95],
        ],
        [
          [0.075, 1.62, 0.705],
          [0.13, 1.66, 0.81],
          [0.15, 1.78, 0.875],
        ],
        [
          [0.2, 1.8, 0.625],
          [0.25, 1.83, 0.74],
          [0.25, 1.95, 0.81],
        ],
        [
          [0.305, 2.05, 0.65],
          [0.38, 2.15, 0.62],
          [0.4, 2.27, 0.65],
        ],
        [
          [0.31, 2.1, 0.67],
          [0.23, 2.2, 0.64],
          [0.21, 2.31, 0.67],
        ],
      ])
        rod(
          [
            [from[0], from[1], from[2], 0.0125],
            [by[0], by[1], by[2], 0.0105],
            [out[0], out[1], out[2], 0.002],
          ],
          tip,
        );
    }
    if (plan.extra === "tusks")
      rod(
        [
          [0.04, 0.475, 0.915, 0.009],
          [0.062, 0.485, 0.935, 0.0085],
          [0.07, 0.52, 0.945, 0.006],
          [0.066, 0.55, 0.935, 0.0015],
        ],
        dye.bone,
      );
    b.hide = 0.07;
  }
  b.tube(
    finer(
      plan.tail.map(([y, z, rx, ry, c]): Ring => {
        const t = clamp(
          Math.hypot(y - j.tail[0], z - j.tail[1]) /
            (Math.hypot(j.tailTip[0] - j.tail[0], j.tailTip[1] - j.tail[1]) *
              1.2),
        );
        return {
          at: [0, y, z],
          rx,
          ry,
          tone: coat(c),
          bones: mix("Tail", "TailTip", smooth(t * 1.6 - 0.6)),
        };
      }),
      fine,
    ),
    round(10),
  );
  // Where a limb or the neck runs into the trunk the light is carried over from
  // the one to the other, so no line shows between them.
  const g = b.finish(),
    { positions: p, normals: n } = g,
    rings = plan.trunk;
  for (let v = trunkEnd; v < p.length / 3; v++) {
    const q = v * 3,
      z = p[q + 2];
    let i = 0;
    while (i + 2 < rings.length && z > rings[i + 1][0]) i++;
    const a = rings[i],
      c = rings[i + 1],
      t = clamp((z - a[0]) / (c[0] - a[0])),
      at = (m: number) => a[m] + (c[m] - a[m]) * t,
      cy = (at(1) + at(2)) / 2,
      ry = (at(1) - at(2)) / 2,
      rx = at(3),
      dx = p[q] / rx,
      dy = (p[q + 1] - cy) / ry,
      f = Math.hypot(dx, dy),
      w = z > a[0] && z < c[0] ? smooth((1.32 - f) / 0.3) : 0;
    if (!w) continue;
    const slope = -((c[3] - a[3]) / (c[0] - a[0])) * 0.7,
      nx = dx / rx,
      ny = dy / ry,
      l = Math.hypot(nx, ny) || 1,
      m = [nx / l, ny / l, slope].map((u, k) => n[q + k] * (1 - w) + u * w),
      r = Math.hypot(m[0], m[1], m[2]) || 1;
    for (let k = 0; k < 3; k++) n[q + k] = m[k] / r;
  }
  return g;
}

// ---- How they go ----
export type Gait = {
  // Metres a stride covers and the share of it that each foot is down.
  stride: number;
  duty: number;
  lift: number;
  // When each foot lands: left hind, right hind, left fore, right fore.
  legs: [number, number, number, number];
  // The body's rise and fall, how often, and its rock.
  bob: number;
  beats: number;
  rock: number;
  // Degrees that the back opens and closes.
  flex: number;
};
type Going = {
  // The gaits, and the speeds at which one gives way to the next.
  walk: Gait;
  trot: Gait;
  gallop: Gait;
  changes: [number, number];
};
const lateral: Gait["legs"] = [0, 0.5, 0.25, 0.75],
  pairs: Gait["legs"] = [0, 0.5, 0.5, 0],
  rotary: Gait["legs"] = [0, 0.1, 0.55, 0.45],
  bounding: Gait["legs"] = [0, 0.03, 0.46, 0.56];
const ways: Record<Beast, Going> = {
  hind: {
    walk: {
      stride: 1.35,
      duty: 0.62,
      lift: 0.1,
      legs: lateral,
      bob: 0.01,
      beats: 2,
      rock: 0.7,
      flex: 0,
    },
    trot: {
      stride: 2.3,
      duty: 0.36,
      lift: 0.17,
      legs: pairs,
      bob: 0.04,
      beats: 2,
      rock: 0.5,
      flex: 0,
    },
    gallop: {
      stride: 4.7,
      duty: 0.17,
      lift: 0.27,
      legs: rotary,
      bob: 0.1,
      beats: 1,
      rock: 6,
      flex: 13,
    },
    changes: [1.9, 5],
  },
  stag: {
    walk: {
      stride: 1.42,
      duty: 0.62,
      lift: 0.1,
      legs: lateral,
      bob: 0.01,
      beats: 2,
      rock: 0.7,
      flex: 0,
    },
    trot: {
      stride: 2.45,
      duty: 0.36,
      lift: 0.17,
      legs: pairs,
      bob: 0.045,
      beats: 2,
      rock: 0.5,
      flex: 0,
    },
    gallop: {
      stride: 4.8,
      duty: 0.18,
      lift: 0.26,
      legs: rotary,
      bob: 0.09,
      beats: 1,
      rock: 5.5,
      flex: 11,
    },
    changes: [1.95, 5],
  },
  boar: {
    walk: {
      stride: 0.86,
      duty: 0.62,
      lift: 0.055,
      legs: lateral,
      bob: 0.008,
      beats: 2,
      rock: 0.8,
      flex: 0,
    },
    trot: {
      stride: 1.45,
      duty: 0.38,
      lift: 0.09,
      legs: pairs,
      bob: 0.028,
      beats: 2,
      rock: 0.8,
      flex: 0,
    },
    gallop: {
      stride: 2.5,
      duty: 0.2,
      lift: 0.14,
      legs: rotary,
      bob: 0.055,
      beats: 1,
      rock: 8,
      flex: 8,
    },
    changes: [1.4, 3.9],
  },
  fox: {
    walk: {
      stride: 0.66,
      duty: 0.6,
      lift: 0.04,
      legs: lateral,
      bob: 0.004,
      beats: 2,
      rock: 0.6,
      flex: 0,
    },
    trot: {
      stride: 1.05,
      duty: 0.38,
      lift: 0.065,
      legs: pairs,
      bob: 0.014,
      beats: 2,
      rock: 0.4,
      flex: 0,
    },
    gallop: {
      stride: 2.35,
      duty: 0.17,
      lift: 0.1,
      legs: rotary,
      bob: 0.05,
      beats: 1,
      rock: 7,
      flex: 19,
    },
    changes: [1.15, 3.8],
  },
  // Every pace of a rabbit's is a hop, longer the faster it goes.
  rabbit: {
    walk: {
      stride: 0.3,
      duty: 0.46,
      lift: 0.03,
      legs: bounding,
      bob: 0.022,
      beats: 1,
      rock: 9,
      flex: 14,
    },
    trot: {
      stride: 0.62,
      duty: 0.3,
      lift: 0.05,
      legs: bounding,
      bob: 0.045,
      beats: 1,
      rock: 11,
      flex: 20,
    },
    gallop: {
      stride: 1.45,
      duty: 0.16,
      lift: 0.075,
      legs: bounding,
      bob: 0.085,
      beats: 1,
      rock: 13,
      flex: 28,
    },
    changes: [0.8, 2.6],
  },
};
export type GaitName = "walk" | "trot" | "gallop";
export const paceOf = (kind: Beast, speed: number): GaitName => {
  const [a, b] = ways[kind].changes;
  return speed < a ? "walk" : speed < b ? "trot" : "gallop";
};
export const gaitOf = (kind: Beast, name: GaitName) => ways[kind][name];
// What an animal is doing with itself, each 0 to 1 but as said.
export type Bearing = {
  speed: number;
  gait: GaitName;
  // Where in the stride it is, 0 to 1, and seconds, for its breathing.
  phase: number;
  time: number;
  // Head down to feed; up and stock still; lying down.
  graze: number;
  alert: number;
  lie: number;
  // Fallen on its side: the head and the legs let go.
  fall?: number;
  // Which way its head is turned from its body's way, in radians, and how
  // hard it is turning.
  look: number;
  turn: number;
  // How far each foot's ground is over or under its own, in metres: left
  // hind, right hind, left fore, right fore.
  ground?: [number, number, number, number];
};
export type BeastPose = {
  // Turn about X, Y and Z of each bone, in degrees.
  x: number[];
  y: number[];
  z: number[];
  rise: number;
  // How far each shoulder blade slides on the ribs, left and right, to let
  // the foreleg reach: up and forward, in metres.
  slide: [number, number, number, number];
};
export const stillBeast = (): BeastPose => ({
  x: beastBones.map(() => 0),
  y: beastBones.map(() => 0),
  z: beastBones.map(() => 0),
  rise: 0,
  slide: [0, 0, 0, 0],
});
const deg = 180 / Math.PI;
// How each carries its head: turns of the neck, crest and head in degrees to
// feed, and to look up.
const heads: Record<Beast, { down: Vec; up: Vec; nod: number }> = {
  hind: { down: [100, 20, -75], up: [-12, -8, 12], nod: 4 },
  stag: { down: [98, 20, -72], up: [-10, -6, 8], nod: 4 },
  boar: { down: [20, 18, 16], up: [-9, -7, -4], nod: 2 },
  fox: { down: [82, 26, -56], up: [-16, -12, 14], nod: 2 },
  rabbit: { down: [84, 20, -54], up: [-26, -16, 22], nod: 0 },
};
// How the parts of a leg are turned, lying down, from the shoulder or hip.
const folded = { fore: [-58, 92, 120], hind: [-48, 22, -78, -60] };
// The same for one fallen on its side: out before it, a little bent, one of
// each pair further than the other.
const slack = { fore: [-20, 24, 52], hind: [10, -14, 16, 44] };
// How far each tips its body to feed, in degrees.
const lowers: Record<Beast, number> = {
  hind: 9,
  stag: 9,
  boar: 7,
  fox: 8,
  rabbit: 7,
};
const chains = new Map<
  Beast,
  Record<"fore" | "hind", { links: [number, number][]; fold: number[] }>
>();
function chainOf(kind: Beast) {
  let c = chains.get(kind);
  if (!c) {
    const j = plans[kind].joints,
      link = (a: [number, number], b: [number, number]): [number, number] => [
        b[0] - a[0],
        b[1] - a[1],
      ],
      arm: [number, number] = [j.arm[1], j.arm[2]],
      hip: [number, number] = [j.hip[1], j.hip[2]];
    c = {
      fore: {
        links: [link(arm, j.knee), link(j.knee, j.fetlock)],
        fold: [-0.5, 1.5],
      },
      hind: {
        links: [
          link(hip, j.stifle),
          link(j.stifle, j.hock),
          link(j.hock, j.hindFetlock),
        ],
        fold: [-0.75, 1.75, -0.9],
      },
    };
    chains.set(kind, c);
  }
  return c;
}
// A foreleg out straight, less a little so the knee never locks.
function foreleg(kind: Beast) {
  const { knee, fetlock, arm } = plans[kind].joints;
  return (
    (Math.hypot(arm[1] - knee[0], arm[2] - knee[1]) +
      Math.hypot(knee[0] - fetlock[0], knee[1] - fetlock[1])) *
    0.995
  );
}
export function beastPose(kind: Beast, out: BeastPose, i: Bearing) {
  const g = ways[kind][i.gait],
    j = plans[kind].joints,
    { x, y, z } = out,
    v = Math.abs(i.speed),
    size = j.arm[1],
    // In from standing as it moves off.
    going = smooth(v / (size * 0.5)),
    wave = (n: number, at = 0) => Math.sin(2 * Math.PI * (i.phase * n + at)),
    lie = kind === "rabbit" ? 0 : i.lie * (1 - going),
    fall = smooth(i.fall ?? 0);
  x.fill(0);
  y.fill(0);
  z.fill(0);
  // Slower than its gait's own pace it takes shorter steps, not slower feet.
  const reach = g.duty * g.stride,
    run = i.gait === "gallop" || kind === "rabbit" ? going : 0,
    rock =
      run * g.rock * wave(1, 0.65) +
      (1 - run) * going * g.rock * wave(g.beats, 0.1);
  out.rise =
    going *
      (kind === "rabbit"
        ? g.bob * (0.42 + 0.5 * wave(1, 0.93))
        : g.bob * (wave(g.beats, run > 0 ? 0.93 : 0.05) - 0.6)) +
    size * 0.004 * Math.sin(i.time * 1.9) * (1 - going) -
    lie * size * 0.6;
  // To reach the ground it leans down over its forelegs.
  const lean = i.graze * (1 - going) * lowers[kind],
    tip = rock + lean;
  x[id.Body] = tip;
  // The back gathers as the hind feet come forward and opens as they drive.
  const flex = run * g.flex * wave(1, 0.44);
  x[id.Fore] = flex * 0.8 + lean;
  x[id.Hind] = -flex;
  const h = heads[kind],
    up = i.alert * (1 - i.graze),
    down = i.graze,
    nod = going * h.nod * wave(i.gait === "walk" ? 2 : 1, 0.3),
    out2 =
      run *
      (kind === "rabbit" ? 10 : kind === "boar" ? 6 : 20) *
      (i.gait === "gallop" ? 1 : 0.4),
    chew =
      down * 1.6 * Math.sin(i.time * 7) * Math.max(0, Math.sin(i.time * 0.8)),
    turned = Math.max(-1.7, Math.min(1.7, i.look)) * deg;
  for (const [k, b] of (["Neck", "Crest", "Head"] as const).entries())
    x[id[b]] =
      down * h.down[k] +
      up * h.up[k] +
      out2 * [0.9, 0.2, -0.7][k] -
      // Held level against the back's own heave.
      (rock + flex * 0.8) * [0.5, 0.2, 0.15][k] +
      nod * [0.6, 0.3, -0.5][k] +
      (k === 2 ? chew : 0) +
      lie * [-6, -4, 4][k] +
      fall * (kind === "boar" ? [6, 5, 4] : [34, 12, -14])[k];
  y[id.Neck] = turned * 0.38 + i.turn * 8;
  y[id.Crest] = turned * 0.34 + i.turn * 6;
  y[id.Head] = turned * 0.28 + i.turn * 3;
  y[id.Fore] = i.turn * 5;
  y[id.Hind] = -i.turn * 6;
  // Ears go to whatever it is looking at, flick at flies, and lie back when
  // it runs.
  const flat = run * (kind === "rabbit" ? 62 : 38),
    flick = (n: number) =>
      Math.max(0, Math.sin(i.time * 1.3 + n * 2.1) - 0.9) *
      10 *
      22 *
      (1 - going);
  for (const [n, b] of [id.EarL, id.EarR].entries()) {
    const k = n ? 1 : -1;
    x[b] = -flat + up * 8;
    y[b] =
      k * (flick(n) - up * 24) +
      (1 - up) * 12 * Math.sin(i.time * 0.5 + n * 1.7);
    z[b] = up * k * 10;
  }
  if (kind === "fox") {
    // The brush streams out behind it running and hangs when it stands.
    x[id.Tail] =
      -going * 16 + (1 - going) * -30 + lie * 40 + 4 * Math.sin(i.time * 0.9);
    x[id.TailTip] = -going * 8 + (1 - going) * -8 + going * 6 * wave(1, 0.1);
    y[id.Tail] = 7 * Math.sin(i.time * 0.7) + going * 6 * wave(1, 0.3);
    y[id.TailTip] = 8 * Math.sin(i.time * 0.7 - 0.7);
  } else if (kind === "boar") {
    // Straight up when it runs.
    x[id.Tail] = 95 * run + 6 * Math.sin(i.time * 1.4);
    y[id.Tail] =
      (1 - run) *
      22 *
      Math.sin(i.time * 3.1) *
      Math.max(0, Math.sin(i.time * 0.6));
  } else {
    // A deer's lifts to show its rump when it takes fright.
    x[id.Tail] = (kind === "rabbit" ? 10 : 70) * Math.max(run, up * 0.35);
    y[id.Tail] =
      (1 - run) *
      16 *
      Math.sin(i.time * 6) *
      Math.max(0, Math.sin(i.time * 0.55 + 1) - 0.6);
  }
  const by = tip / deg,
    cb = Math.cos(by),
    sb = Math.sin(by),
    legs = chainOf(kind),
    rig = beastRig(kind);
  for (let n = 0; n < 4; n++) {
    const which = n < 2 ? "hind" : "fore",
      s = n % 2 ? "R" : "L",
      u = (((i.phase - g.legs[n]) % 1) + 1) % 1,
      top = rig[id[(which === "fore" ? "Arm" : "Thigh") + s]].at,
      rest = which === "fore" ? j.fetlock : j.hindFetlock;
    let along: number,
      lift = 0,
      curl = 0;
    if (u < g.duty) {
      along = 0.5 - u / g.duty;
      curl = 30 * smooth((u / g.duty - 0.7) / 0.3);
    } else {
      const k = (u - g.duty) / (1 - g.duty);
      along = -0.5 + smooth(k);
      lift =
        Math.sin(Math.PI * Math.min(1, k * 1.05) ** 0.85) *
        g.lift *
        (kind === "rabbit" && which === "hind" ? 0.45 : 1);
      curl = Math.sin(Math.PI * k ** 0.7) * 48 + 30 * (1 - smooth(k / 0.4));
    }
    curl *= going;
    const heel = (curl / deg) * rest[0] * 0.35;
    const fy = rest[0] + lift * going + heel + (i.ground?.[n] ?? 0) * (1 - lie),
      fz = rest[1] + along * reach * going * Math.sign(i.speed || 1);
    const bent = which === "fore" ? x[id.Fore] : x[id.Hind],
      base = which === "fore" ? j.fore : j.hind,
      // Where the leg hangs from, the body rocked and the back bent.
      a = by + bent / deg,
      ca = Math.cos(a),
      sa = Math.sin(a),
      py = base[0] - j.body[0],
      pz = base[1] - j.body[1],
      jy =
        j.body[0] +
        out.rise +
        py * cb -
        pz * sb +
        (top[1] - base[0]) * ca -
        (top[2] - base[1]) * sa,
      jz =
        j.body[1] +
        py * sb +
        pz * cb +
        (top[1] - base[0]) * sa +
        (top[2] - base[1]) * ca,
      dy = fy - jy,
      dz = fz - jz,
      ly = dy * ca + dz * sa,
      lz = -dy * sa + dz * ca,
      off = Math.hypot(ly, lz),
      over = which === "fore" ? Math.max(0, off - foreleg(kind)) / off : 0,
      turns = reachTurns(
        legs[which],
        ly * (1 - over),
        lz * (1 - over),
        which === "hind" ? -18 : 0,
        // A rabbit's are folded as it stands.
        kind === "rabbit" ? (which === "hind" ? 42 : 80) : 98,
      ),
      links =
        which === "fore"
          ? ["Arm", "Cannon", "Hoof"]
          : ["Thigh", "Gaskin", "Hock", "HindHoof"];
    // A rabbit's thigh never comes up past its back.
    if (kind === "rabbit" && which === "hind")
      turns[0] = Math.max(turns[0], -26 - tip - bent);
    // How each part is turned in all; lying down, the legs fold under it.
    if (which === "fore") {
      out.slide[(n - 2) * 2] = ly * over;
      out.slide[(n - 2) * 2 + 1] = lz * over;
    }
    let total = tip + bent,
      last = total;
    for (let k = 0; k <= turns.length; k++) {
      total = k < turns.length ? total + turns[k] : curl;
      const down = total + (folded[which][k] - total) * lie,
        now =
          down +
          (slack[which][k] + (n % 2 ? 9 : -7) * (k < 2 ? 1 : -0.6) - down) *
            fall;
      x[id[links[k] + s]] = now - last;
      last = now;
    }
  }
  return out;
}
