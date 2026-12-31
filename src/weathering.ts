import {
  Constants,
  MaterialPluginBase,
  RawTexture,
  Texture,
  type Material,
  type MaterialDefines,
  type Scene,
  type UniformBuffer,
} from "@babylonjs/core";
import type { Box } from "./world";

// Weathering for every world surface, in one material plugin:
//   macro   a slow world-space noise over albedo and roughness, metres
//           across, so a material's tile no longer repeats visibly down a
//           street or over a roofscape;
//   relief  for models drawn without texture coordinates (props,
//           furniture, cloth): a fine procedural grain bumped into the
//           normal from screen-space derivatives, and roughness that
//           follows it;
//   contact occlusion baked from the city's boxes into a height field:
//           creases where walls meet the ground, a roof or each other,
//           and less sky down narrow alleys.
// The tiles' own cavity occlusion (src/textures.ts) and SSAO, where it
// runs, stack on top; the contact term steps back when SSAO is on.

// The height field: how high the stack of boxes rising from the ground
// stands at each point of the city, baked into three channels:
//   occlusion  how much of the sky a point on the floor here loses to the
//              rises within a few metres: the crease along a wall's foot,
//              in a corner, beside a step or a parapet;
//   floor      the height of that floor, so the crease fades up a wall;
//   broad      the heights round about, blurred: how much sky a point sees
//              down an alley or a narrow yard.
// Only stacks that start on the ground count, so the inside of a shop,
// under its roof, sees its walls but not its roof, and a beam across a
// street darkens nothing beneath it. Tilted boxes (ramps, slopes) are
// left out.
export type HeightField = {
  // Texels each way, the world corner of texel 0 and metres per texel.
  size: number;
  x0: number;
  z0: number;
  cell: number;
  // Four channels per texel, x across then z: occlusion, floor, broad, 0.
  data: Float32Array;
};
export const field = {
  // How far the crease looks for rises, in texels, and over how many
  // directions.
  reach: 5,
  directions: 8,
  // The broad blur's radius in texels, and the most height it counts.
  broadRadius: 6,
  broadCap: 24,
  // Metres up a wall over which the crease fades out.
  fade: 1.4,
};
export function heightField(
  boxes: readonly Box[],
  bounds = { x0: -136, z0: -136, size: 544, cell: 0.5 },
): HeightField {
  const { x0, z0, size, cell } = bounds,
    n = size * size,
    top = new Float32Array(n);
  // Stack tops, lowest feet first, so a box joins a stack once everything
  // beneath it has.
  const list = boxes
    .filter((b) => !b.angle && !b.built && Math.max(b.w, b.d) < 100)
    .map((b) => {
      const w = b.cross ? b.d : b.w,
        d = b.cross ? b.w : b.d;
      // The texels whose centres the box covers; a wall or post thinner
      // than a texel still takes the one it stands in.
      const span = (c: number, e: number, o: number) => {
        let lo = Math.ceil((c - e / 2 - o) / cell - 0.5),
          hi = Math.floor((c + e / 2 - o) / cell - 0.5);
        if (hi < lo) lo = hi = Math.floor((c - o) / cell);
        return [Math.max(0, lo), Math.min(size - 1, hi)];
      };
      const [i0, i1] = span(b.x, w, x0),
        [j0, j1] = span(b.z, d, z0);
      return { foot: b.y - b.h / 2, top: b.y + b.h / 2, i0, i1, j0, j1 };
    })
    .sort((a, b) => a.foot - b.foot);
  for (const b of list)
    for (let j = b.j0; j <= b.j1; j++)
      for (let i = b.i0; i <= b.i1; i++) {
        const k = j * size + i;
        // A box resting on the stack (within a hand's breadth) adds to it.
        if (b.foot <= top[k] + 0.3 && b.top > top[k]) top[k] = b.top;
      }
  // Occlusion: march out in each direction for the highest horizon over
  // this texel's own floor; a cosine-weighted hemisphere loses sin² of
  // that angle's worth of sky in that direction. Every texel looks at the
  // same places about it, so where those lie in the array is worked out
  // once; only texels by the edge need keeping inside it.
  const looks: { i: number; j: number; k: number; d2: number }[] = [];
  for (let k = 0; k < field.directions; k++) {
    const a = (k / field.directions) * Math.PI * 2;
    for (let s = 1; s <= field.reach; s++) {
      const i = Math.round(Math.cos(a) * s),
        j = Math.round(Math.sin(a) * s);
      looks.push({ i, j, k: j * size + i, d2: (s * cell) ** 2 });
    }
  }
  const inside = (i: number) => Math.min(size - 1, Math.max(0, i)),
    edge = field.reach;
  const data = new Float32Array(n * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const here = j * size + i,
        floor = top[here],
        middle =
          i >= edge && j >= edge && i < size - edge && j < size - edge;
      let lost = 0,
        horizon = 0;
      for (let l = 0; l < looks.length; l++) {
        const o = looks[l],
          rise =
            top[
              middle ? here + o.k : inside(j + o.j) * size + inside(i + o.i)
            ] - floor;
        if (rise > 0) {
          // sin² of the angle up to the top of the rise.
          const k = (rise * rise) / (rise * rise + o.d2);
          if (k > horizon) horizon = k;
        }
        if ((l + 1) % field.reach === 0) {
          lost += horizon;
          horizon = 0;
        }
      }
      data[here * 4] = lost / field.directions;
      data[here * 4 + 1] = floor;
    }
  // Broad: two box blurs of the capped heights.
  let broad = Float32Array.from(top, (h) => Math.min(field.broadCap, h));
  for (let pass = 0; pass < 2; pass++)
    broad = blur(broad, size, field.broadRadius);
  for (let k = 0; k < n; k++) data[k * 4 + 2] = broad[k];
  return { size, x0, z0, cell, data };
}
// A clamped box blur, one pass each way.
function blur(src: Float32Array, size: number, r: number) {
  const tmp = new Float32Array(src.length),
    out = new Float32Array(src.length),
    k = 1 / (2 * r + 1),
    c = (a: number) => Math.min(size - 1, Math.max(0, a));
  for (let y = 0; y < size; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += src[y * size + c(x)];
    for (let x = 0; x < size; x++) {
      tmp[y * size + x] = s * k;
      s += src[y * size + c(x + r + 1)] - src[y * size + c(x - r)];
    }
  }
  for (let x = 0; x < size; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[c(y) * size + x];
    for (let y = 0; y < size; y++) {
      out[y * size + x] = s * k;
      s += tmp[c(y + r + 1) * size + x] - tmp[c(y - r) * size + x];
    }
  }
  return out;
}
// How dark the contact term makes a point at height y, as the shader
// works it out: 1 is open sky, lower is occluded. The texel is the field's
// [occlusion, floor, broad] where the point looks out; strength is
// [crease, sky].
export function contact(
  texel: readonly number[],
  y: number,
  strength: readonly [number, number],
) {
  const [lost, floor, broad] = texel,
    up = Math.min(1, Math.max(0, 1 - (y - floor) / field.fade)),
    b = Math.min(1, Math.max(0, (broad - y) / 6));
  return (1 - strength[0] * lost * up * up) * (1 - strength[1] * b);
}
// Half floats for the field texture.
const f32 = new Float32Array(1),
  u32 = new Uint32Array(f32.buffer);
export function half(x: number) {
  f32[0] = x;
  const bits = u32[0],
    sign = (bits >>> 16) & 0x8000,
    e = ((bits >>> 23) & 0xff) - 112,
    m = bits & 0x7fffff;
  if (e <= 0) return sign;
  if (e >= 31) return sign | 0x7c00;
  return sign | (e << 10) | ((m + 0x1000) >> 13);
}

// What every weathered material shares: the level (0 off, 1 macro
// variation and contact occlusion, 2 also the relief on untextured
// models), whether SSAO is running, and the field.
const shared: {
  level: number;
  ssao: boolean;
  field?: RawTexture;
  box: [number, number, number];
  blank?: RawTexture;
  plugins: Set<Weathering>;
} = { level: 1, ssao: false, box: [0, 0, 0], plugins: new Set() };
export function setWeathering(level: number, ssao: boolean) {
  if (level === shared.level && ssao === shared.ssao) return;
  const redefine = level !== shared.level;
  shared.level = level;
  shared.ssao = ssao;
  if (redefine) for (const p of shared.plugins) p.markAllDefinesAsDirty();
}
// Bakes the field for these boxes into a texture the plugin samples.
export function setHeightField(scene: Scene, f: HeightField) {
  const halves = new Uint16Array(f.data.length);
  for (let i = 0; i < halves.length; i++) halves[i] = half(f.data[i]);
  shared.field?.dispose();
  const t = new RawTexture(
    halves,
    f.size,
    f.size,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_HALF_FLOAT,
  );
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  t.name = "contact field";
  shared.field = t;
  shared.box = [f.x0, f.z0, 1 / (f.size * f.cell)];
  for (const p of shared.plugins) p.markAllDefinesAsDirty();
}
export type WeatherOptions = {
  // Strength of the world-space variation over albedo and roughness.
  macro?: number;
  // Procedural grain for surfaces without a normal map, and its depth in
  // millimetres.
  relief?: number;
  // Take the contact occlusion (default yes).
  contact?: boolean;
};
const flags = ["CW_WEATHER", "CW_MACRO", "CW_RELIEF", "CW_FIELD"] as const;
export class Weathering extends MaterialPluginBase {
  constructor(
    material: Material,
    readonly options: WeatherOptions = {},
  ) {
    super(
      material,
      "Weathering",
      // Ahead of the puddles (175), so standing water lies over the
      // weathered stone, and of the nature plugin (200).
      165,
      Object.fromEntries(flags.map((f) => [f, false])),
      true,
      true,
    );
    this.doNotSerialize = true;
    shared.plugins.add(this);
  }
  override dispose(forceDisposeTextures?: boolean) {
    shared.plugins.delete(this);
    super.dispose(forceDisposeTextures);
  }
  override getClassName() {
    return "Weathering";
  }
  override isCompatible(language: number) {
    return language === 0;
  }
  override prepareDefines(defines: MaterialDefines) {
    const o = this.options,
      on = shared.level > 0;
    defines["CW_WEATHER"] = on;
    defines["CW_MACRO"] = on && (o.macro ?? 1) > 0;
    defines["CW_RELIEF"] = shared.level > 1 && (o.relief ?? 0) > 0;
    defines["CW_FIELD"] = on && o.contact !== false && !!shared.field;
  }
  override getSamplers(samplers: string[]) {
    samplers.push("cwField");
  }
  override getUniforms() {
    return {
      ubo: [
        { name: "cwWeather", size: 4, type: "vec4" },
        { name: "cwFieldBox", size: 4, type: "vec4" },
      ],
      fragment: "uniform vec4 cwWeather;\nuniform vec4 cwFieldBox;",
    };
  }
  override bindForSubMesh(ubo: UniformBuffer) {
    const o = this.options,
      scene = this._material.getScene();
    // SSAO darkens the same creases on screen: the contact term keeps to
    // what it cannot see (the wider sky occlusion) and lightens the rest.
    const [fine, broad] = shared.ssao ? [0.45, 0.18] : [1, 0.3];
    ubo.updateFloat4(
      "cwWeather",
      o.macro ?? 1,
      fine,
      broad,
      (o.relief ?? 0) * 0.001,
    );
    ubo.updateFloat4("cwFieldBox", ...shared.box, shared.field ? 1 : 0);
    shared.blank ??= new RawTexture(
      new Uint8Array(4),
      1,
      1,
      Constants.TEXTUREFORMAT_RGBA,
      scene,
      false,
    );
    ubo.setTexture("cwField", shared.field ?? shared.blank ?? null);
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef CW_WEATHER
uniform sampler2D cwField;
float cwHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float cwNoise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(
  mix(mix(cwHash(i),cwHash(i+vec3(1,0,0)),f.x),mix(cwHash(i+vec3(0,1,0)),cwHash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(cwHash(i+vec3(0,0,1)),cwHash(i+vec3(1,0,1)),f.x),mix(cwHash(i+vec3(0,1,1)),cwHash(i+vec3(1,1,1)),f.x),f.y),
  f.z);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
float cwMacro=.5,cwGrain=.5;
#ifdef CW_WEATHER
{
#ifdef CW_MACRO
 // Two octaves, about nine and two and a half metres across.
 cwMacro=cwNoise(vPositionW*.11)*.62+cwNoise(vPositionW*.41+17.)*.38;
 float cwK=cwWeather.x,cwT=(cwMacro-.5)*cwK;
 surfaceAlbedo*=(1.+cwT*.36)*vec3(1.+cwT*.08,1.,1.-cwT*.08);
#endif
#ifdef CW_RELIEF
 vec3 cwP=vPositionW*11.;
 cwGrain=cwNoise(cwP)*.65+cwNoise(cwP*2.9+5.)*.35;
 // Mikkelsen's bump from derivatives: no tangents or coordinates needed.
 vec3 cwDx=dFdx(vPositionW),cwDy=dFdy(vPositionW);
 float cwHx=dFdx(cwGrain),cwHy=dFdy(cwGrain);
 float cwFade=cwWeather.w*(1.-smoothstep(5.,18.,length(vPositionW-vEyePosition.xyz)));
 vec3 cwR1=cross(cwDy,normalW),cwR2=cross(normalW,cwDx);
 float cwDet=dot(cwDx,cwR1);
 vec3 cwG=sign(cwDet)*(cwHx*cwR1+cwHy*cwR2);
 if(cwFade>0.&&abs(cwDet)>1e-12)
  normalW=normalize(abs(cwDet)*normalW-cwG*cwFade);
 surfaceAlbedo*=.94+.12*cwGrain;
#endif
}
#endif
`,
      "!float NdotVUnclamped=dot\\(normalW,viewDirectionW\\);": `
#ifdef CW_WEATHER
{
 float cwRough=1.;
#ifdef CW_MACRO
 // Darker, dirtier patches are a little rougher.
 cwRough*=1.-(cwMacro-.5)*.22*cwWeather.x;
#endif
#ifdef CW_RELIEF
 cwRough*=.88+.24*cwGrain;
#endif
 roughness=clamp(roughness*cwRough,.02,1.);
 microSurface=1.-roughness;
#ifdef CW_FIELD
 vec2 cwUv=(vPositionW.xz+normalW.xz*.45-cwFieldBox.xy)*cwFieldBox.z;
 if(cwUv.x>0.&&cwUv.y>0.&&cwUv.x<1.&&cwUv.y<1.){
  vec3 cwH=texture2D(cwField,cwUv).rgb;
  float cwUp=clamp(1.-(vPositionW.y-cwH.y)/${field.fade.toFixed(2)},0.,1.),cwB=clamp((cwH.z-vPositionW.y)/6.,0.,1.);
  // Beyond the streamed chunks the field still holds houses that are not
  // drawn: it fades out before them.
  float cwNear=1.-smoothstep(50.,68.,distance(vPositionW.xz,vEyePosition.xz));
  aoOut.ambientOcclusionColor*=1.-cwNear*(1.-(1.-cwWeather.y*cwH.x*cwUp*cwUp)*(1.-cwWeather.z*cwB));
 }
#endif
}
#endif
float NdotVUnclamped=dot(normalW,viewDirectionW);`,
    };
  }
}
// Weathers a material once: clones do not carry the plugin over.
export function weather(m: Material, options: WeatherOptions = {}) {
  const had = m.pluginManager?.getPlugin<Weathering>("Weathering");
  return had ?? new Weathering(m, options);
}
