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
  type BaseTexture,
  type Material,
  type MaterialDefines,
  type UniformBuffer,
} from "@babylonjs/core";
import {
  castle,
  heightAt,
  noise,
  parkTrees,
  townPlanting,
  windmill,
  yardLawn,
  parkLawns,
  type Spot,
  type TreeKind,
} from "./nature";
import type { Quality } from "./quality";
import { landDefinitions, landFragment, landLight } from "./landShading";
import { blow, gustGlsl, wind } from "./wind";
import { weather } from "./weathering";
import { scatter } from "./scatter";

// Drawing the countryside and the town's planting. Every surface is a PBR
// material, so it is lit like the rest of the world, with one plugin that
// adds what plants need: wind, growing in with distance, leaf and terrain
// detail, ripples, and for the far landscape its own aerial haze and a
// depth clamp so mountains past the far plane still draw.

export type Rgb = [number, number, number];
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
export const shared = {
  time: 0,
  // Linear haze colour and its density per metre.
  haze: new Vector4(0.7, 0.8, 0.9, 1 / 300),
  sun: new Vector4(1, 1, 1, 0),
  sunDir: new Vector4(0, 1, 0, 0),
  eye: new Vector4(0, 0, 0, 0),
  // How dark it is, 0 to 1, for the lamps in far windows.
  night: 0,
  // How hard it rains, 0 to 1: it brings the wind.
  rain: 0,
  // Who the grass parts for: the player or the horse under them, and how
  // wide a way they make.
  walker: new Vector4(0, -1000, 0, 0.6),
  // How far out blades of grass are drawn in the open country, in metres.
  meadow: 0,
  // The lie of the land read off its heights (src/highlandShade.ts).
  relief: undefined as undefined | { form: BaseTexture; horizon: BaseTexture },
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
  // Blades of grass: lit as a sward, parting for whoever walks through.
  blade?: boolean;
  // A town seen from afar: windows in rows, some of them lit by night.
  town?: boolean;
};
// Value noise on a lattice, whose twin in the game is in src/wind.ts.
const glslHash = `
float natHash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float natNoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(natHash(i),natHash(i+vec2(1.,0.)),u.x),mix(natHash(i+vec2(0.,1.)),natHash(i+vec2(1.,1.)),u.x),u.y);}
`;
const glslNoise = `
${glslHash}
float natHash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float natNoise3(vec3 p){vec3 i=floor(p),f=fract(p);vec3 u=f*f*(3.-2.*f);
 float a=mix(mix(natHash3(i),natHash3(i+vec3(1,0,0)),u.x),mix(natHash3(i+vec3(0,1,0)),natHash3(i+vec3(1,1,0)),u.x),u.y);
 float b=mix(mix(natHash3(i+vec3(0,0,1)),natHash3(i+vec3(1,0,1)),u.x),mix(natHash3(i+vec3(0,1,1)),natHash3(i+vec3(1,1,1)),u.x),u.y);
 return mix(a,b,u.z);}
float natFbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*natNoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(5.3,-2.7);a*=.5;}return s/.9375;}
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
  "NATURE_BLADE",
  "NATURE_TOWN",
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
      false,
    );
    // Joined only now: the material has its code written out at once, and
    // that asks the mode.
    this._pluginManager._addPlugin(this);
    this._enable(true);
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
    defines.NATURE_BLADE = !!m.blade;
    defines.NATURE_TOWN = !!m.town;
  }
  getAttributes(attributes: string[], _scene: Scene, mesh: AbstractMesh) {
    if ((mesh as Mesh).isVerticesDataPresent?.("nature"))
      attributes.push("nature");
  }
  override getSamplers(samplers: string[]) {
    if (this.mode.terrain) samplers.push("natureForm", "natureHorizon");
  }
  override getActiveTextures(active: BaseTexture[]) {
    if (this.mode.terrain && shared.relief)
      active.push(shared.relief.form, shared.relief.horizon);
  }
  override hasTexture(t: BaseTexture) {
    return (
      !!this.mode.terrain &&
      (t === shared.relief?.form || t === shared.relief?.horizon)
    );
  }
  getUniforms() {
    const names = [
      "natureTime",
      "natureHaze",
      "natureSun",
      "natureSunDir",
      "natureEye",
      "natureRise",
      "natureWind",
      "natureBlow",
      "natureWalker",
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
    ubo.updateFloat4("natureRise", rise[0], rise[1], shared.night, 0);
    ubo.updateFloat4(
      "natureWind",
      wind.awayX,
      wind.awayZ,
      wind.strength,
      wind.time,
    );
    ubo.updateFloat4("natureBlow", wind.x, wind.z, shared.meadow, shared.rain);
    ubo.updateVector4("natureWalker", shared.walker);
    if (this.mode.terrain && shared.relief) {
      ubo.setTexture("natureForm", shared.relief.form);
      ubo.setTexture("natureHorizon", shared.relief.horizon);
    }
  }
  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
#ifdef NATURE_DATA
attribute vec2 nature;
varying vec2 vNature;
#endif
#ifdef NATURE_BLADE
varying vec2 vBlade;
#endif
#ifdef NATURE_WIND
${glslHash}
${gustGlsl}
#endif
#ifdef NATURE_FADE
float natGrown(vec3 root){
 float d=distance(root.xz,natureEye.xz);
 return clamp((natureTime.w-d)/max(natureTime.w-natureTime.z,.01),0.,1.)
  *clamp((d-natureRise.x)/max(natureRise.y-natureRise.x,.01),0.,1.);
}
#endif`,
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef NATURE
{
 vec3 natRoot=finalWorld[3].xyz;
#ifdef NATURE_DATA
 vNature=nature;
#endif
#if defined(NATURE_WIND) && defined(NATURE_DATA)
 // The twin of this for trees is treeSway in src/wind.ts.
 float natPh=dot(natRoot.xz,vec2(.37,.23)),natT=natureWind.w;
 float natG=natGust(natRoot.xz);
#ifdef NATURE_BLADE
 // Laid over by the gust, with a quick shiver of its own on top.
 natPh+=position.x*3.7+position.z*2.9;
 float natLean=natureWind.z*(.18+1.5*natG+(sin(natT*3.1+natPh)*.2+sin(natT*7.3+natPh*2.3)*.07)*(.4+natG));
 vec2 natPush=natureBlow.xy*natLean*natureTime.y;
 // Across the wind a little too, or a field would move like a comb.
 natPush+=vec2(-natureBlow.y,natureBlow.x)*sin(natT*2.1+natPh*1.3)*.14*natureTime.y;
 // Parting for whoever comes through.
 vec2 natAway=natRoot.xz-natureWalker.xz;
 float natNear=length(natAway);
 float natTread=(1.-smoothstep(natureWalker.w*.35,natureWalker.w*1.5,natNear))*step(abs(natRoot.y-natureWalker.y),1.2);
 natPush+=natAway/max(natNear,.05)*natTread*.75;
 // Coming up out of the ground with distance, one ring of detail as the
 // next goes down.
 // And out of the way of the camera, when it comes down among them.
 float natGrow=natGrown(natRoot)*smoothstep(.35,1.3,distance(natRoot+vec3(0.,.3,0.),natureEye.xyz));
 float natRise=length(finalWorld[1].xyz);
 worldPos.y-=position.y*natRise*(1.-natGrow);
 vec2 natMove=natPush*nature.y*natRise*natGrow;
 // A blade is as long bent as straight: what goes sideways comes off the top.
 float natTall=max(position.y*natRise*natGrow,.001);
 float natOver=length(natMove);
 natMove*=min(1.,natTall*.92/max(natOver,.0001));
 natOver=min(natOver,natTall*.92);
 worldPos.xz+=natMove;
 worldPos.y-=natTall-sqrt(natTall*natTall-natOver*natOver);
 if(natGrow<=.001) worldPos.xyz=natRoot;
 vBlade=vec2(natG*natureWind.z,natTread);
 vNormalW=normalize(vNormalW+vec3(natPush.x,0.,natPush.y)*.55);
#else
 float natLean=natureWind.z*(.25+.85*natG+(sin(natT*1.25+natPh)*.34+sin(natT*2.3+natPh*1.7)*.14)*(.35+natG));
 worldPos.xz+=natureBlow.xy*natLean*nature.y*natureTime.y;
 worldPos.y-=abs(natLean)*nature.y*natureTime.y*.2;
#ifdef NATURE_LEAF
 // Leaves shiver as the gust goes over.
 if(nature.x>.5) worldPos.xyz+=vNormalW*sin(natT*6.+dot(worldPos.xyz,vec3(3.1,2.3,2.7)))*.035*natG*natureWind.z*min(1.,nature.y*4.);
#endif
#endif
#endif
#if defined(NATURE_FADE) && !defined(NATURE_BLADE)
 worldPos.xyz=natRoot+(worldPos.xyz-natRoot)*natGrown(natRoot);
#endif
 vPositionW=worldPos.xyz;
}
#endif`,
        CUSTOM_VERTEX_MAIN_END: `
#ifdef NATURE_FAR
// The far plane is 1600 m out and the mountains stand past it. From 500 m
// what is left of the depth range is shared out to infinity instead, so
// ridge still sorts behind ridge.
if(gl_Position.w>500.) gl_Position.z=gl_Position.w*(.99978+.00021*(1.-500./gl_Position.w));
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
#ifdef NATURE_BLADE
varying vec2 vBlade;
#endif
#ifdef NATURE_TERRAIN
${gustGlsl}
${landDefinitions}
#endif
#endif`,
      // Only the land's own: another plugin on the same line of the light's
      // code (src/scatterShading.ts) would have it written out twice.
      ...(this.mode.terrain ? landLight : {}),
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef NATURE
{
 float natDist=length(vPositionW-vEyePosition.xyz);
#ifdef NATURE_TERRAIN
${landFragment}
#endif
#ifdef NATURE_BLADE
 // Close by each blade is lit by its own side; further out as part of the
 // sward, which is what the eye sees there, and which does not sparkle.
 normalW=normalize(mix(normalW,vec3(0.,1.,0.),smoothstep(6.,34.,natDist)*.8));
 // Bent over, a blade turns its paler, shinier side up.
 surfaceAlbedo*=1.+(vBlade.x-.42)*.3*vColor.a-.18*vBlade.y;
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
#if defined(NATURE_TOWN) && defined(NATURE_DATA)
 // Walls take rows of shuttered windows a storey apart, by world position,
 // softening to a plain wash with distance. nature.x is 1 on a house wall.
 if(vNature.x>.5){
  vec3 natA=abs(normalW);
  float natU=(natA.x>natA.z?vPositionW.z:vPositionW.x)/2.1;
  float natS=vPositionW.y/3.;
  vec2 natF=vec2(fract(natU),fract(natS));
  float natPane=step(.3,natF.x)*step(natF.x,.68)*step(.34,natF.y)*step(natF.y,.76);
  float natSoft=smoothstep(140.,420.,natDist);
  surfaceAlbedo*=mix(1.-.72*natPane,.88,natSoft);
  surfaceAlbedo*=mix(1.,.74,step(vPositionW.y,2.7)*(1.-natSoft));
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
#if defined(NATURE_TOWN) && defined(NATURE_DATA)
 // One window in five has a lamp in it after dark.
 if(vNature.x>.5&&natureRise.z>.02){
  vec3 natA=abs(normalW);
  vec2 natC=vec2((natA.x>natA.z?vPositionW.z:vPositionW.x)/2.1,vPositionW.y/3.);
  vec2 natF=fract(natC);
  float natOn=step(.8,natHash(floor(natC)+floor(vPositionW.xz/9.)*.37+natA.xz*3.));
  float natPane=step(.3,natF.x)*step(natF.x,.68)*step(.34,natF.y)*step(natF.y,.76);
  finalColor.rgb+=vec3(1.,.62,.26)*natOn*natPane*natureRise.z*.85;
 }
#endif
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
#ifdef NATURE_TOWN
 // A town fades a little ahead of the hills it stands among, from where its
 // buildings stop being drawn in full.
 natH=max(natH,mix(natH,1.,.24*smoothstep(50.,240.,natD)));
#endif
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
export function plantMaterial(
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
  // Leaves, blades and soil shade their own shine: without this a low sun
  // lays a white glare over a wood or a field.
  if (mode.leaf || mode.blade || mode.terrain) m.metallicF0Factor = 0.35;
  if (mode.haze) m.fogEnabled = false;
  new PlantPlugin(m, mode);
  return m;
}

// The countryside's aerial haze and far-plane clamp on a material drawn
// elsewhere (the river, src/riverVisuals.ts), so it fades into the
// distance exactly as the land around it does.
export function hazeLike(material: PBRMaterial) {
  material.fogEnabled = false;
  new PlantPlugin(material, { haze: true, far: true });
}

// Geometry assembled in code: positions, normals, vertex colours and a
// per-vertex pair for the plugin: (kind, bend). Kind 0 is bark, 1 leaves,
// 2 grass and flowers. Bend scales the wind sway.
export class Geo {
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
export const rand = () => {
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
  oak: [lin([0.35, 0.43, 0.18]), lin([0.1, 0.155, 0.065])],
  beech: [lin([0.41, 0.49, 0.21]), lin([0.135, 0.2, 0.075])],
  pine: [lin([0.2, 0.29, 0.165]), lin([0.05, 0.09, 0.05])],
  poplar: [lin([0.46, 0.56, 0.22]), lin([0.14, 0.2, 0.07])],
  bush: [lin([0.32, 0.41, 0.17]), lin([0.09, 0.145, 0.055])],
};
// Tree models in metres, rooted at the origin. Detail 1 is the near model,
// 0 the distant one.
export function treeModel(kind: TreeKind, detail: number) {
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
  // The land itself, its road, its trees and the towns seen from afar are
  // drawn by src/countryVisuals.ts.
  // The river is drawn by src/riverVisuals.ts, hazed like the land
  // through hazeLike below.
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
  // In town: leafy crowns over the district's box trees, shrubs, grass,
  // wildflowers and moss. None of it collides.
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
  // Grass, flowers, shrubs and moss in tiles, so distant ones are skipped.
  // Full clumps near the eye, lighter ones beyond, crossing over at 15 m.
  const grassMat = plantMaterial(
    scene,
    "nature.grass",
    { wind: 0.5, blade: true, fade: [13, 17] },
    0.62,
  );
  grassMat.backFaceCulling = false;
  const farGrassMat = plantMaterial(
    scene,
    "nature.grass.far",
    { wind: 0.5, blade: true, rise: [13, 17], fade: [27, 37] },
    0.62,
  );
  farGrassMat.backFaceCulling = false;
  const flowerMat = plantMaterial(
    scene,
    "nature.flowers",
    { wind: 0.42, blade: true, fade: [20, 30] },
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
    const now = performance.now() / 1000;
    blow(Math.min(0.1, Math.max(0, now - shared.time)), shared.rain);
    shared.time = now;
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
    if (sails) sails.rotation.z = wind.time * 0.6;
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
export function compose(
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
    tip = lin([0.41, 0.49, 0.2]);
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
      const bend = k * k * h;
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
export function flower(kind: number) {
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
  const bend = (y: number) => (y / h) ** 2 * h;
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
