import {
  Mesh,
  VertexData,
  type AbstractMesh,
  type Scene,
} from "@babylonjs/core";
import { chores } from "./chores";
import { copied, InView } from "./inView";
import { cover, treeSpan } from "./nature";
import {
  compose,
  plantMaterial,
  shared,
  type PlantMode,
} from "./natureVisuals";
import type { Quality } from "./quality";
import {
  formsOf,
  rockGeo,
  rocksKnown,
  rocksOf,
  rockShapes,
  type Rock,
} from "./rocks";

// Drawing the rocks (src/rocks.ts): each shape in three sizes, one giving way
// to the next as the trees' do, set out about the eye as it goes and drawn
// only where they can be seen (src/inView.ts).

// Rocks are drawn out to this many times their own radius, and no further
// than `farthest` metres.
const sight = 150,
  farthest = 420,
  change = 5,
  stride = 16,
  slack = 40;
export const rockRanges = (q: Quality): [number, number] =>
  q.trees <= 0.35 ? [16, 60] : q.trees <= 0.6 ? [28, 90] : [38, 120];
export function createRocks(
  scene: Scene,
  options: { cast?: (m: AbstractMesh) => void } = {},
) {
  const field = new InView(),
    all: Mesh[] = [],
    modes: PlantMode[] = [0, 1, 2].map(() => ({
      rock: true,
      haze: true,
      far: true,
      shade: true,
    })),
    materials = modes.map((m, i) =>
      plantMaterial(scene, "nature.rocks." + i, m, 0.92),
    ),
    kinds = rockShapes.flatMap((shape) =>
      Array.from({ length: formsOf(shape) }, (_, form) => ({
        shape,
        form,
        meshes: [] as Mesh[],
        wide: 0,
        tall: 0,
      })),
    );
  for (const m of materials) m.environmentIntensity = 0.6;
  let ranges: [number, number] = [0, 0],
    ready = false,
    begun = false;
  function range(q: Quality) {
    const [a, b] = rockRanges(q);
    if (a === ranges[0] && b === ranges[1]) return false;
    ranges = [a, b];
    modes[0].fade = [a - change, a];
    modes[1].rise = [a - change, a];
    modes[1].fade = [b - change, b];
    modes[2].rise = [b - change, b];
    modes[2].fade = [farthest - 40, farthest];
    return true;
  }
  range({ trees: 0.6 } as Quality);
  chores.add(
    "rocks",
    (function* () {
      for (const k of kinds) {
        for (const [i, detail] of [3, 2, 1].entries()) {
          const g = rockGeo(k.shape, k.form, detail),
            m = new Mesh(`nature.rock.${k.shape}${k.form}.${i}`, scene),
            vd = new VertexData();
          vd.positions = g.p;
          vd.normals = g.n;
          vd.colors = g.c;
          vd.indices = g.i;
          vd.applyToMesh(m);
          m.material = materials[i];
          m.isPickable = false;
          m.alwaysSelectAsActiveMesh = true;
          m.receiveShadows = i < 2;
          copied(m);
          if (!i) options.cast?.(m);
          for (let v = 0; v < g.p.length; v += 3) {
            k.wide = Math.max(k.wide, Math.hypot(g.p[v], g.p[v + 2]));
            k.tall = Math.max(k.tall, Math.abs(g.p[v + 1]));
          }
          k.meshes.push(m);
          all.push(m);
        }
        yield;
      }
      ready = true;
      if (begun) settle(shared.eye.x, shared.eye.z);
    })(),
  );
  const centre = { x: Infinity, z: Infinity };
  function tilesAbout(x: number, z: number, reach: number) {
    const out: { a: number; b: number; d: number }[] = [];
    for (
      let a = Math.floor((x - reach) / treeSpan);
      a <= (x + reach) / treeSpan;
      a++
    )
      for (
        let b = Math.floor((z - reach) / treeSpan);
        b <= (z + reach) / treeSpan;
        b++
      ) {
        const d = Math.hypot(
          Math.max(a * treeSpan - x, x - (a + 1) * treeSpan, 0),
          Math.max(b * treeSpan - z, z - (b + 1) * treeSpan, 0),
        );
        if (d < reach) out.push({ a, b, d });
      }
    return out.sort((p, q) => p.d - q.d);
  }
  // Works out one more tile, if one within sight is not known.
  function find(x: number, z: number) {
    const t = tilesAbout(x, z, farthest + slack).find(
      (q) => !rocksKnown(q.a, q.b),
    );
    if (t) rocksOf(t.a, t.b);
    return !!t;
  }
  function settle(x: number, z: number) {
    centre.x = x;
    centre.z = z;
    if (!ready) return;
    const lists = kinds.map(() => [[], [], []] as Rock[][]),
      [a, b] = ranges;
    for (const t of tilesAbout(x, z, farthest + slack)) {
      if (!rocksKnown(t.a, t.b)) continue;
      for (const r of rocksOf(t.a, t.b)) {
        // Whatever can be walked into is always there to be seen.
        if (!r.solid && r.rank >= 0.25 + cover.density * 0.75) continue;
        const d = Math.hypot(r.x - x, r.z - z);
        if (d > Math.min(farthest, r.scale * sight) + slack) continue;
        const own =
          lists[
            kinds.findIndex((k) => k.shape === r.shape && k.form === r.form)
          ];
        if (d < a + slack) own[0].push(r);
        if (d > a - change - slack && d < b + slack) own[1].push(r);
        if (d > b - change - slack) own[2].push(r);
      }
    }
    const edges: [number, number][] = [
      [0, a],
      [a - change, b],
      [b - change, farthest],
    ];
    kinds.forEach((k, i) =>
      k.meshes.forEach((m, size) => {
        const set = lists[i][size],
          matrices = new Float32Array(set.length * 16),
          colours = new Float32Array(set.length * 4).fill(1);
        set.forEach((r, n) =>
          compose(matrices, n, r.x, r.y, r.z, r.scale, r.tall, r.turn),
        );
        field.set(m, matrices, colours, k.tall, k.wide, edges[size]);
      }),
    );
    field.update(shared.eye);
  }
  let grew = false;
  scene.onBeforeRenderObservable.add(() => {
    if (!begun || !ready) return;
    const { x, z } = shared.eye;
    field.update(shared.eye);
    if (Math.hypot(x - centre.x, z - centre.z) > stride) settle(x, z);
    else if (find(x, z)) grew = true;
    else if (grew) {
      grew = false;
      settle(x, z);
    }
  });
  return {
    begin(x: number, z: number) {
      begun = true;
      if (Math.hypot(x - centre.x, z - centre.z) < stride * 2) return;
      // Those close by at once, the rest as they are worked out.
      for (const t of tilesAbout(x, z, 130)) rocksOf(t.a, t.b);
      settle(x, z);
    },
    quality(q: Quality) {
      range(q);
      if (begun) settle(shared.eye.x, shared.eye.z);
    },
    dispose() {
      for (const m of all) m.dispose();
    },
  };
}
