import {
  multiply,
  names,
  referenceHeight,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// The game side of an imported character model (tools/asset-pipeline/
// characters.ts): reads the .glb, mirrors it into game space and works out
// the skinning. No rendering here, so the retargeting can be tested.
// The file holds the game's 17 bones and then 30 finger bones, unrotated at
// rest; their inverse bind matrices take the model's T-pose to that rest.
export type Accessor = number[];
export type ModelPrimitive = {
  material: number;
  // A piece a figure may leave out ("hood", "hair", "beard"), or "body".
  group: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  joints: number[];
  weights: number[];
  indices: number[];
};
export type ModelMaterial = {
  name: string;
  // Linear base colour multiplier.
  tint: [number, number, number];
  base?: string;
  normal?: string;
  orm?: string;
  occlusion: boolean;
  metallic: number;
  roughness: number;
};
export type Model = {
  names: string[];
  parents: number[];
  // Rest offsets from the parent joint, game space, model scale.
  offsets: Vec[];
  // Column-major inverse bind matrices, game space.
  inverse: number[][];
  // Finger curl axis in the hand's rest frame (zero for the body bones).
  flex: Vec[];
  height: number;
  primitives: ModelPrimitive[];
  materials: ModelMaterial[];
};
type Json = {
  nodes: { name: string; children?: number[]; translation?: number[] }[];
  meshes: {
    primitives: {
      attributes: { [k: string]: number };
      indices: number;
      material: number;
      extras?: { group?: string };
    }[];
  }[];
  materials: {
    name: string;
    pbrMetallicRoughness: {
      baseColorTexture?: { index: number };
      metallicRoughnessTexture?: { index: number };
      baseColorFactor?: number[];
      metallicFactor?: number;
      roughnessFactor?: number;
    };
    normalTexture?: { index: number };
    occlusionTexture?: { index: number };
  }[];
  textures: { source: number }[];
  images: { uri: string }[];
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    normalized?: boolean;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  skins: { joints: number[]; inverseBindMatrices: number }[];
  extras: {
    skeleton: string;
    height: number;
    fingers: { name: string; flex: number[] }[];
  };
};
const widths: { [t: string]: number } = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT4: 16,
};
export function parseModel(file: ArrayBuffer | Uint8Array): Model {
  const bytes = file instanceof Uint8Array ? file : new Uint8Array(file);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw Error("Not a GLB file");
  const length = view.getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(bytes.subarray(20, 20 + length)),
  ) as Json;
  const binAt = 20 + length + 8;
  const read = (index: number) => {
    const a = json.accessors[index],
      v = json.bufferViews[a.bufferView];
    const width = widths[a.type],
      size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1, 5120: 1 }[a.componentType]!;
    const stride = v.byteStride ?? width * size,
      start = binAt + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out: number[] = Array.from({ length: a.count * width }, () => 0);
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < width; c++) {
        const at = start + i * stride + c * size;
        let x: number;
        if (a.componentType === 5126) x = view.getFloat32(at, true);
        else if (a.componentType === 5125) x = view.getUint32(at, true);
        else if (a.componentType === 5123)
          x = view.getUint16(at, true) / (a.normalized ? 65535 : 1);
        else if (a.componentType === 5121)
          x = view.getUint8(at) / (a.normalized ? 255 : 1);
        else x = Math.max(-1, view.getInt8(at) / (a.normalized ? 127 : 1));
        out[i * width + c] = x;
      }
    return out;
  };
  const skin = json.skins[0];
  const jointNames = skin.joints.map((j) => json.nodes[j].name);
  if (
    json.extras?.skeleton !== "crosswind-humanoid-17-fingers" ||
    jointNames.slice(0, names.length).join() !== names.join()
  )
    throw Error("Not a Crosswind character model");
  const parentOf = new Map<number, number>();
  json.nodes.forEach((n, i) => n.children?.forEach((c) => parentOf.set(c, i)));
  const jointParents = skin.joints.map((j) =>
    skin.joints.indexOf(parentOf.get(j) ?? -1),
  );
  // Mirror X: positions and directions negate x; a matrix is conjugated by
  // the mirror, which negates the entries that mix x with y or z.
  const mirror = (v: number[]): Vec => [-v[0] + 0, v[1], v[2]];
  const ibm = read(skin.inverseBindMatrices);
  const inverse = jointNames.map((_, i) => {
    const m = ibm.slice(i * 16, i * 16 + 16);
    return m.map((x, k) => {
      const col = Math.floor(k / 4),
        row = k % 4;
      return (col === 0) !== (row === 0) && row < 3 ? -x + 0 : x;
    });
  });
  const flexOf = new Map(json.extras.fingers.map((f) => [f.name, f.flex]));
  const texture = (t?: { index: number }) =>
    t ? json.images[json.textures[t.index].source].uri : undefined;
  const primitives = json.meshes[0].primitives.map((p) => {
    const positions = read(p.attributes.POSITION),
      normals = read(p.attributes.NORMAL);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = -positions[i] + 0;
      normals[i] = -normals[i] + 0;
    }
    // Mirroring turns the winding over: swap two corners back.
    const indices = read(p.indices);
    for (let i = 0; i < indices.length; i += 3)
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    return {
      material: p.material,
      group: p.extras?.group ?? "body",
      positions,
      normals,
      uvs: read(p.attributes.TEXCOORD_0),
      joints: read(p.attributes.JOINTS_0),
      weights: read(p.attributes.WEIGHTS_0),
      indices,
    };
  });
  return {
    names: jointNames,
    parents: jointParents,
    offsets: skin.joints.map((j) => mirror(json.nodes[j].translation!)),
    inverse,
    flex: jointNames.map((n) => (flexOf.get(n) ?? [0, 0, 0]) as Vec),
    height: json.extras.height,
    primitives,
    materials: json.materials.map((m) => ({
      name: m.name,
      tint: (m.pbrMetallicRoughness.baseColorFactor?.slice(0, 3) ?? [
        1, 1, 1,
      ]) as [number, number, number],
      base: texture(m.pbrMetallicRoughness.baseColorTexture),
      orm: texture(m.pbrMetallicRoughness.metallicRoughnessTexture),
      normal: texture(m.normalTexture),
      occlusion: !!m.occlusionTexture,
      metallic: m.pbrMetallicRoughness.metallicFactor ?? 1,
      roughness: m.pbrMetallicRoughness.roughnessFactor ?? 1,
    })),
  };
}
// The game rig that fits a model, at a given standing height. The joints
// are the model's own, so the game's IK and the mesh agree on every limb.
export function modelRig(model: Model, height = model.height): Rig {
  const k = height / model.height;
  return {
    height,
    scale: height / referenceHeight,
    offsets: model.offsets
      .slice(0, names.length)
      .map(([x, y, z]) => [x * k, y * k, z * k] as Vec),
  };
}
// How far each finger joint curls, relaxed and closed, in degrees. The
// thumb closes less across the palm.
const curl = {
  relaxed: [12, 22, 16],
  closed: [62, 88, 58],
  thumb: [8, 18, 14],
  thumbClosed: [24, 36, 30],
};
// The local rotation of every finger bone for a grip from 0 (relaxed) to 1
// (a closed fist round a handle), per hand.
export function fingerTurns(model: Model, left: number, right: number) {
  return model.names.map((name, i): Quat => {
    if (i < names.length) return [0, 0, 0, 1];
    const g = name.startsWith("Left") ? left : right,
      n = +name.slice(-1) - 1,
      thumb = name.includes("Thumb");
    const angle =
      (thumb ? curl.thumb : curl.relaxed)[n] +
      ((thumb ? curl.thumbClosed : curl.closed)[n] -
        (thumb ? curl.thumb : curl.relaxed)[n]) *
        g;
    const [x, y, z] = model.flex[i],
      s = Math.sin((angle * Math.PI) / 360);
    return [x * s, y * s, z * s, Math.cos((angle * Math.PI) / 360)];
  });
}
// Joint frames of the model's skeleton for a pose: the body from the
// game's own solver, the fingers on from the hands.
export function modelJoints(
  model: Model,
  rig: Rig,
  pose: Pose,
  fingers: Quat[],
) {
  const k = rig.height / model.height;
  const body = solve(rig, pose);
  const at = [...body.at],
    turn = [...body.turn];
  for (let i = names.length; i < model.names.length; i++) {
    const p = model.parents[i];
    at[i] = add(at[p], rotate(turn[p], scaled(model.offsets[i], k)));
    turn[i] = multiply(turn[p], fingers[i]);
  }
  return { at, turn };
}
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scaled = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
// Where a model-space point bound wholly to one bone lands in a pose.
export function skinPoint(
  model: Model,
  rig: Rig,
  joints: ReturnType<typeof modelJoints>,
  bone: number,
  v: Vec,
): Vec {
  const k = rig.height / model.height,
    m = model.inverse[bone];
  const local: Vec = [
    (m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) * k,
    (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) * k,
    (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]) * k,
  ];
  return add(joints.at[bone], rotate(joints.turn[bone], local));
}
// The model-space joint that a bone turns about: the inverse bind matrix
// takes it to the bone's origin.
export function pivot(model: Model, bone: number): Vec {
  const m = model.inverse[bone];
  const t: Vec = [-m[12], -m[13], -m[14]];
  // The rotation is orthonormal: its inverse is its transpose.
  return [
    m[0] * t[0] + m[1] * t[1] + m[2] * t[2],
    m[4] * t[0] + m[5] * t[1] + m[6] * t[2],
    m[8] * t[0] + m[9] * t[1] + m[10] * t[2],
  ];
}
