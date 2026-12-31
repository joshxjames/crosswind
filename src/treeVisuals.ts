import {
  Mesh,
  PBRMaterial,
  RawTexture,
  Texture,
  VertexData,
  type AbstractMesh,
  type Scene,
} from "@babylonjs/core";
import { chores } from "./chores";
import { atlasSize, paintFoliage } from "./foliage";
import { frame, paintImpostors } from "./impostors";
import { copied, InView } from "./inView";
import { parkTrees, shapeOf, stretchOf, type Tree } from "./nature";
import {
  compose,
  plantMaterial,
  shared,
  type PlantMode,
  type Rgb,
} from "./natureVisuals";
import type { Quality } from "./quality";
import { scatter } from "./scatter";
import { logModel, type Log } from "./logs";
import {
  growTree,
  parkTrunk,
  shading,
  shapesOf,
  treeKinds,
  type Tree as Model,
  type TreeGeo,
} from "./treeModels";

// Drawing the trees: those close by in full, further ones the same with fewer
// and larger sprays of leaves, and from a hundred metres or so out as pictures
// of themselves (src/impostors.ts). One size gives way to the next over a few
// metres, pixel by pixel, so nothing is seen to change. Grown, painted and
// pictured in small steps while the menu is up (src/chores.ts); until then
// the hills stand bare.

// Something to stand: a tree of the country, or one of the towns' own.
export type Standing = {
  kind: string;
  shape: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  tall: number;
  turn: number;
  tint: Rgb;
  // Its length along its own z over its width, for one that lies on its side.
  long?: number;
};
export const standing = (t: Tree): Standing => {
  // Some crowns run yellower or darker; a few turn early.
  const pick = (t.rank * 97.3) % 1;
  return {
    kind: t.kind,
    shape: shapeOf(t, shapesOf(t.kind)),
    x: t.x,
    y: t.y - 0.1,
    z: t.z,
    scale: t.scale,
    tall: t.scale * stretchOf(t),
    turn: t.turn,
    tint:
      t.kind === "fir"
        ? pick > 0.6
          ? [1.12, 1.06, 0.86]
          : [1, 1, 1]
        : t.wood
          ? autumn(t, pick)
          : t.kind !== "pine" && pick > 0.95
        ? [1.45, 1.02, 0.5]
        : pick > 0.6
          ? [1.1, 1.06, 0.86]
          : pick < 0.25
            ? [0.82, 0.9, 0.86]
            : [1, 1, 1],
  };
};
// The year is on the turn: birches go first, then a beech or an oak here and
// there, and the rest are still green or only yellowing.
const autumn = (t: Tree, pick: number): Rgb => {
  const gone = t.kind === "birch" ? 0.42 : t.kind === "hazel" ? 0.2 : 0.13;
  if (pick < gone * 0.55) return [1.75, 1.18, 0.4];
  if (pick < gone) return t.kind === "highbeech" ? [1.8, 0.92, 0.42] : [1.45, 1.1, 0.5];
  return pick > 0.75 ? [1.14, 1.06, 0.8] : pick > 0.6 ? [0.84, 0.92, 0.86] : [1, 1, 1];
};
// A log or a stump (src/logs.ts).
export const lyingOf = (l: Log): Standing => ({
  kind: l.kind,
  shape: l.shape,
  x: l.x,
  y: l.y,
  z: l.z,
  scale: l.r / (l.kind === "stump" ? logModel.stump : logModel.r),
  tall: l.r / (l.kind === "stump" ? logModel.stump : logModel.r),
  turn: l.turn,
  tint: [1, 1, 1],
  long: l.kind === "log" ? l.half / logModel.half / (l.r / logModel.r) : 1,
});
// Out to where trees stand in full, and out to where they are modelled at all.
export const treeRanges = (q: Quality): [number, number] =>
  q.trees <= 0.35
    ? [26, 72]
    : q.trees <= 0.6
      ? [40, 105]
      : q.trees <= 0.9
        ? [50, 125]
        : [62, 150];
// The same for a wood, whose trees hide one another and are many: lighter
// sooner, and pictures sooner.
export const woodRanges = (q: Quality): [number, number] =>
  q.trees <= 0.35
    ? [13, 44]
    : q.trees <= 0.6
      ? [21, 74]
      : q.trees <= 0.9
        ? [30, 98]
        : [40, 125];
// Those of the open country and the towns, and those of a wood, each drawn
// with their own ranges.
const groupOf = (kind: string) =>
  ["highoak", "highbeech", "fir", "birch", "sapling", "hazel", "log", "stump"].includes(kind)
    ? 1
    : 0;
// Metres over which one size gives way to the next.
const change = 2.5;
// How far they sway: metres for each unit of the model's bend.
export const treeWind = 0.35;

export function geometryOf(m: Mesh, g: TreeGeo) {
  const vd = new VertexData();
  vd.positions = g.p;
  vd.normals = g.n;
  vd.colors = g.c;
  vd.uvs = g.uv;
  vd.indices = g.i;
  vd.applyToMesh(m);
  m.setVerticesData("nature", new Float32Array(g.a), false, 2);
  return m;
}
// Leaves have ragged edges, which crawl when each pixel is in or out. Where
// the picture is drawn with several samples a pixel, a pixel part covered
// takes a share of them instead (alpha to coverage). It has no effect where
// there is one sample. What is behind the page must not show through, so the
// picture's own transparency is left as it was.
function covered(scene: Scene, meshes: Mesh[]) {
  const gl = (scene.getEngine() as unknown as { _gl?: WebGL2RenderingContext })
    ._gl;
  if (!gl?.SAMPLE_ALPHA_TO_COVERAGE) return;
  const off = () => {
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.colorMask(true, true, true, true);
  };
  for (const m of meshes) {
    m.onBeforeRenderObservable.add(() => {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, false);
    });
    m.onAfterRenderObservable.add(off);
  }
  // A mesh whose shader is still being built says only the first.
  scene.onAfterRenderObservable.add(off);
}
export function createTrees(
  scene: Scene,
  options: { cast?: (m: AbstractMesh) => void; grown?: () => void } = {},
) {
  const forest = new InView(),
    all: Mesh[] = [],
    models = new Map<string, Model>(),
    meshes = new Map<string, [Mesh, Mesh]>(),
    shades = new Map<string, Mesh>(),
    rows = new Map<string, number>(),
    named = treeKinds.flatMap((kind) =>
      Array.from({ length: shapesOf(kind) }, (_, i) => kind + i),
    );
  // A shrub is lost to sight before it would need a picture, and so is what
  // stands low in a wood. A third shape of a kind passes for the first.
  const pictured = named.filter(
      (n) => !/^(shrub|sapling|hazel|log|stump)|^high.*2$/.test(n),
    ),
    rowOf = (n: string) =>
      Math.max(
        pictured.indexOf(n),
        /^high.*2$/.test(n) ? pictured.indexOf(n.slice(0, -1) + "0") : -1,
      );
  const mode = (): PlantMode => ({
      wind: treeWind,
      leaf: true,
      card: true,
      haze: true,
      far: true,
      shade: true,
    }),
    bands = [0, 1].map(() => ({
      near: mode(),
      mid: mode(),
      far: {
        sprite: { rows: pictured.length },
        haze: true,
        far: true,
        shade: true,
      } as PlantMode,
    }));
  const ranges: [number, number][] = [
    [0, 0],
    [0, 0],
  ];
  const far: Mesh[] = [];
  let ready = false;
  function range(q: Quality) {
    let changed = false;
    [treeRanges(q), woodRanges(q)].forEach((next, i) => {
      if (next[0] === ranges[i][0] && next[1] === ranges[i][1]) return;
      changed = true;
      ranges[i] = next;
      const [a, b] = next,
        band = bands[i];
      band.near.fade = [a - change, a];
      band.mid.rise = [a - change, a];
      band.mid.fade = [b - change, b];
      band.far.rise = [b - change, b];
      band.far.fade = [1e5, 1e5 + 1];
    });
    return changed;
  }
  range({ trees: 0.6 } as Quality);
  const add = (m: Mesh, material: PBRMaterial) => {
    m.isPickable = false;
    m.material = material;
    m.alwaysSelectAsActiveMesh = true;
    copied(m);
    all.push(m);
    return m;
  };
  function cutOut(name: string, mode: PlantMode, picture: RawTexture) {
    const m = plantMaterial(scene, name, mode, 0.8);
    m.albedoTexture = picture;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    // The shader works the edge out for itself (src/natureVisuals.ts); this
    // is for the shadows, and only leaves out what is plainly clear.
    m.alphaCutOff = 0.18;
    m.backFaceCulling = false;
    // A crown is lit from all round, and lets much of it through.
    m.environmentIntensity = 0.85;
    return m;
  }
  function* make() {
    const atlas = yield* paintFoliage(),
      picture = RawTexture.CreateRGBATexture(
        atlas,
        atlasSize,
        atlasSize,
        scene,
        true,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
      );
    picture.name = "nature.foliage";
    picture.hasAlpha = true;
    picture.anisotropicFilteringLevel = 4;
    yield;
    const dressed = bands.map((band, i) => {
      const own = i ? "nature.wood" : "nature.trees",
        near = cutOut(own, band.near, picture),
        mid = cutOut(own + ".mid", band.mid, picture);
      // Sun through the leaves.
      scatter(near, i ? "canopy" : "leaf");
      scatter(mid, i ? "canopy" : "leaf");
      return { near, mid };
    });
    for (const name of named) {
      const group = groupOf(name.slice(0, -1)),
        { near, mid } = dressed[group];
      const model = growTree(name.slice(0, -1), Number(name.at(-1)));
      models.set(name, model);
      yield;
      const pair: [Mesh, Mesh] = [
        add(geometryOf(new Mesh("nature." + name, scene), model.near), near),
        add(
          geometryOf(new Mesh("nature." + name + ".mid", scene), model.mid),
          mid,
        ),
      ];
      pair[0].receiveShadows = true;
      if (group) {
        pair[1].receiveShadows = true;
        // What shades a wood's floor, from its feet to as far off as shadows
        // reach: thinner than what is seen, so that the sun comes down
        // between, and drawn by nothing but the light's own passes.
        const shade = add(
          geometryOf(
            new Mesh("nature." + name + ".shade", scene),
            shading(model.mid, model.tall > 6 ? undefined : 1),
          ),
          mid,
        );
        shade.layerMask = 0;
        shade.receiveShadows = true;
        options.cast?.(shade);
        shades.set(name, shade);
      } else options.cast?.(pair[0]);
      meshes.set(name, pair);
      yield;
    }
    for (const name of named) if (rowOf(name) >= 0) rows.set(name, rowOf(name));
    const sheet = yield* paintImpostors(
      pictured.map((n) => models.get(n)!),
      atlas,
    );
    const paint = (data: Uint8Array) => {
      const t = RawTexture.CreateRGBATexture(
        data,
        sheet.width,
        sheet.height,
        scene,
        true,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
      );
      t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
      return t;
    };
    const colour = paint(sheet.colour);
    colour.name = "nature.farTrees";
    colour.hasAlpha = true;
    const facing = paint(sheet.normal);
    yield;
    bands.forEach((band, i) => {
      band.far.sprite!.normal = facing;
      const material = cutOut(
        i ? "nature.wood.far" : "nature.trees.far",
        band.far,
        colour,
      );
      scatter(material, "leaf", { from: 2 });
      // Two triangles, a metre square, standing on the ground.
      const m = new Mesh(i ? "nature.farWood" : "nature.farTrees", scene),
        vd = new VertexData();
      vd.positions = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0];
      vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
      vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
      vd.indices = [0, 1, 2, 0, 2, 3];
      vd.applyToMesh(m);
      far.push(add(m, material));
    });
    covered(scene, all);
    ready = true;
    options.grown?.();
  }
  chores.add("trees", make());
  // The trees of the towns' squares, their trunks as tall as the posts that
  // the player walks round and climbs.
  const parks: Standing[] = parkTrees().map((t, i) => ({
    kind: "park",
    shape: i % shapesOf("park"),
    x: t.x,
    y: 0,
    z: t.z,
    scale: 1,
    tall: t.trunk / parkTrunk,
    turn: (i * 2.4) % 6.28,
    tint: i % 3 ? [1, 1, 1] : [1.08, 1.05, 0.88],
  }));
  let shrubs: Standing[] = [];
  function copies(list: Standing[], size = (_: Standing) => [1, 1]) {
    const matrices = new Float32Array(list.length * 16),
      colours = new Float32Array(list.length * 4);
    list.forEach((t, i) => {
      const [w, h] = size(t);
      compose(matrices, i, t.x, t.y, t.z, t.scale * w, t.tall * h, t.turn);
      if (t.long)
        for (let k = 8; k < 11; k++) matrices[i * 16 + k] *= t.long;
      colours.set([...t.tint, 1], i * 4);
    });
    return { matrices, colours };
  }
  const sorted = new Map<string, Standing[]>(),
    setOut = new WeakMap<Standing, Float32Array>();
  return {
    get ready() {
      return ready;
    },
    // How large a kind's model is, for whoever asks what light it stops.
    sizeOf: (t: Tree) => {
      const m = models.get(t.kind + shapeOf(t, shapesOf(t.kind)));
      return m && { tall: m.tall, wide: m.wide };
    },
    // The wood in it that a squirrel can run on (src/squirrels.ts).
    boughs: (t: Tree) =>
      models.get(t.kind + shapeOf(t, shapesOf(t.kind)))?.boughs,
    // Where a bird can sit in a tree, in the model's own metres.
    perches: (t: Tree) =>
      models
        .get(t.kind + shapeOf(t, shapesOf(t.kind)))
        ?.perches.map((p) => ({
          x: p.x,
          y: p.y,
          z: p.z,
          sway: p.bend * treeWind,
        })) ?? [],
    // Sets out the trees about a place, a kind at a time: `list` is all of
    // that kind that could be seen until the next time, wherever in some
    // `slack` metres the eye goes.
    plant(
      kind: string,
      list: Standing[],
      centre: { x: number; z: number },
      slack: number,
    ) {
      if (!ready) return;
      const [a, b] = ranges[groupOf(kind)];
      for (let shape = 0; shape < shapesOf(kind); shape++) {
        const name = kind + shape,
          model = models.get(name)!,
          own = list.filter((t) => t.shape === shape),
          away = (t: Standing) => Math.hypot(t.x - centre.x, t.z - centre.z);
        const lay = (m: Mesh, from: number, to: number) => {
          const set = copies(
            own.filter((t) => {
              const d = away(t);
              return d > from - slack && d < to + slack;
            }),
          );
          forest.set(m, set.matrices, set.colours, model.tall, model.wide, [
            from,
            to,
          ]);
        };
        lay(meshes.get(name)![0], 0, a);
        lay(meshes.get(name)![1], a - change, b);
        const shade = shades.get(name);
        if (shade) lay(shade, 0, b);
        if (rows.has(name))
          sorted.set(
            name,
            own.filter((t) => away(t) > b - change - slack),
          );
      }
    },
    // The far ones of every kind, which are drawn all together.
    plantFar(group: number) {
      if (!far[group]) return;
      // Thousands of them, so where each stands is worked out once and kept.
      const lists = [...sorted].filter(
          ([name]) => groupOf(name.slice(0, -1)) === group,
        ),
        n = lists.reduce((sum, [, l]) => sum + l.length, 0),
        set = {
          matrices: new Float32Array(n * 16),
          colours: new Float32Array(n * 4),
        };
      let i = 0;
      for (const [name, l] of lists) {
        const size = frame(models.get(name)!),
          row = rows.get(name)!;
        for (const t of l) {
          let own = setOut.get(t);
          if (!own) {
            own = new Float32Array(20);
            compose(own, 0, t.x, t.y, t.z, t.scale * size, t.tall * size, t.turn);
            // Which row of the pictures it has goes with its colour.
            own.set([...t.tint, row], 16);
            setOut.set(t, own);
          }
          for (let k = 0; k < 16; k++) set.matrices[i * 16 + k] = own[k];
          for (let k = 0; k < 4; k++) set.colours[i * 4 + k] = own[16 + k];
          i++;
        }
      }
      forest.set(far[group], set.matrices, set.colours, 1, 0.5, [
        ranges[group][1] - change,
        Infinity,
      ]);
    },
    // Shrubs in the towns' squares (src/nature.ts `townPlanting`).
    shrubs(
      list: {
        x: number;
        z: number;
        scale: number;
        turn: number;
        tint: number;
      }[],
    ) {
      shrubs = list.map((s, i) => ({
        kind: "shrub",
        shape: i % shapesOf("shrub"),
        x: s.x,
        y: 0,
        z: s.z,
        scale: s.scale,
        tall: s.scale,
        turn: s.turn,
        tint: s.tint < 0.3 ? [1.12, 1.05, 0.8] : [0.94, 1, 0.94],
      }));
    },
    town: (kind: string) =>
      kind === "park" ? parks : kind === "shrub" ? shrubs : [],
    // How far each size reaches. True if that has changed.
    range,
    update() {
      if (ready) forest.update(shared.eye);
    },
    clear() {
      sorted.clear();
      for (const m of all)
        forest.set(m, new Float32Array(0), new Float32Array(0), 0, 0);
    },
    dispose() {
      for (const m of all) m.dispose();
    },
  };
}
export type Trees = ReturnType<typeof createTrees>;
