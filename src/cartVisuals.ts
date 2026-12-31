import {
  Mesh,
  MeshBuilder,
  TransformNode,
  type AbstractMesh,
  type InstancedMesh,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { cartShape, type Horse, type Horses } from "./horses";
import { stations } from "./travellers";
import { sight } from "./sight";

// The carts that horses draw (src/horses.ts Cart): a planked bed with raves
// at the sides, a driver's bench on it, two spoked wheels, and shafts to the
// horse that turn at the hitch. One set of meshes is made and every cart is
// instances of them. With them, the rails, troughs and hay of the horse
// yards by the gates.
export const cartReach = 170;
const T = cartShape,
  floor = 0.74;
export function createCarts(
  scene: Scene,
  paint: (colour: string) => Material,
  cast: (m: AbstractMesh) => void,
) {
  type Size = [number, number, number];
  const block = (size: Size, at: Size, turn: Size = [0, 0, 0]) => {
    const m = MeshBuilder.CreateBox(
      "part",
      { width: size[0], height: size[1], depth: size[2] },
      scene,
    );
    m.position.set(...at);
    m.rotation.set(...turn);
    return m;
  };
  const post = (d: number, h: number, at: Size, turn: Size = [0, 0, 0]) => {
    const m = MeshBuilder.CreateCylinder(
      "part",
      { diameter: d, height: h, tessellation: 8 },
      scene,
    );
    m.position.set(...at);
    m.rotation.set(...turn);
    return m;
  };
  const merge = (name: string, parts: Mesh[], colour: string) => {
    const m = Mesh.MergeMeshes(parts, true, true)!;
    m.name = name;
    m.material = paint(colour);
    m.isPickable = false;
    m.receiveShadows = true;
    return m;
  };
  const oak = "#6b4a2f",
    dark = "#4a3322",
    iron = "#3d3b38";
  const w = T.wide / 2 - 0.16,
    l = T.long / 2;
  // The bed on its axle, with the pole out to the hitch.
  const bed: Mesh[] = [];
  for (let i = 0; i < 6; i++)
    bed.push(
      block(
        [(w * 2) / 6 - 0.012, 0.05, T.long],
        [(i - 2.5) * (w / 3), floor, 0],
      ),
    );
  for (const s of [-1, 1]) {
    for (const y of [0.14, 0.33])
      bed.push(block([0.04, 0.13, T.long], [s * (w + 0.03), floor + y, 0]));
    for (const z of [-0.95, -0.1, 0.92])
      bed.push(block([0.06, 0.5, 0.07], [s * (w + 0.07), floor + 0.2, z]));
  }
  for (const y of [0.14, 0.33])
    bed.push(block([w * 2, 0.13, 0.04], [0, floor + y, -l + 0.03]));
  // The bench across it, a foot board in front, and the pole.
  bed.push(
    block([w * 2 + 0.1, 0.06, 0.4], [0, T.bench - 0.03, T.ahead - 0.05]),
    block([w * 2, 0.05, 0.42], [0, T.bench - 0.44, l + 0.12], [-0.25, 0, 0]),
  );
  const frame = [
    block([w * 1.6, 0.12, 0.14], [0, floor - 0.12, 0]),
    block([0.11, 0.1, T.pole + 0.5], [0, floor - 0.11, T.pole / 2 - 0.2]),
    post(0.09, T.wide + 0.12, [0, T.wheel, 0], [0, 0, Math.PI / 2]),
  ];
  // The shafts about the hitch, either side of the horse.
  const shafts = [
    block([1.12, 0.08, 0.09], [0, floor + 0.02, 0]),
    ...[-1, 1].map((s) =>
      block([0.07, 0.08, 1.95], [s * 0.5, floor + 0.17, 0.92], [-0.12, 0, 0]),
    ),
  ];
  // A wheel: felloes, spokes and the nave.
  const n = 12,
    r = T.wheel,
    rim: Mesh[] = [],
    tyre: Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      chord = 2 * r * Math.sin(Math.PI / n) + 0.03;
    rim.push(
      block(
        [0.07, 0.09, chord],
        [0, Math.cos(a) * (r - 0.06), Math.sin(a) * (r - 0.06)],
        [a, 0, 0],
      ),
    );
    tyre.push(
      block(
        [0.075, 0.02, chord + 0.005],
        [0, Math.cos(a) * (r - 0.01), Math.sin(a) * (r - 0.01)],
        [a, 0, 0],
      ),
    );
    if (i % 2 === 0)
      rim.push(
        block(
          [0.045, r - 0.1, 0.05],
          [0, (Math.cos(a) * r) / 2, (Math.sin(a) * r) / 2],
          [a, 0, 0],
        ),
      );
  }
  rim.push(post(0.17, 0.2, [0, 0, 0], [0, 0, Math.PI / 2]));
  // What the carts of the road carry.
  const load = [
    block([0.55, 0.45, 0.5], [-0.24, floor + 0.25, -0.62], [0, 0.12, 0]),
    block([0.48, 0.4, 0.45], [0.28, floor + 0.23, -0.55], [0, -0.2, 0]),
    block([0.45, 0.38, 0.42], [0.05, floor + 0.23, -0.02], [0, 0.35, 0]),
  ];
  const parts = {
    bed: merge("cart bed", bed, oak),
    frame: merge("cart frame", frame, dark),
    shafts: merge("cart shafts", shafts, dark),
    rim: merge("cart wheel", rim, dark),
    tyre: merge("cart tyre", tyre, iron),
    load: merge("cart load", load, "#a8814e"),
  };
  for (const m of Object.values(parts)) m.setEnabled(false);
  yards();
  function yards() {
    const wood: Mesh[] = [],
      hay: Mesh[] = [],
      water: Mesh[] = [];
    for (const s of stations) {
      const at = (along: number, up: number, out: number): Size => [
        s.x + Math.sin(s.yaw) * along + Math.cos(s.yaw) * out,
        s.y + up,
        s.z + Math.cos(s.yaw) * along - Math.sin(s.yaw) * out,
      ];
      const turn: Size = [0, s.yaw, 0];
      for (const a of [-5.8, -3.45, -1.35, 1.1])
        wood.push(block([0.14, 1.4, 0.14], at(a, 0.6, 0), turn));
      wood.push(block([0.1, 0.12, 7.1], at(-2.35, 1.12, 0), turn));
      // A trough at the foot of the rail, with water in it.
      for (const o of [-0.62, -0.18])
        wood.push(block([0.06, 0.42, 1.9], at(-2.4, 0.21, o), turn));
      for (const a of [-3.35, -1.45])
        wood.push(block([0.44, 0.42, 0.06], at(a, 0.21, -0.4), turn));
      water.push(block([0.4, 0.02, 1.84], at(-2.4, 0.34, -0.4), turn));
      for (const [a, o, y, k] of [
        [-5.1, -0.95, 0.25, 0.1],
        [-4.2, -1.1, 0.25, -0.2],
        [-4.7, -1, 0.74, 0.35],
        [0.4, -0.9, 0.25, 0.2],
      ])
        hay.push(block([0.62, 0.5, 0.95], at(a, y, o), [0, s.yaw + k, 0]));
      // A sign on a post where the yard meets the road.
      wood.push(
        block([0.13, 2.6, 0.13], at(2.6, 1.2, -0.2), turn),
        block([0.05, 0.42, 1.25], at(2.6, 2.15, -0.12), turn),
      );
    }
    for (const [parts, colour] of [
      [wood, oak],
      [hay, "#c2a04e"],
      [water, "#4a6a74"],
    ] as const) {
      const m = merge("horse yards", parts, colour);
      m.freezeWorldMatrix();
      cast(m);
    }
  }
  function made(h: Horse) {
    const root = new TransformNode("cart", scene),
      front = new TransformNode("cart shafts", scene),
      all: InstancedMesh[] = [];
    const place = (m: Mesh, parent: TransformNode) => {
      const i = m.createInstance(m.name);
      i.parent = parent;
      i.isPickable = false;
      cast(i);
      all.push(i);
      return i;
    };
    place(parts.bed, root);
    place(parts.frame, root);
    place(parts.shafts, front);
    if (h.trek) place(parts.load, root);
    const wheels = [-1, 1].map((s) => {
      const node = new TransformNode("cart wheel", scene);
      node.parent = root;
      node.position.set((s * T.wide) / 2 - s * 0.02, T.wheel, 0);
      place(parts.rim, node);
      place(parts.tyre, node);
      return node;
    });
    return {
      update(near: boolean) {
        const c = h.cart!;
        root.setEnabled(near);
        front.setEnabled(near);
        if (!near) return;
        root.position.set(c.pos.x, c.pos.y, c.pos.z);
        root.rotation.set(c.pitch, c.yaw, 0);
        for (const w of wheels) w.rotation.x = (c.rolled / T.wheel) % 6.28319;
        front.position.set(
          h.pos.x - Math.sin(h.yaw) * T.hitch,
          h.pos.y,
          h.pos.z - Math.cos(h.yaw) * T.hitch,
        );
        front.rotation.y = h.yaw;
      },
      dispose() {
        for (const i of all) i.dispose();
        for (const w of wheels) w.dispose();
        root.dispose();
        front.dispose();
      },
    };
  }
  let current: Horses | undefined;
  const carts = new Map<Horse, ReturnType<typeof made>>();
  return (horses: Horses | undefined, eye: { x: number; z: number }) => {
    if (horses !== current) {
      for (const c of carts.values()) c.dispose();
      carts.clear();
      current = horses;
    }
    for (const h of horses?.list ?? []) {
      if (!h.cart) continue;
      const near =
        Math.hypot(h.cart.pos.x - eye.x, h.cart.pos.z - eye.z) < cartReach &&
        sight.shows(h.cart.pos, 2.4, 4.5);
      let c = carts.get(h);
      if (!c) {
        if (!near) continue;
        carts.set(h, (c = made(h)));
      }
      c.update(near);
    }
  };
}
