import { describe, expect, it } from "vitest";
import { sky } from "../../src/daylight";
import { defaultCustom, presets, resolve } from "../../src/quality";
import {
  lanternGlass,
  lanternGlassFragment,
  lanternGlassLight,
  lanternGlassVertex,
  playerRim,
  rimLight,
  scatterAfterLights,
  scatterBeforeLights,
  scatterLevel,
  scatterLightFunction,
  scatterLightHooks,
  scatterDefinitions,
  scatterLooks,
  surfaceRim,
  surfaceRimWeight,
  transmits,
} from "../../src/scatterShading";
import { scatterKind } from "../../src/characterModel";

describe("light through thin things", () => {
  it("is paid for by the higher presets only", () => {
    const order = [presets.low, presets.medium, presets.high, presets.ultra];
    // Low has no light through anything, and no rim.
    expect(scatterLevel(presets.low)).toBe(0);
    expect(presets.low.rim).toBe(0);
    for (const look of Object.values(scatterLooks))
      expect(transmits(look, 0)).toBe(false);
    // Each level costs at least as much as the one before.
    for (let i = 1; i < order.length; i++) {
      expect(order[i].translucency).toBeGreaterThanOrEqual(
        order[i - 1].translucency,
      );
      expect(order[i].rim).toBeGreaterThanOrEqual(order[i - 1].rim);
    }
    // Auto (Medium) has the sun through skin, leaves and cloth; High adds
    // the lamps.
    expect(scatterLevel(resolve("auto", defaultCustom(), false))).toBe(1);
    expect(scatterLevel(presets.high)).toBe(2);
    expect(scatterLevel(resolve("auto", defaultCustom(), true))).toBe(0);
    // Custom follows the post-processing switch.
    const custom = defaultCustom();
    expect(scatterLevel(resolve("custom", custom, false))).toBe(1);
    expect(
      scatterLevel(resolve("custom", { ...custom, post: true }, false)),
    ).toBe(2);
    for (const q of order) {
      expect(q.rim).toBeGreaterThanOrEqual(0);
      expect(q.rim).toBeLessThanOrEqual(1);
    }
  });
  it("gives each kind of surface its own look", () => {
    const { skin, leaf, cloth, hair, wear } = scatterLooks;
    // Skin glows red-orange; leaves yellow-green; cloth keeps its colour.
    expect(skin.tint[0]).toBeGreaterThan(skin.tint[1] * 2);
    expect(skin.tint[1]).toBeGreaterThan(skin.tint[2]);
    expect(leaf.tint[2]).toBeLessThan(leaf.tint[1]);
    // Skin wraps furthest round the terminator, and keeps its glow to the
    // tight curves of ears and fingers.
    expect(skin.wrap).toBeGreaterThan(leaf.wrap);
    expect(skin.thin).toBeGreaterThan(0.5);
    // Sheets show light through from behind; worn clothes do not.
    expect(cloth.sheet).toBeGreaterThan(leaf.sheet);
    expect(wear.through + wear.sheet).toBe(0);
    // Only figures take the rim.
    expect(leaf.rim).toBe(0);
    expect(cloth.rim).toBe(0);
    expect(hair.rim).toBeGreaterThan(0);
    for (const look of Object.values(scatterLooks)) {
      expect(look.floor).toBeGreaterThanOrEqual(0);
      expect(look.floor).toBeLessThan(0.5);
      expect(look.thin).toBeGreaterThanOrEqual(0);
      expect(look.thin).toBeLessThanOrEqual(1);
      // Everything but the world's surfaces passes some light.
      expect(transmits(look, 1)).toBe(look.surface === 0);
    }
    // The world's surfaces take a rim much fainter than the figures'.
    const { surface } = scatterLooks;
    expect(surface.surface).toBe(1);
    expect(surface.rim).toBeGreaterThan(0);
    expect(surface.rim).toBeLessThanOrEqual(skin.rim * 8);
  });
  it("sorts a model's materials into kinds", () => {
    expect(scatterKind("maleSkin")).toBe("skin");
    expect(scatterKind("femaleSkin")).toBe("skin");
    expect(scatterKind("hair1")).toBe("hair");
    expect(scatterKind("eyes")).toBe(null);
    expect(scatterKind("ranger")).toBe("wear");
    expect(scatterKind("peasant")).toBe("wear");
  });
});

describe("rim light", () => {
  it("is faint at noon and strongest at dusk and at night", () => {
    const noon = rimLight(sky(12)),
      afternoon = rimLight(sky(15)),
      dusk = rimLight(sky(17.9)),
      night = rimLight(sky(0)),
      dawn = rimLight(sky(6.1));
    expect(noon.strength).toBeLessThan(afternoon.strength + 1e-9);
    expect(dusk.strength).toBeGreaterThan(noon.strength * 1.8);
    expect(night.strength).toBeGreaterThan(noon.strength * 2);
    expect(dawn.strength).toBeGreaterThan(noon.strength * 1.8);
    // Over the whole day it never runs away.
    for (let h = 0; h < 24; h += 0.25) {
      const r = rimLight(sky(h));
      expect(r.strength).toBeGreaterThan(0);
      expect(r.strength).toBeLessThanOrEqual(1);
      expect(Math.max(...r.colour)).toBeCloseTo(1, 5);
      for (const c of r.colour) expect(c).toBeGreaterThanOrEqual(0);
    }
  });
  it("is warm in the low sun and cool under the moon", () => {
    const dusk = rimLight(sky(17.9)),
      night = rimLight(sky(0));
    expect(dusk.colour[0]).toBeGreaterThan(dusk.colour[2]);
    expect(night.colour[2]).toBeGreaterThan(night.colour[0]);
  });
  it("dims under rain", () => {
    expect(rimLight(sky(0, 1), 1).strength).toBeLessThan(
      rimLight(sky(0)).strength,
    );
  });
  it("is brighter on the player", () => {
    expect(playerRim.boost).toBeGreaterThan(1);
    expect(playerRim.radius).toBeGreaterThan(0.5);
    expect(playerRim.radius).toBeLessThan(1.5);
  });
});

describe("shader code", () => {
  const all = [
    scatterBeforeLights,
    scatterLightFunction,
    scatterAfterLights,
    ...Object.values(scatterLightHooks),
  ].join("\n");
  it("balances its preprocessor blocks", () => {
    for (const code of [
      scatterBeforeLights,
      scatterLightFunction,
      scatterAfterLights,
      ...Object.values(scatterLightHooks),
    ]) {
      const opens = code.match(/#if(def|ndef)?\b/g)?.length ?? 0;
      expect(code.match(/#endif/g)?.length ?? 0).toBe(opens);
      expect(code.split("{").length).toBe(code.split("}").length);
    }
  });
  it("hooks the lights loop as Babylon writes it", async () => {
    const { ShaderStore } = await import("@babylonjs/core");
    await import("@babylonjs/core/Shaders/ShadersInclude/lightFragment");
    const light = ShaderStore.IncludesShadersStore["lightFragment"].replace(
      /\{X\}/g,
      "0",
    );
    // Every hook finds its place in a light's code.
    for (const key of Object.keys(scatterLightHooks)) {
      expect(key.startsWith("!")).toBe(true);
      expect(new RegExp(key.slice(1)).test(light)).toBe(true);
    }
    // The hooks keep what they match.
    for (const value of Object.values(scatterLightHooks))
      expect(value.startsWith("$0")).toBe(true);
    // The hemispheric fill does not pass through; the lamps only from
    // the higher level.
    expect(all).toContain("scOn = 0.0;");
    expect(all).toContain("scOn = scLamps;");
  });
  it("adds to the diffuse light and the rim as emission", () => {
    expect(scatterAfterLights).toContain("finalDiffuse +=");
    expect(scatterAfterLights).toContain("finalEmissive +=");
  });
});

describe("rim on the world's surfaces", () => {
  const stone: [number, number, number] = [0.3, 0.28, 0.25];
  const steel: [number, number, number] = [0.55, 0.56, 0.6];
  const brass: [number, number, number] = [0.6, 0.4, 0.12];
  const lum = (c: number[]) => (c[0] + c[1] + c[2]) / 3;
  it("is nothing looking straight on, and grows towards grazing", () => {
    for (const [r, m] of [
      [0.9, 0],
      [0.4, 1],
    ]) {
      expect(lum(surfaceRimWeight(1, r, m, stone, 0))).toBeCloseTo(0, 6);
      let last = -1;
      for (let nv = 1; nv >= 0; nv -= 0.05) {
        const w = lum(surfaceRimWeight(nv, r, m, stone, 0));
        expect(w).toBeGreaterThanOrEqual(last - 1e-9);
        last = w;
      }
    }
  });
  it("is dulled by roughness and kept off level ground", () => {
    const at = (r: number, up = 0) =>
      lum(surfaceRimWeight(0.2, r, 0, stone, up));
    expect(at(0.95)).toBeLessThan(at(0.3) * 0.5);
    expect(at(0.95)).toBeGreaterThan(0);
    // Rough stone stays near a figure's at the same angle, under twice
    // it at grazing and further from grazing alike.
    expect(at(0.95) * scatterLooks.surface.rim).toBeLessThan(
      2 * 0.8 ** 3.5 * scatterLooks.skin.rim,
    );
    expect(
      lum(surfaceRimWeight(0.6, 0.95, 0, stone, 0)) * scatterLooks.surface.rim,
    ).toBeLessThan(2 * 0.4 ** 3.5 * scatterLooks.skin.rim * 0.65);
    // Upward faces (the far ground is all grazing) lose most of it.
    expect(at(0.9, 1)).toBeLessThan(at(0.9, 0) * 0.2);
    // Walls keep it.
    expect(at(0.9, 0.3)).toBeCloseTo(at(0.9, 0), 6);
  });
  it("is sharper and brighter on metal, and takes its colour", () => {
    const metal = (nv: number, r = 0.35) =>
      surfaceRimWeight(nv, r, 1, brass, 0);
    const wood = (nv: number) => surfaceRimWeight(nv, 0.35, 0, brass, 0);
    // Brighter right at the edge, and falling off sooner away from it.
    expect(lum(metal(0.03))).toBeGreaterThan(lum(wood(0.03)) * 1.5);
    expect(lum(metal(0.4)) / lum(metal(0.03))).toBeLessThan(
      lum(wood(0.4)) / lum(wood(0.03)),
    );
    // Tinted: brass is warm, steel near grey; a dielectric stays white.
    const b = metal(0.1);
    expect(b[0]).toBeGreaterThan(b[2] * 2);
    const s = surfaceRimWeight(0.1, 0.35, 1, steel, 0);
    expect(s[2] / s[0]).toBeGreaterThan(0.95);
    expect(s[2] / s[0]).toBeLessThan(1.15);
    const w = wood(0.1);
    expect(w[0]).toBeCloseTo(w[2], 9);
    // A polished blade's edge beats rusted iron's; metal does not care
    // which way it faces.
    expect(lum(metal(0.1, 0.2))).toBeGreaterThan(lum(metal(0.1, 0.9)) * 1.8);
    expect(lum(surfaceRimWeight(0.1, 0.35, 1, brass, 1))).toBeCloseTo(
      lum(metal(0.1)),
      9,
    );
    expect(surfaceRim.metalPower).toBeGreaterThan(surfaceRim.power);
  });
  it("matches the shader's constants and is in the rim's code", () => {
    expect(scatterDefinitions).toContain("vec3 scSurfaceRim(");
    expect(scatterDefinitions).toContain(surfaceRim.metalPower.toFixed(3));
    expect(scatterAfterLights).toContain("scSurfaceRim(");
    expect(scatterAfterLights).toContain("reflectivityOut.metallic");
  });
});

describe("lantern glass", () => {
  it("is brightest looking straight through at the flame", () => {
    const facing = lanternGlassLight(1, 0),
      beside = lanternGlassLight(1, lanternGlass.radius * 2),
      grazing = lanternGlassLight(0.1, lanternGlass.radius * 2);
    expect(facing[0]).toBeGreaterThan(beside[0] * 1.8);
    expect(beside[0]).toBeGreaterThan(0.25);
    // The edge is faint: a little under the glow seen straight on, and
    // warm.
    expect(grazing[0]).toBeGreaterThan(beside[0] * 0.6);
    expect(grazing[0]).toBeLessThan(facing[0]);
    expect(grazing[0]).toBeGreaterThan(grazing[2]);
    // It never takes the glow up past what the pane had by much.
    for (let nv = 0; nv <= 1; nv += 0.1)
      for (const c of lanternGlassLight(nv, 0)) expect(c).toBeLessThan(1.6);
  });
  it("hooks the unlit material's emission", async () => {
    const { ShaderStore } = await import("@babylonjs/core");
    await import("@babylonjs/core/Shaders/default.fragment");
    const fragment = ShaderStore.ShadersStore["defaultPixelShader"];
    const code = lanternGlassFragment();
    for (const key of Object.keys(code).filter((k) => k.startsWith("!")))
      expect(new RegExp(key.slice(1)).test(fragment)).toBe(true);
    for (const c of [
      ...Object.values(code),
      ...Object.values(lanternGlassVertex),
    ]) {
      const opens = c.match(/#if(def|ndef)?\b/g)?.length ?? 0;
      expect(c.match(/#endif/g)?.length ?? 0).toBe(opens);
    }
    expect(lanternGlassVertex.CUSTOM_VERTEX_MAIN_END).toContain("finalWorld");
  });
});
