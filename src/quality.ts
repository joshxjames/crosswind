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
  grass: boolean;
  // Anti-aliasing, bloom and vignette.
  post: boolean;
  // Multisample count for the post-processing pipeline.
  samples: number;
  tone: boolean;
  // Hardware scaling: 1 is native resolution, 2 is half each way.
  scale: number;
  // Lower the resolution when frames run long.
  adaptive: boolean;
};
export const presets: Record<"low" | "medium" | "high" | "ultra", Quality> = {
  low: {
    shadows: 0,
    grass: false,
    post: false,
    samples: 1,
    tone: false,
    scale: 1.25,
    adaptive: false,
  },
  medium: {
    shadows: 1024,
    grass: true,
    post: false,
    samples: 1,
    tone: true,
    scale: 1,
    adaptive: false,
  },
  high: {
    shadows: 2048,
    grass: true,
    post: true,
    samples: 1,
    tone: true,
    scale: 1,
    adaptive: false,
  },
  ultra: {
    shadows: 4096,
    grass: true,
    post: true,
    samples: 4,
    tone: true,
    scale: 1,
    adaptive: false,
  },
};
export const shadowChoices = ["off", "low", "medium", "high"] as const;
const shadowSize = { off: 0, low: 1024, medium: 2048, high: 4096 };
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
  if (level === "custom")
    return {
      shadows: shadowSize[custom.shadows],
      grass: custom.grass,
      post: custom.post,
      samples: 1,
      tone: true,
      scale: 100 / Math.min(100, Math.max(50, custom.resolution)),
      adaptive: custom.adaptive,
    };
  return { ...presets[level] };
}
export const label = (level: Graphics, software: boolean) =>
  level === "auto" ? (software ? "low" : "medium") : level;
