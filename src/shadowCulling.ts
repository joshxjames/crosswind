import {
  CascadedShadowGenerator,
  Frustum,
  Matrix,
  Plane,
  Vector3,
  type AbstractMesh,
  type Camera,
  type ShadowGenerator,
} from "@babylonjs/core";

// Shadow casters are drawn once per cascade, so a caster that cannot throw
// a shadow into view is a wasted draw call in every cascade. Each pass keeps
// only the casters whose shadow can land in the camera's view:
// - the caster, swept along the light down to the ground, must touch the
//   camera's frustum;
// - in a cascade, it must also fall inside that cascade's square in light
//   space, and be at least about a texel across there.
// Returns a getCustomRenderList for the generator's shadow map.
export function cullCasters(
  generator: ShadowGenerator | CascadedShadowGenerator,
  camera: () => Camera | null,
  size: number,
) {
  const planes = Array.from({ length: 6 }, () => new Plane(0, 0, 0, 0)),
    viewProjection = new Matrix(),
    end = new Vector3(),
    ndc = new Vector3(),
    light = new Vector3(),
    lists: AbstractMesh[][] = [];
  let planesFrame = -1;
  const cascaded = generator instanceof CascadedShadowGenerator;
  return (
    layer: number,
    list: readonly AbstractMesh[] | null,
    length: number,
  ): AbstractMesh[] | null => {
    if (!list) return null;
    const out = (lists[layer] ??= []);
    out.length = 0;
    const eye = camera(),
      scene = generator.getLight().getScene();
    if (!eye) {
      for (let i = 0; i < length; i++) out.push(list[i]);
      return out;
    }
    // The camera's planes once a frame: the shadow passes replace the
    // scene's own with the light's.
    const frameId = scene.getFrameId();
    if (frameId !== planesFrame) {
      planesFrame = frameId;
      eye
        .getViewMatrix()
        .multiplyToRef(eye.getProjectionMatrix(), viewProjection);
      Frustum.GetPlanesToRef(viewProjection, planes);
    }
    const dir = light.copyFrom(generator.getLight().getShadowDirection());
    dir.normalize();
    const down = Math.max(0.05, -dir.y);
    const transform = cascaded
        ? generator.getCascadeTransformMatrix(layer)
        : undefined,
      projection = cascaded
        ? generator.getCascadeProjectionMatrix(layer)
        : undefined,
      sx = projection ? Math.abs(projection.m[0]) : 0,
      sy = projection ? Math.abs(projection.m[5]) : 0,
      // Half a texel in the cascade's clip space.
      texel = 1 / size;
    for (let i = 0; i < length; i++) {
      const m = list[i];
      const sphere = m.getBoundingInfo().boundingSphere,
        c = sphere.centerWorld,
        r = sphere.radiusWorld;
      if (transform && projection) {
        Vector3.TransformCoordinatesToRef(c, transform, ndc);
        const rx = r * sx,
          ry = r * sy;
        if (Math.abs(ndc.x) - rx > 1 || Math.abs(ndc.y) - ry > 1) continue;
        // Too small to cover a texel of this cascade.
        if (rx < texel) continue;
      }
      // The shadow runs along the light until it meets the ground, which
      // in town lies at most a few metres below the caster's foot.
      const reach = Math.min(220, (2 * r + 30) / down);
      end.set(c.x + dir.x * reach, c.y + dir.y * reach, c.z + dir.z * reach);
      let seen = true;
      for (const p of planes)
        if (p.dotCoordinate(c) <= -r && p.dotCoordinate(end) <= -r) {
          seen = false;
          break;
        }
      if (seen) out.push(m);
    }
    return out;
  };
}
