import { heightAt } from "./nature";
import { quarter } from "./riverside";

// The hills as they are drawn: one smooth function (heightAt in
// src/nature.ts), taken at the points of a lattice and joined by triangles.
// src/terrain.ts stands on them, and rocks (src/rocks.ts) lie on them.

// Metres between the points of the lattice, and points along a tile's side.
export const cell = 4,
  tileCells = 32;
const span = tileCells * cell,
  row = tileCells + 1;
const tiles = new Map<number, Float32Array>();
function tileOf(a: number, b: number) {
  const k = (a + 512) * 1024 + b + 512;
  let t = tiles.get(k);
  if (t) return t;
  t = new Float32Array(row * row);
  for (let j = 0; j < row; j++)
    for (let i = 0; i < row; i++)
      t[j * row + i] = heightAt(a * span + i * cell, b * span + j * cell);
  tiles.set(k, t);
  return t;
}
// The height at a point of the lattice, by its indices.
export function node(i: number, j: number) {
  const a = Math.floor(i / tileCells),
    b = Math.floor(j / tileCells);
  return tileOf(a, b)[(j - b * tileCells) * row + i - a * tileCells];
}
export const sheer = (x: number, z: number) =>
  x > quarter.x0 - 30 &&
  x < quarter.x1 + 30 &&
  z > quarter.south - 8 &&
  z < quarter.top + 2;
// The lattice's own height and slope anywhere. Each square is cut from its
// low corner (x and z least) to its high one, as the drawn one is.
export function lattice(x: number, z: number) {
  const u = x / cell,
    v = z / cell,
    i = Math.floor(u),
    j = Math.floor(v),
    a = Math.floor(i / tileCells),
    b = Math.floor(j / tileCells),
    t = tileOf(a, b),
    at = (j - b * tileCells) * row + i - a * tileCells,
    fu = u - i,
    fv = v - j,
    h00 = t[at],
    h11 = t[at + row + 1];
  if (fu >= fv) {
    const h10 = t[at + 1];
    return {
      h: h00 + (h10 - h00) * fu + (h11 - h10) * fv,
      gx: (h10 - h00) / cell,
      gz: (h11 - h10) / cell,
    };
  }
  const h01 = t[at + row];
  return {
    h: h00 + (h01 - h00) * fv + (h11 - h01) * fu,
    gx: (h11 - h01) / cell,
    gz: (h01 - h00) / cell,
  };
}
