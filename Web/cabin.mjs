import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {fleet} from './fleet.mjs'
import {surface} from './sculpt.mjs'
import {combine} from './workshop.mjs'
import {figure,onWheel,measure} from './figure.mjs'
// What stands behind the windows: a fitted interior with the driver at the wheel.
const {PI,sin,cos,abs,max,min,hypot}=Math
const mix=T.MathUtils.lerp
// belt and roof heights, [rear, front] of the cabin at both, half widths, corner power and
// the pillar behind the driver's window. rows: seats behind the driver.
const own={
 sedan:{belt:1.0,roof:1.5,base:[-1.66,1.09],peak:[-.8,.33],wide:[.84,.655],n:3.9,split:-.16,rows:1},
 hatch:{belt:1.0,roof:1.59,base:[-1.74,.86],peak:[-1.42,.2],wide:[.89,.72],n:3.9,split:-.16,rows:1,open:true},
 e30:{belt:.9,roof:1.45,base:[-1.49,1.058],peak:[-.882,.484],wide:[.809,.685],n:8,split:-.336,rows:1},
 skynix:{belt:.926,roof:1.41,base:[-1.65,1.063],peak:[-.899,.365],wide:[.822,.672],n:6,split:-.44,rows:1},
 suv:{belt:1.13,roof:1.84,base:[-2.203,1.166],peak:[-2.087,.509],wide:[.862,.761],n:7,split:-.295,rows:2,open:true}
}
export function cabinOf(id){
 const f=fleet[id],c=own[id]||{...f.cabin,rows:id==='vayu'?0:id==='pravas'?2:1,open:['chimni','gadh','pravas'].includes(id)}
 const split=c.split??-9,W=v=>mix(c.wide[0],c.wide[1],v)
 // Fit the seat: crown just under the roof lining, but never so high that the belt line drops to the lap.
 const headZ=max(c.peak[1]-.44,split+.17,c.peak[0]+.3)
 let lean=.2,hip=0
 for(;;lean+=.02){
  hip=c.roof-.045-.262-hypot(measure.neck.y,measure.neck.z)*cos(lean-.04)
  if(hip>=c.belt-.5||lean>=.62)break
 }
 hip=min(hip,c.belt-.27)
 const hipZ=headZ+sin(lean-.05)*measure.neck.y-.045,shoulderY=hip+measure.shoulder.y*cos(lean),shoulderZ=hipZ-sin(lean)*measure.shoulder.y
 const x=-min(.37,W(.75)*.52)
 // The rim stays above the belt so it can be seen, within easy reach.
 const wheel=[x,max(shoulderY-.17,c.belt+.0),shoulderZ+.555]
 return {...c,id,x,hip:[x,hip,hipZ],lean,headZ,wheel,W,low:f?f.bottom+.12:.3}
}
// Keep the part of a mesh where d is positive, with a clean edge.
export function carve(g,d){
 const names=Object.keys(g.attributes),src=names.map(k=>g.attributes[k]),out=src.map(a=>Array.from(a.array)),idx=g.index.array,index=[],seen=new Map()
 let count=src[0].count
 const cross=(a,b)=>{
  const key=min(a,b)*src[0].count+max(a,b);if(seen.has(key))return seen.get(key)
  const t=d[a]/(d[a]-d[b]);src.forEach((s,j)=>{for(let k=0;k<s.itemSize;k++)out[j].push(mix(s.array[a*s.itemSize+k],s.array[b*s.itemSize+k],t))})
  seen.set(key,count);return count++
 }
 for(let i=0;i<idx.length;i+=3){
  const v=[idx[i],idx[i+1],idx[i+2]]
  if(v.every(k=>d[k]>=0)){index.push(...v);continue}
  if(v.every(k=>d[k]<0))continue
  const poly=[];for(let j=0;j<3;j++){const a=v[j],b=v[(j+1)%3];if(d[a]>=0)poly.push(a);if(d[a]>=0!==d[b]>=0)poly.push(cross(a,b))}
  for(let j=2;j<poly.length;j++)index.push(poly[0],poly[j-1],poly[j])
 }
 const made=new T.BufferGeometry();names.forEach((k,j)=>made.setAttribute(k,new T.Float32BufferAttribute(out[j],src[j].itemSize)));made.setIndex(index);return made
}
function hull(points){
 const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=list=>{const h=[];for(const q of list){while(h.length>1&&turn(h.at(-2),h.at(-1),q)<=1e-9)h.pop();h.push(q)}h.pop();return h}
 return [...half(p),...half(p.reverse())]
}
// Cut the sheet metal out from behind every pane, then make the panes see-through.
function openWindows(o,glass,c){
 o.updateMatrixWorld(true)
 const flat=m=>m.isMesh&&m.geometry.index&&m.position.lengthSq()===0&&m.quaternion.w===1&&m.scale.x===1
 const panes=o.children.filter(m=>m.material===glass&&flat(m)),clear=glass.clone()
 Object.assign(clear,{transparent:true,opacity:.42,depthWrite:false});clear.onBeforeCompile=glass.onBeforeCompile;clear.color.set(0x0b1a22)
 const v=new T.Vector3(),n=new T.Vector3(),t1=new T.Vector3(),t2=new T.Vector3(),windows=[]
 for(const m of panes){
  const p=m.geometry.attributes.position,q=m.geometry.attributes.normal,mid=new T.Vector3();n.set(0,0,0)
  for(let i=0;i<p.count;i++){n.add(v.fromBufferAttribute(q,i));mid.add(v.fromBufferAttribute(p,i))}
  mid.divideScalar(p.count);n.normalize()
  const up=abs(n.y),tall=(m.geometry.computeBoundingBox(),m.geometry.boundingBox)
  if(up>.985||tall.max.y<c.belt)continue
  t1.set(n.z,0,-n.x).normalize();t2.crossVectors(n,t1)
  const N=n.clone(),A=t1.clone(),B=t2.clone(),flatten=r=>[r.dot(A)-mid.dot(A),r.dot(B)-mid.dot(B),r.dot(N)-mid.dot(N)]
  const pts=[];for(let i=0;i<p.count;i++)pts.push(flatten(v.fromBufferAttribute(p,i)))
  const h=hull(pts),x0=min(...h.map(a=>a[0])),x1=max(...h.map(a=>a[0])),y0=min(...h.map(a=>a[1])),y1=max(...h.map(a=>a[1]))
  // How far a point lies outside the outline.
  const away=(x,y)=>{let k=-9;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length],l=hypot(b[0]-a[0],b[1]-a[1]);if(l>1e-5)k=max(k,((b[1]-a[1])*(x-a[0])-(b[0]-a[0])*(y-a[1]))/l)}return k}
  for(const target of o.children){
   if(target===m||panes.includes(target)||!flat(target)||target.material.transparent||target.material.map)continue
   const g=target.geometry,s=g.attributes.position,d=new Float32Array(s.count).fill(1),spot=[];let X0=9,X1=-9,Y0=9,Y1=-9,hit=false
   for(let i=0;i<s.count;i++){
    const [x,y,z]=flatten(v.fromBufferAttribute(s,i));if(abs(z)>.4)continue
    X0=min(X0,x);X1=max(X1,x);Y0=min(Y0,y);Y1=max(Y1,y)
    if(x>x0-.1&&x<x1+.1&&y>y0-.1&&y<y1+.1)spot.push([i,x,y,z])
   }
   // Pillars and trims narrower than the pane stay.
   if(X0>x0+.012||X1<x1-.012||Y0>y0+.012||Y1<y1-.012)continue
   for(const [i,x,y,z] of spot){
    const k=away(x,y);if(k>.05)continue
    let best=9,depth=0;for(const q of pts){const e=(q[0]-x)**2+(q[1]-y)**2;if(e<best){best=e;depth=q[2]}}
    if(abs(z-depth)<.05){d[i]=k+.005;hit||=d[i]<0}
   }
   if(hit){const old=target.geometry;target.geometry=carve(old,d);old.dispose()}
  }
  windows.push(m)
 }
 if(!windows.length)return clear
 // One mesh for all the glass.
 const all=windows.map(m=>{const g=m.geometry.clone();for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);return g})
 const pane=new T.Mesh(mergeGeometries(all),clear);pane.name='windows';pane.renderOrder=3;o.remove(...windows);o.add(pane)
 return clear
}
// Open the closed deck that some bodies have under the cabin.
export function hollow(mesh,c){
 const g=mesh.geometry,p=g.attributes.position,d=new Float32Array(p.count),[W,[B,F]]=[c.wide[0],c.base]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=(abs(x/(W-.012))**c.n+abs((2*z-B-F)/(F-B-.024))**c.n)**(1/c.n)
  d[i]=y<c.belt-.3?1:(k-1)*.5
 }
 mesh.geometry=carve(g,d);g.dispose()
}
export function fitCabin({outside:o,style,glass,chrome,local,colour}){
 const c=cabinOf(style),clear=openWindows(o,glass,c)
 const g=new T.Group();g.name='cabin';o.add(g)
 const solid=(color,roughness=.82)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide})
 const dark=solid(0x17191d),soft=solid(0x26282d,.92),liner=solid(0x6d6a63,.95),rubber=solid(0x0c0d10,.7),cloth=o.userData.outerSeats=solid(colour??0x3a3632,.78)
 const add=(q,m,x=0,y=0,z=0,p=g)=>{const e=new T.Mesh(q,m);e.position.set(x,y,z);e.receiveShadow=true;p.add(e);return e}
 const box=(m,x,y,z,w,h,d,p=g)=>add(new RoundedBoxGeometry(w,h,d,3,min(.05,w*.4,h*.4,d*.4)),m,x,y,z,p)
 const {belt:b,roof:r,n,base:[B,F]}=c,ring=(a,s=1,v=0)=>{const k=(abs(sin(a))**n+abs(cos(a))**n)**(-1/n),W=c.W(v),q=mix(c.base[0],c.peak[0],v),f=mix(c.base[1],c.peak[1],v);return [sin(a)*k*(W-(1-s)),(q+f)/2+cos(a)*k*((f-q)/2-(1-s))]}
 const width=(z,v=0)=>{const q=mix(c.base[0],c.peak[0],v),f=mix(c.base[1],c.peak[1],v);return c.W(v)*max(0,1-min(1,abs((2*z-q-f)/(f-q)))**n)**(1/n)}
 // Door cards, sills and floor.
 add(surface(96,5,(u,v)=>{const a=2*PI*u,[s,y]=[[1.004,.0],[.985,.018],[.95,.02],[.93,-.02],[.925,-.2],[.93,-.38]][Math.round(v*5)],[x,z]=ring(a,s);return [x,b+y,z]}),dark)
 add(surface(48,2,(u,v)=>{const [x,z]=ring(2*PI*u,.94);return [x*v,b-.375,mix((B+F)/2,z,v)]}),rubber)
 // Roof lining, just under the metal.
 add(surface(64,4,(u,v)=>{const [x,z]=ring(2*PI*u,.965,.97),m=(c.peak[0]+c.peak[1])/2;return [x*v,r-.02-.03*v**6,mix(m,z,v)]}),liner)
 // Dashboard with a cowl for the dials.
 const [wx,wy,wz]=c.wheel,near=min(wz+.13,F-.2),far=F-.03,top=min(b+.055,wy+.09)
 add(surface(40,10,(u,v)=>{const s=u*2-1,z=v<.7?mix(far,near,v/.7):near+.05*(v-.7)/.3,y=v<.7?mix(b+.012,top,Math.sqrt(v/.7)):mix(top,b-.3,(v-.7)/.3);return [s*max(.05,width(min(z,F-.04))-.03),y+.03*Math.exp(-(((s*width(near)-wx)/.2)**2))*sin(PI*min(1,v*1.1)),z]}),soft)
 box(rubber,wx,top+.035,near+.035,.36,.1,.13);box(rubber,0,top-.09,near-.012,.24,.16,.04)
 if(!c.open)add(surface(24,4,(u,v)=>{const z=mix(B+.03,max(B+.4,c.headZ-1.05),v);return [(u*2-1)*(width(z)-.03),b+.022,z]}),soft)
 // Seats in the leaning position of the driver.
 const seat=(x,y,z,lean,w=.47,rest=true)=>{
  const s=new T.Group();g.add(s);s.position.set(x,y,z);s.rotation.x=-lean
  const make=(m,...q)=>box(m,...q,s)
  make(cloth,0,.21,-.2,w*.72,.66,.1);for(const k of [-1,1])make(dark,k*w*.42,.2,-.165,w*.17,.6,.15)
  if(rest){make(dark,0,.545,-.215,.05,.12,.03);make(cloth,0,.655,-.195,.26,.17,.085)}
  s.updateMatrix();for(const m of [...s.children]){m.updateMatrix();m.applyMatrix4(s.matrix);g.add(m)}g.remove(s)
  box(cloth,x,y-.13,z+.1,w,.12,.5)
 }
 const [hx,hy,hz]=c.hip;for(const s of [1,-1])seat(hx*s,hy,hz,c.lean)
 for(let i=1;i<=c.rows;i++){const z=hz-.83*i;if(z-.32<mix(B,c.peak[0],.45))break;const w=min(.42,c.W(.3)*.52);for(const s of [-1,1])seat(s*w*.98,min(hy+.03,r-.98),z,.22,w*1.8,r-hy>.9)}
 box(rubber,0,r-.1,c.peak[1]-.0,.2,.05,.025)
 combine(g)
 // Steering wheel.
 const column=new T.Group();column.position.set(wx,wy,wz);column.rotation.x=.36;g.add(column)
 const rim=new T.Group();column.add(rim)
 add(new T.TorusGeometry(.172,.0155,12,44),rubber,0,0,0,rim)
 for(const a of [0,PI,-PI/2]){const s=box(dark,cos(a)*.09,sin(a)*.09,.006,.17,.03,.014,rim);s.rotation.z=a}
 const hub=add(new T.SphereGeometry(1,18,12),dark,0,0,.004,rim);hub.scale.set(.058,.05,.024);combine(rim)
 const man=figure({light:true,show:['body','head','grip'],plain:local?null:{coat:0x24485c,arm:0x24485c,trousers:0x23262e,skin:0x96603f}});g.add(man.root);o.userData.seated=man.root
 const at=[new T.Vector3(),new T.Vector3()],q=[new T.Quaternion(),new T.Quaternion()];let last=null,look=0
 // Hands stay on the rim and pass it through on long turns.
 function drive(p,dt=0){
  const steer=max(-1.6,min(1.6,(p?.steer||0)*1.16)),hold=max(-.95,min(.95,steer));look+=((p?.steer||0)*-.34-look)*min(1,(dt||1)*6)
  const key=Math.round(steer*200)*1000+Math.round(look*200)
  if(key===last)return man.refresh()
  last=key;rim.rotation.z=steer
  ;[-1,1].forEach((s,i)=>{
   const a=hold,turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
   at[i].set(s*.172*cos(a)-0,s*.172*sin(a)+.0,0).applyQuaternion(column.quaternion).add(column.position)
   q[i].copy(column.quaternion).multiply(turn).multiply(onWheel[i])
  })
  man.pose({hip:c.hip,lean:c.lean,curl:c.lean*.45,hands:{R:{at:at[0],q:q[0]},L:{at:at[1],q:q[1]}},feet:{L:{at:[wx+.13,max(c.low,hy-.18),hz+.76]},R:{at:[wx-.13,max(c.low,hy-.18),hz+.78]}},head:[look,0]})
 }
 drive({steer:0})
 return {drive,clear,man,spec:c}
}
