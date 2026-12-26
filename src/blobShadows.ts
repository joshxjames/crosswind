import {
  Color3,
  Constants,
  ImageProcessingConfiguration,
  Matrix,
  Mesh,
  Quaternion,
  StandardMaterial,
  Vector3,
  VertexData,
  type Scene,
} from "@babylonjs/core";

// A soft dark disc on the ground under each figure, for Low, which draws no
// shadow map: it keeps people from floating over the paving. One mesh, drawn
// as thin instances, a few hundred triangles in all.
type Point = { x: number; y: number; z: number };
export const blobLimit = 48,
  blobReach = 40;
// Size, and whether it shows, by how far the figure is above where it
// stands: the blob shrinks as it leaps and is gone high up.
export function blobLook(height: number) {
  const h = Math.max(0, height);
  return {
    scale: 1 / (1 + 0.35 * h),
    alpha: Math.max(0, 1 - h / 4),
  };
}
// The figures to mark, nearest the eye first, at most `blobLimit`.
export function nearestBlobs<T extends Point>(eye: Point, at: T[]) {
  return at
    .map((p) => ({ p, d: Math.hypot(p.x - eye.x, p.z - eye.z) }))
    .filter((e) => e.d < blobReach)
    .sort((a, b) => a.d - b.d)
    .slice(0, blobLimit)
    .map((e) => e.p);
}
// A disc one metre across, grey at the centre and white at the rim, in
// vertex colours: centre, a middle ring and the rim.
function discData(segments = 18) {
  const positions = [0, 0, 0],
    colors = [0.36, 0.36, 0.38, 1],
    indices: number[] = [];
  const rings = [
    [0.24, 0.55],
    [0.5, 1],
  ];
  for (const [r, c] of rings)
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      colors.push(c, c, c + 0.02 * (1 - c), 1);
    }
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    indices.push(0, 1 + j, 1 + i);
    indices.push(1 + i, 1 + j, 1 + segments + j);
    indices.push(1 + i, 1 + segments + j, 1 + segments + i);
  }
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  return data;
}
export function createBlobShadows(scene: Scene) {
  // Multiplied over what is beneath: white leaves it as it is, the grey
  // centre darkens it.
  const mat = new StandardMaterial("blob", scene);
  // Unlit, the colour is the emissive times the vertex colours.
  mat.disableLighting = true;
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.fogEnabled = false;
  mat.backFaceCulling = false;
  // In the transparent pass, multiplied onto the ground.
  mat.alpha = 0.999;
  mat.alphaMode = Constants.ALPHA_MULTIPLY;
  mat.disableDepthWrite = true;
  // Its own, switched off: through the scene's tone curve white comes out
  // at about 0.8 and the whole disc would darken the ground.
  mat.imageProcessingConfiguration = new ImageProcessingConfiguration();
  mat.imageProcessingConfiguration.isEnabled = false;
  mat.zOffset = -2;
  mat.zOffsetUnits = -4;
  const disc = new Mesh("blob", scene);
  discData().applyToMesh(disc);
  disc.material = mat;
  disc.isPickable = false;
  // Its bounds are the one disc at the origin, not the instances.
  disc.alwaysSelectAsActiveMesh = true;
  disc.receiveShadows = false;
  const matrices = new Float32Array(blobLimit * 16),
    m = new Matrix(),
    scale = new Vector3(),
    turn = Quaternion.Identity(),
    at = new Vector3();
  disc.thinInstanceSetBuffer("matrix", matrices, 16, false);
  disc.thinInstanceCount = 0;
  disc.setEnabled(false);
  let on = false;
  return {
    // Shown only while there is no shadow map.
    enable(yes: boolean) {
      on = yes;
      disc.setEnabled(yes);
    },
    // Each figure's feet, where it stands, and its width in metres.
    update(eye: Point, figures: (Point & { ground: number; width: number })[]) {
      if (!on) return;
      let n = 0;
      for (const f of nearestBlobs(eye, figures)) {
        const look = blobLook(f.y - f.ground),
          w = f.width * look.scale;
        if (look.alpha <= 0) continue;
        scale.set(w, 1, w);
        // Above the paving's relief (the setts stand a little proud of
        // the ground the figures walk on), the depth offset doing the rest.
        at.set(f.x, f.ground + 0.1, f.z);
        Matrix.ComposeToRef(scale, turn, at, m);
        m.copyToArray(matrices, n * 16);
        n++;
      }
      disc.thinInstanceCount = n;
      disc.thinInstanceBufferUpdated("matrix");
    },
  };
}
