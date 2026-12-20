// Minimal glTF 2.0 binary reader and writer for the asset pipeline.
// Only what the pipeline produces is supported: one buffer, typed accessors,
// meshes, materials, nodes, skins and animations.

export const FLOAT = 5126,
  UINT = 5125,
  USHORT = 5123,
  UBYTE = 5121,
  BYTE = 5120;
type Json = { [key: string]: unknown };
export type Gltf = {
  asset: { version: string; generator: string };
  scene: number;
  scenes: { nodes: number[] }[];
  nodes: Json[];
  meshes: Json[];
  materials: Json[];
  accessors: Json[];
  bufferViews: Json[];
  buffers: { byteLength: number }[];
  skins?: Json[];
  animations?: Json[];
  extras?: Json;
};
const widths: { [type: string]: number } = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT4: 16,
};
const bytes: { [component: number]: number } = {
  [FLOAT]: 4,
  [UINT]: 4,
  [USHORT]: 2,
  [UBYTE]: 1,
  [BYTE]: 1,
};
// Largest stored value of a normalised integer component.
const ranges: { [component: number]: number } = {
  [USHORT]: 65535,
  [UBYTE]: 255,
  [BYTE]: 127,
};
// Collects accessors into one buffer, each aligned to four bytes.
export class Builder {
  json: Gltf = {
    asset: { version: "2.0", generator: "crosswind asset-pipeline 1" },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  };
  private chunks: Uint8Array[] = [];
  private length = 0;
  accessor(
    values: number[],
    type: keyof typeof widths,
    component = FLOAT,
    target?: number,
    // Normalised integers store values in 0..1 (or -1..1 for BYTE).
    normalized = false,
  ) {
    const width = widths[type],
      size = bytes[component];
    const stored = normalized
      ? values.map((v) => Math.round(v * ranges[component]))
      : values;
    const array =
      component === FLOAT
        ? new Float32Array(stored)
        : component === UINT
          ? new Uint32Array(stored)
          : component === USHORT
            ? new Uint16Array(stored)
            : component === BYTE
              ? new Int8Array(stored)
              : new Uint8Array(stored);
    let raw = new Uint8Array(array.buffer);
    // Vertex attributes start every element on four bytes.
    const stride =
      target === 34962 && (width * size) % 4
        ? Math.ceil((width * size) / 4) * 4
        : 0;
    if (stride) {
      const packed = new Uint8Array((values.length / width) * stride);
      for (let i = 0; i < values.length / width; i++)
        packed.set(
          raw.subarray(i * width * size, (i + 1) * width * size),
          i * stride,
        );
      raw = packed;
    }
    const view: Json = {
      buffer: 0,
      byteOffset: this.length,
      byteLength: raw.length,
    };
    if (stride) view.byteStride = stride;
    if (target) view.target = target;
    this.json.bufferViews.push(view);
    this.chunks.push(raw);
    this.length += raw.length;
    const pad = (4 - (this.length % 4)) % 4;
    if (pad) {
      this.chunks.push(new Uint8Array(pad));
      this.length += pad;
    }
    const accessor: Json = {
      bufferView: this.json.bufferViews.length - 1,
      componentType: component,
      count: values.length / width,
      type,
    };
    if (normalized) accessor.normalized = true;
    // Bounds are required for positions and useful for every float accessor.
    if (component === FLOAT && width <= 4) {
      const min = Array<number>(width).fill(Infinity),
        max = Array<number>(width).fill(-Infinity);
      values.forEach((v, i) => {
        const f = Math.fround(v);
        min[i % width] = Math.min(min[i % width], f);
        max[i % width] = Math.max(max[i % width], f);
      });
      accessor.min = min;
      accessor.max = max;
    }
    this.json.accessors.push(accessor);
    return this.json.accessors.length - 1;
  }
  node(node: Json, parent?: number) {
    this.json.nodes.push(node);
    const id = this.json.nodes.length - 1;
    if (parent === undefined) this.json.scenes[0].nodes.push(id);
    else {
      const host = this.json.nodes[parent];
      host.children = [...((host.children as number[]) ?? []), id];
    }
    return id;
  }
  finish() {
    this.json.buffers[0].byteLength = this.length;
    const bin = new Uint8Array(this.length);
    let at = 0;
    for (const chunk of this.chunks) {
      bin.set(chunk, at);
      at += chunk.length;
    }
    return write(this.json, bin);
  }
}
const MAGIC = 0x46546c67,
  JSON_CHUNK = 0x4e4f534a,
  BIN_CHUNK = 0x004e4942;
export function write(json: Gltf, bin: Uint8Array) {
  let text = new TextEncoder().encode(JSON.stringify(json));
  // The JSON chunk is padded with spaces to a four-byte boundary.
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(0x20);
  padded.set(text);
  text = padded;
  const total = 12 + 8 + text.length + 8 + bin.length;
  const out = new Uint8Array(total),
    view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, text.length, true);
  view.setUint32(16, JSON_CHUNK, true);
  out.set(text, 20);
  view.setUint32(20 + text.length, bin.length, true);
  view.setUint32(24 + text.length, BIN_CHUNK, true);
  out.set(bin, 28 + text.length);
  return out;
}
export function read(file: Uint8Array) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.length < 20 || view.getUint32(0, true) !== MAGIC)
    throw Error("Not a GLB file");
  if (view.getUint32(4, true) !== 2) throw Error("Unsupported glTF version");
  if (view.getUint32(8, true) !== file.length)
    throw Error("GLB length does not match its header");
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK)
    throw Error("Missing JSON chunk");
  const json = JSON.parse(
    new TextDecoder().decode(file.subarray(20, 20 + jsonLength)),
  ) as Gltf;
  const at = 20 + jsonLength;
  if (view.getUint32(at + 4, true) !== BIN_CHUNK)
    throw Error("Missing BIN chunk");
  const bin = file.slice(at + 8, at + 8 + view.getUint32(at, true));
  return { json, bin };
}
// The values of one accessor as plain numbers.
export function values(doc: ReturnType<typeof read>, accessor: number) {
  const a = doc.json.accessors[accessor] as {
    bufferView: number;
    componentType: number;
    normalized?: boolean;
    count: number;
    type: string;
  };
  const view = doc.json.bufferViews[a.bufferView] as {
    byteOffset: number;
    byteLength: number;
    byteStride?: number;
  };
  const size = bytes[a.componentType],
    width = widths[a.type],
    n = a.count * width,
    stride = view.byteStride ?? width * size;
  if ((a.count - 1) * stride + width * size > view.byteLength)
    throw Error("Accessor overruns its view");
  const data = new DataView(doc.bin.buffer, view.byteOffset, view.byteLength);
  const scale = a.normalized ? 1 / ranges[a.componentType] : 1;
  return Array.from({ length: n }, (_, i) => {
    const at = Math.floor(i / width) * stride + (i % width) * size;
    const v =
      a.componentType === FLOAT
        ? data.getFloat32(at, true)
        : a.componentType === UINT
          ? data.getUint32(at, true)
          : a.componentType === USHORT
            ? data.getUint16(at, true)
            : a.componentType === BYTE
              ? data.getInt8(at)
              : data.getUint8(at);
    return a.normalized ? Math.max(-1, v * scale) : v;
  });
}
