import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { chromium } from "playwright";
import { BYTE, Builder, FLOAT, USHORT, read, values } from "./glb.ts";
import { material } from "./model.ts";
import type { Entry } from "./validate.ts";

// Imports CC0 props from two authors' packs:
// - Quaternius: Fantasy Props MegaKit and Medieval Village MegaKit
//   (quaternius.com), the first choice wherever they have a fit, and
// - Kay Lousberg: KayKit Medieval Hexagon (kaylousberg.com), for the little
//   Quaternius lacks.
//   npm run assets:kits [-- --textures] [prop ids]
// reads the raw downloads under vendor/ (not in the repository) and writes
// assets/models/props/<name>.glb and assets/models/props/textures/*, which
// are committed. `npm run assets` then lists the committed files in the
// manifest, so the pipeline's check runs without the downloads.
//
// Quaternius props are textured from trim sheets: the props kit's
// furniture, metal, cloth and props sheets and the village kit's wood trim.
// All five are packed into one atlas, one band each, the full width of the
// atlas so that the sheets still repeat along U; texture coordinates are
// moved into their band here. A material named "<colour>@atlas" asks the
// game for the atlas, "<colour>@cloth" for the atlas with a cloth the game
// may tint, and "<colour>@vine" for the village kit's ivy leaves. The
// colour is the material's average, for tools that show no textures.
// Parts the source tints by vertex colour (fruit, the whetstone) and
// KayKit models, which are coloured from a palette of flat gradients, are
// coloured per triangle instead, matched to the game's palette, one
// primitive per colour like the procedural props.
//
// Every model is moved to stand on the origin, centred over it, and scaled
// to a real size. File space is glTF's, which the game loads with X
// mirrored: a model's back, which goes against a wall, is +Z. Normals are
// stored in bytes (KHR_mesh_quantization).
const root = resolve(import.meta.dirname, "../..");
const props = "vendor/quaternius/props/Exports/glTF/";
const village =
  "vendor/quaternius/village/Medieval Village MegaKit[Standard]/glTF/";
const hexagon =
  "vendor/kaykit/KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/props/";
export const textureDir = "assets/models/props/textures/";
// The files behind each texture name, relative to the models.
export const textureFiles: { [name: string]: string[] } = {
  atlas: [
    "textures/atlas.jpg",
    "textures/atlas_normal.jpg",
    "textures/atlas_orm.jpg",
  ],
  cloth: [
    "textures/atlas.jpg",
    "textures/atlas_normal.jpg",
    "textures/atlas_orm.jpg",
  ],
  vine: ["textures/vine.png"],
};
// The atlas's bands, top to bottom, and the sheets they come from.
export const bands = [
  ["furniture", props + "T_Trim_Furniture"],
  ["metal", props + "T_Trim_Metal"],
  ["cloth", props + "T_Trim_Cloth"],
  ["props", props + "T_Trim_Props"],
  ["wood", village + "T_WoodTrim"],
] as const;
type Band = (typeof bands)[number][0];
const atlasSize = { width: 1024, band: 512 };

type V3 = [number, number, number];
type Pack = "props" | "village" | "hexagon";
// One source model placed in the new one: scaled, then turned (pitch about
// X, then yaw about Y, then roll about Z applied first), then moved.
type Piece = {
  file: string;
  scale?: number;
  turn?: [number, number, number];
  at?: V3;
  // Only the meshes of these nodes, and none of these source materials.
  only?: string[];
  without?: string[];
};
export type Kit = {
  id: string;
  pack: Pack;
  description: string;
  pieces: Piece[];
  // How the assembled model is brought to size: a uniform scale, a scale
  // for each axis, the height it stands, or an exact box.
  fit: { scale: number } | { scales: V3 } | { height: number } | { box: V3 };
  // Named points in the finished model's space (file space: glTF's).
  sockets?: { [name: string]: V3 };
  collision?: V3;
  traversal?: string[];
  // Keep about this share of the triangles (see reduce).
  simplify?: number;
  merge?: boolean;
};
const p = (file: string, more: Omit<Piece, "file"> = {}): Piece => ({
  file: props + file + ".gltf",
  ...more,
});
const v = (file: string, more: Omit<Piece, "file"> = {}): Piece => ({
  file: village + file + ".gltf",
  ...more,
});
const h = (file: string, more: Omit<Piece, "file"> = {}): Piece => ({
  file: hexagon + file + ".gltf",
  ...more,
});
const quarter = Math.PI / 2;
// The chest's own proportions, brought to the cache box's.
const chestScale: V3 = [0.953, 0.8, 1.18];
export const kits: Kit[] = [
  // Gameplay props, each filling its collision box exactly.
  {
    id: "prop.barrel",
    pack: "props",
    description:
      "Quaternius oak barrel with iron hoops, fitted to the 0.8 by 1.1 m powder barrel's collision box.",
    pieces: [p("Barrel")],
    fit: { box: [0.8, 1.1, 0.8] },
    collision: [0.8, 1.1, 0.8],
  },
  {
    id: "prop.crate",
    pack: "props",
    description:
      "Quaternius iron-cornered plank crate, fitted to the pushable crate's 1.2 m collision box.",
    pieces: [p("Crate_Wooden")],
    fit: { box: [1.2, 1.2, 1.2] },
    collision: [1.2, 1.2, 1.2],
    traversal: ["pushable", "mantle"],
  },
  {
    id: "prop.dummy",
    pack: "props",
    description:
      "Quaternius straw training dummy on a post, fitted to the training bot's collision box.",
    pieces: [p("Dummy")],
    fit: { box: [1.08, 2, 0.72] },
    collision: [1.08, 2, 0.72],
  },
  {
    id: "prop.chest",
    pack: "props",
    description:
      "Quaternius iron-bound chest without its lid, drawn round the supply cache's box. Origin at the centre of its base.",
    pieces: [p("Chest_Wood", { only: ["Chest_Wood_Base"] })],
    // A little larger than the box, so that the box is hidden inside.
    fit: { scales: chestScale.map((k) => k * 1.03) as V3 },
  },
  {
    id: "prop.chestlid",
    pack: "props",
    description:
      "Quaternius chest lid, which goes once the cache is emptied. Origin at the centre of the seam.",
    pieces: [p("Chest_Wood", { only: ["Chest_Wood_Lid"] })],
    fit: { scales: chestScale },
  },
  // Town dressing.
  {
    id: "prop.cask",
    pack: "props",
    description: "Quaternius oak barrel with iron hoops, 0.85 m tall.",
    pieces: [p("Barrel")],
    simplify: 0.55,
    fit: { height: 0.85 },
  },
  {
    id: "prop.applecask",
    pack: "props",
    description: "Quaternius barrel heaped with apples.",
    pieces: [p("Barrel_Apples")],
    simplify: 0.3,
    fit: { scale: 0.85 / 0.9 },
  },
  {
    id: "prop.sack",
    pack: "props",
    description: "Quaternius tied sack, 0.62 m tall.",
    pieces: [p("Bag")],
    simplify: 0.5,
    fit: { height: 0.62 },
  },
  {
    id: "prop.cratestack",
    pack: "village",
    description:
      "Three Quaternius village crates: two side by side and one set askew on top.",
    pieces: [
      v("Prop_Crate", { scale: 0.68, at: [-0.38, 0, 0] }),
      v("Prop_Crate", { scale: 0.68, at: [0.38, 0, 0.02], turn: [0, 0.06, 0] }),
      v("Prop_Crate", { scale: 0.6, at: [-0.06, 0.72, 0], turn: [0, 0.3, 0] }),
    ],
    fit: { scale: 1 },
  },
  {
    id: "prop.cart",
    pack: "village",
    description:
      "Quaternius handcart with spoked wheels and shafts, turned to run along X, 1.15 m tall.",
    pieces: [v("Prop_Wagon", { turn: [0, quarter, 0] })],
    fit: { height: 1.15 },
  },
  {
    id: "prop.fence",
    pack: "village",
    description: "Quaternius split-rail fence section, 2 m long.",
    pieces: [v("Prop_WoodenFence_Single")],
    fit: { scale: 0.97 },
  },
  {
    id: "prop.torch",
    pack: "props",
    description:
      "Quaternius iron wall torch, 0.62 m tall, with the flame's place in its cage.",
    pieces: [p("Torch_Metal", { turn: [0, Math.PI, 0] })],
    merge: true,
    simplify: 0.45,
    fit: { height: 0.62 },
    sockets: { flame: [0, 0.56, -0.05] },
  },
  {
    id: "prop.lantern",
    pack: "props",
    description:
      "Quaternius iron wall lantern hanging from a scrolled bracket, 0.66 m tall, with the flame's place in its glass.",
    pieces: [p("Lantern_Wall", { turn: [0, Math.PI, 0] })],
    merge: true,
    simplify: 0.22,
    fit: { height: 0.66 },
    sockets: { flame: [0, 0.11, -0.24] },
  },
  {
    id: "prop.stall",
    pack: "props",
    description:
      "Quaternius market stall with a cloth canopy, which the game dyes. Back to +Z.",
    pieces: [p("Stall_Empty", { turn: [0, Math.PI, 0] })],
    simplify: 0.6,
    fit: { scale: 1.1 },
  },
  {
    id: "prop.stallcart",
    pack: "props",
    description:
      "Quaternius market cart with a cloth canopy, which the game dyes. Back to +Z.",
    pieces: [p("Stall_Cart_Empty", { turn: [0, Math.PI, 0] })],
    simplify: 0.35,
    fit: { scale: 1 },
  },
  {
    id: "prop.anvil",
    pack: "props",
    description:
      "Smith's corner from Quaternius pieces: a workbench, an anvil on a log and a whetstone. Back to +Z.",
    pieces: [
      p("Workbench", { at: [-0.6, 0, 0.05], turn: [0, Math.PI, 0] }),
      p("Anvil_Log", { at: [0.95, 0, 0], turn: [0, 2.6, 0] }),
    ],
    simplify: 0.35,
    fit: { scale: 1 },
  },
  {
    id: "prop.wallbanner",
    pack: "props",
    description:
      "Quaternius banner bracket for a wall; the game hangs a swallow-tailed cloth from its arm.",
    pieces: [p("Banner_1", { without: ["MI_Banner"], turn: [0, Math.PI, 0] })],
    fit: { scale: 1 },
    sockets: { banner: [-0.22, 1.5, 0] },
  },
  {
    id: "prop.wallpennant",
    pack: "props",
    description:
      "Quaternius banner bracket for a wall; the game hangs a pointed cloth from its arm.",
    pieces: [p("Banner_2", { without: ["MI_Banner"], turn: [0, Math.PI, 0] })],
    fit: { scale: 1 },
    sockets: { banner: [-0.22, 1.5, 0] },
  },
  {
    id: "prop.table",
    pack: "props",
    description:
      "Quaternius trestle table laid with mugs, a bottle and a candlestick, 2.3 m long.",
    pieces: [
      p("Table_Large", { scale: 0.82 }),
      p("Mug", { at: [-0.55, 0.664, 0.12], turn: [0, 0.5, 0] }),
      p("Mug", { at: [0.25, 0.664, -0.18], turn: [0, 2.1, 0] }),
      p("Bottle_1", { at: [-0.2, 0.664, 0.05] }),
      p("CandleStick", { at: [0.7, 0.664, 0.1] }),
    ],
    simplify: 0.4,
    fit: { scale: 1 },
  },
  {
    id: "prop.bench",
    pack: "props",
    description: "Quaternius plank bench, 2.3 m long.",
    pieces: [p("Bench")],
    simplify: 0.7,
    fit: { scale: 0.82 },
  },
  {
    id: "prop.stool",
    pack: "props",
    description: "Quaternius three-legged stool.",
    pieces: [p("Stool")],
    fit: { scale: 0.85 },
  },
  {
    id: "prop.coffer",
    pack: "props",
    description: "Quaternius iron-bound chest, shut.",
    pieces: [p("Chest_Wood")],
    fit: { scale: 1 },
  },
  {
    id: "prop.weaponstand",
    pack: "props",
    description: "Quaternius weapon stand with a wooden shield leaning on it.",
    pieces: [
      p("WeaponStand"),
      p("Shield_Wooden", { turn: [-0.3, Math.PI, 0], at: [0.4, 0.33, 0.62] }),
    ],
    simplify: 0.4,
    fit: { scale: 1 },
  },
  {
    id: "prop.barrelrack",
    pack: "props",
    description: "Quaternius rack holding two barrels on their sides.",
    pieces: [p("Barrel_Holder")],
    simplify: 0.35,
    fit: { scale: 1 },
  },
  {
    id: "prop.produce",
    pack: "props",
    description: "Quaternius farm crate of apples.",
    pieces: [p("FarmCrate_Apple")],
    simplify: 0.22,
    fit: { scale: 1.2 },
  },
  {
    id: "prop.whetstone",
    pack: "props",
    description: "Quaternius treadle whetstone.",
    pieces: [p("Whetstone")],
    simplify: 0.5,
    fit: { scale: 1 },
  },
  {
    id: "prop.bucket",
    pack: "props",
    description: "Quaternius wooden bucket with an iron handle.",
    pieces: [p("Bucket_Wooden_1")],
    simplify: 0.45,
    fit: { scale: 1 },
  },
  {
    id: "prop.barrow",
    pack: "hexagon",
    description: "KayKit wheelbarrow, 1.5 m long.",
    pieces: [h("wheelbarrow")],
    fit: { scale: 3 },
  },
  ...(
    [
      ["prop.vine", "Prop_Vine1"],
      ["prop.vinetall", "Prop_Vine2"],
    ] as const
  ).map(([id, file]): Kit => ({
    id,
    pack: "village",
    description: "Quaternius climbing ivy for a wall, alpha-tested leaves.",
    pieces: [v(file)],
    fit: { scale: 1 },
  })),
];

// Sources -------------------------------------------------------------------
type Accessor = {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: string;
};
type SourceJson = {
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: {
    name?: string;
    mesh?: number;
    children?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
    matrix?: number[];
  }[];
  meshes: {
    primitives: {
      attributes: { [name: string]: number };
      indices: number;
      material?: number;
    }[];
  }[];
  materials: {
    name?: string;
    pbrMetallicRoughness?: {
      baseColorTexture?: { index: number };
      baseColorFactor?: number[];
    };
  }[];
  textures?: { source: number }[];
  images?: { uri?: string; bufferView?: number }[];
  accessors: Accessor[];
  bufferViews: {
    byteOffset?: number;
    byteLength: number;
    byteStride?: number;
  }[];
  buffers: { uri?: string }[];
};
type Source = { json: SourceJson; bin: Buffer; dir: string };
const sourceCache = new Map<string, Source>();
function load(path: string): Source {
  let s = sourceCache.get(path);
  if (s) return s;
  const file = readFileSync(resolve(root, path));
  if (path.endsWith(".glb")) {
    const length = file.readUInt32LE(12);
    const json = JSON.parse(file.subarray(20, 20 + length).toString("utf8"));
    const at = 20 + length;
    const bin = file.subarray(at + 8, at + 8 + file.readUInt32LE(at));
    s = { json, bin, dir: dirname(path) };
  } else {
    const json = JSON.parse(file.toString("utf8")) as SourceJson;
    const bin = readFileSync(
      resolve(root, dirname(path), json.buffers[0].uri!),
    );
    s = { json, bin, dir: dirname(path) };
  }
  sourceCache.set(path, s);
  return s;
}
const widths: { [t: string]: number } = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
};
function accessor(s: Source, index: number) {
  const acc = s.json.accessors[index],
    view = s.json.bufferViews[acc.bufferView];
  const width = widths[acc.type],
    size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[acc.componentType]!;
  const stride = view.byteStride ?? width * size,
    base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const out: number[] = Array.from({ length: acc.count * width }, () => 0);
  for (let i = 0; i < acc.count; i++)
    for (let c = 0; c < width; c++) {
      const at = base + i * stride + c * size;
      let x =
        acc.componentType === 5126
          ? s.bin.readFloatLE(at)
          : acc.componentType === 5125
            ? s.bin.readUInt32LE(at)
            : acc.componentType === 5123
              ? s.bin.readUInt16LE(at)
              : s.bin.readUInt8(at);
      if (acc.normalized) x /= acc.componentType === 5123 ? 65535 : 255;
      out[i * width + c] = x;
    }
  return out;
}
// A minimal PNG decoder: 8-bit greyscale, RGB, palette, grey-alpha and
// RGBA, not interlaced. Enough for the packs' palette textures.
type Image = { width: number; height: number; rgba: Uint8Array };
export function decodePng(file: Uint8Array): Image {
  const view = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  let at = 8,
    width = 0,
    height = 0,
    type = 0,
    palette: Buffer | undefined,
    alpha: Buffer | undefined;
  const data: Buffer[] = [];
  while (at < view.length) {
    const length = view.readUInt32BE(at),
      kind = view.toString("ascii", at + 4, at + 8),
      body = view.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[12] !== 0) throw Error("Unsupported PNG");
      type = body[9];
    } else if (kind === "PLTE") palette = body;
    else if (kind === "tRNS") alpha = body;
    else if (kind === "IDAT") data.push(body);
    at += 12 + length;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type]!;
  const raw = inflateSync(Buffer.concat(data)),
    row = width * channels,
    pixels = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)],
      line = raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1));
    for (let x = 0; x < row; x++) {
      const left = x >= channels ? pixels[y * row + x - channels] : 0,
        up = y ? pixels[(y - 1) * row + x] : 0,
        corner = y && x >= channels ? pixels[(y - 1) * row + x - channels] : 0;
      let p = line[x];
      if (filter === 1) p += left;
      else if (filter === 2) p += up;
      else if (filter === 3) p += (left + up) >> 1;
      else if (filter === 4) {
        const e = left + up - corner,
          da = Math.abs(e - left),
          db = Math.abs(e - up),
          dc = Math.abs(e - corner);
        p += da <= db && da <= dc ? left : db <= dc ? up : corner;
      }
      pixels[y * row + x] = p & 255;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p = pixels.subarray(i * channels, (i + 1) * channels);
    const c =
      type === 0
        ? [p[0], p[0], p[0], 255]
        : type === 2
          ? [p[0], p[1], p[2], 255]
          : type === 3
            ? [
                palette![p[0] * 3],
                palette![p[0] * 3 + 1],
                palette![p[0] * 3 + 2],
                alpha?.[p[0]] ?? 255,
              ]
            : type === 4
              ? [p[0], p[0], p[0], p[1]]
              : [p[0], p[1], p[2], p[3]];
    rgba.set(c, i * 4);
  }
  return { width, height, rgba };
}
const imageCache = new Map<string, Image>();
function baseImage(s: Source, materialIndex: number | undefined) {
  const m = s.json.materials[materialIndex ?? 0];
  const t = m?.pbrMetallicRoughness?.baseColorTexture;
  if (!t) return undefined;
  const img = s.json.images![s.json.textures![t.index].source];
  const key = img.uri
    ? resolve(root, s.dir, img.uri)
    : s.dir + "#" + img.bufferView;
  let out = imageCache.get(key);
  if (!out) {
    let bytes: Uint8Array;
    if (img.uri) bytes = readFileSync(key);
    else {
      const view = s.json.bufferViews[img.bufferView!];
      const o = view.byteOffset ?? 0;
      bytes = s.bin.subarray(o, o + view.byteLength);
    }
    imageCache.set(key, (out = decodePng(bytes)));
  }
  return out;
}
function sample(img: Image, u: number, w: number) {
  const x = Math.min(
      img.width - 1,
      Math.floor((((u % 1) + 1) % 1) * img.width),
    ),
    y = Math.min(img.height - 1, Math.floor((((w % 1) + 1) % 1) * img.height));
  const i = (y * img.width + x) * 4;
  return [img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]] as V3;
}

// Colour ----------------------------------------------------------------------
// The colours per-triangle parts are matched to: the prop palette's woods,
// metals, fibres and cloths, with a few more for glass, food and flame.
const kitPalette: { [name: string]: string } = {
  timber: "#8a6440",
  oak: "#6b4a2f",
  oakDark: "#4a3423",
  plankWorn: "#7a5f45",
  endGrain: "#b48a5a",
  iron: "#3d3b38",
  ironWorn: "#5a5752",
  steel: "#6c6a66",
  brass: "#b08d3c",
  linen: "#d8ccb0",
  wax: "#e4dac4",
  stone: "#8b857a",
  stoneDark: "#6e6a62",
  charcoal: "#2a2725",
  madder: "#8e2a22",
  apple: "#9b2f24",
  woad: "#2c4a73",
  woadLight: "#4f6a8c",
  ochre: "#b8862b",
  straw: "#b99d5c",
  bread: "#c28a4b",
  cabbage: "#6f8a3a",
  moss: "#4a5e2c",
  glass: "#4f6b55",
  teal: "#3d5c58",
  plum: "#4a2f45",
  leather: "#5b3a24",
  ember: "#8a2f12",
  flame: "#c26a2a",
};
// Palette entries that are metal: the game bakes them with its metal finish.
export const kitMetals = ["iron", "ironWorn", "steel", "brass"].map(
  (n) => kitPalette[n],
);
const toLinear = (c: number) => {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
function oklab([r8, g8, b8]: V3): V3 {
  const r = toLinear(r8),
    g = toLinear(g8),
    b = toLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const rgb = (hex: string): V3 => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const paletteLab = Object.entries(kitPalette).map(
  ([name, hex]) => [name, oklab(rgb(hex))] as const,
);
// The nearest palette colour. KayKit's colours are brighter and more
// saturated than the game's, so they are toned down first: darker, and
// with less than two thirds of their colour.
function nearest(c: V3, tone: boolean) {
  const [l0, A0, B0] = oklab(c);
  // Cool greys are metal; warm greys stone.
  if (Math.hypot(A0, B0) < 0.035 && B0 < -0.006)
    return l0 > 0.62 ? "steel" : l0 > 0.42 ? "ironWorn" : "iron";
  const k = tone ? 0.62 : 1,
    l = l0 * (tone ? 0.84 : 1),
    A = A0 * k,
    B = B0 * k;
  let best = "",
    score = Infinity;
  for (const [name, q] of paletteLab) {
    if (kitMetals.includes(kitPalette[name])) continue;
    const s = ((l - q[0]) * 0.8) ** 2 + (A - q[1]) ** 2 + (B - q[2]) ** 2;
    if (s < score) {
      score = s;
      best = name;
    }
  }
  return best;
}
// The palette colour of a triangle coloured from a texture.
const shade = (colour: V3, tone: boolean) => kitPalette[nearest(colour, tone)];

// Assembly --------------------------------------------------------------------
type M4 = number[];
// Column-major, as glTF stores them.
const mul = (x: M4, y: M4) => {
  const o: number[] = Array.from({ length: 16 }, () => 0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += x[k * 4 + r] * y[c * 4 + k];
  return o;
};
function compose(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]): M4 {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * s[0],
    2 * (x * y + z * w) * s[0],
    2 * (x * z - y * w) * s[0],
    0,
    2 * (x * y - z * w) * s[1],
    (1 - 2 * (x * x + z * z)) * s[1],
    2 * (y * z + x * w) * s[1],
    0,
    2 * (x * z + y * w) * s[2],
    2 * (y * z - x * w) * s[2],
    (1 - 2 * (x * x + y * y)) * s[2],
    0,
    t[0],
    t[1],
    t[2],
    1,
  ];
}
// Pitch about X, then yaw about Y; roll about Z comes first.
function turned([pitch, yaw, roll]: [number, number, number]): M4 {
  const rx = [
    1,
    0,
    0,
    0,
    0,
    Math.cos(pitch),
    Math.sin(pitch),
    0,
    0,
    -Math.sin(pitch),
    Math.cos(pitch),
    0,
    0,
    0,
    0,
    1,
  ];
  const ry = [
    Math.cos(yaw),
    0,
    -Math.sin(yaw),
    0,
    0,
    1,
    0,
    0,
    Math.sin(yaw),
    0,
    Math.cos(yaw),
    0,
    0,
    0,
    0,
    1,
  ];
  const rz = [
    Math.cos(roll),
    Math.sin(roll),
    0,
    0,
    -Math.sin(roll),
    Math.cos(roll),
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  ];
  return mul(ry, mul(rx, rz));
}
const point = (m: M4, p: number[]): V3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];
// Normals go through the inverse transpose of the linear part.
function normalMatrix(m: M4) {
  const [a, b, c, , e, f, g, , i, j, k] = m;
  const det = a * (f * k - g * j) - e * (b * k - c * j) + i * (b * g - c * f);
  return {
    det,
    apply(n: number[]): V3 {
      const x =
          ((f * k - g * j) * n[0] -
            (b * k - c * j) * n[1] +
            (b * g - c * f) * n[2]) /
          det,
        y =
          (-(e * k - g * i) * n[0] +
            (a * k - c * i) * n[1] -
            (a * g - c * e) * n[2]) /
          det,
        z =
          ((e * j - f * i) * n[0] -
            (a * j - b * i) * n[1] +
            (a * f - b * e) * n[2]) /
          det;
      const l = Math.hypot(x, y, z) || 1;
      return [x / l, y / l, z / l];
    },
  };
}
type Corner = { p: V3; n: V3; uv?: [number, number] };
type Triangle = { group: string; corners: [Corner, Corner, Corner] };
// Which atlas band a source material's texture is in, or "vine", or
// nothing for colour per triangle.
function bandOf(pack: Pack, name = ""): Band | "vine" | undefined {
  if (pack === "village") {
    if (name.startsWith("MI_WoodTrim")) return "wood";
    if (name === "MI_Vine") return "vine";
    return undefined;
  }
  if (pack !== "props") return undefined;
  if (name === "MI_Trim_Furniture") return "furniture";
  if (name === "MI_Trim_Metal") return "metal";
  if (name === "MI_Trim_Cloth" || name === "MI_Banner") return "cloth";
  if (name === "MI_Trim_Props") return "props";
  return undefined;
}
// Average colour of each band, and of the ivy.
const bandColours: { [name: string]: string } = {
  furniture: "#8a5f3c",
  metal: "#47464a",
  cloth: "#a3392c",
  props: "#9c8268",
  wood: "#a07650",
  vine: "#4b6a2c",
};
// Texture coordinates into the atlas: V into the band, kept a hair inside
// it so the bands do not bleed into each other.
function toAtlas(band: Band, u: number, w: number): [number, number] {
  const k = bands.findIndex(([b]) => b === band);
  const inside = Math.min(1, Math.max(0, w));
  return [u, (k + 0.004 + inside * 0.992) / bands.length];
}
function triangles(kit: Kit) {
  const out: Triangle[] = [];
  for (const piece of kit.pieces) {
    const s = load(piece.file);
    const place = mul(
      compose(piece.at),
      mul(
        turned(piece.turn ?? [0, 0, 0]),
        compose(undefined, undefined, Array(3).fill(piece.scale ?? 1)),
      ),
    );
    const visit = (index: number, parent: M4) => {
      const node = s.json.nodes[index];
      const own =
        node.matrix ?? compose(node.translation, node.rotation, node.scale);
      const world = mul(parent, own);
      const wanted = !piece.only || piece.only.includes(node.name ?? "");
      if (node.mesh !== undefined && wanted) {
        const nm = normalMatrix(world);
        for (const prim of s.json.meshes[node.mesh].primitives) {
          const mat = s.json.materials[prim.material ?? 0];
          if (piece.without?.includes(mat?.name ?? "")) continue;
          const band = bandOf(kit.pack, mat?.name);
          const at = accessor(s, prim.attributes.POSITION),
            normal = accessor(s, prim.attributes.NORMAL),
            uv =
              prim.attributes.TEXCOORD_0 !== undefined
                ? accessor(s, prim.attributes.TEXCOORD_0)
                : undefined,
            tint =
              prim.attributes.COLOR_0 !== undefined
                ? accessor(s, prim.attributes.COLOR_0)
                : undefined,
            tintWidth =
              tint && widths[s.json.accessors[prim.attributes.COLOR_0].type],
            index2 = accessor(s, prim.indices);
          const image = band ? undefined : baseImage(s, prim.material);
          for (let t = 0; t < index2.length; t += 3) {
            const ids = [index2[t], index2[t + 1], index2[t + 2]];
            if (nm.det < 0) ids.reverse();
            const corners = ids.map((i) => ({
              p: point(world, at.slice(i * 3, i * 3 + 3)),
              n: nm.apply(normal.slice(i * 3, i * 3 + 3)),
              uv:
                band && uv
                  ? band === "vine"
                    ? ([uv[i * 2], uv[i * 2 + 1]] as [number, number])
                    : toAtlas(band, uv[i * 2], uv[i * 2 + 1])
                  : undefined,
            })) as Triangle["corners"];
            let group: string;
            if (band === "vine") group = bandColours.vine + "@vine";
            else if (band)
              group =
                bandColours[band] + (band === "cloth" ? "@cloth" : "@atlas");
            else if (image && uv) {
              const u = (uv[ids[0] * 2] + uv[ids[1] * 2] + uv[ids[2] * 2]) / 3,
                w =
                  (uv[ids[0] * 2 + 1] +
                    uv[ids[1] * 2 + 1] +
                    uv[ids[2] * 2 + 1]) /
                  3;
              let c = sample(image, u, w);
              // Quaternius tints these parts by vertex colour.
              if (tint && tintWidth)
                c = c.map((x, k) => {
                  const f =
                    ids.reduce((sum, i) => sum + tint[i * tintWidth + k], 0) /
                    3;
                  return Math.round(x * f);
                }) as V3;
              group = shade(c, kit.pack === "hexagon");
            } else {
              const f = mat?.pbrMetallicRoughness?.baseColorFactor ?? [
                0.5, 0.5, 0.5,
              ];
              group = shade(
                f.slice(0, 3).map((x) => Math.round(Math.cbrt(x) * 255)) as V3,
                false,
              );
            }
            out.push({ group, corners });
          }
        }
      }
      for (const c of node.children ?? []) visit(c, world);
    };
    for (const n of s.json.scenes[s.json.scene ?? 0].nodes) visit(n, place);
  }
  return out;
}
const round = (x: number) => Math.round(x * 1e5) / 1e5 + 0;
// A triangle wound so that its first corner's normal agrees with its face,
// as the validator checks (front faces wind counter-clockwise about their
// normals). Undefined for a sliver with no area.
function orient(corners: Corner[]): Triangle["corners"] | undefined {
  const e = (i: number, j: number) =>
    [0, 1, 2].map((n) => corners[j].p[n] - corners[i].p[n]);
  const e1 = e(0, 1),
    e2 = e(0, 2);
  const face = [
    e1[1] * e2[2] - e1[2] * e2[1],
    e1[2] * e2[0] - e1[0] * e2[2],
    e1[0] * e2[1] - e1[1] * e2[0],
  ];
  const area = Math.hypot(face[0], face[1], face[2]);
  if (area < 1e-9) return undefined;
  // Normals are stored in bytes: agreement must survive the rounding.
  const agree = corners.map(
    (c) => (face[0] * c.n[0] + face[1] * c.n[1] + face[2] * c.n[2]) / area,
  );
  const first = agree.findIndex((x) => x > 0.02);
  if (first >= 0)
    return [0, 1, 2].map(
      (i) => corners[(first + i) % 3],
    ) as Triangle["corners"];
  // Leaves and cloth are flat cards whose normals may face either way:
  // turn the card over to face its normals.
  if (agree.every((x) => x < -0.02))
    return [corners[0], corners[2], corners[1]];
  // Normals bent too far from the face (creases) give way to the face's own.
  const n = face.map((x) => x / area) as V3;
  return corners.map((c) => ({ ...c, n })) as Triangle["corners"];
}
// The assembled model: scaled and moved to stand on the origin, with
// sockets carried the same way.
export function assemble(kit: Kit) {
  const tris = triangles(kit);
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const c of t.corners)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], c.p[i]);
        max[i] = Math.max(max[i], c.p[i]);
      }
  const size = [0, 1, 2].map((i) => max[i] - min[i]);
  const fit = kit.fit;
  const k: V3 =
    "box" in fit
      ? (fit.box.map((b, i) => b / size[i]) as V3)
      : "scales" in fit
        ? fit.scales
        : "height" in fit
          ? [fit.height / size[1], fit.height / size[1], fit.height / size[1]]
          : [fit.scale, fit.scale, fit.scale];
  const centre = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  const move = (q: number[]): V3 =>
    [0, 1, 2].map((i) => round((q[i] - centre[i]) * k[i])) as V3;
  const moveNormal = (n: V3): V3 => {
    const x = n[0] / k[0],
      y = n[1] / k[1],
      z = n[2] / k[2],
      l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  const groups = new Map<string, Triangle[]>();
  let dropped = 0;
  for (const t of tris) {
    const corners = t.corners.map((c) => ({
      ...c,
      p: move(c.p),
      n: moveNormal(c.n),
    }));
    const turned = orient(corners);
    if (!turned) {
      dropped++;
      continue;
    }
    if (!groups.has(t.group)) groups.set(t.group, []);
    groups.get(t.group)!.push({ group: t.group, corners: turned });
  }
  const sockets = Object.fromEntries(
    Object.entries(kit.sockets ?? {}).map(([name, q]) => [name, q.map(round)]),
  );
  return { groups, sockets, dropped, scale: k };
}
// Fewer triangles for props the town repeats hundreds of times: each
// primitive is simplified on its own (Babylon's quadric simplification,
// run headless), and seams in its texture coordinates are kept as edges.
export async function reduce(
  made: ReturnType<typeof assemble>,
  quality: number,
  // Join corners that share a place first, seams and all: far fewer
  // triangles, but the texture smears across its seams, so only for small
  // dark ironwork.
  merge = false,
) {
  const { Mesh, NullEngine, QuadraticErrorSimplification, Scene, VertexData } =
    await import("@babylonjs/core");
  const scene = new Scene(new NullEngine());
  const groups = new Map<string, Triangle[]>();
  for (const [group, list] of made.groups) {
    const textured = group.includes("@");
    const v = indexed(list, textured);
    const mesh = new Mesh(group, scene);
    Object.assign(new VertexData(), {
      positions: v.positions,
      normals: v.normals,
      uvs: textured ? v.uvs : null,
      indices: v.indices,
    }).applyToMesh(mesh);
    const out = await new Promise<InstanceType<typeof Mesh>>((done) =>
      new QuadraticErrorSimplification(mesh).simplify(
        { quality, distance: 0, optimizeMesh: merge },
        done,
      ),
    );
    const at = out.getVerticesData("position")!,
      normal = out.getVerticesData("normal")!,
      uv = out.getVerticesData("uv"),
      index = out.getIndices()!;
    const corner = (i: number): Corner => {
      const n = [normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      return {
        p: [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]].map(round) as V3,
        n: n.map((x) => x / l) as V3,
        uv: textured && uv ? [uv[i * 2], uv[i * 2 + 1]] : undefined,
      };
    };
    const kept: Triangle[] = [];
    for (let t = 0; t < index.length; t += 3) {
      const turned = orient([
        corner(index[t]),
        corner(index[t + 1]),
        corner(index[t + 2]),
      ]);
      if (turned) kept.push({ group, corners: turned });
    }
    groups.set(group, kept);
  }
  scene.dispose();
  return { ...made, groups };
}
// A primitive's corners as shared vertices.
function indexed(list: Triangle[], textured: boolean) {
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const seen = new Map<string, number>();
  for (const t of list)
    for (const c of t.corners) {
      const n = c.n.map(byte);
      const key = [
        ...c.p,
        ...n,
        ...(c.uv ?? []).map((x) => Math.round(x * 1e5)),
      ].join();
      let i = seen.get(key);
      if (i === undefined) {
        i = positions.length / 3;
        seen.set(key, i);
        positions.push(...c.p);
        normals.push(...n);
        if (textured) uvs.push(...c.uv!.map(round));
      }
      indices.push(i);
    }
  return { positions, normals, uvs, indices };
}
// A normal as signed bytes, as the file stores it.
const byte = (x: number) =>
  Math.round(Math.max(-1, Math.min(1, x)) * 127) / 127;
export function kitGlb(kit: Kit, made = assemble(kit)) {
  const { groups, sockets } = made;
  const b = new Builder();
  const primitives = [...groups.keys()].sort().map((group) => {
    const list = groups.get(group)!;
    const textured = group.includes("@");
    const { positions, normals, uvs, indices } = indexed(list, textured);
    if (positions.length / 3 > 65535)
      throw Error(kit.id + ": too many vertices");
    const m = material(group.split("@")[0]) as ReturnType<typeof material> & {
      name: string;
    };
    m.name = group;
    b.json.materials.push(m);
    const attributes: { [name: string]: number } = {
      POSITION: b.accessor(positions, "VEC3", FLOAT, 34962),
      NORMAL: b.accessor(normals, "VEC3", BYTE, 34962, true),
    };
    if (textured) attributes.TEXCOORD_0 = b.accessor(uvs, "VEC2", FLOAT, 34962);
    return {
      attributes,
      indices: b.accessor(indices, "SCALAR", USHORT, 34963),
      material: b.json.materials.length - 1,
    };
  });
  b.json.meshes.push({ name: kit.id, primitives });
  // The texture files the model's "@" materials stand for. The game binds
  // them itself, so no glTF texture refers to them.
  const images = [...groups.keys()]
    .filter((g) => g.includes("@"))
    .flatMap((g) => textureFiles[g.split("@")[1]])
    .filter((f, i, all) => all.indexOf(f) === i)
    .sort();
  Object.assign(b.json, {
    extensionsUsed: ["KHR_mesh_quantization"],
    extensionsRequired: ["KHR_mesh_quantization"],
  });
  if (images.length)
    Object.assign(b.json, { images: images.map((uri) => ({ uri })) });
  const top = b.node({ name: kit.id, mesh: 0 });
  for (const [name, at] of Object.entries(sockets))
    b.node({ name: "socket:" + name, translation: at }, top);
  return b.finish();
}

// Manifest --------------------------------------------------------------------
const credits: { [P in Pack]: string } = {
  props:
    "Quaternius, Fantasy Props MegaKit (https://quaternius.itch.io/fantasy-props-megakit)",
  village:
    "Quaternius, Medieval Village MegaKit (https://quaternius.com/packs/medievalvillagemegakit.html)",
  hexagon:
    "Kay Lousberg, KayKit Medieval Hexagon Pack 1.0 (https://kaylousberg.com)",
};
export const kitLicence = "CC0 1.0 Universal (public domain dedication)";
export const kitPath = (kit: Kit) => `models/props/${kit.id.split(".")[1]}.glb`;
const packOf = (file: string): Pack =>
  file.startsWith(props)
    ? "props"
    : file.startsWith(village)
      ? "village"
      : "hexagon";
// Manifest entries for the committed files. Only what is in the file and
// in the list above is used, so this runs without the downloads.
export function kitEntries(
  file: (path: string) => Uint8Array,
  hash: (f: Uint8Array) => string,
) {
  return kits.map((kit): [Entry, Uint8Array] => {
    const model = kitPath(kit),
      glb = file(model);
    const doc = read(glb);
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    let triangles = 0;
    const prims = (
      doc.json.meshes[0] as {
        primitives: { attributes: { POSITION: number }; indices: number }[];
      }
    ).primitives;
    for (const q of prims) {
      values(doc, q.attributes.POSITION).forEach((x, i) => {
        min[i % 3] = Math.min(min[i % 3], x);
        max[i % 3] = Math.max(max[i % 3], x);
      });
      triangles +=
        (doc.json.accessors[q.indices] as { count: number }).count / 3;
    }
    // The manifest gives sockets in game space: X mirrored.
    const sockets = Object.fromEntries(
      (doc.json.nodes as { name?: string; translation?: number[] }[])
        .filter((n) => n.name?.startsWith("socket:"))
        .map((n) => [
          n.name!.slice(7),
          [-n.translation![0] + 0, n.translation![1], n.translation![2]],
        ]),
    ) as Entry["sockets"];
    const sources = [
      ...new Set(
        kit.pieces.map((q) =>
          q.file
            .split("/")
            .pop()!
            .replace(/\.gltf$/, ""),
        ),
      ),
    ];
    const packs = [...new Set(kit.pieces.map((q) => packOf(q.file)))];
    const images = (doc.json as { images?: { uri: string }[] }).images ?? [];
    return [
      {
        id: kit.id,
        category: "props",
        model,
        lods: [],
        dimensions: [0, 1, 2].map(
          (i) => Math.round((max[i] - min[i]) * 1e4) / 1e4,
        ) as Entry["dimensions"],
        scale: 1,
        triangles,
        bytes: glb.length,
        sha256: hash(glb),
        collision: kit.collision ? { type: "box", size: kit.collision } : null,
        materials: (doc.json.materials as { name: string }[]).map(
          (m) => m.name,
        ),
        sockets,
        traversal: kit.traversal ?? [],
        animations: [],
        skeleton: null,
        textures: images.map((i) => {
          const path = "models/props/" + i.uri,
            image = file(path);
          return { path, bytes: image.length, sha256: hash(image) };
        }),
        licence: kitLicence,
        source: packs.map((q) => credits[q]).join("; "),
        provenance:
          kit.description +
          " Imported by tools/asset-pipeline/kits.ts from " +
          sources.join(", ") +
          (kit.pack === "hexagon"
            ? "; coloured per triangle from the pack's palette texture, matched to the game's palette."
            : "; textured from the kits' trim sheets, packed into one atlas and downscaled."),
      },
      glb,
    ];
  });
}
// The register's note on the imported props.
export function kitCredits(manifest: { assets: Entry[] }) {
  const ids = (author: string) =>
    manifest.assets
      .filter((a) => a.licence === kitLicence && a.source.includes(author))
      .map((a) => a.id)
      .join(", ");
  return (
    "The props " +
    ids("Quaternius") +
    " and their textures (assets/models/props/textures/) are made from Quaternius's Fantasy Props MegaKit (https://quaternius.itch.io/fantasy-props-megakit) and Medieval Village MegaKit (https://quaternius.com/packs/medievalvillagemegakit.html). " +
    "The prop " +
    ids("Kay Lousberg") +
    " is made from Kay Lousberg's KayKit Medieval Hexagon Pack (https://kaylousberg.com). " +
    "All are released under CC0 1.0 Universal: no rights reserved, no attribution required, credited here anyway. " +
    "tools/asset-pipeline/kits.ts imports them from the downloads (kept out of the repository under vendor/)."
  );
}

// Textures --------------------------------------------------------------------
// Packs the trim sheets into the atlas and downscales the ivy, in a
// headless Chrome canvas (only a codec here; nothing is loaded from the
// network).
async function writeTextures() {
  const browser = await chromium.launch({ channel: "chrome" });
  const out = new Map<string, Uint8Array>();
  try {
    const page = await browser.newPage();
    const encode = async (
      sheets: string[],
      size: [number, number],
      band: number,
      format: string,
      quality?: number,
    ) => {
      // A roughness-only map is marked in its data URL's parameters.
      const sources = sheets.map(
        (f) =>
          "data:image/png;" +
          (f.endsWith("_Roughness.png") ? "roughness=1;" : "") +
          "base64," +
          readFileSync(resolve(root, f)).toString("base64"),
      );
      const url = await page.evaluate(
        async ({ sources, size, band, format, quality }) => {
          const canvas = document.createElement("canvas");
          [canvas.width, canvas.height] = size;
          const g = canvas.getContext("2d")!;
          for (const [i, source] of sources.entries()) {
            const blob = await (await fetch(source)).blob();
            let from: CanvasImageSource = await createImageBitmap(blob, {
              colorSpaceConversion: "none",
              premultiplyAlpha: "none",
            });
            let w = (from as ImageBitmap).width,
              h = (from as ImageBitmap).height;
            // Halve in steps: one large reduction skips texels.
            while (w / 2 >= size[0] && h / 2 >= band) {
              const step = document.createElement("canvas");
              step.width = w / 2;
              step.height = h / 2;
              const s = step.getContext("2d")!;
              s.imageSmoothingQuality = "high";
              s.drawImage(from, 0, 0, step.width, step.height);
              from = step;
              w /= 2;
              h /= 2;
            }
            g.imageSmoothingQuality = "high";
            g.drawImage(from, 0, 0, w, h, 0, i * band, size[0], band);
            // A roughness map alone becomes occlusion 1, roughness, metal 0.
            if (source.includes("roughness")) {
              const d = g.getImageData(0, i * band, size[0], band);
              for (let k = 0; k < d.data.length; k += 4) {
                d.data[k + 1] = d.data[k];
                d.data[k] = 255;
                d.data[k + 2] = 0;
              }
              g.putImageData(d, 0, i * band);
            }
          }
          const url = canvas.toDataURL(format, quality);
          return url.slice(url.indexOf(",") + 1);
        },
        { sources, size, band, format, quality },
      );
      return new Uint8Array(Buffer.from(url, "base64"));
    };
    const height = atlasSize.band * bands.length;
    out.set(
      textureDir + "atlas.jpg",
      await encode(
        bands.map(([, f]) => f + "_BaseColor.png"),
        [atlasSize.width, height],
        atlasSize.band,
        "image/jpeg",
        0.85,
      ),
    );
    out.set(
      textureDir + "atlas_normal.jpg",
      await encode(
        bands.map(([, f]) => f + "_Normal.png"),
        [atlasSize.width, height],
        atlasSize.band,
        "image/jpeg",
        0.88,
      ),
    );
    // Occlusion, roughness and metalness, as the sheets pack them.
    out.set(
      textureDir + "atlas_orm.jpg",
      await encode(
        bands.map(([, f]) =>
          existsSync(resolve(root, f + "_ORM.png"))
            ? f + "_ORM.png"
            : f + "_Roughness.png",
        ),
        [atlasSize.width, height],
        atlasSize.band,
        "image/jpeg",
        0.88,
      ),
    );
    out.set(
      textureDir + "vine.png",
      await encode(
        [village + "T_VineLeaf_png.png"],
        [256, 256],
        256,
        "image/png",
      ),
    );
  } finally {
    await browser.close();
  }
  return out;
}
async function main() {
  const only = process.argv.slice(2).filter((x) => !x.startsWith("-"));
  for (const kit of kits) {
    if (only.length && !only.includes(kit.id)) continue;
    let made = assemble(kit);
    if (kit.simplify) made = await reduce(made, kit.simplify, kit.merge);
    const glb = kitGlb(kit, made);
    const { dropped, groups } = made;
    const target = resolve(root, "assets", kitPath(kit));
    mkdirSync(dirname(target), { recursive: true });
    const same =
      existsSync(target) && Buffer.compare(readFileSync(target), glb) === 0;
    if (!same) writeFileSync(target, glb);
    const tris = [...groups.values()].reduce((s, g) => s + g.length, 0);
    console.log(
      `${same ? "same " : "wrote"} ${kitPath(kit)} ${glb.length} bytes, ${tris} triangles, ${groups.size} materials${dropped ? ", dropped " + dropped : ""}`,
    );
  }
  if (process.argv.includes("--textures"))
    for (const [path, file] of await writeTextures()) {
      const target = resolve(root, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, file);
      console.log("wrote " + path + " " + file.length + " bytes");
    }
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)
  await main();
