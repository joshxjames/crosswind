import {
  Color3,
  DynamicTexture,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexData,
  type AbstractMesh,
  type Material,
  type Scene,
} from "@babylonjs/core";
import {
  lineOf,
  rodOf,
  rods,
  seatings,
  segments,
  takes,
  toSpot,
  toWorld,
  type Angler,
  type Anglers,
  type Vec3,
} from "./anglers";
import { createCharacter } from "./character";
import { createModelCharacter, type Look } from "./characterModel";
import { modelRig } from "./characterRig";
import { limb } from "./characterMotion";
import { townsfolk } from "./figure";
import { river } from "./riverCourse";
import type { FigureModels } from "./patrolVisuals";
import type { Quality } from "./quality";
import { fishGeometry, tailGeometry } from "./riverLifeVisuals";
import {
  euler,
  index,
  makeRig,
  restPose,
  type Pose,
  type Rig,
  type Vec,
} from "./skeleton";

// The riverside anglers drawn (src/anglers.ts): townsfolk figures posed
// round their rods here, each frame, from what the simulation says the rod
// and the line are doing. The rods are tapered poles in eight pieces that
// bend under the line's pull, the lines thin threads sagging from the tip,
// the floats red, and a fish on the line is the river's own silver fish
// (src/riverLifeVisuals.ts) wriggling: under the water while it is played,
// then hanging, in the hand, and dropped into the basket. Rings spread on
// the water where a float lands, dips and where the fish thrashes.
//
// All the rods, lines, floats, fish, baskets, pails and stools are thin
// instances, a handful of draws for everyone. Figures show within
// `reach.figure` of the eye, posed every frame within `reach.pose` and
// every third frame further out; their gear within `reach.gear`. Low
// draws them nearer and leaves out the rings.
export const reach = { figure: 95, pose: 32, gear: 75 };
const lowReach = { figure: 60, pose: 18, gear: 45 };
// Pieces drawn of each line, and rings on the water at most.
const linePieces = 10,
  ringMost = 40;

// Where a figure's hands and head go for one moment, in character space
// (feet at the origin, +z forward over the water): sat on the edge with
// the legs over and swinging a little, on a stool, standing, or leaning
// on a parapet; the right hand on the rod above the reel, the left on the
// butt, turning the reel's handle while the line comes in, and reaching
// for the fish, putting it in the basket and baiting the hook.
const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
const along = (points: Vec3[], length: number, at: number): Vec3 => {
  const u = Math.max(0, Math.min(segments - 1e-6, (at / length) * segments)),
    i = Math.floor(u),
    f = u - i,
    a = points[i],
    b = points[i + 1];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    z: a.z + (b.z - a.z) * f,
  };
};
export function anglerPose(
  rig: Rig,
  pose: Pose,
  a: Angler,
  time: number,
  rod: ReturnType<typeof rodOf>,
  line: ReturnType<typeof lineOf>,
) {
  const s = a.spot,
    seat = s.seat,
    k = rig.height / 1.68,
    phase = a.phase,
    t = a.t;
  for (let i = 0; i < pose.q.length; i++) pose.q[i] = [0, 0, 0, 1];
  const hipsAt = rig.offsets[0][1];
  let lean = 4;
  const sway = Math.sin(time * 0.9 + a.id * 2.3);
  if (seat === "edge") {
    // Sat on the edge, the legs hanging over and swinging, out of step.
    pose.root = [0, seatings.edge.hips - hipsAt, 0];
    pose.q[index.LeftUpperLeg] = euler(-86, -7, -4);
    pose.q[index.RightUpperLeg] = euler(-86, 7, 4);
    pose.q[index.LeftLowerLeg] = euler(74 + 10 * sway);
    pose.q[index.RightLowerLeg] = euler(74 - 10 * sway);
    pose.q[index.LeftFoot] = euler(18);
    pose.q[index.RightFoot] = euler(18);
    lean = 12;
  } else if (seat === "stool") {
    pose.root = [0, seatings.stool.hips - hipsAt, 0];
    pose.q[index.LeftUpperLeg] = euler(-84, -12, -6);
    pose.q[index.RightUpperLeg] = euler(-80, 12, 6);
    pose.q[index.LeftLowerLeg] = euler(82);
    pose.q[index.RightLowerLeg] = euler(74);
    pose.q[index.LeftFoot] = euler(2);
    pose.q[index.RightFoot] = euler(6);
    lean = 14;
  } else {
    // Standing, the weight shifting slowly from foot to foot; at the
    // parapet, leaning over it a little.
    const shift = 0.015 * sway * k;
    pose.root = [shift, -0.006 * k, seat === "lean" ? -0.04 * k : 0];
    pose.q[index.LeftUpperLeg] = euler(seat === "lean" ? -6 : 2, -6, -3);
    pose.q[index.RightUpperLeg] = euler(seat === "lean" ? 4 : -3, 6, 4);
    pose.q[index.LeftLowerLeg] = euler(seat === "lean" ? 8 : 4);
    pose.q[index.RightLowerLeg] = euler(3);
    pose.q[index.LeftFoot] = euler(-2);
    pose.q[index.RightFoot] = euler(0);
    lean = seat === "lean" ? 16 : 5;
  }
  // Leaning into the strike and the fight, back as the fish comes out.
  const strike =
    phase === "strike"
      ? -8 * smooth(t / a.dur)
      : phase === "reel" && a.hooked
        ? -6 + 3 * Math.sin(t * 2.3)
        : 0;
  lean += strike;
  // The chest turns towards the rod, and round with it as it swings.
  const twist = 6 + (rod.swing * 180) / Math.PI / 3;
  pose.q[index.Spine] = euler(lean * 0.5, twist * 0.4);
  pose.q[index.Chest] = euler(lean * 0.5, twist * 0.6);
  // The head on the float, or on whoever is close, glancing about now
  // and then.
  const look = a.watch
    ? { x: a.watch.x, y: s.y + 1.5, z: a.watch.z }
    : line.fish && line.fishState !== "water"
      ? line.fish
      : line.end;
  const [lx, ly, lz] = toSpot(s, look),
    head = rig.offsets[0][1] + 0.55 * k + pose.root[1],
    yaw = Math.max(
      -70,
      Math.min(
        70,
        (Math.atan2(lx, Math.max(0.05, lz)) * 180) / Math.PI +
          (a.watch ? 0 : (a.glance * 180) / Math.PI),
      ),
    ),
    pitch = Math.max(
      -30,
      Math.min(
        55,
        (Math.atan2(head - ly, Math.hypot(lx, lz)) * 180) / Math.PI - lean,
      ),
    );
  pose.q[index.Neck] = euler(pitch * 0.4 - lean * 0.3, (yaw - twist) * 0.4);
  pose.q[index.Head] = euler(pitch * 0.6, (yaw - twist) * 0.6);
  // The hands: right on the rod above the reel, left on the butt.
  const r = rods[seat],
    L = r.length,
    toLocal = (p: Vec3): Vec => toSpot(s, p) as Vec;
  const right = toLocal(along(rod.points, L, 0.5));
  let left = toLocal(along(rod.points, L, 0.04));
  const crank =
    phase === "reel" || (phase === "strike" && t > 0.2)
      ? 1
      : phase === "cast" && t > 1.0
        ? smooth((t - 1.0) / 0.3)
        : 0;
  if (crank > 0) {
    // The reel's handle, under the rod and to the left of it, wound round.
    const reel = toLocal(along(rod.points, L, 0.3)),
      spin = time * (a.hooked ? 9 : 14),
      c: Vec = [
        reel[0] - 0.06 * k,
        reel[1] - 0.09 * k + 0.06 * Math.cos(spin),
        reel[2] + 0.06 * Math.sin(spin),
      ];
    left = left.map((v, i) => v + (c[i] - v) * crank) as Vec;
  }
  const take = takes[seat] as Vec;
  if (phase === "land") {
    // Reaches out for the fish as it comes in, holds it, puts it in the
    // basket and comes back.
    const basket = toLocal({ ...s.basket, y: s.basket.y + 0.32 });
    const out = smooth((t - 0.7) / 0.5),
      drop = smooth((t - 2.0) / 0.4),
      back = smooth((t - 2.35) / 0.25);
    const hold = take.map((v, i) => v + (basket[i] - v) * drop) as Vec;
    const w = out * (1 - back * 0.5);
    left = left.map((v, i) => v + (hold[i] - v) * w) as Vec;
  } else if (phase === "bait") {
    // Baiting the hook, the fingers busy at it.
    const w = smooth(t / 0.4) * (1 - smooth((t - a.dur + 0.6) / 0.5)),
      busy: Vec = [
        take[0] + 0.03 * Math.sin(time * 7),
        take[1] + 0.02 * Math.sin(time * 5.3),
        take[2],
      ];
    left = left.map((v, i) => v + (busy[i] - v) * w) as Vec;
  }
  limb(rig, pose, index.RightHand, right, [1, -0.6, -0.5], 1, 1);
  limb(rig, pose, index.LeftHand, left, [-1, -0.6, -0.4], 1, 1);
}

type Figure = {
  root: TransformNode;
  meshes: AbstractMesh[];
  apply: (pose: Pose) => void;
  rig: Rig;
  pose: Pose;
  frame: number;
};
const looks: { model: keyof FigureModels; look: Look }[] = [
  {
    model: "peasant",
    look: { wear: ["hair", "beard"], hair: [0.32, 0.3, 0.28] },
  },
  { model: "peasant", look: { wear: ["hair"], hair: [0.12, 0.07, 0.035] } },
  { model: "peasantf", look: { wear: ["buns"], hair: [0.34, 0.13, 0.05] } },
  {
    model: "peasant",
    look: { wear: ["hair", "beard"], hair: [0.55, 0.4, 0.2] },
  },
  { model: "peasantf", look: { wear: ["hair"], hair: [0.05, 0.035, 0.025] } },
];

export function createAnglerVisuals(
  scene: Scene,
  options: {
    cast: (m: AbstractMesh) => void;
    paint: (colour: string) => Material;
    models?: FigureModels;
  },
) {
  const { cast, paint, models = {} } = options;
  const mine: AbstractMesh[] = [];
  // A thin-instanced mesh with room for `most`.
  const thin = (m: Mesh, most: number, colours = false) => {
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    const matrices = new Float32Array(most * 16),
      tints = colours ? new Float32Array(most * 4).fill(1) : undefined;
    m.thinInstanceSetBuffer("matrix", matrices, 16, false);
    if (tints) m.thinInstanceSetBuffer("color", tints, 4, false);
    m.thinInstanceCount = 1;
    m.setEnabled(false);
    mine.push(m);
    let n = 0;
    return {
      m,
      matrices,
      tints,
      begin() {
        n = 0;
      },
      add(matrix: Matrix, tint?: number | number[]) {
        if (n >= most) return;
        matrix.copyToArray(matrices, n * 16);
        if (tints && typeof tint === "number")
          tints.fill(tint, n * 4, n * 4 + 3);
        else if (tints && Array.isArray(tint)) tints.set(tint, n * 4);
        n++;
      },
      end() {
        m.setEnabled(n > 0);
        if (!n) return;
        m.thinInstanceCount = n;
        m.thinInstanceBufferUpdated("matrix");
        if (tints) m.thinInstanceBufferUpdated("color");
      },
    };
  };
  const count = 16;
  // Rods: a cane taper in pieces, each a little thinner than the last.
  const rodPiece = MeshBuilder.CreateCylinder(
    "angler rod",
    { height: 1, diameterTop: 0.8, diameterBottom: 1, tessellation: 6 },
    scene,
  );
  rodPiece.material = paint("#7a5a32");
  cast(rodPiece);
  const rodsDrawn = thin(rodPiece, count * segments);
  // Lines: pale threads.
  const linePiece = MeshBuilder.CreateCylinder(
    "angler line",
    { height: 1, diameter: 1, tessellation: 3 },
    scene,
  );
  linePiece.material = paint("#e4e0d2");
  const lines = thin(linePiece, count * linePieces);
  // Floats: a red body with a pale tip above the water.
  const floatParts = [
    MeshBuilder.CreateSphere("f", { diameter: 1, segments: 5 }, scene),
    MeshBuilder.CreateCylinder(
      "f",
      { height: 0.9, diameterTop: 0.15, diameterBottom: 0.35, tessellation: 5 },
      scene,
    ),
  ];
  floatParts[1].position.y = 0.6;
  const floatMesh = Mesh.MergeMeshes(floatParts, true)!;
  floatMesh.name = "angler float";
  floatMesh.material = paint("#b8352a");
  const floats = thin(floatMesh, count);
  // The fish on the line, the river's own.
  const fishMaterial = new PBRMaterial("caught fish", scene);
  fishMaterial.albedoColor = Color3.White();
  fishMaterial.metallic = 0.55;
  fishMaterial.roughness = 0.3;
  fishMaterial.environmentIntensity = 0.8;
  const fishMesh = (name: string, g: ReturnType<typeof fishGeometry>) => {
    const m = new Mesh(name, scene),
      data = new VertexData();
    data.positions = g.positions;
    data.indices = g.indices;
    data.normals = g.normals;
    data.colors = g.colours;
    data.applyToMesh(m);
    m.material = fishMaterial;
    cast(m);
    return thin(m, count, true);
  };
  const bodies = fishMesh("caught fish", fishGeometry()),
    tails = fishMesh("caught fish tail", tailGeometry());
  // Baskets in wicker, pails in staves, stools: set down once.
  const basketMesh = MeshBuilder.CreateCylinder(
    "angler basket",
    {
      height: 0.3,
      diameterTop: 0.42,
      diameterBottom: 0.32,
      tessellation: 10,
      cap: Mesh.CAP_START,
      sideOrientation: Mesh.DOUBLESIDE,
    },
    scene,
  );
  basketMesh.material = paint("#9a7a48");
  const pailMesh = MeshBuilder.CreateCylinder(
    "angler pail",
    {
      height: 0.3,
      diameterTop: 0.32,
      diameterBottom: 0.28,
      tessellation: 9,
      cap: Mesh.CAP_START,
      sideOrientation: Mesh.DOUBLESIDE,
    },
    scene,
  );
  pailMesh.material = paint("#5e4630");
  const stoolParts = [
    MeshBuilder.CreateBox(
      "s",
      { width: 0.36, height: 0.05, depth: 0.3 },
      scene,
    ),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => {
        const leg = MeshBuilder.CreateBox(
          "s",
          { width: 0.04, height: 0.42, depth: 0.04 },
          scene,
        );
        leg.position.set(sx * 0.14, -0.22, sz * 0.11);
        return leg;
      }),
    ),
  ];
  stoolParts[0].position.y = 0;
  const stoolMesh = Mesh.MergeMeshes(stoolParts, true)!;
  stoolMesh.name = "angler stool";
  stoolMesh.material = paint("#6a4a2e");
  const props = [basketMesh, pailMesh, stoolMesh].map((m) => {
    cast(m);
    m.receiveShadows = true;
    return thin(m, count);
  });
  for (const m of [rodPiece, linePiece, floatMesh]) m.receiveShadows = true;
  // Rings on the water: a soft pale band, faded by each one's colour.
  const ringTexture = new DynamicTexture(
    "angler ring",
    { width: 64, height: 64 },
    scene,
    true,
  );
  {
    const ctx = ringTexture.getContext() as CanvasRenderingContext2D,
      grad = ctx.createRadialGradient(32, 32, 10, 32, 32, 31);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.05)");
    grad.addColorStop(0.8, "rgba(255,255,255,0.7)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    ringTexture.hasAlpha = true;
    ringTexture.update();
  }
  const ringMaterial = new StandardMaterial("angler ring", scene);
  ringMaterial.diffuseTexture = ringTexture;
  ringMaterial.useAlphaFromDiffuseTexture = true;
  ringMaterial.disableLighting = true;
  ringMaterial.emissiveColor = Color3.Black();
  ringMaterial.specularColor = Color3.Black();
  ringMaterial.backFaceCulling = false;
  ringMaterial.disableDepthWrite = true;
  const ringMesh = MeshBuilder.CreateGround(
    "angler rings",
    { width: 1, height: 1 },
    scene,
  );
  ringMesh.material = ringMaterial;
  const ringsDrawn = thin(ringMesh, ringMost, true);
  const rings: {
    x: number;
    z: number;
    age: number;
    life: number;
    size: number;
    grow: number;
    strength: number;
  }[] = [];
  const ring = (
    x: number,
    z: number,
    size: number,
    grow: number,
    life: number,
    strength: number,
  ) => {
    if (rings.length >= ringMost) rings.shift();
    rings.push({ x, z, age: 0, life, size, grow, strength });
  };

  // Figures, made when first near, or all at once to warm.
  let made = 0;
  const figures = new Map<Angler, Figure>();
  function figureFor(a: Angler): Figure {
    let f = figures.get(a);
    if (f) return f;
    const which = looks[a.id % looks.length],
      model = models[which.model],
      tall =
        1.68 *
        (which.model === "peasantf" ? 0.96 : 1) *
        (0.97 + (0.06 * ((a.id * 7) % 5)) / 4);
    let root: TransformNode,
      meshes: AbstractMesh[],
      apply: (p: Pose) => void,
      rig: Rig;
    if (model) {
      rig = modelRig(model.model, tall);
      const c = createModelCharacter(scene, rig, model, which.look);
      c.grip(0.9, 0.9);
      root = c.root;
      meshes = [c.mesh];
      apply = (p) => c.apply(p);
    } else {
      rig = makeRig(tall, 0.92);
      const c = createCharacter(scene, rig, townsfolk[made % townsfolk.length]);
      root = c.root;
      meshes = [c.mesh];
      apply = (p) => c.apply(p);
    }
    made++;
    for (const m of meshes) {
      cast(m);
      m.isPickable = false;
      m.name = "angler";
      mine.push(m);
    }
    root.position.set(a.spot.x, a.spot.y, a.spot.z);
    root.rotation.set(0, a.spot.yaw, 0);
    root.setEnabled(false);
    f = { root, meshes, apply, rig, pose: restPose(), frame: a.id };
    figures.set(a, f);
    return f;
  }

  const m = Matrix.Identity(),
    q = new Quaternion(),
    scale = new Vector3(),
    at = new Vector3(),
    up = new Vector3(0, 1, 0),
    dir = new Vector3(),
    nose = new Vector3(),
    back = new Vector3();
  // A piece from one point to the next, `r` thick.
  const piece = (
    into: ReturnType<typeof thin>,
    a: Vec3,
    b: Vec3,
    r: number,
  ) => {
    dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const l = dir.length();
    if (l < 1e-5) return;
    dir.scaleInPlace(1 / l);
    Quaternion.FromUnitVectorsToRef(up, dir, q);
    scale.set(r * 2, l, r * 2);
    at.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    Matrix.ComposeToRef(scale, q, at, m);
    into.add(m);
  };
  // The line from the tip to its end, sagging a little when slack.
  const linePoints: Vec3[] = [];
  const lineFrom = (tip: Vec3, end: Vec3, slack: number) => {
    const l = Math.hypot(end.x - tip.x, end.y - tip.y, end.z - tip.z),
      sag = slack * l * 0.12;
    linePoints.length = 0;
    for (let i = 0; i <= linePieces; i++) {
      const u = i / linePieces;
      linePoints.push({
        x: tip.x + (end.x - tip.x) * u,
        y: tip.y + (end.y - tip.y) * u - sag * 4 * u * (1 - u),
        z: tip.z + (end.z - tip.z) * u,
      });
    }
    return linePoints;
  };
  // The point a distance back up the line from its end.
  const upLine = (points: Vec3[], back: number): Vec3 => {
    let left = back;
    for (let i = points.length - 1; i > 0; i--) {
      const a = points[i],
        b = points[i - 1],
        l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (l >= left) {
        const u = left / l;
        return {
          x: a.x + (b.x - a.x) * u,
          y: a.y + (b.y - a.y) * u,
          z: a.z + (b.z - a.z) * u,
        };
      }
      left -= l;
    }
    return points[0];
  };
  let low = false,
    ringsOn = true,
    time = 0,
    propsShown = false;
  // What each angler was doing last frame, for the rings.
  const was = new Map<
    Angler,
    { phase: string; splash: number; dipped: boolean }
  >();
  function drawProps(set: Anglers) {
    for (const p of props) p.begin();
    for (const a of set.list) {
      const s = a.spot,
        b = s.basket;
      Matrix.ComposeToRef(
        scale.set(1, 1, 1),
        Quaternion.RotationYawPitchRollToRef(s.yaw + a.id, 0, 0, q),
        at.set(b.x, b.y + 0.15, b.z),
        m,
      );
      props[s.pail ? 1 : 0].add(m);
      if (s.seat === "stool") {
        const st = toWorld(s, 0, seatings.stool.hips - 0.08, -0.02);
        Matrix.ComposeToRef(
          scale.set(1, 1, 1),
          Quaternion.RotationYawPitchRollToRef(s.yaw, 0, 0, q),
          at.set(st.x, st.y, st.z),
          m,
        );
        props[2].add(m);
      }
    }
    for (const p of props) p.end();
  }
  function drawFish(a: Angler, fish: Vec3, state: string, toward: Vec3) {
    const len = 0.3 * a.size * 1.1,
      beat = time * (state === "water" ? 14 : state === "hang" ? 11 : 6) + a.id,
      wiggle = Math.sin(beat);
    let yaw: number, pitch: number, roll: number;
    if (state === "water") {
      // Pulling away from the angler, side to side.
      yaw = Math.atan2(fish.x - toward.x, fish.z - toward.z) + wiggle * 0.35;
      pitch = 0.15 * Math.sin(beat * 0.5);
      roll = 0.3 * wiggle;
    } else if (state === "hang") {
      // Hung by the lip, nose up, thrashing.
      yaw = a.spot.yaw + wiggle * 0.8;
      pitch = Math.PI / 2 + 0.3 * Math.sin(beat * 0.7);
      roll = 0.5 * wiggle;
    } else if (state === "held") {
      yaw = a.spot.yaw + Math.PI / 2 + wiggle * 0.15;
      pitch = 0.2;
      roll = 0.2 * wiggle;
    } else {
      // Into the basket head first.
      yaw = a.spot.yaw + wiggle * 0.2;
      pitch = -Math.PI / 2 + 0.3;
      roll = 0.4 * wiggle;
    }
    Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, q);
    scale.setAll(len);
    // The hook is at the nose: the body hangs back from it.
    nose.set(0, 0, 0.5 * len).rotateByQuaternionToRef(q, nose);
    at.set(fish.x - nose.x, fish.y - nose.y, fish.z - nose.z);
    if (state === "held") at.set(fish.x, fish.y, fish.z);
    Matrix.ComposeToRef(scale, q, at, m);
    bodies.add(m, 1.4);
    back.set(0, 0, -0.42 * len).rotateByQuaternionToRef(q, back);
    Quaternion.RotationYawPitchRollToRef(
      yaw + Math.sin(beat - 0.9) * 0.6,
      pitch,
      roll,
      q,
    );
    at.addInPlace(back);
    Matrix.ComposeToRef(scale, q, at, m);
    tails.add(m, 1);
  }
  function drawRings(seconds: number, daylight: number) {
    ringsDrawn.begin();
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].age += seconds;
      if (rings[i].age >= rings[i].life) rings.splice(i, 1);
    }
    const tone = 0.3 + 0.6 * daylight;
    if (ringsOn)
      for (const r of rings) {
        const size = r.size + r.grow * r.age,
          fade = (1 - r.age / r.life) ** 1.5 * r.strength;
        Matrix.ScalingToRef(size, 1, size, m);
        m.setTranslationFromFloats(r.x, river.level + 0.035, r.z);
        ringsDrawn.add(m, [tone, tone, tone, fade]);
      }
    ringsDrawn.end();
  }
  return {
    update(
      set: Anglers,
      eye: { x: number; y: number; z: number },
      seconds: number,
      daylight = 1,
    ) {
      time += seconds;
      const R = low ? lowReach : reach;
      // Only out of the South Gate: the nearest angler gates the lot.
      let nearest = Infinity;
      for (const a of set.list)
        nearest = Math.min(
          nearest,
          Math.hypot(a.spot.x - eye.x, a.spot.z - eye.z),
        );
      const shown = nearest < R.figure + 40;
      if (shown !== propsShown) {
        propsShown = shown;
        if (shown) drawProps(set);
        else for (const p of props) p.m.setEnabled(false);
      }
      rodsDrawn.begin();
      lines.begin();
      floats.begin();
      bodies.begin();
      tails.begin();
      for (const a of set.list) {
        const s = a.spot,
          d = Math.hypot(s.x - eye.x, s.z - eye.z, s.y - eye.y);
        const f = d < R.figure ? figureFor(a) : figures.get(a);
        if (f) f.root.setEnabled(d < R.figure);
        if (d >= R.figure && d >= R.gear) continue;
        const line = lineOf(a, set.time),
          rod = rodOf(a, set.time, line.end);
        if (f && d < R.figure) {
          f.frame++;
          if (d < R.pose || f.frame % 3 === 0) {
            anglerPose(f.rig, f.pose, a, set.time, rod, line);
            f.apply(f.pose);
          }
        }
        // Rings where the float lands, as it dips, and round a fish
        // thrashing at the surface.
        let w = was.get(a);
        if (!w) was.set(a, (w = { phase: a.phase, splash: 0, dipped: false }));
        if (ringsOn && d < R.gear) {
          if (w.phase === "cast" && a.phase === "wait")
            ring(a.float.x, a.float.z, 0.15, 0.6, 2.2, 0.7);
          const dipped = a.phase === "bite" && line.end.y < river.level - 0.05;
          if (dipped && !w.dipped)
            ring(line.end.x, line.end.z, 0.1, 0.45, 1.6, 0.6);
          w.dipped = dipped;
          w.splash -= seconds;
          if (line.fishState === "water" && w.splash <= 0) {
            w.splash = 0.3 + 0.2 * Math.abs(Math.sin(time * 3 + a.id));
            ring(line.end.x, line.end.z, 0.2, 0.9, 1.2, 0.8);
          }
          if (w.phase === "reel" && a.phase === "land")
            ring(line.end.x, line.end.z, 0.25, 1.1, 1.6, 0.9);
        }
        w.phase = a.phase;
        if (d >= R.gear) continue;
        // The rod, tapering piece by piece.
        for (let i = 0; i < segments; i++)
          piece(rodsDrawn, rod.points[i], rod.points[i + 1], 0.013 * 0.8 ** i);
        // The line, and the float on it: at the end, or up the line from a
        // fish hooked on it.
        const slack = line.fish ? 0 : Math.max(0, 1 - rod.load * 3);
        const pts = lineFrom(rod.tip, line.end, slack);
        for (let i = 0; i < linePieces; i++)
          piece(lines, pts[i], pts[i + 1], 0.0035);
        const fl = line.fish ? upLine(pts, 0.5) : line.end;
        Matrix.ComposeToRef(
          scale.set(0.045, 0.06, 0.045),
          q.set(0, 0, 0, 1),
          at.set(fl.x, fl.y, fl.z),
          m,
        );
        floats.add(m);
        if (line.fish && line.fishState)
          drawFish(a, line.fish, line.fishState, toWorld(s, 0, 0, 0));
      }
      rodsDrawn.end();
      lines.end();
      floats.end();
      bodies.end();
      tails.end();
      drawRings(seconds, daylight);
    },
    quality(q: Quality) {
      // Low: nearer, and no rings.
      low = q.shadows === 0;
      ringsOn = !low;
    },
    // Every program these draw, started building wherever they are
    // (src/warmup.ts): the quarter is beyond the reach the view warms from
    // inside the town.
    warm(set: Anglers) {
      for (const a of set.list) figureFor(a);
      for (const x of mine) x.isReady(true);
    },
  };
}
