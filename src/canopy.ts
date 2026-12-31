import { landAt, smooth, woodAt } from "./nature";
import { cell, lattice } from "./lattice";
import { edge } from "./realm";
import { shaderNoise } from "./wind";

// The roof of the woods, seen from above: how closed the leaves are over
// every few metres of the country, in one small picture. The shaders of the
// land and of whatever stands on it look up the way the light comes, through
// this, to find how much of the sun gets down to them (`sunGlsl`), so a wood
// is dim within and flecked with light as far as the eye goes, well past where
// a shadow map ends, and on the presets that have none. (Bruneton and Neyret,
// "Real-time Realistic Rendering and Lighting of Forests", 2012, light far
// forest from such maps too.) No rendering here.

// Metres to a square of the map: the land's own lattice.
export const roof = {
  cell,
  w: (edge.x1 - edge.x0) / cell,
  h: (edge.z1 - edge.z0) / cell,
  // How high the leaves are over the ground: where the light is let in or
  // not, where they begin and where they end.
  mid: 11.5,
  low: 7,
  high: 15,
};
const f = (v: number) => v.toFixed(4);
export const closedAt = (x: number, z: number) => {
  const { h, gx, gz } = lattice(x, z);
  return woodAt(x, z, landAt(x, z, h, Math.hypot(gx, gz)).forest);
};
// The map, a few rows at a time.
export function* paintRoof(): Generator<void, Uint8Array> {
  const { w, h } = roof,
    out = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++)
      out[j * w + i] =
        closedAt(edge.x0 + (i + 0.5) * cell, edge.z0 + (j + 0.5) * cell) * 255;
    if (j % 6 === 5) yield;
  }
  return out;
}
// How much of the sun or moon reaches a place, `rise` metres over the ground
// and `closed` in, whose light comes from (lx, ly, lz). The shader's twin.
export function sunThrough(
  x: number,
  z: number,
  rise: number,
  light: { x: number; y: number; z: number },
  closed: (x: number, z: number) => number = closedAt,
) {
  const up = Math.max(roof.mid - rise, 0),
    run = 1 / Math.max(light.y, 0.22),
    qx = x + light.x * run * up,
    qz = z + light.z * run * up,
    shut =
      Math.max(
        closed(qx, qz),
        closed(x + light.x * run * up * 0.45, z + light.z * run * up * 0.45),
      ) *
      (1 - smooth(roof.low + 1.5, roof.high, rise)),
    g =
      shaderNoise(qx * 0.42, qz * 0.42) * 0.5 +
      shaderNoise(qx * 1.35, qz * 1.35) * 0.32 +
      shaderNoise(qx * 3.1, qz * 3.1) * 0.18;
  return 1 + (smooth(0.55, 0.69, g) * 0.95 + 0.03 - 1) * shut;
}
export const roofGlsl = `
uniform sampler2D natureRoof;
float natRoof(vec2 p){return texture2D(natureRoof,(p-vec2(${f(edge.x0)},${f(edge.z0)}))/vec2(${f(edge.x1 - edge.x0)},${f(edge.z1 - edge.z0)})).r;}
float natSun=1.;
// The share of the sun that gets down through the leaves: in flecks that move
// as they do, softened where they are too small to be told apart.
float natSunThrough(vec3 p,float rise,float dist){
 vec3 L=natureSunDir.xyz;
 float up=max(${f(roof.mid)}-rise,0.);
 vec2 run=L.xz/max(L.y,.22)*up,q=p.xz+run;
 float shut=max(natRoof(q),natRoof(p.xz+run*.45))*(1.-smoothstep(${f(roof.low + 1.5)},${f(roof.high)},rise));
 if(shut<.01) return 1.;
 vec2 sway=natureBlow.xy*sin(natureWind.w*1.25+dot(q,vec2(.37,.23)))*.16*natureWind.z;
 float g=natNoise((q+sway*.5)*.42)*.5+natNoise((q+sway)*1.35)*.32+natNoise((q-sway)*3.1)*.18;
 float open=mix(smoothstep(.55,.69,g)*.95,.22,smoothstep(35.,120.,dist))+.03;
 return mix(1.,open,shut);
}
`;
