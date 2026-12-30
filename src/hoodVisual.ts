import {
  Mesh,
  VertexBuffer,
  VertexData,
  type MultiMaterial,
  type Scene,
} from "@babylonjs/core";
import type { createModelCharacter, LoadedModel } from "./characterModel";
import { foldHood, hoodTuning } from "./hood";
import { hoodDownWeights } from "./cloth";
import { index } from "./skeleton";

// The hero's hood as a mesh of its own on the hero's skeleton, reshaped
// between down and up (src/hood.ts) only while it moves.
export function createHood(
  scene: Scene,
  figure: ReturnType<typeof createModelCharacter>,
  loaded: LoadedModel,
) {
  const parts = loaded.model.primitives.filter((p) => p.group === "hood");
  if (!parts.length) return;
  const part = parts[0],
    n = part.positions.length / 3,
    mesh = new Mesh("hood", scene),
    data = new VertexData(),
    positions = new Float32Array(part.positions),
    normals = new Float32Array(part.normals);
  // Down, it lies on the shoulders and does not turn with the head; the
  // cowl between the shoulders hangs from the hood's cloth bone, which
  // swings it late (src/cloth.ts), when the figure has one.
  const hoodBone = figure.cloth.bones.findIndex((b) => b.kind === "hood");
  const down =
    hoodBone >= 0
      ? hoodDownWeights(
          part.positions,
          part.normals,
          part.joints,
          part.weights,
          index.Chest,
          figure.cloth.first + hoodBone,
        )
      : undefined;
  const resting =
    down?.joints ??
    part.joints.map((j) =>
      j === index.Head || j === index.Neck ? index.Chest : j,
    );
  data.positions = positions;
  data.normals = normals;
  data.uvs = part.uvs;
  data.matricesIndices = part.joints;
  data.matricesWeights = part.weights;
  data.indices = part.indices;
  data.applyToMesh(mesh, true);
  mesh.material = (figure.mesh.material as MultiMaterial).subMaterials[
    part.material
  ];
  mesh.skeleton = figure.mesh.skeleton;
  mesh.numBoneInfluencers = 4;
  mesh.parent = figure.root;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  let shown = -1,
    onHead = true,
    hair = true;
  return {
    mesh,
    update(pos: number) {
      if (pos === shown) return;
      shown = pos;
      for (let i = 0; i < n; i++) {
        const k = i * 3,
          [v, m] = foldHood(
            [part.positions[k], part.positions[k + 1], part.positions[k + 2]],
            [part.normals[k], part.normals[k + 1], part.normals[k + 2]],
            pos,
          );
        positions.set(v, k);
        normals.set(m, k);
      }
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
      mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
      const on = pos > 0.5;
      if (on !== onHead) {
        onHead = on;
        mesh.setVerticesData(
          VertexBuffer.MatricesIndicesKind,
          on ? part.joints : resting,
          true,
        );
        if (down)
          mesh.setVerticesData(
            VertexBuffer.MatricesWeightsKind,
            on ? part.weights : down.weights,
            true,
          );
      }
      const covered = pos >= hoodTuning.covers;
      if (covered === hair) {
        hair = !covered;
        figure.wear(hair ? ["hair"] : []);
      }
    },
  };
}
