import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  Geometry,
  NullEngine,
  Scene,
  StandardMaterial,
  VertexData,
  type PBRMaterial,
} from "@babylonjs/core";
import { createModelCharacter } from "../../src/characterModel";
import { modelRig, parseModel } from "../../src/characterRig";

// Every figure of a model shares one geometry. Babylon disposes a geometry
// with the last mesh that has it, which left all later guards invisible.
it("keeps a model's geometry when its last figure is disposed", () => {
  const scene = new Scene(new NullEngine()),
    model = parseModel(
      new Uint8Array(
        readFileSync(
          resolve(__dirname, "../../assets/models/characters/rangerf.glb"),
        ),
      ),
    ),
    [part] = model.primitives,
    data = new VertexData();
  data.positions = part.positions;
  data.normals = part.normals;
  data.indices = part.indices;
  const vertices = part.positions.length / 3,
    loaded = {
      model,
      geometry: new Geometry("shared", scene, data, false),
      ranges: [
        {
          group: "body",
          material: 0,
          start: 0,
          vertices,
          first: 0,
          count: part.indices.length,
        },
      ],
      materials: [
        new StandardMaterial("m", scene) as unknown as PBRMaterial,
      ],
      looks: new Map(),
    } as unknown as Parameters<typeof createModelCharacter>[2],
    figure = () => createModelCharacter(scene, modelRig(model, 1.76), loaded, {});
  const first = figure();
  expect(first.mesh.getTotalVertices()).toBe(vertices);
  first.dispose();
  expect(figure().mesh.getTotalVertices()).toBe(vertices);
});
