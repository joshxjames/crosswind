import { describe, expect, it } from "vitest";
import {
  fragmentDefinitions,
  fragmentSurface,
  lookFor,
  looks,
  looksGlsl,
  plain,
  surfaceNames,
} from "../../src/characterShading";
import { surfaces } from "../../src/figure";

describe("character surfaces", () => {
  it("numbers the surfaces as the figure does", () => {
    for (const [name, id] of Object.entries(surfaces))
      expect(surfaceNames[id]).toBe(name);
    expect(surfaceNames.length).toBe(Object.keys(surfaces).length);
  });
  it("maps each surface to its physical parameters", () => {
    expect(lookFor(surfaces.skin).roughness).toBeCloseTo(0.55);
    expect(lookFor(surfaces.cloth).roughness).toBeCloseTo(0.9);
    expect(lookFor(surfaces.leather).roughness).toBeCloseTo(0.6);
    expect(lookFor(surfaces.mail)).toMatchObject({
      metallic: 0.9,
      roughness: 0.4,
    });
    expect(lookFor(surfaces.plate)).toMatchObject({
      metallic: 1,
      roughness: 0.25,
    });
    // Only armour is metal.
    for (const name of surfaceNames)
      expect(looks[name].metallic > 0).toBe(
        name === "mail" || name === "plate",
      );
    // Wool is fuzzier than linen.
    expect(looks.wool.sheen).toBeGreaterThan(looks.cloth.sheen);
  });
  it("keeps every parameter in range", () => {
    for (const look of [...Object.values(looks), plain])
      for (const v of Object.values(look)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
  });
  it("falls back to the plain look for an unknown surface", () => {
    expect(lookFor(-1)).toBe(plain);
    expect(lookFor(42)).toBe(plain);
    // Interpolated ids round to the nearest surface.
    expect(lookFor(4.02)).toBe(looks.mail);
  });
  it("writes the table into the shader in id order", () => {
    const glsl = looksGlsl();
    const thresholds = [...glsl.matchAll(/if \(s < ([\d.]+)\)/g)].map((m) =>
      Number(m[1]),
    );
    expect(thresholds).toEqual(surfaceNames.map((_, i) => i + 0.5));
    // Branch i carries surface i's roughness and metallic.
    const rows = [...glsl.matchAll(/a = vec4\(([^)]*)\)/g)].map((m) =>
      m[1].split(",").map(Number),
    );
    surfaceNames.forEach((name, i) => {
      expect(rows[i][0]).toBeCloseTo(looks[name].roughness, 3);
      expect(rows[i][1]).toBeCloseTo(looks[name].metallic, 3);
    });
    // The last row is the fallback.
    expect(rows[surfaceNames.length][0]).toBeCloseTo(plain.roughness, 3);
    // GLSL ES 1.0 has no constant arrays.
    expect(glsl).not.toMatch(/\[\s*\d+\s*\]/);
  });
  it("branches on every surface in the fragment code", () => {
    const code = fragmentDefinitions() + fragmentSurface;
    for (let i = 0; i < surfaceNames.length; i++)
      expect(code).toContain(`cwS < ${(i + 0.5).toFixed(3)}`);
    // Brackets balance, so a typo does not reach the GPU.
    const count = (c: string) => code.split(c).length - 1;
    expect(count("{")).toBe(count("}"));
    expect(count("(")).toBe(count(")"));
  });
});
