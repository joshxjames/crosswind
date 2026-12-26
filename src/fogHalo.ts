// Lamp and window halos for Medium, which has neither the HDR bloom nor
// the ray-marched fog (High and Ultra's, src/glow.ts and
// src/volumetricFog.ts). Each lantern, torch and fire, and each lit window
// near the eye, gets one camera-facing additive disc: lamps as bright as
// the air round them is thick and the night is dark, windows as bright as
// their lamps are lit, a little more in fog. Pure arithmetic, so it can be
// unit tested; src/fogHaloVisuals.ts draws the discs.
import { densityAt, type FogLayers } from "./fog";

export const haloLook = {
  // The path through the fog that the scattering is measured over, metres,
  // and the density that counts as thick: dawn mist or rain.
  path: 40,
  thick: 0.03,
  // A clear dark night still shows a faint ring round a lamp.
  floor: 0.25,
  // Radius in metres in clear air, and how much wider thick fog makes it.
  radius: { lantern: 1.3, torch: 1.7, brazier: 2.4 } as Record<string, number>,
  spread: 0.7,
  // Brightness at full strength, added over the tone-mapped frame.
  colour: {
    lantern: [0.34, 0.2, 0.08],
    torch: [0.36, 0.17, 0.05],
    brazier: [0.4, 0.19, 0.05],
  } as Record<string, [number, number, number]>,
  // Gone inside `near` metres (the eye is in the glow, not looking at it)
  // and faded out between `far` and `gone`.
  near: [1, 3.5],
  far: 30,
  gone: 55,
  // The most discs drawn, nearest first.
  most: 24,
  // Windows: a soft bloom round each lit pane, at full lamplight
  // (src/materials.ts windowGlow peaks at 2.2) `gain`, and up to `fog`
  // more in thick fog. Glass less than `gap` metres apart is one window.
  window: {
    colour: [0.3, 0.17, 0.07] as [number, number, number],
    peak: 2.2,
    gain: 0.6,
    fog: 0.4,
    near: [1, 2.5],
    far: 20,
    gone: 42,
    most: 64,
    gap: 0.25,
  },
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// How dark it is for a halo, 0 by day to 1 at night: lamps are lit from
// dusk (src/dressingVisuals.ts) but are lost in the daylight until later.
export const haloDark = (night: number) => smoothstep(0.25, 0.8, night);

// How much the air round a lamp scatters, 0 in a vacuum to 1 in thick fog:
// the share of the light scattered over the path, against thick fog's.
export function haloScatter(density: number) {
  const k = (d: number) => 1 - Math.exp(-Math.max(d, 0) * haloLook.path);
  return clamp01(k(density) / k(haloLook.thick));
}

// How strong a lamp's halo is, 0 to 1, for the night and the fog's
// density at the lamp: strongest at night in mist and rain, none by day.
export function haloStrength(night: number, density: number) {
  const f = haloLook.floor;
  return haloDark(night) * (f + (1 - f) * haloScatter(density));
}

// How a halo fades with its distance from the eye.
export function haloFade(distance: number) {
  const [a, b] = haloLook.near;
  return (
    smoothstep(a, b, distance) *
    (1 - smoothstep(haloLook.far, haloLook.gone, distance))
  );
}

// A halo's radius, wider in thicker fog.
export function haloRadius(kind: string, density: number) {
  const r = haloLook.radius[kind] ?? haloLook.radius.torch;
  return r * (1 + haloLook.spread * haloScatter(density));
}

// The fog's density at height `y` from the material fog's settings
// (src/sky.ts `aerial`).
export function densityFrom(
  a: {
    density: number;
    falloff: number;
    mist: number;
    mistFalloff: number;
    base: number;
  },
  y: number,
) {
  const layers: FogLayers = {
    haze: a.density,
    hazeFalloff: a.falloff,
    mist: a.mist,
    mistFalloff: a.mistFalloff,
    base: a.base,
    g: 0,
    cool: 0,
  };
  return densityAt(layers, y);
}

// How strong a lit window's halo is, 0 to 1, for its lamplight `level`
// (src/materials.ts windowGlow) and the fog's density round it.
export function windowHaloStrength(level: number, density: number) {
  const w = haloLook.window;
  return (
    clamp01(level / w.peak) * clamp01(w.gain + w.fog * haloScatter(density))
  );
}
// How a window's halo fades with its distance from the eye.
export function windowHaloFade(distance: number) {
  const w = haloLook.window;
  return (
    smoothstep(w.near[0], w.near[1], distance) *
    (1 - smoothstep(w.far, w.gone, distance))
  );
}
export type Pane = { x: number; y: number; z: number; r: number };
// The windows of a mesh of glass, from its world-space positions and
// triangle indices: triangles that share corners are one piece of glass,
// and pieces less than `gap` metres apart (the panes either side of a
// mullion) one window. Each window becomes one halo at the middle of its
// glass, as wide as the glass is.
export function panes(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  gap = haloLook.window.gap,
): Pane[] {
  // Corners welded by position: merged geometry repeats them.
  const weld = new Map<string, number>(),
    corner: number[] = [];
  for (let v = 0; v * 3 + 2 < positions.length; v++) {
    const key =
      Math.round(positions[v * 3] * 100) +
      "," +
      Math.round(positions[v * 3 + 1] * 100) +
      "," +
      Math.round(positions[v * 3 + 2] * 100);
    let id = weld.get(key);
    if (id === undefined) weld.set(key, (id = weld.size));
    corner.push(id);
  }
  const parent = Array.from({ length: weld.size }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const join = (a: number, b: number) => {
    const ra = root(a),
      rb = root(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let t = 0; t + 2 < indices.length; t += 3) {
    join(corner[indices[t]], corner[indices[t + 1]]);
    join(corner[indices[t]], corner[indices[t + 2]]);
  }
  // The box round each piece.
  const boxes = new Map<number, number[]>();
  for (let t = 0; t < indices.length; t++) {
    const v = indices[t],
      r = root(corner[v]);
    let b = boxes.get(r);
    if (!b)
      boxes.set(
        r,
        (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]),
      );
    for (let a = 0; a < 3; a++) {
      b[a] = Math.min(b[a], positions[v * 3 + a]);
      b[a + 3] = Math.max(b[a + 3], positions[v * 3 + a]);
    }
  }
  // Pieces whose boxes come within `gap` of each other are one window:
  // boxes are hashed into metre cells to find their neighbours.
  const list = [...boxes.values()];
  const owner = list.map((_, i) => i);
  const top = (i: number): number => {
    while (owner[i] !== i) i = owner[i] = owner[owner[i]];
    return i;
  };
  const cells = new Map<string, number[]>();
  list.forEach((b, i) => {
    for (let x = Math.floor(b[0] - gap); x <= Math.floor(b[3] + gap); x++)
      for (let y = Math.floor(b[1] - gap); y <= Math.floor(b[4] + gap); y++)
        for (let z = Math.floor(b[2] - gap); z <= Math.floor(b[5] + gap); z++) {
          const key = x + "," + y + "," + z;
          const here = cells.get(key);
          if (!here) {
            cells.set(key, [i]);
            continue;
          }
          for (const j of here) {
            const c = list[j];
            const near =
              b[0] - gap <= c[3] &&
              c[0] - gap <= b[3] &&
              b[1] - gap <= c[4] &&
              c[1] - gap <= b[4] &&
              b[2] - gap <= c[5] &&
              c[2] - gap <= b[5];
            if (near) owner[top(i)] = top(j);
          }
          here.push(i);
        }
  });
  const windows = new Map<number, number[]>();
  list.forEach((b, i) => {
    const r = top(i),
      w = windows.get(r);
    if (!w) return windows.set(r, [...b]);
    for (let a = 0; a < 3; a++) {
      w[a] = Math.min(w[a], b[a]);
      w[a + 3] = Math.max(w[a + 3], b[a + 3]);
    }
  });
  return [...windows.values()].map((b) => {
    const size = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    return {
      x: (b[0] + b[3]) / 2,
      y: (b[1] + b[4]) / 2,
      z: (b[2] + b[5]) / 2,
      r: Math.min(2, 0.35 + 0.6 * size),
    };
  });
}
