import {
  Color3,
  Mesh,
  PBRMaterial,
  Texture,
  type AbstractMesh,
  type Scene,
} from "@babylonjs/core";
import { bounds } from "./architecture";
import {
  Facades,
  kitSets,
  parseKit,
  type Geo,
  type KitSet,
  type Layer,
} from "./facades";
import { Lamplight, windowGlow } from "./materials";
import { weather } from "./weathering";
import { applyPacked } from "./packed";
import { sight } from "./sight";
import { finish } from "./chores";
import type { Box } from "./world";

// Runtime side of the village kit (src/facades.ts): loads the module file
// and its textures, makes one material per texture set and draws house
// fronts. Walls, glazing and corner posts of a whole chunk share one mesh
// per set; the finer pieces (window frames, shutters, doors) are built per
// house only while the eye is within a few dozen metres of it. Vite resolves the
// files, so they follow the base path and go inline in the single-file
// edition. If anything fails to load, the caller keeps the procedural
// fronts (src/architecture.ts).
const urls = import.meta.glob<string>(
  "../assets/models/village/**/*.{glb,jpg}",
  { query: "?url", import: "default", eager: true },
);
// Beyond this, a house's frames, shutters and doors are left out. The
// terraces stand close, so this takes in as many houses as 60 m once did.
export const detailDistance = 40;

function load(url: string | undefined, scene: Scene, colour: boolean) {
  return new Promise<Texture>((done, fail) => {
    if (!url) return fail(Error("Village texture is not bundled"));
    const t: Texture = new Texture(
      url,
      scene,
      false,
      // The kit's coordinates follow glTF: v runs down the image.
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
      () => done(t),
      (message) => fail(Error("Village texture failed: " + message)),
    );
    t.gammaSpace = colour;
    t.anisotropicFilteringLevel = 8;
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  });
}

export async function loadVillage(
  scene: Scene,
  cast: (m: AbstractMesh) => void = () => {},
) {
  const kitUrl = urls["../assets/models/village/kit.glb"];
  if (!kitUrl) throw Error("Village kit is not bundled");
  const response = await fetch(kitUrl);
  if (!response.ok) throw Error("Village kit failed: " + response.status);
  const facades = new Facades(parseKit(await response.arrayBuffer()));
  const file = (set: string, map: string) =>
    urls[`../assets/models/village/textures/${set}_${map}.jpg`];
  const materials = new Map<KitSet, PBRMaterial>();
  // Nothing is kept from a kit that did not load.
  const discard = (e: Error) => {
    for (const m of materials.values()) m.dispose(true, true);
    throw e;
  };
  await Promise.all(
    kitSets.map(async (set) => {
      const m = new PBRMaterial("village " + set, scene);
      m.metallic = 0;
      m.roughness = 1;
      // As the game's own materials (src/materials.ts).
      m.environmentIntensity = 0.85;
      materials.set(set, m);
      // Contact occlusion, and variation over the kit's repeating sheets.
      weather(m, { macro: set === "glass" ? 0 : 0.8 });
      if (set === "glass") {
        // Dark leaded panes that catch the sky, lit from within at night.
        m.albedoColor = new Color3(0.018, 0.022, 0.026);
        m.roughness = 0.12;
        m.environmentIntensity = 1;
        m.emissiveColor = Color3.Black();
        new Lamplight(m);
        return;
      }
      const [base, normal, orm] = await Promise.all([
        load(file(set, "base"), scene, true),
        load(file(set, "normal"), scene, false),
        load(file(set, "orm"), scene, false),
      ]);
      m.albedoTexture = base;
      m.bumpTexture = normal;
      // glTF normal maps in a left-handed scene, as Babylon's own loader
      // sets them.
      m.invertNormalMapX = true;
      m.invertNormalMapY = false;
      m.metallicTexture = orm;
      m.useAmbientOcclusionFromMetallicTextureRed = true;
      m.useRoughnessFromMetallicTextureGreen = true;
      m.useMetallnessFromMetallicTextureBlue = false;
    }),
  ).catch(discard);
  const glow = new Color3(1, 0.62, 0.3);
  function mesh(layer: Layer, g: Geo) {
    const set = layer.replace("detail ", "") as KitSet,
      m = new Mesh("village " + layer, scene);
    applyPacked(m, {
      positions: g.p,
      normals: g.n,
      uvs: g.t,
      colours: g.c,
      indices: g.i,
    });
    m.material = materials.get(set)!;
    m.receiveShadows = true;
    m.isPickable = false;
    m.freezeWorldMatrix();
    // The timber stands out far enough to shade the wall below it.
    if (set === "wood") cast(m);
    return m;
  }
  // Houses near enough to show their detail, built when the eye comes
  // within detailDistance and dropped a little beyond it.
  const fine: {
    b: Box;
    near: Box[];
    meshes?: Mesh[];
  }[] = [];
  const gap = (b: Box, x: number, z: number) =>
    Math.hypot(
      Math.max(0, Math.abs(x - b.x) - b.w / 2),
      Math.max(0, Math.abs(z - b.z) - b.d / 2),
    );
  const drop = (f: (typeof fine)[number]) => {
    for (const m of f.meshes ?? []) m.dispose();
    f.meshes = undefined;
  };
  return {
    summary: facades.kit.size + " modules",
    // Draws the fronts of these houses, each checked for clashes against
    // the static solids of `world` near it. Returns what removes them.
    draw(houses: Box[], world: Box[]) {
      return finish(this.raise(houses, world));
    },
    // The same a house at a time, all of them appearing together at the end:
    // a terrace's worth is too long for one frame.
    *raise(houses: Box[], world: Box[]): Generator<void, () => void> {
      const statics = world.filter((o) => !o.built && Math.max(o.w, o.d) < 100);
      const shared = new Map<Layer, Geo[]>(),
        meshes: Mesh[] = [],
        mine: typeof fine = [];
      for (const b of houses) {
        const own = bounds(b);
        const near = statics.filter((o) => {
          const q = bounds(o);
          return (
            q.x0 < own.x1 + 2 &&
            q.x1 > own.x0 - 2 &&
            q.y0 < own.y1 + 2 &&
            q.y1 > own.y0 - 2 &&
            q.z0 < own.z1 + 2 &&
            q.z1 > own.z0 - 2
          );
        });
        for (const [layer, g] of facades.house(b, near, "walls").sets) {
          let list = shared.get(layer);
          if (!list) shared.set(layer, (list = []));
          list.push(g);
        }
        mine.push({ b, near });
        yield;
      }
      for (const [layer, list] of shared) {
        meshes.push(mesh(layer, merge(list)));
        yield;
      }
      fine.push(...mine);
      return () => {
        for (const m of meshes) m.dispose();
        for (const f of mine) {
          drop(f);
          fine.splice(fine.indexOf(f), 1);
        }
      };
    },
    // The front of a house drawn here, walls and detail, as flat runs of
    // triangles in world space (see src/drawnRelief.ts).
    front(b: Box) {
      const f = fine.find((q) => q.b === b);
      if (!f) return;
      return [...facades.house(b, f.near).sets.values()].map((g) =>
        g.i.flatMap((v) => [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]]),
      );
    },
    // Lamplight in the windows after dark, and the detail of the houses
    // near the eye: one house is built a frame, those in view first and the
    // nearest of them.
    update(night: number, eye: { x: number; z: number }) {
      const level = windowGlow(night);
      materials.get("glass")!.emissiveColor.copyFrom(glow).scaleInPlace(level);
      let next: (typeof fine)[number] | undefined,
        least = Infinity;
      for (const f of fine) {
        const d = gap(f.b, eye.x, eye.z);
        if (f.meshes) {
          if (d > detailDistance + 12) drop(f);
          continue;
        }
        if (d >= detailDistance) continue;
        const { b } = f,
          rank = sight.sees(b.x, b.y, b.z, Math.hypot(b.w, b.h, b.d) / 2)
            ? d
            : d + detailDistance;
        if (rank < least) {
          least = rank;
          next = f;
        }
      }
      if (next)
        next.meshes = [
          ...facades.house(next.b, next.near, "detail").sets,
        ].map(([layer, g]) => mesh(layer, g));
      return !next;
    },
  };
}
export type Village = Awaited<ReturnType<typeof loadVillage>>;

function merge(list: Geo[]): Geo {
  if (list.length === 1) return list[0];
  const out: Geo = { p: [], n: [], t: [], i: [] };
  for (const g of list) {
    const base = out.p.length / 3;
    for (const v of g.p) out.p.push(v);
    for (const v of g.n) out.n.push(v);
    for (const v of g.t) out.t.push(v);
    if (g.c) {
      const c = (out.c ??= []);
      for (const v of g.c) c.push(v);
    }
    for (const i of g.i) out.i.push(i + base);
  }
  return out;
}
