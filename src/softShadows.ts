// Settings for the sun's soft shadows, kept free of the renderer.
import { smooth, type Sky } from "./daylight";

// The penumbra, as Babylon's contact-hardening light size (a fraction of the
// first cascade's width): a small hard sun at noon, a wider softer one as
// it nears the horizon and the hazy moon after dark.
export function lightSize(s: Sky) {
  const low = 1 - smooth(Math.abs(s.light[1]) / 0.5);
  return 0.035 + 0.05 * low + 0.02 * s.night;
}
// Depth bias and normal bias for each cascade. Each cascade's texels are
// wider than the last's, so it needs more of both to keep acne off lit
// faces; the near one keeps them small so shadows stay on their casters'
// feet (no peter-panning).
export function cascadeBias(cascades: number) {
  return Array.from({ length: Math.max(1, cascades) }, (_, i) => ({
    bias: 0.0025 + 0.0015 * i,
    normal: 0.018 * Math.pow(2.1, i),
  }));
}
