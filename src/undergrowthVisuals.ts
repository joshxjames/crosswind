import {
  BoundingInfo,
  Mesh,
  PBRMaterial,
  RawTexture,
  Texture,
  Vector3,
  type Scene,
} from "@babylonjs/core";
import { chores } from "./chores";
import {
  plantMaterial,
  shared,
  type PlantMode,
} from "./natureVisuals";
import type { Quality } from "./quality";
import { scatter } from "./scatter";
import { geometryOf, treeWind } from "./treeVisuals";
import type { TreeGeo } from "./treeModels";
import {
  fern,
  floorPlants,
  floorSize,
  paintFloor,
  patch,
  toadstools,
  type FloorKind,
} from "./undergrowth";

// Drawing what grows on the floor of a wood (src/undergrowth.ts), in tiles
// that follow the eye as the grass of the meadows does (src/meadowVisuals.ts):
// each tile one mesh of one plant drawn many times, planted as the eye comes
// near and used again when it has gone.

type Layer = {
  kind: FloorKind;
  // Metres along a tile, and between plants.
  size: number;
  gap: number;
  from: number;
  to: number;
  geo: TreeGeo;
};
// The layers for a reach in metres.
export function floorLayers(reach: number): Layer[] {
  if (reach <= 0) return [];
  const near = Math.min(15, reach * 0.42),
    list: Layer[] = [
      { kind: "fern", size: 8, gap: 0.98, from: 0, to: near, geo: fern(9, 4, 1) },
      { kind: "fern", size: 13, gap: 0.98, from: near, to: reach, geo: fern(6, 2, 1) },
      {
        kind: "creeper",
        size: 9,
        gap: 0.86,
        from: 0,
        to: reach * 0.62,
        geo: patch("creeper", 6, 0.42, 0.52, [0.4, 1.05], 3),
      },
      { kind: "red", size: 13, gap: 2.6, from: 0, to: reach * 0.5, geo: toadstools(true, 5) },
      { kind: "brown", size: 13, gap: 2.3, from: 0, to: reach * 0.5, geo: toadstools(false, 6) },
    ];
  if (reach > 20)
    list.push({
      kind: "litter",
      size: 9,
      gap: 1.35,
      from: 0,
      to: reach * 0.4,
      geo: patch("litter", 3, 0.5, 1.15, [-0.09, 0.13], 4),
    });
  return list;
}
const change = 2.2;
type Tile = {
  mesh: Mesh;
  a: number;
  b: number;
  matrices: Float32Array;
  colours: Float32Array;
};
export function createUndergrowth(scene: Scene) {
  let picture: RawTexture | undefined;
  class Ring {
    private free: Tile[] = [];
    private held = new Map<number, Tile>();
    private material: PBRMaterial;
    private most: number;
    constructor(
      readonly layer: Layer,
      i: number,
    ) {
      const mode: PlantMode = {
          wind: treeWind,
          leaf: true,
          card: true,
          haze: true,
          far: true,
          shade: true,
          fade: [layer.to - change, layer.to],
          rise: layer.from ? [layer.from - change, layer.from] : undefined,
        },
        m = plantMaterial(scene, "nature.floor." + i, mode, 0.78);
      m.albedoTexture = picture!;
      m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      m.alphaCutOff = 0.18;
      m.backFaceCulling = false;
      m.environmentIntensity = 0.8;
      m.maxSimultaneousLights = 2;
      if (layer.kind === "fern" || layer.kind === "creeper") scatter(m, "leaf");
      this.material = m;
      this.most = Math.ceil((layer.size / layer.gap + 1) ** 2);
    }
    private make(): Tile {
      const mesh = geometryOf(
          new Mesh("nature.floor." + this.layer.kind, scene),
          this.layer.geo,
        ),
        matrices = new Float32Array(this.most * 16),
        colours = new Float32Array(this.most * 4);
      mesh.material = this.material;
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      mesh.doNotSyncBoundingInfo = true;
      mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
      mesh.thinInstanceSetBuffer("color", colours, 4, false);
      mesh.freezeWorldMatrix();
      return { mesh, a: 0, b: 0, matrices, colours };
    }
    private fill(t: Tile) {
      const { kind, size, gap } = this.layer,
        x0 = t.a * size,
        z0 = t.b * size;
      let n = 0,
        low = Infinity,
        high = -Infinity;
      floorPlants(kind, x0, z0, size, gap, (p) => {
        if (n >= this.most) return;
        const c = Math.cos(p.turn) * p.scale,
          s = Math.sin(p.turn) * p.scale,
          o = n * 16,
          m = t.matrices;
        // Its foot laid along the slope.
        m[o] = c;
        m[o + 1] = c * p.gx - s * p.gz;
        m[o + 2] = -s;
        m[o + 3] = 0;
        m[o + 4] = 0;
        m[o + 5] = p.tall;
        m[o + 6] = 0;
        m[o + 7] = 0;
        m[o + 8] = s;
        m[o + 9] = s * p.gx + c * p.gz;
        m[o + 10] = c;
        m[o + 11] = 0;
        m[o + 12] = p.x;
        m[o + 13] = p.y;
        m[o + 14] = p.z;
        m[o + 15] = 1;
        t.colours.set([...p.tint, 1], n * 4);
        low = Math.min(low, p.y);
        high = Math.max(high, p.y);
        n++;
      });
      t.mesh.thinInstanceCount = n;
      t.mesh.setEnabled(n > 0);
      if (!n) return;
      t.mesh.thinInstanceBufferUpdated("matrix");
      t.mesh.thinInstanceBufferUpdated("color");
      t.mesh.setBoundingInfo(
        new BoundingInfo(
          new Vector3(x0 - 1.5, low - 0.6, z0 - 1.5),
          new Vector3(x0 + size + 1.5, high + 1.8, z0 + size + 1.5),
        ),
      );
    }
    // Moves on to where the eye is, planting at most `most` tiles, nearest
    // first. True once all of it stands.
    follow(x: number, z: number, most: number) {
      const { size, from, to } = this.layer,
        want: { k: number; a: number; b: number; d: number }[] = [],
        keep = new Set<number>();
      for (let a = Math.floor((x - to) / size); a * size < x + to; a++)
        for (let b = Math.floor((z - to) / size); b * size < z + to; b++) {
          const d = Math.hypot(
            Math.max(a * size - x, x - (a + 1) * size, 0),
            Math.max(b * size - z, z - (b + 1) * size, 0),
          );
          if (d > to) continue;
          // All of it nearer than where this one starts.
          if (
            from &&
            Math.hypot(
              Math.max(x - a * size, (a + 1) * size - x),
              Math.max(z - b * size, (b + 1) * size - z),
            ) <
              from - change
          )
            continue;
          const k = (a + 1024) * 4096 + b + 2048;
          keep.add(k);
          if (!this.held.has(k)) want.push({ k, a, b, d });
        }
      for (const [k, t] of this.held)
        if (!keep.has(k)) {
          this.held.delete(k);
          t.mesh.setEnabled(false);
          this.free.push(t);
        }
      want.sort((p, q) => p.d - q.d);
      for (const w of want.slice(0, most)) {
        const t = this.free.pop() ?? this.make();
        t.a = w.a;
        t.b = w.b;
        this.held.set(w.k, t);
        this.fill(t);
      }
      return want.length <= most;
    }
    dispose() {
      for (const t of [...this.held.values(), ...this.free]) t.mesh.dispose();
      this.material.dispose();
    }
  }
  let rings: Ring[] = [],
    reach = 0,
    asked = 0,
    begun = false,
    turn = 0;
  const last = { x: Infinity, z: Infinity, done: false };
  function lay() {
    if (!picture || reach === asked) return;
    reach = asked;
    for (const r of rings) r.dispose();
    rings = floorLayers(reach).map((l, i) => new Ring(l, i));
    shared.woods.z = reach;
    if (begun) whole(shared.eye.x, shared.eye.z);
  }
  function whole(x: number, z: number) {
    for (const r of rings) r.follow(x, z, Infinity);
    last.x = x;
    last.z = z;
    last.done = true;
  }
  chores.add(
    "undergrowth",
    (function* () {
      const data = yield* paintFloor();
      const t = RawTexture.CreateRGBATexture(
        data,
        floorSize,
        floorSize,
        scene,
        true,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
      );
      t.name = "nature.floor";
      t.hasAlpha = true;
      t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
      t.anisotropicFilteringLevel = 4;
      picture = t;
      lay();
    })(),
  );
  scene.onBeforeRenderObservable.add(() => {
    if (!begun || !rings.length) return;
    const { x, z } = shared.eye,
      gone = Math.hypot(x - last.x, z - last.z);
    if (gone > 1.5) {
      last.x = x;
      last.z = z;
      last.done = false;
      turn = 0;
    }
    if (last.done) return;
    const r = rings[turn % rings.length];
    if (r.follow(x, z, 2)) turn++;
    if (turn >= rings.length) last.done = true;
  });
  return {
    // The picture its falling leaves are cut from too, once painted.
    get picture() {
      return picture;
    },
    // All of it at once, before a place is first shown.
    begin(x: number, z: number) {
      begun = true;
      if (Math.hypot(x - last.x, z - last.z) < 25) return;
      whole(x, z);
    },
    quality(q: Quality) {
      asked = q.woodland;
      lay();
    },
    dispose() {
      for (const r of rings) r.dispose();
      rings = [];
    },
  };
}
