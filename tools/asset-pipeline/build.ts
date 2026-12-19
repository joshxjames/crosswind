import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { read } from "./glb.ts";
import { humanoidGlb } from "./humanoid.ts";
import { dimensions, modelGlb, simplify } from "./model.ts";
import { sources } from "./sources.ts";
import { validateManifest, type Entry, type Manifest } from "./validate.ts";
import { clips } from "../../src/clips.ts";
import { referenceHeight } from "../../src/skeleton.ts";

// Asset pipeline entry point.
//   node --import ./tools/asset-pipeline/resolve.mjs tools/asset-pipeline/build.ts
// writes every output. Add --check to verify that the committed files match
// what the sources produce, without writing anything.
// Output is deterministic: no timestamps, fixed ordering.
const licence = "Original work made for Crosswind. No third-party content.";
const lodDistance = 22;
export const sha256 = (file: Uint8Array) =>
  createHash("sha256").update(file).digest("hex");
const triangleCount = (file: Uint8Array) => {
  const { json } = read(file);
  return (json.meshes as { primitives: { indices: number }[] }[])
    .flatMap((m) => m.primitives)
    .reduce(
      (sum, p) =>
        sum + (json.accessors[p.indices] as { count: number }).count / 3,
      0,
    );
};
// Every file the pipeline owns, keyed by path from the repository root.
export function buildAll() {
  const files = new Map<string, Uint8Array>(),
    models = new Map<string, Uint8Array>(),
    assets: Entry[] = [];
  for (const s of sources) {
    const name = s.id.split(".")[1],
      model = `models/${s.category}/${name}.glb`;
    const glb = modelGlb(s);
    models.set(model, glb);
    // Weapons are held close to the eye: they keep their detail.
    const coarse = s.category === "weapons" ? undefined : simplify(s.parts),
      lods: Entry["lods"] = [];
    if (coarse) {
      const path = `models/${s.category}/${name}.lod1.glb`,
        file = modelGlb(s, coarse);
      models.set(path, file);
      lods.push({
        model: path,
        distance: lodDistance,
        triangles: triangleCount(file),
        bytes: file.length,
      });
    }
    assets.push({
      id: s.id,
      category: s.category,
      model,
      lods,
      dimensions: dimensions(s.parts),
      scale: 1,
      triangles: triangleCount(glb),
      bytes: glb.length,
      sha256: sha256(glb),
      collision: s.collision ? { type: "box", size: s.collision } : null,
      materials: [...new Set(s.parts.map((p) => p.colour))],
      sockets: s.sockets ?? {},
      traversal: s.traversal ?? [],
      animations: [],
      skeleton: null,
      licence,
      source: "tools/asset-pipeline/sources.ts",
      provenance: "Generated procedurally. " + s.description,
    });
  }
  const figure = humanoidGlb(),
    figureDoc = read(figure);
  const span = figureDoc.json.accessors[0] as { min: number[]; max: number[] };
  models.set("models/characters/humanoid.glb", figure);
  assets.push({
    id: "character.humanoid",
    category: "characters",
    model: "models/characters/humanoid.glb",
    lods: [],
    dimensions: [0, 1, 2].map(
      (i) => Math.round((span.max[i] - span.min[i]) * 1e4) / 1e4,
    ) as Entry["dimensions"],
    scale: 1,
    triangles: triangleCount(figure),
    bytes: figure.length,
    sha256: sha256(figure),
    collision: null,
    materials: ["vertex"],
    sockets: {},
    traversal: [],
    animations: Object.keys(clips),
    skeleton: "crosswind-humanoid-17",
    licence,
    source: "src/skeleton.ts, src/figure.ts, src/clips.ts",
    provenance:
      "Generated procedurally from the game's skeleton, lofted figure and " +
      "keyframed clips. Reference height " +
      referenceHeight +
      " m. The game builds this figure at run time, and this file is the " +
      "interchange copy for modelling tools.",
  });
  const manifest: Manifest = {
    version: 1,
    units: "metres",
    up: "+Y",
    forward: "+Z",
    handedness:
      "Game space is left-handed. Files are right-handed glTF with X mirrored.",
    assets,
  };
  const text = (s: string) => new TextEncoder().encode(s);
  for (const [path, file] of models) files.set("assets/" + path, file);
  files.set(
    "assets/manifest.json",
    text(JSON.stringify(manifest, null, 2) + "\n"),
  );
  files.set("docs/ASSET_LICENSES.md", text(register(manifest)));
  return { files, manifest, models };
}
function register(manifest: Manifest) {
  const rows = manifest.assets.map(
    (a) =>
      `| ${a.id} | ${a.model} | ${a.licence} | ${a.source} | ${a.provenance.replaceAll("|", "/")} |`,
  );
  return [
    "# Asset licence and provenance register",
    "",
    "This file is written by the asset pipeline from assets/manifest.json. Do not edit it by hand. Run `npm run assets` after changing a source.",
    "",
    "Every model in the game is listed here. An asset may only be added with its licence and origin recorded.",
    "",
    "| Asset | File | Licence | Source | Provenance |",
    "|---|---|---|---|---|",
    ...rows,
    "",
    "## Third-party software",
    "",
    "Babylon.js core and loaders 9.40.0 are used under the Apache License 2.0. Havok Physics for the web 1.3.10 is used under the MIT License. Their notices ship in public/notices.txt and inside the portable HTML file.",
    "",
    "## Third-party assets",
    "",
    "None. No textures, models, audio or animation from outside the project are included.",
    "",
  ].join("\n");
}
const root = resolve(import.meta.dirname, "../..");
function main() {
  const check = process.argv.includes("--check");
  const { files, manifest, models } = buildAll();
  const problems = validateManifest(manifest, models, sha256);
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  let stale = 0;
  for (const [path, file] of files) {
    const target = resolve(root, path);
    const same =
      existsSync(target) && Buffer.compare(readFileSync(target), file) === 0;
    if (same) continue;
    stale++;
    if (check) console.error("Out of date: " + path);
    else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, file);
      console.log("Wrote " + path);
    }
  }
  if (check && stale) {
    console.error("Run `npm run assets` and commit the result.");
    process.exit(1);
  }
  const bytes = [...models.values()].reduce((sum, f) => sum + f.length, 0);
  console.log(
    `${manifest.assets.length} assets, ${models.size} model files, ${bytes} bytes, all valid` +
      (check ? ", up to date" : ""),
  );
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)
  main();
