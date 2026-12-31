import {
  Bone,
  Geometry,
  Matrix,
  MaterialPluginBase,
  Mesh,
  PBRMaterial,
  Quaternion,
  ShaderLanguage,
  Skeleton,
  TransformNode,
  VertexData,
  type AbstractMesh,
  type Material,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
} from "@babylonjs/core";
import {
  beastGeometry,
  beastPose,
  beastRig,
  stillBeast,
  type Beast,
} from "./animalFigure";
import type { Animal, Group, WildLand } from "./animals";
import type { Hunt } from "./hunt";
import type { Quality } from "./quality";
import { scatter } from "./scatter";
import { sight } from "./sight";
import { euler } from "./skeleton";

// Drawing the wild animals (src/animals.ts): the bodies and strides of
// src/animalFigure.ts on skeletons, each posed only as often as it can be
// seen to move, and a coat drawn hair by hair close by.

// Drawn within this many metres, in full within `fine`, posed every frame
// within `near`, and their feet set on the lie of the ground within `feet`.
const reach = { far: 190, fine: 30, near: 45, feet: 40 };
// Hairs to the metre, and how high the belly is, below which the hair lies
// down the legs and not along the back.
const coats: Record<Beast, [number, number]> = {
  hind: [120, 0.62],
  stag: [115, 0.62],
  boar: [85, 0.26],
  fox: [130, 0.23],
  rabbit: [230, 0.035],
};
const hair = `
#ifdef FUR
{
 vec3 p=vFur*furCoat.x;
 float down=1.-smoothstep(furCoat.y*.72,furCoat.y*1.02,vFur.y);
 // Long in the way it lies.
 vec3 q=p*mix(vec3(1.,.55,.13),vec3(1.,.13,1.),down);
 // It fades as a hair comes to less than a dot of the screen.
 vec3 w=fwidth(p);
 float seen=1.-smoothstep(.35,1.1,max(w.x,max(w.y*.6,w.z*.3)));
 float coarse=furNoise(q*.23+3.1),lay=furNoise(q*.5),strand=seen>0.?furNoise(q):.5;
 float h=mix(.5,lay*.55+strand*.45,seen);
 surfaceAlbedo*=(.76+.48*h)*(.84+.32*coarse);
 // The light catches the tips where one looks along them.
 float edge=1.-clamp(dot(normalW,normalize(vEyePosition.xyz-vPositionW)),0.,1.);
 surfaceAlbedo*=1.+.55*edge*edge*edge;
 if(seen>0.){
  vec3 dx=dFdx(vPositionW),dy=dFdy(vPositionW);
  float hx=dFdx(h),hy=dFdy(h);
  vec3 a=cross(dy,normalW),b=cross(normalW,dx);
  float det=dot(dx,a);
  vec3 lean=sign(det)*(hx*a+hy*b)*(.55/furCoat.x);
  normalW=normalize(mix(normalW,normalize(abs(det)*normalW-lean),seen*.75));
 }
}
#endif`;
class FurPlugin extends MaterialPluginBase {
  constructor(
    material: Material,
    readonly coat: [number, number],
  ) {
    super(material, "Fur", 205, { FUR: false }, false);
    this._pluginManager._addPlugin(this);
    this._enable(true);
    this.doNotSerialize = true;
  }
  override getClassName() {
    return "FurPlugin";
  }
  override isCompatible(language: ShaderLanguage) {
    return language === ShaderLanguage.GLSL;
  }
  override prepareDefines(defines: MaterialDefines, scene: Scene) {
    defines["FUR"] = scene.getEngine().getCaps().standardDerivatives;
  }
  override getUniforms() {
    return {
      ubo: [{ name: "furCoat", size: 4, type: "vec4" }],
      fragment: "uniform vec4 furCoat;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat4("furCoat", this.coat[0], this.coat[1], 0, 0);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
#ifdef FUR
varying vec3 vFur;
#endif`,
        // Where it is on the animal at rest, so the hair moves with the skin.
        CUSTOM_VERTEX_MAIN_BEGIN: `
#ifdef FUR
vFur=position;
#endif`,
      };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef FUR
varying vec3 vFur;
float furHash(vec3 p){
 p=fract(p*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yxz+33.33);
 return fract((p.x+p.y)*p.z);
}
float furNoise(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(
  mix(mix(furHash(i),furHash(i+vec3(1.,0.,0.)),f.x),mix(furHash(i+vec3(0.,1.,0.)),furHash(i+vec3(1.,1.,0.)),f.x),f.y),
  mix(mix(furHash(i+vec3(0.,0.,1.)),furHash(i+vec3(1.,0.,1.)),f.x),mix(furHash(i+vec3(0.,1.,1.)),furHash(i+vec3(1.,1.,1.)),f.x),f.y),f.z);
}
#endif`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: hair,
    };
  }
}
function vertices(g: ReturnType<typeof beastGeometry>) {
  const data = new VertexData();
  data.positions = g.positions;
  data.normals = g.normals;
  // Colours are picked gamma encoded; the material works in linear light.
  data.colors = g.colours.map((c, i) => (i % 4 === 3 ? c : c ** 2.2));
  data.matricesIndices = g.joints;
  data.matricesWeights = g.weights;
  data.indices = g.indices;
  return data;
}
// Half as wide as each is, lying on its side.
const girths: Record<Beast, number> = {
  hind: 0.17,
  stag: 0.17,
  boar: 0.2,
  fox: 0.075,
  rabbit: 0.05,
};
const ease = (from: number, to: number, k: number) =>
  from + (to - from) * Math.min(1, k);
function figure(
  scene: Scene,
  kind: Beast,
  bodies: Geometry[],
  material: PBRMaterial,
  cast: (m: AbstractMesh) => void,
) {
  const rig = beastRig(kind),
    root = new TransformNode("animal", scene),
    skeleton = new Skeleton("animal", "animal", scene),
    nodes: TransformNode[] = [],
    bones: Bone[] = [];
  for (const j of rig) {
    const node = new TransformNode(j.name, scene);
    node.parent = j.parent < 0 ? root : nodes[j.parent];
    node.position.set(...j.offset);
    node.rotationQuaternion = Quaternion.Identity();
    nodes.push(node);
    const bone = new Bone(
      j.name,
      skeleton,
      j.parent < 0 ? null : bones[j.parent],
      Matrix.Translation(...j.offset),
    );
    bone.linkTransformNode(node);
    bones.push(bone);
  }
  const meshes = bodies.map((g) => {
    const mesh = new Mesh("animal", scene);
    g.applyToMesh(mesh);
    mesh.material = material;
    mesh.skeleton = skeleton;
    mesh.parent = root;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    cast(mesh);
    return mesh;
  });
  root.setEnabled(false);
  const pose = stillBeast();
  let time = 0,
    graze = 0,
    alert = 0,
    lie = 0,
    fall = 0,
    speed = 0,
    pitch = 0,
    roll = 0,
    down = 0,
    inView = false,
    fresh = true;
  return {
    kind,
    root,
    // Another of the same kind takes it over.
    begin(m: Animal) {
      time = m.seed * 90;
      graze = +(m.doing === "feed");
      lie = +(m.doing === "lie");
      fall = +(m.doing === "down" && m.time > 1);
      alert = speed = 0;
      down = +(m.doing === "gone");
      fresh = true;
    },
    update(
      m: Animal,
      land: WildLand,
      seconds: number,
      frame: number,
      d: number,
    ) {
      time += seconds;
      // Down its hole, or up out of it.
      down = ease(down, +(m.doing === "gone"), seconds * 9);
      const { x, y, z } = m.pos,
        shown = d < reach.far && down < 0.97,
        seen = shown && sight.shows(m.pos, 1.4, 1.6);
      root.setEnabled(seen);
      const k = fresh ? 1 : seconds;
      speed = ease(speed, m.speed, k * 9);
      graze = ease(graze, +(m.doing === "feed"), k * 2.4);
      alert = ease(
        alert,
        +(m.doing === "alert" || m.doing === "look"),
        k * (m.doing === "alert" ? 7 : 2.5),
      );
      lie = ease(
        lie,
        +(m.doing === "lie"),
        k * (m.doing === "down" ? 0.8 : 1.3),
      );
      // Over it goes, quicker the further.
      fall =
        m.doing === "down"
          ? Math.min(1, fall + k * (0.6 + fall * 2.6))
          : 0;
      if (!shown) return;
      // Lying to the slope.
      const s = Math.sin(m.yaw),
        c = Math.cos(m.yaw),
        near = d < reach.near,
        length = 0.7 * m.size;
      const turn = seen && !inView,
        due = turn || (near && !(fall === 1 && m.time > 4)) ? 1 : seen ? 3 : 9;
      inView = seen;
      root.position.set(x, y - down * 0.3 * m.size, z);
      if ((frame + m.id) % due && !fresh) {
        root.rotation.y = m.yaw;
        return;
      }
      const rise =
          (land.ground(x + s * length, z + c * length) -
            land.ground(x - s * length, z - c * length)) /
          (2 * length),
        lean =
          (land.ground(x + c * 0.3, z - s * 0.3) -
            land.ground(x - c * 0.3, z + s * 0.3)) /
          0.6,
        settle = fresh || turn ? 1 : seconds * due * 6;
      fresh = false;
      pitch = ease(pitch, -Math.atan(rise), settle);
      roll = ease(roll, Math.atan(lean) * 0.55, settle);
      // Into the bend, more the faster it goes.
      root.rotation.set(
        pitch + down * 0.5,
        m.yaw,
        roll - m.turning * Math.min(0.1, speed * 0.014),
      );
      let ground: [number, number, number, number] | undefined;
      if (d < reach.feet && lie < 0.5 && !fall) {
        const sp = Math.sin(pitch),
          at = (side: number, along: number) => {
            const px = side * m.size,
              pz = along * m.size,
              gx = x + c * px + s * pz,
              gz = z - s * px + c * pz;
            return Math.max(
              -0.16,
              Math.min(
                0.16,
                (land.ground(gx, gz) - (y - sp * pz + Math.tan(roll) * px)) /
                  m.size,
              ),
            );
          },
          [arm, thigh] = [rig[10].at, rig[13].at],
          foot = rig[12].at[0];
        ground = [
          at(foot, thigh[2]),
          at(-foot, thigh[2]),
          at(foot, arm[2]),
          at(-foot, arm[2]),
        ];
      }
      const paces = m.speed / Math.sqrt(m.size);
      beastPose(kind, pose, {
        speed: Math.min(speed, paces + 1),
        gait: m.gait,
        phase: m.phase,
        time,
        graze: m.doing === "flee" ? graze * 0.3 : graze,
        alert,
        lie,
        fall,
        look: m.look,
        turn: Math.max(-1.2, Math.min(1.2, m.turning * 0.6)),
        ground,
      });
      for (const [i, node] of nodes.entries()) {
        const q = euler(pose.x[i], pose.y[i], pose.z[i]);
        node.rotationQuaternion!.set(q[0], q[1], q[2], q[3]);
      }
      nodes[0].position.y = rig[0].offset[1] + pose.rise;
      for (const [k, i] of [10, 17].entries()) {
        nodes[i].position.y = rig[i].offset[1] + pose.slide[k * 2];
        nodes[i].position.z = rig[i].offset[2] + pose.slide[k * 2 + 1];
      }
      root.scaling.setAll(m.size);
      if (fall) {
        // Rolled onto its side about its own middle, which comes down to lie
        // half its width off the ground.
        const side = m.seed < 0.5 ? 1 : -1,
          over = side * 1.42 * fall,
          [, up] = rig[0].offset,
          mid = (up + pose.rise) * m.size,
          low = girths[kind] * m.size;
        root.rotation.z = roll + over;
        const across = Math.sin(over) * mid;
        root.position.x = x + c * across;
        root.position.z = z - s * across;
        root.position.y =
          y +
          // Held up by its legs on the way over.
          mid * (1 - fall + 1.15 * fall * (1 - fall)) +
          low * fall -
          Math.cos(over) * mid;
      }
      const full = d < reach.fine;
      meshes[0].setEnabled(full);
      meshes[1].setEnabled(!full);
    },
    dispose() {
      root.dispose();
      skeleton.dispose();
    },
  };
}
// The mouth of a burrow: a heap of dug earth about a dark hole.
function burrow(scene: Scene) {
  const p: number[] = [],
    c: number[] = [],
    index: number[] = [],
    around = 18,
    rings: [number, number, number][] = [
      [0, -0.12, 0.03],
      [0.09, -0.1, 0.05],
      [0.13, 0.05, 0.22],
      [0.24, 0.11, 0.8],
      [0.42, 0.07, 0.95],
      [0.62, 0, 1],
      [0.74, -0.12, 0.9],
    ];
  rings.forEach(([r, h, light], i) => {
    for (let k = 0; k < around; k++) {
      const a = (k / around) * Math.PI * 2,
        rough = Math.sin(a * 3 + i) * 0.12 + Math.sin(a * 7 + i * 2.1) * 0.08,
        // Thrown out to one side.
        side = 1 + 0.35 * Math.cos(a);
      p.push(
        Math.sin(a) * r * (1 + rough * 0.5),
        i > 1 ? h * side * (1 + rough) : h,
        Math.cos(a) * r * side,
      );
      const tint = light * (1 + rough * 0.8);
      c.push(0.115 * tint, 0.078 * tint, 0.045 * tint, 1);
    }
    if (i)
      for (let k = 0; k < around; k++) {
        const a = (i - 1) * around + k,
          b = (i - 1) * around + ((k + 1) % around);
        index.push(a, b, a + around, b, b + around, a + around);
      }
  });
  const data = new VertexData(),
    normals: number[] = [];
  VertexData.ComputeNormals(p, index, normals);
  // Facing up, whichever way the triangles run.
  for (let i = 0; i < normals.length; i += 3)
    if (normals[i + 1] < 0)
      for (let m = 0; m < 3; m++) normals[i + m] = -normals[i + m];
  data.positions = p;
  data.normals = normals;
  data.colors = c;
  data.indices = index;
  const mesh = new Mesh("burrow", scene),
    material = new PBRMaterial("burrow", scene);
  data.applyToMesh(mesh);
  material.metallic = 0;
  material.roughness = 1;
  material.environmentIntensity = 0.6;
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  mesh.setEnabled(false);
  return mesh;
}
export function createAnimals(
  scene: Scene,
  cast: (m: AbstractMesh) => void,
) {
  const materials = new Map<Beast, PBRMaterial>(),
    bodies = new Map<Beast, Geometry[]>(),
    out = new Map<Animal, ReturnType<typeof figure>>(),
    spare: ReturnType<typeof figure>[] = [],
    hole = burrow(scene),
    holes = new Map<Group, AbstractMesh>();
  let hunting: Hunt | undefined,
    share = 0,
    planned = -1,
    frame = 0,
    warming: ReturnType<typeof figure> | undefined,
    mouth: AbstractMesh | undefined;
  function make(kind: Beast) {
    let material = materials.get(kind),
      body = bodies.get(kind);
    if (!material) {
      material = new PBRMaterial("animal." + kind, scene);
      material.metallic = 0;
      material.roughness = 0.82;
      material.environmentIntensity = 0.75;
      material.backFaceCulling = false;
      material.twoSidedLighting = true;
      new FurPlugin(material, coats[kind]);
      scatter(material, "wear");
      materials.set(kind, material);
    }
    if (!body) {
      body = [1, 0].map(
        (detail) =>
          new Geometry(
            `animal.${kind}.${detail}`,
            scene,
            vertices(beastGeometry(kind, detail)),
          ),
      );
      bodies.set(kind, body);
    }
    return figure(scene, kind, body, material, cast);
  }
  return {
    get list() {
      return hunting?.wild.list ?? [];
    },
    quality(q: Quality) {
      share = q.birds;
    },
    // Their shaders and bodies, made behind the loading screen.
    *begin(): Generator<void> {
      for (const kind of ["hind", "stag", "boar", "fox", "rabbit"] as const) {
        spare.push(make(kind));
        yield;
      }
    },
    // One stands where the player is while the shaders build, unseen.
    warm(p: { x: number; y: number; z: number }) {
      const f = spare[0];
      if (!f || !share) return;
      f.root.position.set(p.x, p.y, p.z);
      f.root.setEnabled(true);
      warming = f;
      mouth ??= hole.createInstance("burrow");
      mouth.position.set(p.x, p.y, p.z);
      mouth.setEnabled(true);
    },
    update(
      seconds: number,
      eye: { x: number; y: number; z: number },
      hunt: Hunt | undefined,
    ) {
      warming?.root.setEnabled(false);
      warming = undefined;
      mouth?.dispose();
      mouth = undefined;
      if (hunt !== hunting) planned = -1;
      hunting = hunt;
      if (!hunt) return;
      const { wild, land: country } = hunt;
      if (share !== planned) {
        hunt.populate(share);
        planned = share;
      }
      frame++;
      const list = wild.list,
        here = new Set(list);
      for (const [m, f] of out)
        if (!here.has(m)) {
          f.root.setEnabled(false);
          spare.push(f);
          out.delete(m);
        }
      let built = false;
      for (const m of list) {
        const d = Math.hypot(m.pos.x - eye.x, m.pos.z - eye.z);
        let f = out.get(m);
        if (!f) {
          if (d > reach.far) continue;
          const i = spare.findIndex((s) => s.kind === m.kind);
          if (i >= 0) f = spare.splice(i, 1)[0];
          else {
            // One is made a frame.
            if (built) continue;
            built = true;
            f = make(m.kind);
          }
          f.begin(m);
          out.set(m, f);
        }
        f.update(m, country, seconds, frame, d);
      }
      for (const [g, mesh] of holes)
        if (!wild.groups.includes(g)) {
          mesh.dispose();
          holes.delete(g);
        }
      for (const g of wild.groups)
        if (g.tribe === "rabbit" && !holes.has(g)) {
          const mesh = hole.createInstance("burrow"),
            { x, z } = g.home,
            e = 0.4,
            y = country.ground(x, z);
          mesh.position.set(x, y, z);
          mesh.rotation.set(
            -Math.atan(
              (country.ground(x, z + e) - country.ground(x, z - e)) / (2 * e),
            ),
            0,
            Math.atan(
              (country.ground(x + e, z) - country.ground(x - e, z)) / (2 * e),
            ),
          );
          mesh.setEnabled(true);
          holes.set(g, mesh);
        }
    },
    dispose() {
      for (const f of [...out.values(), ...spare]) f.dispose();
      for (const m of holes.values()) m.dispose();
      hole.material?.dispose();
      hole.dispose();
      for (const list of bodies.values()) for (const g of list) g.dispose();
      for (const m of materials.values()) m.dispose();
    },
  };
}
