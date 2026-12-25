import * as T from 'three'

// Capture panel coordinates in car space once. Deform from the original
// mesh, so repeated impacts stay bounded and repair restores every vertex.
export function panels(group){
 group.updateMatrixWorld(true)
 const parts=[],v=new T.Vector3()
 group.traverse(m=>{
  if(!m.isMesh||m.isSkinnedMesh||m.material.transparent)return
  const g=m.geometry,position=g.attributes.position
  const matrix=m.matrixWorld.clone(),inverse=matrix.clone().invert()
  const source=position.clone(),normal=g.attributes.normal.clone()
  const affected=[]
  for(let i=0;i<source.count;i++){
   v.fromBufferAttribute(source,i).applyMatrix4(matrix)
   const {x,y,z}=v
   if(y>1.02||Math.abs(z)<1.43)continue
   const end=Math.sign(z),side=Math.sign(x)||1
   const weight=T.MathUtils.smoothstep(Math.abs(z),1.43,1.99)*(1-T.MathUtils.smoothstep(y,.78,1.02))
   const crease=Math.sin(y*32+z*8)*.026+Math.sin(21*x+y*14)*.014
   affected.push({i,x,y,z,end,side,weight,crease})
  }
  if(affected.length)parts.push({g,position,inverse,source,normal,affected})
 })
 let last='0,0,0,0'
 return dents=>{
  const state=dents.join()
  if(last===state)return
  last=state
  for(const {g,position,inverse,source,normal,affected} of parts){
   position.array.set(source.array)
   if(dents.some(Boolean)){
    for(const {i,x,y,z,end,side,weight,crease} of affected){
     const offset=end>0?1:0
     const d=weight*T.MathUtils.lerp(dents[offset],dents[offset+2],T.MathUtils.smoothstep(x,-.65,.65))
     if(!d)continue
     v.set(x-x*d*(.083+crease),y+d*(.041+crease),z-end*d*(.238+crease*1.6))
     v.applyMatrix4(inverse);position.setXYZ(i,v.x,v.y,v.z)
    }
    g.computeVertexNormals()
   }else g.attributes.normal.array.set(normal.array)
   position.needsUpdate=true;g.attributes.normal.needsUpdate=true
  }
 }
}

export function impacts(scene){
 const particles=[],max=42
 const sparks=new T.InstancedMesh(new T.SphereGeometry(1,5,3),new T.MeshBasicMaterial(),max)
 sparks.frustumCulled=false;sparks.count=0;scene.add(sparks)
 const point=new T.Object3D(),color=new T.Color()
 let soundBuffer
 function sound(ctx,f,inside){
  if(!ctx)return
  if(!soundBuffer){
   soundBuffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
   const samples=soundBuffer.getChannelData(0)
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  const t=ctx.currentTime
  for(const [hz,end,volume,length] of [[165,43,1.25,.32],[2400,440,.18,.12+f*.28],[750,180,.32,.18]]){
   const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
   src.buffer=soundBuffer;filter.type='bandpass';filter.Q.value=hz<200?2:.9
   filter.frequency.setValueAtTime(hz,t);filter.frequency.exponentialRampToValueAtTime(end,t+length)
   gain.gain.setValueAtTime(.0001,t)
   gain.gain.exponentialRampToValueAtTime(volume*(inside?.62:1)*Math.sqrt(f),t+.006)
   gain.gain.exponentialRampToValueAtTime(.0001,t+length)
   src.connect(filter);filter.connect(gain);gain.connect(ctx.destination);src.start(t);src.stop(t+length)
  }
 }
 return (p,dt,ctx,inside)=>{
  const hit=p.contact
  if(hit){
   p.contact=null
   const {x,z,a,side,end,force}=hit
   sound(ctx,force,inside)
   for(let j=0;j<6+32*force;j++){
    const dx=side*.94,dz=end*1.61
    particles.push({x:x+dx*Math.cos(a)+dz*Math.sin(a),z:z-dx*Math.sin(a)+dz*Math.cos(a),y:p.y+.41,
     vx:(Math.random()-.5)*7,vz:(Math.random()-.5)*7,vy:Math.random()*4,
     life:.19+Math.random()*.49,hot:j%3!==0})
   }
  }
  if(!p.time)particles.length=0
  while(particles.length>max)particles.shift()
  let count=0
  for(let j=particles.length-1;j>=0;j--){
   const b=particles[j];b.life-=dt
   if(b.life<=0){particles.splice(j,1);continue}
   b.x+=b.vx*dt;b.z+=b.vz*dt;b.vy-=12*dt;b.y+=b.vy*dt
   if(b.y<p.y+.025){b.y=p.y+.025;b.vy*=-.41}
   point.position.set(b.x,b.y,b.z)
   point.lookAt(b.x+b.vx,b.y+b.vy,b.z+b.vz)
   point.scale.set(.013,.013,b.hot?.073:.025).multiplyScalar(Math.min(1,b.life*6))
   point.updateMatrix();sparks.setMatrixAt(count,point.matrix)
   sparks.setColorAt(count++,color.setHex(b.hot?(b.life>.32?0xffef94:0xff8d25):0x453f36))
  }
  sparks.count=count;sparks.instanceMatrix.needsUpdate=true
  if(count)sparks.instanceColor.needsUpdate=true
 }
}
