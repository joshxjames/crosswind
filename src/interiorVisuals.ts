import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PointLight,
  StandardMaterial,
  TransformNode,
  Vector3,
  type AbstractMesh,
  type Material,
  type Scene,
} from "@babylonjs/core";
import { hdrMaterial, lightSource } from "./glow";
import type { Library } from "./assets";
import type { Effects } from "./effects";
import {
  features,
  glows,
  installFurnishing,
  lamps,
  props,
  cauldron,
  type Feature,
} from "./interiors";
import { brewing, herbs } from "./witch";
import { IRON, OAK } from "./architecture";

// What Shop Row draws beyond its boxes (src/interiors.ts): the furniture
// models, glowing fire, coals and jars, the witch's cauldron and hanging
// herbs, the shop signs and the lamps; the rooftop herbs of the witch's
// errand; and the moment her draught is drunk. The walls, floors and stairs
// are drawn with the rest of the world.
type Tools = {
  library: Library;
  paint: (colour: string) => Material;
  glow: (colour: string) => Material;
  cast: (m: AbstractMesh) => void;
  light: (
    at: { x: number; y: number; z: number },
    o: {
      colour?: [number, number, number];
      range?: number;
      intensity?: number;
    },
  ) => PointLight | undefined;
  effects: Effects;
};
export function interiorVisuals(scene: Scene, t: Tools) {
  // The models' collision, now the world's boxes have been drawn.
  installFurnishing();
  const root = new TransformNode("shopRow", scene);
  for (const p of props) {
    let model: TransformNode;
    try {
      model = t.library.spawn(p.model);
    } catch {
      continue;
    }
    model.parent = root;
    model.position.set(p.x, p.y, p.z);
    model.rotation.y = p.yaw;
    if (p.scale) model.scaling.setAll(p.scale);
    for (const m of model.getChildMeshes(false)) {
      m.isPickable = false;
      m.receiveShadows = true;
      t.cast(m);
    }
  }
  // Glowing boxes, merged by colour.
  const lit = new Map<string, Mesh[]>();
  for (const b of glows) {
    const m = MeshBuilder.CreateBox(
      "shopGlow",
      { width: b.w, height: b.h, depth: b.d },
      scene,
    );
    m.position.set(b.x, b.y, b.z);
    lit.set(b.colour, [...(lit.get(b.colour) ?? []), m]);
  }
  const glowing: Mesh[] = [];
  for (const [colour, group] of lit) {
    const merged =
      group.length > 1 ? Mesh.MergeMeshes(group, true, true)! : group[0];
    merged.material = t.glow(colour);
    merged.isPickable = false;
    glowing.push(merged);
  }
  // Herbs hung to dry: a bundle of stems tied at the top with a string up
  // to the beam. On the ground they are a little bush.
  const herbParts = new Map<string, Mesh[]>();
  const add = (colour: string, m: Mesh) =>
    herbParts.set(colour, [...(herbParts.get(colour) ?? []), m]);
  const draw = (f: Feature, i: number) => {
    if (f.kind === "herbs") {
      const hanging = f.y > 1;
      const bundle = MeshBuilder.CreateCylinder(
        "herb",
        {
          diameterTop: hanging ? 0.07 : 0.5,
          diameterBottom: hanging ? 0.26 : 0.3,
          height: hanging ? 0.42 : 0.55,
          tessellation: 7,
        },
        scene,
      );
      bundle.position.set(f.x, f.y, f.z);
      bundle.rotation.y = i * 1.3;
      add(f.tint, bundle);
      if (hanging) {
        const string = MeshBuilder.CreateBox(
          "string",
          { width: 0.015, height: 0.4, depth: 0.015 },
          scene,
        );
        string.position.set(f.x, f.y + 0.41, f.z);
        add("#cfa66b", string);
      }
    }
  };
  features.forEach(draw);
  for (const [colour, group] of herbParts) {
    const merged = Mesh.MergeMeshes(group, true, true)!;
    merged.material = t.paint(colour);
    merged.isPickable = false;
    t.cast(merged);
  }
  // The cauldron: a black iron pot on three legs, its brew glowing.
  const pot = MeshBuilder.CreateSphere(
    "cauldron",
    { diameter: cauldron.r * 2, segments: 18, slice: 0.62 },
    scene,
  );
  pot.rotation.x = Math.PI;
  pot.scaling.y = 0.95;
  pot.position.set(cauldron.x, 0.78, cauldron.z);
  pot.material = t.paint(IRON);
  const rim = MeshBuilder.CreateTorus(
    "cauldronRim",
    { diameter: cauldron.r * 1.62, thickness: 0.07, tessellation: 28 },
    scene,
  );
  rim.position.set(cauldron.x, 0.84, cauldron.z);
  rim.material = t.paint(IRON);
  for (let k = 0; k < 3; k++) {
    const leg = MeshBuilder.CreateBox(
      "leg",
      { width: 0.06, height: 0.34, depth: 0.06 },
      scene,
    );
    const a = (k * Math.PI * 2) / 3;
    leg.position.set(
      cauldron.x + Math.cos(a) * 0.36,
      0.17,
      cauldron.z + Math.sin(a) * 0.36,
    );
    leg.material = t.paint(IRON);
  }
  for (const m of [pot, rim]) {
    m.isPickable = false;
    t.cast(m);
  }
  const brew = MeshBuilder.CreateDisc(
    "brew",
    { radius: cauldron.r * 0.78, tessellation: 28 },
    scene,
  );
  brew.rotation.x = Math.PI / 2;
  brew.position.set(cauldron.x, 0.83, cauldron.z);
  // The brew and the herbs glow over 1, so they bloom (src/glow.ts).
  const brewLook = hdrMaterial(new StandardMaterial("brew", scene));
  brewLook.disableLighting = true;
  brewLook.emissiveColor = Color3.FromHexString("#59ff7a");
  brew.material = brewLook;
  brew.isPickable = false;
  lightSource(brew);
  // Signs: a painted board on an iron bracket over each door.
  for (const f of features) {
    if (f.kind !== "sign") continue;
    const across = f.facing === "n" || f.facing === "s";
    const board = MeshBuilder.CreatePlane(
      "sign",
      { width: 1.7, height: 0.62, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    board.position.set(f.x, f.y, f.z);
    board.rotation.y = { n: Math.PI, s: 0, e: -Math.PI / 2, w: Math.PI / 2 }[
      f.facing
    ];
    const texture = new DynamicTexture(
      "signText",
      { width: 512, height: 188 },
      scene,
      true,
    );
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = f.tint;
    ctx.fillRect(0, 0, 512, 188);
    ctx.strokeStyle = "#d8b66a";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 168);
    ctx.fillStyle = "#f1dfb0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 58;
    do ctx.font = "bold " + size-- + "px Georgia, serif";
    while (ctx.measureText(f.text).width > 450 && size > 20);
    ctx.fillText(f.text, 256, 96);
    texture.update();
    texture.hasAlpha = false;
    const look = new StandardMaterial("signLook", scene);
    look.diffuseTexture = texture;
    look.emissiveColor = new Color3(0.18, 0.16, 0.12);
    look.specularColor = Color3.Black();
    look.backFaceCulling = false;
    board.material = look;
    board.isPickable = false;
    // Hung from a bracket out of the wall, above the board.
    const out = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] }[f.facing];
    const bracket = MeshBuilder.CreateBox(
      "bracket",
      across
        ? { width: 1.9, height: 0.06, depth: 0.06 }
        : { width: 0.06, height: 0.06, depth: 1.9 },
      scene,
    );
    bracket.position.set(f.x + out[0] * 0.02, f.y + 0.4, f.z + out[1] * 0.02);
    bracket.material = t.paint(IRON);
    const frame = MeshBuilder.CreateBox(
      "signFrame",
      across
        ? { width: 1.78, height: 0.7, depth: 0.04 }
        : { width: 0.04, height: 0.7, depth: 1.78 },
      scene,
    );
    frame.position.set(f.x - out[0] * 0.03, f.y, f.z - out[1] * 0.03);
    frame.material = t.paint(OAK);
    t.cast(frame);
  }
  // Lamps: warm light in each room, green in the witch's. The budget of
  // point lights is shared with the town's torches, so some may go dark.
  const lights = lamps
    .map((l) => ({
      l,
      light: t.light(l, { colour: l.colour, range: l.range, intensity: 5 }),
    }))
    .filter((x) => x.light);
  const green = lights.find(
    (x) => x.l.colour[1] > 0.9 && x.l.colour[0] < 0.5,
  )?.light;
  // The rooftop herbs of the witch's errand: a glowing sprig that turns
  // and bobs, shown while it is still to gather.
  const sprigLook = hdrMaterial(new StandardMaterial("sprig", scene));
  sprigLook.disableLighting = true;
  sprigLook.emissiveColor = Color3.FromHexString("#8dff7a").scale(1.35);
  const sprigs = herbs.map((h, i) => {
    const holder = new TransformNode("sprig" + i, scene);
    holder.position.set(h.x, h.y, h.z);
    for (let k = 0; k < 5; k++) {
      const leaf = MeshBuilder.CreateBox(
        "leaf",
        { width: 0.05, height: 0.42, depth: 0.14 },
        scene,
      );
      leaf.parent = holder;
      leaf.position.y = 0.22;
      leaf.rotation.set(0.45, (k * Math.PI * 2) / 5, 0);
      leaf.material = sprigLook;
      leaf.isPickable = false;
      lightSource(leaf);
    }
    const halo = MeshBuilder.CreateSphere(
      "halo",
      { diameter: 0.9, segments: 10 },
      scene,
    );
    halo.parent = holder;
    halo.position.y = 0.3;
    const haloLook = new StandardMaterial("halo", scene);
    haloLook.disableLighting = true;
    haloLook.emissiveColor = Color3.FromHexString("#59ff7a");
    haloLook.alpha = 0.16;
    halo.material = haloLook;
    halo.isPickable = false;
    holder.setEnabled(false);
    return holder;
  });
  // The draught drunk: mist wells up round the player, rushes in and bursts
  // green, the cauldron flares, and a green light swells and fades.
  let seen: number | undefined,
    flash: PointLight | undefined,
    motes = 0;
  const start = performance.now();
  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now(),
      s = (now - start) / 1000;
    brewLook.emissiveColor.set(
      0.42 + 0.11 * Math.sin(s * 3.1),
      1.45 + 0.08 * Math.sin(s * 2.3),
      0.62 + 0.08 * Math.sin(s * 4.3),
    );
    brew.position.y = 0.83 + 0.008 * Math.sin(s * 2.3);
    if (green)
      green.intensity = 4.4 + 0.9 * Math.sin(s * 2.7) + 0.4 * Math.sin(s * 7.9);
    sprigs.forEach((sprig, i) => {
      const on = !!brewing.herbs[i];
      if (sprig.isEnabled() !== on) sprig.setEnabled(on);
      if (on) {
        sprig.rotation.y = s * 0.9 + i;
        sprig.position.y = herbs[i].y + 0.08 + 0.06 * Math.sin(s * 2 + i);
      }
    });
    // A wisp off the brew now and then.
    if (now > motes) {
      motes = now + 900;
      t.effects.burst("motes", { x: cauldron.x, y: 1.0, z: cauldron.z }, 3);
    }
    const m = brewing.moment;
    if (m && m.at !== seen) {
      seen = m.at;
      const core = { x: m.x, y: m.y + 1.1, z: m.z };
      t.effects.burst("gather", core, 70);
      t.effects.burst("gatherMist", core, 24);
      t.effects.burst("pinch", core, 2);
      t.effects.burst("motes", { x: cauldron.x, y: 1, z: cauldron.z }, 40);
      flash?.dispose();
      flash = new PointLight(
        "draught",
        new Vector3(core.x, core.y, core.z),
        scene,
      );
      flash.diffuse = new Color3(0.35, 1, 0.45);
      flash.range = 12;
      flash.intensity = 0;
    }
    if (m && flash) {
      const age = (now - m.at) / 1000;
      if (age > 0.55 && age < 0.62) {
        const core = { x: m.x, y: m.y + 1.1, z: m.z };
        t.effects.burst("flare", core, 3);
        t.effects.burst("shock", core, 60);
        t.effects.burst("scatter", core, 24);
        t.effects.burst("motes", core, 50);
      }
      flash.intensity =
        age < 0.6 ? age * 30 : Math.max(0, 18 * (1 - (age - 0.6) / 3));
      if (age > 4) {
        flash.dispose();
        flash = undefined;
      }
    }
  });
  return { glowing, sprigs };
}
