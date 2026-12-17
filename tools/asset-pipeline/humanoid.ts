import { Builder, UBYTE, USHORT } from "./glb.ts";
import { material } from "./model.ts";
import { clips } from "../../src/clips.ts";
import { figureGeometry, type Outfit } from "../../src/figure.ts";
import { makeRig, names, parents } from "../../src/skeleton.ts";

// The game's humanoid as a skinned, animated glTF model: the documented
// skeleton, the block figure bound to it and every animation clip. This is
// the interchange form for modelling tools and the reference a replacement
// character has to match.
export const outfit: Outfit = {
  body: "#182e42",
  limbs: "#475f74",
  head: "#ff672d",
  trim: "#ff672d",
};
export function humanoidGlb() {
  const rig = makeRig(),
    g = figureGeometry(rig, outfit),
    b = new Builder();
  // Mirror X for glTF's right-handed space and reverse the winding to match.
  const flip = (list: number[]) => list.map((v, i) => (i % 3 ? v : -v + 0));
  const indices: number[] = [];
  for (let i = 0; i < g.indices.length; i += 3)
    indices.push(g.indices[i], g.indices[i + 2], g.indices[i + 1]);
  b.json.materials.push({
    ...material("#ffffff"),
    name: "figure",
    extras: { colour: "vertex" },
  });
  b.json.meshes.push({
    name: "figure",
    primitives: [
      {
        attributes: {
          POSITION: b.accessor(flip(g.positions), "VEC3", undefined, 34962),
          NORMAL: b.accessor(flip(g.normals), "VEC3", undefined, 34962),
          COLOR_0: b.accessor(g.colours, "VEC4", undefined, 34962),
          JOINTS_0: b.accessor(g.joints, "VEC4", UBYTE, 34962),
          WEIGHTS_0: b.accessor(g.weights, "VEC4", undefined, 34962),
        },
        indices: b.accessor(indices, "SCALAR", USHORT, 34963),
        material: 0,
      },
    ],
  });
  const root = b.node({ name: "humanoid" });
  const rest = rig.offsets.map(([x, y, z]) => [-x + 0, y, z]);
  const joints: number[] = [];
  names.forEach((name, i) => {
    joints.push(
      b.node(
        { name, translation: rest[i], rotation: [0, 0, 0, 1] },
        parents[i] < 0 ? root : joints[parents[i]],
      ),
    );
  });
  // Every joint is unrotated at rest, so each inverse bind matrix is a
  // translation back to the origin.
  const inverse = g.rest.flatMap(([x, y, z]) => [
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
    -y,
    -z,
    1,
  ]);
  b.json.skins = [
    {
      name: "humanoid",
      joints,
      skeleton: joints[0],
      inverseBindMatrices: b.accessor(inverse, "MAT4"),
    },
  ];
  b.node({ name: "figure", mesh: 0, skin: 0 }, root);
  b.json.animations = Object.values(clips).map((clip) => {
    const keys = [...clip.tracks];
    // A loop is closed by repeating its first key at the end.
    if (clip.loop && keys.length > 1) keys.push({ ...keys[0], t: 1 });
    const time = b.accessor(
      keys.map((k) => k.t * clip.seconds),
      "SCALAR",
    );
    const samplers: object[] = [],
      channels: object[] = [];
    const track = (node: number, path: string, output: number) => {
      samplers.push({ input: time, output, interpolation: "LINEAR" });
      channels.push({ sampler: samplers.length - 1, target: { node, path } });
    };
    names.forEach((_, i) =>
      track(
        joints[i],
        "rotation",
        b.accessor(
          // A mirrored rotation keeps X and W and negates Y and Z.
          keys.flatMap((k) => {
            const [x, y, z, w] = k.q[i];
            return [x, -y + 0, -z + 0, w];
          }),
          "VEC4",
        ),
      ),
    );
    track(
      joints[0],
      "translation",
      b.accessor(
        keys.flatMap((k) => [
          rest[0][0] - k.root[0],
          rest[0][1] + k.root[1],
          rest[0][2] + k.root[2],
        ]),
        "VEC3",
      ),
    );
    return {
      name: clip.name,
      samplers,
      channels,
      extras: { loop: clip.loop, events: clip.events, pace: clip.pace },
    };
  });
  b.json.extras = { skeleton: "crosswind-humanoid-17", height: rig.height };
  return b.finish();
}
