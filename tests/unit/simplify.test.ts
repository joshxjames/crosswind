import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { parseModel } from "../../src/characterRig";
import { simplify } from "../../src/simplify";

function figure(name: string) {
  const b = readFileSync(
      resolve(__dirname, `../../assets/models/characters/${name}.glb`),
    ),
    model = parseModel(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
    ),
    g = {
      positions: [] as number[],
      normals: [] as number[],
      uvs: [] as number[],
      indices: [] as number[],
      parts: [] as { first: number; count: number }[],
    };
  for (const p of model.primitives) {
    const base = g.positions.length / 3;
    for (const x of p.positions) g.positions.push(x);
    for (const x of p.normals) g.normals.push(x);
    for (const x of p.uvs) g.uvs.push(x);
    g.parts.push({ first: g.indices.length, count: p.indices.length });
    for (const i of p.indices) g.indices.push(i + base);
  }
  return g;
}
const area = (g: {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}) => {
  // Seen from in front: what a crowd at a distance covers.
  const seen = new Set<string>();
  for (let i = 0; i < g.indices.length; i += 3) {
    const at = [0, 1, 2].map((k) => {
      const v = g.indices[i + k] * 3;
      return [g.positions[v], g.positions[v + 1]];
    });
    for (let a = 0; a <= 4; a++)
      for (let b = 0; a + b <= 4; b++) {
        const [x, y] = [0, 1].map(
          (k) =>
            at[0][k] +
            ((at[1][k] - at[0][k]) * a + (at[2][k] - at[0][k]) * b) / 4,
        );
        seen.add(Math.round(x / 0.06) + "," + Math.round(y / 0.06));
      }
  }
  return seen;
};
for (const name of ["ranger", "rangerf", "peasant", "peasantf"])
  test(`${name} from afar is far plainer and the same shape`, () => {
    const g = figure(name),
      s = simplify(g, 0.06);
    expect(s.indices.length).toBeLessThan(g.indices.length / 4);
    expect(s.indices.length).toBeGreaterThan(3000);
    expect(s.parts.length).toBe(g.parts.length);
    // Each part's corners are its own.
    for (const p of s.parts)
      for (let i = p.first; i < p.first + p.count; i++) {
        expect(s.indices[i]).toBeGreaterThanOrEqual(p.start);
        expect(s.indices[i]).toBeLessThan(p.start + p.corners);
      }
    // The outline is filled as the full figure fills it.
    const full = area(g),
      plain = area(s);
    let missing = 0;
    for (const k of full) if (!plain.has(k)) missing++;
    expect(missing / full.size).toBeLessThan(0.12);
    for (let i = 0; i < s.normals.length; i += 3)
      expect(
        Math.hypot(s.normals[i], s.normals[i + 1], s.normals[i + 2]),
      ).toBeCloseTo(1, 2);
  });
