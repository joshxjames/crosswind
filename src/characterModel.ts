import {
  Bone,
  Color3,
  Geometry,
  Matrix,
  Mesh,
  MultiMaterial,
  PBRMaterial,
  Quaternion,
  Skeleton,
  SubMesh,
  Texture,
  TransformNode,
  VertexData,
  type Scene,
} from "@babylonjs/core";
import { fingerTurns, parseModel, type Model } from "./characterRig";
import { ClothTint, type Dye } from "./clothTint";
import { clothLayout, type ClothBone } from "./cloth";
import { scatter } from "./scatter";
import type { ScatterKind } from "./scatterShading";
import { index, names, type BoneName, type Pose, type Rig } from "./skeleton";

// Imported character models (tools/asset-pipeline/characters.ts), drawn on
// the game's skeleton: the same 17 joints as the procedural figure, driven by
// the same poses, plus finger bones that curl for a grip. The procedural
// figure (src/character.ts) stays as the fallback.
const urls = import.meta.glob<string>(
  [
    "../assets/models/characters/*.glb",
    "!../assets/models/characters/humanoid.glb",
    "../assets/models/characters/textures/*",
  ],
  { query: "?url", import: "default", eager: true },
);
export type LoadedModel = {
  model: Model;
  geometry: Geometry;
  // Index range of each material's triangles.
  ranges: {
    material: number;
    group: string;
    start: number;
    vertices: number;
    first: number;
    count: number;
  }[];
  materials: PBRMaterial[];
  // Re-dyed and re-tinted copies of the materials, by look.
  looks: Map<string, PBRMaterial[]>;
  // Extra bones the clothes hang from (src/cloth.ts), after the model's.
  // (Missing in models made up for tests: no cloth bones then.)
  cloth?: ClothBone[];
};
// How a figure wears a model: the optional pieces it shows (the body is
// always shown), a dye for the green cloth, and a hair colour.
export type Look = {
  wear?: string[];
  dye?: Dye;
  hair?: [number, number, number];
};
const loaded = new Map<string, Promise<LoadedModel>>();
// Loads a model once per scene: its geometry and materials are shared by
// every figure that wears it.
export function loadCharacterModel(scene: Scene, name: string) {
  let p = loaded.get(name);
  if (!p) {
    p = load(scene, name);
    loaded.set(name, p);
  }
  return p;
}
export const characterModelNames = () =>
  Object.keys(urls)
    .filter((u) => u.endsWith(".glb"))
    .map((u) => u.slice(u.lastIndexOf("/") + 1, -4));
async function load(scene: Scene, name: string): Promise<LoadedModel> {
  const url = urls["../assets/models/characters/" + name + ".glb"];
  if (!url) throw Error("Character model is not bundled: " + name);
  const response = await fetch(url);
  if (!response.ok) throw Error("Character model failed to load: " + name);
  const model = parseModel(await response.arrayBuffer());
  // One vertex buffer for all materials, each material a submesh.
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    joints: number[] = [],
    weights: number[] = [],
    indices: number[] = [];
  const ranges: LoadedModel["ranges"] = [];
  // Skirt hems, long hair and the hood swing on bones of their own
  // (src/cloth.ts): their vertices are weighted to them here, once.
  const cloth = clothLayout(model);
  for (const [n, p] of model.primitives.entries()) {
    const base = positions.length / 3;
    ranges.push({
      material: p.material,
      group: p.group,
      start: base,
      vertices: p.positions.length / 3,
      first: indices.length,
      count: p.indices.length,
    });
    positions.push(...p.positions);
    normals.push(...p.normals);
    uvs.push(...p.uvs);
    joints.push(...cloth.joints[n]);
    weights.push(...cloth.weights[n]);
    for (const i of p.indices) indices.push(i + base);
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.uvs = uvs;
  data.matricesIndices = joints;
  data.matricesWeights = weights;
  data.indices = indices;
  const geometry = new Geometry("character " + name, scene, data, false);
  const texture = (uri: string | undefined, colour: boolean) => {
    if (!uri) return null;
    const file = urls["../assets/models/characters/" + uri];
    if (!file) throw Error("Character texture is not bundled: " + uri);
    // glTF texture coordinates start at the top of the image.
    const t = new Texture(file, scene, { invertY: false });
    t.gammaSpace = colour;
    return t;
  };
  const materials = model.materials.map((m) => {
    const material = new PBRMaterial(name + " " + m.name, scene);
    material.albedoTexture = texture(m.base, true);
    material.albedoColor = new Color3(...m.tint);
    const orm = texture(m.orm, false);
    if (orm) {
      material.metallicTexture = orm;
      material.useRoughnessFromMetallicTextureAlpha = false;
      material.useRoughnessFromMetallicTextureGreen = true;
      material.useMetallnessFromMetallicTextureBlue = true;
      material.useAmbientOcclusionFromMetallicTextureRed = m.occlusion;
    }
    material.metallic = m.metallic;
    material.roughness = m.roughness;
    material.bumpTexture = texture(m.normal, false);
    // The file is mirrored into the game's left-handed space, as the glTF
    // loader does it, so its normal maps are read the same way.
    material.invertNormalMapX = true;
    material.invertNormalMapY = false;
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    material.environmentIntensity = 0.85;
    const kind = scatterKind(m.name);
    if (kind) scatter(material, kind);
    return material;
  });
  return {
    model,
    geometry,
    ranges,
    materials,
    looks: new Map(),
    cloth: cloth.bones,
  };
}
// How light passes through each of a model's materials: skin glows through
// at the ears and fingers, hair at its edges, and the rest takes the rim.
// The eyes go without.
export function scatterKind(name: string): ScatterKind | null {
  if (/skin/i.test(name)) return "skin";
  if (/^hair/i.test(name)) return "hair";
  if (/^eyes?$/i.test(name)) return null;
  return "wear";
}
function lookMaterials(loaded: LoadedModel, look: Look) {
  if (!look.dye && !look.hair) return loaded.materials;
  const key = JSON.stringify([look.dye, look.hair]);
  let list = loaded.looks.get(key);
  if (list) return list;
  list = loaded.materials.map((m, i) => {
    const name = loaded.model.materials[i].name;
    const hair = look.hair && name.startsWith("hair");
    const cloth = look.dye && (name === "ranger" || name === "peasant");
    if (!hair && !cloth) return m;
    const copy = m.clone(m.name + " " + key);
    if (hair) copy.albedoColor = new Color3(...look.hair!);
    if (cloth) new ClothTint(copy, look.dye!);
    const kind = scatterKind(name);
    if (kind) scatter(copy, kind);
    return copy;
  });
  loaded.looks.set(key, list);
  return list;
}

// A figure wearing a loaded model. Same shape as createCharacter's result,
// plus `grip` to curl the fingers.
export function createModelCharacter(
  scene: Scene,
  rig: Rig,
  loaded: LoadedModel,
  look: Look = {},
) {
  const { model } = loaded;
  const k = rig.height / model.height;
  const root = new TransformNode("character", scene);
  const skeleton = new Skeleton("humanoid", "humanoid", scene);
  const nodes: TransformNode[] = [],
    bones: Bone[] = [];
  const binds: Matrix[] = [];
  model.names.forEach((name, i) => {
    const parent = model.parents[i];
    const [x, y, z] =
      i < names.length ? rig.offsets[i] : model.offsets[i].map((v) => v * k);
    const node = new TransformNode(name, scene);
    node.parent = parent < 0 ? root : nodes[parent];
    node.position.set(x, y, z);
    node.rotationQuaternion = Quaternion.Identity();
    nodes.push(node);
    // Bind frame: the inverse bind matrix, scaled to the figure's height.
    const inverse = Matrix.FromArray(model.inverse[i]).multiply(
      Matrix.Scaling(k, k, k),
    );
    const bind = inverse.invert();
    binds.push(bind);
    const local =
      parent < 0 ? bind : bind.multiply(binds[parent].clone().invert());
    const bone = new Bone(
      name,
      skeleton,
      parent < 0 ? null : bones[parent],
      Matrix.Translation(x, y, z),
      null,
      local,
      i,
    );
    bone.linkTransformNode(node);
    bones.push(bone);
  });
  // The cloth bones (src/cloth.ts): each at its pivot on its parent, bound
  // as the parent is, so at rest they skin just as it does.
  const clothBones = loaded.cloth ?? [];
  const clothNodes = clothBones.map((c, j) => {
    const [x, y, z] = c.local.map((v) => v * k);
    const node = new TransformNode(c.name, scene);
    node.parent = nodes[c.parent];
    node.position.set(x, y, z);
    node.rotationQuaternion = Quaternion.Identity();
    const bind = Matrix.FromArray(model.inverse[c.parent])
      .multiply(Matrix.Scaling(k, k, k))
      .multiply(Matrix.Translation(-x, -y, -z))
      .invert();
    const bone = new Bone(
      c.name,
      skeleton,
      bones[c.parent],
      Matrix.Translation(x, y, z),
      null,
      bind.multiply(binds[c.parent].clone().invert()),
      model.names.length + j,
    );
    bone.linkTransformNode(node);
    return node;
  });
  const mesh = new Mesh("figure", scene);
  loaded.geometry.applyToMesh(mesh);
  // The optional pieces it shows, changed as it goes (the hero's hair goes
  // under the hood).
  const wear = (groups: string[]) => {
    mesh.subMeshes = [];
    for (const r of loaded.ranges)
      if (r.group === "body" || groups.includes(r.group))
        new SubMesh(r.material, r.start, r.vertices, r.first, r.count, mesh);
  };
  wear(look.wear ?? []);
  const multi = new MultiMaterial("figure", scene);
  multi.subMaterials = lookMaterials(loaded, look);
  mesh.material = multi;
  mesh.skeleton = skeleton;
  mesh.numBoneInfluencers = 4;
  mesh.parent = root;
  mesh.receiveShadows = true;
  // The bind-pose bounds do not follow rolls and dives.
  mesh.alwaysSelectAsActiveMesh = true;
  let hands = [-1, -1];
  const grip = (left: number, right: number) => {
    if (left === hands[0] && right === hands[1]) return;
    hands = [left, right];
    fingerTurns(model, left, right).forEach((q, i) => {
      if (i >= names.length)
        nodes[i].rotationQuaternion!.set(q[0], q[1], q[2], q[3]);
    });
  };
  grip(0, 0);
  return {
    root,
    mesh,
    wear,
    // Attachment point that follows a joint, for gear and markers.
    socket(bone: BoneName, x = 0, y = 0, z = 0) {
      const node = new TransformNode(bone + " socket", scene);
      node.parent = nodes[index[bone]];
      node.position.set(x * rig.scale, y * rig.scale, z * rig.scale);
      return node;
    },
    apply(pose: Pose) {
      for (let i = 0; i < names.length; i++) {
        const q = pose.q[i];
        nodes[i].rotationQuaternion!.set(q[0], q[1], q[2], q[3]);
      }
      const [x, y, z] = rig.offsets[0];
      nodes[0].position.set(
        x + pose.root[0],
        y + pose.root[1],
        z + pose.root[2],
      );
    },
    // Curl the fingers: 0 relaxed, 1 closed round a handle.
    grip,
    // The cloth bones' turns in their parents' frames (src/clothVisuals.ts).
    cloth: {
      bones: clothBones,
      first: model.names.length,
      set(q: readonly (readonly number[])[]) {
        q.forEach((r, j) =>
          clothNodes[j]?.rotationQuaternion!.set(r[0], r[1], r[2], r[3]),
        );
      },
    },
    dispose() {
      // Every figure of the model shares its geometry, which Babylon would
      // dispose with the last mesh that has it: all later figures would then
      // be invisible. Let go of it first.
      mesh.geometry?.releaseForMesh(mesh, false);
      root.dispose();
      skeleton.dispose();
      multi.dispose(false, false);
    },
  };
}
