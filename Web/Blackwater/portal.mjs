import * as T from 'three'
import {exits,TUBE,ground} from './network.mjs'
import {townName,area,arid} from './regions.mjs'
import {outland} from './surface.mjs'
import {surface} from '../detail.mjs'
const {PI,sin,cos,max,min,abs,exp}=Math
const HALF=7.2,SPRING=3.4,RISE=3.9
const ramp=t=>{t=max(0,min(1,t));return t*t*(3-2*t)}
// Arch from the left kerb over the top to the right kerb.
const arch=Array.from({length:25},(_,i)=>{
 if(i===0)return [-HALF,-.4]
 if(i===24)return [HALF,-.4]
 const a=PI*(i-1)/22
 return [-HALF*cos(a),SPRING+RISE*sin(a)]
})
// Mountain tunnels that carry each highway out of town. Both ends look the same,
// so the towns can change over half way through.
export function portals(scene,{box,sign,beam,glow}){
 const rock=surface(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'ground',{cliff:arid?0x9a4a28:0x5d5c55})
 const lining=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})
 const concrete=surface(new T.MeshLambertMaterial({color:arid?0xc7a582:0xaeb0ab}),'wall')
 for(const e of exits){
  const root=new T.Group();root.position.set(e.x,e.y,e.z);root.rotation.y=e.a;scene.add(root)
  // Local axes: +Z runs into the mountain, +X to the left of a driver going in.
  const world=(v,u)=>[e.x+v*cos(e.a)+u*sin(e.a),e.z-v*sin(e.a)+u*cos(e.a)]
  const top=(v,u)=>max(outland(...world(v,u))-e.y-.14,(11.5+min(26,u*.2))*(1-ramp((abs(v)-13)/31))-1.5*ramp((abs(v)-13)/31))
  const tint=new T.Color(area?.tone??0x567342).lerp(new T.Color(0x86a23c),arid?0:.38),cliff=new T.Color(arid?0x8a4426:0x6a6862),c=new T.Color()
  function shell(points,colors,index,material,shadow){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   g.setIndex(index);g.computeVertexNormals()
   const m=new T.Mesh(g,material);m.castShadow=shadow;m.receiveShadow=shadow;root.add(m);return m
  }
  // Hill over the tunnel.
  {
   const P=[],C=[],I=[],n=15,rows=33
   for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
    const v=(i/(n-1)*2-1)*44,u=j*8
    P.push(v,top(v,u),u)
    c.copy(tint).lerp(cliff,j<2?.75:.2+.25*sin(v*.3+u*.11)).multiplyScalar(.86+.1*sin(v*.7+u*.4));C.push(c.r,c.g,c.b)
    if(i&&j){const a=j*n+i;I.push(a,a-1,a-n,a-1,a-n-1,a-n)}
   }
   shell(P,C,I,rock,true)
  }
  // Rock face around the mouth.
  {
   const outer=[];for(let i=0;i<=28;i++){const v=-44+i*88/28;outer.push(new T.Vector2(v,top(v,0)))}
   const face=new T.Shape([new T.Vector2(-44,-9),...outer,new T.Vector2(44,-9)])
   face.holes.push(new T.Path(arch.map(([x,y])=>new T.Vector2(x,y))))
   const g=new T.ShapeGeometry(face),count=g.attributes.position.count,C=[]
   for(let i=0;i<count;i++){c.copy(cliff).multiplyScalar(.8+.16*sin(i*2.1));C.push(c.r,c.g,c.b)}
   g.setAttribute('color',new T.Float32BufferAttribute(C,3))
   const m=new T.Mesh(g,rock);m.receiveShadow=true;root.add(m)
  }
  // Concrete collar.
  {
   const ring=new T.Shape(arch.map(([x,y])=>new T.Vector2(x*1.2,y<0?-1.2:y*1.14+.25)))
   ring.holes.push(new T.Path(arch.map(([x,y])=>new T.Vector2(x,y))))
   const m=new T.Mesh(new T.ExtrudeGeometry(ring,{depth:1.5,bevelEnabled:false}),concrete)
   m.position.z=-1.2;m.castShadow=m.receiveShadow=true;root.add(m)
  }
  // Lining. The brightness follows the ceiling lamps.
  {
   const P=[],C=[],I=[],n=arch.length,rows=81
   for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
    const u=j*TUBE/(rows-1),[v,y]=arch[i],lamp=exp(-((((u+9)%18-9)/4.6)**2)),day=exp(-min(u,TUBE-u)/9)
    P.push(v,y,u)
    c.setHex(i<4||i>n-5?0xb9b6a2:0x74787a).multiplyScalar(.23+.5*lamp*(.55+.45*y/7)+.32*day)
    if(i===4||i===n-5)c.setHex(0xe0972e).multiplyScalar(.4+.5*lamp+.2*day)
    C.push(c.r,c.g,c.b)
    if(i&&j){const a=j*n+i;I.push(a,a-1,a-n,a-1,a-n-1,a-n)}
   }
   shell(P,C,I,lining,false)
   const lamps=new T.InstancedMesh(new T.BoxGeometry(1.5,.12,.5),new T.MeshBasicMaterial({color:0xfff0c8,fog:false}),28),o=new T.Object3D()
   for(let k=0;k<14;k++)for(const s of [0,1]){o.position.set(s?2.9:-2.9,6.72,9+k*18-(k?9:0));o.updateMatrix();lamps.setMatrixAt(k*2+s,o.matrix)}
   root.add(lamps)
  }
  // Daylight at the far end takes the colour of the haze outside.
  const light=new T.Mesh(new T.ShapeGeometry(new T.Shape(arch.map(([x,y])=>new T.Vector2(x,y)))),new T.MeshBasicMaterial({side:T.DoubleSide,fog:false}))
  light.position.z=TUBE;light.onBeforeRender=()=>light.material.color.copy(scene.userData.haze||light.material.color)
  root.add(light)
  // Name board over the mouth and a gantry on the approach.
  const back=e.a+PI,name=townName(e.to).toUpperCase()
  const [x,z]=world(0,-1.45);sign(name,x,e.y+9.7,z,back,12,1.7,'#0f5a3c')
  const at=e.route.length-TUBE-min(260,(e.route.length-TUBE)*.55)
  const q=e.route.segments.find(s=>s.s>=at)||e.route.segments[0],a=Math.atan2(q.dx,q.dz),r=e.route.width+1.3
  const L=[q.a.x+cos(a)*r,q.a.z-sin(a)*r],R=[q.a.x-cos(a)*r,q.a.z+sin(a)*r]
  for(const [X,Z] of [L,R])box(0x59636b,X,ground(X,Z)+3,Z,.34,8,.34,a)
  beam(0x59636b,L[0],q.a.y+6.7,L[1],R[0],q.a.y+6.7,R[1],.3)
  sign('▲  '+name,q.a.x-sin(a)*.3,q.a.y+6.7,q.a.z-cos(a)*.3,a+PI,10.5,1.9,'#0f5a3c')
  sign('WELCOME TO '+(area?.name||'Blackwater Lake').toUpperCase(),q.a.x+sin(a)*.3,q.a.y+6.7,q.a.z+cos(a)*.3,a,10.5,1.5,'#153641')
 }
}
