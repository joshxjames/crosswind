import type { TransformNode } from "@babylonjs/core";
import type { BoneName } from "./skeleton";

// Each patrol figure on screen, by the agent it stands for: its root, and
// a way to fix a node to one of its joints. Arrows that strike a body stay
// in it by these (src/combatVisuals.ts), falling with it when it dies.
export type FigureJoints = {
  root: TransformNode;
  socket: (bone: BoneName) => TransformNode;
};
export const figureJoints = new WeakMap<object, FigureJoints>();
