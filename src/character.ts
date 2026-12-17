import {
  Bone,
  Color3,
  Matrix,
  Mesh,
  Quaternion,
  Skeleton,
  StandardMaterial,
  TransformNode,
  VertexData,
  type Scene,
} from "@babylonjs/core";
import {
  index,
  names,
  parents,
  type BoneName,
  type Pose,
  type Rig,
} from "./skeleton";

export type Outfit = {
  body: string;
  limbs: string;
  head: string;
  trim: string;
};
// One block of the figure, bound to a joint. Centre is relative to that joint
// in the rest pose, in metres on the reference figure.
type Segment = {
  bone: BoneName;
  centre: [number, number, number];
  size: [number, number, number];
  tone: keyof Outfit;
};
const limb = (
  bone: BoneName,
  length: number,
  width: number,
  depth: number,
  tone: keyof Outfit = "limbs",
): Segment => ({
  bone,
  centre: [0, -length / 2, 0],
  size: [width, length + 0.02, depth],
  tone,
});
const segments: Segment[] = [
  {
    bone: "Hips",
    centre: [0, -0.02, 0],
    size: [0.36, 0.2, 0.24],
    tone: "limbs",
  },
  {
    bone: "Spine",
    centre: [0, 0.09, 0],
    size: [0.33, 0.2, 0.22],
    tone: "body",
  },
  {
    bone: "Chest",
    centre: [0, 0.14, 0],
    size: [0.44, 0.3, 0.27],
    tone: "body",
  },
  {
    bone: "Chest",
    centre: [0, 0.27, 0],
    size: [0.5, 0.08, 0.29],
    tone: "trim",
  },
  {
    bone: "Neck",
    centre: [0, 0.04, 0],
    size: [0.13, 0.12, 0.13],
    tone: "limbs",
  },
  {
    bone: "Head",
    centre: [0, 0.12, 0],
    size: [0.25, 0.25, 0.26],
    tone: "head",
  },
  {
    bone: "Head",
    centre: [0, 0.14, 0.125],
    size: [0.21, 0.07, 0.03],
    tone: "limbs",
  },
  ...(["Left", "Right"] as const).flatMap((side) => [
    limb(`${side}UpperArm`, 0.28, 0.13, 0.14, "body"),
    limb(`${side}LowerArm`, 0.26, 0.11, 0.12),
    limb(`${side}Hand`, 0.1, 0.09, 0.11, "head"),
    limb(`${side}UpperLeg`, 0.42, 0.17, 0.19),
    limb(`${side}LowerLeg`, 0.42, 0.14, 0.16),
    {
      bone: `${side}Foot`,
      centre: [0, -0.005, 0.055],
      size: [0.13, 0.07, 0.27],
      tone: "trim",
    } satisfies Segment,
  ]),
];
// Vertices within this distance of a joint share weight with the parent
// joint, so elbows, knees and the waist bend without opening a gap.
const blendLength = 0.07;
const faces: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
export function createCharacter(scene: Scene, rig: Rig, outfit: Outfit) {
  const root = new TransformNode("character", scene);
  const skeleton = new Skeleton("humanoid", "humanoid", scene);
  const nodes: TransformNode[] = [],
    bones: Bone[] = [],
    rest: [number, number, number][] = [];
  names.forEach((name, i) => {
    const parent = parents[i],
      [x, y, z] = rig.offsets[i];
    const node = new TransformNode(name, scene);
    node.parent = parent < 0 ? root : nodes[parent];
    node.position.set(x, y, z);
    node.rotationQuaternion = Quaternion.Identity();
    nodes.push(node);
    const bone = new Bone(
      name,
      skeleton,
      parent < 0 ? null : bones[parent],
      Matrix.Translation(x, y, z),
    );
    bone.linkTransformNode(node);
    bones.push(bone);
    const from = parent < 0 ? [0, 0, 0] : rest[parent];
    rest.push([from[0] + x, from[1] + y, from[2] + z]);
  });
  const positions: number[] = [],
    normals: number[] = [],
    colours: number[] = [],
    joints: number[] = [],
    weights: number[] = [],
    indices: number[] = [];
  const k = rig.scale;
  for (const s of segments) {
    const bone = index[s.bone],
      parent = parents[bone],
      joint = rest[bone];
    const tint = Color3.FromHexString(outfit[s.tone]);
    // Three slices along the length give the joint end its own vertices.
    const slices = [-0.5, -0.5 + 1 / 3, 0.5 - 1 / 3, 0.5];
    for (const [nx, ny, nz] of faces) {
      const u: [number, number, number] = ny ? [1, 0, 0] : [0, 1, 0],
        v: [number, number, number] = nz
          ? [1, 0, 0]
          : ny
            ? [0, 0, 1]
            : [0, 0, 1];
      const steps = ny ? [-0.5, 0.5] : slices;
      for (let i = 0; i < steps.length - 1; i++) {
        const start = positions.length / 3;
        for (const [a, b] of [
          [steps[i], -0.5],
          [steps[i + 1], -0.5],
          [steps[i + 1], 0.5],
          [steps[i], 0.5],
        ]) {
          const local = [0, 1, 2].map(
            (axis) =>
              (s.centre[axis] +
                s.size[axis] *
                  ([nx, ny, nz][axis] / 2 + u[axis] * a + v[axis] * b)) *
              k,
          );
          positions.push(
            joint[0] + local[0],
            joint[1] + local[1],
            joint[2] + local[2],
          );
          normals.push(nx, ny, nz);
          colours.push(tint.r, tint.g, tint.b, 1);
          const share =
            parent < 0 || s.bone.endsWith("Foot")
              ? 0
              : 0.5 * Math.max(0, 1 - Math.abs(local[1]) / (blendLength * k));
          joints.push(bone, Math.max(0, parent), 0, 0);
          weights.push(1 - share, share, 0, 0);
        }
        indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
  }
  const mesh = new Mesh("figure", scene);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.colors = colours;
  data.matricesIndices = joints;
  data.matricesWeights = weights;
  data.indices = indices;
  data.applyToMesh(mesh);
  const material = new StandardMaterial("figure", scene);
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.skeleton = skeleton;
  mesh.parent = root;
  // The bind-pose bounds do not follow rolls and dives.
  mesh.alwaysSelectAsActiveMesh = true;
  return {
    root,
    mesh,
    // Attachment point that follows a joint, for gear and markers.
    socket(bone: BoneName, x = 0, y = 0, z = 0) {
      const node = new TransformNode(bone + " socket", scene);
      node.parent = nodes[index[bone]];
      node.position.set(x * k, y * k, z * k);
      return node;
    },
    apply(pose: Pose) {
      pose.q.forEach((q, i) =>
        nodes[i].rotationQuaternion!.set(q[0], q[1], q[2], q[3]),
      );
      const [x, y, z] = rig.offsets[0];
      nodes[0].position.set(
        x + pose.root[0],
        y + pose.root[1],
        z + pose.root[2],
      );
    },
    dispose() {
      root.dispose();
      skeleton.dispose();
      material.dispose();
    },
  };
}
export type Character = ReturnType<typeof createCharacter>;
