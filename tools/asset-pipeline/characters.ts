import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { BYTE, Builder, FLOAT, UBYTE, UINT, USHORT } from "./glb.ts";
import {
  accessor,
  readGltf,
  type SourceGltf,
  type SourcePrimitive,
} from "./gltf.ts";
import { convertImages, type ImageJob } from "./images.ts";
import { imported } from "./imported.ts";
import { bare, handsFrom, laySkin } from "./skin.ts";
import {
  names as bodyNames,
  parents as bodyParents,
} from "../../src/skeleton.ts";

// Imports Quaternius's CC0 characters (Universal Base Characters and the
// Modular Character Outfits - Fantasy pack) into the game's skeleton.
//   npm run assets:characters
// reads the raw downloads under vendor/ (not in the repository) and writes
// assets/models/characters/*.glb and their textures, which are committed.
// `npm run assets` then lists the committed files in the manifest, so the
// pipeline's check runs without the downloads.
//
// Retargeting is done here, once, rather than every frame. The source rig
// (65 bones, UE-mannequin names, T-pose) is folded onto the game's 17 bones
// plus 30 finger bones:
// - each source bone's skin weights go to one game bone (spine_02 is shared
//   by Spine and Chest; clavicles ride on the Chest; the ball of the foot on
//   the Foot),
// - the game skeleton's rest offsets are measured from the model, so the
//   joints sit where the mesh bends and nothing is stretched,
// - each game bone's inverse bind matrix holds the turn from the model's
//   T-pose to the game's rest pose (arms hanging, palms in, thumbs forward,
//   legs straight), so the game's pose quaternions, which are relative to
//   that rest pose, play on the mesh unchanged.
// File space is glTF's: right-handed, the figure facing +Z, its left at +X.
// The game mirrors X when it loads the file.
const root = resolve(import.meta.dirname, "../..");
const vendor = resolve(root, "vendor/quaternius");
const base = vendor + "/ubc/Universal Base Characters[Standard]";
const bodies = base + "/Base Characters/Godot - UE";
const hair = base + "/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)";
const outfits =
  vendor +
  "/outfits/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits";
const textures = "assets/models/characters/textures/";

type V3 = [number, number, number];
type M4 = number[];
// Column-major 4x4 matrices, as glTF stores them.
const mul = (a: M4, b: M4) => {
  const o = Array.from({ length: 16 }, () => 0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const point = (m: M4, v: V3): V3 => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
];
const direction = (m: M4, v: V3): V3 => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
];
// Inverse of a rigid or uniformly scaled transform.
function invert(m: M4): M4 {
  const a = m;
  const det =
    a[0] * (a[5] * a[10] - a[9] * a[6]) -
    a[4] * (a[1] * a[10] - a[9] * a[2]) +
    a[8] * (a[1] * a[6] - a[5] * a[2]);
  const r = [
    (a[5] * a[10] - a[6] * a[9]) / det,
    (a[2] * a[9] - a[1] * a[10]) / det,
    (a[1] * a[6] - a[2] * a[5]) / det,
    0,
    (a[6] * a[8] - a[4] * a[10]) / det,
    (a[0] * a[10] - a[2] * a[8]) / det,
    (a[2] * a[4] - a[0] * a[6]) / det,
    0,
    (a[4] * a[9] - a[5] * a[8]) / det,
    (a[1] * a[8] - a[0] * a[9]) / det,
    (a[0] * a[5] - a[1] * a[4]) / det,
    0,
    0,
    0,
    0,
    1,
  ];
  const t = direction(r, [a[12], a[13], a[14]]);
  r[12] = -t[0];
  r[13] = -t[1];
  r[14] = -t[2];
  return r;
}
const translation = (m: M4): V3 => [m[12], m[13], m[14]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => {
  const l = len(a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
// Rotation (as a matrix) that takes orthonormal frame `from` onto `to`.
function align(from: V3[], to: V3[]): M4 {
  const m = Array.from({ length: 16 }, () => 0);
  m[15] = 1;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      m[c * 4 + r] =
        to[0][r] * from[0][c] + to[1][r] * from[1][c] + to[2][r] * from[2][c];
  return m;
}
// A frame whose first axis is `a` and second is `b` made perpendicular.
function frame(a: V3, b: V3): V3[] {
  const x = unit(a),
    y = unit(sub(b, scale(x, dot(b, x))));
  return [x, y, cross(x, y)];
}
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
// The shortest turn from one direction to another.
function swing(from: V3, to: V3): M4 {
  const a = unit(from),
    b = unit(to);
  const axis = cross(a, b),
    s = len(axis),
    c = dot(a, b);
  if (s < 1e-9) return identity();
  const [x, y, z] = scale(axis, 1 / s),
    t = 1 - c;
  return [
    t * x * x + c,
    t * x * y + s * z,
    t * x * z - s * y,
    0,
    t * x * y - s * z,
    t * y * y + c,
    t * y * z + s * x,
    0,
    t * x * z + s * y,
    t * y * z - s * x,
    t * z * z + c,
    0,
    0,
    0,
    0,
    1,
  ];
}
const identity = (): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const translate = ([x, y, z]: V3): M4 => [
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  1,
];

// The game's bones: the 17 of src/skeleton.ts, then three bones for each
// finger and the thumb, children of the hand.
const digits = ["Thumb", "Index", "Middle", "Ring", "Pinky"] as const;
export const fingerNames = (["Left", "Right"] as const).flatMap((side) =>
  digits.flatMap((d) => [1, 2, 3].map((n) => side + d + n)),
);
export const boneNames = [...bodyNames, ...fingerNames];
export const boneParents = [
  ...bodyParents,
  ...fingerNames.map((name) => {
    const n = +name.slice(-1);
    return n === 1
      ? bodyNames.indexOf(name.startsWith("Left") ? "LeftHand" : "RightHand")
      : bodyNames.length + fingerNames.indexOf(name.slice(0, -1) + (n - 1));
  }),
];
const bone = (name: string) => {
  const i = boneNames.indexOf(name);
  if (i < 0) throw Error("No bone " + name);
  return i;
};
// Where each source bone's weights go.
function target(source: string): [number, number][] {
  const side = source.endsWith("_l") ? "Left" : "Right";
  const fixed: { [name: string]: [string, number][] } = {
    root: [["Hips", 1]],
    pelvis: [["Hips", 1]],
    spine_01: [["Spine", 1]],
    spine_02: [
      ["Spine", 0.5],
      ["Chest", 0.5],
    ],
    spine_03: [["Chest", 1]],
    neck_01: [["Neck", 1]],
    Head: [["Head", 1]],
  };
  if (fixed[source]) return fixed[source].map(([n, w]) => [bone(n), w]);
  const stem = source.replace(/_(l|r)$/, "");
  const limb: { [name: string]: string } = {
    clavicle: "Chest",
    upperarm: side + "UpperArm",
    lowerarm: side + "LowerArm",
    hand: side + "Hand",
    thigh: side + "UpperLeg",
    calf: side + "LowerLeg",
    foot: side + "Foot",
    ball: side + "Foot",
    ball_leaf: side + "Foot",
  };
  if (limb[stem]) return [[bone(limb[stem]), 1]];
  const finger = /^(thumb|index|middle|ring|pinky)_0([1-4])(_leaf)?$/.exec(
    stem,
  );
  if (finger) {
    const d = finger[1][0].toUpperCase() + finger[1].slice(1);
    return [[bone(side + d + Math.min(3, +finger[2])), 1]];
  }
  throw Error("Unmapped source bone " + source);
}

// Joint positions of a source file's bind pose, by bone name.
function bindPose(g: SourceGltf) {
  const skin = g.json.skins[0],
    inverse = accessor(g, skin.inverseBindMatrices);
  const out = new Map<string, M4>();
  skin.joints.forEach((node, i) =>
    out.set(
      g.json.nodes[node].name!,
      invert(inverse.slice(i * 16, i * 16 + 16)),
    ),
  );
  return out;
}
type Skeleton = {
  // File-space rest offsets of every game bone from its parent.
  offsets: V3[];
  // File-space inverse bind matrices: T-pose mesh to game rest frames.
  inverse: M4[];
  // Game-space rest positions (X mirrored back), for checks.
  rest: V3[];
  // File-space rest positions.
  restFile: V3[];
  // Finger curl axes in game space, in the hand's rest frame.
  flex: V3[];
};
// Builds the game skeleton over a source bind pose.
function retarget(bind: Map<string, M4>): Skeleton {
  const at = (name: string) => translation(bind.get(name)!);
  const down: V3 = [0, -1, 0];
  const n = boneNames.length;
  const pivot: V3[] = [],
    turn: M4[] = Array.from({ length: n }, identity),
    offsets: V3[] = [];
  const set = (name: string, source: string) =>
    (pivot[bone(name)] = at(source));
  set("Hips", "pelvis");
  set("Spine", "spine_01");
  set("Chest", "spine_03");
  set("Neck", "neck_01");
  set("Head", "Head");
  for (const [side, s] of [
    ["Left", "l"],
    ["Right", "r"],
  ] as const) {
    set(side + "UpperArm", "upperarm_" + s);
    set(side + "LowerArm", "lowerarm_" + s);
    set(side + "Hand", "hand_" + s);
    set(side + "UpperLeg", "thigh_" + s);
    set(side + "LowerLeg", "calf_" + s);
    set(side + "Foot", "foot_" + s);
    for (const d of digits)
      for (const k of [1, 2, 3])
        set(side + d + k, d.toLowerCase() + "_0" + k + "_" + s);
    // Arms hang with the palms towards the body and the thumbs forward:
    // the line from the little finger's knuckle to the index finger's
    // points forward (+Z).
    const across = sub(at("index_01_" + s), at("pinky_01_" + s));
    const chain = [
      [side + "UpperArm", at("lowerarm_" + s)],
      [side + "LowerArm", at("hand_" + s)],
      [side + "Hand", at("middle_01_" + s)],
    ] as const;
    for (const [name, end] of chain) {
      const i = bone(name);
      turn[i] = align(
        frame(sub(end, pivot[i]), across),
        frame(down, [0, 0, 1]),
      );
    }
    const hand = turn[bone(side + "Hand")];
    for (const d of digits)
      for (const k of [1, 2, 3]) turn[bone(side + d + k)] = hand;
    // Legs are straightened with the least turn. The feet keep their angle.
    turn[bone(side + "UpperLeg")] = swing(
      sub(at("calf_" + s), at("thigh_" + s)),
      down,
    );
    turn[bone(side + "LowerLeg")] = swing(
      sub(at("foot_" + s), at("calf_" + s)),
      down,
    );
  }
  // Rest offsets. The trunk keeps the model's own curve. Limb segments
  // hang straight down their parent's -Y, as the game's IK expects. A
  // finger keeps its place in the hand, turned with it.
  const straight = new Set(
    ["LowerArm", "Hand", "LowerLeg", "Foot"].flatMap((b) => [
      "Left" + b,
      "Right" + b,
    ]),
  );
  boneNames.forEach((name, i) => {
    const p = boneParents[i];
    if (p < 0) offsets[i] = pivot[i];
    else if (straight.has(name))
      offsets[i] = [0, -len(sub(pivot[i], pivot[p])), 0];
    else if (i >= bodyNames.length)
      offsets[i] = direction(turn[i], sub(pivot[i], pivot[p]));
    else offsets[i] = sub(pivot[i], pivot[p]);
  });
  const restAt: V3[] = [];
  boneNames.forEach((_, i) => {
    const p = boneParents[i];
    restAt[i] =
      p < 0
        ? offsets[i]
        : ([0, 1, 2].map((a) => restAt[p][a] + offsets[i][a]) as V3);
  });
  // Mesh vertex v on bone i lands at rest[i] + turn[i] (v - pivot[i]).
  const inverse = boneNames.map((_, i) =>
    mul(turn[i], translate(scale(pivot[i], -1))),
  );
  const mirror = (v: V3): V3 => [-v[0] + 0, v[1], v[2]];
  // Curling a finger turns it towards the palm, which faces the body.
  const flex = boneNames.map((name, i): V3 => {
    if (i < bodyNames.length) return [0, 0, 0];
    const tip = name.endsWith("3")
      ? boneNames.indexOf(name) // the last bone points on from its parent
      : bone(name.slice(0, -1) + (+name.slice(-1) + 1));
    const from = tip === i ? boneParents[i] : i;
    const along = mirror(unit(sub(restAt[tip], restAt[from])));
    const palm: V3 = name.startsWith("Left") ? [1, 0, 0] : [-1, 0, 0];
    return unit(cross(along, palm));
  });
  return { offsets, inverse, rest: restAt.map(mirror), restFile: restAt, flex };
}

type Part = {
  file: string;
  material: string;
  // A named piece the game can leave out (a hood, hair, a beard); the rest
  // of the figure is "body".
  group?: string;
  // Mesh names to take, or to leave out; all when left out.
  meshes?: string[];
  except?: string[];
  // Keeps a triangle when all three corners pass (bind-pose positions).
  keep?: (at: V3, weights: Map<string, number>) => boolean;
  // Armour that the source binds rigidly to one bone but that lies on
  // skin or cloth bent by several (a pauldron on the upper arm, over a
  // shoulder shared with the chest): its vertices take the weights of the
  // surface under them, the `onto` meshes of the same file, so it rides on
  // that surface instead of lifting off it or cutting into it.
  // `beneath` is skin the armour reaches past the cloth onto (the bare
  // upper arm under a pauldron's rim); it counts as further away than the
  // cloth by 2 cm, so the cloth leads where both are near.
  follow?: { meshes: string[]; onto: string[]; beneath?: string[] };
};
type Material = {
  colour: string;
  // Linear multiplier of the base colour (hair textures are grey).
  tint?: [number, number, number];
  base: ImageJob;
  normal?: ImageJob;
  orm?: ImageJob;
  // Crop the source textures to the texture coordinates the parts use.
  fit?: boolean;
};
type Character = {
  name: (typeof imported)[number]["name"];
  // Source of the bind pose that the skeleton is built on.
  bind: string;
  parts: Part[];
};
const job = (
  input: string,
  name: string,
  size: number,
  format: "jpeg" | "png" = "jpeg",
  recipe: "copy" | "orm" = "copy",
  quality = 0.86,
): ImageJob => ({
  input,
  out: textures + name + "." + (format === "jpeg" ? "jpg" : "png"),
  size: [size, size],
  recipe,
  format,
  quality,
});
const materials: { [key: string]: Material } = {
  ranger: {
    colour: "#4a5a2c",
    base: job(
      outfits + "/T_Ranger_BaseColor.png",
      "ranger_base",
      2048,
      "jpeg",
      "copy",
      0.84,
    ),
    normal: job(
      outfits + "/T_Ranger_Normal.png",
      "ranger_normal",
      1024,
      "jpeg",
      "copy",
      0.9,
    ),
    orm: job(
      outfits + "/T_Ranger_ORM.png",
      "ranger_orm",
      1024,
      "jpeg",
      "copy",
      0.88,
    ),
  },
  peasant: {
    colour: "#6b5238",
    base: job(
      outfits + "/T_Peasant_BaseColor.png",
      "peasant_base",
      2048,
      "jpeg",
      "copy",
      0.84,
    ),
    normal: job(
      outfits + "/T_Peasant_Normal.png",
      "peasant_normal",
      1024,
      "jpeg",
      "copy",
      0.9,
    ),
    orm: job(
      outfits + "/T_Peasant_ORM.png",
      "peasant_orm",
      1024,
      "jpeg",
      "copy",
      0.88,
    ),
  },
  // Only the head is taken from the base bodies. Its texture coordinates
  // spread over the whole sheet, so the sheet is kept whole.
  maleSkin: {
    colour: "#c08a68",
    base: job(
      base + "/Base Characters/Textures/T_Superhero_Male_Ligh.png",
      "male_skin_base",
      1024,
    ),
    normal: job(
      base +
        "/Base Characters/Textures/Normals Unity - Godot/T_Superhero_Male_Normal.png",
      "male_skin_normal",
      1024,
      "jpeg",
      "copy",
      0.9,
    ),
    orm: job(
      bodies + "/T_Superhero_Male_Roughness.png",
      "male_skin_orm",
      256,
      "jpeg",
      "orm",
    ),
  },
  femaleSkin: {
    colour: "#c79474",
    base: job(
      base + "/Base Characters/Textures/T_Superhero_Female_Light_BaseColor.png",
      "female_skin_base",
      1024,
    ),
    normal: job(
      base +
        "/Base Characters/Textures/Normals Unity - Godot/T_Superhero_Female_Normal.png",
      "female_skin_normal",
      1024,
      "jpeg",
      "copy",
      0.9,
    ),
    orm: job(
      bodies + "/T_Superhero_Female_Roughness.png",
      "female_skin_orm",
      256,
      "jpeg",
      "orm",
    ),
  },
  eyes: {
    colour: "#6b4a30",
    base: job(bodies + "/T_Eye_Brown.png", "eyes_base", 128),
  },
  hair1: {
    colour: "#3a2a1e",
    tint: [0.2, 0.11, 0.055],
    base: job(
      base + "/Hairstyles/Textures/T_Hair_1_BaseColor.png",
      "hair1_base",
      512,
    ),
    normal: job(
      base + "/Hairstyles/Textures/Normals Unity - Godot/T_Hair_1_Normal.png",
      "hair1_normal",
      512,
      "jpeg",
      "copy",
      0.9,
    ),
  },
  hair2: {
    colour: "#4a3324",
    tint: [0.26, 0.15, 0.07],
    base: job(
      base + "/Hairstyles/Textures/T_Hair_2_BaseColor.png",
      "hair2_base",
      512,
    ),
    normal: job(
      base + "/Hairstyles/Textures/Normals Unity - Godot/T_Hair_2_Normal.png",
      "hair2_normal",
      512,
      "jpeg",
      "copy",
      0.9,
    ),
  },
};
// The head and neck of a base body: everything above the collar line,
// which the outfits' collars and hoods overlap.
const head = (collar: number) => (at: V3, weights: Map<string, number>) =>
  at[1] > collar &&
  (weights.get("Head") ?? 0) + (weights.get("neck_01") ?? 0) > 0.4;
const face = (file: string, collar: number, skin: string, brows: string) => [
  {
    file,
    material: skin,
    meshes: [
      file.includes("Female")
        ? "Superhero_Female"
        : "Sphere.005_Retopology.004",
    ],
    keep: head(collar),
  },
  {
    file,
    material: "eyes",
    meshes: [file.includes("Female") ? "Eyes" : "Face.001"],
  },
  {
    file,
    material: brows,
    meshes: [file.includes("Female") ? "Eyebrows" : "Face"],
  },
];
const hairstyle = (name: string, group = "hair"): Part => ({
  file: hair + "/Hair_" + name + ".gltf",
  material: name === "Buns" || name === "Long" ? "hair2" : "hair1",
  group,
});
const maleBody = bodies + "/Superhero_Male_FullBody.gltf",
  femaleBody = bodies + "/Superhero_Female_FullBody.gltf";
export const characters: Character[] = [
  {
    name: "ranger",
    bind: outfits + "/Male_Ranger.gltf",
    parts: [
      {
        file: outfits + "/Male_Ranger.gltf",
        material: "ranger",
        except: ["Male_Ranger_Head_Hood"],
        follow: {
          meshes: ["Male_Ranger_Acc_Pauldron"],
          onto: ["Male_Ranger_Body.001"],
          beneath: ["Elf_Male_Body.004"],
        },
      },
      {
        file: outfits + "/Male_Ranger.gltf",
        material: "ranger",
        meshes: ["Male_Ranger_Head_Hood"],
        group: "hood",
      },
      ...face(maleBody, 1.47, "maleSkin", "hair1"),
      hairstyle("Buzzed"),
    ],
  },
  {
    name: "rangerf",
    bind: outfits + "/Female_Ranger.gltf",
    parts: [
      {
        file: outfits + "/Female_Ranger.gltf",
        material: "ranger",
        except: ["Female_Ranger_Head_Hood"],
        follow: {
          meshes: ["Female_Ranger_Acc_Pauldrons"],
          onto: ["Female_Ranger_Body.001"],
          beneath: ["Elf_Female_Body.002"],
        },
      },
      {
        file: outfits + "/Female_Ranger.gltf",
        material: "ranger",
        meshes: ["Female_Ranger_Head_Hood"],
        group: "hood",
      },
      ...face(femaleBody, 1.42, "femaleSkin", "hair2"),
      hairstyle("BuzzedFemale"),
    ],
  },
  {
    name: "peasant",
    bind: outfits + "/Male_Peasant.gltf",
    parts: [
      { file: outfits + "/Male_Peasant.gltf", material: "peasant" },
      ...face(maleBody, 1.47, "maleSkin", "hair1"),
      hairstyle("SimpleParted"),
      hairstyle("Beard", "beard"),
    ],
  },
  {
    name: "peasantf",
    bind: outfits + "/Female_Peasant.gltf",
    parts: [
      { file: outfits + "/Female_Peasant.gltf", material: "peasant" },
      ...face(femaleBody, 1.42, "femaleSkin", "hair2"),
      hairstyle("Long"),
      hairstyle("Buns", "buns"),
    ],
  },
];

type Vertex = {
  at: V3;
  normal: V3;
  uv: [number, number];
  joints: number[];
  weights: number[];
};
type Primitive = {
  material: string;
  group: string;
  vertices: Vertex[];
  indices: number[];
};
// Gives armour the game-bone weights of the surface under it, so the plate
// bends with the shoulder as the cloth and skin beneath it do instead of
// riding rigidly on the arm and lifting off the shoulder. Each vertex first
// blends the weights of the surface vertices about as near as the nearest
// one (a Gaussian falloff past the nearest distance, so the inner and outer
// faces of the plate and its rim standing off the arm agree), evened out
// over the plate's own mesh. The plate then takes, at each distance along
// the arm from the shoulder, the mean of those weights all round it:
// weights that change smoothly and only down the arm bend the plate over
// the shoulder like a hinge, where weights that change round it as well
// fold it over on itself as the arm goes overhead.
type Sampled = { at: V3; mixed: Map<number, number>; behind?: number };
function under(
  armour: Sampled[],
  indices: number[],
  surface: Sampled[],
  shoulder: V3,
  elbow: V3,
  spread = 0.03,
  passes = 12,
  band = 0.015,
) {
  const blend = (
    into: Map<number, number>,
    from: Map<number, number>,
    w: number,
  ) => {
    for (const [b, x] of from) into.set(b, (into.get(b) ?? 0) + x * w);
  };
  let field = armour.map((a) => {
    const d = surface.map(
      (s) =>
        Math.hypot(s.at[0] - a.at[0], s.at[1] - a.at[1], s.at[2] - a.at[2]) +
        (s.behind ?? 0),
    );
    const nearest = Math.min(...d);
    const mixed = new Map<number, number>();
    let total = 0;
    surface.forEach((s, i) => {
      const x = (d[i] - nearest) / spread;
      if (x > 3) return;
      const w = Math.exp(-x * x);
      total += w;
      blend(mixed, s.mixed, w);
    });
    for (const [b, x] of mixed) mixed.set(b, x / total);
    return mixed;
  });
  // Neighbours over the plate's triangles, with vertices split along
  // seams welded back together.
  const key = (v: V3) => v.map((x) => Math.round(x * 1e4)).join();
  const weld = new Map<string, number>();
  const of = armour.map((a, i) => {
    const k = key(a.at);
    if (!weld.has(k)) weld.set(k, i);
    return weld.get(k)!;
  });
  const near = armour.map(() => new Set<number>());
  for (let t = 0; t < indices.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = of[indices[t + k]],
        b = of[indices[t + ((k + 1) % 3)]];
      near[a].add(b);
      near[b].add(a);
    }
  for (let pass = 0; pass < passes; pass++)
    field = field.map((m, i) => {
      const n = [...near[i]];
      if (of[i] !== i || !n.length) return m;
      const out = new Map<number, number>();
      blend(out, m, 0.5);
      for (const j of n) blend(out, field[j], 0.5 / n.length);
      return out;
    });
  const axis = sub(elbow, shoulder),
    l = len(axis);
  const along = armour.map((a) => {
    const d = sub(a.at, shoulder);
    return (d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]) / l;
  });
  const means = armour.map((_, i) => {
    const out = new Map<number, number>();
    let n = 0;
    armour.forEach((_, j) => {
      if (Math.abs(along[j] - along[i]) > band) return;
      n++;
      blend(out, field[of[j]], 1);
    });
    for (const [b, x] of out) out.set(b, x / n);
    return out;
  });
  armour.forEach((a, i) => {
    a.mixed.clear();
    for (const [b, x] of means[i]) if (x > 1e-4) a.mixed.set(b, x);
  });
}
function gather(c: Character, skeleton: Skeleton, bind: Map<string, M4>) {
  const prims = new Map<string, Primitive>();
  for (const part of c.parts) {
    const g = readGltf(part.file);
    const skin = g.json.skins[0];
    const jointName = skin.joints.map((n) => g.json.nodes[n].name!);
    const own = accessor(g, skin.inverseBindMatrices);
    // Moves a vertex from this file's bind pose into the skeleton's.
    const transfer = skin.joints.map((_, j) =>
      mul(bind.get(jointName[j])!, own.slice(j * 16, j * 16 + 16)),
    );
    const same = part.file === c.bind;
    // A primitive's vertices in the skeleton's bind pose, with their source
    // weights by bone name and their game-bone weights.
    const read = (p: SourcePrimitive) => {
      const pos = accessor(g, p.attributes.POSITION),
        nor = accessor(g, p.attributes.NORMAL),
        jo = accessor(g, p.attributes.JOINTS_0),
        we = accessor(g, p.attributes.WEIGHTS_0);
      return Array.from({ length: pos.length / 3 }, (_, v) => {
        let at: V3 = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]],
          normal: V3 = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
        const w = new Map<string, number>();
        const mixed = new Map<number, number>();
        let total = 0;
        for (let k = 0; k < 4; k++) {
          const weight = we[v * 4 + k];
          if (weight <= 0) continue;
          total += weight;
          const name = jointName[jo[v * 4 + k]];
          w.set(name, (w.get(name) ?? 0) + weight);
        }
        if (!same) {
          const a: V3 = [0, 0, 0],
            b: V3 = [0, 0, 0];
          for (let k = 0; k < 4; k++) {
            const weight = we[v * 4 + k] / total;
            if (weight <= 0) continue;
            const m = transfer[jo[v * 4 + k]];
            point(m, at).forEach((x, i) => (a[i] += x * weight));
            direction(m, normal).forEach((x, i) => (b[i] += x * weight));
          }
          at = a;
          normal = b;
        }
        for (const [name, weight] of w)
          for (const [b, share] of target(name))
            mixed.set(b, (mixed.get(b) ?? 0) + (weight / total) * share);
        return { at, normal, w, mixed };
      });
    };
    const meshes = (names: string[] = []) =>
      g.json.meshes
        .filter((m) => names.includes(m.name ?? ""))
        .flatMap((m) => m.primitives.flatMap(read));
    const surface = [
      ...meshes(part.follow?.onto),
      ...meshes(part.follow?.beneath).map((s) => ({ ...s, behind: 0.02 })),
    ];
    if (part.follow && !surface.length)
      throw Error(part.file + ": no surface to follow");
    for (const mesh of g.json.meshes) {
      if (part.meshes && !part.meshes.includes(mesh.name ?? "")) continue;
      if (part.except?.includes(mesh.name ?? "")) continue;
      const follows = part.follow?.meshes.includes(mesh.name ?? "");
      for (const p of mesh.primitives) {
        const uv = accessor(g, p.attributes.TEXCOORD_0),
          idx = accessor(g, p.indices);
        const source = read(p);
        if (follows) {
          // The arm the plate is on, from the shoulder to the elbow.
          const arm = [...source[0].w.keys()][0];
          const from = translation(bind.get(arm)!),
            to = translation(bind.get(arm.replace("upper", "lower"))!);
          under(source, [...idx], surface, from, to);
        }
        const verts: Vertex[] = [],
          named: Map<string, number>[] = [];
        for (const [v, { at, normal, w, mixed }] of source.entries()) {
          // Four strongest influences, renormalised.
          const top = [...mixed]
            .sort((x, y) => y[1] - x[1] || x[0] - y[0])
            .slice(0, 4);
          const sum = top.reduce((s, [, x]) => s + x, 0);
          const weights = top.map(([, x]) => Math.round((x / sum) * 1e5) / 1e5);
          weights[0] =
            Math.round(
              (1 - weights.slice(1).reduce((s, x) => s + x, 0)) * 1e5,
            ) / 1e5;
          while (top.length < 4) {
            top.push([0, 0]);
            weights.push(0);
          }
          verts.push({
            at,
            normal: unit(normal),
            uv: [uv[v * 2], uv[v * 2 + 1]],
            joints: top.map(([b]) => b),
            weights,
          });
          named.push(w);
        }
        const group = part.group ?? "body",
          key = part.material + "/" + group;
        const prim = prims.get(key) ?? {
          material: part.material,
          group,
          vertices: [],
          indices: [],
        };
        prims.set(key, prim);
        const keyOf = (v: Vertex) =>
          [...v.at, ...v.normal, ...v.uv]
            .map((x) => Math.round(x * 1e5))
            .join() +
          "|" +
          v.joints.join() +
          "|" +
          v.weights.join();
        const seen = new Map<string, number>();
        prim.vertices.forEach((v, i) => seen.set(keyOf(v), i));
        const remap = new Map<number, number>();
        const use = (v: number) => {
          let i = remap.get(v);
          if (i !== undefined) return i;
          const key = keyOf(verts[v]);
          i = seen.get(key);
          if (i === undefined) {
            i = prim.vertices.length;
            prim.vertices.push(verts[v]);
            seen.set(key, i);
          }
          remap.set(v, i);
          return i;
        };
        for (let t = 0; t < idx.length; t += 3) {
          const tri = [idx[t], idx[t + 1], idx[t + 2]];
          if (part.keep && !tri.every((v) => part.keep!(verts[v].at, named[v])))
            continue;
          const [a, b2, c2] = tri.map(use);
          if (a === b2 || b2 === c2 || a === c2) continue;
          prim.indices.push(a, b2, c2);
        }
      }
    }
  }
  void skeleton;
  return [...prims.values()];
}

// Texture-coordinate bounds of a primitive, padded and snapped to texels.
function bounds(p: Primitive, size: number): [number, number, number, number] {
  let [u0, v0, u1, v1] = [1, 1, 0, 0];
  for (const i of p.indices) {
    const [u, v] = p.vertices[i].uv;
    u0 = Math.min(u0, u);
    v0 = Math.min(v0, v);
    u1 = Math.max(u1, u);
    v1 = Math.max(v1, v);
  }
  const pad = 8 / size;
  const snap = (x: number, up: boolean) =>
    Math.min(
      1,
      Math.max(
        0,
        (up ? Math.ceil : Math.floor)((x + (up ? pad : -pad)) * size) / size,
      ),
    );
  return [snap(u0, false), snap(v0, false), snap(u1, true), snap(v1, true)];
}

export function characterGlb(c: Character, crops: Map<string, number[]>) {
  const bind = bindPose(readGltf(c.bind));
  const skeleton = retarget(bind);
  const prims = gather(c, skeleton, bind);
  const b = new Builder();
  b.json.asset.generator = "crosswind character import 1";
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
  const texture = (j: ImageJob | undefined) => {
    if (!j) return undefined;
    const uri = j.out.slice("assets/models/characters/".length);
    let source = json.images.findIndex((i) => i.uri === uri);
    if (source < 0) source = json.images.push({ uri }) - 1;
    let t = json.textures.findIndex((x) => x.source === source);
    if (t < 0) t = json.textures.push({ source, sampler: 0 }) - 1;
    return { index: t };
  };
  const primitives: object[] = [];
  for (const p of prims) {
    const m = materials[p.material];
    if (m.fit) {
      const crop = bounds(p, 2048);
      const known = crops.get(p.material);
      if (known && known.join() !== crop.join())
        throw Error(p.material + " is cropped differently by two characters");
      crops.set(p.material, crop);
      const [u0, v0, u1, v1] = crop;
      for (const v of p.vertices)
        v.uv = [(v.uv[0] - u0) / (u1 - u0), (v.uv[1] - v0) / (v1 - v0)];
    }
    const orm = texture(m.orm);
    let slot = b.json.materials.findIndex((x) => x.name === p.material);
    if (slot < 0)
      slot =
        b.json.materials.push({
          name: p.material,
          pbrMetallicRoughness: {
            baseColorTexture: texture(m.base),
            ...(m.tint ? { baseColorFactor: [...m.tint, 1] } : {}),
            ...(orm ? { metallicRoughnessTexture: orm } : {}),
            metallicFactor: orm ? 1 : 0,
            roughnessFactor: orm ? 1 : 0.7,
          },
          ...(m.normal ? { normalTexture: texture(m.normal) } : {}),
          ...(orm && p.material !== "maleSkin" && p.material !== "femaleSkin"
            ? { occlusionTexture: orm }
            : {}),
          doubleSided: true,
          extras: { colour: m.colour },
        }) - 1;
    const v = p.vertices;
    // Wind each triangle with its corners' normals, and start it at a corner
    // whose normal agrees with the face, as the pipeline's check reads it.
    const faced: number[] = [];
    for (let t = 0; t < p.indices.length; t += 3) {
      let tri = p.indices.slice(t, t + 3);
      const [a, b2, c2] = tri.map((i) => v[i].at);
      const face = cross(sub(b2, a), sub(c2, a));
      if (len(face) < 1e-12) continue;
      const agree = (i: number) => dot(face, v[i].normal);
      if (tri.reduce((sum, i) => sum + agree(i), 0) < 0)
        tri = [tri[0], tri[2], tri[1]];
      const f2 = cross(
        sub(v[tri[1]].at, v[tri[0]].at),
        sub(v[tri[2]].at, v[tri[0]].at),
      );
      const k = tri.findIndex((i) => dot(f2, v[i].normal) > 0);
      if (k < 0) continue;
      faced.push(...tri.slice(k), ...tri.slice(0, k));
    }
    p.indices = faced;
    // Compact attributes: normals in bytes, texture coordinates in shorts
    // (where they lie in 0..1), weights in bytes that sum to exactly 255.
    const uvs = v.flatMap((x) => x.uv);
    const wraps = uvs.some((u) => u < 0 || u > 1);
    const weights = v.flatMap((x) => {
      const q = x.weights.map((w) => Math.round(w * 255));
      q[0] += 255 - q.reduce((s, w) => s + w, 0);
      return q.map((w) => w / 255);
    });
    primitives.push({
      attributes: {
        POSITION: b.accessor(
          v.flatMap((x) => x.at),
          "VEC3",
          FLOAT,
          34962,
        ),
        NORMAL: b.accessor(
          v.flatMap((x) => x.normal),
          "VEC3",
          BYTE,
          34962,
          true,
        ),
        TEXCOORD_0: wraps
          ? b.accessor(uvs, "VEC2", FLOAT, 34962)
          : b.accessor(uvs, "VEC2", USHORT, 34962, true),
        JOINTS_0: b.accessor(
          v.flatMap((x) => x.joints),
          "VEC4",
          UBYTE,
          34962,
        ),
        WEIGHTS_0: b.accessor(weights, "VEC4", UBYTE, 34962, true),
      },
      indices: b.accessor(
        p.indices,
        "SCALAR",
        v.length > 65535 ? UINT : USHORT,
        34963,
      ),
      material: slot,
      extras: { group: p.group },
    });
  }
  b.json.meshes.push({ name: c.name, primitives });
  const top = b.node({ name: c.name });
  const joints: number[] = [];
  boneNames.forEach((name, i) =>
    joints.push(
      b.node(
        {
          name,
          translation: skeleton.offsets[i].map(
            (x) => Math.round(x * 1e6) / 1e6 + 0,
          ),
          rotation: [0, 0, 0, 1],
        },
        boneParents[i] < 0 ? top : joints[boneParents[i]],
      ),
    ),
  );
  b.json.skins = [
    {
      name: c.name,
      joints,
      skeleton: joints[0],
      inverseBindMatrices: b.accessor(skeleton.inverse.flat(), "MAT4"),
    },
  ];
  b.node({ name: c.name + " mesh", mesh: 0, skin: 0 }, top);
  // Byte normals need the quantisation extension.
  Object.assign(b.json, {
    extensionsUsed: ["KHR_mesh_quantization"],
    extensionsRequired: ["KHR_mesh_quantization"],
  });
  // Standing height: the top of the mesh in the rest pose.
  let height = 0;
  for (const p of prims)
    for (const v of p.vertices) {
      let y = 0;
      v.joints.forEach((j, k) => {
        if (v.weights[k] > 0)
          y +=
            v.weights[k] *
            point(
              mul(translate(skeleton.restFile[j]), skeleton.inverse[j]),
              v.at,
            )[1];
      });
      height = Math.max(height, y);
    }
  b.json.extras = {
    skeleton: "crosswind-humanoid-17-fingers",
    height: Math.round(height * 1e4) / 1e4,
    fingers: fingerNames.map((name) => ({
      name,
      flex: skeleton.flex[bone(name)].map((x) => Math.round(x * 1e5) / 1e5 + 0),
    })),
  };
  return { glb: b.finish(), skeleton, prims };
}

async function main() {
  const crops = new Map<string, number[]>();
  const files = new Map<string, Uint8Array>();
  const used = new Set<string>();
  for (const c of characters) {
    const { glb, prims } = characterGlb(c, crops);
    files.set("assets/models/characters/" + c.name + ".glb", glb);
    for (const p of prims) used.add(p.material);
    console.log(
      c.name,
      prims
        .map(
          (p) =>
            p.material +
            "/" +
            p.group +
            " " +
            p.vertices.length +
            "v " +
            p.indices.length / 3 +
            "t",
        )
        .join(", "),
      glb.length + " bytes",
    );
  }
  // The skin the outfits leave bare, which came with none (skin.ts).
  const path = (name: string) => "assets/models/characters/" + name + ".glb";
  for (const [name, what] of Object.entries(bare))
    files.set(
      path(name),
      laySkin(files.get(path(name))!, files.get(path(handsFrom))!, what),
    );
  const jobs: ImageJob[] = [];
  for (const key of used) {
    const m = materials[key];
    for (const j of [m.base, m.normal, m.orm]) {
      if (!j) continue;
      const crop = crops.get(key);
      jobs.push(crop ? { ...j, crop: crop as ImageJob["crop"] } : j);
    }
  }
  if (!process.argv.includes("--no-images"))
    for (const [path, file] of await convertImages(jobs)) files.set(path, file);
  for (const [path, file] of files) {
    const target = resolve(root, path);
    mkdirSync(dirname(target), { recursive: true });
    if (existsSync(target) && Buffer.compare(readFileSync(target), file) === 0)
      continue;
    writeFileSync(target, file);
    console.log("Wrote " + path + " (" + file.length + " bytes)");
  }
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)
  await main();
