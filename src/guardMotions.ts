import type { Clip } from "./clips";
import data from "./guardMotions.json";
import { names, type Quat, type Vec } from "./skeleton";

// The guards' running and fighting, baked from Quaternius's Universal
// Animation Library by tools/asset-pipeline/motions.ts.
type Baked = {
  seconds: number;
  loop: boolean;
  pace: number;
  contact?: number;
  frames: number[][];
};
const baked = data as { [name: string]: Baked };
function decode(name: string, b: Baked): Clip {
  // A loop's last frame leads back to its first.
  const span = b.loop ? b.frames.length : b.frames.length - 1;
  return {
    name,
    seconds: b.seconds,
    loop: b.loop,
    pace: b.pace,
    events: [],
    tracks: b.frames.map((f, i) => ({
      t: i / span,
      root: [f[0] / 1000, f[1] / 1000, f[2] / 1000] as Vec,
      q: names.map((_, j) => {
        const q = f.slice(3 + j * 4, 7 + j * 4),
          l = Math.hypot(...q);
        return q.map((v) => v / l) as Quat;
      }),
    })),
  };
}
export const guardClips = Object.fromEntries(
  Object.entries(baked).map(([name, b]) => [name, decode(name, b)]),
) as { [name: string]: Clip };
// The sword blows a guard takes turns with, and how far through each lands.
export const guardCuts = ["guardSlash", "guardCut"].map((clip) => ({
  clip,
  contact: baked[clip].contact!,
}));
// Off, the guards move as everyone else does.
export const guardStyle = { on: true };
