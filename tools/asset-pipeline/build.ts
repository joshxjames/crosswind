import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { read, values } from "./glb.ts";
import {
  imported,
  importedLicence,
  importedSource,
  retargeting,
} from "./imported.ts";
import { humanoidGlb } from "./humanoid.ts";
import { kitCredits, kitEntries } from "./kits.ts";
import { kitEntry, villageCredit } from "./kit.ts";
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
  // Imported characters: committed files, listed and checked, not rebuilt.
  for (const c of imported) {
    const model = "models/characters/" + c.name + ".glb";
    const glb = new Uint8Array(readFileSync(resolve(root, "assets", model)));
    const doc = read(glb);
    models.set(model, glb);
    const textures = (doc.json as { images?: { uri: string }[] }).images ?? [];
    for (const t of textures) {
      const path = "models/characters/" + t.uri;
      if (!models.has(path))
        models.set(
          path,
          new Uint8Array(readFileSync(resolve(root, "assets", path))),
        );
    }
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    for (const mesh of doc.json.meshes as {
      primitives: { attributes: { POSITION: number } }[];
    }[])
      for (const p of mesh.primitives)
        values(doc, p.attributes.POSITION).forEach((v, i) => {
          min[i % 3] = Math.min(min[i % 3], v);
          max[i % 3] = Math.max(max[i % 3], v);
        });
    assets.push({
      id: c.id,
      category: "characters",
      model,
      lods: [],
      dimensions: [0, 1, 2].map(
        (i) => Math.round((max[i] - min[i]) * 1e4) / 1e4,
      ) as Entry["dimensions"],
      scale: 1,
      triangles: triangleCount(glb),
      bytes: glb.length,
      sha256: sha256(glb),
      collision: null,
      materials: (doc.json.materials as { extras: { colour: string } }[]).map(
        (m) => m.extras.colour,
      ),
      sockets: {},
      traversal: [],
      animations: [],
      skeleton: "crosswind-humanoid-17-fingers",
      licence: importedLicence,
      source: importedSource,
      provenance: c.description + retargeting,
      textures: textures.map((t) => {
        const file = models.get("models/characters/" + t.uri)!;
        return {
          path: "models/characters/" + t.uri,
          bytes: file.length,
          sha256: sha256(file),
        };
      }),
    });
  }
  // Imported props (tools/asset-pipeline/kits.ts): committed files, listed
  // and checked, not rebuilt.
  const kitFiles = new Set<string>();
  const committed = (path: string) =>
    new Uint8Array(readFileSync(resolve(root, "assets", path)));
  for (const [entry, glb] of kitEntries(committed, sha256)) {
    models.set(entry.model, glb);
    kitFiles.add(entry.model);
    for (const t of entry.textures ?? []) {
      models.set(t.path, committed(t.path));
      kitFiles.add(t.path);
    }
    assets.push(entry);
  }
  // The village kit for house fronts (tools/asset-pipeline/kit.ts), the
  // same way.
  const village = kitEntry(sha256);
  if (village) {
    for (const [path, file] of village.files) {
      models.set(path, file);
      kitFiles.add(path);
    }
    assets.push(village.entry);
  }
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
  for (const [path, file] of models)
    if (
      (!path.startsWith("models/characters/") ||
        path.endsWith("humanoid.glb")) &&
      !kitFiles.has(path)
    )
      files.set("assets/" + path, file);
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
    "The character models " +
      imported.map((c) => c.id).join(", ") +
      " and their textures (assets/models/characters/, except humanoid.glb) are made from Quaternius's Universal Base Characters (" +
      "https://quaternius.com/packs/universalbasecharacters.html) and Modular Character Outfits - Fantasy (" +
      "https://quaternius.com/packs/modularcharacteroutfitsfantasy.html), both released under CC0 1.0 Universal: no rights reserved, no attribution required, credited here anyway. " +
      "tools/asset-pipeline/characters.ts imports them from the downloads (kept out of the repository under vendor/).",
    "",
    kitCredits(manifest),
    "",
    villageCredit(manifest),
    "",
    "The guards' running and fighting (src/guardMotions.json) are baked from Quaternius's Universal Animation Library (https://quaternius.com/packs/universalanimationlibrary.html) and Universal Animation Library 2 (https://quaternius.com/packs/universalanimationlibrary2.html), Standard editions, both released under CC0 1.0 Universal: no rights reserved, no attribution required, credited here anyway. tools/asset-pipeline/motions.ts converts them from the downloads (kept out of the repository under vendor/).",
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
