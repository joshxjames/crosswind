import {
  Frustum,
  Matrix,
  Mesh,
  Vector3,
  type Plane,
  type Scene,
} from "@babylonjs/core";

// What the scene holds and what the last frame drew of it, by kind, for the
// benchmark: how much geometry is kept, how many triangles were sent to be
// drawn, and how many of those were for things outside the view.
export type Tally = {
  kind: string;
  meshes: number;
  drawn: number;
  // Thousands of triangles sent, and of those how many lay out of view.
  sent: number;
  unseen: number;
  // Megabytes of vertices, indices and instances.
  mb: number;
};
const kindOf = (name: string) =>
  name.replace(/^(far\.town|nature\.[a-z]+).*$/, "$1").replace(/[\s#|\d].*$/, "");
const outside = (planes: Plane[], at: Vector3, r: number) =>
  planes.some((p) => p.dotCoordinate(at) <= -r);
export function census(scene: Scene): Tally[] {
  const kinds = new Map<string, Tally>(),
    // The camera's own: the shadow passes leave the light's in the scene.
    planes = Frustum.GetPlanes(scene.activeCamera!.getTransformationMatrix()),
    active = new Set(
      scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length),
    ),
    counted = new Set<unknown>(),
    m4 = new Matrix(),
    at = new Vector3();
  for (const m of scene.meshes) {
    const kind = kindOf(m.name) || "other";
    let t = kinds.get(kind);
    if (!t)
      kinds.set(
        kind,
        (t = { kind, meshes: 0, drawn: 0, sent: 0, unseen: 0, mb: 0 }),
      );
    t.meshes++;
    const g = m.geometry;
    if (g && !counted.has(g)) {
      counted.add(g);
      let bytes = (g.getIndices()?.length ?? 0) * 4;
      for (const k of g.getVerticesDataKinds())
        bytes += (g.getVertexBuffer(k)?.getBuffer()?.capacity as number) || 0;
      t.mb += bytes / 1e6;
    }
    if (!active.has(m)) continue;
    t.drawn++;
    const triangles = m.getTotalIndices() / 3,
      sphere = m.getBoundingInfo().boundingSphere;
    const thin = (m instanceof Mesh && m.hasThinInstances && m.thinInstanceCount) || 0;
    if (!thin) {
      t.sent += triangles;
      if (outside(planes, sphere.centerWorld, sphere.radiusWorld))
        t.unseen += triangles;
      continue;
    }
    t.sent += triangles * thin;
    const world = m.getWorldMatrix(),
      // Their matrices as set, one after another.
      data = (
        m as unknown as {
          _thinInstanceDataStorage: { matrixData: Float32Array | null };
        }
      )._thinInstanceDataStorage.matrixData;
    if (!data) continue;
    const raw = m.getRawBoundingInfo().boundingSphere;
    for (let i = 0; i < thin; i++) {
      Matrix.FromArrayToRef(data, i * 16, m4);
      m4.multiplyToRef(world, m4);
      Vector3.TransformCoordinatesToRef(Vector3.ZeroReadOnly, m4, at);
      const s = Math.hypot(data[i * 16], data[i * 16 + 1], data[i * 16 + 2]);
      if (outside(planes, at, Math.max(1, raw.radius * s))) t.unseen += triangles;
    }
  }
  const tidy = (n: number) => Math.round(n * 100) / 100;
  return [...kinds.values()]
    .map((t) => ({
      ...t,
      sent: tidy(t.sent / 1000),
      unseen: tidy(t.unseen / 1000),
      mb: tidy(t.mb),
    }))
    .sort((a, b) => b.sent - a.sent || b.mb - a.mb);
}
