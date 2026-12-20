import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Builder, FLOAT, USHORT } from "./glb.ts";
import { accessor, readGltf } from "./gltf.ts";
import { convertImages, type ImageJob } from "./images.ts";
import { kitModel, kitTextures } from "./kit.ts";
import { kitSets } from "../../src/facades.ts";

// Imports the wall modules of Quaternius's CC0 Medieval Village MegaKit
// (Standard) for the house fronts.
//   npm run assets:village
// reads the raw download under vendor/ (not in the repository) and writes
// assets/models/village/kit.glb and its textures, which are committed.
// `npm run assets` then lists the committed kit in the manifest, so the
// pipeline's check runs without the download.
//
// The kit is one file: a node per module, each with a primitive per texture
// set. Quaternius's seven materials fold into four sets (plaster, wood,
// stone, glass): the worn wood shares the wood trim sheet, and the brick
// base courses and rock trim of door sills take the uneven stone, whose
// texture runs at the same scale. Only positions, normals and the
// first texture coordinates are kept. Positions stay in the source's
// right-handed glTF space, which is the pipeline's convention (the game
// mirrors X when it reads the file).
const root = resolve(import.meta.dirname, "../..");
const kitDir = resolve(
  root,
  "vendor/quaternius/village/Medieval Village MegaKit[Standard]",
);
const gltfDir = kitDir + "/glTF";
// Every module the facade generator uses (src/facades.ts).
export const moduleNames = [
  // Stone ground storeys.
  "Wall_UnevenBrick_Straight",
  "Wall_UnevenBrick_Window_Wide_Flat",
  "Wall_UnevenBrick_Window_Wide_Round",
  "Wall_UnevenBrick_Window_Thin_Round",
  "Wall_UnevenBrick_Door_Flat",
  "Wall_UnevenBrick_Door_Round",
  // Plaster walls; the ground storey ones stand on a brick base course.
  "Wall_Plaster_Straight",
  "Wall_Plaster_Straight_Base",
  "Wall_Plaster_Window_Wide_Flat",
  "Wall_Plaster_Window_Wide_Round",
  "Wall_Plaster_Window_Thin_Round",
  "Wall_Plaster_Door_Flat",
  "Wall_Plaster_Door_Round",
  // What fills the openings.
  "Window_Wide_Flat1",
  "Window_Wide_Round1",
  "Window_Thin_Round1",
  "WindowShutters_Wide_Flat_Closed",
  "WindowShutters_Wide_Flat_Open",
  "WindowShutters_Wide_Round_Closed",
  "WindowShutters_Wide_Round_Open",
  "WindowShutters_Thin_Round_Closed",
  "WindowShutters_Thin_Round_Open",
  "DoorFrame_Flat_WoodDark",
  "DoorFrame_Round_WoodDark",
  "Door_1_Flat",
  "Door_1_Round",
  // Timber posts on the corners.
  "Corner_Exterior_Wood",
];
const setOf: { [material: string]: (typeof kitSets)[number] } = {
  MI_Plaster: "plaster",
  MI_WoodTrim: "wood",
  MI_WoodTrim_Wear: "wood",
  MI_UnevenBrick: "stone",
  MI_Brick: "stone",
  MI_RockTrim: "stone",
  MI_WindowGlass: "glass",
};
type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Six decimals is a micrometre: plenty, and the file stays byte-stable.
const fix = (v: number) => Math.round(v * 1e6) / 1e6 + 0;

export function villageGlb() {
  const b = new Builder();
  b.json.asset.generator = "crosswind village import 1";
  // The materials name their texture files beside the model, so other
  // tools show the kit textured; the game reads only the set.
  const json = b.json as typeof b.json & {
    images: { uri: string }[];
    textures: { source: number; sampler: number }[];
    samplers: object[];
  };
  json.images = [];
  json.textures = [];
  json.samplers = [
    { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
  ];
  const texture = (set: string, map: string) => {
    const t = kitTextures.find((x) => x.set === set && x.map === map);
    if (!t) return undefined;
    json.images.push({ uri: t.file.slice("models/village/".length) });
    json.textures.push({ source: json.images.length - 1, sampler: 0 });
    return { index: json.textures.length - 1 };
  };
  for (const set of kitSets) {
    const base = texture(set, "base"),
      normal = texture(set, "normal"),
      orm = texture(set, "orm");
    b.json.materials.push({
      name: "village." + set,
      pbrMetallicRoughness: {
        ...(base ? { baseColorTexture: base } : {}),
        baseColorFactor: base ? [1, 1, 1, 1] : [0.03, 0.04, 0.05, 1],
        ...(orm ? { metallicRoughnessTexture: orm } : {}),
        metallicFactor: 0,
        roughnessFactor: base ? 1 : 0.3,
      },
      ...(normal ? { normalTexture: normal } : {}),
      ...(orm ? { occlusionTexture: orm } : {}),
      extras: { colour: kitModel.colours[set], set },
    });
  }
  for (const name of moduleNames) {
    const g = readGltf(gltfDir + "/" + name + ".gltf");
    const nodes = g.json.nodes.filter((n) => n.mesh !== undefined);
    if (nodes.length !== 1 || nodes[0].translation || nodes[0].rotation)
      throw Error(name + ": expected one untransformed mesh node");
    // Primitives of one set are merged.
    const merged = new Map<
      string,
      { at: number[]; normal: number[]; uv: number[]; index: number[] }
    >();
    for (const p of g.json.meshes[nodes[0].mesh!].primitives) {
      const set = setOf[g.json.materials[p.material!].name!];
      if (!set) throw Error(name + ": unknown material");
      let m = merged.get(set);
      if (!m) merged.set(set, (m = { at: [], normal: [], uv: [], index: [] }));
      const base = m.at.length / 3,
        at = accessor(g, p.attributes.POSITION),
        normal = accessor(g, p.attributes.NORMAL),
        uv = accessor(g, p.attributes.TEXCOORD_0),
        index = accessor(g, p.indices);
      m.at.push(...at.map(fix));
      for (let i = 0; i < normal.length; i += 3) {
        const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
        m.normal.push(...[0, 1, 2].map((k) => fix(normal[i + k] / l)));
      }
      m.uv.push(...uv.map(fix));
      // The source is double-sided: wind every triangle with its normals
      // and start it at a corner that agrees, as the pipeline's check reads.
      const point = (i: number): V3 => [
        at[i * 3],
        at[i * 3 + 1],
        at[i * 3 + 2],
      ];
      const norm = (i: number): V3 => [
        normal[i * 3],
        normal[i * 3 + 1],
        normal[i * 3 + 2],
      ];
      for (let t = 0; t < index.length; t += 3) {
        let tri = [index[t], index[t + 1], index[t + 2]];
        const face = cross(
          sub(point(tri[1]), point(tri[0])),
          sub(point(tri[2]), point(tri[0])),
        );
        if (Math.hypot(...face) < 1e-10) continue;
        if (tri.reduce((s, i) => s + dot(face, norm(i)), 0) < 0)
          tri = [tri[0], tri[2], tri[1]];
        const f2 = cross(
          sub(point(tri[1]), point(tri[0])),
          sub(point(tri[2]), point(tri[0])),
        );
        const k = tri.findIndex((i) => dot(f2, norm(i)) > 0);
        if (k < 0) continue;
        m.index.push(
          ...[...tri.slice(k), ...tri.slice(0, k)].map((i) => i + base),
        );
      }
    }
    const primitives = kitSets
      .filter((s) => merged.has(s))
      .map((set) => {
        const m = merged.get(set)!;
        return {
          attributes: {
            POSITION: b.accessor(m.at, "VEC3", FLOAT, 34962),
            NORMAL: b.accessor(m.normal, "VEC3", FLOAT, 34962),
            TEXCOORD_0: b.accessor(m.uv, "VEC2", FLOAT, 34962),
          },
          indices: b.accessor(m.index, "SCALAR", USHORT, 34963),
          material: kitSets.indexOf(set),
        };
      });
    b.json.meshes.push({ name, primitives });
    b.node({ name, mesh: b.json.meshes.length - 1 });
  }
  return b.finish();
}

// Texture jobs: colour, normal (the OpenGL-style maps from the kit's
// "Normals Godot-Unity" folder, which is what glTF specifies) and occlusion,
// roughness and metalness packed as glTF does (R, G, B).
const sources: {
  [set: string]: { base: string; normal: string; orm: string; packed: boolean };
} = {
  plaster: {
    base: "T_Plaster_BaseColor",
    normal: "T_Plaster_Normal",
    orm: "T_Plaster_ORM",
    packed: true,
  },
  wood: {
    base: "T_WoodTrim_BaseColor",
    normal: "T_WoodTrim_Normal",
    orm: "T_WoodTrim_ORM",
    packed: true,
  },
  stone: {
    base: "T_UnevenBrick_BaseColor",
    normal: "T_UnevenBrick_Normal",
    orm: "T_UnevenBrick_Roughness",
    packed: false,
  },
};
function imageJobs(): ImageJob[] {
  const jobs: ImageJob[] = [];
  for (const t of kitTextures) {
    const s = sources[t.set],
      input =
        t.map === "base"
          ? kitDir + "/Textures/" + s.base + ".png"
          : t.map === "normal"
            ? kitDir + "/Textures/Normals Godot-Unity/" + s.normal + ".png"
            : kitDir + "/Textures/" + s.orm + ".png";
    jobs.push({
      out: "assets/" + t.file,
      input,
      size: [t.size, t.size],
      recipe: t.map === "orm" && !s.packed ? "orm" : "copy",
      format: "jpeg",
      quality: t.map === "base" ? 0.86 : 0.9,
    });
  }
  return jobs;
}

async function main() {
  if (!existsSync(gltfDir))
    throw Error("The MegaKit download is missing: expected " + gltfDir);
  const files = new Map<string, Uint8Array>();
  files.set("assets/" + kitModel.model, villageGlb());
  for (const [path, file] of await convertImages(imageJobs()))
    files.set(path, file);
  let total = 0;
  for (const [path, file] of files) {
    total += file.length;
    const target = resolve(root, path);
    if (existsSync(target) && Buffer.compare(readFileSync(target), file) === 0)
      continue;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file);
    console.log("Wrote " + path + " (" + file.length + " bytes)");
  }
  console.log(files.size + " files, " + total + " bytes");
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)
  await main();
