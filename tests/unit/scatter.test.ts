import { describe, expect, it } from "vitest";
import { sky } from "../../src/daylight";
import { defaultCustom, presets, resolve } from "../../src/quality";
import {
  playerRim,
  rimLight,
  scatterAfterLights,
  scatterBeforeLights,
  scatterLevel,
  scatterLightFunction,
  scatterLightHooks,
  scatterLooks,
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
      expect(transmits(look, 1)).toBe(true);
    }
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
