import { Mesh, type AbstractMesh, type Scene } from "@babylonjs/core";

// Has the shaders of whatever is out of view, hidden or far off built while
// the player plays, before any of it is first seen. The loading screen waits
// only for those about the player (src/warmup.ts); the rest would each hold
// up the frame it first shows in. Asking is cheap, and the building goes on
// off the page.
export class Foresight {
  private asked = new WeakSet<AbstractMesh>();
  private at = 0;
  constructor(
    private scene: Scene,
    private clock: () => number = () => performance.now(),
  ) {}
  // After a change that gives materials other shaders.
  reset() {
    this.asked = new WeakSet();
  }
  // Asks for up to `ms`, going round the scene, a few dozen meshes at most.
  step(ms: number) {
    const { meshes } = this.scene,
      until = this.clock() + ms;
    for (let k = Math.min(64, meshes.length); k > 0; k--) {
      this.at = (this.at + 1) % meshes.length;
      const m = meshes[this.at];
      if (!m.material || !m.subMeshes?.length || this.asked.has(m)) continue;
      this.asked.add(m);
      // One with no copies set out just now would ask for the shader of a
      // mesh that stands alone.
      const bare =
        m instanceof Mesh &&
        !m.thinInstanceCount &&
        m.isVerticesDataPresent("world0");
      if (bare) m.thinInstanceCount = 1;
      m.isReady(true);
      if (bare) m.thinInstanceCount = 0;
      if (this.clock() >= until) return;
    }
  }
}
