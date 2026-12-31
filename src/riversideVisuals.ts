import {
  Mesh,
  MeshBuilder,
  TransformNode,
  VertexData,
  type AbstractMesh,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { current } from "./river";
import { river } from "./riverCourse";
import { mill, moorings, quarter } from "./riverside";

// The riverside quarter's moving and rounded parts, drawn only: the water
// mill's wheel turning with the current in its race, and the boats tied
// up at the landing stages and quays (src/riverside.ts). Each is one
// merged mesh in the town's own paint, so it adds no new shader, and both
// are switched off when the camera is far from the quarter.

// How fast the wheel turns, radians a second: the current under it, with a
// floor so a slow race still turns it at a mill's pace.
export function wheelSpeed() {
  const c = current(mill.x, mill.z),
    speed = Math.max(0.5, Math.hypot(c.x, c.z));
  return Math.max(0.35, speed / mill.radius);
}
// A boat's hull: planked sides flaring out from a narrow keel, pointed at
// both ends, as rings of points along its length.
function hull(length: number, beam: number, depth: number) {
  const rings = 12,
    across = 6,
    p: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings,
      z = (t - 0.5) * length,
      // Full amidships, drawn in to a point at the stem and the stern.
      w = (beam / 2) * Math.pow(Math.sin(Math.PI * t), 0.6),
      sheer = 0.12 * Math.pow(2 * t - 1, 2);
    for (let j = 0; j <= across; j++) {
      const a = Math.PI * (j / across),
        x = -Math.cos(a) * w,
        y = sheer - Math.sin(a) * depth * (0.35 + 0.65 * Math.sin(Math.PI * t));
      p.push(x, y, z);
      uv.push(j / across, t * length);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j,
        b = a + 1,
        c = a + across + 1,
        d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const n: number[] = [];
  VertexData.ComputeNormals(p, idx, n);
  const v = new VertexData();
  v.positions = p;
  v.indices = idx;
  v.normals = n;
  // Coordinates for the planks' texture, as the boxes merged with it have.
  v.uvs = uv;
  return v;
}
export function riversideVisuals(
  scene: Scene,
  tools: {
    paint: (colour: string) => Material;
    cast: (m: AbstractMesh) => void;
  },
) {
  const parts: Mesh[] = [];
  const keep = (m: Mesh, colour: string) => {
    m.material = tools.paint(colour);
    m.isPickable = false;
    m.receiveShadows = true;
    tools.cast(m);
    parts.push(m);
    return m;
  };
  // The wheel: two rims of short boards, spokes to the hub and paddles
  // across between the rims, all turning about the axle along z.
  const wheel = new TransformNode("riverside.wheel", scene);
  wheel.position.set(mill.x, mill.y, mill.z);
  const boards: Mesh[] = [];
  const r = mill.radius,
    n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const s of [-1, 1]) {
      const rim = MeshBuilder.CreateBox(
        "rim",
        {
          width: 2 * r * Math.sin(Math.PI / n) + 0.04,
          height: 0.14,
          depth: 0.1,
        },
        scene,
      );
      rim.position.set(
        Math.cos(a + Math.PI / n) * r,
        Math.sin(a + Math.PI / n) * r,
        (s * mill.width) / 2,
      );
      rim.rotation.z = a + Math.PI / n + Math.PI / 2;
      boards.push(rim);
    }
    const paddle = MeshBuilder.CreateBox(
      "paddle",
      { width: 0.06, height: 0.55, depth: mill.width },
      scene,
    );
    paddle.position.set(Math.cos(a) * (r - 0.22), Math.sin(a) * (r - 0.22), 0);
    paddle.rotation.z = a;
    boards.push(paddle);
    if (i % 2 === 0)
      for (const s of [-1, 1]) {
        const spoke = MeshBuilder.CreateBox(
          "spoke",
          { width: r, height: 0.1, depth: 0.08 },
          scene,
        );
        spoke.position.set(
          (Math.cos(a) * r) / 2,
          (Math.sin(a) * r) / 2,
          (s * mill.width) / 2,
        );
        spoke.rotation.z = a;
        boards.push(spoke);
      }
  }
  const hub = MeshBuilder.CreateCylinder(
    "hub",
    { diameter: 0.5, height: mill.width + 0.3, tessellation: 10 },
    scene,
  );
  hub.rotation.x = Math.PI / 2;
  boards.push(hub);
  const wheelMesh = keep(Mesh.MergeMeshes(boards, true, true)!, "#5a3f28");
  wheelMesh.name = "riverside.wheel";
  wheelMesh.parent = wheel;
  // The boats at their moorings, riding a little in the water.
  const boats: Mesh[] = [];
  for (const [i, m] of moorings.entries()) {
    const b = new Mesh("boat", scene);
    hull(m.length, 1.5 + (i % 3) * 0.15, 0.55).applyToMesh(b);
    b.position.set(m.x, river.level + 0.16, m.z);
    b.rotation.y = m.yaw;
    // Thwarts across the hull.
    for (const k of [-0.25, 0.1, 0.32]) {
      const seat = MeshBuilder.CreateBox(
        "thwart",
        { width: 1.2, height: 0.05, depth: 0.22 },
        scene,
      );
      seat.position.set(
        m.x + Math.sin(m.yaw) * k * m.length,
        river.level + 0.12,
        m.z + Math.cos(m.yaw) * k * m.length,
      );
      seat.rotation.y = m.yaw;
      boats.push(seat);
    }
    boats.push(b);
  }
  const fleet = keep(Mesh.MergeMeshes(boats, true, true)!, "#6b4b2f");
  fleet.name = "riverside.boats";
  fleet.freezeWorldMatrix();
  // Off when the camera is far from the quarter; the wheel turns while on.
  const middle = {
    x: (quarter.x0 + quarter.x1) / 2,
    z: (quarter.top + quarter.south) / 2,
  };
  let last = performance.now();
  const turn = wheelSpeed();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const now = performance.now(),
      seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    const cam = scene.activeCamera;
    const eye = cam && (cam.parent ? cam.globalPosition : cam.position);
    // From inside the town walls only the gate road looks out at them.
    const walled =
      !!eye &&
      Math.max(Math.abs(eye.x), Math.abs(eye.z)) < 127.5 &&
      !(Math.abs(eye.x) < 32 && eye.z < -64);
    const on =
      !eye ||
      (!walled &&
        Math.max(
          Math.abs(eye.x - middle.x) - (quarter.x1 - quarter.x0) / 2,
          Math.abs(eye.z - middle.z) - (quarter.top - quarter.south) / 2,
        ) < 220);
    for (const p of parts) p.setEnabled(on);
    // The paddles at the bottom go with the current, downstream to -x.
    if (on) wheel.rotation.z -= turn * seconds;
  });
  return {
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      for (const p of parts) p.dispose();
      wheel.dispose();
    },
  };
}
