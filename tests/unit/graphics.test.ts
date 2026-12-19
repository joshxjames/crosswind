import { expect, it } from "vitest";
import {
  DayCycle,
  clock,
  dayMinutes,
  sky,
  skyLabel,
  startHour,
} from "../../src/daylight";
import {
  ashlar,
  cobbles,
  dot,
  glazing,
  heights,
  houseFacade,
  houseTile,
  normalMap,
  planks,
  scorch,
  surfaceMap,
  type Pixels,
} from "../../src/textures";
import {
  faceUVs,
  finishOf,
  signal,
  surfaceFor,
  tintFor,
} from "../../src/materials";
import { materials as stock } from "../../src/catalog";
import { damageColour } from "../../src/building";
import { box } from "../../src/world";
import { Combat } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { figureGeometry, outfits, surfaces, townsfolk } from "../../src/figure";
import { makeRig } from "../../src/skeleton";

const length = (v: number[]) => Math.hypot(...v);

it("runs a full day in ten minutes of play and formats the clock", () => {
  const day = new DayCycle();
  expect(day.hour).toBe(startHour);
  for (let i = 0; i < 60 * 60; i++) day.step();
  expect(day.hour).toBeCloseTo(startHour + 24 / dayMinutes, 5);
  for (let i = 0; i < 60 * 60 * (dayMinutes - 1); i++) day.step();
  expect(day.hour).toBeCloseTo(startHour, 4);
  expect(clock(9)).toBe("09:00");
  expect(clock(18.5)).toBe("18:30");
  expect(clock(23.99)).toBe("23:59");
  expect(clock(24.25)).toBe("00:15");
  expect(new DayCycle(22).hour).toBe(22);
});
it("moves the sun across the sky and hands over to the moon at night", () => {
  const noon = sky(12),
    morning = sky(8),
    evening = sky(16),
    midnight = sky(0);
  for (const s of [noon, morning, evening, midnight]) {
    expect(length(s.sun)).toBeCloseTo(1);
    expect(length(s.light)).toBeCloseTo(1);
    // The scene is always lit from above.
    expect(s.light[1]).toBeGreaterThan(0.2);
  }
  expect(noon.sun[1]).toBeGreaterThan(0.85);
  expect(morning.sun[0]).toBeGreaterThan(0.5);
  expect(evening.sun[0]).toBeLessThan(-0.5);
  expect(midnight.sun[1]).toBeLessThan(-0.85);
  expect(noon.light).toEqual(noon.sun);
  expect(midnight.light[0]).toBeCloseTo(
    -midnight.sun[0] /
      length([
        -midnight.sun[0],
        Math.abs(midnight.sun[1]) + 0.35,
        -midnight.sun[2],
      ]),
  );
  expect([noon.daylight, noon.night]).toEqual([1, 0]);
  expect([midnight.daylight, midnight.night]).toEqual([0, 1]);
});
it("lights the scene strongly by day, dimly by night and never jumps", () => {
  expect(sky(12).lightStrength).toBeGreaterThan(1.8);
  expect(sky(0).lightStrength).toBeGreaterThan(0.3);
  expect(sky(0).lightStrength).toBeLessThan(0.6);
  expect(sky(12).ambient).toBeGreaterThan(sky(0).ambient + 0.3);
  expect(sky(0).ambient).toBeGreaterThan(0.25);
  // Sunset is warm, noon is white, moonlight is blue.
  expect(sky(17.6).lightColour[2]).toBeLessThan(sky(12).lightColour[2] - 0.2);
  expect(sky(0).lightColour[2]).toBeGreaterThan(sky(0).lightColour[0]);
  // The light dips to nothing exactly where sun and moon change over.
  let previous = sky(0),
    dimmest = Infinity;
  for (let h = 0.01; h <= 24; h += 0.01) {
    const s = sky(h);
    dimmest = Math.min(dimmest, s.lightStrength);
    expect(Math.abs(s.lightStrength - previous.lightStrength)).toBeLessThan(
      0.12,
    );
    expect(Math.abs(s.ambient - previous.ambient)).toBeLessThan(0.02);
    for (let c = 0; c < 3; c++) {
      expect(Math.abs(s.zenith[c] - previous.zenith[c])).toBeLessThan(0.03);
      expect(Math.abs(s.horizon[c] - previous.horizon[c])).toBeLessThan(0.03);
      expect(s.zenith[c] >= 0 && s.zenith[c] <= 1).toBe(true);
      expect(s.horizon[c] >= 0 && s.horizon[c] <= 1).toBe(true);
    }
    previous = s;
  }
  expect(dimmest).toBeLessThan(0.02);
});
it("colours the sky by hour and greys it in the rain", () => {
  const noon = sky(12),
    dusk = sky(18),
    night = sky(1);
  expect(noon.zenith[2]).toBeGreaterThan(0.8);
  expect(noon.horizon).toEqual([0.81, 0.89, 0.94]);
  // A red horizon at sunset, a dark blue one at night.
  expect(dusk.horizon[0]).toBeGreaterThan(dusk.horizon[2]);
  expect(night.zenith[2]).toBeLessThan(0.2);
  expect(night.zenith[2]).toBeGreaterThan(night.zenith[0]);
  const wet = sky(12, 1);
  expect(wet.zenith[2]).toBeLessThan(noon.zenith[2] - 0.2);
  expect(Math.abs(wet.horizon[0] - wet.horizon[2])).toBeLessThan(0.2);
  expect(wet.lightStrength).toBeCloseTo(noon.lightStrength * 0.4);
  expect(sky(1, 1).horizon[2]).toBeLessThan(0.35);
});
it("shortens enemy sight in the dark and says so", () => {
  expect(sky(12).sight).toBe(1);
  expect(sky(0).sight).toBe(0.6);
  expect(sky(18).sight).toBeCloseTo(0.8);
  expect(skyLabel(sky(12))).toBe("");
  expect(skyLabel(sky(18))).toBe("Dusk");
  expect(skyLabel(sky(6))).toBe("Dawn");
  expect(skyLabel(sky(23))).toBe("Night: enemies see less far");
  // The guard who spots a player 12 m ahead at noon misses them at night.
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c)),
    guard = patrol.agents[0];
  guard.yaw = Math.PI;
  const p = { ...spawn(), x: guard.pos.x, z: guard.pos.z - 12 };
  expect(c.conditions).toEqual({ sight: 1, hearing: 1, rain: 0, hour: 12 });
  expect(patrol.canSee(guard, p)).toBe(true);
  c.conditions = { ...c.conditions, sight: sky(0).sight, hour: 0 };
  expect(patrol.canSee(guard, p)).toBe(false);
});
it("generates height fields that tile and repeat from their seed", () => {
  const size = 64,
    h = heights(size, 5);
  expect(h.length).toBe(size * size);
  expect(Math.min(...h)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...h)).toBeLessThanOrEqual(1);
  expect(Math.max(...h) - Math.min(...h)).toBeGreaterThan(0.3);
  expect(heights(size, 5)).toEqual(h);
  expect(heights(size, 6)).not.toEqual(h);
  // Opposite edges are neighbours: the step across the seam is as small as
  // any step inside the image.
  let inside = 0,
    seam = 0;
  for (let y = 0; y < size; y++) {
    seam = Math.max(seam, Math.abs(h[y * size] - h[y * size + size - 1]));
    for (let x = 1; x < size; x++)
      inside = Math.max(
        inside,
        Math.abs(h[y * size + x] - h[y * size + x - 1]),
      );
  }
  expect(seam).toBeLessThanOrEqual(inside * 1.05);
});
it("builds unit normals and packed surface data", () => {
  const n = normalMap(32, 11);
  expect(n.data.length).toBe(32 * 32 * 4);
  let tilted = 0;
  for (let i = 0; i < n.data.length; i += 4) {
    const v = [0, 1, 2].map((c) => n.data[i + c] / 127.5 - 1);
    expect(length(v)).toBeCloseTo(1, 1);
    // Normals point out of the surface.
    expect(v[2]).toBeGreaterThan(0.3);
    expect(n.data[i + 3]).toBe(255);
    if (Math.abs(v[0]) > 0.05 || Math.abs(v[1]) > 0.05) tilted++;
  }
  expect(tilted).toBeGreaterThan(100);
  // Flatter with less strength.
  const flat = normalMap(32, 11, 0.01);
  expect(flat.data[2]).toBeGreaterThan(250);
  const s = surfaceMap(32, 23);
  for (let i = 0; i < s.data.length; i += 4) {
    expect(s.data[i]).toBeGreaterThan(190);
    expect(s.data[i + 1]).toBeGreaterThan(150);
    expect(s.data[i + 2]).toBe(0);
  }
});
// The largest step across the wrapped seam of an image, against the
// largest step inside it, on one channel.
function seams(p: Pixels, channel: number) {
  const w = p.size,
    h = p.rows ?? p.size,
    at = (x: number, y: number) => p.data[(y * w + x) * 4 + channel];
  let inside = 0,
    seam = 0;
  for (let y = 0; y < h; y++) {
    seam = Math.max(seam, Math.abs(at(0, y) - at(w - 1, y)));
    for (let x = 1; x < w; x++)
      inside = Math.max(inside, Math.abs(at(x, y) - at(x - 1, y)));
  }
  for (let x = 0; x < w; x++) {
    seam = Math.max(seam, Math.abs(at(x, 0) - at(x, h - 1)));
    for (let y = 1; y < h; y++)
      inside = Math.max(inside, Math.abs(at(x, y) - at(x, y - 1)));
  }
  return { seam, inside };
}
it("generates medieval surfaces that tile and repeat from their seed", () => {
  for (const make of [ashlar, cobbles, planks]) {
    const a = make(64),
      b = make(64);
    expect(a.colour.data).toEqual(b.colour.data);
    expect(a.normal.data.length).toBe(64 * 64 * 4);
    for (const image of [a.colour, a.normal])
      for (const c of [0, 1, 2]) {
        const { seam, inside } = seams(image, c);
        expect(seam).toBeLessThanOrEqual(inside * 1.1);
      }
    // Height in the normal map's alpha has real relief for parallax.
    let lo = 255,
      hi = 0;
    for (let i = 3; i < a.normal.data.length; i += 4) {
      lo = Math.min(lo, a.normal.data[i]);
      hi = Math.max(hi, a.normal.data[i]);
    }
    expect(hi - lo).toBeGreaterThan(100);
    // Stone and wood are not metal.
    for (let i = 2; i < a.surface.data.length; i += 4)
      expect(a.surface.data[i]).toBeLessThan(200);
  }
});
it("lays a house front in storeys: stone at the foot, plaster above", () => {
  const f = houseFacade(32),
    rows = f.colour.rows!;
  expect(rows).toBe(
    32 * houseTile.storeys * (houseTile.storey / houseTile.width),
  );
  const mask = f.plaster!,
    share = (y0: number, y1: number) => {
      let sum = 0;
      for (let y = y0; y < y1; y++)
        for (let x = 0; x < 32; x++) sum += mask[y * 32 + x];
      return sum / (32 * (y1 - y0));
    };
  const storey = rows / houseTile.storeys;
  expect(share(0, storey - 1)).toBe(0);
  expect(share(storey + 1, rows)).toBeGreaterThan(0.85);
  // The house's UVs start each wall at its foot and count whole storeys.
  const house = box(0, 4.5, 0, 10, 9, 12, "#cfbfac");
  expect(finishOf(house)).toBe("facade");
  const [front] = faceUVs(house);
  expect(front[1]).toBe(0);
  expect(front[3]).toBeCloseTo(3 / houseTile.storeys);
  expect(front[2] - front[0]).toBeCloseTo(10 / houseTile.width);
});
it("glows warm through leaded glass but not through the lead", () => {
  const g = glazing(64);
  let lit = 0,
    dark = 0;
  for (let i = 0; i < g.glow!.data.length; i += 4) {
    if (g.glow!.data[i] > 120) lit++;
    if (g.glow!.data[i] < 10) dark++;
    // Warm: red over green over blue.
    expect(g.glow!.data[i]).toBeGreaterThanOrEqual(g.glow!.data[i + 1]);
    expect(g.glow!.data[i + 1]).toBeGreaterThanOrEqual(g.glow!.data[i + 2]);
  }
  expect(lit).toBeGreaterThan(64 * 64 * 0.5);
  expect(dark).toBeGreaterThan(64 * 4);
});
it("maps the palette to medieval materials", () => {
  // The yard and city palette.
  expect(surfaceFor("#cedae0")).toBe("ashlar");
  expect(surfaceFor("#8ca0af")).toBe("ashlar");
  expect(surfaceFor("#475f74")).toBe("rubble");
  expect(surfaceFor("#475f74", "timber")).toBe("oak");
  expect(surfaceFor("#6f7c87", "timber")).toBe("oak");
  expect(surfaceFor("#b9583f")).toBe("tiles");
  expect(surfaceFor("#858f96", "paving")).toBe("cobbles");
  expect(surfaceFor("#c5c0b5", "paving")).toBe("flags");
  expect(surfaceFor("#98ad7d", "paving")).toBe("turf");
  expect(surfaceFor("#adbdc6", "ground")).toBe("earth");
  expect(surfaceFor("#557d64")).toBe("leaves");
  expect(surfaceFor("#cfbfac", "facade")).toBe("house");
  expect(surfaceFor("#cfbfac", "keep")).toBe("keep");
  expect(surfaceFor("#ffffff", "smooth")).toBe("plain");
  // Gameplay colours keep their colour: orange bars and beams, mint pads
  // and gold rings, in period pigments (red lead, verdigris, gilt), and the
  // woad rug under weapon drops.
  expect(surfaceFor("#ff672d")).toBe("painted");
  expect(surfaceFor("#38bba7")).toBe("canvas");
  expect(surfaceFor("#ffb638")).toBe("gilt");
  expect(surfaceFor(signal.rug, "paving")).toBe("canvas");
  for (const c of ["#ff672d", "#38bba7", "#ffb638", signal.rug]) {
    const t = tintFor(surfaceFor(c), c),
      top = Math.max(t.r, t.g, t.b),
      low = Math.min(t.r, t.g, t.b);
    expect(low / top).toBeLessThan(0.45);
  }
  // The old blue-grey palette no longer turns stone and timber blue.
  for (const [kind, c] of [
    ["ashlar", "#cedae0"],
    ["ashlar", "#8ca0af"],
    ["rubble", "#475f74"],
    ["oak", "#556979"],
  ] as const) {
    const t = tintFor(kind, c);
    expect(t.b / t.r).toBeLessThan(1.12);
  }
  // Built pieces stay wood, stone and iron however damaged they are.
  for (let stage = 0; stage < 4; stage++) {
    expect(surfaceFor(damageColour(stock[0].colour, stage))).toBe("planks");
    expect(surfaceFor(damageColour(stock[1].colour, stage))).toBe("ashlar");
    expect(surfaceFor(damageColour(stock[2].colour, stage))).toBe("iron");
  }
  // Shapes pick finishes: the ground, a street, a post, a block.
  expect(finishOf(box(0, -0.5, 0, 256, 1, 256, "#adbdc6"))).toBe("ground");
  expect(finishOf(box(0, 0.01, 0, 3, 0.01, 32, "#858f96"))).toBe("paving");
  expect(finishOf(box(0, 1.6, 0, 0.25, 3.2, 0.25, "#475f74"))).toBe("timber");
  expect(finishOf(box(0, 1, 0, 4, 2, 3, "#8ca0af"))).toBe("detail");
});
it("fades particle dots and scorch marks to nothing at the rim", () => {
  for (const image of [dot(32), scorch(32, 3)]) {
    const alpha = (x: number, y: number) => image.data[(y * 32 + x) * 4 + 3];
    expect(alpha(16, 16)).toBeGreaterThan(180);
    for (const [x, y] of [
      [0, 0],
      [31, 0],
      [0, 31],
      [31, 31],
      [0, 16],
      [16, 0],
    ])
      expect(alpha(x, y)).toBeLessThanOrEqual(2);
  }
  expect(scorch(32, 3).data[0]).toBeLessThan(40);
  expect(dot(32).data[0]).toBe(255);
});
it("dresses each figure in garments bound to its joints", () => {
  const rig = makeRig();
  const all = [...Object.values(outfits), ...townsfolk].map((o) =>
    figureGeometry(rig, o),
  );
  const ids = new Set<number>(Object.values(surfaces));
  for (const g of all) {
    const count = g.positions.length / 3;
    expect(count).toBeLessThan(4000);
    expect(g.surface.length).toBe(count);
    expect(g.rest).toEqual(g.positions);
    expect(g.colours.length).toBe(count * 4);
    for (const s of g.surface) expect(ids.has(s)).toBe(true);
    for (let v = 0; v < g.weights.length; v += 4)
      expect(
        g.weights[v] + g.weights[v + 1] + g.weights[v + 2] + g.weights[v + 3],
      ).toBeCloseTo(1);
    expect(Math.max(...g.joints)).toBeLessThan(rig.offsets.length);
    expect(Math.max(...g.indices)).toBeLessThan(count);
    // Normals are unit length.
    for (let i = 0; i < g.normals.length; i += 3)
      expect(
        Math.hypot(g.normals[i], g.normals[i + 1], g.normals[i + 2]),
      ).toBeCloseTo(1, 3);
  }
  const hero = figureGeometry(rig, outfits.hero);
  const z = hero.positions.filter((_, i) => i % 3 === 2);
  // The cloak hangs behind the back.
  expect(Math.min(...z)).toBeLessThan(-0.2);
  // Skin, cloth, wool and leather all show on the traveller.
  for (const s of ["skin", "cloth", "wool", "leather"] as const)
    expect(hero.surface).toContain(surfaces[s]);
  expect(figureGeometry(rig, outfits.Guard).surface).toContain(surfaces.mail);
  expect(figureGeometry(rig, outfits.Elite).surface).toContain(surfaces.plate);
  expect(figureGeometry(rig, townsfolk[0]).surface).toContain(surfaces.straw);
  // Silhouettes differ: the watch's brim and the peasant's hat are wide.
  const width = (g: { positions: number[] }) =>
    Math.max(
      ...g.positions.filter((_, i) => i % 3 === 0 && g.positions[i + 1] > 1.7),
    );
  expect(width(figureGeometry(rig, outfits.Guard))).toBeGreaterThan(0.18);
  expect(width(figureGeometry(rig, townsfolk[0]))).toBeGreaterThan(0.24);
  expect(width(hero)).toBeLessThan(0.15);
});
