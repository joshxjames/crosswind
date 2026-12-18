import {
  PhysicsAggregate,
  PhysicsShapeType,
  StandardMaterial,
  Color3,
  type Material,
  type Mesh,
  type Scene,
} from "@babylonjs/core";
import {
  damageColour,
  damageStage,
  geometry,
  type Builder,
  type Structure,
} from "./building";
import type { Effects } from "./effects";
import type { Box } from "./world";

export function buildVisuals(
  scene: Scene,
  mesh: (b: Box) => Mesh,
  extras: { effects?: Effects; paint?: (colour: string) => Material } = {},
) {
  const live = new Map<
    Box,
    { model: Mesh; body: PhysicsAggregate; piece: Structure; stage: number }
  >();
  let current: Builder | undefined,
    version = -1;
  function sync(build: Builder) {
    if (current === build && version === build.revision) return;
    version = build.revision;
    current = build;
    const boxes = new Map(
      build.pieces.flatMap((s) => s.bodies.map((b) => [b, s] as const)),
    );
    for (const [b, { model, body, piece }] of live)
      if (!boxes.has(b)) {
        // Destroyed or collapsed, not dismantled: rubble and dust.
        if (!piece.target.hp && extras.effects) {
          const size = b.w * b.h * b.d;
          extras.effects.burst("dust", b, Math.min(40, 10 + size * 4));
          extras.effects.burst("smoke", b, Math.min(24, 4 + size * 2));
        }
        body.dispose();
        model.dispose();
        live.delete(b);
      }
    for (const [b, piece] of boxes)
      if (!live.has(b)) {
        const model = mesh(b);
        model.computeWorldMatrix(true);
        const body = new PhysicsAggregate(
          model,
          PhysicsShapeType.BOX,
          { mass: 0 },
          scene,
        );
        live.set(b, { model, body, piece, stage: 0 });
      }
  }
  const ghost = new StandardMaterial("preview", scene);
  ghost.alpha = 0.48;
  const green = Color3.FromHexString("#15ecc3"),
    red = Color3.FromHexString("#ff4255"),
    amber = Color3.FromHexString("#ffb347");
  let last = "";
  const previews: Mesh[] = [];
  function draw(build: Builder) {
    sync(build);
    // Dust where pieces were struck since the last frame.
    for (const chip of build.chips.splice(0))
      extras.effects?.burst("dust", chip, 6);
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
    for (const piece of build.pieces) {
      // In build mode the piece a remove press would take shows red, and
      // brighter once a second press would bring others down with it. A
      // piece that is aimed at but out of reach shows amber.
      const marked = build.active && build.focus === piece,
        removable = build.active && build.removable === piece,
        stage = damageStage(piece.target.hp, piece.max);
      for (const b of piece.bodies) {
        const entry = live.get(b)!;
        const model = entry.model;
        if (entry.stage !== stage && extras.paint) {
          entry.stage = stage;
          model.material = extras.paint(damageColour(b.colour, stage));
        }
        model.renderOverlay = !!piece.target.flash || marked;
        model.overlayColor =
          piece.target.flash || removable ? red : marked ? amber : green;
        model.overlayAlpha = build.armed === piece ? 0.5 : 0.28;
      }
    }
  }
  return { draw, sync };
}
