import { cropShare, fields, trail } from "./nature";
import { grid } from "./highland";

// How the open country is lit and coloured: the shader for the land that
// src/countryVisuals.ts lays out, from the grass at the player's feet to the
// mountains. Put into the PBR material by the plugin in src/natureVisuals.ts.
//
// Three things make bare ground read as ground at every distance:
// - detail that follows the eye. Noise at one fixed size is a smear close to
//   and a shimmer far off, so its grain is picked by distance, a few pixels
//   wide wherever it is seen, fading between sizes;
// - materials by what the land does, as Andersson's "Terrain rendering in
//   Frostbite using procedural shader splatting" (SIGGRAPH 2007) sets out:
//   rock where it is steep, scree under rock, snow where it can lie;
// - the light it is really given: the shade of one ridge on another, the
//   dimness of gullies, and the shadows of clouds going over.

const f = (v: number) => v.toFixed(4);
const share = (name: string) => cropShare.find(([c]) => c === name)![1].toFixed(4);

// Value noise in space with its slope: (value, d/dx, d/dy, d/dz).
export const glslNoised3 = `vec4 natNoised3(vec3 p){
 vec3 i=floor(p),q=fract(p),u=q*q*(3.-2.*q),du=6.*q*(1.-q);
 float a=natHash3(i),b=natHash3(i+vec3(1,0,0)),c=natHash3(i+vec3(0,1,0)),d=natHash3(i+vec3(1,1,0));
 float e=natHash3(i+vec3(0,0,1)),g=natHash3(i+vec3(1,0,1)),h=natHash3(i+vec3(0,1,1)),l=natHash3(i+vec3(1,1,1));
 float k0=a,k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+l;
 return vec4(k0+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,
  du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));
}
`;
export const landDefinitions = `
uniform sampler2D natureForm;
uniform sampler2D natureHorizon;
float natLit=1.;
// Value noise with its slope: (value, d/dx, d/dy).
vec3 natNoised(vec2 p){
 vec2 i=floor(p),q=fract(p),u=q*q*(3.-2.*q),du=6.*q*(1.-q);
 float a=natHash(i),b=natHash(i+vec2(1.,0.)),c=natHash(i+vec2(0.,1.)),d=natHash(i+vec2(1.,1.));
 float k=a-b-c+d;
 return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,du*(vec2(b-a,c-a)+k*u.yx));
}
${glslNoised3}// Detail whose grain follows the distance: three sizes at a time, each twice
// the last, one coming in as another goes. (mean of the values, slope).
vec3 natDetail(vec2 p,float dist,float grain){
 float o=log2(max(dist*grain,.045)),k=floor(o),t=o-k,w=exp2(-k);
 vec3 a=natNoised(p*w+k*7.3),b=natNoised(p*w*.5+k*7.3+7.3),c=natNoised(p*w*.25+k*7.3+14.6);
 return vec3(a.x*(1.-t)+b.x+c.x*t,a.yz*(1.-t)+b.yz+c.yz*t)*.5;
}
vec4 natDetail3(vec3 p,float dist,float grain){
 float o=log2(max(dist*grain,.06)),k=floor(o),t=o-k,w=exp2(-k);
 vec4 a=natNoised3(p*w+k*7.3),b=natNoised3(p*w*.5+k*7.3+7.3),c=natNoised3(p*w*.25+k*7.3+14.6);
 return vec4(a.x*(1.-t)+b.x+c.x*t,a.yzw*(1.-t)+b.yzw+c.yzw*t)*.5;
}
// Metres to the middle of the nearest trail through a wood: trailDistance in
// src/nature.ts.
float natTrail(vec2 xz){
 vec3 n=natNoised(xz/${f(trail.scale)}+vec2(40.,-17.));
 return abs(n.x-.5)/max(.3,length(n.yz))*${f(trail.scale)};
}
// Dead leaves lying one over another: (colour, and which way the light finds
// the topmost).
vec3 natLitter(vec2 p,out vec2 lean){
 vec3 best=vec3(.20,.145,.095);lean=vec2(0.);
 for(int k=0;k<5;k++){
  float fk=float(k),t=fk*1.9+.4;
  vec2 q=mat2(cos(t),sin(t),-sin(t),cos(t))*p*(8.6+fk*.7)+fk*3.7,i=floor(q),f=fract(q)-.5;
  float h=natHash(i+fk*17.),h2=natHash(i*1.7+fk*5.+3.);
  if(h2>.86) continue;
  f-=(vec2(h,h2)-.5)*.4;
  float a=h*43.;vec2 d=vec2(cos(a),sin(a)),l=vec2(dot(d,f),d.x*f.y-d.y*f.x);
  float s=l.x/.44,w=.21*(1.-s*s)*(1.+.22*cos(l.x*(24.+14.*h2)));
  float on=smoothstep(0.,.03,w-abs(l.y));
  if(on<=0.) continue;
  vec3 c=h2<.3?vec3(.44,.30,.165):h2<.52?vec3(.50,.375,.20):h2<.7?vec3(.345,.235,.15):vec3(.42,.235,.125);
  c*=(.66+.09*fk)*(1.+.16*sign(l.y)*(h-.5)*2.)*(1.+.25*(1.-smoothstep(.0,.02,abs(l.y))));
  best=mix(best,c,on);
  lean=mix(lean,d.yx*vec2(1.,-1.)*sign(l.y)*.22+(vec2(h2,h)-.5)*.5,on);
 }
 return best;
}
// The colour of the sward, in display terms. Twin of swardAt in
// src/meadow.ts, which colours the blades standing on it.
vec3 natSward(vec2 xz){
 float a=natFbm(xz*.045),b=natNoise(xz*.006+3.1);
 vec3 c=mix(vec3(.28,.355,.135),vec3(.43,.475,.205),a);
 return mix(c,vec3(.49,.455,.255),smoothstep(.5,.85,b)*.75);
}
`;

// Works out surfaceAlbedo, bends normalW and sets natLit, the sun's share.
export const landFragment = `
{
#ifdef VERTEXCOLOR
 vec3 m=vColor.rgb;
#else
 vec3 m=vec3(0.);
#endif
#ifdef NATURE_DATA
 float way=vNature.x,far=vNature.y;
#else
 float way=99.,far=0.;
#endif
 vec3 P=vPositionW;
 // The lie of the land about here, from its heights: which way it faces,
 // how shut in it is, and whether it is a hollow or a crest.
 vec2 uv=(P.xz-vec2(${f(grid.x0)},${f(grid.z0)}))/${f(grid.cell)};
 uv=(uv+.5)/${f(grid.size)};
 vec4 form=texture2D(natureForm,uv);
 vec2 tilt=form.xy*2.-1.;
 vec3 N=normalize(mix(normalW,vec3(tilt.x,sqrt(max(.02,1.-dot(tilt,tilt))),tilt.y),far));
 float hollow=(form.w-.5)*2.;
 float dist=natDist;
 vec3 d=natDetail(P.xz,dist,.006);
 float n2=natNoise(P.xz*.7);
 float slope=1.-clamp(N.y,0.,1.);
 float high=smoothstep(60.,230.,P.y);
 vec3 bump=vec3(d.y,0.,d.z)*.22;
 // Grass, combed lighter and darker as the gusts go over it.
 vec3 col=natSward(P.xz)*(.8+.4*d.x);
 float sward=1.;
 // Nothing but short brown bents up where the wind never stops.
 col=mix(col,vec3(.405,.385,.25)*(.75+.5*d.x),smoothstep(130.,330.,P.y+(d.x-.5)*70.)*.8);
 float farm=smoothstep(.25,.75,m.g);
 float bare=0.;
 if(farm>0.){
  float c=cos(${fields.angle.toFixed(4)}),s=sin(${fields.angle.toFixed(4)});
  vec2 f=vec2(P.x*c+P.z*s,-P.x*s+P.z*c);
  float row=floor(f.y/${f(fields.wide)});
  float shift=mod(row,2.)*${f(fields.long / 2)};
  float colm=floor((f.x+shift)/${f(fields.long)});
  f=vec2(f.x+shift-colm*${f(fields.long)},f.y-row*${f(fields.wide)});
  float side=min(min(f.x,${f(fields.long)}-f.x),min(f.y,${f(fields.wide)}-f.y));
  float h=mod(colm*7.+row*13.+colm*row*3.,23.)/23.;
  float along=mod(colm+row,2.)>.5?f.y:f.x;
  // Rows of planting and the furrow between, gone soft before they shimmer.
  float soft=smoothstep(22.,120.,dist);
  float lines=mix(.5+.5*sin(along*7.4),.5,soft);
  vec3 crop=col;
  float k=farm*smoothstep(1.2,2.6,side+(n2-.5));
  if(h<${share("wheat")}) crop=mix(vec3(.56,.455,.225),vec3(.69,.575,.325),d.x)*(.86+.18*lines);
  else if(h<${share("plough")}){
   crop=mix(vec3(.235,.17,.115),vec3(.375,.285,.20),lines*.7+d.x*.3);
   bump+=vec3(mod(colm+row,2.)>.5?vec2(-s,c):vec2(c,s),0.).xzy*cos(along*7.4)*.5*(1.-soft)*k;
   bare=k;
  }
  else if(h<${share("greens")}){crop=mix(vec3(.265,.215,.14),vec3(.265,.365,.135),.35+.65*lines)*(.8+.4*d.x);bare=k*.4;}
  else if(h<${share("stubble")}) crop=mix(vec3(.50,.43,.265),vec3(.655,.58,.375),lines*.5+d.x*.5);
  else if(h<${share("fallow")}) crop=mix(vec3(.36,.335,.17),vec3(.435,.40,.225),d.x);
  col=mix(col,crop,k);
  // A bank of rougher grass and bramble along the edge.
  col=mix(col,vec3(.185,.235,.10)*(.7+.6*d.x),farm*(1.-smoothstep(.5,1.8,side))*.7);
 }
 // Woodland past where its trees are drawn: crowns as lumps of their own.
 if(m.r>.02){
  vec3 w=natNoised(P.xz*.16),v=natNoised(P.xz*.37+9.);
  float lump=mix(w.x*.6+v.x*.4,d.x,smoothstep(500.,1500.,dist));
  vec3 leaf=mix(vec3(.135,.195,.085),vec3(.10,.15,.09),high)*(.5+1.05*lump);
  float under=smoothstep(140.,420.,dist);
  col=mix(col,mix(vec3(.27,.275,.145)*(.75+.5*d.x),leaf,under),m.r*.9);
  bump+=(vec3(w.y,0.,w.z)*.55+vec3(v.y,0.,v.z)*.35)*m.r*under*(1.-smoothstep(700.,2000.,dist)*.6);
  sward*=1.-m.r;
 }
#ifdef NATURE_SHADE
 // The floor of a wood: dead leaves, moss where it is damp, the green of what
 // grows there past where it stands leaf by leaf, and trails trodden bare.
 float wood=smoothstep(.12,.5,natShut+(n2-.5)*.3+(d.x-.5)*.2);
 if(wood>.004){
  float close=1.-smoothstep(9.,26.,dist),n9=natNoise(P.xz*.23+5.);
  vec3 floor0=mix(vec3(.265,.185,.115),vec3(.415,.30,.175),d.x*.7+n2*.3);
  if(close>0.){
   vec2 lean;vec3 leaves=natLitter(P.xz,lean);
   floor0=mix(floor0,leaves*(.8+.4*n2),close);
   bump=mix(bump,vec3(lean.x,0.,lean.y),close*wood);
  }
  float moss=smoothstep(.56,.72,n9*.72+natNoise(P.xz*1.1)*.28);
  floor0=mix(floor0,mix(vec3(.15,.20,.07),vec3(.275,.34,.12),d.x*.5+natNoise(P.xz*9.)*.5),moss*.85);
  float bed=smoothstep(.4,.62,natNoise(P.xz/15.+vec2(5.,23.)));
  floor0=mix(floor0,vec3(.20,.285,.10)*(.55+.9*d.x),(.25+.6*bed)*smoothstep(natureWoods.z*.55,max(natureWoods.z,1.),dist));
  float trod=1.-smoothstep(.35,1.05,natTrail(P.xz)+(n2-.5)*.5);
  floor0=mix(floor0,mix(vec3(.30,.235,.16),vec3(.40,.325,.225),d.x)*(.85+.3*natNoise(P.xz*7.)),trod*.78);
  col=mix(col,floor0,wood);
  sward*=1.-wood;
  bare=max(bare,wood);
 }
#endif
 // Mud and shingle down by the river.
 float wet=smoothstep(.3,1.,m.b);
 col=mix(col,mix(vec3(.25,.215,.155),vec3(.40,.365,.29),d.x),wet);
 bare=max(bare,wet);
 // Rock, laid down in beds: hard ones stand out and soft ones step back.
 float ask=slope+(d.x-.5)*.13+hollow*-.03;
 float rock=smoothstep(mix(.30,.17,high),mix(.46,.29,high),ask);
 if(rock>.004){
  vec4 r=natDetail3(P*vec3(1.,2.1,1.),dist,.0075);
  float warp=natNoise(P.xz*.011)*26.+natNoise(P.xz*.05)*5.;
  float bed=natNoise(vec2((P.y+warp)*.085,3.7))*.65+natNoise(vec2((P.y+warp)*.31,9.1))*.35;
  vec3 stone=mix(vec3(.285,.27,.255),vec3(.525,.495,.45),clamp(bed*.6+r.x*.62-.12,0.,1.));
  stone=mix(stone,vec3(.46,.40,.33)*(.7+.6*r.x),smoothstep(.55,.8,natNoise(P.xz*.004+P.y*.003+5.))*.5);
  // Dark where water runs down it, and green where moss can hold.
  stone*=1.-.3*smoothstep(.1,.7,hollow);
  stone=mix(stone,col,.35*(1.-high)*r.x);
  col=mix(col,stone,rock);
  vec3 g=r.yzw*vec3(1.,2.1,1.);
  g-=N*dot(g,N);
  bump=mix(bump,g*.5+N*0.,rock);
  sward*=1.-rock;
  bare=max(bare,rock);
 }
 // Loose stone in fans below it.
 float scree=smoothstep(.12,.5,hollow+(d.x-.5)*.5)*smoothstep(.09,.17,slope)*smoothstep(110.,260.,P.y)*(1.-rock);
 col=mix(col,vec3(.44,.42,.385)*(.72+.56*d.x),scree*.85);
 sward*=1.-scree;
 // Snow: from a line that dips on the slopes the sun never sees, lying on
 // ledges and in gullies and shed by the steep faces.
 float line=440.-N.z*95.+(d.x-.5)*110.-hollow*60.;
 float snow=smoothstep(-28.,46.,P.y-line)*(1.-smoothstep(.27,.43,slope+(d.x-.5)*.16));
 col=mix(col,vec3(.90,.925,.96),snow);
 bump*=1.-.75*snow;
 sward*=1.-snow;
 // The road: packed earth and small stones, worn into two ruts, with a
 // ragged trodden verge. way is metres from its middle.
 if(way<7.){
  float rag=(natNoise(P.xz*.55)-.5)*1.5+(natNoise(P.xz*2.1)-.5)*.6*(1.-smoothstep(30.,120.,dist));
  float w=way+rag*smoothstep(1.2,3.,way);
  float near=1.-smoothstep(9.,30.,dist);
  vec3 peb=natNoised(P.xz*15.),grit=natNoised(P.xz*37.);
  float stones=smoothstep(.68,.88,peb.x)*near;
  vec3 dirt=mix(vec3(.375,.315,.235),vec3(.505,.44,.345),d.x*.75+n2*.25);
  dirt*=1.+(grit.x-.5)*.3*near;
  dirt=mix(dirt,vec3(.485,.45,.395)*(.8+.4*grit.x),stones*.55);
  float rut=(1.-smoothstep(.1,.36,abs(way-.82+(n2-.5)*.25)))*(1.-smoothstep(40.,110.,dist));
  dirt*=1.-.26*rut;
  float on=1.-smoothstep(2.1,2.9,w);
  // Grass down the middle where no wheel goes.
  float crown=.5*(1.-smoothstep(.12,.5,way))*smoothstep(.35,.7,n2);
  col=mix(col,mix(col,vec3(.40,.365,.255),.5),1.-smoothstep(3.,5.4,w));
  col=mix(col,dirt,on*(1.-crown));
  bump=mix(bump,vec3(d.y,0.,d.z)*.3+vec3(peb.y,0.,peb.z)*.32*near*smoothstep(.5,.75,peb.x)+vec3(grit.y,0.,grit.z)*.12*near,on);
  sward*=1.-on;
  bare=max(bare,on);
 }
 // Under standing blades the ground is thatch in their shade; where they
 // stop it takes the colour of their tops.
 float under=sward*(1.-bare)*(1.-smoothstep(natureBlow.z*.45,max(natureBlow.z,.01),dist))*step(.5,natureBlow.z);
 col=mix(col,col*vec3(.86,.85,.78)*(.8+.24*natNoise(P.xz*21.)+.16*natNoise(P.xz*47.)),under);
 // Waves of light over the far grass where a gust lays it down.
 float comb=sward*(1.-bare)*smoothstep(18.,55.,dist)*(1.-smoothstep(420.,900.,dist));
 if(comb>.01) col*=1.+(natGust(P.xz)-.42)*.3*comb*natureBlow.z/max(natureBlow.z,1.);
 surfaceAlbedo=pow(max(col,vec3(0.)),vec3(2.2))*mix(1.,form.z,.35+.65*far);
 normalW=normalize(N-bump);
 // The sun: behind a ridge, or a cloud, or neither. Both only count well
 // away from the player, whose own surroundings are lit by the lamps and
 // the shadow map.
 vec3 L=natureSunDir.xyz;
 float up=L.y/max(length(L.xz),.05);
 vec2 hz=texture2D(natureHorizon,uv).xy*2.;
 float edge=mix(hz.y,hz.x,smoothstep(-.15,.15,L.x));
 float ridge=smoothstep(edge-.05,edge+.09,up);
 vec2 cl=(P.xz+L.xz/max(L.y,.18)*700.-natureWind.xy*1.6)*.0016;
 float cloud=smoothstep(.40,.64,natNoise(cl)*.62+natNoise(cl*2.7+4.)*.38);
 natLit=mix(1.,ridge,smoothstep(110.,380.,dist))*mix(1.,mix(1.,.38,cloud),smoothstep(70.,280.,dist)*(1.-.8*natureBlow.w));
}
`;
// The sun's light, and only the sun's, cut down by natLit.
export const landLight: Record<string, string> = {
  "!vec4 diffuse(\\d+)=light\\d+\\.vLightDiffuse;": `$0
#ifdef DIRLIGHT$1
diffuse$1.rgb*=natLit;
#endif
`,
};
