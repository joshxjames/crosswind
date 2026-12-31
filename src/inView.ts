import type { Mesh } from "@babylonjs/core";
import { river } from "./nature";
import { sight } from "./sight";

// Copies of one model scattered over the country, drawn only where they can
// be seen. They share a mesh and one draw call, which the engine can only
// draw or leave out whole, so each frame those in view, or whose shadows are,
// are written to the front of its buffers and the count set to them. It is
// done with the frame's own camera, so a quick turn shows no gaps.
type Copies = {
  mesh: Mesh;
  // Everything there is: matrices, colours, and how far up from its foot and
  // out from its middle a copy reaches.
  matrices: Float32Array;
  colours: Float32Array;
  reach: Float32Array;
  // What the buffers hold.
  shownMatrices: Float32Array;
  shownColours: Float32Array;
  shown: Uint32Array;
  count: number;
};
// Twice the height of the river's surface: what stands so far over it is seen
// in it as far under.
const waterline = 2 * river.level;
export class InView {
  private all = new Map<Mesh, Copies>();
  // `tall` and `wide`: the model's own height and half its width in metres.
  set(
    mesh: Mesh,
    matrices: Float32Array,
    colours: Float32Array,
    tall: number,
    wide: number,
  ) {
    const n = matrices.length / 16;
    if (!n) {
      this.all.delete(mesh);
      mesh.setEnabled(false);
      return;
    }
    const reach = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      reach[i * 2] =
        tall * Math.hypot(matrices[o + 4], matrices[o + 5], matrices[o + 6]);
      reach[i * 2 + 1] =
        wide * Math.hypot(matrices[o], matrices[o + 1], matrices[o + 2]);
    }
    const c: Copies = {
      mesh,
      matrices,
      colours,
      reach,
      shownMatrices: matrices.slice(),
      shownColours: colours.slice(),
      shown: Uint32Array.from({ length: n }, (_, i) => i),
      count: n,
    };
    this.all.set(mesh, c);
    // Its bounds are those of all the copies, for the shadow passes.
    mesh.thinInstanceSetBuffer("matrix", c.shownMatrices, 16, false);
    mesh.thinInstanceSetBuffer("color", c.shownColours, 4, false);
    this.pick(c);
  }
  // Before each frame is drawn, once the camera is placed.
  update() {
    for (const c of this.all.values()) this.pick(c);
  }
  private pick(c: Copies) {
    const { matrices, colours, reach, shown } = c;
    let n = 0,
      changed = false;
    for (let i = 0; i < reach.length / 2; i++) {
      const o = i * 16,
        half = reach[i * 2] / 2,
        x = matrices[o + 12],
        y = matrices[o + 13] + half,
        z = matrices[o + 14],
        r = Math.hypot(half, reach[i * 2 + 1]) + 0.5;
      // Itself, its shadow, or its image in the river below it.
      if (!sight.sees(x, y, z, r, half) && !sight.sees(x, waterline - y, z, r))
        continue;
      if (n >= c.count || shown[n] !== i) {
        shown[n] = i;
        changed = true;
        c.shownMatrices.set(matrices.subarray(o, o + 16), n * 16);
        c.shownColours.set(colours.subarray(i * 4, i * 4 + 4), n * 4);
      }
      n++;
    }
    if (!changed && n === c.count) return;
    c.count = n;
    c.mesh.setEnabled(n > 0);
    c.mesh.thinInstanceCount = n;
    if (!n || !changed) return;
    c.mesh.thinInstanceBufferUpdated("matrix");
    c.mesh.thinInstanceBufferUpdated("color");
  }
  dispose() {
    this.all.clear();
  }
}
