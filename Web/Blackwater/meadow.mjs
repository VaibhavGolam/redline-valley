import * as T from 'three'
import {soil,nearest,shore,solidsAt} from './network.mjs'
import {key,arid} from './regions.mjs'
const {floor,sin,cos,abs,hypot,max}=Math
// Grass around the player. Tiles are worked out once, a few per frame.
const SIZE=9,CELL=6
export function meadow(scene,geometry,material,occupied){
 const PER=arid?9:78,reach=5,tiles=new Map(),mesh=new T.InstancedMesh(geometry,material,(reach*2+1)**2*PER)
 mesh.setColorAt(0,new T.Color());mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=30;mesh.layers.set(1);scene.add(mesh)
 const o=new T.Object3D(),c=new T.Color(),heights=new Map()
 // Stand on the drawn terrain triangles, which are coarser than the true ground.
 function corner(i,j){
  const k=i*4096+j
  if(!heights.has(k))heights.set(k,soil(i*CELL,j*CELL)-.14)
  return heights.get(k)
 }
 function height(x,z){
  const i=floor(x/CELL),j=floor(z/CELL),u=x/CELL-i,v=z/CELL-j
  const b=corner(i,j+1),d=corner(i+1,j)
  if(u+v<1){const a=corner(i,j);return a+(d-a)*u+(b-a)*v}
  const e=corner(i+1,j+1);return e+(b-e)*(1-u)+(d-e)*(1-v)
 }
 function make(i,j){
  let seed=((i*73856093^j*19349663)>>>0)%2147483646+1
  const r=()=>(seed=seed*16807%2147483647)/2147483647
  const matrix=[],color=[]
  for(let n=0;n<PER;n++){
   const x=(i+r())*SIZE,z=(j+r())*SIZE,s=.5+r()*.6,turn=r()*6.28,tone=r()
   const urban=abs(x)<(key==='harbor'?870:570)&&abs(z)<(key==='harbor'?386:318)
   if(nearest(x,z).gap<(urban?5.6:1.7)||shore(x,z)<4||occupied(x,z,.6))continue
   if(solidsAt(x,z).some(b=>hypot(max(0,abs(b.x-x)-b.rx),max(0,abs(b.z-z)-(b.rz??b.rx)))<.25))continue
   o.position.set(x,height(x,z),z);o.rotation.set(0,turn,0);o.scale.set(s*1.1,s*(.75+.5*sin(x*.13)*cos(z*.11)),s*1.1);o.updateMatrix()
   matrix.push(...o.matrix.elements)
   if(arid)c.setRGB(1,.62+tone*.12,.3);else c.setRGB(.2+tone*.2,.36+tone*.16,.16+tone*.08)
   color.push(c.r,c.g,c.b)
  }
  return {matrix:new Float32Array(matrix),color:new Float32Array(color)}
 }
 let last='',ready=false
 return (p,tier,lean)=>{
  const R=tier==='ultra'?reach:tier==='high'?lean?2:3:0
  mesh.visible=R>0
  if(!R)return
  const i=floor(p.x/SIZE),j=floor(p.z/SIZE),id=i+','+j+','+R
  if(id===last&&ready)return
  let budget=last?3:400
  last=id;ready=true
  if(tiles.size>900){tiles.clear();heights.clear()}
  let n=0
  for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++){
   if(a*a+b*b>R*R+1)continue
   const k=(i+a)*4096+j+b
   if(!tiles.has(k)){if(budget--<=0){ready=false;continue}tiles.set(k,make(i+a,j+b))}
   const t=tiles.get(k)
   mesh.instanceMatrix.array.set(t.matrix,n*16);mesh.instanceColor.array.set(t.color,n*3);n+=t.matrix.length/16
  }
  mesh.count=n;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
 }
}
