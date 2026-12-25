import * as T from 'three'
import layers from '../Assets/Textures/layers.json' with {type:'json'}
// Shared light and air for reflective windows. World updates these each frame.
export const air={haze:{value:new T.Color(0xc7dfe3)},zenith:{value:new T.Color(0x3f7fc8)},night:{value:0}}
const surfaces=new Set()
let texture,rich=2
// 2: full detail. 1: fewer texture reads, for built-in graphics chips. 0: plain materials.
const labels=()=>[{},{RICH:'',LITE:''},{RICH:''}][rich]
const sharp=new Map()
// Textures seen at a flat angle. Reading them sharply is slow on small chips.
export function grazing(t,most=8){sharp.set(t,most);t.anisotropy=rich===1?2:most;return t}
export function tiered(material){surfaces.add(material);material.defines=labels();return material}
export function richness(on){
 if(on===rich)return
 rich=on;for(const m of surfaces){m.defines=labels();m.needsUpdate=true}
 for(const [t,most] of sharp){const n=rich===1?2:most;if(t.anisotropy!==n){t.anisotropy=n;if(t.image)t.needsUpdate=true}}
}
// Red: fine grain. Green: broad patches. Blue: brick courses. Alpha: paving slabs.
function detail(){
 if(texture)return texture
 const n=512,data=new Uint8Array(n*n*4)
 const lattice=(size,seed)=>{
  const v=new Float32Array(size*size)
  let s=seed;for(let i=0;i<v.length;i++)v[i]=(s=s*16807%2147483647)/2147483647
  return (x,y)=>{
   x*=size/n;y*=size/n
   const i=Math.floor(x),j=Math.floor(y);let a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b)
   const q=(u,w)=>v[(u%size)+(w%size)*size]
   return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b
  }
 }
 const layers=list=>list.map(([k,s,w])=>[lattice(k,s),w]),tone=lattice(128,88)
 const fine=layers([[256,3,.42],[128,9,.33],[64,27,.25]]),broad=layers([[4,5,.4],[9,14,.3],[21,33,.2],[48,71,.1]])
 const mix=(list,x,y)=>list.reduce((t,[f,w])=>t+f(x,y)*w,0)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const row=y>>4,u=(x+row%2*16)%n,mortar=y%16<2||u%32<2
  const brick=mortar?.42:.78+.22*tone(((u>>5)*37+row*11)*4%n,row*52%n)
  const slab=x%128<3||y%128<3?.55:.88+.12*tone((x>>7)*92%n,(y>>7)*56%n)
  data.set([mix(fine,x,y)*255,mix(broad,x,y)*255,brick*255,slab*255],(x+y*n)*4)
 }
 texture=new T.DataTexture(data,n,n)
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter
 texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;grazing(texture);texture.needsUpdate=true
 return texture
}
// Photographs of real materials, twelve layers in one texture. The second one holds
// slopes and roughness. Colours stay with the game: a photo adds grain, joints and stains.
const N=512,names=layers.map(v=>v[0]),L=Object.fromEntries(names.map((n,i)=>[n,i]))
let photos
function album(){
 if(photos)return photos
 photos=[0,1].map(slope=>{
  const data=new Uint8Array(N*N*4*names.length).fill(slope?128:190)
  const t=new T.DataArrayTexture(data,N,N,names.length)
  if(!slope)t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true
  t.needsUpdate=true;return grazing(t)
 })
 return photos
}
export const photoAlbum=()=>({value:album()[0]}),barkLayer=L.bark
export async function develop(){
 const c=document.createElement('canvas');c.width=c.height=N
 const g=c.getContext('2d',{willReadFrequently:true})
 const read=names.flatMap((name,i)=>['',"-n"].map(async(end,k)=>{
  const el=document.getElementById('photo-'+name+end);if(!el)return
  const im=new Image();im.src=el.innerHTML.trim();el.remove();await im.decode()
  g.drawImage(im,0,0,N,N);album()[k].image.data.set(g.getImageData(0,0,N,N).data,i*N*N*4)
 }))
 await Promise.all(read);for(const t of album())t.needsUpdate=true
}
const vec=v=>'vec3('+v.map(n=>n.toFixed(4)).join()+')'
const shared=`
uniform sampler2DArray photos,slopes;
const vec3 MEAN[${names.length}]=vec3[](${layers.map(v=>vec(v[2])).join()});
const float WIDE[${names.length}]=float[](${layers.map(v=>v[1].toFixed(2)).join()});
float light(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 shot(int i,vec2 p){return texture(photos,vec3(p.x/WIDE[i],-p.y/WIDE[i],float(i))).rgb;}
vec3 slope(int i,vec2 p){return texture(slopes,vec3(p.x/WIDE[i],-p.y/WIDE[i],float(i))).rgb*vec3(2.,2.,1.)-vec3(1.004,1.004,0.);}
// The game's colour with the grain of a photo, or more of the photo's own colour.
vec3 dress(vec3 hue,int i,vec3 t,float own){float m=light(MEAN[i]);return mix(hue*light(t)/m,t*light(hue)/m,own);}
float chance(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
`
const looks={
 ground:`
 vec4 a=TEX(vWorld.xz*.021);vec3 face=normalize(vFace),hue=diffuseColor.rgb;
 hue=mix(vec3(light(hue)),hue,.82)*mix(.76,1.26,a.g);
 float dry=smoothstep(.02,.3,(hue.r-hue.g)/max(hue.r,.01)),steep=1.-face.y;
 vec2 q=abs(face.x)>abs(face.z)?vWorld.zy:vWorld.xy;
 float bare=smoothstep(.2,.42,steep+(a.g-.5)*.12)*.9;
 #ifdef LITE
 int i=bare>.5?${L.rock}:dry>.5?${L.gravel}:${L.grass};
 hue=dress(bare>.5?cliff*mix(.8,1.5,a.r):hue,i,shot(i,bare>.5?q*.4:vWorld.xz),.35);
 #else
 vec2 far=mat2(.8,.6,-.6,.8)*vWorld.xz*.19;
 vec3 turf=mix(shot(${L.grass},vWorld.xz),shot(${L.grass},far),.45),dirt=mix(shot(${L.gravel},vWorld.xz),shot(${L.gravel},far),.4);
 float worn=clamp(dry+smoothstep(.62,.8,TEX(vWorld.xz*.0067).g+(a.r-.5)*.3)*.55,0.,1.);
 vec3 flat_=mix(dress(hue,${L.grass},turf,.42),dress(mix(hue,hue*vec3(1.16,.95,.7),1.-dry),${L.gravel},dirt,.35),worn);
 vec3 n=mix(slope(${L.grass},vWorld.xz),slope(${L.gravel},vWorld.xz),worn)*(1.-bare);
 bump=vec3(n.x,0.,n.y)*.75;
 if(bare>.01){
  vec3 t=mix(shot(${L.rock},q*.42),shot(${L.rock},q.yx*.11),.5),m=slope(${L.rock},q*.42)*bare;
  flat_=mix(flat_,dress(cliff*mix(.75,1.45,a.r),${L.rock},t,.3),bare);
  bump+=(abs(face.x)>abs(face.z)?vec3(0.,m.y,m.x):vec3(m.xy,0.))*1.1;
 }
 #ifdef FOREST
 {float under=smoothstep(.44,.6,TEX(vWorld.xz*.0125+.37).g+(a.r-.5)*.25)*(1.-worn)*(1.-bare);
 if(under>.01){vec3 t=mix(shot(${L.litter},vWorld.xz),shot(${L.litter},far*1.3),.35);flat_=mix(flat_,dress(hue*vec3(1.15,.86,.62),${L.litter},t,.6),under*.85);}}
 #endif
 hue=flat_;
 #endif
 diffuseColor.rgb=hue;`,
 // vRoad: metres from the middle, metres along, half the width. Town streets have a positive width.
 road:`
 vec4 a=TEX(vWorld.xz*.027);vec3 hue=diffuse;
 #ifdef USE_COLOR
 hue*=vColor.rgb;
 #endif
 float half_=abs(vRoad.z),off=abs(vRoad.x);bool lane=half_>1.;
 vec3 t=shot(${L.asphalt},vWorld.xz);float smoothed=0.;
 #ifndef LITE
 vec2 far=mat2(.8,.6,-.6,.8)*vWorld.xz*.37;
 t=mix(t,shot(${L.asphalt},far),.45);
 float broken=smoothstep(.55,.7,a.g*.8+a.r*.2);
 t=mix(t,shot(${L.cracked},vWorld.xz)*2.55,broken*.85);
 #endif
 hue=dress(hue,${L.asphalt},t,.35)*mix(.8,1.2,a.g);
 #ifndef LITE
 {float pale=TEX(vWorld.xz*.11).g*.6+TEX(vWorld.xz*.43).r*.4;
 hue=mix(hue,hue*vec3(1.62,1.5,1.3),smoothstep(.5,.6,pale)*broken*.6);
 hue*=mix(1.,.86+.3*TEX(vWorld.xz*2.3).r,.6);if(vRoad.z>0.)hue*=.86;}
 #endif
 if(lane){
  float at=off-half_*.5;
  float wheel=exp(-pow((abs(at)-.8)/.36,2.)),oil=exp(-pow(at/.3,2.))*(.4+a.r);
  float dust=smoothstep(half_-1.3,half_,off);
  hue*=1.-.17*wheel-.13*oil;smoothed=wheel;
  hue=mix(hue,hue*vec3(1.3,1.2,1.04),dust*mix(.35,1.,a.r));
  // Repaired squares with a sealed edge.
  vec2 cell=vec2(vRoad.y/9.,vRoad.x<0.?1.:3.);vec2 id=floor(cell);float c=chance(id+floor(half_*7.));
  if(c>.8){
   vec2 p=abs(vec2(fract(cell.x)-.5,(off-half_*(.35+.3*fract(c*37.)))/(half_*.62)))-vec2(.12+.3*fract(c*91.),.3+.14*fract(c*53.));
   float in_=max(p.x*9.,p.y*half_*.62),w=max(.02,fwidth(vRoad.x)*1.2);
   if(abs(cell.x-floor(cell.x)-.5)<.49)hue*=mix(1.,mix(.72,.82,a.r),1.-smoothstep(-w,w,in_))*(1.-.45*(1.-smoothstep(.02,.05+w,abs(in_))));
  }
  // Manhole covers in town.
  if(vRoad.z>0.){
   float k=floor(vRoad.y/31.),h=chance(vec2(k,half_));
   if(h>.45){
    vec2 p=vec2(vRoad.y-(k+.5)*31.,vRoad.x-(h>.72?1.:-1.)*half_*.5);float r=length(p),w=max(.01,fwidth(vRoad.x));
    float lid=1.-smoothstep(.37-w,.37+w,r),ring=1.-smoothstep(.02,.03+w,abs(r-.38));
    vec2 tread=step(.5,fract(p*9.));
    hue=mix(hue,vec3(.055,.052,.05)*(.75+.5*abs(tread.x-tread.y)),lid);hue*=1.-.6*ring;smoothed=max(smoothed,lid);
   }
  }
 }
 #ifndef LITE
 vec3 n=mix(slope(${L.asphalt},vWorld.xz),slope(${L.cracked},vWorld.xz),broken*.85);
 bump=vec3(n.x,0.,n.y)*mix(.95,.5,smoothed);
 #endif
 gloss=.1+.16*smoothed+.05*a.r;diffuseColor.rgb=hue;`,
 // Road paint wears off where the stones stand out.
 paint:`
 vec4 a=TEX(vWorld.xz*.12);vec3 t=shot(${L.asphalt},vWorld.xz*1.7);
 float left=smoothstep(.2,.5,light(t)/light(MEAN[${L.asphalt}])*.62+(a.g-.5)*1.15);
 diffuseColor.rgb=mix(vec3(.085,.082,.08),diffuseColor.rgb*mix(.7,1.,a.r),.22+.78*left);gloss=.12;`,
 paving:`
 vec4 a=TEX(vWorld.xz*.045);vec3 t=shot(${L.paving},vWorld.xz);
 diffuseColor.rgb=dress(diffuse*mix(.74,1.14,a.g)*mix(.86,1.06,a.r),${L.paving},t,.4);
 #ifndef LITE
 vec3 n=slope(${L.paving},vWorld.xz);bump=vec3(n.x,0.,n.y)*.9;
 #endif`,
 kerb:`
 vec4 a=TEX(vWorld.xz*.11);vec3 t=shot(${L.concrete},vec2(vWorld.x+vWorld.z,vWorld.y));
 diffuseColor.rgb=dress(diffuse*mix(.62,1.12,a.g),${L.concrete},t,.2);`,
 gravel:`
 vec3 t=shot(${L.gravel},vWorld.xz);vec4 a=TEX(vWorld.xz*.05);
 diffuseColor.rgb=dress(diffuse*mix(.62,1.05,a.g),${L.gravel},t,.4);
 #ifndef LITE
 vec3 n=slope(${L.gravel},vWorld.xz);bump=vec3(n.x,0.,n.y);
 #endif`,
 stone:`vec3 k=abs(normalize(vFace));vec2 q=k.y>.6?vWorld.xz:k.x>k.z?vWorld.zy:vWorld.xy;
 vec4 a=TEX(q*.05);vec3 t=shot(${L.rock},q*.55);
 #ifndef LITE
 t=mix(t,shot(${L.rock},q.yx*.17),.4);
 vec3 n=slope(${L.rock},q*.55);bump=k.y>.6?vec3(n.x,0.,n.y):k.x>k.z?vec3(0.,n.y,n.x):vec3(n.xy,0.);
 #endif
 vec3 hue=dress(mix(vec3(light(diffuseColor.rgb)),diffuseColor.rgb,.8)*mix(.7,1.3,a.g),${L.rock},t,.3);
 diffuseColor.rgb=mix(hue,moss*mix(.6,1.25,a.r)*light(t)/light(MEAN[${L.rock}]),smoothstep(.55,.95,normalize(vFace).y+(a.g-.5)*.8)*mossy*.85);`,
 wall:`vec3 k=abs(vSide);vec2 q=k.x>.6?vPart.zy:k.y>.6?vPart.xz:vPart.xy;
 vec4 a=TEX(q*.047+vSeed.xz*.013),b=TEX(q*.23);
 vec3 hue=diffuseColor.rgb;bool pane=hue.r<.06&&hue.b>hue.r*4.&&hue.b>hue.g*1.3&&hue.b<.23;
 if(!pane){
  float seed=chance(floor(vSeed.xz+.5)),warm=(hue.r-hue.b)/max(hue.r,.01);bool plant=hue.g>hue.r*1.12&&hue.g>hue.b*1.12,roof=k.y>.6;
  int i=${L.plaster};float own=.12;
  if(roof){if(vLarge>.5&&warm<.5){i=${L.paving};own=.35;}else i=${L.concrete};}
  else if(plant)own=0.;
  else if(built>.5){
   if(warm>.72&&hue.g<hue.r*.56){i=${L.brick};own=.62;}
   else if(warm>.36){if(seed>.72){i=${L.sandstone};own=.4;}else if(seed>.46){i=${L.blocks};own=.35;}else if(seed<.09){i=${L.weathered};own=.2;}}
   else if(seed>.5){i=${L.concrete};own=.2;}
   hue=mix(vec3(light(hue)),hue,.72);
   if(!roof&&!plant&&fract(seed*7.3)>.7&&light(hue)>.1){
    float strip=mod(floor((k.x>.6?q.x+5.:q.x+6.)/3.)+floor(seed*9.),4.);
    if(strip<1.){hue=vec3(.62,.6,.56);i=${L.plaster};}else if(strip<2.)hue*=.55;
   }
  }else if(vLarge>.5){if(warm<.45){i=${L.concrete};}hue=mix(vec3(light(hue)),hue,.84);}
  vec2 p=q+(built>.5?vec2(seed*17.,0.):vSeed.xz);
  // Floors of one building share a seamless wall.
  if(built>.5&&!roof)p.y+=vSeed.y;
  vec3 t=shot(i,p);
  if(i==${L.weathered})t=mix(t,MEAN[i],.5);
  hue=dress(hue,i,min(t,MEAN[i]*3.2),own)*mix(.84,1.14,a.g);
  #ifndef LITE
  if(!roof){
   // Rain leaves dark streaks below ledges.
   float streak=TEX(vec2(p.x*.11,p.y*.009)).g*.6+TEX(vec2(p.x*.05,p.y*.031)).g*.4;
   hue*=mix(vec3(.74,.72,.69),vec3(1.04),smoothstep(.3,.56,streak));
   vec3 n=slope(i,p),up=vec3(0.,1.,0.),along=cross(up,normalize(vFace))*(k.x>.6?-sign(vSide.x):sign(vSide.z));
   bump=(along*n.x+up*n.y)*(plant?0.:.95);
  }
  #endif
  diffuseColor.rgb=hue;
 }`
}
export function surface(material,kind,{cliff=0x57564e,moss=0x4f6a2b,mossy=0,built=0,course='',forest=false}={}){
 tiered(material)
 const before=material.onBeforeCompile
 material.onBeforeCompile=function(shader,renderer){
  before?.call(this,shader,renderer)
  if(!rich)return
  Object.assign(shader.uniforms,{detail:{value:detail()},airHaze:air.haze,airZenith:air.zenith,airNight:air.night,cliff:{value:new T.Color(cliff)},moss:{value:new T.Color(moss)},mossy:{value:mossy},built:{value:built},photos:{value:album()[0]},slopes:{value:album()[1]}})
  const head=(forest?'#define FOREST\n':'')+'varying vec3 vWorld,vFace,vPart,vSide;flat varying vec3 vSeed;flat varying float vLarge;\n'+(kind==='road'?'varying vec3 vRoad;\n':'')
  shader.vertexShader=(kind==='road'&&!course?'attribute vec3 aRoad;\n':'')+head+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 placed=vec4(position,1.);vec3 facing=normal;vPart=position;vSide=normal;vSeed=vec3(0.);vLarge=0.;
  #ifdef USE_INSTANCING
   vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   placed=instanceMatrix*placed;facing=mat3(instanceMatrix)*(normal/(size*size));
   vPart=position*size;vSeed=instanceMatrix[3].xyz;vLarge=step(3.,max(size.x,size.z))*step(.1,min(size.x,size.z));
  #endif
  vWorld=(modelMatrix*placed).xyz;vFace=mat3(modelMatrix)*facing;${kind==='road'?'vRoad='+(course||'aRoad')+';':''}`)
  shader.fragmentShader=head+'uniform sampler2D detail;\n#define TEX(p) texture2D(detail,p)\nuniform vec3 airHaze,airZenith,cliff,moss;uniform float airNight,mossy,built;\n'+shared+shader.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\nvec3 bump=vec3(0.);float gloss=0.;\n'+looks[kind])
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n#ifndef LITE\nnormal=normalize(normal+(viewMatrix*vec4(bump,0.)).xyz);\n#endif')
  // Low sun glints off the road, and a road seen at a flat angle picks up the sky.
  if(kind==='road'||kind==='paint')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
  #if NUM_DIR_LIGHTS > 0
  {
   vec3 eye=normalize(vViewPosition);float facing=max(dot(normal,eye),0.);
   float glint=pow(max(dot(normal,normalize(directionalLights[0].direction+eye)),0.),26.)*gloss*5.;
   outgoingLight+=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.03))*glint*.32;
   outgoingLight=mix(outgoingLight,airHaze*.8,pow(1.-facing,5.)*.2*(1.-airNight));
  }
  #endif
  #include <opaque_fragment>`)
  // Windows mirror the sky. After dark, some rooms switch their lights on.
  if(kind==='wall')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`if(pane){
   vec3 eye=normalize(vWorld-cameraPosition),n=normalize(vFace),r=reflect(eye,n);
   float rim=pow(1.-abs(dot(eye,n)),3.);
   vec3 sky=mix(airHaze*.8,airZenith,clamp(r.y*1.7+.12,0.,1.))*(.72+.56*a.g);
   sky=mix(airHaze*.33,sky,smoothstep(-.06,.09,r.y+(a.g-.5)*.12));
   vec2 up=r.xz/max(.25,r.y+.35);float cloud=smoothstep(.45,.72,TEX(up*.09+.3).g*.65+TEX(up*.31).r*.35)*step(0.,r.y+.1);
   sky=mix(sky,vec3(.95,.96,.98)*light(airHaze)*1.25,cloud*.62*(1.-airNight));
   outgoingLight=mix(outgoingLight*.55,sky,.34+.58*rim);
   vec2 room=vLarge>.5?vec2(floor(q.x/2.31),0.):vec2(floor(q.x/(k.z>.6?3.5:2.75)+.5),floor(q.y/3.2));
   vec3 spot=mod(floor(vSeed+.5),61.);float id=fract(sin(dot(vec4(room,spot.xz+spot.y*3.),vec4(1.299,7.823,3.772,.917))+floor(k.x+.5)*3.)*4375.85);
   float blind=smoothstep(.1,.5,fract(id*29.)-fract(q.y/3.2)*.5);
   float across=vLarge>.5?fract(q.x/2.31):fract(q.x/(k.z>.6?3.5:2.75)+.5),mid=abs(across-.5),drape=smoothstep(.13,.2,mid)*step(.34,id)*step(id,.8)*.75+step(.8,id)*step(.45,fract(q.y/3.2))*.8;
   vec3 cloth=mix(vec3(.62,.57,.48),vec3(.5,.52,.54),fract(id*13.))*(.82+.18*sin(across*170.));
   outgoingLight=mix(outgoingLight,cloth*light(airHaze)*.62,drape*(1.-rim)*.6*(1.-airNight));
   vec3 warm=mix(vec3(1.,.55,.2),vec3(1.,.83,.55),fract(id*17.));
   outgoingLight+=warm*step(.52,id)*airNight*(.3+.55*fract(id*41.))*(.55+.45*blind)*(.7+.5*b.r);
  }
  #include <opaque_fragment>`)
 }
 material.customProgramCacheKey=()=>'surface-'+kind+course+forest+rich
 return material
}
