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
import { figureGeometry, type Outfit } from "./figure";
export type { Outfit } from "./figure";

export function createCharacter(scene: Scene, rig: Rig, outfit: Outfit) {
  const root = new TransformNode("character", scene);
  const skeleton = new Skeleton("humanoid", "humanoid", scene);
  const nodes: TransformNode[] = [],
    bones: Bone[] = [];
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
  });
  const { positions, normals, colours, joints, weights, indices } =
    figureGeometry(rig, outfit);
  const k = rig.scale;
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
