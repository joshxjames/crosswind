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
  type InstancedMesh,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { createCharacter } from "./character";
import { createModelCharacter, type Look } from "./characterModel";
import { modelRig } from "./characterRig";
import { limb } from "./characterMotion";
import { townsfolk } from "./figure";
import { river } from "./nature";
import type { FigureModels } from "./patrolVisuals";
import type { Quality } from "./quality";
import {
  canoeSway,
  hulls,
  seatsOf,
  strokeSide,
  type Canoe,
  type RiverLife,
} from "./riverLife";
import {
  euler,
  index,
  makeRig,
  restPose,
  solve,
  type Pose,
  type Rig,
  type Vec,
} from "./skeleton";

// The river's life drawn (src/riverLife.ts): fish as thin instances, a
// body and a tail each, the tail beating from side to side and the body
// flashing silver as it turns; canoes as wooden hulls built here, with
// townsfolk kneeling in them, paddling, and rings spreading on the water
// behind them and where the paddles dip.
//
// Fish show only within `reach.fish` of the eye and not on Low; canoes
// within `reach.canoe`, their crews within `reach.crew`, posed every frame
// within `reach.pose` and every third frame further out.
export const reach = { fish: 46, canoe: 300, crew: 150, pose: 45, wake: 90 };
// How many fish can be drawn at once, and rings on the water.
const fishMost = 160,
  ringMost = 72;

// A U-shaped hull from bow to stern, open on top, with a skin inside and
// out, a gunwale between them, and thwarts across for the seats.
// Canoe space: +z forward, y up from the waterline.
export const hullShape = { floor: -0.12, gunwale: 0.24, skin: 0.03 };
export function hullGeometry(length: number, beam: number, seats: number[]) {
  const positions: number[] = [],
    indices: number[] = [],
    stations = 24,
    around = 12;
  const half = (z: number) => {
    const t = Math.min(1, Math.abs((2 * z) / length));
    return (beam / 2) * Math.pow(Math.max(0, 1 - t ** 2.2), 0.55);
  };
  const sheer = (z: number) =>
    hullShape.gunwale + 0.15 * Math.abs((2 * z) / length) ** 3;
  const keelAt = (z: number) =>
    hullShape.floor *
      Math.sqrt(Math.max(0, 1 - Math.abs((2 * z) / length) ** 4)) +
    0.02;
  // Grid of the outer skin, then the inner one, drawn the other way round.
  const skin = (inset: number, flip: boolean) => {
    const base = positions.length / 3;
    for (let i = 0; i <= stations; i++) {
      const z = (i / stations - 0.5) * length * 0.999,
        w = Math.max(0, half(z) - inset),
        top = sheer(z),
        low = keelAt(z) + inset;
      for (let j = 0; j <= around; j++) {
        const a = (j / around - 0.5) * Math.PI;
        positions.push(
          w * Math.sin(a),
          low + (top - low) * (1 - Math.cos(a)),
          z,
        );
      }
    }
    for (let i = 0; i < stations; i++)
      for (let j = 0; j < around; j++) {
        const a = base + i * (around + 1) + j,
          b = a + around + 1;
        if (flip) indices.push(a, a + 1, b, b, a + 1, b + 1);
        else indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    return base;
  };
  const outer = skin(0, false),
    inner = skin(hullShape.skin, true);
  // The gunwale: a strip from the outer rim to the inner along each side.
  for (const j of [0, around])
    for (let i = 0; i < stations; i++) {
      const o = outer + i * (around + 1) + j,
        n = inner + i * (around + 1) + j,
        o2 = o + around + 1,
        n2 = n + around + 1;
      if (j === 0) indices.push(o, n, o2, o2, n, n2);
      else indices.push(o, o2, n, o2, n2, n);
    }
  // Thwarts: plain boxes across at the seats.
  for (const z of seats) {
    const w = half(z) - hullShape.skin,
      y = 0.15,
      d = 0.11,
      h = 0.025;
    const base = positions.length / 3;
    for (const [sx, sy, sz] of [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ])
      positions.push(sx * w, y + sy * h, z + sz * d);
    for (const f of [
      [0, 2, 1, 0, 3, 2],
      [4, 5, 6, 4, 6, 7],
      [3, 6, 2, 3, 7, 6],
      [0, 1, 5, 0, 5, 4],
    ])
      indices.push(...f.map((k) => base + k));
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, indices, normals };
}
// A slim fish along +z, head forward, a metre long before scaling: a body
// of rings, dark on the back and silver underneath, and a forked tail fin
// pivoting at its root.
export function fishGeometry() {
  const positions: number[] = [],
    colours: number[] = [],
    indices: number[] = [],
    rings = 10,
    around = 8;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings,
      z = 0.5 - t * 0.92,
      r =
        0.12 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08 + 0.02)), 0.7);
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2,
        y = Math.cos(a);
      positions.push(Math.sin(a) * r * 0.55, y * r, z);
      // Countershaded: olive on the back, silver below.
      const k = (1 - y) / 2;
      colours.push(0.2 + 0.62 * k, 0.24 + 0.6 * k, 0.2 + 0.6 * k, 1);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < around; j++) {
      const a = i * around + j,
        b = i * around + ((j + 1) % around);
      indices.push(a, b, a + around, b, b + around, a + around);
    }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, colours, indices, normals };
}
export function tailGeometry() {
  // Root at the origin, the fork reaching back down -z; the back face has
  // its own vertices so that each face is lit as its own.
  const side = [
      0, 0.03, 0, 0, -0.03, 0, 0, 0.13, -0.26, 0, 0, -0.17, 0, -0.13, -0.26,
    ],
    front = [0, 2, 3, 0, 3, 1, 1, 3, 4],
    positions = [...side, ...side],
    indices = [
      ...front,
      ...front.map((_, i) => 5 + front[i - (i % 3) + 2 - (i % 3)]),
    ],
    colours = positions
      .filter((_, i) => i % 3 === 0)
      .flatMap(() => [0.32, 0.36, 0.33, 1]);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, colours, indices, normals };
}

// The kneeling paddler's pose for one moment of a stroke, in character
// space (feet at the origin, +z forward). `phase` runs 0 to 1 through the
// stroke: the pull while the blade is in the water, then the recovery
// forward through the air. `side` is the side pulled on, +1 right; `cross`
// carries the paddle over to the other side through the recovery. Returns
// the paddle's grip and where its shaft points, for drawing it.
export const strokePull = 0.55;
export const seatHeight = 0.4;
const smooth = (t: number) => t * t * (3 - 2 * t);
export function paddlePose(
  rig: Rig,
  pose: Pose,
  phase: number,
  side: number,
  cross = 0,
  effort = 1,
  // Degrees the head turns to the right, to glance at someone aboard.
  look = 0,
) {
  const k = rig.height / 1.68;
  const pulling = phase < strokePull,
    u = pulling ? phase / strokePull : (phase - strokePull) / (1 - strokePull),
    e = smooth(u),
    // How far the lower hand is from catch (forward) to exit (back).
    sweep = pulling ? 1 - e : e,
    lift = pulling ? 0 : Math.min(1, 1.7 * Math.sin(Math.PI * u)),
    s = cross ? side * Math.cos(Math.PI * smooth(u)) : side,
    reachIn = effort;
  for (let i = 0; i < pose.q.length; i++) pose.q[i] = [0, 0, 0, 1];
  // Sat back on the heels, thighs forward, shins folded under.
  pose.root = [0, seatHeight * k - rig.offsets[0][1], 0];
  pose.q[index.LeftUpperLeg] = euler(-78, -8, -6);
  pose.q[index.RightUpperLeg] = euler(-78, 8, 6);
  pose.q[index.LeftLowerLeg] = euler(96);
  pose.q[index.RightLowerLeg] = euler(96);
  pose.q[index.LeftFoot] = euler(-30);
  pose.q[index.RightFoot] = euler(-30);
  // Leaning into the catch and twisting the paddle side's shoulder
  // forward, unwinding through the pull.
  const twist = -s * (8 + 18 * sweep * reachIn) + s * 6 * (1 - sweep),
    lean = 6 + 14 * sweep * reachIn;
  pose.q[index.Spine] = euler(lean * 0.5, twist * 0.45);
  pose.q[index.Chest] = euler(lean * 0.5, twist * 0.55);
  // The head keeps looking ahead, or glances aside.
  pose.q[index.Neck] = euler(-lean * 0.6, -twist * 0.7 + look);
  // The lower hand near the gunwale, the upper on the grip over it.
  const z = (-0.3 + 0.72 * sweep * (0.75 + 0.25 * reachIn)) * k,
    low: Vec = [
      s * (0.44 - 0.12 * lift * (cross ? 1 : 0)) * k,
      (0.52 + 0.3 * lift + 0.25 * lift * cross) * k,
      z,
    ],
    high: Vec = [
      s * (0.08 + 0.06 * lift) * k,
      (1.06 - 0.14 * lift + 0.15 * lift * cross) * k,
      z + 0.08 * k,
    ];
  const lowHand = s >= 0 ? index.RightHand : index.LeftHand,
    highHand = s >= 0 ? index.LeftHand : index.RightHand,
    outLow = s >= 0 ? 1 : -1;
  limb(rig, pose, lowHand, low, [outLow, -0.6, -0.5], 1, 1);
  limb(rig, pose, highHand, high, [-outLow, -0.4, -0.6], 1, 1);
  // Where the hands got to, which is where the paddle is held: a reach
  // too far leaves them short of their marks.
  const at = solve(rig, pose).at;
  return { grip: at[highHand], low: at[lowHand] };
}

type Crew = {
  root: TransformNode;
  meshes: AbstractMesh[];
  apply: (pose: Pose) => void;
  rig: Rig;
  pose: Pose;
  paddle: InstancedMesh;
  seat: number;
  z: number;
  // Degrees the head is turned towards a rider, eased.
  look: number;
};
type Boat = {
  canoe: Canoe;
  node: TransformNode;
  hull: InstancedMesh;
  crew: Crew[];
  frame: number;
  wake: number;
  lastStroke: number;
};
const looks: { model: keyof FigureModels; look: Look }[] = [
  {
    model: "peasant",
    look: { wear: ["hair", "beard"], hair: [0.12, 0.07, 0.035] },
  },
  { model: "peasantf", look: { wear: ["hair"], hair: [0.34, 0.13, 0.05] } },
  { model: "peasant", look: { wear: ["hair"], hair: [0.55, 0.4, 0.2] } },
  { model: "peasantf", look: { wear: ["buns"], hair: [0.05, 0.035, 0.025] } },
];

export function createRiverLifeVisuals(
  scene: Scene,
  options: {
    cast: (m: AbstractMesh) => void;
    paint: (colour: string) => Material;
    models?: FigureModels;
  },
) {
  const { cast, paint, models = {} } = options;
  const mine: AbstractMesh[] = [];
  // Fish: body and tail, thin instanced, with a colour each for the flash.
  const fishMaterial = new PBRMaterial("fish", scene);
  fishMaterial.albedoColor = Color3.White();
  fishMaterial.metallic = 0.55;
  fishMaterial.roughness = 0.3;
  fishMaterial.environmentIntensity = 0.8;
  const thin = (name: string, g: ReturnType<typeof fishGeometry>) => {
    const m = new Mesh(name, scene),
      data = new VertexData();
    data.positions = g.positions;
    data.indices = g.indices;
    data.normals = g.normals;
    data.colors = g.colours;
    data.applyToMesh(m);
    m.material = fishMaterial;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    const matrices = new Float32Array(fishMost * 16),
      colours = new Float32Array(fishMost * 4).fill(1);
    m.thinInstanceSetBuffer("matrix", matrices, 16, false);
    m.thinInstanceSetBuffer("color", colours, 4, false);
    m.thinInstanceCount = 1;
    m.setEnabled(false);
    mine.push(m);
    return { m, matrices, colours };
  };
  const bodies = thin("fish body", fishGeometry()),
    tails = thin("fish tail", tailGeometry());
  // Wood for the hulls and the paddles, birch-pale for the long canoes,
  // darker for the dugouts.
  const birch = paint("#b59a72"),
    dugout = paint("#6a4a2e"),
    ash = paint("#8a6a45");
  const hullMesh = (kind: "double" | "single") => {
    const h = hulls[kind],
      g = hullGeometry(
        h.length,
        h.beam,
        seatsOf(kind === "double" ? 2 : 1, h.length),
      ),
      m = new Mesh("canoe " + kind, scene),
      data = new VertexData();
    data.positions = g.positions;
    data.indices = g.indices;
    data.normals = g.normals;
    data.applyToMesh(m);
    m.material = kind === "double" ? birch : dugout;
    m.receiveShadows = true;
    m.isPickable = false;
    m.setEnabled(false);
    mine.push(m);
    return m;
  };
  const hullSources = {
    double: hullMesh("double"),
    single: hullMesh("single"),
  };
  // A paddle: a grip at the top, the shaft down -y, the blade at its foot.
  const paddleParts = [
    MeshBuilder.CreateBox(
      "p",
      { width: 0.11, height: 0.035, depth: 0.035 },
      scene,
    ),
    MeshBuilder.CreateBox(
      "p",
      { width: 0.032, height: 1.0, depth: 0.032 },
      scene,
    ),
    MeshBuilder.CreateBox(
      "p",
      { width: 0.17, height: 0.5, depth: 0.018 },
      scene,
    ),
  ];
  paddleParts[1].position.y = -0.5;
  paddleParts[2].position.y = -1.2;
  const paddleSource = Mesh.MergeMeshes(paddleParts, true)!;
  paddleSource.name = "paddle";
  paddleSource.material = ash;
  paddleSource.receiveShadows = true;
  paddleSource.isPickable = false;
  paddleSource.setEnabled(false);
  mine.push(paddleSource);
  // Rings on the water: a soft white band, faded by each one's colour.
  const ringTexture = new DynamicTexture(
    "wake ring",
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
  const ringMaterial = new StandardMaterial("wake ring", scene);
  ringMaterial.diffuseTexture = ringTexture;
  ringMaterial.useAlphaFromDiffuseTexture = true;
  ringMaterial.disableLighting = true;
  ringMaterial.emissiveColor = Color3.Black();
  ringMaterial.specularColor = Color3.Black();
  ringMaterial.backFaceCulling = false;
  ringMaterial.disableDepthWrite = true;
  const ringMesh = MeshBuilder.CreateGround(
    "wake",
    { width: 1, height: 1 },
    scene,
  );
  ringMesh.material = ringMaterial;
  ringMesh.isPickable = false;
  ringMesh.alwaysSelectAsActiveMesh = true;
  const ringMatrices = new Float32Array(ringMost * 16),
    ringColours = new Float32Array(ringMost * 4).fill(1);
  ringMesh.thinInstanceSetBuffer("matrix", ringMatrices, 16, false);
  ringMesh.thinInstanceSetBuffer("color", ringColours, 4, false);
  ringMesh.thinInstanceCount = 1;
  ringMesh.setEnabled(false);
  mine.push(ringMesh);
  const rings: {
    x: number;
    z: number;
    age: number;
    life: number;
    size: number;
    grow: number;
    strength: number;
  }[] = [];
  function crewMember(n: number, seat: number, z: number): Crew {
    const which = looks[n % looks.length],
      model = models[which.model];
    let root: TransformNode,
      meshes: AbstractMesh[],
      apply: (p: Pose) => void,
      rig: Rig;
    const tall = 1.68 * (which.model === "peasantf" ? 0.96 : 1);
    if (model) {
      rig = modelRig(model.model, tall);
      const f = createModelCharacter(scene, rig, model, which.look);
      f.grip(0.9, 0.9);
      root = f.root;
      meshes = [f.mesh];
      apply = (p) => f.apply(p);
    } else {
      rig = makeRig(tall, 0.92);
      const f = createCharacter(scene, rig, townsfolk[n % townsfolk.length]);
      root = f.root;
      meshes = [f.mesh];
      apply = (p) => f.apply(p);
    }
    for (const m of meshes) {
      cast(m);
      m.isPickable = false;
      m.name = "paddler";
      mine.push(m);
    }
    const paddle = paddleSource.createInstance("paddle");
    paddle.rotationQuaternion = new Quaternion();
    cast(paddle);
    mine.push(paddle);
    return {
      root,
      meshes,
      apply,
      rig,
      pose: restPose(),
      paddle,
      seat,
      z,
      look: 0,
    };
  }
  let made = 0;
  const boats = new Map<Canoe, Boat>();
  function boatFor(c: Canoe): Boat {
    let b = boats.get(c);
    if (b) return b;
    const node = new TransformNode("canoe", scene),
      hull =
        hullSources[c.crew === 2 ? "double" : "single"].createInstance("canoe");
    hull.parent = node;
    cast(hull);
    mine.push(hull);
    const seats = seatsOf(c.crew, c.length);
    const crew = seats.map((z, seat) => {
      const m = crewMember(made++, seat, z);
      m.root.parent = node;
      m.root.position.set(0, hullShape.floor, z);
      m.paddle.parent = node;
      return m;
    });
    b = {
      canoe: c,
      node,
      hull,
      crew,
      frame: c.id,
      wake: 0,
      lastStroke: Math.floor(c.stroke),
    };
    boats.set(c, b);
    return b;
  }
  const q = new Quaternion(),
    scale = new Vector3(),
    at = new Vector3(),
    m = Matrix.Identity(),
    down = new Vector3(0, -1, 0),
    shaft = new Vector3(),
    back = new Vector3();
  let fishOn = true,
    wakeOn = true,
    time = 0;
  function drawFish(life: RiverLife, eye: { x: number; y: number; z: number }) {
    let n = 0;
    if (fishOn)
      for (const s of life.schools)
        for (const f of s.fish) {
          if (n >= fishMost) break;
          if (Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z) > reach.fish)
            continue;
          const len = 0.3 * f.size,
            wiggle = Math.sin(f.tail),
            yaw = f.yaw + wiggle * 0.07;
          Quaternion.RotationYawPitchRollToRef(yaw, -f.pitch, 0, q);
          scale.setAll(len);
          at.set(f.x, f.y, f.z);
          Matrix.ComposeToRef(scale, q, at, m);
          m.copyToArray(bodies.matrices, n * 16);
          // The tail at the back of the body, beating behind the wiggle.
          back.set(0, 0, -0.42 * len);
          back.rotateByQuaternionToRef(q, back);
          Quaternion.RotationYawPitchRollToRef(
            yaw + Math.sin(f.tail - 0.9) * 0.5,
            -f.pitch,
            0,
            q,
          );
          at.addInPlace(back);
          Matrix.ComposeToRef(scale, q, at, m);
          m.copyToArray(tails.matrices, n * 16);
          // A silver flash as it turns broadside to the light.
          const flash = 1 + Math.min(1, f.turn / 2.5) * 0.9;
          bodies.colours.fill(flash, n * 4, n * 4 + 3);
          n++;
        }
    for (const t of [bodies, tails]) {
      t.m.setEnabled(n > 0);
      if (!n) continue;
      t.m.thinInstanceCount = n;
      t.m.thinInstanceBufferUpdated("matrix");
      t.m.thinInstanceBufferUpdated("color");
    }
  }
  function drawCrew(b: Boat, posed: boolean, life: RiverLife, seconds: number) {
    const c = b.canoe,
      rider = life.rider?.id === c.id ? life.rider : undefined;
    for (const p of b.crew) {
      // Someone standing in the canoe draws a glance now and then, as far
      // round as a neck goes; one behind is looked at over the shoulder
      // on their side.
      let want = 0;
      if (rider) {
        const a = (Math.atan2(rider.v, rider.u - p.z) * 180) / Math.PI,
          side = Math.sign(rider.v) || (p.seat ? -1 : 1),
          now = Math.sin(life.time * 0.45 + p.seat * 2.1 + c.id);
        want =
          (Math.abs(a) > 75 ? side * 75 : a) *
          Math.min(1, Math.max(0, now * 2.5 + 0.3));
      }
      p.look += (want - p.look) * Math.min(1, seconds * 4);
      // The bow paddler a moment behind the stern, near enough
      // together; a lone paddler carries the paddle across when changing.
      const stroke = c.stroke - p.seat * 0.04,
        phase = stroke - Math.floor(stroke),
        side = strokeSide(c, p.seat, stroke),
        next = strokeSide(c, p.seat, Math.floor(stroke) + 1),
        cross = phase >= strokePull && next !== side ? 1 : 0;
      if (!posed) continue;
      const g = paddlePose(
        p.rig,
        p.pose,
        phase,
        side,
        cross,
        Math.min(1, c.effort),
        p.look,
      );
      p.apply(p.pose);
      // The paddle from the upper hand through the lower.
      shaft.set(
        g.low[0] - g.grip[0],
        g.low[1] - g.grip[1],
        g.low[2] - g.grip[2],
      );
      shaft.normalize();
      Quaternion.FromUnitVectorsToRef(
        down,
        shaft,
        p.paddle.rotationQuaternion!,
      );
      p.paddle.position.set(
        g.grip[0],
        g.grip[1] + hullShape.floor,
        g.grip[2] + p.z,
      );
    }
  }
  function ring(
    x: number,
    z: number,
    size: number,
    grow: number,
    life: number,
    strength: number,
  ) {
    if (rings.length >= ringMost) rings.shift();
    rings.push({ x, z, age: 0, life, size, grow, strength });
  }
  function drawRings(seconds: number, daylight: number) {
    let n = 0;
    const tone = 0.3 + 0.6 * daylight;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += seconds;
      if (r.age >= r.life) {
        rings.splice(i, 1);
        continue;
      }
    }
    if (wakeOn)
      for (const r of rings) {
        const size = r.size + r.grow * r.age,
          fade = (1 - r.age / r.life) ** 1.5 * r.strength;
        Matrix.ScalingToRef(size, 1, size, m);
        m.setTranslationFromFloats(r.x, river.level + 0.04, r.z);
        m.copyToArray(ringMatrices, n * 16);
        ringColours.set([tone, tone, tone, fade], n * 4);
        n++;
      }
    ringMesh.setEnabled(n > 0);
    if (!n) return;
    ringMesh.thinInstanceCount = n;
    ringMesh.thinInstanceBufferUpdated("matrix");
    ringMesh.thinInstanceBufferUpdated("color");
  }
  return {
    update(
      life: RiverLife,
      eye: { x: number; y: number; z: number },
      seconds: number,
      daylight = 1,
    ) {
      time += seconds;
      drawFish(life, eye);
      for (const c of life.canoes) {
        const b = boatFor(c),
          d = Math.hypot(c.x - eye.x, c.z - eye.z),
          shown = d < reach.canoe;
        b.node.setEnabled(shown);
        if (!shown) continue;
        const sway = canoeSway(c, life.time);
        b.node.position.set(c.x, river.level + sway.lift, c.z);
        b.node.rotation.set(sway.pitch, c.yaw + sway.yaw, sway.roll);
        const crewShown = d < reach.crew;
        for (const p of b.crew) p.root.setEnabled(crewShown);
        for (const p of b.crew) p.paddle.setEnabled(crewShown);
        b.frame++;
        if (crewShown)
          drawCrew(b, d < reach.pose || b.frame % 3 === 0, life, seconds);
        // Rings: a steady trail from the stern, and one where each stroke
        // dips in.
        if (wakeOn && d < reach.wake) {
          const fx = Math.sin(c.yaw),
            fz = Math.cos(c.yaw),
            speed = Math.hypot(c.vx, c.vz);
          b.wake += seconds;
          if (b.wake > 0.5 && speed > 0.3) {
            b.wake = 0;
            ring(
              c.x - fx * c.length * 0.48,
              c.z - fz * c.length * 0.48,
              c.beam * 1.1,
              0.55,
              3,
              0.45,
            );
          }
          const stroke = Math.floor(c.stroke);
          if (stroke !== b.lastStroke) {
            b.lastStroke = stroke;
            for (const p of b.crew) {
              const side = strokeSide(c, p.seat, c.stroke),
                ahead = p.z + 0.35,
                out = 0.75;
              ring(
                c.x + fx * ahead + fz * side * out,
                c.z + fz * ahead - fx * side * out,
                0.25,
                0.5,
                1.8,
                0.6,
              );
            }
          }
        } else b.lastStroke = Math.floor(c.stroke);
      }
      drawRings(seconds, daylight);
    },
    quality(q: Quality) {
      // Not on Low: no fish and no rings there.
      fishOn = q.shadows > 0;
      wakeOn = q.shadows > 0;
    },
    // Every program these draw, started building wherever they are
    // (src/warmup.ts): the river is mostly beyond the reach the view warms.
    warm(life: RiverLife) {
      for (const c of life.canoes) boatFor(c);
      for (const m of mine) m.isReady(true);
    },
  };
}
