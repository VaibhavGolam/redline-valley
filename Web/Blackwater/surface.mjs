import * as T from 'three'
import {join} from '../lod.mjs'
import {surface} from '../detail.mjs'
import {area,arid} from './regions.mjs'
import {roadFilm} from '../ghat-light.mjs'
import {wetRoad} from '../rain.mjs'
import {roads,nodes,junctions,sites,services,nearest,shore,soil,level,inBore,extent,bore,exits} from './network.mjs'
const {sin,cos,hypot}=Math
// Hills beyond the playable square.
export function outland(x,z){
 const edge=Math.max(Math.abs(x),Math.abs(z))-extent
 return soil(x,z)+(edge>0?Math.min(1,edge/220)*(110+46*sin(x*.013+z*.031)+42*cos(z*.024-x*.018)):0)
}

// The same profile feeds the road surface and the vehicle. Keep the terrain
// just below it. Subdivide the tiles independently to allow frustum culling.
export function* landscapeTiles(scene){
 const tiles=[],grass=surface(new T.MeshLambertMaterial({vertexColors:true}),'ground',{cliff:arid?0x9a4a28:0x5d5c55,forest:!arid})
 const brown=new T.Color(arid?0x793518:0xb3aa53)
 const c=new T.Color(),size=300,div=50
 const lush=area?new T.Color(area.tone).lerp(new T.Color(0x86a23c),.38).getHex():0
 // Distant tiles share a coarse index buffer, still using every vertex on
 // the four seams so adjacent full-resolution tiles never open up cracks.
 const low=[],stride=div+1,step=5
 if(area)for(let u=0;u<div;u+=step)for(let v=0;v<div;v+=step){
  const a=u+v*stride,b=a+step*stride,c=b+step,d=a+step,m=a+2*stride+2
  if(u&&v&&u+step<div&&v+step<div){low.push(a,b,d,b,c,d);continue}
  for(const [from,to,inc,edge] of [[a,b,stride,!u],[b,c,1,v+step===div],[c,d,-stride,u+step===div],[d,a,-1,!v]]){
   if(!edge)low.push(m,from,to)
   else for(let k=from;k!==to;k+=inc)low.push(m,k,k+inc)
  }
 }
 const distant=new T.Uint16BufferAttribute(low,1)
 for(let i=-6;i<6;i++)for(let j=-6;j<6;j++){
  yield
  const x0=i*size,z0=j*size
  const g=new T.PlaneGeometry(size,size,div,div).rotateX(-Math.PI/2)
  const xyz=g.attributes.position,colors=[]
  for(let k=0;k<xyz.count;k++){
   const x=x0+150+xyz.getX(k),z=z0+150+xyz.getZ(k)
   const distance=shore(x,z),cut=exits.length&&bore(x,z,17)
   let y=distance<0?Math.max(-6,distance*.26):outland(x,z)
   // Leave a trench for the tunnel. Its own hill closes the top.
   if(cut?.u>-7)y=cut.e.y-.35
   xyz.setY(k,y-.14)
   const urban=x>-975&&x<855&&z<48&&z> -1030&&distance>10
   const shade=.86+.08*sin(x*.04+z*.05)+.05*cos(z*.18)+.06*sin(x*4-z*6)
   c.setHex(area?(distance<10?0x877455:arid?area.tone:lush):urban?0xabad98:distance<8?0xa08763:z>550?0x567342:z< -560?0x96914c:0x73904b).multiplyScalar(shade)
   if(area&&distance>9){
    const patch=.5+.23*cos(x*.018-z*.01)+.15*sin(z*.092+.017*x)+.12*cos(.14*x+.06*z)
    c.lerp(brown,Math.max(0,patch-.52)*1.32)
   }
   if(y-level(z,x)>24)c.lerp(new T.Color(area&&arid?0x883f28:0x494943),.68)
   colors.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,grass)
  if(area){mesh.nearIndex=g.index;mesh.farIndex=distant}
  mesh.position.set(x0+150,0,z0+150);mesh.receiveShadow=true;mesh.visible=false;mesh.renderOrder=40;scene.add(mesh)
  tiles.push(mesh)
 }
 return tiles
}
export function* asphalt(scene,map){
 const tar=[],lane=[],paint=[],gravel=[],walk=[],kerb=[]
 const DEEP=area?5:3.4,ROUND=DEEP-1,UP=.1
 // Two triangles from four corners.
 const quad=(buf,a,b,c,d)=>buf.push(...a,...b,...c,...c,...d,...a)
 for(const {path,segments,width:w,town} of roads){
  yield
  const normals=path.map((n,i)=>{
   const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)]
   const len=hypot(b.x-a.x,b.z-a.z)
   return [(b.z-a.z)/len,(a.x-b.x)/len]
  })
  for(const [i,e] of segments.entries()){
   const vertex=(idx,u,h)=>{
    const [nx,nz]=normals[idx],n=path[idx],z=n.z+nz*u
    return [n.x+nx*u,level(z,n.x+nx*u)+h,z]
   }
   // Kerb and pavement on one side, cut short where another street joins.
   function pavement(e,i,s){
    let from=0,to=1
    for(const [n,end] of [[e.a,0],[e.b,1]])for(const [m,far] of [[n,0],...n.links.map(q=>[q.a===n?q.b:q.a,q.d]),...n.links.flatMap(q=>{const c=q.a===n?q.b:q.a;return c.links.map(r=>[r.a===c?r.b:r.a,q.d+r.d])})]){
     if(m.links.length<3||far&&(m===e.a||m===e.b))continue
     const wide=Math.max(0,...m.links.map(o=>{const q=o.a===m?1:-1,across=q*(o.dx*e.dz-o.dz*e.dx)*s;return across>.35?o.width:0}))
     if(!wide)continue
     const at=(m.x-e.a.x)*e.dx+(m.z-e.a.z)*e.dz,cut=wide+DEEP
     if(at<=e.d/2)from=Math.max(from,(at+cut)/e.d);else to=Math.min(to,(at-cut)/e.d)
    }
    if(to-from<.02)return
    const mid=(from+to)/2,mx=e.a.x+e.dx*e.d*mid+s*e.dz*(w+DEEP),mz=e.a.z+e.dz*e.d*mid-s*e.dx*(w+DEEP)
    if(nearest(mx,mz).gap<DEEP-.8||shore(mx,mz)<1.5)return
    if(services.some(q=>hypot(q.entry.x-e.a.x,q.entry.z-e.a.z)<13)||sites.some(q=>hypot(q.entry.x-e.a.x,q.entry.z-e.a.z)<8&&(q.x-q.entry.x)*e.dz*s-(q.z-q.entry.z)*e.dx*s>0))return
    const p=(t,u,h)=>{const a=vertex(i,s*u,h),b=vertex(i+1,s*u,h);return a.map((v,k)=>v+(b[k]-v)*t)}
    const row=(buf,u,h,v,H)=>quad(buf,p(from,u,h),p(to,u,h),p(to,v,H),p(from,v,H))
    row(kerb,w,-.05,w,UP);row(kerb,w,UP,w+.26,UP);row(walk,w+.26,UP,w+DEEP,UP);row(kerb,w+DEEP,UP,w+DEEP,-1.4)
   }
   function strip(buf,u,v,h=0){
    const a=vertex(i,u,h),b=vertex(i+1,u,h),c=vertex(i+1,v,h),d=vertex(i,v,h)
    buf.push(...a,...b,...c,...c,...d,...a)
   }
   strip(tar,-w,w)
   const sw=town?w:-w,s0=e.s,s1=e.s+e.d
   lane.push(-w,s0,sw,-w,s1,sw,w,s1,sw,w,s1,sw,w,s0,sw,-w,s0,sw)
   if(town)for(const s of [-1,1])pavement(e,i,s)
   if(e.near)continue
   const span=e.name.includes('Bridge')||e.name==='Skybridge'||inBore(e.a.x,e.a.z)
   for(const s of [-1,1]){
    if(!span&&!town)strip(gravel,s*w,s*(w+1.35),-.045)
    strip(paint,s*(w-.38),s*(w-.22),.017)
   }
   if(town&&Math.floor(e.s/5)%2===0)for(const s of [-1,1])strip(paint,s*w/2-.07,s*w/2+.07,.016)
   if(w>=6.9){
    strip(paint,-.25,-.1,.016);strip(paint,.1,.25,.016)
   }else if(Math.floor(e.s/5)%2===0)strip(paint,-.083,.083,.016)
  }
 }
 // Street corners: a rounded kerb with paving behind it.
 for(const n of junctions){
  const out=n.links.map(e=>{const q=e.a===n?1:-1;return {x:q*e.dx,z:q*e.dz,w:e.width,a:Math.atan2(q*e.dx,q*e.dz)}}).sort((a,b)=>a.a-b.a)
  for(const [i,p] of out.entries()){
   const q=out[(i+1)%out.length],turn=(q.a-p.a+Math.PI*2)%(Math.PI*2)
   if(p.w<7.5||q.w<7.5||turn<1.2||turn>1.95||out.length<3)continue
   const k=1/sin(turn),X=n.x+p.x*q.w*k+q.x*p.w*k,Z=n.z+p.z*q.w*k+q.z*p.w*k
   if(shore(X,Z)<8)continue
   const long=ROUND/Math.tan(turn/2),l=hypot(p.x+q.x,p.z+q.z),ox=X+(p.x+q.x)/l*ROUND/sin(turn/2),oz=Z+(p.z+q.z)/l*ROUND/sin(turn/2)
   const at=(x,z,h)=>[x,level(z,x)+h,z],arc=[]
   const a0=Math.atan2(X+p.x*long-ox,Z+p.z*long-oz),a1=Math.atan2(X+q.x*long-ox,Z+q.z*long-oz),sweep=Math.atan2(sin(a1-a0),cos(a1-a0))
   for(let j=0;j<=8;j++){const a=a0+sweep*j/8;arc.push([ox+sin(a)*ROUND,oz+cos(a)*ROUND])}
   for(let j=0;j<8;j++){tar.push(...at(X,Z,-.002),...at(...arc[j],-.002),...at(...arc[j+1],-.002));lane.push(0,0,0,0,0,0,0,0,0);quad(kerb,at(...arc[j],-.05),at(...arc[j+1],-.05),at(...arc[j+1],UP),at(...arc[j],UP))}
   const edge=[[X+p.x*DEEP*1.02,Z+p.z*DEEP*1.02],...arc,[X+q.x*DEEP*1.02,Z+q.z*DEEP*1.02]],Qx=X+(p.x+q.x)*DEEP*1.02,Qz=Z+(p.z+q.z)*DEEP*1.02
   if(nearest(Qx,Qz).gap<DEEP-1.5||services.some(s=>hypot(s.entry.x-X,s.entry.z-Z)<14))continue
   for(let j=0;j<edge.length-1;j++)walk.push(...at(Qx,Qz,UP),...at(...edge[j],UP),...at(...edge[j+1],UP))
  }
 }
 // Rounded caps fill the outside of sharp forks and U-shaped turnarounds.
 if(area)for(const n of nodes){
  const a=n.links[0],b=n.links[1]
  if(n.links.length===2&&Math.abs(a.dx*b.dx+a.dz*b.dz)>.95&&(a.a===n)!==(b.a===n))continue
  const r=Math.max(...n.links.map(e=>e.width))
  const point=i=>{
   const x=n.x+r*sin(i*Math.PI/12),z=n.z+r*cos(i*Math.PI/12)
   return [x,level(z,x)-.004,z]
  }
  for(let i=0;i<24;i++){tar.push(n.x,n.y-.004,n.z,...point(i),...point(i+1));lane.push(0,0,0,0,0,0,0,0,0)}
 }
 yield
 function mesh(p,hex,grain,kind,extra){
  if(!p.length)return null
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  const m=new T.MeshLambertMaterial({side:T.DoubleSide,color:hex})
  if(grain){
   const uv=[]
   for(let i=0;i<p.length;i+=3)uv.push(p[i]/9,p[i+2]/9)
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));m.map=map
  }
  if(kind)surface(m,kind)
  if(extra)g.setAttribute('aRoad',new T.Float32BufferAttribute(extra,3))
  g=join(g);g.computeVertexNormals()
  const item=new T.Mesh(g,m)
  item.receiveShadow=true;item.renderOrder=39;scene.add(item);return item
 }
 mesh(gravel,0x9a8871,true,'gravel')
 mesh(paint,0xf2ecd8,false,'paint')
 mesh(kerb,0xaaa69c,false,'kerb');mesh(walk,0x8f8c86,false,'paving')
 const street=mesh(tar,0x58585b,true,'road',lane)
 // Reflect the level lake district in rain. An inclined tunnel cannot use that plane.
 if(area){
  const mirror=roadFilm()
  mirror.add(scene,street.geometry,0)
  return (wet,dt,p)=>{street.material.color.setHex(0x56565a).multiplyScalar(1-.56*wet);mirror.update({s:0},wet,dt)}
 }
 const flat=[]
 for(let i=0;i<tar.length;i+=18)if(tar[i+1]===0&&tar[i+4]===0)flat.push(...tar.slice(i,i+18))
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(flat,3))
 const update=wetRoad(scene,{geometry:g,material:street.material})
 g.dispose()
 return (wet,dt,p)=>update(p.y>12?0:wet,dt)
}
