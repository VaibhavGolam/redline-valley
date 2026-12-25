import * as T from 'three'

// Split the actual painted surfaces along the shut lines. Interpolate normals
// at the new vertices so the two sides still share a reflection when closed.
export function hingeBonnet(outside,id){
 const [height,back,front,half,sill]=outside.userData.fit?.bonnet||({
  suv:[1.227,1.167,1.948,.643,1.13],skynix:[.93,1.111,2.109,.57,.779],
  e30:[.899,1.111,2.048,.574,.79],hatch:[.997,.873,1.596,.551,.862],
  sedan:[.98,1.165,1.89,.561,.85]
 })[id]
 const flip=outside.userData.fit?.flip,edge=flip||{y:height,back,front,half}
 const pivot=new T.Group()
 pivot.position.set(0,edge.y,edge.back)
 const cut=[[2,1,edge.back],[2,-1,-edge.front],[0,-1,-edge.half],[0,1,-edge.half],[1,1,sill]]
 const bounds=new T.Box3(new T.Vector3(-edge.half,sill,edge.back),new T.Vector3(edge.half,flip?2.1:1.38,edge.front))
 for(const m of [...outside.children]){
  if(!m.isMesh||m.material.map||m.material.transparent)continue
  m.updateMatrix()
  const src=m.geometry
  src.computeBoundingBox()
  const box=src.boundingBox.clone().applyMatrix4(m.matrix)
  if(!box.intersectsBox(bounds))continue
  if(bounds.containsBox(box)){
   m.position.sub(pivot.position);pivot.add(m);continue
  }
  const g=src.clone().applyMatrix4(m.matrix)
  const {position:p,normal:n}=g.attributes
  const pos=Array.from(p.array),norm=Array.from(n.array)
  const keep=[],up=[],ix=g.index?.array||Array.from({length:p.count},(_,i)=>i)
  function cross(a,b,f){
   const k=pos.length/3
   for(let j=0;j<3;j++){
    pos.push(pos[3*a+j]*(1-f)+pos[3*b+j]*f)
    norm.push(norm[3*a+j]*(1-f)+norm[3*b+j]*f)
   }
   return k
  }
  function emit(dst,poly){
   for(let i=2;i<poly.length;i++)dst.push(poly[0],poly[i-1],poly[i])
  }
  for(let i=0;i<ix.length;i+=3){
   let poly=[ix[i],ix[i+1],ix[i+2]]
   for(const [axis,sign,k] of cut){
    const values=poly.map(v=>pos[3*v+axis]*sign-k)
    if(values.every(d=>d>=0))continue
    if(values.every(d=>d<=0)){emit(keep,poly);poly=[];break}
    const a=[],b=[]
    for(let j=0;j<poly.length;j++){
     const next=(j+1)%poly.length,d=values[j],e=values[next]
     if(d>=0)a.push(poly[j])
     if(d<=0)b.push(poly[j])
     if(d*e<0){
      const v=cross(poly[j],poly[next],d/(d-e))
      a.push(v);b.push(v)
     }
    }
    emit(keep,b);poly=a
   }
   emit(up,poly)
  }
  if(!up.length)continue
  const piece=(indices,origin)=>{
   const remap=new Map(),v=[],ns=[]
   const ids=indices.map(i=>{
    if(!remap.has(i)){
     remap.set(i,v.length/3)
     for(let j=0;j<3;j++){v.push(pos[i*3+j]);ns.push(norm[i*3+j])}
    }
    return remap.get(i)
   })
   const h=new T.BufferGeometry()
   h.setAttribute('position',new T.Float32BufferAttribute(v,3))
   h.setAttribute('normal',new T.Float32BufferAttribute(ns,3))
   h.setIndex(ids)
   if(origin)h.translate(0,-edge.y,-edge.back)
   const part=new T.Mesh(h,m.material)
   part.castShadow=part.receiveShadow=true
   ;(origin?pivot:outside).add(part)
  }
  outside.remove(m)
  if(keep.length)piece(keep,false)
  piece(up,true)
 }
 outside.add(pivot)
 return {pivot,height,back,front,half,sill,flip}
}
