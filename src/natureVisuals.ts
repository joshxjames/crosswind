import {
  Color3,
  DirectionalLight,
  MaterialPluginBase,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  Vector3,
  Vector4,
  VertexBuffer,
  VertexData,
  type AbstractMesh,
  type Material,
  type MaterialDefines,
  type UniformBuffer,
} from "@babylonjs/core";
import {
  castle,
  fields,
  heightAt,
  ivy,
  landAt,
  landscapeTrees,
  noise,
  parkTrees,
  river,
  riverZ,
  townPlanting,
  windmill,
  yardLawn,
  parkLawns,
  type Spot,
  type Tree,
  type TreeKind,
} from "./nature";
import type { Quality } from "./quality";
import { weather } from "./weathering";
import { scatter } from "./scatter";

// Drawing the countryside and the town's planting. Every surface is a PBR
// material, so it is lit like the rest of the world, with one plugin that
// adds what plants need: wind, growing in with distance, leaf and terrain
// detail, ripples, and for the far landscape its own aerial haze and a
// depth clamp so mountains past the far plane still draw.

type Rgb = [number, number, number];
const lin = (c: Rgb): Rgb => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];
const hex = (h: string): Rgb => {
  const c = Color3.FromHexString(h);
  return [c.r, c.g, c.b];
};
const scale = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// Values every plant material reads, refreshed once a frame.
const shared = {
  time: 0,
  // Linear haze colour and its density per metre.
  haze: new Vector4(0.7, 0.8, 0.9, 1 / 300),
  sun: new Vector4(1, 1, 1, 0),
  sunDir: new Vector4(0, 1, 0, 0),
  eye: new Vector4(0, 0, 0, 0),
};
export type PlantMode = {
  // Sway in metres at full bend, and the distances over which instances
  // grow in from nothing.
  wind?: number;
  fade?: [number, number];
  // Grow in from nothing between these distances: a far level of detail
  // taking over from a near one.
  rise?: [number, number];
  haze?: boolean;
  far?: boolean;
  terrain?: boolean;
  leaf?: boolean;
  water?: boolean;
  stone?: boolean;
  lawn?: boolean;
};
const glslNoise = `
float natHash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float natHash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float natNoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(natHash(i),natHash(i+vec2(1.,0.)),u.x),mix(natHash(i+vec2(0.,1.)),natHash(i+vec2(1.,1.)),u.x),u.y);}
float natNoise3(vec3 p){vec3 i=floor(p),f=fract(p);vec3 u=f*f*(3.-2.*f);
 float a=mix(mix(natHash3(i),natHash3(i+vec3(1,0,0)),u.x),mix(natHash3(i+vec3(0,1,0)),natHash3(i+vec3(1,1,0)),u.x),u.y);
 float b=mix(mix(natHash3(i+vec3(0,0,1)),natHash3(i+vec3(1,0,1)),u.x),mix(natHash3(i+vec3(0,1,1)),natHash3(i+vec3(1,1,1)),u.x),u.y);
 return mix(a,b,u.z);}
float natFbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*natNoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(5.3,-2.7);a*=.5;}return s/.9375;}
`;
// Terrain colour from the masks in the vertex colour: forest, farmland and
// wet ground. Fields follow the same grid as fieldAt in nature.ts.
const glslTerrain = `
vec3 natTerrain(vec3 P,vec3 N,vec3 m,float dist){
 float slope=1.-clamp(N.y,0.,1.);
 float n1=natFbm(P.xz*.045),n2=natNoise(P.xz*.7),n3=natNoise(P.xz*.006+3.1);
 float fine=mix(n2,.5,smoothstep(60.,260.,dist));
 vec3 grass=mix(vec3(.21,.33,.10),vec3(.36,.45,.15),n1);
 grass=mix(grass,vec3(.47,.46,.22),smoothstep(.55,.85,n3)*.7);
 grass*=.86+.28*fine;
 vec3 col=grass;
 float farm=smoothstep(.25,.75,m.g);
 if(farm>0.){
  float c=cos(${fields.angle.toFixed(4)}),s=sin(${fields.angle.toFixed(4)});
  vec2 uv=vec2(P.x*c+P.z*s,-P.x*s+P.z*c);
  float row=floor(uv.y/${fields.wide.toFixed(1)});
  float shift=mod(row,2.)*${(fields.long / 2).toFixed(1)};
  float colm=floor((uv.x+shift)/${fields.long.toFixed(1)});
  vec2 f=vec2(uv.x+shift-colm*${fields.long.toFixed(1)},uv.y-row*${fields.wide.toFixed(1)});
  float edge=min(min(f.x,${fields.long.toFixed(1)}-f.x),min(f.y,${fields.wide.toFixed(1)}-f.y));
  float h=natHash(vec2(colm,row)+.5);
  float lines=.5+.5*sin((h>.5?f.y:f.x)*2.4);
  lines=mix(lines,.5,smoothstep(80.,300.,dist));
  vec3 crop;
  if(h<.2) crop=mix(vec3(.66,.53,.22),vec3(.76,.63,.30),fine)*(.92+.12*lines);
  else if(h<.38) crop=mix(vec3(.38,.26,.15),vec3(.27,.18,.10),lines);
  else if(h<.56) crop=mix(vec3(.30,.45,.12),vec3(.20,.33,.09),lines);
  else if(h<.68) crop=vec3(.72,.66,.38)*(.9+.2*fine);
  else if(h<.78) crop=mix(vec3(.45,.40,.20),vec3(.36,.30,.16),lines);
  else crop=grass*1.06;
  col=mix(col,crop,farm*smoothstep(1.4,3.,edge));
  col=mix(col,vec3(.13,.21,.08),farm*(1.-smoothstep(.6,2.,edge))*.85);
 }
 float canopy=mix(natNoise(P.xz*.33),n2,.4);
 col=mix(col,vec3(.09,.16,.06)*(.65+.7*canopy),m.r*.88);
 col=mix(col,vec3(.27,.27,.16)*(.85+.3*fine),smoothstep(.3,1.,m.b));
 float rock=smoothstep(.32,.55,slope+(n2-.5)*.14+(n1-.5)*.1);
 vec3 stone=mix(vec3(.36,.34,.31),vec3(.52,.49,.44),natNoise(P.xz*.07+P.y*.05)*.7+n2*.3);
 col=mix(col,stone,rock);
 float alpine=smoothstep(180.,320.,P.y+n1*40.);
 col=mix(col,mix(col,vec3(.42,.42,.33),.6),alpine*(1.-rock));
 float snow=smoothstep(380.,450.,P.y+n1*90.)*(1.-smoothstep(.5,.8,slope));
 col=mix(col,vec3(.93,.95,.98),snow);
 return pow(col,vec3(2.2));
}
`;
const flags = [
  "NATURE",
  "NATURE_DATA",
  "NATURE_WIND",
  "NATURE_FADE",
  "NATURE_HAZE",
  "NATURE_FAR",
  "NATURE_TERRAIN",
  "NATURE_LEAF",
  "NATURE_WATER",
  "NATURE_STONE",
  "NATURE_LAWN",
] as const;
class PlantPlugin extends MaterialPluginBase {
  constructor(
    material: Material,
    readonly mode: PlantMode,
  ) {
    super(
      material,
      "Plant",
      200,
      Object.fromEntries(flags.map((f) => [f, false])),
      true,
      true,
    );
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
  }
  getClassName() {
    return "PlantPlugin";
  }
  isCompatible(language: number) {
    return language === 0;
  }
  prepareDefines(defines: MaterialDefines, _scene: Scene, mesh: AbstractMesh) {
    const m = this.mode;
    defines.NATURE = true;
    defines.NATURE_DATA = (mesh as Mesh).isVerticesDataPresent?.("nature");
    defines.NATURE_WIND = !!m.wind;
    defines.NATURE_FADE = !!m.fade;
    defines.NATURE_HAZE = !!m.haze;
    defines.NATURE_FAR = !!m.far;
    defines.NATURE_TERRAIN = !!m.terrain;
    defines.NATURE_LEAF = !!m.leaf;
    defines.NATURE_WATER = !!m.water;
    defines.NATURE_STONE = !!m.stone;
    defines.NATURE_LAWN = !!m.lawn;
  }
  getAttributes(attributes: string[], _scene: Scene, mesh: AbstractMesh) {
    if ((mesh as Mesh).isVerticesDataPresent?.("nature"))
      attributes.push("nature");
  }
  getUniforms() {
    const names = [
      "natureTime",
      "natureHaze",
      "natureSun",
      "natureSunDir",
      "natureEye",
      "natureRise",
    ];
    const decl = names.map((n) => `uniform vec4 ${n};`).join("\n");
    return {
      ubo: names.map((name) => ({ name, size: 4, type: "vec4" })),
      vertex: decl,
      fragment: decl,
    };
  }
  bindForSubMesh(ubo: UniformBuffer) {
    const fade = this.mode.fade ?? [0, 0];
    ubo.updateFloat4(
      "natureTime",
      shared.time,
      this.mode.wind ?? 0,
      fade[0],
      fade[1],
    );
    ubo.updateVector4("natureHaze", shared.haze);
    ubo.updateVector4("natureSun", shared.sun);
    ubo.updateVector4("natureSunDir", shared.sunDir);
    ubo.updateVector4("natureEye", shared.eye);
    const rise = this.mode.rise ?? [-2, -1];
    ubo.updateFloat4("natureRise", rise[0], rise[1], 0, 0);
  }
  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
#ifdef NATURE_DATA
attribute vec2 nature;
varying vec2 vNature;
#endif`,
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef NATURE
{
 vec3 natRoot=finalWorld[3].xyz;
#ifdef NATURE_DATA
 vNature=nature;
#endif
#if defined(NATURE_WIND) && defined(NATURE_DATA)
 float natPh=dot(natRoot.xz,vec2(.37,.23));
 float natT=natureTime.x;
 float natGust=.55+.45*sin(natT*.7+natRoot.x*.021+natRoot.z*.013);
 float natSway=(sin(natT*1.9+natPh)*.6+sin(natT*3.3+natPh*1.7)*.25)*natGust+natGust*.5;
 worldPos.xz+=vec2(.8,.6)*natSway*nature.y*natureTime.y;
 worldPos.y-=abs(natSway)*nature.y*natureTime.y*.2;
#endif
#ifdef NATURE_FADE
 float natD=distance(natRoot.xz,natureEye.xz);
 float natGrow=clamp((natureTime.w-natD)/max(natureTime.w-natureTime.z,.01),0.,1.);
 natGrow*=clamp((natD-natureRise.x)/max(natureRise.y-natureRise.x,.01),0.,1.);
 worldPos.xyz=natRoot+(worldPos.xyz-natRoot)*natGrow;
#endif
 vPositionW=worldPos.xyz;
}
#endif`,
        CUSTOM_VERTEX_MAIN_END: `
#ifdef NATURE_FAR
gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);
#endif`,
      };
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef NATURE
#ifdef NATURE_DATA
varying vec2 vNature;
#endif
${glslNoise}
#ifdef NATURE_TERRAIN
${glslTerrain}
#endif
#endif`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef NATURE
{
 float natDist=length(vPositionW-vEyePosition.xyz);
#ifdef NATURE_TERRAIN
#ifdef VERTEXCOLOR
 vec3 natMask=vColor.rgb;
#else
 vec3 natMask=vec3(0.);
#endif
 surfaceAlbedo=natTerrain(vPositionW,normalW,natMask,natDist);
 if(natDist<300.){
  float natK=1.-smoothstep(40.,300.,natDist);
  float natN0=natNoise(vPositionW.xz*.8);
  vec2 natG=vec2(natN0-natNoise(vPositionW.xz*.8+vec2(.35,0.)),natN0-natNoise(vPositionW.xz*.8+vec2(0.,.35)));
  normalW=normalize(normalW+vec3(natG.x,0.,natG.y)*1.4*natK);
 }
#endif
#if defined(NATURE_LEAF) && defined(NATURE_DATA)
 if(vNature.x>.5&&vNature.x<1.5){
  float natL=natNoise3(vPositionW*2.7)*.65+natNoise3(vPositionW*7.3)*.35;
  surfaceAlbedo*=.55+.85*natL;
  vec3 natJ=vec3(natNoise3(vPositionW*3.1+3.),natNoise3(vPositionW*3.1-7.),natNoise3(vPositionW*3.1+11.))-.5;
  normalW=normalize(normalW+natJ*1.1);
 }
#endif
#ifdef NATURE_STONE
 {
  vec3 natA=abs(normalW);
  vec2 natUv=natA.x>natA.z?vPositionW.zy:vPositionW.xy;
  float natRow=floor(natUv.y/.9);
  float natCol=floor(natUv.x/1.6+mod(natRow,2.)*.5);
  float natB=natHash(vec2(natCol,natRow));
  vec2 natF=fract(vec2(natUv.x/1.6+mod(natRow,2.)*.5,natUv.y/.9));
  float natJoint=smoothstep(0.,.06,min(min(natF.x,1.-natF.x)*1.6,min(natF.y,1.-natF.y)*.9));
  float natFar=smoothstep(60.,220.,natDist);
  surfaceAlbedo*=mix((.8+.35*natB)*mix(.55,1.,natJoint),1.,natFar)*(.85+.3*natNoise3(vPositionW*.6));
 }
#endif
#ifdef NATURE_LAWN
 {
  vec2 natP=vPositionW.xz;
  float natA=natFbm(natP*.35),natB=natNoise(natP*2.3),natC=natFbm(natP*.09+7.);
  vec3 natG=mix(vec3(.17,.30,.07),vec3(.31,.43,.12),natA);
  natG=mix(natG,vec3(.40,.42,.17),smoothstep(.6,.85,natC)*.6);
  // Worn, earthy patches and a speckle of clover and dry stalks.
  float natWorn=smoothstep(.62,.78,natFbm(natP*.28+3.7));
  natG=mix(natG,vec3(.33,.26,.17)*(.85+.3*natB),natWorn*.8);
  natG*=.8+.4*natB;
  surfaceAlbedo=pow(natG,vec3(2.2));
  vec2 natQ=vec2(natNoise(natP*5.)-natNoise(natP*5.+vec2(.3,0.)),natNoise(natP*5.)-natNoise(natP*5.+vec2(0.,.3)));
  normalW=normalize(normalW+vec3(natQ.x,0.,natQ.y)*.9*(1.-smoothstep(10.,40.,natDist)));
 }
#endif
#ifdef NATURE_WATER
 {
  float natT=natureTime.x;
  vec2 p=vPositionW.xz;
  vec2 natW=vec2(0.);
  natW+=vec2(.8,.6)*cos(dot(p,vec2(.8,.6))*2.3+natT*1.7)*.10;
  natW+=vec2(-.5,.86)*cos(dot(p,vec2(-.5,.86))*3.7+natT*2.3)*.07;
  natW+=vec2(.2,-.98)*cos(dot(p,vec2(.2,-.98))*6.1+natT*2.9)*.045;
  natW+=(vec2(natNoise(p*1.7+natT*.4),natNoise(p*1.7-natT*.37+9.))-.5)*.22;
  natW*=1.-smoothstep(30.,250.,natDist)*.8;
  normalW=normalize(normalW+vec3(natW.x,0.,natW.y));
 }
#endif
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
#ifdef NATURE_HAZE
{
 vec3 natV=vPositionW-vEyePosition.xyz;
 float natD=length(natV);
 // Exponential haze that thins with height, integrated along the ray, so
 // peaks stand clear of the murk in the valleys.
 float natK=.0032;
 float natDens=natureHaze.w*exp(-natK*max(vEyePosition.y,0.));
 float natKh=natK*natV.y;
 float natFall=abs(natKh)>.01?(1.-exp(-natKh))/natKh:1.-.5*natKh;
 float natH=(1.-exp(-natDens*natD*max(natFall,0.)))*.95;
 vec3 natC=natureHaze.rgb+natureSun.rgb*pow(max(dot(natV/max(natD,1.),natureSunDir.xyz),0.),6.)*.35;
#if !defined(IMAGEPROCESSINGPOSTPROCESS) && !defined(SS_SCATTERING)
 natC=applyImageProcessing(vec4(natC,1.)).rgb;
#endif
 finalColor.rgb=mix(finalColor.rgb,natC,natH);
}
#endif`,
    };
  }
}
// A PBR material dressed for plants or ground.
function plantMaterial(
  scene: Scene,
  name: string,
  mode: PlantMode,
  roughness = 0.85,
) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.White();
  m.metallic = 0;
  m.roughness = roughness;
  m.environmentIntensity = 0.45;
  if (mode.haze) m.fogEnabled = false;
  new PlantPlugin(m, mode);
  return m;
}
// Attach ripples to an existing water material.
export function rippleWater(material: PBRMaterial) {
  new PlantPlugin(material, { water: true });
}

// Geometry assembled in code: positions, normals, vertex colours and a
// per-vertex pair for the plugin: (kind, bend). Kind 0 is bark, 1 leaves,
// 2 grass and flowers. Bend scales the wind sway.
class Geo {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  a: number[] = [];
  i: number[] = [];
  get count() {
    return this.p.length / 3;
  }
  v(pos: Rgb, normal: Rgb, colour: Rgb, kind: number, bend: number) {
    const l = Math.hypot(...normal) || 1;
    this.p.push(...pos);
    this.n.push(normal[0] / l, normal[1] / l, normal[2] / l);
    this.c.push(colour[0], colour[1], colour[2], 1);
    this.a.push(kind, bend);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) {
    this.i.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number) {
    this.i.push(a, b, c, a, c, d);
  }
  apply(m: Mesh) {
    const vd = new VertexData();
    vd.positions = this.p;
    vd.normals = this.n;
    vd.colors = this.c;
    vd.indices = this.i;
    vd.applyToMesh(m);
    m.setVerticesData("nature", new Float32Array(this.a), false, 2);
    return m;
  }
}
let seedCounter = 1;
const rand = () => {
  seedCounter = (Math.imul(seedCounter, 1664525) + 1013904223) >>> 0;
  return seedCounter / 4294967296;
};
// A lumpy ellipsoid of leaves, darker underneath and inside.
function blob(
  g: Geo,
  c: Rgb,
  r: Rgb,
  top: Rgb,
  bottom: Rgb,
  bend: (y: number) => number,
  rings = 4,
  segs = 7,
  lumpy = 0.22,
  floor = 0,
) {
  const seed = rand() * 50;
  const first = g.count;
  const point = (phi: number, theta: number) => {
    const d: Rgb = [
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ];
    const k =
      1 +
      (noise(d[0] * 1.9 + seed, d[2] * 1.9 + d[1] * 1.3 + seed, 5) - 0.5) *
        2 *
        lumpy;
    const pos: Rgb = [
      c[0] + d[0] * r[0] * k,
      Math.max(floor, c[1] + d[1] * r[1] * k),
      c[2] + d[2] * r[2] * k,
    ];
    const shade = blend(bottom, top, d[1] * 0.5 + 0.5);
    return g.v(pos, d, scale(shade, 0.85 + rand() * 0.3), 1, bend(pos[1]));
  };
  const north = point(0, 0);
  for (let i = 1; i < rings; i++)
    for (let j = 0; j < segs; j++)
      point((Math.PI * i) / rings, (Math.PI * 2 * (j + (i % 2) * 0.5)) / segs);
  const south = point(Math.PI, 0);
  const at = (i: number, j: number) =>
    first + 1 + (i - 1) * segs + (((j % segs) + segs) % segs);
  for (let j = 0; j < segs; j++) {
    g.tri(north, at(1, j + 1), at(1, j));
    g.tri(south, at(rings - 1, j), at(rings - 1, j + 1));
  }
  for (let i = 1; i < rings - 1; i++)
    for (let j = 0; j < segs; j++) {
      // Rows are staggered by half a segment on odd rings.
      const o = i % 2;
      g.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1 - o), at(i + 1, j - o));
    }
}
// A tapered limb from a to b.
function limb(
  g: Geo,
  a: Rgb,
  b: Rgb,
  ra: number,
  rb: number,
  colour: Rgb,
  bend: (y: number) => number,
  sides = 6,
  turn = 0,
) {
  const axis: Rgb = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...axis);
  const w: Rgb = [axis[0] / len, axis[1] / len, axis[2] / len];
  const ref: Rgb = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = cross(ref, w),
    v = cross(w, u);
  const first = g.count;
  for (const [end, radius] of [
    [a, ra],
    [b, rb],
  ] as [Rgb, number][])
    for (let s = 0; s < sides; s++) {
      const t = turn + (s / sides) * Math.PI * 2;
      const d: Rgb = [
        u[0] * Math.cos(t) + v[0] * Math.sin(t),
        u[1] * Math.cos(t) + v[1] * Math.sin(t),
        u[2] * Math.cos(t) + v[2] * Math.sin(t),
      ];
      const pos: Rgb = [
        end[0] + d[0] * radius,
        end[1] + d[1] * radius,
        end[2] + d[2] * radius,
      ];
      const k = 0.8 + rand() * 0.35;
      g.v(pos, d, scale(colour, end === a ? k * 0.8 : k), 0, bend(pos[1]));
    }
  for (let s = 0; s < sides; s++) {
    const n = (s + 1) % sides;
    g.quad(first + s, first + sides + s, first + sides + n, first + n);
  }
}
function cross(a: Rgb, b: Rgb): Rgb {
  const c: Rgb = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const l = Math.hypot(...c) || 1;
  return [c[0] / l, c[1] / l, c[2] / l];
}
// A ragged cone of needles for a pine tier.
function tier(
  g: Geo,
  y0: number,
  y1: number,
  radius: number,
  top: Rgb,
  bottom: Rgb,
  bend: (y: number) => number,
  sides: number,
) {
  const apex = g.v([0, y1, 0], [0, 1, 0], top, 1, bend(y1));
  const first = g.count;
  const turn = rand() * 6;
  for (let s = 0; s < sides * 2; s++) {
    const t = turn + (s / (sides * 2)) * Math.PI * 2,
      r = radius * (s % 2 ? 0.72 : 1) * (0.9 + rand() * 0.2),
      droop = s % 2 ? 0.15 : -0.12;
    g.v(
      [Math.cos(t) * r, y0 + droop * radius, Math.sin(t) * r],
      [Math.cos(t), 0.55, Math.sin(t)],
      scale(blend(bottom, top, 0.4), 0.85 + rand() * 0.3),
      1,
      bend(y0),
    );
  }
  const under = g.v([0, y0 + (y1 - y0) * 0.25, 0], [0, -1, 0], bottom, 1, 0);
  for (let s = 0; s < sides * 2; s++) {
    const n = first + ((s + 1) % (sides * 2));
    g.tri(apex, n, first + s);
    g.tri(under, first + s, n);
  }
}
const bark = lin(hex("#5b4433")),
  birchBark = lin(hex("#8a7b68"));
// Leaf palettes, top and underside, in linear light.
const leaves: Record<string, [Rgb, Rgb]> = {
  oak: [lin([0.36, 0.48, 0.17]), lin([0.1, 0.17, 0.06])],
  beech: [lin([0.44, 0.55, 0.2]), lin([0.14, 0.22, 0.07])],
  pine: [lin([0.2, 0.32, 0.16]), lin([0.05, 0.1, 0.05])],
  poplar: [lin([0.46, 0.56, 0.22]), lin([0.14, 0.2, 0.07])],
  bush: [lin([0.33, 0.46, 0.16]), lin([0.09, 0.16, 0.05])],
};
// Tree models in metres, rooted at the origin. Detail 1 is the near model,
// 0 the distant one.
function treeModel(kind: TreeKind, detail: number) {
  const g = new Geo();
  const near = detail > 0;
  const [top, bottom] = leaves[kind];
  if (kind === "pine") {
    const h = 15;
    const bend = (y: number) => (y / h) ** 2 * 0.5;
    limb(
      g,
      [0, -0.2, 0],
      [0, h * 0.85, 0],
      0.32,
      0.08,
      bark,
      bend,
      near ? 6 : 4,
    );
    const tiers = near ? 6 : 3;
    for (let t = 0; t < tiers; t++) {
      const k = t / tiers;
      const y0 = 2.6 + k * (h - 4.2);
      tier(
        g,
        y0,
        y0 + (h - 2.4) / tiers + 2.4,
        3.3 * (1 - k * 0.78),
        top,
        bottom,
        bend,
        near ? 7 : 5,
      );
    }
    return g;
  }
  if (kind === "poplar") {
    const h = 16;
    const bend = (y: number) => (y / h) ** 2 * 0.7;
    limb(
      g,
      [0, -0.2, 0],
      [0, h * 0.6, 0],
      0.28,
      0.12,
      birchBark,
      bend,
      near ? 6 : 4,
    );
    const parts = near ? 6 : 3;
    for (let i = 0; i < parts; i++) {
      const k = i / (parts - 1);
      const y = 3.5 + k * (h - 5);
      const r = 1.6 * Math.sin(0.35 + k * 2.5) + 0.3;
      blob(
        g,
        [(rand() - 0.5) * 0.4, y, (rand() - 0.5) * 0.4],
        [r, (h - 3) / parts, r],
        top,
        bottom,
        bend,
        near ? 4 : 3,
        near ? 7 : 5,
      );
    }
    return g;
  }
  if (kind === "bush") {
    const bend = (y: number) => (y / 2.5) * 0.25;
    const parts = near ? 3 : 2;
    for (let i = 0; i < parts; i++)
      blob(
        g,
        [(rand() - 0.5) * 2, 1 + rand() * 0.5, (rand() - 0.5) * 2],
        [1.4, 1.1, 1.4],
        top,
        bottom,
        bend,
        near ? 4 : 3,
        near ? 7 : 5,
        0.25,
        0,
      );
    return g;
  }
  // Oak and beech: a short trunk, a few limbs and a crown of clumps.
  const beech = kind === "beech";
  const h = beech ? 13 : 11;
  const crown = beech ? h * 0.66 : h * 0.62;
  const bend = (y: number) => Math.max(0, (y - 2) / h) ** 2 * 0.45;
  limb(
    g,
    [0, -0.2, 0],
    [0, crown, 0],
    beech ? 0.36 : 0.5,
    0.26,
    bark,
    bend,
    near ? 7 : 4,
  );
  const spread = beech ? 3.2 : 4.4;
  const clumps = near ? (beech ? 8 : 9) : 4;
  for (let i = 0; i < clumps; i++) {
    const t = (i / clumps) * Math.PI * 2 + rand() * 0.5,
      out = i === 0 ? 0 : spread * (0.45 + rand() * 0.45),
      y = crown + (i === 0 ? 1.6 : (rand() - 0.2) * 2.4);
    const x = Math.cos(t) * out,
      z = Math.sin(t) * out;
    if (near && i > 0 && i < 5)
      limb(
        g,
        [0, crown - 1.5 - rand(), 0],
        [x * 0.8, y - 0.6, z * 0.8],
        0.16,
        0.07,
        bark,
        bend,
        4,
      );
    const r = (beech ? 2.3 : 2.6) * (0.7 + rand() * 0.45);
    blob(
      g,
      [x, y, z],
      [r, r * (beech ? 0.95 : 0.78), r],
      top,
      bottom,
      bend,
      near ? 4 : 3,
      near ? 8 : 5,
    );
  }
  return g;
}

export function createNature(
  scene: Scene,
  options: { cast?: (m: AbstractMesh) => void } = {},
) {
  const all: Mesh[] = [];
  const keep = <T extends Mesh>(m: T) => {
    m.isPickable = false;
    all.push(m);
    return m;
  };
  // Far landscape: one terrain mesh of rings around the walls, from the
  // wall foot to the mountains, drawn far to near.
  const terrainMat = plantMaterial(
    scene,
    "nature.terrain",
    {
      terrain: true,
      haze: true,
      far: true,
    },
    0.95,
  );
  terrainMat.environmentIntensity = 0.25;
  const terrain = keep(new Mesh("nature.terrain", scene));
  {
    const radii: number[] = [];
    for (let r = 128.5; r < 2700; r += 2.2 + (r - 128) * 0.026) radii.push(r);
    const segs = 560;
    const p: number[] = [],
      n: number[] = [],
      c: number[] = [],
      idx: number[] = [];
    for (const r of radii) {
      // Square at the walls, round by half a kilometre out.
      const round = Math.min(1, Math.max(0, (r - 128.5) / 420));
      const k = round * round * (3 - 2 * round);
      for (let s = 0; s < segs; s++) {
        const t = (s / segs) * Math.PI * 2,
          cx = Math.cos(t),
          cz = Math.sin(t);
        const sq = 1 / Math.max(Math.abs(cx), Math.abs(cz));
        const reach = r * (sq + (1 - sq) * k);
        const x = cx * reach,
          z = cz * reach;
        p.push(x, heightAt(x, z), z);
      }
    }
    // Far rings first, so overlapping ridges past the far plane still sort.
    for (let ring = radii.length - 2; ring >= 0; ring--)
      for (let s = 0; s < segs; s++) {
        const a = ring * segs + s,
          b = ring * segs + ((s + 1) % segs),
          d = a + segs,
          e = b + segs;
        idx.push(a, d, b, b, d, e);
      }
    // Normals from the grid itself, then the masks, which need the slope.
    VertexData.ComputeNormals(p, idx, n);
    if (n[1] < 0) for (let i = 0; i < n.length; i++) n[i] = -n[i];
    for (let i = 0; i < p.length; i += 3) {
      const ny = Math.max(0.05, n[i + 1]);
      const land = landAt(
        p[i],
        p[i + 2],
        p[i + 1],
        Math.sqrt(1 - ny * ny) / ny,
      );
      c.push(land.forest, land.farm, land.wet, 1);
    }
    const vd = new VertexData();
    vd.positions = p;
    vd.normals = n;
    vd.colors = c;
    vd.indices = idx;
    vd.applyToMesh(terrain);
    terrain.material = terrainMat;
    terrain.alwaysSelectAsActiveMesh = true;
    terrain.freezeWorldMatrix();
  }
  // The river, a ribbon of water down the valley.
  const riverMat = plantMaterial(
    scene,
    "nature.river",
    {
      water: true,
      haze: true,
      far: true,
    },
    0.06,
  );
  riverMat.albedoColor = new Color3(0.03, 0.08, 0.09);
  riverMat.backFaceCulling = false;
  riverMat.environmentIntensity = 1;
  {
    const g = new Geo();
    let prev = -1;
    for (let x = -2700; x <= 2700; x += 8) {
      const z = riverZ(x),
        w = river.half + 1.5;
      const a = g.v([x, river.level, z - w], [0, 1, 0], [1, 1, 1], 3, 0),
        b = g.v([x, river.level, z + w], [0, 1, 0], [1, 1, 1], 3, 0);
      if (prev >= 0) g.quad(prev, prev + 1, b, a);
      prev = a;
    }
    const m = keep(g.apply(new Mesh("nature.river", scene)));
    m.material = riverMat;
    m.alwaysSelectAsActiveMesh = true;
  }
  // The castle on its crag and the windmill on its rise.
  const stoneMat = plantMaterial(
    scene,
    "nature.castle",
    {
      stone: true,
      haze: true,
      far: true,
    },
    0.9,
  );
  const sails = buildLandmarks(scene, stoneMat, keep);
  // Trees beyond the walls: near and far models of each kind, all drawn
  // with thin instances.
  const treeMat = plantMaterial(scene, "nature.trees", {
    wind: 0.35,
    leaf: true,
    haze: true,
    far: true,
  });
  // Sun through the crowns: far trees only on the higher presets.
  scatter(treeMat, "leaf", { from: 2 });
  const kinds: TreeKind[] = ["oak", "beech", "pine", "poplar", "bush"];
  const models = kinds.map((kind) =>
    [1, 0].map((detail) => {
      const m = keep(
        treeModel(kind, detail).apply(
          new Mesh(`nature.${kind}.${detail}`, scene),
        ),
      );
      m.material = treeMat;
      m.alwaysSelectAsActiveMesh = true;
      return m;
    }),
  );
  let treeDensity = -1;
  function plantTrees(density: number) {
    if (density === treeDensity) return;
    treeDensity = density;
    const trees = landscapeTrees(density);
    for (const [k, kind] of kinds.entries()) {
      const mine = trees.filter((t) => t.kind === kind);
      for (const detail of [1, 0]) {
        const set = mine.filter(
          (t) => Math.hypot(t.x, t.z) < 250 === (detail === 1),
        );
        fill(models[k][1 - detail], set, kind);
      }
    }
  }
  function fill(m: Mesh, set: Tree[], kind: TreeKind) {
    const matrices = new Float32Array(set.length * 16),
      colours = new Float32Array(set.length * 4);
    set.forEach((t, i) => {
      const s = t.scale,
        tall = s * (0.9 + ((i * 7919) % 100) / 500);
      compose(matrices, i, t.x, t.y, t.z, s, tall, t.turn);
      // Some crowns run yellower or darker; a few turn early.
      const pick = ((i * 104729) % 1000) / 1000;
      const tint: Rgb =
        kind !== "pine" && pick > 0.93
          ? [1.35, 1.05, 0.55]
          : pick > 0.6
            ? [1.08, 1.06, 0.86]
            : pick < 0.25
              ? [0.82, 0.9, 0.85]
              : [1, 1, 1];
      colours.set([...tint, 1], i * 4);
    });
    m.thinInstanceSetBuffer("matrix", matrices, 16, true);
    m.thinInstanceSetBuffer("color", colours, 4, true);
    m.setEnabled(set.length > 0);
  }
  // Inside the walls: leafy crowns over the district's box trees, shrubs,
  // grass, wildflowers, moss and ivy. None of it collides.
  const leafMat = plantMaterial(scene, "nature.leaves", {
    wind: 0.12,
    leaf: true,
  });
  leafMat.backFaceCulling = false;
  scatter(leafMat, "leaf");
  {
    const g = new Geo();
    for (const t of parkTrees()) {
      const cy = t.crown.y,
        base = cy - t.crown.h / 2;
      const bend = (y: number) => Math.max(0, (y - base) / 6) * 0.4;
      // The trunk covers the square trunk box: its corners sit on the
      // octagon's vertices.
      const at = (y: number): Rgb => [t.x, y, t.z];
      limb(
        g,
        at(-0.05),
        at(base + 0.4),
        0.52,
        0.42,
        bark,
        () => 0,
        8,
        Math.PI / 8 + Math.PI / 4,
      );
      // A lattice of clumps that hides the square crown box completely.
      const [top, bottom] = leaves.oak;
      for (const ox of [-1.15, 0, 1.15])
        for (const oy of [-0.9, 0, 0.9])
          for (const oz of [-1.15, 0, 1.15]) {
            if (!ox && !oy && !oz) continue;
            const r = 1.12 + rand() * 0.18;
            blob(
              g,
              [t.x + ox, cy + oy, t.z + oz],
              [r, r * 0.92, r],
              top,
              bottom,
              bend,
              4,
              7,
              0.1,
            );
          }
      for (let i = 0; i < 4; i++)
        blob(
          g,
          [
            t.x + (rand() - 0.5) * 2,
            cy + 1.4 + rand() * 0.5,
            t.z + (rand() - 0.5) * 2,
          ],
          [1.1, 0.9, 1.1],
          top,
          bottom,
          bend,
          4,
          7,
          0.2,
        );
    }
    if (g.count) {
      const m = keep(g.apply(new Mesh("nature.parkTrees", scene)));
      m.material = leafMat;
      m.receiveShadows = true;
      options.cast?.(m);
    }
  }
  // Ivy up the inside of the town walls.
  {
    const g = new Geo();
    const [top, bottom] = [lin([0.3, 0.44, 0.14]), lin([0.1, 0.18, 0.05])];
    for (const l of ivy()) {
      const t = rand() * Math.PI * 2,
        s = l.size;
      // In the wall plane: along it (ax, az) and up.
      const ax = l.nz,
        az = -l.nx;
      const corner = (u: number, v: number, out: number): Rgb => {
        const cu = Math.cos(t) * u - Math.sin(t) * v,
          cv = Math.sin(t) * u + Math.cos(t) * v;
        return [
          l.x + ax * cu + l.nx * out,
          l.y + cv,
          l.z + az * cu + l.nz * out,
        ];
      };
      const col = scale(blend(bottom, top, l.tint), 0.8 + rand() * 0.4);
      const nrm: Rgb = [l.nx, 0.35, l.nz];
      const bend = 0.04;
      const a = g.v(corner(0, -s, 0), nrm, col, 1, bend),
        b = g.v(corner(s * 0.7, 0, 0.03), nrm, col, 1, bend),
        c = g.v(corner(0, s, 0.05), nrm, col, 1, bend),
        d = g.v(corner(-s * 0.7, 0, 0.03), nrm, col, 1, bend);
      g.quad(a, b, c, d);
    }
    const m = keep(g.apply(new Mesh("nature.ivy", scene)));
    m.material = leafMat;
    m.receiveShadows = true;
  }
  // Grass, flowers, shrubs and moss in tiles, so distant ones are skipped.
  // Full clumps near the eye, lighter ones beyond, crossing over at 15 m.
  const grassMat = plantMaterial(
    scene,
    "nature.grass",
    { wind: 0.09, fade: [13, 17] },
    0.8,
  );
  grassMat.backFaceCulling = false;
  const farGrassMat = plantMaterial(
    scene,
    "nature.grass.far",
    { wind: 0.09, rise: [13, 17], fade: [27, 37] },
    0.8,
  );
  farGrassMat.backFaceCulling = false;
  const flowerMat = plantMaterial(
    scene,
    "nature.flowers",
    { wind: 0.07, fade: [20, 30] },
    0.75,
  );
  flowerMat.backFaceCulling = false;
  const shrubMat = plantMaterial(scene, "nature.shrubs", {
    wind: 0.05,
    leaf: true,
    fade: [55, 70],
  });
  const mossMat = plantMaterial(
    scene,
    "nature.moss",
    { leaf: true, fade: [26, 36] },
    0.95,
  );
  // Blades, petals and leaves glow with the sun behind them.
  for (const m of [grassMat, farGrassMat, flowerMat, shrubMat])
    scatter(m, "leaf");
  const templates = {
    grass: template("nature.grass", grassClump(11, 1), grassMat),
    farGrass: template("nature.grass.far", grassClump(5, 1.7), farGrassMat),
    moss: template("nature.moss", mossClump(), mossMat),
    shrub: template("nature.shrub", shrub(), shrubMat),
    flowers: [0, 1, 2, 3].map((k) =>
      template("nature.flower" + k, flower(k), flowerMat),
    ),
  };
  // A lawn under the grass, so the parks read green between the clumps.
  const lawnMat = plantMaterial(scene, "nature.lawn", { lawn: true }, 0.92);
  // Grounded where the park meets its walls and kerbs (src/weathering.ts).
  weather(lawnMat, { macro: 0 });
  lawnMat.backFaceCulling = false;
  const lawns: Mesh[] = [];
  for (const p of parkLawns) {
    const m = MeshBuilder.CreateGround(
      "nature.lawn",
      { width: p.half * 2 - 0.2, height: p.half * 2 - 0.2 },
      scene,
    );
    m.position.set(p.x, 0.04, p.z);
    lawns.push(m);
  }
  {
    // A ragged edge, so the small lawn does not read as a cut-out disc.
    const g = new Geo();
    const centre = g.v(
      [yardLawn.x, 0.04, yardLawn.z],
      [0, 1, 0],
      [1, 1, 1],
      2,
      0,
    );
    const sides = 48;
    for (let i = 0; i < sides; i++) {
      const t = (i / sides) * Math.PI * 2,
        r =
          yardLawn.r *
          (0.88 + noise(Math.cos(t) * 2 + 4, Math.sin(t) * 2, 9) * 0.22);
      g.v(
        [yardLawn.x + Math.cos(t) * r, 0.04, yardLawn.z + Math.sin(t) * r],
        [0, 1, 0],
        [1, 1, 1],
        2,
        0,
      );
    }
    for (let i = 0; i < sides; i++)
      g.tri(centre, centre + 1 + i, centre + 1 + ((i + 1) % sides));
    lawns.push(g.apply(new Mesh("nature.lawn", scene)));
  }
  for (const m of lawns) {
    keep(m);
    m.material = lawnMat;
    m.receiveShadows = true;
  }
  type Tiles = { mesh: Mesh; x: number; z: number; reach: number }[];
  let tiles: Tiles = [];
  let foliage = -1,
    grassOn = true;
  function plantTown(density: number) {
    for (const t of tiles) t.mesh.dispose();
    tiles = [];
    const plan = townPlanting(density);
    tile(templates.grass, plan.grass, 17, grassTint);
    tile(templates.farGrass, plan.grass, 37, grassTint);
    tile(templates.moss, plan.moss, 36, mossTint);
    tile(templates.shrub, plan.bushes, 70, shrubTint, true);
    for (let k = 0; k < 4; k++)
      tile(
        templates.flowers[k],
        plan.flowers.filter((f) => f.kind === k),
        30,
        () => [1, 1, 1],
      );
  }
  function tile(
    source: Template,
    spots: Spot[],
    reach: number,
    tint: (s: Spot) => Rgb,
    shadow = false,
  ) {
    const size = 16;
    const groups = new Map<string, Spot[]>();
    for (const s of spots) {
      const key = Math.floor(s.x / size) + "," + Math.floor(s.z / size);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(s);
    }
    for (const [key, group] of groups) {
      const mesh = source.geo.apply(new Mesh(source.name + "." + key, scene));
      mesh.material = source.material;
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      const matrices = new Float32Array(group.length * 16),
        colours = new Float32Array(group.length * 4);
      group.forEach((s, i) => {
        compose(matrices, i, s.x, 0, s.z, s.scale, s.scale, s.turn);
        colours.set([...tint(s), 1], i * 4);
      });
      mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
      mesh.thinInstanceSetBuffer("color", colours, 4, true);
      mesh.thinInstanceRefreshBoundingInfo(false);
      if (shadow) options.cast?.(mesh);
      const [i, j] = key.split(",").map(Number);
      tiles.push({
        mesh,
        x: (i + 0.5) * size,
        z: (j + 0.5) * size,
        reach: reach + size * 0.71,
      });
    }
  }
  // Wind, haze and the sun, every frame; tiles near the camera every few.
  let frame = 0;
  const haze = new Color3();
  scene.onBeforeRenderObservable.add(() => {
    shared.time = performance.now() / 1000;
    // PBR materials take the fog colour as linear, so use it as it is: the
    // far land then fades into the same colour as fogged streets.
    haze.copyFrom(scene.fogColor);
    const reach =
      scene.fogMode === Scene.FOGMODE_LINEAR
        ? scene.fogEnd
        : 3 / Math.max(scene.fogDensity, 1e-4);
    shared.haze.set(haze.r, haze.g, haze.b, 1 / Math.max(260, reach * 2.4));
    const sun = scene.lights.find((l) => l instanceof DirectionalLight) as
      DirectionalLight | undefined;
    if (sun) {
      const d = sun.direction;
      const l = d.length() || 1;
      shared.sunDir.set(-d.x / l, -d.y / l, -d.z / l, 0);
      const k = sun.intensity * 0.5;
      shared.sun.set(
        sun.diffuse.r * k,
        sun.diffuse.g * k,
        sun.diffuse.b * k,
        0,
      );
    }
    if (sails) sails.rotation.z = shared.time * 0.6;
    const cam = scene.activeCamera;
    const eye = cam && (cam.parent ? cam.globalPosition : cam.position);
    if (eye) shared.eye.set(eye.x, eye.y, eye.z, 0);
    if (eye && frame++ % 8 === 0)
      for (const t of tiles)
        t.mesh.setEnabled(
          grassOn &&
            Math.max(Math.abs(t.x - eye.x), Math.abs(t.z - eye.z)) < t.reach,
        );
  });
  return {
    quality(q: Quality) {
      plantTrees(q.trees);
      const density = q.grass ? q.foliage : 0;
      grassOn = density > 0;
      if (grassOn && density !== foliage) {
        foliage = density;
        plantTown(density);
      }
      for (const t of tiles) t.mesh.setEnabled(grassOn);
    },
    dispose() {
      for (const m of all) m.dispose();
      for (const t of tiles) t.mesh.dispose();
    },
  };
}
function compose(
  out: Float32Array,
  i: number,
  x: number,
  y: number,
  z: number,
  s: number,
  tall: number,
  turn: number,
) {
  const c = Math.cos(turn),
    n = Math.sin(turn);
  out.set(
    [c * s, 0, -n * s, 0, 0, tall, 0, 0, n * s, 0, c * s, 0, x, y, z, 1],
    i * 16,
  );
}
// A plant model and its material, copied into each tile. Every tile needs
// its own vertex buffers: thin instance buffers live on the geometry, so
// tiles sharing one would all draw the same instances.
type Template = { name: string; geo: Geo; material: Material };
const template = (name: string, geo: Geo, material: Material): Template => ({
  name,
  geo,
  material,
});
const grassTint = (s: Spot): Rgb =>
  s.tint < 0.12
    ? [1.35, 1.12, 0.62]
    : s.tint < 0.3
      ? [1.12, 1.08, 0.82]
      : s.tint < 0.45
        ? [0.82, 0.92, 0.82]
        : [1, 1, 1];
const mossTint = (s: Spot): Rgb =>
  s.tint < 0.4 ? [1.15, 1.1, 0.8] : [1, 1, 1];
const shrubTint = (s: Spot): Rgb =>
  s.tint < 0.3 ? [1.1, 1.05, 0.8] : [0.92, 1, 0.92];
// Several tapered, curving blades from one root.
function grassClump(blades: number, wide: number) {
  const g = new Geo();
  const base = lin([0.1, 0.18, 0.05]),
    tip = lin([0.42, 0.56, 0.2]);
  for (let b = 0; b < blades; b++) {
    const t = rand() * Math.PI * 2,
      r = Math.sqrt(rand()) * 0.16;
    const root: Rgb = [Math.cos(t) * r, 0, Math.sin(t) * r];
    const h = 0.28 + rand() * 0.32,
      w = (0.022 + rand() * 0.016) * wide,
      lean = 0.06 + rand() * 0.2,
      dir = t + (rand() - 0.5) * 1.2;
    const lx = Math.cos(dir),
      lz = Math.sin(dir);
    // Across the blade, square to its lean.
    const sx = -lz,
      sz = lx;
    const levels = blades > 7 ? [0, 0.38, 0.72, 1] : [0, 0.55, 1];
    const shade = 0.85 + rand() * 0.3;
    const rows: number[][] = [];
    for (const k of levels) {
      const off = lean * h * k ** 1.7;
      const cx = root[0] + lx * off,
        cz = root[2] + lz * off,
        y = h * k * (1 - 0.15 * k * lean * 3);
      const half = w * (1 - k * 0.9);
      const col = scale(blend(base, tip, k ** 0.8), shade);
      const nrm: Rgb = [lx * 0.3, 1, lz * 0.3];
      const bend = k * k * h * 2.2;
      if (k === 1) rows.push([g.v([cx, y, cz], nrm, col, 2, bend)]);
      else
        rows.push([
          g.v([cx - sx * half, y, cz - sz * half], nrm, col, 2, bend),
          g.v([cx + sx * half, y, cz + sz * half], nrm, col, 2, bend),
        ]);
    }
    const last = rows.length - 1;
    for (let i = 0; i < last - 1; i++)
      g.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
    g.tri(rows[last - 1][0], rows[last - 1][1], rows[last][0]);
  }
  return g;
}
// Low cushions of moss.
function mossClump() {
  const g = new Geo();
  const [top, bottom] = [lin([0.38, 0.5, 0.15]), lin([0.13, 0.2, 0.06])];
  for (let i = 0; i < 3; i++)
    blob(
      g,
      [(rand() - 0.5) * 0.25, 0, (rand() - 0.5) * 0.25],
      [0.16 + rand() * 0.08, 0.07, 0.16 + rand() * 0.08],
      top,
      bottom,
      () => 0,
      3,
      6,
      0.3,
      0,
    );
  return g;
}
// A rounded shrub about a metre high.
function shrub() {
  const g = new Geo();
  const [top, bottom] = leaves.bush;
  for (let i = 0; i < 4; i++)
    blob(
      g,
      [(rand() - 0.5) * 0.7, 0.45 + rand() * 0.25, (rand() - 0.5) * 0.7],
      [0.5 + rand() * 0.15, 0.45, 0.5 + rand() * 0.15],
      top,
      bottom,
      (y) => y * 0.3,
      4,
      7,
      0.25,
      0,
    );
  return g;
}
// One wildflower: a stem, two leaves and a head. Kinds: daisy, poppy,
// cornflower, buttercup.
function flower(kind: number) {
  const g = new Geo();
  const stem = lin([0.16, 0.3, 0.08]);
  const petal = lin(
    (
      [
        [0.95, 0.95, 0.9],
        [0.85, 0.1, 0.06],
        [0.3, 0.42, 0.95],
        [0.98, 0.82, 0.12],
      ] as Rgb[]
    )[kind],
  );
  const heart = lin(kind === 1 ? [0.08, 0.06, 0.05] : [0.95, 0.75, 0.1]);
  const h = [0.5, 0.62, 0.64, 0.46][kind];
  const bend = (y: number) => (y / h) ** 2 * h * 2;
  // The stem as a thin crossed pair of strips.
  for (const [sx, sz] of [
    [1, 0],
    [0, 1],
  ]) {
    const w = 0.006;
    const a = g.v([-sx * w, 0, -sz * w], [0, 1, 0], stem, 2, 0),
      b = g.v([sx * w, 0, sz * w], [0, 1, 0], stem, 2, 0),
      c = g.v([sx * w, h, sz * w], [0, 1, 0], stem, 2, bend(h)),
      d = g.v([-sx * w, h, -sz * w], [0, 1, 0], stem, 2, bend(h));
    g.quad(a, b, c, d);
  }
  for (const t of [0.3, 3.5]) {
    const a = g.v([0, 0.02, 0], [0, 1, 0], stem, 2, 0),
      b = g.v(
        [Math.cos(t) * 0.1, 0.12, Math.sin(t) * 0.1],
        [0, 1, 0],
        stem,
        2,
        0.01,
      ),
      c = g.v(
        [Math.cos(t + 0.3) * 0.05, 0.08, Math.sin(t + 0.3) * 0.05],
        [0, 1, 0],
        stem,
        2,
        0.005,
      );
    g.tri(a, b, c);
  }
  // The head: a fan of petals around a centre, tipped towards the light.
  const petals = [11, 4, 8, 5][kind],
    reach = [0.075, 0.09, 0.07, 0.055][kind],
    cup = [0.004, 0.02, 0.012, 0.012][kind];
  // The head faces up and out at an angle, so it reads from the side.
  const tilt = 0.85,
    n: Rgb = [0, Math.cos(tilt), Math.sin(tilt)],
    v: Rgb = [0, -Math.sin(tilt), Math.cos(tilt)];
  const at = (t: number, r: number, lift: number): Rgb => [
    Math.cos(t) * r + n[0] * lift,
    h + Math.sin(t) * r * v[1] + n[1] * lift,
    Math.sin(t) * r * v[2] + n[2] * lift,
  ];
  const centre = g.v(at(0, 0, 0.006), n, heart, 2, bend(h));
  // A disc behind the petals for the darker heart of the flower.
  for (let p = 0; p < petals; p++) {
    const t = (p / petals) * Math.PI * 2,
      t2 = t + (Math.PI * 2) / petals / (kind === 1 ? 1.05 : 1.8);
    const a = g.v(at(t, reach, cup), n, petal, 2, bend(h)),
      b = g.v(at(t2, reach, cup), n, petal, 2, bend(h)),
      m = g.v(
        at((t + t2) / 2, reach * 1.08, cup),
        n,
        scale(petal, 0.9),
        2,
        bend(h),
      );
    g.tri(centre, m, a);
    g.tri(centre, b, m);
  }
  const ring = g.count;
  for (let p = 0; p < 6; p++)
    g.v(at((p / 6) * Math.PI * 2, reach * 0.28, 0.008), n, heart, 2, bend(h));
  for (let p = 0; p < 6; p++) g.tri(centre, ring + ((p + 1) % 6), ring + p);
  return g;
}
// The castle on its crag and the windmill. Returns the windmill sails.
function buildLandmarks(
  scene: Scene,
  material: Material,
  keep: (m: Mesh) => Mesh,
) {
  const parts: Mesh[] = [];
  const stone = lin(hex("#b8ad98")),
    slate = lin(hex("#4a5361")),
    tile = lin(hex("#8e4a35")),
    white = lin(hex("#e4dccb")),
    timber = lin(hex("#4e3a2a")),
    banner = lin(hex("#9c1f1f"));
  const paint = (m: Mesh, c: Rgb) => {
    const n = m.getTotalVertices();
    const colours = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) colours.set([c[0], c[1], c[2], 1], i * 4);
    m.setVerticesData(VertexBuffer.ColorKind, colours);
    parts.push(m);
    return m;
  };
  const boxAt = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: Rgb,
    turn = 0,
  ) => {
    const m = paint(
      MeshBuilder.CreateBox("part", { width: w, height: h, depth: d }, scene),
      c,
    );
    m.position.set(x, y + h / 2, z);
    m.rotation.y = turn;
    return m;
  };
  const drum = (
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: Rgb,
    top = r,
    sides = 12,
  ) => {
    const m = paint(
      MeshBuilder.CreateCylinder(
        "part",
        {
          height: h,
          diameterBottom: r * 2,
          diameterTop: top * 2,
          tessellation: sides,
        },
        scene,
      ),
      c,
    );
    m.position.set(x, y + h / 2, z);
    return m;
  };
  // A ring of battlements along the top of a wall run.
  const merlons = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    thick: number,
  ) => {
    const len = Math.hypot(x1 - x0, z1 - z0),
      n = Math.floor(len / 1.6);
    const turn = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      boxAt(
        x0 + (x1 - x0) * k,
        y,
        z0 + (z1 - z0) * k,
        thick,
        1.1,
        0.8,
        stone,
        turn,
      );
    }
  };
  const cx = castle.x,
    cz = castle.z;
  const ground = heightAt(cx, cz);
  const base = ground - 8;
  // Curtain wall: a heptagon of runs with a round tower at each corner.
  const corners = 7,
    radius = castle.radius - 6;
  const facing = Math.atan2(-cz, -cx);
  const pts: [number, number][] = [];
  for (let i = 0; i < corners; i++) {
    const t = facing + (i / corners) * Math.PI * 2;
    const r = radius * (0.92 + ((i * 37) % 10) / 60);
    pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]);
  }
  const wallTop = ground + 10;
  for (let i = 0; i < corners; i++) {
    const [x0, z0] = pts[i],
      [x1, z1] = pts[(i + 1) % corners];
    const len = Math.hypot(x1 - x0, z1 - z0);
    boxAt(
      (x0 + x1) / 2,
      base,
      (z0 + z1) / 2,
      2.4,
      wallTop - base,
      len,
      stone,
      Math.atan2(x1 - x0, z1 - z0),
    );
    merlons(x0, z0, x1, z1, wallTop, 2.4);
    const tall = wallTop + 7 + (i % 3) * 3;
    drum(x0, base, z0, 3.6, tall - base, stone);
    drum(x0, tall, z0, 4.1, 0.9, stone);
    drum(x0, tall + 0.9, z0, 4.2, 6.5, i % 2 ? slate : tile, 0, 12);
  }
  // The gatehouse faces the town.
  const gx = cx + Math.cos(facing) * radius,
    gz = cz + Math.sin(facing) * radius;
  for (const s of [-1, 1]) {
    const ox = -Math.sin(facing) * 4.2 * s,
      oz = Math.cos(facing) * 4.2 * s;
    drum(gx + ox, base, gz + oz, 3, wallTop + 8 - base, stone);
    drum(gx + ox, wallTop + 8, gz + oz, 3.5, 6, slate, 0);
  }
  boxAt(gx, ground, gz, 3.4, 5, 3.4, timber, facing);
  // The keep, with corner turrets, and a chapel.
  const kx = cx - Math.cos(facing) * 5,
    kz = cz - Math.sin(facing) * 5;
  const keepTop = ground + 38;
  boxAt(kx, base, kz, 15, keepTop - base, 13, stone, -facing);
  const ka = -facing;
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const ox = Math.cos(ka) * 7.5 * sx + Math.sin(ka) * 6.5 * sz,
      oz = -Math.sin(ka) * 7.5 * sx + Math.cos(ka) * 6.5 * sz;
    drum(kx + ox, keepTop - 6, kz + oz, 1.9, 10, stone);
    drum(kx + ox, keepTop + 4, kz + oz, 2.2, 5, slate, 0, 10);
  }
  for (let i = 0; i < 4; i++) {
    const t = ka + (i * Math.PI) / 2;
    const ex = Math.cos(t),
      ez = -Math.sin(t);
    const half = i % 2 ? 6.5 : 7.5,
      run = i % 2 ? 7.5 : 6.5;
    merlons(
      kx + ex * half - ez * run,
      kz + ez * half + ex * run,
      kx + ex * half + ez * run,
      kz + ez * half - ex * run,
      keepTop,
      1.2,
    );
  }
  drum(kx, keepTop, kz, 0.12, 9, timber);
  boxAt(kx + 1.3, keepTop + 6.5, kz, 2.6, 1.6, 0.08, banner);
  const chx = cx + Math.cos(facing + 2) * 13,
    chz = cz + Math.sin(facing + 2) * 13;
  boxAt(chx, base, chz, 7, ground + 9 - base, 13, white, facing + 2);
  const roof = paint(
    MeshBuilder.CreateCylinder(
      "part",
      { height: 13.4, diameter: 8.6, tessellation: 3 },
      scene,
    ),
    tile,
  );
  roof.rotation.set(Math.PI / 2, 0, 0);
  roof.rotation.y = facing + 2;
  roof.position.set(chx, ground + 10.4, chz);
  drum(
    chx + Math.cos(facing + 2) * 5,
    ground + 9,
    chz + Math.sin(facing + 2) * 5,
    1.4,
    9,
    slate,
    0,
    8,
  );
  // The windmill: a tapered tower, a cap and sails turning in the wind.
  const wy = heightAt(windmill.x, windmill.z) - 1;
  drum(windmill.x, wy, windmill.z, 3.4, 13, white, 2.4, 10);
  drum(windmill.x, wy + 13, windmill.z, 2.7, 3.2, tile, 0.4, 10);
  boxAt(windmill.x, wy, windmill.z - 3.2, 1.2, 2.2, 0.3, timber);
  const merged = Mesh.MergeMeshes(parts, true, true);
  if (merged) {
    keep(merged);
    merged.name = "nature.landmarks";
    merged.material = material;
    merged.alwaysSelectAsActiveMesh = true;
  }
  const sailParts: Mesh[] = [];
  for (let i = 0; i < 4; i++)
    for (const [w, h, d, x, y, c] of [
      [0.5, 11, 0.25, 0, 5.5, timber],
      [2.2, 8, 0.08, 1.3, 6.5, white],
    ] as [number, number, number, number, number, Rgb][]) {
      const m = MeshBuilder.CreateBox(
        "sail",
        { width: w, height: h, depth: d },
        scene,
      );
      const n = m.getTotalVertices();
      const colours = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) colours.set([c[0], c[1], c[2], 1], v * 4);
      m.setVerticesData(VertexBuffer.ColorKind, colours);
      // Each arm a quarter turn about the hub.
      m.bakeTransformIntoVertices(
        Matrix.Translation(x, y, 0).multiply(
          Matrix.RotationZ((i * Math.PI) / 2),
        ),
      );
      sailParts.push(m);
    }
  const sails = Mesh.MergeMeshes(sailParts, true, true);
  if (!sails) return undefined;
  keep(sails);
  sails.name = "nature.sails";
  sails.material = material;
  sails.alwaysSelectAsActiveMesh = true;
  // The hub faces the town.
  const toTown = Math.atan2(-windmill.x, -windmill.z);
  const hub = new Vector3(Math.sin(toTown) * 3, 0, Math.cos(toTown) * 3);
  const pivot = new Mesh("nature.mill", scene);
  pivot.position.set(windmill.x + hub.x, wy + 14.2, windmill.z + hub.z);
  pivot.rotation.y = toTown;
  sails.parent = pivot;
  return sails;
}
