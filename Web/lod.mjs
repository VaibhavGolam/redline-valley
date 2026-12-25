import * as T from 'three'
import {MeshoptSimplifier as mesher} from 'three/addons/libs/meshopt_simplifier.module.js'
let able=false
mesher.ready?.then(()=>able=true,()=>{})
const {round}=Math
// Let triangles share corners that are exactly alike. The picture stays the same.
export function join(g){
 const names=Object.keys(g.attributes),count=g.attributes.position.count
 const views=names.map(k=>{const a=g.attributes[k];return {n:a.itemSize,bits:new Uint32Array(a.array.buffer,a.array.byteOffset,a.count*a.itemSize)}})
 let size=1;while(size<count*2)size*=2
 const table=new Int32Array(size).fill(-1),own=new Uint32Array(count),kept=new Uint32Array(count);let total=0
 for(let i=0;i<count;i++){
  let h=2166136261
  for(const {n,bits} of views)for(let j=i*n;j<i*n+n;j++){h=Math.imul(h^bits[j],16777619);h^=h>>>13}
  h=(h^h>>>15)&size-1
  for(;;h=h+1&size-1){
   const at=table[h]
   if(at<0){table[h]=total;kept[total]=i;own[i]=total++;break}
   const k=kept[at]
   if(views.every(({n,bits})=>{for(let j=0;j<n;j++)if(bits[i*n+j]!==bits[k*n+j])return false;return true})){own[i]=at;break}
  }
 }
 const index=g.index?Uint32Array.from(g.index.array,v=>own[v]):own
 return rebuild(g,index,kept.subarray(0,total))
}
function rebuild(g,index,kept){
 const out=new T.BufferGeometry()
 for(const [name,a] of Object.entries(g.attributes)){
  const n=a.itemSize,to=new Float32Array(kept.length*n)
  for(let i=0;i<kept.length;i++)for(let j=0;j<n;j++)to[i*n+j]=a.array[kept[i]*n+j]
  out.setAttribute(name,new T.BufferAttribute(to,n))
 }
 out.setIndex(new T.BufferAttribute(kept.length>65535?index:Uint16Array.from(index),1));return out
}
// Fewer triangles for nearly the same outline and shading.
export function thin(g,share,error,facing=.12){
 if(!able||!g.index||g.index.count<900)return g
 const {position:p,normal:q,color:c}=g.attributes,n=p.count,from=Uint32Array.from(g.index.array),target=Math.floor(from.length*share/3)*3
 let index
 if(q){
  const w=c?6:3,look=new Float32Array(n*w)
  for(let i=0;i<n;i++)for(let j=0;j<3;j++){look[i*w+j]=q.array[i*3+j];if(c)look[i*w+3+j]=c.array[i*3+j]}
  index=mesher.simplifyWithAttributes(from,p.array,3,look,w,c?[facing,facing,facing,1,1,1]:[facing,facing,facing],null,target,error,['Prune'])[0]
 }else index=mesher.simplify(from,p.array,3,target,error,['Prune'])[0]
 if(!index.length)return g
 const seen=new Int32Array(n).fill(-1),kept=[]
 for(let i=0;i<index.length;i++){const v=index[i];if(seen[v]<0){seen[v]=kept.length;kept.push(v)}index[i]=seen[v]}
 return rebuild(g,index,kept)
}
// Put parts together as they are.
function gather(list,color){
 const pos=[],nor=[],col=[],index=[],v=new T.Vector3(),N=new T.Matrix3()
 for(const {g,matrix,color:own} of list){
  const p=g.attributes.position,q=g.attributes.normal,w=g.attributes.color,start=pos.length/3,flip=matrix.determinant()<0
  N.getNormalMatrix(matrix)
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(matrix);pos.push(v.x,v.y,v.z)
   v.fromBufferAttribute(q,i).applyMatrix3(N).normalize();nor.push(v.x,v.y,v.z)
   if(color)w?col.push(w.getX(i),w.getY(i),w.getZ(i)):col.push(own.r,own.g,own.b)
  }
  const count=g.index?g.index.count:p.count,at=i=>start+(g.index?g.index.getX(i):i)
  for(let i=0;i<count;i+=3)flip?index.push(at(i),at(i+2),at(i+1)):index.push(at(i),at(i+1),at(i+2))
 }
 const out=new T.BufferGeometry()
 out.setAttribute('position',new T.Float32BufferAttribute(pos,3));out.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
 if(color)out.setAttribute('color',new T.Float32BufferAttribute(col,3))
 out.setIndex(index);return join(out)
}
// Join meshes into one indexed shape. Corners closer than `cell` metres become one,
// unless they face different ways or have another colour.
export function weld(list,cell,plain=false){
 const pos=[],nor=[],col=[],hits=[],index=[],seen=new Map(),tones=new Map(),k=1/cell
 const v=new T.Vector3(),n=new T.Vector3(),N=new T.Matrix3()
 for(const {g,matrix,color} of list){
  const p=g.attributes.position,q=g.attributes.normal,w=g.attributes.color
  if(matrix)N.getNormalMatrix(matrix)
  const own=new Int32Array(p.count),spot=new Float64Array(p.count)
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i);n.fromBufferAttribute(q,i)
   if(matrix){v.applyMatrix4(matrix);n.applyMatrix3(N).normalize()}
   const place=((round(v.x*k)+4096)*8192+round(v.y*k)+4096)*8192+round(v.z*k)+4096
   let id=place,r=1,g=1,b=1
   if(!plain){
    if(w){r=w.getX(i);g=w.getY(i);b=w.getZ(i)}else if(color){r=color.r;g=color.g;b=color.b}
    const tone=(round(r*40)*64+round(g*40))*64+round(b*40)
    if(!tones.has(tone))tones.set(tone,tones.size%256)
    const side=a=>a>.4?2:a<-.4?0:1
    // 39 bits of place, 13 of facing and colour: still exact in a double.
    id=place*8192+((side(n.x)*3+side(n.y))*3+side(n.z))*256+tones.get(tone)
   }
   let at=seen.get(id)
   if(at===undefined){at=hits.length;seen.set(id,at);hits.push(0);pos.push(0,0,0);nor.push(0,0,0);col.push(r,g,b)}
   hits[at]++;pos[at*3]+=v.x;pos[at*3+1]+=v.y;pos[at*3+2]+=v.z;nor[at*3]+=n.x;nor[at*3+1]+=n.y;nor[at*3+2]+=n.z
   own[i]=at;spot[i]=place
  }
  const flip=matrix&&matrix.determinant()<0,count=g.index?g.index.count:p.count,at=i=>g.index?g.index.getX(i):i
  for(let i=0;i<count;i+=3){
   const a=at(i),b=at(i+1),c=at(i+2)
   if(spot[a]===spot[b]||spot[b]===spot[c]||spot[a]===spot[c])continue
   if(flip)index.push(own[a],own[c],own[b]);else index.push(own[a],own[b],own[c])
  }
 }
 for(let i=0;i<hits.length;i++){
  const l=Math.hypot(nor[i*3],nor[i*3+1],nor[i*3+2])||1
  for(let j=0;j<3;j++){pos[i*3+j]/=hits[i];nor[i*3+j]/=l}
 }
 const out=new T.BufferGeometry()
 out.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 if(!plain){out.setAttribute('normal',new T.Float32BufferAttribute(nor,3));out.setAttribute('color',new T.Float32BufferAttribute(col,3))}
 out.setIndex(index);return out
}
// Traffic: the full shape close by and a light one further away.
export function pair(g){
 const near=weld([{g}],.004)
 near.userData.far=weld([{g:near}],.075);near.userData.far.userData.near=near
 g.dispose();return near
}
export function swap(mesh,distance,limit){
 const near=mesh.geometry.userData.near||mesh.geometry,far=near.userData.far
 if(far)mesh.geometry=distance>limit?far:near
}
// A mesh that only the sun sees.
const unseen=new T.MeshBasicMaterial()
function caster(g){
 const m=new T.Mesh(g,unseen);m.castShadow=true;g.setDrawRange(0,0)
 m.onBeforeShadow=()=>g.setDrawRange(0,Infinity);m.onAfterShadow=()=>g.setDrawRange(0,0)
 return m
}
const standard=T.Material.prototype.onBeforeCompile
// Set up by the main program: gets the shaders of new objects ready in the background,
// so nothing freezes when they first come into view.
export const shaders={ready:()=>Promise.resolve()}
export function shaderQueue(renderer,scene,camera){
 const plain=new T.WebGLRenderTarget(4,4,{depthBuffer:false}),wait=ms=>new Promise(r=>setTimeout(r,ms))
 shaders.ready=async(object=scene,limit=6000)=>{
  const prior=renderer.getRenderTarget()
  try{
   // The screen and the reflections need their own versions.
   for(const target of scene.userData.film?[plain]:[null,plain]){renderer.setRenderTarget(target);renderer.compile(object,camera,scene)}
  }finally{renderer.setRenderTarget(prior)}
  const end=performance.now()+limit
  while(performance.now()<end&&renderer.info.programs.some(p=>!p.isReady()))await wait(16)
 }
}
// Lighter versions of a whole car. 0: as built. 1: joined parts for driving, with
// turning wheels. 2: a simple shape for the distance. The shadow always uses a simple shape.
export function lighter({root,shell,cab,wheels}){
 const own=new Set(),box=new T.Matrix4()
 let level=0,want=0,stale=performance.now(),versions=[],shade=null,hidden=[],job=null
 function parts(){
  const list=[],moving=new Map(wheels())
  root.updateWorldMatrix(true,true)
  ;(function walk(o,home){
   if(!o.visible||o===cab||own.has(o))return
   if(moving.has(o))home=moving.get(o)
   if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!Array.isArray(o.material)&&o.geometry.attributes.normal)list.push([o,home])
   for(const c of o.children)walk(c,home)
  })(root,shell)
  return list
 }
 const relative=(o,home)=>new T.Matrix4().multiplyMatrices(box.copy(home.matrixWorld).invert(),o.matrixWorld)
 const drop=list=>{for(const o of list){own.delete(o);o.parent?.remove(o);o.geometry.dispose()}}
 function add(o,home){own.add(o);home.add(o);return o}
 function* version(list,cell,still){
  const groups=new Map(),made=[]
  for(const [o,home] of list){
   const m=o.material,at=still?shell:home,special=at===shell&&m.envMap||m.onBeforeCompile!==standard||m.emissive&&m.emissive.getHex()&&m.emissiveIntensity
   const k=at.id+(special?m.uuid:at!==shell?'wheel'+(m.metalness>.45):m.type+round((m.roughness||0)*3)+round((m.metalness||0)*3))
   if(!groups.has(k))groups.set(k,{at,material:special?m:null,from:m,list:[]})
   groups.get(k).list.push({g:o.geometry,matrix:relative(o,at),color:special?null:m.color})
  }
  for(const q of groups.values()){
   yield
   // The driving version keeps every edge: only flat and gently curved areas get fewer triangles.
   const g=still||!able?weld(q.list,cell):thin(gather(q.list,!q.material),.24,.006)
   if(q.material)g.deleteAttribute('color')
   const mesh=new T.Mesh(g,q.material||q.from.clone());mesh.receiveShadow=true
   if(!q.material){mesh.material.color.set(0xffffff);mesh.material.vertexColors=true}
   mesh.visible=false;made.push(add(mesh,q.at))
  }
  return made
 }
 // One group of parts at a time. The present version stays in view until the new one is complete.
 function* make(){
  const before=[...own]
  let done=false
  try{
   const all=parts(),list=all.filter(([o])=>{const m=o.material;return !m.transparent&&!m.map&&!m.polygonOffset&&m.depthWrite&&m.isMeshStandardMaterial})
   const solid=all.filter(([o])=>o.castShadow||o.shade)
   for(const [o] of solid)o.shade=true
   yield
   const cover=add(caster(thin(weld(solid.map(([o])=>({g:o.geometry,matrix:relative(o,shell)})),.055,true),.3,.02)),shell);cover.visible=false
   const next=[null,yield* version(list,.006,false),yield* version(list,.06,true)]
   let waiting=true;shaders.ready(root).finally(()=>waiting=false)
   while(waiting)if(yield 'wait')break
   const was=level;show(0);drop(before)
   for(const [o] of solid)o.castShadow=false
   versions=next;hidden=list.map(v=>v[0]);shade=cover;shade.visible=true;stale=0;show(was);done=true
  }finally{if(!done)drop([...own].filter(o=>!before.includes(o)))}
 }
 const stop=()=>{job?.return();job=null}
 function build(){stop();const all=make();let step=all.next();while(!step.done)step=all.next(step.value==='wait')}
 function show(n){
  if(n===level)return
  for(const o of versions[level]||[])o.visible=false
  for(const o of versions[n]||[])o.visible=true
  if(!level||!n)for(const o of hidden)o.layers.mask=n?0:1
  level=n
 }
 return {
  // Parts changed: use the full car again until it has settled.
  touch(){stop();show(0);stale=performance.now()},
  // Only a dent: keep driving with the present version meanwhile.
  dent(){stop();stale=performance.now()},
  want(n){want=n},
  build(){if(stale)build()},
  update(inside){
   if(stale&&!inside&&performance.now()-stale>500){
    job??=make()
    for(const end=performance.now()+3;performance.now()<end;){const step=job.next();if(step.done)job=null;if(step.done||step.value==='wait')break}
   }
   if(shade)shade.visible=!inside
   show(inside||!versions.length?0:want)
  }
 }
}
