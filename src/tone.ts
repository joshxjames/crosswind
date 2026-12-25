// The filmic curve and the bloom's soft threshold, kept free of the
// renderer so they can be unit tested (the shaders in src/glow.ts and
// src/sky.ts do the same sums).

export type Rgb = [number, number, number];

// ACES filmic, Stephen Hill's fit, on linear light already exposed: the
// sRGB-to-ACES matrix, the RRT and ODT rational fit, and back. Matches
// Babylon's TONEMAPPING_ACES and the sky's own `aces`.
export function aces(c: Rgb): Rgb {
  const [r, g, b] = c;
  const i = [
    0.59719 * r + 0.35458 * g + 0.04823 * b,
    0.076 * r + 0.90834 * g + 0.01566 * b,
    0.0284 * r + 0.13383 * g + 0.83777 * b,
  ].map((v) => {
    const a = v * (v + 0.0245786) - 0.000090537,
      d = v * (0.983729 * v + 0.432951) + 0.238081;
    return a / d;
  });
  const o = [
    1.60475 * i[0] - 0.53108 * i[1] - 0.07367 * i[2],
    -0.10208 * i[0] + 1.10813 * i[1] - 0.00605 * i[2],
    -0.00327 * i[0] - 0.07276 * i[1] + 1.07602 * i[2],
  ];
  return o.map((v) => Math.min(1, Math.max(0, v))) as Rgb;
}
// The displayed value of a grey of linear value `v` at `exposure`: exposed,
// tone mapped and gamma encoded, before contrast and grading.
export function display(v: number, exposure = 1) {
  return aces([v * exposure, v * exposure, v * exposure])[0] ** (1 / 2.2);
}
// Luminance weights Babylon's bloom uses.
export const luma = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// The share of a pixel of luminance `l` that blooms: nothing below the
// threshold less the knee, a quadratic ease through the knee, then
// everything above the threshold. Only the excess blooms, so a lamp glows
// in proportion to how far it is over, not all at once.
export function bloomShare(l: number, threshold: number, knee: number) {
  const soft = Math.min(2 * knee, Math.max(0, l - threshold + knee));
  const eased = (soft * soft) / (4 * knee + 1e-4);
  return Math.max(eased, l - threshold) / Math.max(l, 1e-4);
}
// Bloom on each level: none on Low, the glow layer on Medium, the HDR
// pipeline on High and Ultra. Thresholds are in exposed linear luminance;
// measured on High, the brightest hundredth of a sunlit street at noon
// comes to about 0.65 exposed, a lit window at night 1.6, a flame 2.8.
export const bloomLook = {
  // The pipeline's: threshold, knee, weight, kernel and scale.
  threshold: 1.1,
  knee: 0.4,
  weight: 1.4,
  kernel: 96,
  scale: 0.5,
  // The glow layer's: intensity and blur kernel.
  glow: 0.55,
  glowKernel: 20,
} as const;
