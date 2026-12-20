import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Reader for third-party glTF 2.0 files (.gltf with one external .bin), as
// the character import needs them: any accessor layout, interleaved or not,
// normalised integers, node trees and skins. Only reads; nothing is written.
type Accessor = {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: string;
};
type View = { buffer: number; byteOffset?: number; byteStride?: number };
export type SourceNode = {
  name?: string;
  children?: number[];
  mesh?: number;
  skin?: number;
  translation?: number[];
  rotation?: number[];
  scale?: number[];
};
export type SourcePrimitive = {
  attributes: { [name: string]: number };
  indices: number;
  material?: number;
};
export type SourceGltf = {
  json: {
    nodes: SourceNode[];
    meshes: { name?: string; primitives: SourcePrimitive[] }[];
    skins: { joints: number[]; inverseBindMatrices: number }[];
    materials: { name?: string }[];
    accessors: Accessor[];
    bufferViews: View[];
    buffers: { uri: string }[];
  };
  bin: Buffer;
  path: string;
};
const widths: { [type: string]: number } = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT4: 16,
};
export function readGltf(path: string): SourceGltf {
  const json = JSON.parse(readFileSync(path, "utf8")) as SourceGltf["json"];
  if (json.buffers.length !== 1) throw Error(path + ": expected one buffer");
  const bin = readFileSync(join(dirname(path), json.buffers[0].uri));
  return { json, bin, path };
}
// One accessor as a flat list of numbers. Normalised integers become 0..1.
export function accessor(g: SourceGltf, index: number) {
  const a = g.json.accessors[index],
    view = g.json.bufferViews[a.bufferView];
  const width = widths[a.type],
    size = { 5126: 4, 5125: 4, 5123: 2, 5122: 2, 5121: 1, 5120: 1 }[
      a.componentType
    ];
  if (!width || !size) throw Error("Unsupported accessor " + index);
  const stride = view.byteStride ?? width * size,
    base = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const data = new DataView(g.bin.buffer, g.bin.byteOffset, g.bin.byteLength);
  const out: number[] = Array.from({ length: a.count * width }, () => 0);
  for (let i = 0; i < a.count; i++)
    for (let c = 0; c < width; c++) {
      const at = base + i * stride + c * size;
      let v: number;
      switch (a.componentType) {
        case 5126:
          v = data.getFloat32(at, true);
          break;
        case 5125:
          v = data.getUint32(at, true);
          break;
        case 5123:
          v = data.getUint16(at, true);
          if (a.normalized) v /= 65535;
          break;
        case 5122:
          v = data.getInt16(at, true);
          if (a.normalized) v = Math.max(v / 32767, -1);
          break;
        case 5121:
          v = data.getUint8(at);
          if (a.normalized) v /= 255;
          break;
        default:
          v = data.getInt8(at);
          if (a.normalized) v = Math.max(v / 127, -1);
      }
      out[i * width + c] = v;
    }
  return out;
}
