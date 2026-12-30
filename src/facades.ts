import {
  bounds,
  doorAt,
  doorwayU,
  faces,
  gripAbove,
  gripBelow,
  gripRelief,
  hash,
  open,
  relief,
  type Face,
} from "./architecture";
import { holds } from "./holds";
import type { Box } from "./world";

// House fronts built from Quaternius's Medieval Village MegaKit (CC0):
// stone or plastered ground storeys with doors and windows, plaster and
// timber-framed storeys above with glazed windows and shutters, and oak
// posts on the corners. The kit is imported offline by
// tools/asset-pipeline/village.ts into assets/models/village/kit.glb.
//
// Every module is laid in whole bays along a face, stretched a little to
// fit it, and scaled from its 3.12 m to the storey height between ledges.
// Its outer face stands just proud of the box; the rest of its thickness
// is squeezed into the wall. The kit's mouldings stand up to 0.6 m proud,
// so depth beyond the wall face is compressed to the limits the climbing
// needs (src/architecture.ts): a hand's thickness on any face, and flat in
// the grip band at every ledge, easing in and out over a few centimetres.
// Geometry is cut at the band edges first, so every triangle lies wholly
// on one side and the limit holds across it, not only at its corners.
// Where a module would run into a neighbouring solid it is cut away there.
// Drawn only: nothing here collides, holds or blocks.

export const kitSets = ["plaster", "wood", "stone", "glass"] as const;
export type KitSet = (typeof kitSets)[number];
export type KitPart = {
  set: KitSet;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
};
export type Kit = Map<string, KitPart[]>;
export type Layer = KitSet | `detail ${KitSet}`;

// The module grid of the kit.
export const bay = 2,
  module = 3.12;
// The outer face of a module stands this far proud of the box, so the two
// never fight for the same depth.
export const seat = 0.015;
// How deep into the wall the back of a module is pressed, of its 0.31 m.
const inner = 0.35;
// A margin inside every limit, and the depth up to which nothing is
// compressed.
const margin = 0.004,
  knee = 0.05;

// Reads the kit's binary glTF. Files are right-handed glTF, the game's
// space is left-handed with X mirrored: mirroring turns the file's
// counter-clockwise front faces clockwise, which is the front in Babylon's
// left-handed space, so the winding stays as stored.
export function parseKit(file: ArrayBuffer | Uint8Array): Kit {
  const bytes = file instanceof Uint8Array ? file : new Uint8Array(file),
    view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw Error("Not a GLB file");
  const length = view.getUint32(12, true),
    json = JSON.parse(
      new TextDecoder().decode(bytes.subarray(20, 20 + length)),
    ) as {
      nodes: { name: string; mesh?: number }[];
      meshes: {
        primitives: {
          attributes: { [k: string]: number };
          indices: number;
          material: number;
        }[];
      }[];
      materials: { extras: { set: KitSet } }[];
      accessors: {
        bufferView: number;
        byteOffset?: number;
        componentType: number;
        count: number;
        type: string;
      }[];
      bufferViews: { byteOffset?: number; byteStride?: number }[];
    };
  const bin = 20 + length + 8;
  const width: { [t: string]: number } = { SCALAR: 1, VEC2: 2, VEC3: 3 };
  const read = (i: number) => {
    const a = json.accessors[i],
      v = json.bufferViews[a.bufferView],
      n = width[a.type],
      size = a.componentType === 5123 ? 2 : 4,
      stride = v.byteStride ?? n * size,
      at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      out = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        const o = at + k * stride + c * size;
        out[k * n + c] =
          a.componentType === 5126
            ? view.getFloat32(o, true)
            : a.componentType === 5125
              ? view.getUint32(o, true)
              : view.getUint16(o, true);
      }
    return out;
  };
  const kit: Kit = new Map();
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    kit.set(
      node.name,
      json.meshes[node.mesh].primitives.map((p) => {
        const positions = new Float32Array(read(p.attributes.POSITION)),
          normals = new Float32Array(read(p.attributes.NORMAL)),
          indices = new Uint32Array(read(p.indices));
        for (let i = 0; i < positions.length; i += 3) {
          positions[i] = -positions[i];
          normals[i] = -normals[i];
        }
        return {
          set: json.materials[p.material].extras.set,
          positions,
          normals,
          uvs: new Float32Array(read(p.attributes.TEXCOORD_0)),
          indices,
        };
      }),
    );
  }
  return kit;
}

// Growing geometry: positions, normals, texture coordinates and indices,
// with vertex colours on the plaster.
export type Geo = {
  p: number[];
  n: number[];
  t: number[];
  i: number[];
  c?: number[];
};
const geo = (): Geo => ({ p: [], n: [], t: [], i: [] });
// Drops vertices no triangle uses.
function compact(g: Geo) {
  const map = new Map<number, number>(),
    out = geo();
  for (const v of g.i) {
    if (map.has(v)) continue;
    map.set(v, out.p.length / 3);
    out.p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]);
    out.n.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]);
    out.t.push(g.t[v * 2], g.t[v * 2 + 1]);
  }
  g.i = g.i.map((v) => map.get(v)!);
  g.p = out.p;
  g.n = out.n;
  g.t = out.t;
}

// Cuts every triangle that crosses the plane where coordinate `axis` is
// `value`, so that none spans it, except those `keep` passes over. Winding
// is kept.
function slice(
  g: Geo,
  axis: number,
  value: number,
  keep: (a: number, b: number, c: number) => boolean = () => false,
) {
  const side = (v: number) => {
    const d = g.p[v * 3 + axis] - value;
    return d > 1e-9 ? 1 : d < -1e-9 ? -1 : 0;
  };
  let crossing = false;
  for (let k = 0; k < g.i.length && !crossing; k += 3) {
    const s = [side(g.i[k]), side(g.i[k + 1]), side(g.i[k + 2])];
    crossing =
      s.includes(1) && s.includes(-1) && !keep(g.i[k], g.i[k + 1], g.i[k + 2]);
  }
  if (!crossing) return;
  const made = new Map<number, number>(),
    count = g.p.length / 3;
  const between = (a: number, b: number) => {
    const key = Math.min(a, b) * count + Math.max(a, b);
    let v = made.get(key);
    if (v !== undefined) return v;
    const da = g.p[a * 3 + axis] - value,
      db = g.p[b * 3 + axis] - value,
      f = da / (da - db);
    v = g.p.length / 3;
    for (let c = 0; c < 3; c++)
      g.p.push(g.p[a * 3 + c] + (g.p[b * 3 + c] - g.p[a * 3 + c]) * f);
    g.p[v * 3 + axis] = value;
    const n = [0, 1, 2].map(
      (c) => g.n[a * 3 + c] + (g.n[b * 3 + c] - g.n[a * 3 + c]) * f,
    );
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    g.n.push(n[0] / l, n[1] / l, n[2] / l);
    for (let c = 0; c < 2; c++)
      g.t.push(g.t[a * 2 + c] + (g.t[b * 2 + c] - g.t[a * 2 + c]) * f);
    if (g.c)
      for (let c = 0; c < 4; c++)
        g.c.push(g.c[a * 4 + c] + (g.c[b * 4 + c] - g.c[a * 4 + c]) * f);
    made.set(key, v);
    return v;
  };
  const out: number[] = [];
  for (let k = 0; k < g.i.length; k += 3) {
    const t = [g.i[k], g.i[k + 1], g.i[k + 2]],
      s = t.map(side);
    if (!(s.includes(1) && s.includes(-1)) || keep(t[0], t[1], t[2])) {
      out.push(...t);
      continue;
    }
    const zero = s.indexOf(0);
    if (zero >= 0) {
      const [z, a, b] = [0, 1, 2].map((j) => t[(zero + j) % 3]),
        m = between(a, b);
      out.push(z, a, m, z, m, b);
      continue;
    }
    // The corner alone on its side comes first.
    const lone = s[0] === s[1] ? 2 : s[0] === s[2] ? 1 : 0;
    const [l, a, b] = [0, 1, 2].map((j) => t[(lone + j) % 3]),
      m1 = between(l, a),
      m2 = between(l, b);
    out.push(l, m1, m2, m1, a, b, m1, b, m2);
  }
  g.i = out;
}

// The proud limit at height y within a storey: the grip relief inside
// each band, edges included, and the full relief elsewhere. Geometry is cut
// at the band edges, so a triangle that leaves a band rises from the grip
// limit at the edge to the full one at its far corners, and stays under
// both all the way.
function limit(y: number, bands: [number, number][]) {
  for (const [lo, hi] of bands)
    if (y >= lo - 1e-9 && y <= hi + 1e-9) return gripRelief - margin;
  return relief - margin;
}
// Compresses a depth beyond the wall face, p, into the limit: unchanged up
// to a knee, then evenly so that the deepest point of the group, deepest,
// lands on the limit. Returns the depth and the slope applied.
function squeeze(p: number, room: number, deepest: number): [number, number] {
  if (p <= 0 || deepest <= room) return [p, 1];
  const a = Math.min(knee, room * 0.6);
  if (p <= a) return [p, 1];
  const k = (room - a) / (deepest - a);
  return [a + (p - a) * k, k];
}

// How a module stands: a wall section, something set into or onto it
// (windows, shutters, doors), or a corner post.
type Kind = "wall" | "piece" | "post";
type Proto = { parts: { set: KitSet; g: Geo }[]; min: number[]; max: number[] };
// A module prepared for one storey height: scaled to it, cut at the grip
// band edges and compressed in depth. Its x is left at the kit's size; the
// placement stretches it along the face. Local z is the depth proud of the
// box face (x too, for a corner post).
export class Facades {
  readonly kit: Kit;
  private protos = new Map<string, Proto>();
  // The deepest proud point of all pieces, so that windows, shutters and
  // doors keep their order in depth when compressed together.
  private pieceDepth: number;
  private centres = new Map<string, number>();
  constructor(kit: Kit) {
    this.kit = kit;
    let deepest = 0;
    for (const [name, parts] of kit) {
      let x0 = Infinity,
        x1 = -Infinity;
      for (const p of parts)
        for (let i = 0; i < p.positions.length; i += 3) {
          if (!/^Wall_|^Corner_/.test(name))
            deepest = Math.max(deepest, p.positions[i + 2] + seat);
          x0 = Math.min(x0, p.positions[i]);
          x1 = Math.max(x1, p.positions[i]);
        }
      this.centres.set(name, (x0 + x1) / 2);
    }
    this.pieceDepth = deepest;
  }
  private proto(name: string, kind: Kind, gap: number, bottom: boolean) {
    const key = name + "|" + gap.toFixed(6) + "|" + bottom;
    let p = this.protos.get(key);
    if (p) return p;
    const parts = this.kit.get(name);
    if (!parts) throw Error("Missing kit module " + name);
    const sy = gap / module,
      bands: [number, number][] = [[gap - gripBelow, gap + gripAbove]];
    if (bottom) bands.push([-gripBelow, gripAbove]);
    // Doors stand centred in their opening.
    const shift = name.startsWith("Door_") ? -this.centres.get(name)! : 0;
    const proto: Proto = {
      parts: [],
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    };
    let deepest = kind === "piece" ? this.pieceDepth : 0;
    if (kind !== "piece")
      for (const part of parts)
        for (let i = 0; i < part.positions.length; i += 3)
          deepest = Math.max(
            deepest,
            part.positions[i + 2] + (kind === "wall" ? seat : 0),
            kind === "post" ? part.positions[i] : 0,
          );
    for (const source of parts) {
      const part = source.set === "glass" ? pane(source) : source;
      const g = geo();
      for (let v = 0; v < part.positions.length / 3; v++) {
        const z = part.positions[v * 3 + 2];
        g.p.push(
          part.positions[v * 3] + shift,
          Math.min(module, Math.max(0, part.positions[v * 3 + 1])) * sy,
          kind === "post" ? z : z < 0 ? z * inner : z,
        );
        g.n.push(
          part.normals[v * 3],
          part.normals[v * 3 + 1] / sy,
          part.normals[v * 3 + 2] / (kind !== "post" && z < 0 ? inner : 1),
        );
        g.t.push(part.uvs[v * 2], part.uvs[v * 2 + 1]);
      }
      g.i = Array.from(part.indices);
      // How far a corner stands proud of the box before compression.
      const proud = (v: number) =>
        Math.max(
          g.p[v * 3 + 2] + (kind === "post" ? 0 : seat),
          kind === "post" ? g.p[v * 3] : -Infinity,
        );
      // Triangles already flat enough for the grip band need no cut.
      const flat = (a: number, b: number, c: number) =>
        Math.max(proud(a), proud(b), proud(c)) <= gripRelief - margin;
      for (const [lo, hi] of bands)
        for (const y of [lo, hi])
          if (y > 1e-6 && y < gap - 1e-6) slice(g, 1, y, flat);
      // What lies behind the box face is hidden by it.
      const shown: number[] = [];
      for (let k = 0; k < g.i.length; k += 3)
        if (
          Math.max(proud(g.i[k]), proud(g.i[k + 1]), proud(g.i[k + 2])) > 1e-4
        )
          shown.push(g.i[k], g.i[k + 1], g.i[k + 2]);
      g.i = shown;
      compact(g);
      for (let v = 0; v < g.p.length / 3; v++) {
        const room = limit(g.p[v * 3 + 1], bands);
        const [z, kz] = squeeze(
          g.p[v * 3 + 2] + (kind === "wall" || kind === "piece" ? seat : 0),
          room,
          deepest,
        );
        g.p[v * 3 + 2] = z;
        g.n[v * 3 + 2] /= kz;
        if (kind === "post") {
          const [x, kx] = squeeze(g.p[v * 3], room, deepest);
          g.p[v * 3] = x;
          g.n[v * 3] /= kx;
        }
        const n = g.n.slice(v * 3, v * 3 + 3),
          l = Math.hypot(n[0], n[1], n[2]) || 1;
        for (let c = 0; c < 3; c++) {
          g.n[v * 3 + c] = n[c] / l;
          proto.min[c] = Math.min(proto.min[c], g.p[v * 3 + c]);
          proto.max[c] = Math.max(proto.max[c], g.p[v * 3 + c]);
        }
      }
      proto.parts.push({ set: part.set, g });
    }
    this.protos.set(key, proto);
    return proto;
  }

  // Every module on one house, in world space, by texture set. Walls and
  // posts go under the set's name; the windows' frames, shutters and doors,
  // which a renderer may leave out at a distance, under "detail" and the
  // set (the glazing stays with the walls).
  // `only` builds just the walls or just the detail.
  house(b: Box, near: Box[], only?: "walls" | "detail") {
    const out = new Map<Layer, Geo>(),
      stats = { modules: 0, doors: 0, windows: 0, shutters: 0, cut: 0 };
    const levels = [b.y - b.h / 2, ...holds(b)],
      storeys = levels.length - 1,
      others = near
        .filter((o) => o !== b)
        .map((o) => {
          const q = bounds(o),
            e = 0.004;
          return [q.x0 - e, q.y0 - e, q.z0 - e, q.x1 + e, q.y1 + e, q.z1 + e];
        });
    const { stone, round, lower, upper, timber } = character(b),
      tint = limewash(b.colour, 0.9 + 0.1 * hash(b, 207));
    const door = doorAt(b, near);
    // Lays one module: the bay's centre on the face, its outward normal and
    // its stretch along the face.
    const lay = (
      name: string,
      kind: Kind,
      s: number,
      at: [number, number, number],
      normal: [number, number],
      along: [number, number],
      stretch: number,
      swap?: Map<KitSet, KitSet>,
    ) => {
      const gap = levels[s + 1] - levels[s],
        proto = this.proto(name, kind, gap, s > 0),
        [nx, nz] = normal,
        [ux, uz] = along;
      // Turning by a quarter keeps handedness; a corner post's frame may be
      // mirrored, and then its triangles turn over.
      const flip = ux * nz - uz * nx < 0;
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const x = (k & 1 ? proto.max[0] : proto.min[0]) * stretch,
          y = k & 2 ? proto.max[1] : proto.min[1],
          z = k & 4 ? proto.max[2] : proto.min[2];
        return [at[0] + x * ux + z * nx, at[1] + y, at[2] + x * uz + z * nz];
      });
      const box = [0, 1, 2].flatMap((c) => [
        Math.min(...corners.map((p) => p[c])),
        Math.max(...corners.map((p) => p[c])),
      ]);
      const clashes = others.filter(
        (o) =>
          box[0] < o[3] &&
          box[1] > o[0] &&
          box[2] < o[4] &&
          box[3] > o[1] &&
          box[4] < o[5] &&
          box[5] > o[2],
      );
      if (clashes.length) stats.cut++;
      stats.modules++;
      for (const { set: own, g: from } of proto.parts) {
        const set = swap?.get(own) ?? own,
          layer: Layer =
            kind === "piece" && set !== "glass" ? `detail ${set}` : set;
        if (only && (only === "detail") !== layer.startsWith("detail"))
          continue;
        let to = out.get(layer);
        if (!to) out.set(layer, (to = geo()));
        // Straight into the house's geometry, unless it has to be cut.
        const g = clashes.length ? geo() : to,
          base = g.p.length / 3,
          count = from.p.length / 3;
        if (set === "plaster") g.c ??= [];
        for (let v = 0; v < count; v++) {
          const x = from.p[v * 3] * stretch,
            y = from.p[v * 3 + 1],
            z = from.p[v * 3 + 2];
          g.p.push(at[0] + x * ux + z * nx, at[1] + y, at[2] + x * uz + z * nz);
          const mx = from.n[v * 3] / stretch,
            my = from.n[v * 3 + 1],
            mz = from.n[v * 3 + 2],
            wx = mx * ux + mz * nx,
            wz = mx * uz + mz * nz,
            l = Math.sqrt(wx * wx + my * my + wz * wz) || 1;
          g.n.push(wx / l, my / l, wz / l);
          g.t.push(from.t[v * 2], from.t[v * 2 + 1]);
          if (g.c) g.c.push(tint[0], tint[1], tint[2], 1);
        }
        for (let k = 0; k < from.i.length; k += 3)
          if (flip)
            g.i.push(
              from.i[k] + base,
              from.i[k + 2] + base,
              from.i[k + 1] + base,
            );
          else
            g.i.push(
              from.i[k] + base,
              from.i[k + 1] + base,
              from.i[k + 2] + base,
            );
        if (g === to) continue;
        for (const o of clashes) carve(g, o);
        if (g.i.length) append(to, g);
      }
    };
    for (const [k, f] of faces(b).entries()) {
      const count = bayCount(f.length),
        stretch = f.length / (count * bay),
        normal: [number, number] = f.axis === "x" ? [f.sign, 0] : [0, f.sign],
        along: [number, number] = [normal[1], -normal[0]];
      // Which bay of this face takes the door, if it is the front.
      let doorBay = -1;
      if (door && door.face.axis === f.axis && door.face.sign === f.sign) {
        const i = doorBayOf(f, door.u);
        const u = -f.length / 2 + (i + 0.5) * bay * stretch;
        if (open(f, u, b, near)) doorBay = i;
      }
      const plan = faceBays(b, k, f.length, doorBay);
      for (let s = 0; s < storeys; s++) {
        const ground = s === 0;
        for (let i = 0; i < count; i++) {
          // The foot of the bay's centre line on the face.
          const u = -f.length / 2 + (i + 0.5) * bay * stretch,
            at: [number, number, number] =
              f.axis === "x"
                ? [f.plane, levels[s], f.centre + u]
                : [f.centre + u, levels[s], f.plane];
          const place = (
            name: string,
            kind: Kind,
            swap?: Map<KitSet, KitSet>,
          ) => lay(name, kind, s, at, normal, along, stretch, swap);
          const family = ground
              ? stone
                ? "UnevenBrick"
                : "Plaster"
              : "Plaster",
            // Above the ground storey the plaster walls lose their stone
            // base course.
            swap = ground ? undefined : plasterOnly;
          const fill = plan.fill[s][i];
          if (fill === "door") {
            const shape = round ? "Round" : "Flat";
            place(`Wall_${family}_Door_${shape}`, "wall");
            place(`DoorFrame_${shape}_WoodDark`, "piece");
            place(`Door_1_${shape}`, "piece");
            stats.doors++;
            continue;
          }
          if (fill !== "blank") {
            const names = openings[ground ? lower : upper];
            place(`Wall_${family}_Window_${names.wall}`, "wall", swap);
            place(names.glazing, "piece");
            stats.windows++;
            if (fill !== "window") {
              place(
                names.shutters + (fill === "open" ? "_Open" : "_Closed"),
                "piece",
              );
              stats.shutters++;
            }
            continue;
          }
          // Blank bays: stone, or plaster on a stone base course; above,
          // braced timber framing or plain plaster with a mid rail.
          if (ground)
            place(
              stone
                ? "Wall_UnevenBrick_Straight"
                : "Wall_Plaster_Straight_Base",
              "wall",
            );
          else if (timber) place("Wall_Plaster_Straight", "wall");
          else place("Wall_Plaster_Straight_Base", "wall", swap);
        }
      }
    }
    // Oak posts on the corners of the plastered storeys.
    for (const cx of [-1, 1] as const)
      for (const cz of [-1, 1] as const)
        for (let s = stone ? 1 : 0; s < storeys; s++)
          lay(
            "Corner_Exterior_Wood",
            "post",
            s,
            [b.x + (cx * b.w) / 2, levels[s], b.z + (cz * b.d) / 2],
            [0, cz],
            [cx, 0],
            1,
          );
    return { sets: out, stats };
  }
}
// A house's character, the same every load: a stone or plastered ground
// storey, round or flat openings, timber framing, how many windows are
// shuttered.
function character(b: Box) {
  const pick = <T>(list: readonly T[], k: number) =>
    list[Math.floor(hash(b, k) * list.length) % list.length];
  const round = hash(b, 202) < 0.5;
  return {
    stone: hash(b, 201) < 0.55,
    round,
    lower: (round
      ? pick(["wideRound", "thinRound"], 203)
      : "wideFlat") as Opening,
    upper: (round
      ? pick(["wideRound", "thinRound"], 204)
      : "wideFlat") as Opening,
    timber: hash(b, 205) < 0.55,
    shuttered: 0.25 + 0.6 * hash(b, 206),
  };
}
// Whole bays along a face of this length.
export const bayCount = (length: number) =>
  Math.max(1, Math.round(length / bay));
// The bay of a face a door at `u` along it falls in.
export function doorBayOf(f: Face, u: number) {
  const count = bayCount(f.length),
    stretch = f.length / (count * bay);
  return Math.min(count - 1, Math.floor((u + f.length / 2) / (bay * stretch)));
}
// What fills each bay of face k of a house, storey by storey: the door (in
// bay `doorBay`, -1 for none), a window with its shutters closed, open or
// left off, or plain wall. Open shutters swing wider than their bay, over
// the plain bays either side. Depends on the house alone, so the town can
// keep its ladders to plain wall (src/town.ts).
export type BayFill = "door" | "window" | "shut" | "open" | "blank";
export function faceBays(b: Box, k: number, length: number, doorBay: number) {
  const levels = [b.y - b.h / 2, ...holds(b)],
    count = bayCount(length),
    { lower, upper, shuttered } = character(b);
  const columns = Array.from(
    { length: count },
    (_, i) => hash(b, 300 + k * 37 + i) < 0.62,
  );
  const fill: BayFill[][] = [];
  for (let s = 0; s + 1 < levels.length; s++) {
    const gap = levels[s + 1] - levels[s],
      ground = s === 0;
    const windowed = Array.from({ length: count }, (_, i) =>
      ground ? i !== doorBay && hash(b, 400 + k * 37 + i) < 0.5 : columns[i],
    );
    fill.push(
      windowed.map((w, i): BayFill => {
        // A door needs a storey tall enough to walk through.
        if (ground && i === doorBay && gap >= 2.75) return "door";
        if (!w) return "blank";
        const key = 500 + s * 97 + k * 37 + i;
        if (hash(b, key) >= shuttered) return "window";
        // Open shutters swing wider than a bay on wide windows: only where
        // the bays either side are blank and on the same face.
        const o = ground ? lower : upper,
          roomy =
            o === "thinRound" ||
            (i > 0 && i < count - 1 && !windowed[i - 1] && !windowed[i + 1]);
        return roomy && hash(b, key + 1) < 0.6 ? "open" : "shut";
      }),
    );
  }
  // An authored ladder keeps its bay plain, and the shutters beside it shut.
  const f = faces(b)[k],
    width = length / count;
  for (const spot of plainSpots) {
    const off = f.axis === "x" ? spot.x : spot.z,
      along = (f.axis === "x" ? spot.z : spot.x) - f.centre;
    if (Math.abs(off - f.plane) > 0.8 || Math.abs(along) > length / 2) continue;
    const i = Math.min(count - 1, Math.floor((along + length / 2) / width));
    for (const row of fill) {
      row[i] = "blank";
      for (const j of [i - 1, i + 1]) if (row[j] === "open") row[j] = "shut";
    }
  }
  return { count, stretch: length / (count * bay), fill };
}
// Spots on the faces of buildings kept to plain wall whatever the house's
// character: where the authored ladders stand (src/rides.ts). The town
// places its own ladders on plain bays instead (src/town.ts).
export const plainSpots: { x: number; z: number }[] = [];
// Bays of a house's faces with plain wall from the ground to the roof: no
// door, window or open shutter on any storey, nor the door this face would
// take if it were the front. Each with its face, the face's index and the
// bay's centre along it.
export function plainBays(b: Box) {
  const out: { face: Face; k: number; i: number; u: number; count: number }[] =
    [];
  for (const [k, f] of faces(b).entries()) {
    const front = f.length >= 4 ? doorBayOf(f, doorwayU(f)) : -1,
      plan = faceBays(b, k, f.length, front);
    for (let i = 0; i < plan.count; i++) {
      const swung = (j: number) =>
        j >= 0 && j < plan.count && plan.fill.some((row) => row[j] === "open");
      if (i === front || plan.fill.some((row) => row[i] !== "blank")) continue;
      // A wide window's open shutters cover the bays beside it.
      if (swung(i - 1) || swung(i + 1)) continue;
      out.push({
        face: f,
        k,
        i,
        u: -f.length / 2 + (i + 0.5) * bay * plan.stretch,
        count: plan.count,
      });
    }
  }
  return out;
}
// Glazing becomes one pane behind the opening: the kit divides it into
// many small lights, which the frame's glazing bars already draw. The pane
// stands a little behind the wall's face, which hides its corners outside
// the opening.
function pane(p: KitPart): KitPart {
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (let i = 0; i < p.positions.length; i += 3) {
    x0 = Math.min(x0, p.positions[i]);
    x1 = Math.max(x1, p.positions[i]);
    y0 = Math.min(y0, p.positions[i + 1]);
    y1 = Math.max(y1, p.positions[i + 1]);
  }
  const z = -seat * 0.6;
  return {
    set: "glass",
    positions: new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
    // Clockwise seen from the front, Babylon's front face.
    indices: new Uint32Array([0, 2, 1, 0, 3, 2]),
  };
}
type Opening = "wideFlat" | "wideRound" | "thinRound";
const openings: {
  [o in Opening]: { wall: string; glazing: string; shutters: string };
} = {
  wideFlat: {
    wall: "Wide_Flat",
    glazing: "Window_Wide_Flat1",
    shutters: "WindowShutters_Wide_Flat",
  },
  wideRound: {
    wall: "Wide_Round",
    glazing: "Window_Wide_Round1",
    shutters: "WindowShutters_Wide_Round",
  },
  thinRound: {
    wall: "Thin_Round",
    glazing: "Window_Thin_Round1",
    shutters: "WindowShutters_Thin_Round",
  },
};
const plasterOnly = new Map<KitSet, KitSet>([["stone", "plaster"]]);
// A limewash tint for a house colour: towards its hue, never dark.
function limewash(colour: string, level: number) {
  const c = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255),
    top = Math.max(...c, 0.01);
  return c.map((x) => (1 - 0.42 * (1 - x / top)) * level);
}
function append(to: Geo, g: Geo) {
  const base = to.p.length / 3;
  for (const v of g.p) to.p.push(v);
  for (const v of g.n) to.n.push(v);
  for (const v of g.t) to.t.push(v);
  if (g.c) {
    const c = (to.c ??= []);
    for (const v of g.c) c.push(v);
  }
  for (const i of g.i) to.i.push(i + base);
}
// Removes what lies inside a box [x0, y0, z0, x1, y1, z1]: cut at its six
// faces, then drop the triangles within it.
function carve(g: Geo, o: number[]) {
  for (let c = 0; c < 3; c++) {
    slice(g, c, o[c]);
    slice(g, c, o[c + 3]);
  }
  const out: number[] = [];
  for (let k = 0; k < g.i.length; k += 3) {
    const t = [g.i[k], g.i[k + 1], g.i[k + 2]];
    const inside = [0, 1, 2].every((c) => {
      const m = (g.p[t[0] * 3 + c] + g.p[t[1] * 3 + c] + g.p[t[2] * 3 + c]) / 3;
      return m > o[c] && m < o[c + 3];
    });
    if (!inside) out.push(...t);
  }
  g.i = out;
}
