import {
  Bone,
  MaterialPluginBase,
  Matrix,
  Mesh,
  Quaternion,
  ShaderLanguage,
  Skeleton,
  PBRMaterial,
  TransformNode,
  VertexData,
  type AbstractMesh,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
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
import {
  fragmentDefinitions,
  fragmentExtension,
  fragmentSurface,
  vertexDefinitions,
  vertexMain,
} from "./characterShading";
import { scatter } from "./scatter";
export type { Outfit } from "./figure";

// The hour and the weather, as the figures' shading sees them.
const conditions = { night: 0, wet: 0 };
// Fine relief in the normals. The low preset goes without.
let detail = true;
const shaded = new Set<CharacterShading>();
export function characterConditions(night: number, wet: number) {
  conditions.night = night;
  conditions.wet = wet;
}
export function characterDetail(on: boolean) {
  if (on === detail) return;
  detail = on;
  for (const s of shaded) s.markAllDefinesAsDirty();
}
// Reads what each vertex is made of and its rest-pose position, and shades
// skin, cloth, leather and metal from patterns fixed to the body, so they
// follow it as it moves. A figure without those buffers keeps its old look.
class CharacterShading extends MaterialPluginBase {
  constructor(material: PBRMaterial) {
    super(material, "CharacterShading", 150, {
      CWSURF: false,
      CWREST: false,
      CWDERIV: false,
      CWDETAIL: false,
    });
    this._enable(true);
    shaded.add(this);
  }
  override getClassName() {
    return "CharacterShading";
  }
  override isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  override prepareDefines(
    defines: MaterialDefines,
    scene: Scene,
    mesh: AbstractMesh,
  ) {
    const surface = mesh.isVerticesDataPresent("surface"),
      derivatives = scene.getEngine().getCaps().standardDerivatives;
    defines["CWSURF"] = surface;
    defines["CWREST"] = surface && mesh.isVerticesDataPresent("rest");
    defines["CWDERIV"] = derivatives;
    defines["CWDETAIL"] = detail && derivatives;
  }
  override getAttributes(
    attributes: string[],
    _scene: Scene,
    mesh: AbstractMesh,
  ) {
    if (!mesh.isVerticesDataPresent("surface")) return;
    attributes.push("surface");
    if (mesh.isVerticesDataPresent("rest")) attributes.push("rest");
  }
  override getUniforms() {
    return {
      ubo: [{ name: "cwCharLight", size: 4, type: "vec4" }],
      fragment: "uniform vec4 cwCharLight;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat4("cwCharLight", conditions.night, conditions.wet, 0.05, 0);
  }
  override getCustomCode(shaderType: string): Record<string, string> {
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: vertexDefinitions,
        CUSTOM_VERTEX_MAIN_BEGIN: vertexMain,
      };
    return {
      CUSTOM_FRAGMENT_EXTENSION: fragmentExtension,
      CUSTOM_FRAGMENT_DEFINITIONS: fragmentDefinitions(),
      CUSTOM_FRAGMENT_UPDATE_ALPHA: fragmentSurface,
      // The lights read metallic and roughness from the patterns.
      "!reflectivityOut=reflectivityBlock\\(\\s*vReflectivityColor":
        "reflectivityOut=reflectivityBlock(cwReflectivity",
    };
  }
  override dispose() {
    shaded.delete(this);
  }
}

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
  const {
    positions,
    normals,
    colours,
    joints,
    weights,
    indices,
    surface,
    rest,
  } = figureGeometry(rig, outfit);
  const k = rig.scale;
  const mesh = new Mesh("figure", scene);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  // Palette colours are gamma encoded. The material works in linear light.
  data.colors = colours.map((c, i) => (i % 4 === 3 ? c : c ** 2.2));
  data.matricesIndices = joints;
  data.matricesWeights = weights;
  data.indices = indices;
  data.applyToMesh(mesh);
  // What each vertex is made of (figure.ts `surfaces`) and where it sits in
  // the rest pose, for the shading.
  mesh.setVerticesData("surface", surface, false, 1);
  mesh.setVerticesData("rest", rest, false, 3);
  // Colour comes from the vertices. The figure has no texture coordinates.
  const material = new PBRMaterial("figure", scene);
  material.metallic = 0;
  material.roughness = 0.72;
  material.environmentIntensity = 0.6;
  material.backFaceCulling = false;
  new CharacterShading(material);
  // Light through the skin, and the rim (src/scatter.ts).
  scatter(material, "skin", { skinMask: true });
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
