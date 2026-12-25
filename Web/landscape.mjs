import {treeAtlas,planeFor,species} from './konkan.mjs'
import * as T from 'three'
import {angle,at,L,blackwater,ghat} from './track.mjs'
export function landscape(scene,foliage,shops){
 const g=new T.IcosahedronGeometry(1,1),pos=g.attributes.position
 const colours=[]
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
  const scale=1+.095*Math.sin(x*16+y*8)*Math.cos(z*12)
  pos.setXYZ(i,x*scale,y*scale,z*scale)
  g.attributes.normal.setXYZ(i,x,y,z)
  const v=.79+.24*y+.095*Math.sin(i*76)
  colours.push(v,v,v)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
 const mat=new T.MeshLambertMaterial({vertexColors:true})
 const t=new T.Object3D(),col=new T.Color()
 const canopy=new T.InstancedMesh(g,mat,foliage.length)
 const twig=new T.IcosahedronGeometry(1,0)
 const twigPos=twig.attributes.position
 for(let j=0;j<twigPos.count;j++)twig.attributes.normal.setXYZ(j,twigPos.getX(j),twigPos.getY(j),twigPos.getZ(j))
 const clusters=new T.InstancedMesh(twig,new T.MeshLambertMaterial(),foliage.length*6)
 foliage.forEach(([x,y,z,r,h,k],i)=>{
  t.position.set(x,y,z);t.scale.set(r,h,r*.922);t.rotation.set(.08,k*6,.12)
  t.updateMatrix();canopy.setMatrixAt(i,t.matrix)
  col.setHSL(.218+k*.124,.39+k*.19,.254+.13*Math.sin(k*7)**2)
  canopy.setColorAt(i,col)
  for(let j=0;j<6;j++){
   const a=j*2.4+k*8
   t.position.set(x+Math.cos(a)*r*.79,y+h*(j/6-.28),z+Math.sin(a)*r*.79)
   t.scale.set(.47*r,.55*h,.41*r);t.rotation.set(.2,a,.3)
   t.updateMatrix();clusters.setMatrixAt(i*6+j,t.matrix)
   clusters.setColorAt(i*6+j,col.clone().multiplyScalar(.78+j*.114))
  }
 })
 canopy.castShadow=canopy.receiveShadow=true;clusters.receiveShadow=true
 scene.add(canopy,clusters)
 const trees=foliage.filter(([,y,,,h])=>y>2&&h>1),grove=treeAtlas()
 const cards=new T.InstancedMesh(planeFor(trees.flatMap((_,i)=>[i%10,i%10])),grove.material,trees.length*2)
 cards.customDepthMaterial=grove.depth;cards.castShadow=cards.receiveShadow=true
 trees.forEach(([x,y,z,r,h,k],i)=>{
  const [,width,high,,,,tint]=species[i%10]
  for(let n=0;n<2;n++){
   t.position.set(x,y+h*.13,z);t.rotation.set(0,k*6+n*1.571,0);t.scale.set(2.86*r*width,2.85*h*high,1)
   t.updateMatrix();cards.setMatrixAt(i*2+n,t.matrix);cards.setColorAt(i*2+n,col.setHex(tint))
  }
 })
 scene.add(cards)
 // Loose sprays break up the edges of hedges and tree crowns.
 const leaf=new T.PlaneGeometry(1,1)
 const sprays=new T.InstancedMesh(leaf,new T.MeshLambertMaterial({side:T.DoubleSide}),foliage.length*38)
 let idx=0
 for(const [x,y,z,r,h,k] of foliage){
  if(r>4)continue
  for(let j=0;j<38;j++){
   const a=j*2.399+k*4,b=j/38*1.46-.49,rad=Math.sqrt(1-b*b)*(1.04+.11*Math.sin(j*78))
   t.position.set(x+r*rad*Math.cos(a),y+b*h,z+r*rad*Math.sin(a))
   t.rotation.set(a,b*4,k+j)
   t.scale.set(.118*r,.267*r,1)
   t.updateMatrix();sprays.setMatrixAt(idx,t.matrix)
   sprays.setColorAt(idx++,col.setHSL(.21+.126*k,.51,.31+.13*b))
  }
 }
 sprays.count=idx;scene.add(sprays)
 const names=['कोकण भांडार','मालवण भोजनालय','सावंतवाडी खेळणी','श्री गणेश बेकरी','तलाव चहा घर','आंबा बाजार','लाकडी कला','सह्याद्री निवास']
 // A single atlas for the street signs.
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024
 const c=canvas.getContext('2d')
 names.forEach((name,i)=>{
  c.fillStyle=['#803820','#174f4d','#254966','#914d25'][i%4];c.fillRect(0,i*128,1024,128)
  c.strokeStyle='#fcd589';c.lineWidth=5;c.strokeRect(7,i*128+7,1010,114)
  c.fillStyle='#fff1cc';c.textAlign='center';c.font='bold 81px "Nirmala UI"';c.fillText(name,512,i*128+90,951)
 })
 const atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=8
 const points=[],uv=[]
 shops.forEach(([s],i)=>{
  const [x,z]=at(s),a=angle(s),k=i%8
  for(const [q,h] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
   const l=(q-.5)*6.45
   points.push(x+10.08*Math.cos(a)+l*Math.sin(a),2.66+h*.81,z-10.08*Math.sin(a)+l*Math.cos(a))
   uv.push(q,1-(k+1-h)/8)
  }
 })
 const signs=new T.BufferGeometry()
 signs.setAttribute('position',new T.Float32BufferAttribute(points,3))
 signs.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 scene.add(new T.Mesh(signs,new T.MeshBasicMaterial({map:atlas,side:T.DoubleSide})))
}
export function cycle(scene,sun,sky,lake,hemi,windows,lamps){
 const direction=new T.Vector3(),c=new T.Color()
 const u=sky.material.uniforms,water=lake.material.uniforms
 const headlights=new T.SpotLight(0xffefcd,0,54,.52,.64,1.1)
 scene.add(headlights,headlights.target)
 const pools=[]
 const sprite=document.createElement('canvas');sprite.width=sprite.height=128
 const ctx=sprite.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64)
 grad.addColorStop(0,'#fff7c2');grad.addColorStop(.38,'#ffd17d80');grad.addColorStop(1,'#ffbf5200')
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 const glow=new T.MeshBasicMaterial({map:new T.CanvasTexture(sprite),transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 const plane=new T.PlaneGeometry(10,15)
 for(let i=3;!blackwater&&!ghat&&i<Math.ceil(L/3);i+=9){
  let s=i*L/Math.ceil(L/3),[x,z]=at(s),a=angle(s)
  let m=new T.Mesh(plane,glow);m.rotation.x=-Math.PI/2;m.rotation.z=a;m.position.set(x+3*Math.cos(a),.034,z-3*Math.sin(a));pools.push(m);scene.add(m)
 }
 return (p,time,dt)=>{
  const a=(time-6)*Math.PI/12,e=Math.sin(a),day=T.MathUtils.smoothstep(e,-.19,.35)
  const dusk=Math.exp(-((e-.044)**2)/.085)
  direction.set(-.94*Math.cos(a),e,.29*Math.cos(a)+.23).normalize()
  u.lightDir.value.copy(direction);u.day.value=day;u.warm.value=dusk;u.elapsed.value+=dt
  scene.fog.color.set(0x273758).lerp(c.set(0xb7d7e7),day).lerp(c.set(0xff9564),.79*dusk)
  sun.color.set(0xb7d4ff).lerp(c.set(0xffefd9),day).lerp(c.set(0xffa361),dusk)
  sun.intensity=.43+1.78*day
  // Moonlight keeps the unlit town roads readable.
  hemi.intensity=(blackwater?.88:.54)+(blackwater?.77:1.11)*day
  hemi.color.set(0x8ea7e2).lerp(c.set(0xe4f3ff),day)
  hemi.groundColor.set(0x435680).lerp(c.set(0xffd9ac),day).lerp(c.set(0xc96459),dusk*.56)
  sun.position.copy(sun.target.position).addScaledVector(direction,e<-.15?-84:84)
  sun.position.y=Math.max(p.y+18,sun.position.y)
  water.sunDirection.value.copy(direction);water.sunColor.value.copy(sun.color).multiplyScalar(.18+day*.72)
  water.waterColor.value.set(0x123257).lerp(c.set(0x16847e),day)
  lamps.emissiveIntensity=(1-day)*2.4
  windows.emissiveIntensity=(1-day)*.94
  glow.opacity=(1-day)*.47
  for(const m of pools)m.visible=day<.98&&m.position.distanceToSquared(sun.target.position)<22500
  headlights.color.setHex(p.tune?.beam??0xffefcd)
  // A higher beam reaches the dark town tarmac at a useful angle.
  headlights.intensity=(blackwater?330:125)*(1-day)
  headlights.distance=blackwater?80:54
  headlights.position.set(p.x+1.93*Math.sin(p.a),p.y+(blackwater?2.3:.95)+1.93*p.slope,p.z+1.93*Math.cos(p.a))
  const aim=p.a-(p.vehicle==="bike"?.19*(p.steer||0):0)
  headlights.target.position.set(p.x+17*Math.sin(aim),p.y-.54+17*p.slope,p.z+17*Math.cos(aim))
  return 1-day
 }
}
