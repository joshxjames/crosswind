import {
  PhysicsAggregate,
  PhysicsShapeType,
  StandardMaterial,
  Color3,
  type Mesh,
  type Scene,
} from "@babylonjs/core";
import { geometry, type Builder } from "./building";
import type { Box } from "./world";

export function buildVisuals(scene: Scene, mesh: (b: Box) => Mesh) {
  const live = new Map<Box, { model: Mesh; body: PhysicsAggregate }>();
  let current: Builder | undefined,
    version = -1;
  function sync(build: Builder) {
    if (current === build && version === build.revision) return;
    version = build.revision;
    current = build;
    const boxes = new Set(build.pieces.flatMap((s) => s.bodies));
    for (const [b, { model, body }] of live)
      if (!boxes.has(b)) {
        body.dispose();
        model.dispose();
        live.delete(b);
      }
    for (const b of boxes)
      if (!live.has(b)) {
        const model = mesh(b);
        model.computeWorldMatrix(true);
        const body = new PhysicsAggregate(
          model,
          PhysicsShapeType.BOX,
          { mass: 0 },
          scene,
        );
        live.set(b, { model, body });
      }
  }
  const ghost = new StandardMaterial("preview", scene);
  ghost.alpha = 0.48;
  const green = Color3.FromHexString("#15ecc3"),
    red = Color3.FromHexString("#ff4255");
  let last = "";
  const previews: Mesh[] = [];
  function draw(build: Builder) {
    sync(build);
    const draft = build.active ? build.draft : undefined;
    const id = JSON.stringify(draft) || "";
    if (id !== last) {
      last = id;
      for (const m of previews) m.dispose();
      previews.length = 0;
      if (draft)
        for (const b of geometry(draft)) {
          const m = mesh(b);
          m.material = ghost;
          m.isPickable = false;
          previews.push(m);
        }
    }
    ghost.diffuseColor = build.reason ? red : green;
    ghost.emissiveColor = ghost.diffuseColor.scale(0.55);
    for (const piece of build.pieces)
      for (const b of piece.bodies) {
        const model = live.get(b)!.model;
        model.renderOverlay =
          !!piece.target.flash || (build.active && build.focus === piece);
        model.overlayColor = piece.target.flash ? red : green;
        model.overlayAlpha = 0.24;
      }
  }
  return { draw, sync };
}
