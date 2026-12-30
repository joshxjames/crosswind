import { ClothSim, rootTurn } from "./cloth";
import type { createModelCharacter, LoadedModel } from "./characterModel";
import type { Pose, Rig } from "./skeleton";

// A figure's clothes arriving late (src/cloth.ts): the sim stepped to the
// figure's pose and root, its turns set on the figure's cloth bones. Only
// imported models have them; the procedural fallback figure goes without.
export function figureCloth(
  figure: object,
  rig: Rig,
  loaded: LoadedModel | undefined,
  // Whether it wears the hood laid back (src/hoodVisual.ts), which hangs
  // from a cloth bone of its own.
  hood = false,
) {
  const cloth =
    "cloth" in figure
      ? (figure as ReturnType<typeof createModelCharacter>).cloth
      : undefined;
  if (!cloth || !loaded || !cloth.bones.length) return undefined;
  const sim = new ClothSim(
    cloth.bones,
    rig,
    rig.height / loaded.model.height,
    (b) => hood || b.kind !== "hood",
  );
  return {
    sim,
    // `seconds` since the last update; the root as the figure's root node
    // stands: where, its yaw and its tilt forward (radians).
    update(
      seconds: number,
      pose: Pose,
      x: number,
      y: number,
      z: number,
      yaw: number,
      tilt = 0,
    ) {
      sim.update(seconds, pose, [x, y, z], rootTurn(yaw, tilt));
      cloth.set(sim.q);
    },
    // Back to hanging at rest from wherever the figure is next seen.
    reset() {
      sim.reset();
    },
  };
}
export type FigureCloth = NonNullable<ReturnType<typeof figureCloth>>;
