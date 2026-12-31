import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BYTE,
  Builder,
  FLOAT,
  read,
  UBYTE,
  UINT,
  USHORT,
  values,
} from "./glb.ts";

// Skin where an imported outfit leaves the body bare. Quaternius's outfits
// are made to be worn over his whole base body, but only its head is
// imported (tools/asset-pipeline/characters.ts), so a sleeve that stops at
// the elbow showed nothing below it, and a fingerless glove had no
// fingertips. This lays the missing skin into a finished character file:
//   - bare forearms: a tapered arm from inside the cuff to the wrist, and a
//     whole hand,
//   - fingertips: the last two joints of each finger and the thumb.
// The hands are the female peasant's, whose gloves have whole fingers,
// carried from her finger bones to the figure's own and scaled to its hand,
// so they bend and grip as every other hand does.
//   npm run assets:skin
// lays it into the committed files; the import does the same for new ones.
type V3 = [number, number, number];
type Doc = ReturnType<typeof read>;
type Vertex = { at: V3; normal: V3; joints: number[]; weights: number[] };
export type Bare = "forearms" | "fingertips";
// Which characters need what.
export const bare: { [name: string]: Bare } = {
  peasant: "forearms",
  ranger: "fingertips",
  rangerf: "fingertips",
};
export const handsFrom = "peasantf";
// Half the arm's breadth (across the palm, thumb to little finger) and half
// its depth, metres on a 1.8 m man, at shares of the way from the elbow to
// the wrist: fullest a quarter of the way down, flat and narrow at the wrist.
// (Anthropometry: forearm girth 27 to 30 cm at its fullest, wrist 17 cm.)
const profile: [t: number, breadth: number, depth: number][] = [
  [-0.04, 0.042, 0.042],
  [0.08, 0.046, 0.044],
  [0.24, 0.0475, 0.0435],
  [0.42, 0.044, 0.039],
  [0.6, 0.0385, 0.0335],
  [0.78, 0.0335, 0.0275],
  [0.92, 0.031, 0.0235],
  [1.02, 0.0305, 0.0225],
];
const around = 16;
// A patch of plain skin on the base body's texture, as its texture
// coordinates: the smooth of the thigh. Metres of skin a whole sheet covers.
const patch = { u: 0.7, v: 0.72, metres: 2.2 };

const point = (m: number[], v: V3): V3 => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
];
const turned = (m: number[], v: V3): V3 => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
];
// Back through a rigid transform: its turn transposed.
const back = (m: number[], v: V3): V3 => {
  const p: V3 = [v[0] - m[12], v[1] - m[13], v[2] - m[14]];
  return unturned(m, p);
};
const unturned = (m: number[], v: V3): V3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[4] * v[0] + m[5] * v[1] + m[6] * v[2],
  m[8] * v[0] + m[9] * v[1] + m[10] * v[2],
];
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
type Prim = {
  attributes: { [name: string]: number };
  indices: number;
  material: number;
  extras?: { group?: string };
};
const primsOf = (d: Doc) =>
  (d.json.meshes as { primitives: Prim[] }[])[0].primitives;
const materialsOf = (d: Doc) => d.json.materials as { name: string }[];
function bones(d: Doc) {
  const skin = d.json.skins![0] as {
      joints: number[];
      inverseBindMatrices: number;
    },
    nodes = d.json.nodes as { name: string; translation: V3 }[],
    names = skin.joints.map((j) => nodes[j].name),
    flat = values(d, skin.inverseBindMatrices);
  return {
    names,
    id: (n: string) => {
      const i = names.indexOf(n);
      if (i < 0) throw Error("No bone " + n);
      return i;
    },
    // Bind pose to each bone's own frame, as glTF stores them.
    inverse: names.map((_, i) => flat.slice(i * 16, i * 16 + 16)),
    offset: skin.joints.map((j) => nodes[j].translation),
  };
}
type Bones = ReturnType<typeof bones>;
const fingers = /(Thumb|Index|Middle|Ring|Pinky)([123])$/;
// The palm's length, wrist to the middle finger's knuckle, for the scale.
const palm = (b: Bones) => Math.hypot(...b.offset[b.id("LeftMiddle1")]);

// The donor's hand, or only its fingertips, moved onto the figure's bones.
function hand(donor: Doc, to: Bones, side: string, what: Bare) {
  const from = bones(donor),
    k = palm(to) / palm(from),
    p = primsOf(donor)[0],
    at = values(donor, p.attributes.POSITION),
    normal = values(donor, p.attributes.NORMAL),
    joints = values(donor, p.attributes.JOINTS_0),
    weights = values(donor, p.attributes.WEIGHTS_0),
    index = values(donor, p.indices);
  const main = (v: number) => {
    let b = 0,
      most = -1;
    for (let i = 0; i < 4; i++)
      if (weights[v * 4 + i] > most) {
        most = weights[v * 4 + i];
        b = joints[v * 4 + i];
      }
    return from.names[b];
  };
  const wanted = (name: string) => {
    if (!name.startsWith(side)) return false;
    const f = fingers.exec(name);
    // A fingerless glove covers the first joint of each finger.
    if (what === "fingertips") return !!f && +f[2] >= 2;
    return !!f || name === side + "Hand";
  };
  const vertices: Vertex[] = [],
    indices: number[] = [],
    moved = new Map<number, number>();
  const use = (v: number) => {
    let i = moved.get(v);
    if (i !== undefined) return i;
    const p0: V3 = [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]],
      n0: V3 = [normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]],
      a: V3 = [0, 0, 0],
      n: V3 = [0, 0, 0],
      j: number[] = [],
      w: number[] = [];
    for (let c = 0; c < 4; c++) {
      const share = weights[v * 4 + c],
        b = joints[v * 4 + c];
      j.push(share ? to.id(from.names[b]) : 0);
      w.push(share);
      if (!share) continue;
      // In the bone's own frame, scaled to this hand, and out again.
      const local = point(from.inverse[b], p0).map((x) => x * k) as V3,
        m = to.inverse[to.id(from.names[b])],
        q = back(m, local),
        r = unturned(m, turned(from.inverse[b], n0));
      for (let i2 = 0; i2 < 3; i2++) {
        a[i2] += q[i2] * share;
        n[i2] += r[i2] * share;
      }
    }
    i = vertices.push({ at: a, normal: unit(n), joints: j, weights: w }) - 1;
    moved.set(v, i);
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    if (tri.every((v) => wanted(main(v)))) indices.push(...tri.map(use));
  }
  return { vertices, indices };
}
// The forearm, from inside the cuff to just inside the hand, its wrist the
// size of the hand's own.
function forearm(to: Bones, side: string, of: Vertex[], height: number) {
  const lower = to.id(side + "LowerArm"),
    upper = to.id(side + "UpperArm"),
    wrist = to.id(side + "Hand"),
    length = Math.hypot(...to.offset[wrist]),
    m = to.inverse[lower],
    k = height / 1.8;
  // The hand's breadth and depth just past the wrist.
  const near = of
    .map((v) => point(to.inverse[wrist], v.at))
    .filter((p) => p[1] > -0.018 * k && p[1] < 0.01 * k);
  const span = (axis: 0 | 2) => {
    const s = near.map((p) => p[axis]);
    return [Math.min(...s), Math.max(...s)];
  };
  const [x0, x1] = span(0),
    [z0, z1] = span(2),
    last = profile[profile.length - 1];
  const vertices: Vertex[] = [],
    indices: number[] = [];
  profile.forEach(([t, breadth, depth]) => {
    // Eased from the arm's own size into the hand's at the wrist.
    const u = Math.min(1, Math.max(0, (t - 0.6) / 0.4)),
      ease = near.length ? u * u * (3 - 2 * u) : 0,
      rz = breadth * k + (((z1 - z0) / 2) * 0.97 - last[1] * k) * ease,
      rx = depth * k + (((x1 - x0) / 2) * 0.97 - last[2] * k) * ease,
      cx = ((x0 + x1) / 2 || 0) * ease,
      cz = ((z0 + z1) / 2 || 0) * ease;
    for (let i = 0; i < around; i++) {
      const a = (i / around) * 2 * Math.PI,
        local: V3 = [cx + rx * Math.sin(a), -t * length, cz + rz * Math.cos(a)],
        // Carried by the upper arm where it goes up into the sleeve, and by
        // the hand at the wrist.
        up = Math.min(0.5, Math.max(0, (0.1 - t) * 3)),
        down = Math.min(0.5, Math.max(0, (t - 0.9) * 4));
      vertices.push({
        at: back(m, local),
        normal: [0, 0, 0],
        joints: [lower, up ? upper : down ? wrist : 0, 0, 0],
        weights: [1 - up - down, up || down, 0, 0],
      });
    }
  });
  for (let r = 0; r + 1 < profile.length; r++)
    for (let i = 0; i < around; i++) {
      const a = r * around + i,
        b = r * around + ((i + 1) % around);
      indices.push(a, a + around, b, b, a + around, b + around);
    }
  // Out from the arm's middle, whichever way round the triangles came.
  const middle = (r: number) => {
    const c: V3 = [0, 0, 0];
    for (let i = 0; i < around; i++)
      vertices[r * around + i].at.forEach((x, n) => (c[n] += x / around));
    return c;
  };
  const middles = profile.map((_, r) => middle(r));
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = indices.slice(t, t + 3).map((i) => vertices[i]),
      face = cross(sub(b.at, a.at), sub(c.at, a.at)),
      out = sub(a.at, middles[Math.floor(indices[t] / around)]);
    if (face[0] * out[0] + face[1] * out[1] + face[2] * out[2] < 0)
      [indices[t + 1], indices[t + 2]] = [indices[t + 2], indices[t + 1]];
    for (const v of [a, b, c]) face.forEach((x, n) => (v.normal[n] += x));
  }
  for (const v of vertices) v.normal = unit(v.normal);
  return { vertices, indices };
}
// Lays the skin a figure is missing into its file, or gives the file back
// as it is when that was done before.
export function laySkin(file: Uint8Array, donor: Uint8Array, what: Bare) {
  const doc = read(file),
    extras = doc.json.extras as { height: number; skin?: string };
  if (extras.skin) return file;
  const to = bones(doc),
    hands = read(donor);
  const added: { vertices: Vertex[]; indices: number[] }[] = [];
  for (const side of ["Left", "Right"]) {
    const h = hand(hands, to, side, what);
    if (what === "forearms")
      added.push(forearm(to, side, h.vertices, extras.height));
    added.push(h);
  }
  const skinned = primsOf(doc).findIndex((p) =>
    materialsOf(doc)[p.material].name.endsWith("Skin"),
  );
  if (skinned < 0) throw Error("No skin on this figure to match");
  // The file again, accessor by accessor, with the skin's own longer.
  const b = new Builder(),
    old = doc.json.accessors as {
      componentType: number;
      type: string;
      bufferView: number;
      normalized?: boolean;
    }[],
    views = doc.json.bufferViews as { target?: number }[],
    lists = old.map((_, i) => values(doc, i)),
    p = primsOf(doc)[skinned],
    base = lists[p.attributes.POSITION].length / 3;
  let start = base;
  for (const { vertices, indices } of added) {
    for (const i of indices) lists[p.indices].push(i + start);
    start += vertices.length;
    for (const v of vertices) {
      lists[p.attributes.POSITION].push(...v.at);
      lists[p.attributes.NORMAL].push(...v.normal);
      // Laid flat on the plain patch, along the arm and round it.
      lists[p.attributes.TEXCOORD_0].push(
        patch.u + (((v.at[0] + 5) % 0.12) - 0.06) / patch.metres,
        patch.v + (v.at[2] + v.at[1] - 1.4) / patch.metres,
      );
      lists[p.attributes.JOINTS_0].push(...v.joints);
      const w = v.weights.map((x) => Math.round(x * 255));
      w[0] += 255 - w.reduce((s, x) => s + x, 0);
      lists[p.attributes.WEIGHTS_0].push(...w.map((x) => x / 255));
    }
  }
  // Every triangle has to start at a corner whose normal agrees with it.
  const index = lists[p.indices],
    at = lists[p.attributes.POSITION],
    normal = lists[p.attributes.NORMAL],
    kept: number[] = [];
  const corner = (l: number[], i: number) =>
    [l[i * 3], l[i * 3 + 1], l[i * 3 + 2]] as V3;
  for (let t = 0; t < index.length; t += 3) {
    let tri = [index[t], index[t + 1], index[t + 2]];
    if (Math.min(...tri) >= base) {
      const face = cross(
          sub(corner(at, tri[1]), corner(at, tri[0])),
          sub(corner(at, tri[2]), corner(at, tri[0])),
        ),
        first = tri.findIndex((i) => {
          const n = corner(normal, i);
          return face[0] * n[0] + face[1] * n[1] + face[2] * n[2] > 1e-12;
        });
      if (first < 0) continue;
      tri = [...tri.slice(first), ...tri.slice(0, first)];
    }
    kept.push(...tri);
  }
  lists[p.indices] = kept;
  const wide = lists[p.attributes.POSITION].length / 3 > 65535;
  old.forEach((a, i) => {
    const kind =
      a.componentType === USHORT && i === p.indices && wide
        ? UINT
        : ([FLOAT, UINT, USHORT, UBYTE, BYTE].find(
            (c) => c === a.componentType,
          ) ?? FLOAT);
    b.accessor(
      lists[i],
      a.type as Parameters<Builder["accessor"]>[1],
      kind,
      views[a.bufferView].target,
      a.normalized,
    );
  });
  Object.assign(b.json, {
    ...doc.json,
    accessors: b.json.accessors,
    bufferViews: b.json.bufferViews,
    buffers: b.json.buffers,
    extras: { ...extras, skin: what },
  });
  return b.finish();
}
function main() {
  const folder = resolve(import.meta.dirname, "../../assets/models/characters"),
    load = (n: string) =>
      new Uint8Array(readFileSync(resolve(folder, n + ".glb")));
  const donor = load(handsFrom);
  for (const [name, what] of Object.entries(bare)) {
    const before = load(name),
      after = laySkin(before, donor, what);
    if (after === before) {
      console.log(name + ": already has its " + what);
      continue;
    }
    writeFileSync(resolve(folder, name + ".glb"), after);
    console.log(name + ": " + what + ", " + after.length + " bytes");
  }
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)
  main();
