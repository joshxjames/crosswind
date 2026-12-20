import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { read, values } from "./glb.ts";
import type { Entry } from "./validate.ts";
import { kitSets } from "../../src/facades.ts";

// The committed Medieval Village MegaKit import (tools/asset-pipeline/
// village.ts writes it from the raw download). The build lists it in the
// manifest from the files themselves, so it runs without the download.
export const kitModel = {
  id: "building.village",
  model: "models/village/kit.glb",
  // A representative colour per texture set, for tools that show models
  // without their textures.
  colours: {
    plaster: "#d9cfbd",
    wood: "#6a4a32",
    stone: "#8c8478",
    glass: "#2a323b",
  } as { [set in (typeof kitSets)[number]]: string },
};
// Textures per set, downscaled from the kit's 2048 px maps.
export const kitTextures = (
  [
    ["plaster", 1024, 512, 512],
    ["wood", 1024, 512, 512],
    ["stone", 1024, 512, 256],
  ] as const
).flatMap(([set, base, normal, orm]) =>
  (
    [
      ["base", base],
      ["normal", normal],
      ["orm", orm],
    ] as const
  ).map(([map, size]) => ({
    set,
    map,
    size,
    file: `models/village/textures/${set}_${map}.jpg`,
  })),
);
const licence = "CC0 1.0 Universal (public domain dedication), by Quaternius.";
const root = resolve(import.meta.dirname, "../..");

// The register's line for the kit, if the manifest lists it.
export const villageCredit = (manifest: { assets: { id: string }[] }) =>
  manifest.assets.some((a) => a.id === kitModel.id)
    ? "The house-front modules " +
      kitModel.id +
      " (assets/models/village/kit.glb) and their textures (assets/models/village/textures/) are made from Quaternius's Medieval Village MegaKit, Standard edition (https://quaternius.com/packs/medievalvillagemegakit.html), released under CC0 1.0 Universal: no rights reserved, no attribution required, credited here anyway. tools/asset-pipeline/village.ts imports them from the download (kept out of the repository under vendor/)."
    : "";
// The manifest entry for the committed kit, with its file and textures by
// path from assets/, or nothing if the kit has not been imported.
export function kitEntry(hash: (file: Uint8Array) => string) {
  const path = resolve(root, "assets", kitModel.model);
  if (!existsSync(path)) return;
  const file = new Uint8Array(readFileSync(path));
  const doc = read(file);
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const mesh of doc.json.meshes as {
    primitives: { attributes: { POSITION: number }; indices: number }[];
  }[])
    for (const p of mesh.primitives) {
      values(doc, p.attributes.POSITION).forEach((v, i) => {
        min[i % 3] = Math.min(min[i % 3], v);
        max[i % 3] = Math.max(max[i % 3], v);
      });
      triangles += values(doc, p.indices).length / 3;
    }
  const files = new Map<string, Uint8Array>([[kitModel.model, file]]);
  const folder = kitModel.model.slice(0, kitModel.model.lastIndexOf("/") + 1);
  for (const image of (doc.json as { images?: { uri: string }[] }).images ??
    []) {
    const at = folder + image.uri;
    files.set(at, new Uint8Array(readFileSync(resolve(root, "assets", at))));
  }
  const textures = [...files]
    .filter(([at]) => at !== kitModel.model)
    .map(([at, bytes]) => ({
      path: at,
      bytes: bytes.length,
      sha256: hash(bytes),
    }));
  const modules = (doc.json.nodes as { name: string }[]).length;
  const entry: Entry = {
    id: kitModel.id,
    category: "buildings",
    model: kitModel.model,
    lods: [],
    dimensions: [0, 1, 2].map(
      (i) => Math.round((max[i] - min[i]) * 1e4) / 1e4,
    ) as Entry["dimensions"],
    scale: 1,
    triangles,
    bytes: file.length,
    sha256: hash(file),
    collision: null,
    materials: kitSets.map((s) => kitModel.colours[s]),
    sockets: {},
    traversal: [],
    animations: [],
    skeleton: null,
    licence,
    source:
      "Quaternius, Medieval Village MegaKit (Standard), https://quaternius.com/packs/medievalvillagemegakit.html; imported by tools/asset-pipeline/village.ts",
    provenance:
      `${modules} wall, window, shutter, door and corner modules from the kit, each 2 m wide and 3.12 m tall with its outer face at z = 0, ` +
      `merged into four texture sets (plaster, wood, stone, glass). The textures are the kit's maps downscaled to JPEG ` +
      "at 256 to 1024 px, with roughness packed as glTF occlusion-roughness-metalness. Laid on house fronts by src/facades.ts.",
    textures,
  };
  return { entry, files };
}
