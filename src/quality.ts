// Graphics presets, kept free of the renderer so they can be unit tested.
export const graphicsLevels = [
  "auto",
  "low",
  "medium",
  "high",
  "ultra",
  "custom",
] as const;
export type Graphics = (typeof graphicsLevels)[number];
// What the renderer is asked to do.
export type Quality = {
  // Shadow map size in pixels. Zero turns shadows off.
  shadows: number;
  // Cascades of the sun's shadow map. Zero draws one map round the player;
  // more split the view so near shadows stay sharp and far ones still show.
  // Each cascade draws every nearby caster again, so they cost draw calls.
  cascades: number;
  // Shadows that soften with distance from their caster (contact hardening).
  contact: boolean;
  grass: boolean;
  // Density of grass, wildflowers, moss and shrubs in town, 0 to about 1.3.
  foliage: number;
  // Density of the trees on the hills beyond the walls.
  trees: number;
  // Anti-aliasing, bloom, sharpening and vignette.
  post: boolean;
  // Multisample count for the post-processing pipeline.
  samples: number;
  tone: boolean;
  // Warm highlights and cool shadows from colour curves.
  grade: boolean;
  // Screen-space ambient occlusion. Needs post-processing.
  ssao: boolean;
  // Size of the cube the sky is captured into for image-based lighting.
  // Zero leaves materials lit only by the lamps.
  environment: number;
  // Light shafts from the sun. Needs post-processing.
  volumetric: boolean;
  // Noise octaves in the sky's clouds.
  clouds: number;
  // Relief (parallax occlusion) mapping on masonry, paving and roof tiles.
  relief: boolean;
  // Hardware scaling: 1 is native resolution, 2 is half each way.
  scale: number;
  // Lower the resolution when frames run long.
  adaptive: boolean;
};
export const presets: Record<"low" | "medium" | "high" | "ultra", Quality> = {
  low: {
    shadows: 0,
    cascades: 0,
    contact: false,
    grass: false,
    foliage: 0.5,
    trees: 0.35,
    post: false,
    samples: 1,
    tone: false,
    grade: false,
    ssao: false,
    environment: 0,
    volumetric: false,
    clouds: 2,
    relief: false,
    scale: 1.25,
    adaptive: false,
  },
  medium: {
    shadows: 1024,
    cascades: 0,
    contact: false,
    grass: true,
    foliage: 0.75,
    trees: 0.6,
    post: false,
    samples: 1,
    tone: true,
    grade: true,
    ssao: false,
    environment: 32,
    volumetric: false,
    clouds: 4,
    relief: false,
    scale: 1,
    adaptive: false,
  },
  high: {
    shadows: 2048,
    cascades: 2,
    contact: false,
    grass: true,
    foliage: 1,
    trees: 0.85,
    post: true,
    samples: 1,
    tone: true,
    grade: true,
    ssao: true,
    environment: 64,
    volumetric: false,
    clouds: 5,
    relief: true,
    scale: 1,
    adaptive: false,
  },
  ultra: {
    shadows: 2048,
    cascades: 3,
    contact: true,
    grass: true,
    foliage: 1.3,
    trees: 1.1,
    post: true,
    samples: 4,
    tone: true,
    grade: true,
    ssao: true,
    environment: 128,
    volumetric: true,
    clouds: 6,
    relief: true,
    scale: 1,
    adaptive: false,
  },
};
export const shadowChoices = ["off", "low", "medium", "high"] as const;
// Size, cascades and soft contact for each shadow choice.
const shadowSetting = {
  off: [0, 0, false],
  low: [1024, 0, false],
  medium: [2048, 2, false],
  high: [2048, 3, true],
} as const;
// The player's own mix, used when the level is Custom.
export type Custom = {
  shadows: (typeof shadowChoices)[number];
  grass: boolean;
  post: boolean;
  // Percentage of native resolution, 50 to 100.
  resolution: number;
  adaptive: boolean;
};
export const defaultCustom = (): Custom => ({
  shadows: "low",
  grass: true,
  post: false,
  resolution: 100,
  adaptive: true,
});
// Auto picks Medium, or Low on a software renderer, and lets the
// resolution adapt.
export function resolve(
  level: Graphics,
  custom: Custom,
  software: boolean,
): Quality {
  if (level === "auto")
    return { ...presets[software ? "low" : "medium"], adaptive: true };
  if (level === "custom") {
    const [shadows, cascades, contact] = shadowSetting[custom.shadows];
    return {
      shadows,
      cascades,
      contact,
      grass: custom.grass,
      foliage: 0.75,
      trees: 0.6,
      post: custom.post,
      samples: 1,
      tone: true,
      grade: true,
      // The post-processing switch carries the screen-space effects.
      ssao: custom.post,
      environment: custom.post ? 64 : 32,
      volumetric: false,
      clouds: 4,
      relief: custom.post,
      scale: 100 / Math.min(100, Math.max(50, custom.resolution)),
      adaptive: custom.adaptive,
    };
  }
  return { ...presets[level] };
}
export const label = (level: Graphics, software: boolean) =>
  level === "auto" ? (software ? "low" : "medium") : level;
