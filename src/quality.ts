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
  // How far out grass stands blade by blade in the open country, in metres
  // (src/meadowVisuals.ts). Past it, and at zero, the ground is painted.
  meadow: number;
  // How many birds are about, as a share of the most (src/birds.ts).
  birds: number;
  // Density of the trees on the hills beyond the walls.
  trees: number;
  // How far out ferns stand on the floor of a wood, in metres
  // (src/undergrowthVisuals.ts); the light and the leaves that come down
  // through its crowns are more or fewer with it (src/woodland.ts).
  woodland: number;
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
  // Steps of the ray-marched fog, with sunlight in shafts through the
  // cascaded shadows (src/volumetricFog.ts). Zero leaves the analytic height
  // fog in the materials. Needs post-processing and two or more cascades.
  fogSteps: number;
  // How water mirrors the world (src/waterVisuals.ts): "planar" draws the
  // scene again, reflected in the tank's surface, at `mirror` of the
  // screen's resolution every `mirrorRate` frames; "probe" reflects the
  // captured sky (needs `environment`); "sky" mixes the sky's colours by
  // fresnel.
  reflection: "sky" | "probe" | "planar";
  mirror: number;
  mirrorRate: number;
  // Moving caustic light on the bed and walls under water, and on swimmers.
  caustics: boolean;
  // Light through thin things (src/scatterShading.ts): 0 none, 1 skin,
  // leaves and cloth lit through by the sun and moon, 2 also by the lamps,
  // and the far trees.
  translucency: number;
  // Strength of the rim light round figures, 0 to 1. Zero leaves it out.
  rim: number;
  // Weathering of world surfaces (src/weathering.ts): 0 none, 1 world-space
  // variation over albedo and roughness and contact occlusion baked from
  // the city's boxes, 2 also a procedural grain bumped into models drawn
  // without texture coordinates.
  weathering: number;
  // Bloom on light sources (src/glow.ts): 0 none, 1 a glow layer of the
  // emissive meshes alone (no post-processing needed), 2 the pipeline's
  // bloom on the HDR frame. 2 needs post-processing.
  bloom: number;
};
export const presets: Record<"low" | "medium" | "high" | "ultra", Quality> = {
  low: {
    shadows: 0,
    cascades: 0,
    contact: false,
    grass: false,
    foliage: 0.5,
    meadow: 0,
    birds: 0.4,
    trees: 0.35,
    woodland: 18,
    post: false,
    samples: 1,
    tone: true,
    grade: false,
    ssao: false,
    environment: 0,
    volumetric: false,
    clouds: 2,
    relief: false,
    scale: 1.25,
    adaptive: false,
    fogSteps: 0,
    reflection: "sky",
    mirror: 0,
    mirrorRate: 0,
    caustics: false,
    translucency: 0,
    rim: 0,
    weathering: 1,
    bloom: 0,
  },
  medium: {
    shadows: 1024,
    cascades: 0,
    contact: false,
    grass: true,
    foliage: 0.75,
    meadow: 46,
    birds: 0.75,
    trees: 0.6,
    woodland: 32,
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
    fogSteps: 0,
    reflection: "probe",
    mirror: 0,
    mirrorRate: 0,
    caustics: true,
    translucency: 1,
    rim: 1,
    weathering: 2,
    bloom: 1,
  },
  high: {
    shadows: 2048,
    cascades: 2,
    // Plain PCF: contact hardening looks much the same here but its shader
    // variants take about 2.5× longer to compile on ANGLE/D3D11, stalling
    // the first half minute in the city. Ultra keeps it.
    contact: false,
    grass: true,
    foliage: 1,
    meadow: 62,
    birds: 1,
    trees: 0.85,
    woodland: 44,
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
    fogSteps: 10,
    reflection: "planar",
    mirror: 0.35,
    mirrorRate: 2,
    caustics: true,
    translucency: 2,
    rim: 1,
    weathering: 2,
    bloom: 2,
  },
  ultra: {
    shadows: 2048,
    cascades: 3,
    contact: true,
    grass: true,
    foliage: 1.3,
    meadow: 80,
    birds: 1.25,
    trees: 1.1,
    woodland: 56,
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
    fogSteps: 16,
    reflection: "planar",
    mirror: 0.5,
    mirrorRate: 1,
    caustics: true,
    translucency: 2,
    rim: 1,
    weathering: 2,
    bloom: 2,
  },
};
// What Auto moves between, cheapest first (src/fit.ts). Minimal and light
// are its own: below Low for machines that cannot hold it, and Medium
// without the passes that draw the scene's meshes again.
export const tiers = ["minimal", "low", "light", "medium"] as const;
export type Tier = (typeof tiers)[number];
export const tierQuality: Record<Tier, Quality> = {
  minimal: {
    ...presets.low,
    foliage: 0,
    birds: 0.25,
    trees: 0.15,
    woodland: 9,
    weathering: 0,
    scale: 1.5,
  },
  low: presets.low,
  light: {
    ...presets.medium,
    shadows: 0,
    foliage: 0.5,
    meadow: 30,
    birds: 0.5,
    trees: 0.35,
    woodland: 22,
    clouds: 3,
    caustics: false,
    translucency: 0,
    weathering: 1,
    bloom: 0,
  },
  medium: presets.medium,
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
// Auto takes the tier fitted to the machine (src/fit.ts), or without one
// Medium, or Low on a software renderer, and lets the resolution adapt.
export function resolve(
  level: Graphics,
  custom: Custom,
  software: boolean,
  tier: Tier = software ? "low" : "medium",
): Quality {
  if (level === "auto") return { ...tierQuality[tier], adaptive: true };
  if (level === "custom") {
    const [shadows, cascades, contact] = shadowSetting[custom.shadows];
    return {
      shadows,
      cascades,
      contact,
      grass: custom.grass,
      foliage: 0.75,
      meadow: 46,
      birds: 0.75,
      trees: 0.6,
      woodland: 32,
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
      // The post-processing switch carries the ray-marched fog where the
      // shadows have the cascades it needs.
      fogSteps: custom.post && cascades >= 2 ? 10 : 0,
      // Post-processing carries the planar reflection, at High's cost.
      reflection: custom.post ? "planar" : "probe",
      mirror: custom.post ? 0.35 : 0,
      mirrorRate: custom.post ? 2 : 0,
      caustics: true,
      translucency: custom.post ? 2 : 1,
      rim: 1,
      weathering: 2,
      bloom: custom.post ? 2 : 1,
    };
  }
  return { ...presets[level] };
}
export const label = (
  level: Graphics,
  software: boolean,
  tier: Tier = software ? "low" : "medium",
) => (level === "auto" ? tier : level);
