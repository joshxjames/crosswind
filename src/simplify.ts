// A model made plainer for seeing from afar: corners that fall within one
// small cube become one, and triangles that close up are dropped. Each part
// (a run of the index with a material of its own) is done by itself, and
// corners facing different ways stay apart, so that thin things such as a
// cloak keep both their sides.

export type Shape = {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  uvs: ArrayLike<number>;
  indices: ArrayLike<number>;
  // Runs of the index.
  parts: { first: number; count: number }[];
};
export type Plain = {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  parts: { first: number; count: number; start: number; corners: number }[];
};
// Which of six ways a normal mostly faces.
const side = (x: number, y: number, z: number) => {
  const ax = Math.abs(x),
    ay = Math.abs(y),
    az = Math.abs(z);
  return ax >= ay && ax >= az
    ? x < 0
      ? 0
      : 1
    : ay >= az
      ? y < 0
        ? 2
        : 3
      : z < 0
        ? 4
        : 5;
};
// `cell`: the cube's edge in metres.
export function simplify(g: Shape, cell: number): Plain {
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    parts: Plain["parts"] = [];
  for (const { first, count } of g.parts) {
    const start = positions.length / 3,
      from = indices.length,
      cubes = new Map<string, number[]>(),
      joined = new Map<number, number>();
    // The corners of each cube.
    for (let i = first; i < first + count; i++) {
      const v = g.indices[i];
      if (joined.has(v)) continue;
      joined.set(v, -1);
      const key =
        Math.floor(g.positions[v * 3] / cell) +
        "," +
        Math.floor(g.positions[v * 3 + 1] / cell) +
        "," +
        Math.floor(g.positions[v * 3 + 2] / cell) +
        "," +
        side(g.normals[v * 3], g.normals[v * 3 + 1], g.normals[v * 3 + 2]);
      const list = cubes.get(key);
      if (list) list.push(v);
      else cubes.set(key, [v]);
    }
    for (const list of cubes.values()) {
      const at = [0, 0, 0],
        n = [0, 0, 0];
      for (const v of list)
        for (let k = 0; k < 3; k++) {
          at[k] += g.positions[v * 3 + k] / list.length;
          n[k] += g.normals[v * 3 + k];
        }
      // The texture is taken at the corner nearest the middle: a mean of
      // several could lie anywhere on the sheet.
      let best = list[0],
        least = Infinity;
      for (const v of list) {
        const d = Math.hypot(
          g.positions[v * 3] - at[0],
          g.positions[v * 3 + 1] - at[1],
          g.positions[v * 3 + 2] - at[2],
        );
        if (d < least) {
          least = d;
          best = v;
        }
      }
      const l = Math.hypot(n[0], n[1], n[2]) || 1,
        id = positions.length / 3;
      positions.push(at[0], at[1], at[2]);
      normals.push(n[0] / l, n[1] / l, n[2] / l);
      uvs.push(g.uvs[best * 2], g.uvs[best * 2 + 1]);
      for (const v of list) joined.set(v, id);
    }
    const had = new Set<string>();
    for (let i = first; i < first + count; i += 3) {
      const a = joined.get(g.indices[i])!,
        b = joined.get(g.indices[i + 1])!,
        c = joined.get(g.indices[i + 2])!;
      if (a === b || b === c || a === c) continue;
      // The same triangle again, turned round or not.
      const key =
        a < b && a < c
          ? a + "," + b + "," + c
          : b < c
            ? b + "," + c + "," + a
            : c + "," + a + "," + b;
      if (had.has(key)) continue;
      had.add(key);
      indices.push(a, b, c);
    }
    parts.push({
      first: from,
      count: indices.length - from,
      start,
      corners: positions.length / 3 - start,
    });
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: Float32Array.from(uvs),
    indices: Uint32Array.from(indices),
    parts,
  };
}
