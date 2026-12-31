import { Mesh, type AbstractMesh, type Scene } from "@babylonjs/core";

// Has the shaders of whatever is out of view, hidden or far off built before
// any of it is first seen: behind the loading screen for all there is on
// entering play, and as it is made for what is put up later. Each would
// otherwise hold up the frame it first shows in. Meshes of one material and
// one make share a shader, so only the first of each is asked.
const makeOf = (m: AbstractMesh, copies: boolean) =>
  [
    m.material!.uniqueId,
    copies,
    m instanceof Mesh && m.hasInstances,
    m.receiveShadows,
    !!m.skeleton,
    ...(m.geometry?.getVerticesDataKinds() ?? [m.getClassName()]).sort(),
  ].join();
export class Foresight {
  private asked = new WeakSet<AbstractMesh>();
  private made = new Set<string>();
  private at = 0;
  constructor(
    private scene: Scene,
    private clock: () => number = () => performance.now(),
  ) {}
  // After a change that gives materials other shaders.
  reset() {
    this.asked = new WeakSet();
    this.made.clear();
  }
  // Asks for up to `ms`, going round the scene. True once all are asked.
  step(ms: number) {
    const { meshes } = this.scene,
      until = this.clock() + ms;
    for (let k = meshes.length; k > 0; k--) {
      this.at = (this.at + 1) % meshes.length;
      const m = meshes[this.at];
      if (!m.material || !m.subMeshes?.length || this.asked.has(m)) continue;
      this.asked.add(m);
      const copies = m.isVerticesDataPresent("world0"),
        make = makeOf(m, copies);
      if (this.made.has(make)) continue;
      this.made.add(make);
      // One with no copies set out just now would ask for the shader of a
      // mesh that stands alone.
      const bare = copies && m instanceof Mesh && !m.thinInstanceCount;
      if (bare) m.thinInstanceCount = 1;
      m.isReady(true);
      if (bare) m.thinInstanceCount = 0;
      if (this.clock() >= until) return false;
    }
    return true;
  }
}
