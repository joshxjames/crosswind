import {
  Bone,
  Matrix,
  Mesh,
  PBRMaterial,
  Quaternion,
  Skeleton,
  TransformNode,
  VertexData,
  type AbstractMesh,
  type Scene,
} from "@babylonjs/core";
import {
  gaitFor,
  horseGeometry,
  horsePose,
  horseRig,
  stillPose,
  strideOf,
  type HorsePose,
} from "./horseFigure";
import { cartShape, seat, type Horse, type Horses } from "./horses";
import { scatter } from "./scatter";
import { sight } from "./sight";
import { drive, ride } from "./riding";
import { euler, type Pose, type Rig } from "./skeleton";

// Horses are drawn within this many metres, and those further than `near`
// are posed every third frame.
export const horseRange = { far: 105, near: 34 };
// Where a horse's saddle has gone from standing, for whoever is in it.
export const saddles = new WeakMap<
  Horse,
  { rise: number; pitch: number; pose: HorsePose }
>();

function figure(
  scene: Scene,
  h: Horse,
  material: PBRMaterial,
  cast: (m: AbstractMesh) => void,
) {
  const root = new TransformNode("horse", scene),
    skeleton = new Skeleton("horse", "horse", scene),
    nodes: TransformNode[] = [],
    bones: Bone[] = [];
  for (const j of horseRig) {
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
  const g = horseGeometry(h.coat),
    mesh = new Mesh("horse", scene),
    data = new VertexData();
  data.positions = g.positions;
  data.normals = g.normals;
  // Colours are picked gamma encoded; the material works in linear light.
  data.colors = g.colours.map((c, i) => (i % 4 === 3 ? c : c ** 2.2));
  data.matricesIndices = g.joints;
  data.matricesWeights = g.weights;
  data.indices = g.indices;
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.skeleton = skeleton;
  mesh.parent = root;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  cast(mesh);
  const pose = stillPose(),
    saddle = { rise: 0, pitch: 0, pose };
  saddles.set(h, saddle);
  let time = h.id * 3.7,
    phase = h.id * 0.31,
    walked = h.travelled,
    gait = "walk",
    leap = 0,
    graze = 0,
    held = +!!h.rider,
    speed = 0,
    turn = 0,
    inView = false;
  return {
    root,
    update(seconds: number, frame: number, d: number) {
      const shown = d < horseRange.far;
      root.setEnabled(shown);
      time += seconds;
      const v = Math.abs(h.speed);
      speed += (h.speed - speed) * Math.min(1, seconds * 8);
      // It changes pace a little later than it came up to it, so it does
      // not dither between two.
      const next = gaitFor(v);
      if (next !== gait && gaitFor(v + 0.35) === gaitFor(v - 0.35)) gait = next;
      const gone = h.travelled - walked;
      walked = h.travelled;
      phase =
        (((phase + (Math.sign(h.speed || 1) * gone) / strideOf(gait)) % 1) +
          1) %
        1;
      h.gait = gait;
      h.stride = phase;
      leap += ((h.grounded ? 0 : 1) - leap) * Math.min(1, seconds * 9);
      turn += (h.turning - turn) * Math.min(1, seconds * 6);
      const eating =
        !h.rider &&
        !h.ridden &&
        !h.startled &&
        v < 0.05 &&
        Math.sin(time * 0.13 + h.id * 2) > 0.1;
      graze += (+eating - graze) * Math.min(1, seconds * 1.4);
      held += (+!!(h.rider || h.ridden) - held) * Math.min(1, seconds * 5);
      if (!shown) return;
      root.position.set(h.pos.x, h.pos.y, h.pos.z);
      // Into the bend, more the faster it goes.
      root.rotation.set(0, h.yaw, -turn * Math.min(0.09, v * 0.011));
      // Out of view it is kept only roughly in step, and posed afresh in the
      // frame that it comes into view (src/sight.ts).
      const seen =
        !!h.ridden || sight.sees(h.pos.x, h.pos.y + 1.2, h.pos.z, 3, 1.2);
      mesh.alwaysSelectAsActiveMesh = seen;
      const back = seen && !inView;
      inView = seen;
      if (
        !back &&
        (frame + h.id) % (seen ? (d > horseRange.near ? 3 : 1) : 9)
      )
        return;
      horsePose(pose, {
        speed,
        gait,
        phase,
        time,
        rear: h.rearing,
        leap,
        turn: Math.max(-1.5, Math.min(1.5, turn)),
        graze,
        held,
      });
      saddle.rise = pose.rise;
      saddle.pitch = (pose.pitch * Math.PI) / 180;
      for (const [i, node] of nodes.entries()) {
        const q = euler(pose.x[i], pose.y[i]);
        node.rotationQuaternion!.set(q[0], q[1], q[2], q[3]);
      }
      nodes[0].position.y = horseRig[0].offset[1] + pose.rise;
    },
    dispose() {
      root.dispose();
      skeleton.dispose();
    },
  };
}
export function createHorses(scene: Scene, cast: (m: AbstractMesh) => void) {
  const material = new PBRMaterial("horse", scene);
  material.metallic = 0;
  material.roughness = 0.58;
  material.environmentIntensity = 0.7;
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  scatter(material, "wear");
  let current: Horses | undefined,
    made = new Map<Horse, ReturnType<typeof figure>>(),
    frame = 0;
  return (
    horses: Horses | undefined,
    eye: { x: number; z: number },
    seconds: number,
  ) => {
    if (horses !== current) {
      for (const f of made.values()) f.dispose();
      made = new Map();
      current = horses;
    }
    frame++;
    let built = false;
    for (const h of horses?.list ?? []) {
      const d = Math.hypot(h.pos.x - eye.x, h.pos.z - eye.z);
      let f = made.get(h);
      if (!f) {
        // One is made a frame, as they come in sight.
        if (built || d > horseRange.far) continue;
        built = true;
        f = figure(scene, h, material, cast);
        made.set(h, f);
      }
      f.update(seconds, frame, d);
    }
  };
}
// On a cart they sit upright on the bench, their feet on the board below it:
// how far their hips are above that.
const perch = 0.47;
// Where a rider's figure is put about the horse: up, ahead and tipped with
// its back. `k` is how far into the saddle they are.
export function sitting(h: Horse, k = 1) {
  if (h.cart)
    return {
      y: k * (cartShape.bench - perch + 0.1),
      ahead: 0,
      tilt: h.cart.pitch * k,
    };
  const s = saddles.get(h) ?? { rise: 0, pitch: 0 },
    tilt = s.pitch * k,
    pivot = horseRig[0].at[1],
    y = seat - pivot,
    z = -0.05;
  return {
    y: k * (pivot + s.rise + y * Math.cos(tilt) - z * Math.sin(tilt)),
    ahead: k * (y * Math.sin(tilt) + z * Math.cos(tilt)),
    tilt,
  };
}
// The rest of a rider: hands on the reins and feet in the stirrups
// (src/riding.ts), once the horse has been posed.
export function rideAlong(rig: Rig, pose: Pose, h: Horse, k = 1, hands = true) {
  if (h.cart) {
    drive(rig, pose, k, hands);
    return;
  }
  const s = saddles.get(h);
  if (s) ride(rig, pose, s.pose, sitting(h, k), k, hands);
}
