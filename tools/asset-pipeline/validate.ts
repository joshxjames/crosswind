import { read, values } from "./glb.ts";

// Checks every pipeline output against the runtime asset contract. Each
// function returns a list of problems. An empty list means the asset passes.
export type Entry = {
  id: string;
  category: string;
  model: string;
  lods: { model: string; distance: number; triangles: number; bytes: number }[];
  dimensions: [number, number, number];
  scale: number;
  triangles: number;
  bytes: number;
  sha256: string;
  collision: { type: "box"; size: [number, number, number] } | null;
  materials: string[];
  sockets: { [name: string]: [number, number, number] };
  traversal: string[];
  animations: string[];
  skeleton: string | null;
  licence: string;
  source: string;
  provenance: string;
  // Texture files a model refers to, from assets/.
  textures?: { path: string; bytes: number; sha256: string }[];
};
export type Manifest = {
  version: number;
  units: string;
  up: string;
  forward: string;
  handedness: string;
  assets: Entry[];
};
// Imported props keep their sources' detail, textured from a shared atlas.
export const budgets = {
  static: 64 * 1024,
  imported: 160 * 1024,
  // The village kit: every house-front module in one file.
  buildings: 512 * 1024,
  // Almost all of it the clips; the gaits are keyed densely around each
  // footfall so the feet stay planted. 1.37 MiB in use; the rest is room
  // for new clips.
  character: 1792 * 1024,
};
export const budgetFor = (
  entry: Pick<Entry, "skeleton" | "licence"> & { category?: string },
) =>
  entry.skeleton
    ? budgets.character
    : entry.category === "buildings"
      ? budgets.buildings
      : entry.licence.startsWith("CC0")
        ? budgets.imported
        : budgets.static;
export const jointNames = [
  "Hips",
  "Spine",
  "Chest",
  "Neck",
  "Head",
  "LeftUpperArm",
  "LeftLowerArm",
  "LeftHand",
  "RightUpperArm",
  "RightLowerArm",
  "RightHand",
  "LeftUpperLeg",
  "LeftLowerLeg",
  "LeftFoot",
  "RightUpperLeg",
  "RightLowerLeg",
  "RightFoot",
];
// Imported characters add three bones to each finger and thumb.
export const fingerJointNames = ["Left", "Right"].flatMap((side) =>
  ["Thumb", "Index", "Middle", "Ring", "Pinky"].flatMap((d) =>
    [1, 2, 3].map((n) => side + d + n),
  ),
);
type Node = {
  name?: string;
  mesh?: number;
  skin?: number;
  children?: number[];
  translation?: number[];
};
type Primitive = {
  attributes: { [name: string]: number };
  indices: number;
  material: number;
};
export function validateModel(file: Uint8Array, entry: Entry) {
  const problems: string[] = [];
  const fail = (text: string) => void problems.push(entry.id + ": " + text);
  let doc: ReturnType<typeof read>;
  try {
    doc = read(file);
  } catch (e) {
    return [entry.id + ": " + (e as Error).message];
  }
  const { json } = doc;
  if (json.asset?.version !== "2.0") fail("not glTF 2.0");
  if (json.scenes?.length !== 1) fail("expected exactly one scene");
  const budget = json.skins ? budgets.character : budgetFor(entry);
  if (file.length > budget) fail("larger than the " + budget + " byte budget");
  const nodes = json.nodes as Node[];
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const mesh of json.meshes as { primitives: Primitive[] }[])
    for (const p of mesh.primitives) {
      const a = p.attributes;
      if (a.POSITION === undefined || a.NORMAL === undefined) {
        fail("primitive without positions or normals");
        continue;
      }
      const at = values(doc, a.POSITION),
        normal = values(doc, a.NORMAL),
        index = values(doc, p.indices);
      if ([...at, ...normal].some((v) => !Number.isFinite(v)))
        fail("non-finite vertex data");
      if (at.length !== normal.length)
        fail("normal count differs from positions");
      const count = at.length / 3;
      if (index.some((i) => i >= count)) fail("index out of range");
      if (index.length % 3) fail("index count is not a multiple of three");
      triangles += index.length / 3;
      const declared = json.accessors[a.POSITION] as {
        min: number[];
        max: number[];
      };
      for (let i = 0; i < at.length; i++) {
        min[i % 3] = Math.min(min[i % 3], at[i]);
        max[i % 3] = Math.max(max[i % 3], at[i]);
        if (
          at[i] < declared.min[i % 3] - 1e-6 ||
          at[i] > declared.max[i % 3] + 1e-6
        )
          fail("position outside the accessor bounds");
      }
      // Front faces wind counter-clockwise about the vertex normals.
      for (let t = 0; t < index.length; t += 3) {
        const [i, j, k] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
        const e1 = [0, 1, 2].map((n) => at[j + n] - at[i + n]),
          e2 = [0, 1, 2].map((n) => at[k + n] - at[i + n]);
        const facing =
          (e1[1] * e2[2] - e1[2] * e2[1]) * normal[i] +
          (e1[2] * e2[0] - e1[0] * e2[2]) * normal[i + 1] +
          (e1[0] * e2[1] - e1[1] * e2[0]) * normal[i + 2];
        if (!(facing > 0)) {
          fail("triangle winds against its normal");
          break;
        }
      }
      // Normals stored in bytes are within a byte's step of unit length.
      const stored = (json.accessors[a.NORMAL] as { componentType: number })
        .componentType;
      const slack = stored === 5126 ? 1e-3 : 0.012;
      for (let v = 0; v < normal.length; v += 3)
        if (
          Math.abs(Math.hypot(normal[v], normal[v + 1], normal[v + 2]) - 1) >
          slack
        ) {
          fail("normal is not unit length");
          break;
        }
      const mat = (json.materials as { extras?: { colour?: string } }[])[
        p.material
      ];
      if (!mat?.extras?.colour) fail("material without a palette colour");
      if (a.JOINTS_0 !== undefined) {
        const joint = values(doc, a.JOINTS_0),
          weight = values(doc, a.WEIGHTS_0);
        const limit = (json.skins?.[0]?.joints as number[])?.length ?? 0;
        if (joint.some((j) => j >= limit))
          fail("vertex bound to a missing joint");
        for (let v = 0; v < weight.length; v += 4) {
          const sum = weight[v] + weight[v + 1] + weight[v + 2] + weight[v + 3];
          if (
            Math.abs(sum - 1) > 1e-4 ||
            weight.slice(v, v + 4).some((w) => w < 0)
          ) {
            fail("skin weights do not sum to one");
            break;
          }
        }
      }
    }
  if (!triangles) fail("no triangles");
  if (triangles !== entry.triangles)
    fail("triangle count differs from the manifest");
  const size = [0, 1, 2].map((i) => max[i] - min[i]);
  if (size.some((s) => s > 50)) fail("larger than 50 m: wrong units?");
  if (Math.max(...size) < 0.01) fail("smaller than 1 cm: wrong units?");
  size.forEach((s, i) => {
    if (Math.abs(s - entry.dimensions[i]) > 0.002)
      fail("dimension " + "xyz"[i] + " differs from the manifest");
  });
  if (entry.collision)
    entry.collision.size.forEach((s, i) => {
      if (Math.abs(s - size[i]) > 0.002)
        fail("model does not fill its collision box on " + "xyz"[i]);
    });
  for (const name of Object.keys(entry.sockets))
    if (!nodes.some((n) => n.name === "socket:" + name))
      fail("missing socket " + name);
  // Textures are files beside the model, each listed in the manifest.
  const images = (json as { images?: { uri?: string }[] }).images ?? [];
  const listed = (entry.textures ?? []).map((t) => t.path);
  const folder = entry.model.slice(0, entry.model.lastIndexOf("/") + 1);
  for (const image of images)
    if (!image.uri || !listed.includes(folder + image.uri))
      fail("texture not listed in the manifest: " + image.uri);
  if (listed.length !== images.length)
    fail("manifest lists textures the model does not use");
  if (json.skins) problems.push(...validateSkin(doc, entry));
  else if (entry.animations.length)
    fail("animations listed without a skeleton");
  return problems;
}
function validateSkin(doc: ReturnType<typeof read>, entry: Entry) {
  const problems: string[] = [];
  const fail = (text: string) => void problems.push(entry.id + ": " + text);
  const { json } = doc,
    nodes = json.nodes as Node[];
  const skin = json.skins![0] as {
    joints: number[];
    inverseBindMatrices: number;
  };
  const joints = skin.joints;
  const named = joints.map((j) => nodes[j].name);
  const fingered =
    (json.extras as { skeleton?: string } | undefined)?.skeleton ===
    "crosswind-humanoid-17-fingers";
  if (fingered !== (entry.skeleton === "crosswind-humanoid-17-fingers"))
    fail("skeleton differs from the manifest");
  const expected = fingered ? [...jointNames, ...fingerJointNames] : jointNames;
  if (named.join() !== expected.join())
    fail("joints do not match the humanoid specification");
  // Each joint's parent must come earlier in the list.
  const parentOf = new Map<number, number>();
  nodes.forEach((n, i) => n.children?.forEach((c) => parentOf.set(c, i)));
  joints.forEach((j, i) => {
    const parent = joints.indexOf(parentOf.get(j) ?? -1);
    if (i && (parent < 0 || parent >= i))
      fail("joint " + named[i] + " precedes its parent");
  });
  if (values(doc, skin.inverseBindMatrices).length !== joints.length * 16)
    fail("wrong number of inverse bind matrices");
  const animations = (json.animations ?? []) as {
    name: string;
    samplers: { input: number; output: number }[];
    channels: { sampler: number; target: { node: number; path: string } }[];
  }[];
  if (animations.map((a) => a.name).join() !== entry.animations.join())
    fail("animations differ from the manifest");
  for (const a of animations) {
    for (const c of a.channels) {
      if (!joints.includes(c.target.node))
        fail(a.name + " animates a node that is not a joint");
      const s = a.samplers[c.sampler];
      const time = values(doc, s.input),
        out = values(doc, s.output);
      if (time[0] !== 0 || time.some((t, i) => i && t <= time[i - 1]))
        fail(a.name + " has unordered key times");
      const width = c.target.path === "rotation" ? 4 : 3;
      if (out.length !== time.length * width)
        fail(a.name + " has mismatched keys");
      if (width === 4)
        for (let i = 0; i < out.length; i += 4)
          if (Math.abs(Math.hypot(...out.slice(i, i + 4)) - 1) > 1e-3) {
            fail(a.name + " has a rotation that is not unit length");
            break;
          }
    }
  }
  return problems;
}
const categories = ["weapons", "props", "characters", "buildings"];
export function validateManifest(
  manifest: Manifest,
  files: Map<string, Uint8Array>,
  hash: (file: Uint8Array) => string,
) {
  const problems: string[] = [];
  if (manifest.units !== "metres")
    problems.push("manifest units must be metres");
  const seen = new Set<string>();
  for (const e of manifest.assets) {
    const fail = (text: string) => void problems.push(e.id + ": " + text);
    if (seen.has(e.id)) fail("duplicate id");
    seen.add(e.id);
    if (!/^[a-z]+\.[a-z0-9]+$/.test(e.id)) fail("id is not category.name");
    if (!categories.includes(e.category)) fail("unknown category");
    if (!e.licence.trim()) fail("no licence recorded");
    if (!e.source.trim() || !e.provenance.trim())
      fail("no provenance recorded");
    if (e.scale !== 1) fail("scale must be 1: models are authored in metres");
    const file = files.get(e.model);
    if (!file) {
      fail("model file is missing");
      continue;
    }
    if (file.length !== e.bytes) fail("file size differs from the manifest");
    if (hash(file) !== e.sha256) fail("file hash differs from the manifest");
    problems.push(...validateModel(file, e));
    for (const t of e.textures ?? []) {
      const image = files.get(t.path);
      if (!image) fail("texture file is missing: " + t.path);
      else if (image.length !== t.bytes || hash(image) !== t.sha256)
        fail("texture differs from the manifest: " + t.path);
    }
    let previous = 0;
    for (const lod of e.lods) {
      const coarse = files.get(lod.model);
      if (!coarse) fail("level of detail file is missing");
      else {
        if (lod.triangles >= e.triangles)
          fail("level of detail is not simpler");
        if (lod.distance <= previous)
          fail("level of detail distances must increase");
        previous = lod.distance;
        problems.push(
          ...validateModel(coarse, {
            ...e,
            triangles: lod.triangles,
            // A coarser model may be slightly smaller than the full one.
            dimensions: e.dimensions,
            collision: null,
            sockets: {},
          }).filter((p) => !p.includes("dimension")),
        );
      }
    }
  }
  return problems;
}
