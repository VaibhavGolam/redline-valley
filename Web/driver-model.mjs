import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import data from '../Assets/Blender/human.mesh.json' with {type:'json'}
import {barber,hairline} from './hair.mjs'
import {figure,bones} from './figure.mjs'
import {thin} from './lod.mjs'

const {PI,sin,cos,abs,max,min,exp,hypot}=Math
const bell=(v,c,s)=>exp(-(((v-c)/s)**2)),ramp=(a,b,v)=>{const t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
// Fine cloth, leather and skin grain in the figure's own millimetres, so it moves with the body.
const noise=`varying vec3 vRest;
float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 lean(vec3 n,float h,float k){vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r=cross(b,n),s=cross(n,a);float d=dot(a,r);vec3 g=sign(d)*(dFdx(h)*r+dFdy(h)*s);return normalize(abs(d)*n-k*g);}`
const grain={
 cloth:['float w=sin(vRest.x*2.1+vRest.z*1.3)*sin(vRest.y*2.1),h=.5*w*fine+nn(vRest*.12)*1.6;','diffuseColor.rgb*=.9+.2*nn(vRest*.05)+.07*w*fine;'],
 knit:['float w=sin((vRest.x+vRest.z)*1.15),h=w*1.1*fine;','diffuseColor.rgb*=.9+.18*w*fine;'],
 denim:['float w=sin((vRest.x+vRest.z+vRest.y)*2.6),h=.45*w*fine+nn(vRest*.1)*1.8;','{float f=nn(vRest*vec3(.03,.012,.03));diffuseColor.rgb=mix(diffuseColor.rgb*(.84+.2*w*fine),diffuseColor.rgb*1.5+.03,.42*smoothstep(.45,.85,f));}'],
 leather:['float h=nn(vRest*.42)*.25*fine+nn(vRest*.09)*.7;','diffuseColor.rgb*=.86+.28*nn(vRest*.09);'],
 skin:['float h=(nn(vRest*1.5)*.34+nn(vRest*.7)*.22)*fine;','{float m=nn(vRest*.11);diffuseColor.rgb*=mix(vec3(.93,.9,.89),vec3(1.05,1.02,1.),m);diffuseColor.rgb*=.96+.08*nn(vRest*.9)*fine;}'],
 hair:['float h=0.;','diffuseColor.rgb*=.72+.56*nn(vRest*vec3(1.6,.12,1.6));'],
 scalp:['float h=nn(vRest*1.9)*.5*fine;','diffuseColor.rgb=mix(diffuseColor.rgb*.8,diffuseColor.rgb*2.1+.012,mix(.4,smoothstep(.35,.8,nn(vRest*2.3)),fine));'],
 eye:['float h=0.;',`{vec3 q=vRest-vec3(sign(vRest.x)*34.5,eyeY,127.9);float r=length(q.xy),a=atan(q.y,q.x),f=nn(vec3(cos(a)*7.,sin(a)*7.,r*.5));
  vec3 white=mix(vec3(.86,.83,.79),vec3(.78,.5,.45),smoothstep(6.,12.,r)*.55);vec3 ring=diffuseColor.rgb*(.55+1.15*f)*mix(1.5,.62,smoothstep(2.4,6.,r));
  diffuseColor.rgb=q.z<0.?white:mix(mix(vec3(.008),ring,smoothstep(2.1,2.6,r)),white,smoothstep(5.7,6.4,r));diffuseColor.rgb*=mix(.62,1.,smoothstep(6.5,-1.,q.y));}`]
}
const [,EYE]=[0,1652.4]
export function mat(color,kind,roughness=.68,metalness=0,more={}){
 const m=new T.MeshStandardMaterial({color,roughness,metalness,...more})
 if(!kind)return m
 m.onBeforeCompile=shader=>{
  const [height,tint]=grain[kind]
  shader.vertexShader='varying vec3 vRest;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=position;')
  shader.fragmentShader=shader.fragmentShader.replace('void main() {',noise+'\n#define eyeY '+EYE.toFixed(1)+'\nvoid main() {')
   .replace('#include <color_fragment>','#include <color_fragment>\nfloat fine=1.-smoothstep(.35,1.3,length(fwidth(vRest)));\n'+(height.match(/float w=[^,;]*(?:\([^)]*\)[^,;]*)*/)?.[0]||'float w=0.')+';\n'+tint)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{'+height+'normal=lean(normal,h*unit,1.);}')
   .replace('#include <opaque_fragment>',kind==='skin'?`{float nv=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);outgoingLight+=reflectedLight.directDiffuse*vec3(.2,.045,.02)+diffuseColor.rgb*vec3(.3,.08,.04)*nv*nv*dot(reflectedLight.indirectDiffuse,vec3(.5));}
#include <opaque_fragment>`:'#include <opaque_fragment>')
  // View space may be metres (a car) or millimetres (the studio).
  shader.fragmentShader=shader.fragmentShader.replace('void main() {','void main() {\nfloat unit=length(fwidth(vViewPosition))/max(1e-6,length(fwidth(vRest)));')
 }
 m.customProgramCacheKey=()=>'figure-'+kind
 return m
}
const arm=mat(0xda2035,'cloth'),coat=mat(0xda2035,'cloth'),skin=mat(0xbe7855,'skin',.52,0,{vertexColors:true}),denim=mat(0x324460,'denim',.86),shoe=mat(0xf9f2e3,'leather',.55),glove=mat(0x252731,'leather',.58)
export const outfit={coat,arm,skin,trousers:denim,shoe,glove,open:false,version:0,parts:[]}
export const palette={
 skin:[0xb97a5a,0x6e4433,0xcf9873,0x96603f,0xdcb397,0x4b2c22,0xd6a081],
 eyes:[0x603821,0x9c6b27,0x427362,0x4e768d,0x322022],
 hairTint:[0x17130f,0x3b2416,0x6b321c,0xa9804a,0x8f9096,0x1f2a4d,0x5e2438],
 jacket:[0xa8182c,0x182034,0x24508c,0xd8ccb8,0x24685c,0x662d49,0xc56a1a,0x32363c],
 accent:[0xefe2c4,0xd63a3a,0xd99a28,0x4ab8a6,0x2674cc,0xb9cf3f,0x1c202d],
 gloves:[0x1b202c,0xa82128,0x7a4a2c,0xddd6c8,0x315d94],
 trousers:[0x2c3b54,0x4c5236,0x191c29,0x94805e,0x62788f,0x56323f],
 shoes:[0xe9e6db,0x252632,0x573826,0xa81f2c,0x94683c,0x26437e]
}
// The driver behind glass: one light shape in a single material.
const behindGlass=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,side:T.DoubleSide}),lights=new Map()
outfit.light=(show,plain)=>{
 const key=show.join()+JSON.stringify(plain);let q=lights.get(key)
 if(q?.version!==outfit.version){
  q?.geometry.dispose()
  const tone=new T.Color(),list=outfit.parts.filter(p=>show.includes(p.kind)&&!p.material.transparent).map(p=>{
   const g=p.geometry.clone(),n=g.attributes.position.count,had=g.attributes.color,to=new Float32Array(n*3),P=g.attributes.position
   tone.copy(p.material.color);for(const [k,v] of Object.entries(plain||{}))if(outfit[k]===p.material)tone.set(v)
   for(let i=0;i<n;i++){
    let {r,g:G,b}=tone
    if(p.eye){const e=hypot(abs(P.getX(i))-34.5,P.getY(i)-EYE);if(P.getZ(i)<128||e>6.6)r=G=b=.72;else if(e<3.4)r=G=b=.02}
    to[i*3]=r*(had?had.getX(i):1);to[i*3+1]=G*(had?had.getY(i):1);to[i*3+2]=b*(had?had.getZ(i):1)
   }
   g.setAttribute('color',new T.BufferAttribute(to,3));return g
  })
  const all=mergeGeometries(list);list.forEach(g=>g.dispose())
  q={version:outfit.version,geometry:thin(all,.3,.003),material:behindGlass};lights.set(key,q)
 }
 return q
}
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
export const HEAD=[0,1657,58]
export function makeDriver(){
 // The source parts stand in one group and are baked into jointed meshes when the look changes.
 const rig=new T.Group(),scene=new T.Scene()
 const group=(p,bone)=>{const g=new T.Group();p.add(g);if(bone)g.userData.bone=bone;return g}
 const head=group(rig,'head');head.position.set(...HEAD)
 const black=mat(0x111420,'knit',.85),iris=mat(0x663d22,'eye',.12),hair=mat(0x211b23,'hair',.5,0,{vertexColors:true,side:T.DoubleSide})
 const scalp=mat(0x211b23,'scalp',.95,0,{vertexColors:true})
 const lining=mat(0x181d29,'knit',.85),silver=mat(0xb4c4d9,null,.27,.64),gold=mat(0xdeac62,null,.27,.5),stripe=mat(0xffedc3,'cloth'),sole=mat(0x2a2a33,null,.9),dark=mat(0x120d0c,null,.6),shell=mat(0x14161c,null,.35)
 const M={skin,coat,hem:black,trim:lining,stripe,denim,sole,shoe,boot:shoe,bare:skin,glove,arm,hair}
 const sphere=new T.SphereGeometry(1,24,16)
 function mesh(p,geo,m,x=0,y=0,z=0){const o=new T.Mesh(geo,m);p.add(o);o.position.set(x,y,z);return o}
 function oval(p,m,x,y,z,w,h,d){const o=mesh(p,sphere,m,x,y,z);o.scale.set(w,h,d);return o}
 const box=(p,m,x,y,z,w,h,d,r=2)=>mesh(p,new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z)
 const seam=(p,m,r,...points)=>mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),Math.max(10,points.length*2),r,7),m)
 const parts={}
 for(const [name,[slot,xyz,index,weights]] of Object.entries(data.parts)){
  const g=new T.BufferGeometry(),p=Float32Array.from(new Int16Array(bytes(xyz)),v=>v*.1),n=p.length/3
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(index)),1))
  const w=new Uint8Array(bytes(weights)),si=new Uint16Array(n*4),sw=new Float32Array(n*4)
  for(let i=0;i<n;i++){si[i*4]=w[i*3];si[i*4+1]=w[i*3+1];sw[i*4+1]=w[i*3+2]/255;sw[i*4]=1-sw[i*4+1]}
  g.setAttribute('skinIndex',new T.BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4))
  if(name==='head')g.translate(-HEAD[0],-HEAD[1],-HEAD[2])
  g.computeVertexNormals()
  parts[name]=mesh(name==='head'?head:rig,g,M[slot])
 }
 // A second hand, mirrored, for the left side of the wheel.
 {const g=parts.grip.geometry.clone().scale(-1,1,1),i=g.index.array;for(let k=0;k<i.length;k+=3)[i[k],i[k+1]]=[i[k+1],i[k]];g.computeVertexNormals();parts.gripL=mesh(rig,g,glove);parts.gripR=parts.grip;delete parts.grip}
 for(const s of ['L','R']){parts['grip'+s].userData.bone='grip'+s;parts['grip'+s].userData.hand='grip';parts['hand'+s].userData.hand='open'}
 const face0=parts.head.geometry,rest=face0.attributes.position.array.slice()
 function surface(model,axis=[0,0,-1]){
  const d=new T.Vector3(...axis),ray=new T.Raycaster(new T.Vector3(),d)
  return (x,y)=>{if(axis[2])ray.ray.origin.set(x,y,500);else if(axis[0])ray.ray.origin.set(500,x,y);else ray.ray.origin.set(x,500,y)
   model.updateWorldMatrix(true,false);const p=ray.intersectObject(model,false)[0]?.point;return p?axis[2]?p.z-(model===parts.head?HEAD[2]:0):axis[0]?p.x:p.y:null}
 }
 {const ray=surface(parts.head);var face=(x,y)=>ray(x,y+HEAD[1])??80}
 {const a=surface(parts.jacket),b=surface(parts.waist);var chest=(x,y)=>a(x,y)??b(x,y)??120}
 // Shading painted on the skin: lips, cheeks, lids, ears and the shadow of a beard.
 const tint=new Float32Array(rest.length)
 face0.setAttribute('color',new T.BufferAttribute(tint,3))
 function paintSkin(beard){
  for(let i=0;i<rest.length/3;i++){
   const x=abs(rest[i*3]),y=rest[i*3+1],z=rest[i*3+2];let r=1,g=1,b=1
   const mul=(k,R,G,B)=>{r*=1+(R-1)*k;g*=1+(G-1)*k;b*=1+(B-1)*k}
   if(z>10){
    const u=x/31,up=-70.5-8*u**1.6+(x<5?-1.2:0),low=-92+10.5*u*u
    mul(ramp(1.6,-.8,max(y-up,low-y))*(u<1.02?1:0),.93,.62,.62)
    mul(bell(x,43,19)*bell(y,-40,19),1.05,.86,.84);mul(bell(x,0,15)*bell(y,-38,13),1.04,.87,.85)
    mul(exp(-(((x-34)/19)**2)-(((y+5)/12)**2)),.84,.74,.74)
    mul(bell(x,31,6)*bell(y,-80,4),.86,.8,.8)
   }
   if(x>80&&y>-60&&y<20)mul(1,1.03,.82,.79)
   const jaw=ramp(-52,-66,y)*ramp(-20,8,z+x*.1)*ramp(-150,-128,y+.0)*(u=>u)(1),lipzone=1-bell(x,0,26)*bell(y,-81,10)
   mul(jaw*lipzone*.55,.9,.93,.97)
   if(beard)mul(growth[beard](rest[i*3],y,z)>0?.8:0,.45,.42,.42)
   tint[i*3]=r;tint[i*3+1]=g;tint[i*3+2]=b
  }
  face0.attributes.color.needsUpdate=true
 }
 const tache=(x,y,z)=>min(33-abs(x),y+71+.18*abs(x),-52-y-.0*x,z-30)
 const lips=(x,y)=>1-hypot(abs(x)/35,(y+81)/13.5)
 const jaw=(x,y,z,a,b)=>min(a+b*abs(x)**2-y,z+18-.1*y,y+136,-lips(x,y)*30)
 const growth=[null,tache,(x,y,z)=>max(tache(x,y,z),jaw(x,y,z,-88,.0062)),(x,y,z)=>min(-88-y,27-abs(x),z-20,y+133,-lips(x,y)*30),(x,y,z)=>max(tache(x,y,z),jaw(x,y,z,-82,.0088),min(12-y,z+18,abs(x)-70,30-z,y+90))]
 const cut=barber(face0)
 const made=[],styles=Array.from({length:7},()=>group(head)),hats=Array.from({length:3},()=>group(head)),frames=Array.from({length:5},()=>group(head)),beards=Array.from({length:5},()=>group(head)),brows=[]
 function hairstyle(i){
  if(made[i])return
  made[i]=true;for(const [k,g] of cut.style(i).entries())if(g)mesh(styles[i],g,k?hair:scalp)
  if(i===2)mesh(styles[2],new T.TorusGeometry(25,5,8,30),stripe,0,112,-54).rotation.x=PI/2-.25
  if(i===6)mesh(styles[6],new T.TorusGeometry(13,5,8,26),stripe,0,57,-115)
 }
 function beard(i){
  if(!i||beards[i].children.length)return
  const g=growth[i],flow=q=>[q.x*.006*(q.y>-72?3:1),-1,.25]
  mesh(beards[i],cut.fuzz((x,y,z)=>g(x,y,z)>0,{length:[0,8,7,12,12][i],width:[0,1.5,1.4,1.7,2.1][i],lift:[0,.4,.3,.6,.42][i],limit:[0,330,1500,420,2100][i],flow}),hair)
 }
 // Eyes, lashes, brows and glasses.
 for(const s of [-1,1]){
  oval(head,iris,s*34.5,EYE-HEAD[1],127.9-HEAD[2],12.5,12.5,12.5)
  const x0=s*34.5,ey=EYE-HEAD[1],zz=(u,v)=>69.9+Math.sqrt(max(1,13.2**2-u*u-v*v))
  seam(head,dark,.62,...[-14.5,-10,-4,3,9,14.5].map(u=>{const v=4.7-u*u*.021+u*s*.05;return [x0+u,ey+v,max(zz(u,v),face(x0+u,ey+v+.8))+.25]}))
  const b=group(head);mesh(b,cut.brow(s),hair);brows.push(b)
 }
 const smoke=mat(0x152337,null,.14,.42),amber=mat(0xae5626,null,.24,.34)
 const lens=new T.MeshStandardMaterial({color:0xaccbdb,transparent:true,opacity:.14,roughness:.1,depthWrite:false})
 for(let k=1;k<5;k++){
  const g=frames[k],rim=[null,shell,silver,gold,shell][k];g.scale.set(.79,.76,.775);g.position.set(0,-1,3)
  for(const s of [-1,1]){
   const unit=group(g);unit.position.set(44*s,-5,121);unit.rotation.y=.2*s
   if(k===2||k===3){mesh(unit,new T.TorusGeometry(31,2,8,44),rim).scale.y=.92;oval(unit,k===2?lens:amber,0,0,0,31,28,2)}
   else for(const [m,z,e,d] of [[rim,-2,0,4],[k===4?amber:smoke,-1.4,-3.4,4.6]]){
    const w=36+e,h=(k===4?22:25)+e,o=new T.Shape(),n=48
    for(let i=0;i<=n;i++){const a=i/n*2*PI,c=cos(a),v=sin(a),q=(abs(c)**3.4+abs(v)**3.4)**(-1/3.4),x=c*q*w*(1+.07*v*q)*1,y=v*q*h+c*s*q*2.4;i?o.lineTo(x,y):o.moveTo(x,y)}
    mesh(unit,new T.ExtrudeGeometry(o,{depth:d,bevelEnabled:true,bevelSize:.8,bevelThickness:.8,bevelSegments:2}),m,0,0,z)
   }
   seam(g,rim,2.6,[76*s,4,114],[99*s,4,92],[107*s,4,10],[108*s,2,-24],[106*s,-12,-42])
  }
  seam(g,rim,2.2,[-14,0,125],[0,4,128],[14,0,125])
 }
 function crown(g,m,profile){const o=mesh(g,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64),m,0,0,-6);o.scale.z=1.095}
 hats[1].scale.set(.735,.72,.855);hats[2].scale.set(.69,.78,.8)
 for(const g of hats)g.position.set(0,0,-6)
 const cap=mat(0xda2035,'cloth',.8)
 crown(hats[1],cap,[[0,49],[119,49],[125,50],[128,54],[128,80],[124,107],[114,132],[95,152],[70,168],[38,179],[0,182]])
 oval(hats[1],lining,0,58,122,100,8,82).rotation.x=.12
 for(let j=0;j<2;j++)box(hats[1],stripe,-9+18*j,93,137,11,32,5,2).rotation.set(-.17,0,-.34)
 oval(hats[1],lining,0,181,-10,11,5,11)
 crown(hats[2],mat(0xda2035,'knit',.9),[[0,72],[129,72],[129,100],[124,125],[113,147],[94,166],[72,181],[39,193],[0,197]])
 crown(hats[2],lining,[[0,48],[121,48],[130,50],[134,56],[135,74],[133,82],[129,86],[100,87]])
 const beanie=hats[2].children[0].material
 // Jacket details follow the cloth.
 const front=group(rig,'chest'),racer=group(front),varsity=group(front),leather=group(front),strings=group(front)
 const on=(x,y,d=1.5)=>[x,y,chest(x,y)+d]
 const zip=[];for(let y=962;y<=1440;y+=14)zip.push(on(0,y,.6))
 const zipper=seam(front,lining,3.1,...zip);const pull=box(front,silver,0,1392,chest(0,1392)+3,6,20,4,1.5)
 for(const s of [-1,1]){
  seam(front,black,1.6,on(s*72,1012,.6),on(s*94,1040,.6),on(s*114,1078,.6))
  seam(racer,stripe,2.4,on(s*42,1420),on(s*88,1398),on(s*138,1370),on(s*160,1345))
  seam(leather,black,2.2,on(s*60,1400),on(s*112,1330),on(s*70,1240),on(s*20,1150))
  seam(strings,stripe,2,on(s*34,1428,3),on(s*37,1380,3),on(s*34,1300,3));oval(strings,silver,...on(s*34,1296,3),2.6,7,2.6)
 }
 for(let j=0;j<3;j++)box(racer,stripe,64+j*14,1290,chest(64+j*14,1290)+1,8,34,3,1).rotation.set(0,.28,-.33,'YXZ')
 for(let j=0;j<6;j++)oval(varsity,silver,0,1000+j*78,chest(0,1000+j*78)+3,6,6,3)
 box(varsity,stripe,78,1300,chest(78,1300)+1,40,50,4,1.5).rotation.y=.3
 // Trouser pockets, laces and straps.
 const cargo=[],lace=[],strap=[],thigh=surface(parts.trousers,[-1,0,0])
 for(const s of [-1,1]){
  const tag=s>0?'L':'R',c=group(rig,'thigh'+tag),l=group(rig,'foot'+tag),b=group(rig,'foot'+tag)
  const x=thigh(650,-10)??205
  box(c,denim,s*(x-4),650,-12,26,130,118,9).rotation.z=s*.1;box(c,denim,s*(x+3),700,-12,20,30,124,6).rotation.z=s*.1;cargo.push(c)
  const box3=new T.Box3().setFromBufferAttribute(parts['foot'+tag].geometry.attributes.position),mid=box3.getCenter(new T.Vector3()),out=s*.2
  const run=surface(parts['runner'+tag],[0,-1,0]),bare=surface(parts['foot'+tag],[0,-1,0]),at=(f,u,on,d)=>{const X=mid.x+out*f+u,Z=mid.z+f;return [X,(on(X,Z)??30)+d,Z]}
  for(let j=0;j<4;j++){const f=12+j*17;seam(l,stripe,2.4,...[-19,-8,8,19].map(u=>at(f,u*(1+j*.12),run,1.2)))}
  for(const f of [-14,52])for(let k=0;k<5;k++)seam(b,shoe,5,...[-40,-22,0,22,40].map(u=>at(f+k*6,u,bare,abs(u)>30?-10:2)))
  lace.push(l);strap.push(b)
 }
 const show=(list,index)=>list.forEach((g,j)=>g.visible=index===j)
 const position=face0.attributes.position
 let mood=-1
 function expression(n){
  if(mood===n)return
  mood=n
  for(let i=0;i<rest.length;i+=3){
   let x=rest[i],y=rest[i+1],z=rest[i+2]
   if(z>0&&n){
    const u=abs(x),s=Math.sign(x),corner=bell(u,31,12)*bell(y,-80,11),cheek=bell(u,40,15)*bell(y,-52,13),brow=bell(u,24,20)*bell(y,12,11)
    if(n===1){y+=5.6*corner+2.4*cheek;x+=s*3.6*corner;z+=2.6*cheek-2.4*corner}
    if(n===2){y-=3.6*brow+1.4*corner;x-=s*1.6*brow}
    if(n===3){y+=4.6*brow;const j=ramp(-79.6,-81.5,rest[i+1])*bell(u,0,34);y-=4.2*j}
   }
   position.array[i]=x;position.array[i+1]=y;position.array[i+2]=z
  }
  position.needsUpdate=true;face0.computeVertexNormals()
  brows.forEach((b,k)=>{b.position.y=[0,.6,-3.2,4.4][n];b.position.z=.4;b.rotation.z=(k?1:-1)*[0,0,.05,-.02][n]})
 }
 let look
 function apply(d){
  look={...d}
  for(const [name,m] of Object.entries({skin,eyes:iris,hairTint:hair,jacket:coat,accent:stripe,trousers:denim,gloves:glove,shoes:shoe}))m.color.set(palette[name][d[name]])
  scalp.color.copy(hair.color).lerp(skin.color,.1)
  cap.color.copy(coat.color);beanie.color.copy(coat.color)
  arm.color.copy(d.top===2?stripe.color:coat.color)
  coat.roughness=arm.roughness=d.top===3?.47:.8
  outfit.open=d.shoes===2
  const boot=d.shoes===1||d.shoes===4
  for(const s of ['L','R']){
   parts['runner'+s].visible=!outfit.open;parts['foot'+s].visible=outfit.open;parts['boot'+s].visible=boot
  }
  cargo.forEach(g=>g.visible=d.trousers===1);lace.forEach(g=>g.visible=!outfit.open&&!boot);strap.forEach(g=>g.visible=outfit.open)
  const band=d.top===0||d.top===2;parts.band.material=band?stripe:arm;parts.underband.material=band&&d.top!==1?lining:arm
  parts.collar.visible=d.top!==1&&d.top!==3;parts.hood.visible=strings.visible=d.top===1;parts.lapel.visible=d.top===3
  zipper.visible=pull.visible=d.top!==2
  racer.visible=d.top===0;varsity.visible=d.top===2;leather.visible=d.top===3
  hairstyle(d.hair);beard(d.beard);paintSkin(d.beard)
  show(styles,d.hat?-1:d.hair);show(hats,d.hat);show(frames,d.glasses);show(beards,d.beard)
  // A hat still shows the short hair below it.
  if(d.hat){hairstyle(3);styles[3].visible=true}
  expression(d.mood);bake()
 }
 // Join everything visible into one jointed mesh per material.
 function bake(){
  const lists=new Map(),M4=new T.Matrix4(),flat=new T.Matrix4()
  rig.updateWorldMatrix(true,true);flat.copy(rig.matrixWorld).invert()
  ;(function walk(o,bone,on){
   if(!o.visible)return
   bone=o.userData.bone||bone;on=on||o===head
   if(o.isMesh){
    const src=o.geometry,g=new T.BufferGeometry(),n=src.attributes.position.count
    g.setAttribute('position',src.attributes.position.clone());g.setAttribute('normal',src.attributes.normal.clone())
    if(o.material.vertexColors)g.setAttribute('color',src.attributes.color?.clone()||new T.BufferAttribute(new Float32Array(n*3).fill(1),3))
    g.setIndex(new T.BufferAttribute(src.index?Uint32Array.from(src.index.array):Uint32Array.from({length:n},(_,i)=>i),1));g.applyMatrix4(M4.multiplyMatrices(flat,o.matrixWorld))
    if(src.attributes.skinIndex&&!bone){g.setAttribute('skinIndex',src.attributes.skinIndex.clone());g.setAttribute('skinWeight',src.attributes.skinWeight.clone())}
    else{const a=new Uint16Array(n*4),w=new Float32Array(n*4),k=bones.indexOf(bone||'chest');for(let i=0;i<n;i++){a[i*4]=k;w[i*4]=1}g.setAttribute('skinIndex',new T.BufferAttribute(a,4));g.setAttribute('skinWeight',new T.BufferAttribute(w,4))}
    const kind=o.userData.hand||(on?'head':/^(sole|runner|boot|foot)/.test(Object.keys(parts).find(k=>parts[k]===o)||'')||/^foot/.test(bone||'')?'feet':'body'),key=o.material.uuid+kind
    if(!lists.has(key))lists.set(key,{material:o.material,kind,list:[]})
    lists.get(key).list.push(g)
   }
   for(const c of o.children)walk(c,bone,on)
  })(rig,null,false)
  for(const p of outfit.parts)p.geometry.dispose()
  outfit.parts=[...lists.values()].map(q=>{const geometry=q.list.length>1?mergeGeometries(q.list):q.list[0];if(q.list.length>1)q.list.forEach(g=>g.dispose());return {material:q.material,kind:q.kind,eye:q.material===iris,geometry}})
  outfit.version++
 }
 const model=figure({unit:1});scene.add(model.root)
 scene.add(new T.HemisphereLight(0xfff4ed,0x8d96b8,1.15))
 for(const [x,y,z,color,power] of [[-3,4,5,0xffecd8,2.5],[3,2,-4,0xff9d63,3.2],[4,1,4,0xa6cbff,.7]]){const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l)}
 return {scene,rig:model.root,model,expression:n=>{expression(n);bake()},apply}
}
