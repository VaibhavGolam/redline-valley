import {hollow,cabinOf} from './cabin.mjs'
import * as T from 'three'
import {openWells,curve,surface} from './sculpt.mjs'
import library from '../Assets/Blender/garage.mesh.json' with {type:'json'}
import {optic} from './classic.mjs'
import {canvas} from './world.mjs'

export function shellMesh(name){
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
 const [v,t]=library[name],g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(bytes(v)),n=>n*.0001),3))
 g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(t)),1))
 g.computeVertexNormals()
 return g
}
const {PI,cos,sin,abs}=Math
const edge=(t,n=8)=>Math.max(0,1-abs(t)**n)**(1/n)
const mix=T.MathUtils.lerp
// Project trim onto the Blender shell. Bucket projected triangles so every
// lens sample hits the actual sheet metal, including the outer corners.
export function projection(g,front){
 const points=g.attributes.position,idx=g.index.array,bins=new Map()
 const key=(x,y)=>Math.floor(25*x)+Math.floor(25*y)*512
 const point=i=>[front?points.getX(i):points.getZ(i),points.getY(i),front?points.getZ(i):points.getX(i)]
 for(let i=0;i<idx.length;i+=3){
  const [a,b,c]=[idx[i],idx[i+1],idx[i+2]].map(point)
  if(Math.max(a[2],b[2],c[2])<(front?1.74:.6))continue
  const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
  if(Math.abs(d)<1e-10)continue
  for(let y=Math.floor(25*Math.min(a[1],b[1],c[1]));y<=25*Math.max(a[1],b[1],c[1]);y++)
  for(let x=Math.floor(25*Math.min(a[0],b[0],c[0]));x<=25*Math.max(a[0],b[0],c[0]);x++){
   const k=x+512*y
   if(!bins.has(k))bins.set(k,[])
   bins.get(k).push([a,b,c,d])
  }
 }
 return (x,y)=>{
  for(const [a,b,c,d] of bins.get(key(x,y))||[]){
   const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d
   const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d
   if(u>=-1e-6&&v>=-1e-6&&u+v<1.000001)return a[2]*u+b[2]*v+(1-u-v)*c[2]
  }
  return front?2.15:.875
 }
}
export function skynix({outside:o,mesh,oval,box,ring,panel,materials,bulbs,lights}){
 const {paint,trim,glass,chrome}=materials
 paint.color.set(0x1050e7)
 const dark=new T.MeshStandardMaterial({color:0x060811,roughness:.51,side:T.DoubleSide})
 const amber=new T.MeshStandardMaterial({color:0xff832d,roughness:.2})
 const ruby=new T.MeshPhysicalMaterial({color:0x830416,clearcoat:1,roughness:.21})
 const add=(g,m)=>mesh(o,g,m,0,0,0)
 const line=(m,r,fn,n=30)=>add(curve(Array.from({length:n+1},(_,i)=>fn(i/n)),r),m)
 const block=(m,...v)=>box(o,m,...v)
 const body=openWells(shellMesh('Skynix'),add,trim,true,.337,.383)
 hollow(add(body,paint),cabinOf('skynix'))
 const nose=projection(body,true),side=projection(body,false)
 add(shellMesh('Skynix roof'),paint)
 block(dark,0,.232,0,1.34,.191,4.04)
 // Raked greenhouse and a long door ahead of the rear quarter-light.
 const canopy=v=>[.822-.15*v+.012*sin(PI*v),-1.65+.751*v,1.063-.698*v]
 const skin=(x,v,side,extra=0)=>{
  const [w,b,f]=canopy(v)
  return [x*w,.926+.444*v,(f+b+side*(f-b)*edge(x,6))/2+side*extra]
 }
 const flank=(z,v,s,d=0)=>{
  const [w,b,f]=canopy(v)
  return [s*(w*edge((2*z-b-f)/(f-b),6)+d),.926+.444*v,z]
 }
 add(surface(180,28,(u,v)=>{
  const a=2*PI*u,k=sin(a),j=cos(a),q=(k**6+j**6)**(-1/6)
  return skin(k*q,v,j>0?1:-1)
 }),paint)
 function window(fn){
  add(surface(44,20,fn),glass)
  for(const i of [0,1]){
   line(dark,.013,t=>fn(i,t))
   line(trim,.012,t=>fn(t,i))
  }
 }
 const lamp=optic(bulbs)
 const wing=new T.Group();o.add(wing);o.userData.factoryWing=wing
 const blade=(u,v)=>{
  const x=u*2-1
  return [x*.824,1.186+.039*x**6+.024*(1-v)-.011*sin(v*PI),-2.004+.239*v-.09*x*x]
 }
 mesh(wing,surface(48,12,blade),paint,0,0,0)
 mesh(wing,surface(48,12,(u,v)=>{const [x,y,z]=blade(u,v);return [x,y-.018,z]}),paint,0,0,0)
 for(const v of [0,1])mesh(wing,curve(Array.from({length:33},(_,j)=>blade(j/32,v)),.019),paint,0,0,0)
 for(const s of [-1,1]){
  window((u,t)=>skin((2*u-1)*(.905-.024*(2*t-1)**6),.106+.838*t,s,.012))
  for(const front of [true,false])window((u,t)=>{
   const v=.098+.799*t,[,b,f]=canopy(v),r=.048*(2*t-1)**8
   const split=-.418-.071*v
   const z=mix(front?split+.05+r:b+.328+r+.084*(1-t),front?f-.199-r:split-r,u)
   return flank(z,v,s,.012)
  })
  line(trim,.018,t=>flank(mix(-1.29,.80,t),.064,s,.008))
  line(dark,.024,t=>flank(-.393-.071*t,t,s,.008))
  // Glazing seals, door shut lines, side marker and sill extensions.
  const flankPoint=(z,y,d=.002)=>[s*(side(z,y)+d),y,z]
  line(trim,.0031,t=>flankPoint(-.40+.15*(1-t)**4-.025*t,.24+.692*t))
  line(trim,.0031,t=>flankPoint(.776+.042*t,.24+.692*t))
  line(trim,.0031,t=>flankPoint(-.26+1.034*t,.242-.012*sin(PI*t)))
  line(paint,.006,t=>flankPoint(1.5-3*t,.827-.033*t))
  block(trim,s*.881,.837,-.294,.015,.036,.147)
  block(paint,s*.892,.845,-.294,.027,.032,.157)
  block(amber,s*.925,.701,.922,.016,.038,.069)
  block(paint,s*.875,.19,-.008,.094,.122,1.83)
  block(trim,s*.893,.136,-.008,.091,.033,1.837)
  // Recessed swept lamp pods with two fluted reflectors behind a clear cover.
  function patch(material,depth,fn){
   const g=new T.PlaneGeometry(1,1,38,16)
   const {position:p,uv}=g.attributes
   for(let j=0;j<p.count;j++){
    const [x,y]=fn((2*uv.getX(j)-1)*s,uv.getY(j)*2-1)
    p.setXYZ(j,s*x,y,nose(x,y)+depth)
   }
   g.computeVertexNormals();add(g,material)
  }
  for(const [m,d,w,h] of [[trim,.003,.217,.084],[chrome,.005,.209,.079],[dark,.008,.204,.076]])
   patch(m,d,(x,y)=>[.598+w*x*(1-.082*y**8)+.013*y,.698+h*y*(1-.135*x**8)+.016*x])
  for(const [mid,r] of [[.506,.063],[.675,.067]]){
   patch(lamp,.011,(x,y)=>[mid+x*r*Math.sqrt(1-y*y/2),.697+(mid-.582)*.077+y*r*.944*Math.sqrt(1-x*x/2)])
  }
  patch(bulbs,.013,(x,y)=>[.589+.145*x,.633+.012*x+.004*y])
  patch(chrome,.011,(x,y)=>[.771+.014*x+.006*y,.714+.047*y])
  patch(dark,.006,(x,y)=>[.61+.137*x*(1-.09*y**6),.341+.056*y*(1-.15*x**6)])
  for(const [m,w,h,d] of [[trim,.0061,.026,.01],[chrome,.005,.021,.016]])
   patch(m,d,(x,y)=>[.604+10*w*x*(1-.065*y**6),.483+y*h])
  patch(trim,.009,(x,y)=>[.584+.111*x,.222+y*.016])
  patch(dark,.009,(x,y)=>[.791+.027*x*(1-.27*y**6)+.018*y,.342+.096*y])
  line(paint,.017,t=>{const x=.422+.381*t;return [x*s,.565,nose(x,.565)+.002]})
  // Body colour wing uprights and end caps.
  box(wing,paint,s*.68,1.049,-1.968,.084,.321,.166).rotation.x=.28
  box(wing,paint,s*.811,1.219,-1.973,.049,.067,.302).rotation.x=-.19
  for(const [x,r] of [[.458,.079],[.701,.11]]){
   const group=new T.Group();o.add(group)
   group.position.set(s*x,.737,-2.183+(x>.6?.047:0));group.rotation.y=-s*(x>.6?.32:.066)
   oval(group,paint,0,0,.019,r*1.16,r*1.16,.057)
   ring(group,dark,0,0,-.028,r,.008)
   oval(group,ruby,0,0,-.033,r*.96,r*.96,.031)
   for(const f of [.55,.74,.865])ring(group,lights,0,0,-.055+(f-.55)*.029,r*f,.006)
   oval(group,lights,0,0,-.066,r*.31,r*.31,.008)
  }
  block(chrome,s*.334,.403,-2.238,.143,.079,.019)
  block(lights,s*.334,.402,-2.251,.129,.06,.009)
  block(paint,s*.32,.17,-2.22,.032,.129,.104).rotation.z=s*.26
 }
 block(dark,0,.683,2.164,.727,.138,.064)
 for(let j=-2;j<=2;j++)block(trim,0,.683+j*.027,2.2,.682,.009,.014)
 block(dark,0,.339,2.219,.86,.26,.055)
 for(let j=-4;j<=4;j++)block(j%2?chrome:trim,0,.339+j*.024,2.25,.771,.008,.016)
 line(trim,.023,t=>{const x=(t-.5)*1.669;return [x,.145,nose(abs(x),.155)+.011]},56)
 line(paint,.018,t=>{const x=(t-.5)*1.643;return [x,.179,nose(abs(x),.179)+.003]},56)
 block(trim,0,.351,-2.235,.57,.192,.067)
 block(paint,0,.917,-2.115,.398,.062,.081)
 block(lights,0,.918,-2.161,.34,.026,.01)
 ring(o,chrome,0,.747,-2.206,.037,.004)
 block(chrome,0,.747,-2.214,.089,.012,.011)
 const tag=canvas(384,80);tag.fillStyle='#131622';tag.fillRect(0,0,384,80)
 tag.fillStyle='white';tag.textAlign='center';tag.font='italic 900 62px Arial';tag.fillText('SKYNIX',192,63)
 panel(o,tag,0,.622,-2.214,.204,.042)
}
