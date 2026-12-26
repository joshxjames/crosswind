// Fog with height: a high thin haze and a low mist that pools in the
// streets and the river valley, lit by the sun through a Henyey-Greenstein
// phase so that it glows gold towards a low sun and stays cool away from it.
// Pure arithmetic, shared by the material fog (src/sky.ts), the sky dome and
// the ray-marched fog pass (src/volumetricFog.ts); the GLSL below mirrors it.
import { smooth, type Sky } from "./daylight";
import type { Quality } from "./quality";

export type FogLayers = {
  // Haze: density per metre at the ground and how fast it thins with
  // height (per metre).
  haze: number;
  hazeFalloff: number;
  // Mist: denser at the ground, gone within a storey or two.
  mist: number;
  mistFalloff: number;
  // Ground height the layers are measured from.
  base: number;
  // Henyey-Greenstein asymmetry: how strongly the fog scatters forward.
  g: number;
  // How much bluer the haze looks with the sun behind you, 0 to 1.
  cool: number;
};

// The Henyey-Greenstein phase, per steradian: `mu` is the cosine between the
// view ray and the direction to the light.
export function hg(mu: number, g: number) {
  const g2 = g * g;
  return (1 - g2) / (4 * Math.PI * Math.pow(1 + g2 - 2 * g * mu, 1.5));
}
// The glow's shape round the sun, 1 looking straight at it: a tight forward
// lobe and a broad one, so a low sun warms half the sky's haze.
export function sunward(mu: number) {
  const sharp = hg(mu, 0.78) / hg(1, 0.78),
    broad = hg(mu, 0.35) / hg(1, 0.35);
  return 0.6 * sharp + 0.4 * broad;
}
// The fog's layers for the hour and the rain. `haze` is the density the sky
// look already gives (daylight.ts skyLook), which carries rain and dusk.
export function fogLayers(s: Sky, rain: number, haze: number): FogLayers {
  const hour = ((s.hour % 24) + 24) % 24;
  // Mist gathers before dawn and burns off by mid morning; a lighter one
  // settles in the evening and lies through the night.
  const dawn = Math.exp(-(((hour - 6.4) / 1.5) ** 2)),
    evening = Math.exp(-(((hour - 19) / 2) ** 2));
  // At its thickest the dawn mist with the haze swallows nine tenths of the
  // light by about 240 m at the camera's height (noon: about 700 m), under half
  // across a 64 m street, so the far side of a square stays readable.
  const mist = 0.009 * dawn + 0.005 * evening + 0.004 * s.night + 0.008 * rain;
  const low = 1 - smooth(Math.abs(s.sun[1]) / 0.42);
  return {
    haze,
    hazeFalloff: 0.042,
    mist,
    mistFalloff: 0.2,
    base: 0,
    // Wet air scatters more evenly; clear dusk air throws a tight glow.
    g: 0.55 + 0.15 * low - 0.3 * rain,
    cool: (0.12 + 0.3 * low) * s.daylight * (1 - 0.8 * rain),
  };
}
// Density per metre at height `y`.
export function densityAt(f: FogLayers, y: number) {
  const h = Math.max(y - f.base, 0);
  return (
    f.haze * Math.exp(-f.hazeFalloff * h) +
    f.mist * Math.exp(-f.mistFalloff * h)
  );
}
// Fog along a ray of length `L` from height `y0`, rising `dy` per metre
// (the ray's direction's y): exact for each exponential layer.
export function opticalDepth(f: FogLayers, y0: number, dy: number, L: number) {
  const layer = (d: number, k: number) => {
    const at = d * Math.exp(-k * Math.max(y0 - f.base, 0)),
      kh = k * dy * L;
    const fall = Math.abs(kh) > 0.01 ? (1 - Math.exp(-kh)) / kh : 1 - kh / 2;
    return at * L * Math.max(fall, 0);
  };
  return layer(f.haze, f.hazeFalloff) + layer(f.mist, f.mistFalloff);
}
// How many steps the ray-marched fog takes, and at what fraction of the
// screen's resolution; zero steps leaves the analytic fog in the materials.
export function fogMarch(q: Quality) {
  if (!q.post || q.cascades < 2 || !q.fogSteps) return { steps: 0, ratio: 0 };
  return { steps: q.fogSteps, ratio: q.fogSteps > 12 ? 0.5 : 0.4 };
}

// The same in GLSL. `cwPhase(mu, g)` is the Henyey-Greenstein phase and
// `cwSunward(mu)` the glow's shape, 1 towards the sun.
export const fogGlsl = `
float cwPhase(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.566371 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}
float cwSunward(float mu) {
  return 0.6 * cwPhase(mu, 0.78) / cwPhase(1.0, 0.78) + 0.4 * cwPhase(mu, 0.35) / cwPhase(1.0, 0.35);
}
`;
