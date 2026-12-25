import * as T from 'three'
import {level,fence} from '../Blackwater/network.mjs'
const {hypot,ceil,max,atan2,sin,cos}=Math
const other=(e,n)=>e.a===n?e.b:e.a
// Every road that leaves a race course, with the place to close it. The barrier stands
// far enough back to keep the racing road clear.
export function turnings(path,sprint){
 const on=new Set(path.map(n=>n.id)),out=[]
 const clear=(x,z)=>{let d=Infinity;for(const n of path)d=Math.min(d,(n.x-x)**2+(n.z-z)**2);return Math.sqrt(d)}
 path.forEach((n,i)=>{
  // Leave room to stop after the finish line of a sprint.
  if(sprint&&i>path.length-9)return
  const a=path[i?i-1:sprint?0:path.length-2],b=path[i<path.length-1?i+1:sprint?i:1],flow=[b.x-a.x,b.z-a.z]
  for(const first of n.links){
   if(on.has(other(first,n).id))continue
   const queue=[[n,first,0]],seen=new Set()
   while(queue.length){
    const [from,e,far]=queue.shift(),m=other(e,from)
    if(on.has(m.id)||seen.has(m.id))continue
    seen.add(m.id)
    const dx=(m.x-from.x)/e.d,dz=(m.z-from.z)/e.d,half=e.width+1.9,gap=far+e.d
    const fits=[-1,-.5,0,.5,1].every(t=>clear(m.x+dz*half*t,m.z-dx*half*t)>12)
    if(fits||gap>70){
     if((fits||clear(m.x,m.z)>11)&&!out.some(q=>hypot(q.x-m.x,q.z-m.z)<3))out.push({x:m.x,z:m.z,dx,dz,half,side:dz*flow[0]-dx*flow[1]<0?-1:1})
     continue
    }
    for(const next of m.links)if(next!==e)queue.push([m,next,gap])
   }
  }
 })
 return out
}
let arrows,block
function shapes(){
 if(arrows)return
 const c=document.createElement('canvas');c.width=128;c.height=128
 const g=c.getContext('2d');g.fillStyle='#200a06';g.fillRect(0,0,128,128);g.fillStyle='#ff7a1c'
 g.beginPath();for(const [x,y] of [[22,14],[62,14],[108,64],[62,114],[22,114],[68,64]])g.lineTo(x,y);g.fill()
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping
 arrows=new T.MeshBasicMaterial({map,transparent:true,opacity:.85,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending})
 // A jersey barrier, two metres long.
 const s=new T.Shape();for(const [x,y] of [[-.36,0],[.36,0],[.34,.16],[.13,.42],[.1,.95],[-.1,.95],[-.13,.42],[-.34,.16]])s.lineTo(x,y)
 block=new T.ExtrudeGeometry(s,{depth:1.96,bevelEnabled:false}).translate(0,0,-.98)
}
// Barriers with running arrows close every side road while a race is on.
export function cordon(scene,q){
 shapes()
 const stops=turnings(q.pts.y,!q.laps),posts=[],spots=[],pos=[],uv=[],idx=[]
 for(const s of stops){
  const px=s.dz,pz=-s.dx,n=ceil(s.half)
  for(let i=0;i<n;i++){const u=(i-(n-1)/2)*2;spots.push([s.x+px*u,s.z+pz*u,atan2(px,pz),i%2])}
  for(let u=-n;u<=n;u+=.7)posts.push({x:s.x+px*u,z:s.z+pz*u,rx:.42,rz:.42,round:true})
  const from=pos.length/3,cols=n*2
  for(let i=0;i<=cols;i++){
   const u=i-n,x=s.x+px*u,z=s.z+pz*u,y=level(z,x)
   pos.push(x,y+1.02,z,x,y+2.5,z);uv.push(s.side*u/1.5,0,s.side*u/1.5,1)
   if(i)idx.push(from+i*2-2,from+i*2-1,from+i*2,from+i*2,from+i*2-1,from+i*2+1)
  }
 }
 const open=fence(posts),root=new T.Group()
 const wall=new T.InstancedMesh(block,new T.MeshLambertMaterial(),spots.length),o=new T.Object3D(),c=new T.Color()
 spots.forEach(([x,z,a,odd],i)=>{
  const y=level(z,x),dy=level(z+cos(a),x+sin(a))-level(z-cos(a),x-sin(a))
  o.position.set(x,y-.04,z);o.rotation.set(-atan2(dy,2),a,0,'YXZ');o.updateMatrix();wall.setMatrixAt(i,o.matrix);wall.setColorAt(i,c.setHex(odd?0xf2f0ea:0xd8232f))
 })
 wall.frustumCulled=false;wall.receiveShadow=true
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)
 const glow=new T.Mesh(g,arrows);glow.frustumCulled=false;glow.renderOrder=5
 root.add(wall,glow);scene.add(root)
 return {
  stops,
  update(dt){arrows.map.offset.x=(arrows.map.offset.x-dt*1.4)%1},
  remove(){open();scene.remove(root);g.dispose();wall.material.dispose();wall.dispose()}
 }
}
