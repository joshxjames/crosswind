import { index, parents, type BoneName, type Rig } from "./skeleton";

// The figure's blocks and how they are bound to the skeleton. Pure data and
// arithmetic, shared by the in-game mesh and the asset pipeline.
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
  // Kit: a belt, a pack on the back, shoulder guards and knee pads.
  {
    bone: "Hips",
    centre: [0, 0.07, 0],
    size: [0.38, 0.06, 0.26],
    tone: "trim",
  },
  {
    bone: "Chest",
    centre: [0, 0.12, -0.175],
    size: [0.28, 0.3, 0.1],
    tone: "limbs",
  },
  ...(["Left", "Right"] as const).flatMap((side) => [
    {
      bone: `${side}UpperArm`,
      centre: [0, -0.04, 0],
      size: [0.17, 0.1, 0.18],
      tone: "trim",
    } satisfies Segment,
    {
      bone: `${side}LowerLeg`,
      centre: [0, -0.04, 0.015],
      size: [0.17, 0.1, 0.19],
      tone: "trim",
    } satisfies Segment,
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
const tint = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
// Rest position of every joint in character space.
export function restPositions(rig: Rig) {
  const rest: [number, number, number][] = [];
  rig.offsets.forEach(([x, y, z], i) => {
    const from = parents[i] < 0 ? [0, 0, 0] : rest[parents[i]];
    rest.push([from[0] + x, from[1] + y, from[2] + z]);
  });
  return rest;
}
// Skinned geometry in the rest pose. Each vertex is weighted to its joint
// and, near the joint, to the parent. Triangles wind counter-clockwise about
// their normals.
export function figureGeometry(rig: Rig, outfit: Outfit) {
  const rest = restPositions(rig);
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
    const [r, g, b] = tint(outfit[s.tone]);
    // Three slices along the length give the joint end its own vertices.
    const slices = [-0.5, -0.5 + 1 / 3, 0.5 - 1 / 3, 0.5];
    for (const [nx, ny, nz] of faces) {
      const u: [number, number, number] = ny ? [1, 0, 0] : [0, 1, 0],
        v: [number, number, number] = nz ? [1, 0, 0] : [0, 0, 1];
      const steps = ny ? [-0.5, 0.5] : slices;
      // Whether u then v turns counter-clockwise about the normal.
      const turn =
        (u[1] * v[2] - u[2] * v[1]) * nx +
        (u[2] * v[0] - u[0] * v[2]) * ny +
        (u[0] * v[1] - u[1] * v[0]) * nz;
      for (let i = 0; i < steps.length - 1; i++) {
        const start = positions.length / 3;
        for (const [a, c] of [
          [steps[i], -0.5],
          [steps[i + 1], -0.5],
          [steps[i + 1], 0.5],
          [steps[i], 0.5],
        ]) {
          const local = [0, 1, 2].map(
            (axis) =>
              (s.centre[axis] +
                s.size[axis] *
                  ([nx, ny, nz][axis] / 2 + u[axis] * a + v[axis] * c)) *
              k,
          );
          positions.push(
            joint[0] + local[0],
            joint[1] + local[1],
            joint[2] + local[2],
          );
          normals.push(nx, ny, nz);
          colours.push(r, g, b, 1);
          const share =
            parent < 0 || s.bone.endsWith("Foot")
              ? 0
              : 0.5 * Math.max(0, 1 - Math.abs(local[1]) / (blendLength * k));
          joints.push(bone, Math.max(0, parent), 0, 0);
          weights.push(1 - share, share, 0, 0);
        }
        if (turn > 0)
          indices.push(
            start,
            start + 1,
            start + 2,
            start,
            start + 2,
            start + 3,
          );
        else
          indices.push(
            start,
            start + 2,
            start + 1,
            start,
            start + 3,
            start + 2,
          );
      }
    }
  }
  return { positions, normals, colours, joints, weights, indices, rest };
}
