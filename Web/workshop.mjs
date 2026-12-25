import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {colors,clean,specFor} from './parts.mjs'
export {clean,specFor} from './parts.mjs'
export {workshop} from './garage.mjs'
// Bake static trim into a single batch per shared finish while preserving material references.
export function combine(parent){
 const groups=new Map()
 for(const m of parent.children){
  if(m.name||!m.isMesh||m.material.transparent||m.material.map||!m.visible)continue
  const key=m.material
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(m)
 }
 for(const [material,meshes] of groups){
  if(meshes.length<2)continue
  const parts=meshes.map(m=>{
   m.updateMatrix()
   const g=m.geometry.clone()
   // Preserve smooth normals and shared vertices through batching and dent repairs.
   if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
   g.deleteAttribute('uv')
   return g.applyMatrix4(m.matrix)
  })
  const mesh=new T.Mesh(mergeGeometries(parts),material)
  mesh.castShadow=meshes[0].castShadow;mesh.receiveShadow=true
  parent.remove(...meshes);parent.add(mesh)
 }
}

export function bikeFittings(parent,wheels,paint,trim){
 const original=paint.color.clone()
 const black=new T.MeshStandardMaterial({color:0x111519,roughness:.52})
 const metal=new T.MeshStandardMaterial({color:0xbbc5cb,metalness:.52,roughness:.24})
 const bronze=new T.MeshStandardMaterial({color:0xc18b4f,metalness:.56,roughness:.28})
 function piece(group,material,x,y,z,w,h,d,r=.012){
  const part=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,r),material)
  part.position.set(x,y,z);group.add(part);part.castShadow=part.receiveShadow=true
  return part
 }
 function choices(root,build){
  const styles=[null]
  for(let i=1;i<=2;i++){
   const g=new T.Group();root.add(g);build(g,i);combine(g);styles.push(g)
  }
  return n=>styles.forEach((g,i)=>{if(g)g.visible=i===n})
 }
 const spoiler=choices(parent,(g,level)=>{
  if(level===1)piece(g,metal,0,.94,-.84,.34,.041,.27)
   else{
    piece(g,trim,0,1.045,-.83,.43,.25,.34,.065)
    piece(g,paint,0,1.14,-.83,.44,.083,.35,.04)
   }
 })
 const kit=choices(parent,(g,level)=>{
  for(const side of [-1,1]){
   if(level===2){
     piece(g,trim,side*.273,.654,-.585,.23,.378,.446,.055)
     piece(g,paint,side*.273,.796,-.585,.238,.099,.452,.043)
    }else{
     piece(g,metal,side*.22,.532,.238,.039,.325,.05)
     piece(g,trim,side*.208,.373,.178,.064,.053,.23)
    }
  }
 })
 const rims=wheels.map(w=>{
  const stock=w.children.filter(m=>m.userData.spoke)
  const sets=[]
  for(let type=1;type<=3;type++){
   const group=new T.Group();w.add(group);sets.push(group)
   const n=[0,5,10,6][type],material=[null,metal,bronze,black][type]
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    const spoke=piece(group,material,0,.12*Math.cos(a),.12*Math.sin(a),.044,.195,type===2?.018:.046,.007)
    spoke.rotation.x=a+(type===3?.16:0)
   }
   const rim=new T.Mesh(new T.TorusGeometry(.208,.012,8,48),material)
   rim.rotation.y=Math.PI/2;group.add(rim);combine(group)
  }
  return n=>{stock.forEach(m=>m.visible=!n);sets.forEach((g,i)=>g.visible=n===i+1)}
 })
 function apply(data){
  const [color,wheel,wing,body]=clean(data)
  paint.color.copy(original);if(color)paint.color.set(colors[color])
  spoiler(wing<=2?wing:0);kit(body<=2?body:0);rims.forEach(set=>set(wheel<=3?wheel:0))
 }
 apply(specFor('bike'));return apply
}
