import {
  Constants,
  Mesh,
  VertexBuffer,
  type AbstractEngine,
} from "@babylonjs/core";

// Geometry put away small. The streets' houses and everything standing in
// them are a million corners or more, and each is kept twice: by the
// graphics card, and by the page, to give back should the card lose it. At
// full width a corner takes 48 bytes. Normals need no more than a byte an
// axis and colours two a channel, which makes it 32 and looks the same.

const full = (values: ArrayLike<number>) =>
  values instanceof Float32Array ? values : Float32Array.from(values);
// Unit normals as signed bytes, four to a corner so that each starts on a
// whole word.
export function packNormals(n: ArrayLike<number>) {
  const out = new Int8Array((n.length / 3) * 4);
  for (let i = 0, o = 0; i < n.length; i += 3, o += 4) {
    out[o] = Math.round(n[i] * 127);
    out[o + 1] = Math.round(n[i + 1] * 127);
    out[o + 2] = Math.round(n[i + 2] * 127);
  }
  return out;
}
// Colours in linear light as sixteen bits a channel: eight would show in the
// dark browns. Undefined if any is brighter than white, which these cannot
// hold.
export function packColours(c: ArrayLike<number>) {
  const out = new Uint16Array(c.length);
  for (let i = 0; i < c.length; i++) {
    if (c[i] > 1) return undefined;
    out[i] = Math.round(Math.max(0, c[i]) * 65535);
  }
  return out;
}
export function applyPacked(
  mesh: Mesh,
  g: {
    positions: ArrayLike<number>;
    normals: ArrayLike<number>;
    uvs?: ArrayLike<number>;
    colours?: ArrayLike<number>;
    indices: ArrayLike<number>;
  },
) {
  const engine: AbstractEngine = mesh.getEngine();
  mesh.setVerticesData(VertexBuffer.PositionKind, full(g.positions), false);
  mesh.setVerticesBuffer(
    new VertexBuffer(engine, packNormals(g.normals), VertexBuffer.NormalKind, {
      updatable: false,
      useBytes: true,
      stride: 4,
      size: 3,
      type: Constants.BYTE,
      normalized: true,
      takeBufferOwnership: true,
    }),
  );
  if (g.uvs?.length)
    mesh.setVerticesData(VertexBuffer.UVKind, full(g.uvs), false);
  if (g.colours?.length) {
    const small = packColours(g.colours);
    if (small)
      mesh.setVerticesBuffer(
        new VertexBuffer(engine, small, VertexBuffer.ColorKind, {
          updatable: false,
          useBytes: true,
          stride: 8,
          size: 4,
          type: Constants.UNSIGNED_SHORT,
          normalized: true,
          takeBufferOwnership: true,
        }),
      );
    else mesh.setVerticesData(VertexBuffer.ColorKind, full(g.colours), false);
  }
  const corners = g.positions.length / 3;
  mesh.setIndices(
    corners < 65536 ? Uint16Array.from(g.indices) : Uint32Array.from(g.indices),
    corners,
  );
}
