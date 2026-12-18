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
  dot,
  facade,
  facadeGrid,
  heights,
  normalMap,
  scorch,
  surfaceMap,
} from "../../src/textures";
import { Combat } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { figureGeometry } from "../../src/figure";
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
it("draws a building face with dark panes and some lit windows", () => {
  const size = 128,
    f = facade(size, 5);
  const at = (image: typeof f.colour, u: number, v: number) => {
    const i = (Math.floor(v * size) * size + Math.floor(u * size)) * 4;
    return Array.from(image.data.slice(i, i + 3));
  };
  let lit = 0;
  for (let row = 0; row < facadeGrid.rows; row++)
    for (let column = 0; column < facadeGrid.columns; column++) {
      const u = (column + 0.5) / facadeGrid.columns,
        v = (row + 0.5) / facadeGrid.rows;
      // The middle of every cell is glass, darker than the wall beside it.
      const pane = at(f.colour, u, v),
        wall = at(f.colour, (column + 0.08) / facadeGrid.columns, v);
      expect(pane[0]).toBeLessThan(100);
      expect(wall[0]).toBeGreaterThan(200);
      if (at(f.glow, u, v)[0] > 200) lit++;
      // Walls never glow.
      expect(at(f.glow, (column + 0.08) / facadeGrid.columns, v)).toEqual([
        0, 0, 0,
      ]);
    }
  expect(lit).toBeGreaterThan(2);
  expect(lit).toBeLessThan(facadeGrid.rows * facadeGrid.columns - 1);
  expect(facade(size, 5).glow.data).toEqual(f.glow.data);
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
it("dresses the figure with kit that stays bound to its joints", () => {
  const rig = makeRig(),
    g = figureGeometry(rig, {
      body: "#000000",
      limbs: "#000000",
      head: "#000000",
      trim: "#ffffff",
    });
  // White marks the trim: belt, guards, pads and boots among it.
  let trim = 0;
  for (let i = 0; i < g.colours.length; i += 4) if (g.colours[i] === 1) trim++;
  expect(trim).toBeGreaterThan(300);
  for (let v = 0; v < g.weights.length; v += 4)
    expect(g.weights[v] + g.weights[v + 1]).toBeCloseTo(1);
  expect(Math.max(...g.joints)).toBeLessThan(rig.offsets.length);
  // The pack sits behind the chest.
  const back = Math.min(...g.positions.filter((_, i) => i % 3 === 2));
  expect(back).toBeLessThan(-0.2);
});
