import {
  LoadAssetContainerAsync,
  TransformNode,
  type AssetContainer,
  type Material,
  type Scene,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF/2.0";
import manifest from "../assets/manifest.json";
import { lookFor } from "./kitMaterials";

// Runtime side of the asset pipeline. Models are looked up by id in the
// manifest, loaded once and instantiated as often as needed. Vite resolves
// the files, so they follow the configured base path on a hosted build and
// are embedded in the single-file edition.
const urls = import.meta.glob<string>(
  "../assets/models/{weapons,props}/*.glb",
  {
    query: "?url",
    import: "default",
    eager: true,
  },
);
export type AssetInfo = (typeof manifest.assets)[number];
export const assetInfo = (id: string) =>
  manifest.assets.find((a) => a.id === id);
type Point = { x: number; y: number; z: number };
export type Library = {
  // A new instance of a model under its own node, at the origin.
  spawn(id: string): TransformNode;
  // Swap distant instances to their coarser model.
  tick(eye: Point): void;
  summary: string;
};
export async function loadAssets(
  scene: Scene,
  paint: (colour: string) => Material,
): Promise<Library> {
  const containers = new Map<string, AssetContainer>();
  // Characters and the village kit have loaders of their own
  // (src/characterModel.ts, src/village.ts).
  const wanted = manifest.assets.filter(
    (a) => a.category !== "characters" && a.category !== "buildings",
  );
  await Promise.all(
    wanted
      .flatMap((a) => [a.model, ...a.lods.map((l) => l.model)])
      .map(async (path) => {
        const url = urls["../assets/" + path];
        if (!url) throw Error("Asset file is not bundled: " + path);
        const container = await LoadAssetContainerAsync(url, scene, {
          pluginExtension: ".glb",
        }).catch((e) => {
          throw Error("Asset failed to load: " + path + " (" + e.message + ")");
        });
        // Models carry palette colours, or name a texture of the imported
        // props. The game supplies its own materials so that loaded models
        // and generated geometry are lit alike.
        for (const m of container.meshes)
          if (m.material) m.material = lookFor(scene, m.material.name, paint);
        for (const m of container.materials) m.dispose();
        containers.set(path, container);
      }),
  );
  const instances: {
    holder: TransformNode;
    fine: TransformNode;
    coarse: TransformNode;
    distance: number;
  }[] = [];
  // Instances rather than clones: every copy of a model part is drawn in
  // one call with the others, wherever they stand.
  const instantiate = (path: string, holder: TransformNode) => {
    const made = containers
      .get(path)!
      .instantiateModelsToScene(undefined, false, { doNotInstantiate: false });
    const node = made.rootNodes[0] as TransformNode;
    node.parent = holder;
    return node;
  };
  return {
    summary: wanted.length + " models / " + containers.size + " files",
    spawn(id) {
      const info = wanted.find((a) => a.id === id);
      if (!info) throw Error("Unknown asset: " + id);
      const holder = new TransformNode(id, scene);
      const fine = instantiate(info.model, holder);
      const lod = info.lods[0];
      if (lod) {
        const coarse = instantiate(lod.model, holder);
        coarse.setEnabled(false);
        instances.push({ holder, fine, coarse, distance: lod.distance });
      }
      return holder;
    },
    tick(eye) {
      for (let i = instances.length - 1; i >= 0; i--) {
        const it = instances[i];
        if (it.holder.isDisposed()) {
          instances.splice(i, 1);
          continue;
        }
        const at = it.holder.getAbsolutePosition();
        const far =
          Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) > it.distance;
        it.fine.setEnabled(!far);
        it.coarse.setEnabled(far);
      }
    },
  };
}
