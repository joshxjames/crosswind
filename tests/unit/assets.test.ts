import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  Builder,
  FLOAT,
  USHORT,
  read,
  values,
  write,
} from "../../tools/asset-pipeline/glb.ts";
import {
  bounds,
  dimensions,
  modelGlb,
  simplify,
  surfaces,
  type Source,
} from "../../tools/asset-pipeline/model.ts";
import { dressingIds, sources } from "../../tools/asset-pipeline/sources.ts";
import { humanoidGlb } from "../../tools/asset-pipeline/humanoid.ts";
import { buildAll, sha256 } from "../../tools/asset-pipeline/build.ts";
import {
  budgetFor,
  budgets,
  jointNames,
  validateManifest,
  validateModel,
  type Manifest,
} from "../../tools/asset-pipeline/validate.ts";
import { clips } from "../../src/clips";
import { makeRig, names, parents, restPose, solve } from "../../src/skeleton";
import { imported } from "../../tools/asset-pipeline/imported";
import { kits } from "../../tools/asset-pipeline/kits";
import { sample } from "../../src/animator";
import { barrels, gate, pushables } from "../../src/props";
import { bots, crates } from "../../src/combat";
import { movers } from "../../src/rides";
import { cell } from "../../src/pool";
import manifestFile from "../../assets/manifest.json";

const built = buildAll();
const entry = (id: string) => built.manifest.assets.find((a) => a.id === id)!;
const file = (id: string) => built.models.get(entry(id).model)!;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

it("writes and reads binary glTF with aligned, bounded accessors", () => {
  const b = new Builder();
  const at = b.accessor([0, 1, 2, -3, 4.5, 6], "VEC3");
  const index = b.accessor([0, 1, 1], "SCALAR", USHORT);
  const after = b.accessor([7], "SCALAR");
  b.node({ name: "a" });
  b.node({ name: "b" }, 0);
  const doc = read(b.finish());
  expect(doc.json.asset.version).toBe("2.0");
  expect(values(doc, at)).toEqual([0, 1, 2, -3, 4.5, 6]);
  expect(values(doc, index)).toEqual([0, 1, 1]);
  expect(values(doc, after)).toEqual([7]);
  expect(doc.json.accessors[at]).toMatchObject({
    componentType: FLOAT,
    count: 2,
    min: [-3, 1, 2],
    max: [0, 4.5, 6],
  });
  for (const v of doc.json.bufferViews as { byteOffset: number }[])
    expect(v.byteOffset % 4).toBe(0);
  expect(doc.json.scenes[0].nodes).toEqual([0]);
  expect(doc.json.nodes[0].children).toEqual([1]);
  expect(doc.bin.length).toBe(doc.json.buffers[0].byteLength);
});
it("rejects files that are not valid binary glTF", () => {
  const good = write(read(file("weapon.sword")).json, new Uint8Array(8));
  expect(() => read(new Uint8Array(4))).toThrow("Not a GLB");
  expect(() => read(good.slice(0, -4))).toThrow("length");
  const version = good.slice();
  version[4] = 1;
  expect(() => read(version)).toThrow("version");
  const text = new TextEncoder().encode("glTF but not really a model at all");
  expect(() => read(text)).toThrow();
});
it("builds box models as outward, counter-clockwise glTF surfaces", () => {
  const source: Source = {
    id: "prop.test",
    category: "props",
    description: "",
    parts: [
      { at: [1, 2, 3], size: [2, 4, 6], colour: "#ff0000" },
      { at: [0, 0, 0], size: [1, 1, 1], colour: "#00ff00", pitch: 0.5 },
    ],
  };
  const s = surfaces(source.parts);
  expect([...s.keys()]).toEqual(["#ff0000", "#00ff00"]);
  const red = s.get("#ff0000")!;
  expect(red.positions.length).toBe(6 * 4 * 3);
  expect(red.indices.length).toBe(36);
  // X is mirrored for glTF's right-handed space.
  const xs = red.positions.filter((_, i) => i % 3 === 0);
  expect([Math.min(...xs), Math.max(...xs)]).toEqual([-2, 0]);
  expect(dimensions([source.parts[0]])).toEqual([2, 4, 6]);
  expect(bounds([source.parts[0]])).toEqual({ min: [0, 0, 0], max: [2, 4, 6] });
  // A pitched box spreads along Y and Z, not X.
  const tilted = dimensions([source.parts[1]]);
  expect(tilted[0]).toBe(1);
  expect(tilted[1]).toBeGreaterThan(1.3);
  const doc = read(modelGlb(source));
  expect(doc.json.materials.map((m) => m.name)).toEqual(["#ff0000", "#00ff00"]);
  expect(
    (
      doc.json.materials[0] as {
        pbrMetallicRoughness: { baseColorFactor: number[] };
      }
    ).pbrMetallicRoughness.baseColorFactor,
  ).toEqual([1, 0, 0, 1]);
});
it("produces every model within the contract", () => {
  expect(built.manifest.assets.map((a) => a.id)).toEqual([
    "weapon.sword",
    "weapon.dagger",
    "weapon.bow",
    "prop.shield",
    "prop.cell",
    "prop.butt",
    "prop.lift",
    "prop.raft",
    "prop.portcullis",
    "prop.logs",
    "prop.stones",
    "prop.ingots",
    "prop.sacks",
    "prop.ore",
    ...dressingIds,
    "character.humanoid",
    "character.ranger",
    "character.rangerf",
    "character.peasant",
    "character.peasantf",
    ...kits.map((k) => k.id),
    "building.village",
  ]);
  expect(validateManifest(built.manifest, built.models, sha256)).toEqual([]);
  for (const a of built.manifest.assets) {
    // Only the imported characters and props come from outside, all
    // under CC0.
    const kit = kits.some((k) => k.id === a.id) || a.id === "building.village";
    expect(a.licence, a.id).toMatch(
      imported.some((c) => c.id === a.id)
        ? /^CC0 1\.0.*Quaternius/
        : kit
          ? /^CC0 1\.0/
          : /Original work/,
    );
    expect(a.provenance.length, a.id).toBeGreaterThan(20);
    expect(a.bytes, a.id).toBeLessThanOrEqual(budgetFor(a));
    // Generated models are built from quads.
    if (!imported.some((c) => c.id === a.id) && !kit)
      expect(a.triangles % 2, a.id).toBe(0);
  }
  expect(built.manifest).toMatchObject({
    units: "metres",
    up: "+Y",
    forward: "+Z",
  });
});
it("dresses each prop to exactly fill its gameplay collision box", () => {
  for (const [id, body] of [
    ["prop.barrel", barrels[0]],
    ["prop.crate", pushables[0]],
    ["prop.cell", cell.box],
    ["prop.dummy", bots[0]],
    ["prop.butt", crates[0]],
    ["prop.lift", movers[0].box],
    ["prop.raft", movers[1].box],
    ["prop.portcullis", gate],
  ] as const) {
    const e = entry(id);
    expect(e.collision?.size, id).toEqual([body.w, body.h, body.d]);
    expect(e.dimensions, id).toEqual([body.w, body.h, body.d]);
    // The origin is the centre of the base.
    const at = values(read(file(id)), 0).filter((_, i) => i % 3 === 1);
    expect(Math.min(...surfaceYs(id)), id).toBeCloseTo(0);
    expect(at.length).toBeGreaterThan(0);
  }
  function surfaceYs(id: string) {
    const doc = read(file(id));
    return (
      doc.json.meshes[0] as {
        primitives: { attributes: { POSITION: number } }[];
      }
    ).primitives.flatMap((p) =>
      values(doc, p.attributes.POSITION).filter((_, i) => i % 3 === 1),
    );
  }
});
it("gives weapons a grip at the origin and their other sockets", () => {
  for (const s of sources.filter((x) => x.category === "weapons")) {
    expect(s.sockets?.grip, s.id).toEqual([0, 0, 0]);
    const names = read(file(s.id)).json.nodes.map((n) => n.name);
    for (const socket of Object.keys(s.sockets!))
      expect(names, s.id).toContain("socket:" + socket);
    // The business end points along +Z. The bow is held across the aim,
    // with its string behind the grip.
    const b = bounds(s.parts);
    if (s.id !== "weapon.bow")
      expect(b.max[2], s.id).toBeGreaterThan(-b.min[2]);
  }
  // No guns: only blades and the bow.
  expect(sources.filter((x) => x.category === "weapons").length).toBe(3);
});
it("builds cylinders as closed, outward surfaces", () => {
  const ring: Source = {
    id: "prop.test",
    category: "props",
    description: "",
    parts: [
      {
        at: [0, 0.5, 0],
        size: [1, 1, 0.6],
        colour: "#ff0000",
        shape: "cylinder",
        segments: 8,
      },
      {
        at: [0, 0, 0],
        size: [1, 1, 1],
        colour: "#00ff00",
        shape: "cylinder",
        segments: 8,
        taper: 0,
        pitch: Math.PI / 2,
        yaw: Math.PI / 2,
      },
    ],
  };
  const s = surfaces(ring.parts);
  // Sides and two fanned caps, or one cap and a point for a cone.
  expect(s.get("#ff0000")!.indices.length / 3).toBe(4 * 8 - 4);
  expect(s.get("#00ff00")!.indices.length / 3).toBe(2 * 8 - 2);
  expect(dimensions([ring.parts[0]])).toEqual([1, 1, 0.6]);
  // A cone laid along X: its length runs across X.
  expect(dimensions([ring.parts[1]])[0]).toBeCloseTo(1);
  const glb = modelGlb(ring);
  expect(
    validateModel(glb, {
      ...entry("prop.hay"),
      triangles: 4 * 8 - 4 + (2 * 8 - 2),
      dimensions: dimensions(ring.parts),
      sockets: {},
    }),
  ).toEqual([]);
});
it("generates simpler stand-ins only where they help", () => {
  const butt = entry("prop.butt");
  expect(butt.lods.length).toBe(1);
  expect(butt.lods[0].triangles).toBeLessThan(butt.triangles);
  expect(butt.lods[0].distance).toBeGreaterThan(10);
  expect(entry("weapon.sword").lods).toEqual([]);
  expect(simplify(sources[0].parts.slice(0, 1))).toBeUndefined();
  const lift = sources.find((s) => s.id === "prop.lift")!;
  expect(simplify(lift.parts)!.length).toBeLessThan(lift.parts.length);
});
it("imports the CC0 props whole, textured from one atlas", () => {
  for (const k of kits) {
    const e = entry(k.id);
    // Credited to their authors, in metres, standing on the origin.
    expect(e.source, k.id).toMatch(
      k.pack === "hexagon" ? /Kay Lousberg/ : /Quaternius/,
    );
    expect(e.category).toBe("props");
    expect(Math.max(...e.dimensions), k.id).toBeLessThan(4);
    expect(e.bytes, k.id).toBeLessThanOrEqual(budgets.imported);
    // Textured materials name the atlas or the ivy, and the files go with
    // the model.
    for (const m of e.materials)
      expect(m, k.id).toMatch(/^#[0-9a-f]{6}(@(atlas|cloth|vine))?$/);
    const textured = e.materials.filter((m) => m.includes("@"));
    expect(e.textures?.length ?? 0, k.id).toBe(
      textured.some((m) => /@(atlas|cloth)/.test(m))
        ? 3
        : textured.length
          ? 1
          : 0,
    );
  }
  // The town repeats these hundreds of times: they are kept light.
  for (const id of [
    "prop.cask",
    "prop.sack",
    "prop.torch",
    "prop.lantern",
    "prop.cratestack",
  ])
    expect(entry(id).triangles, id).toBeLessThan(1000);
});
it("exports the humanoid with the documented skeleton, skin and clips", () => {
  const doc = read(humanoidGlb()),
    e = entry("character.humanoid");
  expect(validateModel(file("character.humanoid"), e)).toEqual([]);
  const skin = doc.json.skins![0] as { joints: number[] };
  const joint = (name: string) =>
    doc.json.nodes[
      skin.joints[names.indexOf(name as (typeof names)[number])]
    ] as {
      name: string;
      translation: number[];
      children?: number[];
    };
  expect(skin.joints.map((j) => doc.json.nodes[j].name)).toEqual([...names]);
  expect(jointNames).toEqual([...names]);
  // Rest offsets, with X mirrored for glTF.
  const rig = makeRig();
  expect(joint("Hips").translation).toEqual([0, 0.93, 0]);
  expect(joint("RightUpperArm").translation[0]).toBeCloseTo(-rig.offsets[8][0]);
  names.forEach((name, i) => {
    if (parents[i] < 0) return;
    expect(joint(names[parents[i]]).children, name).toContain(skin.joints[i]);
  });
  expect(e.animations).toEqual(Object.keys(clips));
  expect(e.dimensions[1]).toBeCloseTo(1.81, 1);
  expect(doc.json.extras).toMatchObject({ skeleton: "crosswind-humanoid-17" });
});
it("stores each clip so that it plays back as the game samples it", () => {
  const doc = read(humanoidGlb()),
    rig = makeRig();
  const skin = doc.json.skins![0] as { joints: number[] };
  type Animation = {
    name: string;
    samplers: { input: number; output: number }[];
    channels: { sampler: number; target: { node: number; path: string } }[];
    extras: { loop: boolean };
  };
  const animations = doc.json.animations as Animation[];
  for (const name of ["run", "crouch", "roll", "light1"]) {
    const a = animations.find((x) => x.name === name)!,
      clip = clips[name];
    const times = values(doc, a.samplers[0].input);
    expect(times[0]).toBe(0);
    expect(times.at(-1)).toBeCloseTo(
      clip.loop && clip.tracks.length > 1
        ? clip.seconds
        : clip.tracks.at(-1)!.t * clip.seconds,
    );
    expect(a.extras.loop).toBe(clip.loop);
    expect(a.channels.length).toBe(names.length + 1);
    // Rebuild the pose at the second key from the file and compare joint
    // positions with the game's own sampling, undoing the X mirror.
    const key = 1;
    const pose = restPose();
    for (const c of a.channels) {
      const out = values(doc, a.samplers[c.sampler].output);
      const bone = skin.joints.indexOf(c.target.node);
      if (c.target.path === "rotation") {
        const [x, y, z, w] = out.slice(key * 4, key * 4 + 4);
        pose.q[bone] = [x, -y, -z, w];
      } else {
        const [x, y, z] = out.slice(key * 3, key * 3 + 3);
        pose.root = [
          -x - rig.offsets[0][0],
          y - rig.offsets[0][1],
          z - rig.offsets[0][2],
        ];
      }
    }
    const expected = restPose();
    sample(clip, clip.tracks[key].t, rig, expected);
    const got = solve(rig, pose),
      want = solve(rig, expected);
    got.at.forEach((p, i) =>
      p.forEach((v, axis) =>
        expect(v, name + " " + names[i]).toBeCloseTo(want.at[i][axis], 4),
      ),
    );
  }
});
it("catches broken models and manifests", () => {
  const sword = entry("weapon.sword");
  const barrel = built.manifest.assets.findIndex((a) => a.id === "prop.barrel");
  const butt = built.manifest.assets.findIndex((a) => a.id === "prop.butt");
  const problems = (
    change: (m: Manifest, files: Map<string, Uint8Array>) => void,
  ) => {
    const m = clone(built.manifest),
      files = new Map(built.models);
    change(m, files);
    return validateManifest(m, files, sha256).join("\n");
  };
  expect(problems((m) => (m.assets[0].licence = " "))).toMatch(/no licence/);
  expect(problems((m) => (m.assets[0].provenance = ""))).toMatch(/provenance/);
  expect(problems((m) => (m.assets[1].id = m.assets[0].id))).toMatch(
    /duplicate id/,
  );
  expect(problems((m) => (m.assets[0].scale = 100))).toMatch(/scale must be 1/);
  expect(problems((m) => (m.units = "centimetres"))).toMatch(/metres/);
  expect(problems((m) => (m.assets[0].dimensions[2] = 9))).toMatch(
    /dimension z/,
  );
  expect(problems((m) => (m.assets[0].triangles = 2))).toMatch(
    /triangle count/,
  );
  expect(
    problems((m) => (m.assets[barrel].collision!.size = [1, 1, 1])),
  ).toMatch(/collision box/);
  expect(problems((m) => (m.assets[0].sockets.pommel = [0, 0, -0.2]))).toMatch(
    /missing socket pommel/,
  );
  expect(problems((_, f) => f.delete(sword.model))).toMatch(/file is missing/);
  expect(problems((m) => (m.assets[butt].lods[0].triangles = 999))).toMatch(
    /not simpler/,
  );
  // Tamper with the file itself: reversed winding, then a changed byte.
  const doc = read(file("weapon.sword"));
  const view = (doc.json.bufferViews as { byteOffset: number }[])[2];
  const bin = doc.bin.slice(),
    data = new DataView(bin.buffer);
  const first = data.getUint16(view.byteOffset + 2, true);
  data.setUint16(
    view.byteOffset + 2,
    data.getUint16(view.byteOffset + 4, true),
    true,
  );
  data.setUint16(view.byteOffset + 4, first, true);
  const reversed = write(doc.json, bin);
  expect(validateModel(reversed, sword).join()).toMatch(
    /winds against its normal/,
  );
  expect(problems((_, f) => f.set(sword.model, reversed))).toMatch(
    /hash differs/,
  );
  expect(validateModel(new Uint8Array(30), sword)).toEqual([
    "weapon.sword: Not a GLB file",
  ]);
  // A skin whose weights do not add up.
  const figure = read(humanoidGlb());
  const prim = (
    figure.json.meshes[0] as {
      primitives: { attributes: { WEIGHTS_0: number } }[];
    }
  ).primitives[0];
  const weights = figure.json.bufferViews[
    (figure.json.accessors[prim.attributes.WEIGHTS_0] as { bufferView: number })
      .bufferView
  ] as { byteOffset: number };
  const skinned = figure.bin.slice();
  new DataView(skinned.buffer).setFloat32(weights.byteOffset, 0.25, true);
  expect(
    validateModel(
      write(figure.json, skinned),
      entry("character.humanoid"),
    ).join(),
  ).toMatch(/weights do not sum to one/);
  // Each case validates the whole manifest, the imported props included.
}, 30000);
it("is deterministic and matches the files in the repository", () => {
  const again = buildAll();
  expect([...again.files.keys()]).toEqual([...built.files.keys()]);
  for (const [path, bytes] of built.files) {
    expect(sha256(again.files.get(path)!), path).toBe(sha256(bytes));
    const committed = readFileSync(resolve(__dirname, "../..", path));
    expect(sha256(new Uint8Array(committed)), path + " is out of date").toBe(
      sha256(bytes),
    );
  }
  expect(manifestFile).toEqual(clone(built.manifest));
  const register = new TextDecoder().decode(
    built.files.get("docs/ASSET_LICENSES.md"),
  );
  for (const a of built.manifest.assets)
    expect(register).toContain("| " + a.id + " |");
  expect(register).toMatch(
    /Third-party assets\n\nThe character models character\.ranger/,
  );
  expect(register).toMatch(/CC0 1\.0 Universal/);
  expect(register).toMatch(/quaternius\.com\/packs\/universalbasecharacters/);
  expect(register).toMatch(
    /quaternius\.com\/packs\/modularcharacteroutfitsfantasy/,
  );
});
it("lists each imported character with its textures and checks them", () => {
  for (const c of imported) {
    const e = entry(c.id);
    expect(e.skeleton).toBe("crosswind-humanoid-17-fingers");
    expect(e.bytes).toBeLessThanOrEqual(budgets.character);
    expect(e.textures!.length).toBeGreaterThan(3);
    expect(e.provenance).toContain("Retargeted");
    expect(e.source).toMatch(/quaternius\.com/);
    // Textures stay small: the single-file edition carries them all.
    for (const t of e.textures!)
      expect(t.bytes, t.path).toBeLessThan(400 * 1024);
  }
  const all = new Set(
    imported.flatMap((c) => entry(c.id).textures!.map((t) => t.path)),
  );
  const total = [...all].reduce(
    (sum, path) =>
      sum + readFileSync(resolve(__dirname, "../../assets", path)).length,
    0,
  );
  expect(total).toBeLessThan(2.2 * 1024 * 1024);
  const problems = (
    change: (m: Manifest, files: Map<string, Uint8Array>) => void,
  ) => {
    const m = clone(built.manifest),
      files = new Map(built.models);
    change(m, files);
    return validateManifest(m, files, sha256).join("\n");
  };
  const ranger = built.manifest.assets.findIndex(
    (a) => a.id === "character.ranger",
  );
  const texture = built.manifest.assets[ranger].textures![0].path;
  expect(problems((_, f) => f.delete(texture))).toMatch(
    /texture file is missing/,
  );
  expect(problems((_, f) => f.set(texture, new Uint8Array(4)))).toMatch(
    /texture differs/,
  );
  expect(problems((m) => m.assets[ranger].textures!.pop())).toMatch(
    /not listed/,
  );
  expect(
    problems((m) => (m.assets[ranger].skeleton = "crosswind-humanoid-17")),
  ).toMatch(/skeleton differs/);
});
it("keeps the village kit and its textures within their budgets", () => {
  const village = entry("building.village");
  expect(village.bytes).toBeLessThanOrEqual(budgets.buildings);
  const textures = village.textures ?? [];
  // Colour, normal and packed maps for plaster, wood and stone.
  expect(textures.map((t) => t.path.split("/").pop()).sort()).toEqual(
    ["plaster", "stone", "wood"]
      .flatMap((s) => ["base", "normal", "orm"].map((m) => `${s}_${m}.jpg`))
      .sort(),
  );
  // Inlined in the single-file edition, so kept small: under 768 KB in all.
  const total = textures.reduce((sum, t) => sum + t.bytes, 0);
  expect(total).toBeLessThan(768 * 1024);
  for (const t of textures) {
    const file = built.models.get(t.path)!;
    // A baseline JPEG no larger than 1024 px a side.
    expect([file[0], file[1]], t.path).toEqual([0xff, 0xd8]);
    let at = 2;
    while (at < file.length && !(file[at] === 0xff && file[at + 1] === 0xc0))
      at += 2 + ((file[at + 2] << 8) | file[at + 3]);
    const height = (file[at + 5] << 8) | file[at + 6],
      width = (file[at + 7] << 8) | file[at + 8];
    expect(Math.max(width, height), t.path).toBeLessThanOrEqual(1024);
    expect(width, t.path).toBe(height);
  }
});
