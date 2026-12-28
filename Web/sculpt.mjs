import * as T from 'three'
import {canvas,texture} from './world.mjs'

// Shared vertices let highlights travel continuously across each sculpted panel.
export function surface(nx,ny,point){
 const positions=[],indices=[]
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  positions.push(...point(i/nx,j/ny))
  if(i&&j){
   const a=j*(nx+1)+i,b=a-nx-1
   indices.push(b-1,b,a,a,a-1,b-1)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setIndex(indices);g.computeVertexNormals()
 return g
}
export function finishes(skyLight){
 const ctx=canvas(512,256),sky=ctx.createLinearGradient(0,0,0,256)
 for(const [stop,color] of [[0,'#283142'],[.4,'#514c46'],[.49,'#253944'],[.515,'#eafaff'],[.58,'#b1daff'],[1,'#4273ac']])sky.addColorStop(stop,color)
 ctx.fillStyle=sky;ctx.fillRect(0,0,512,256)
 ctx.fillStyle='#ffffff';ctx.fillRect(65,149,107,11);ctx.fillRect(310,181,150,23)
 // A continuous skyline for the clear coat, with distinct roadside silhouettes.
 for(let i=0;i<512;i++){
  const ridge=122+9*Math.sin(i*.06136)+4*Math.cos(i*.14726)+1.6*Math.sin(i*.95)
  ctx.fillStyle='#0e1a25';ctx.fillRect(i,ridge,1,143-ridge)
  ctx.fillStyle='#859eb9';ctx.fillRect(i,143,1,2)
 }
 const envMap=texture(ctx);envMap.mapping=T.EquirectangularReflectionMapping
 const finish=(color,metalness,roughness,clearcoat)=>new T.MeshPhysicalMaterial({
  color,metalness,roughness,clearcoat,clearcoatRoughness:.055,envMap,envMapIntensity:1.2,side:T.DoubleSide
 })
 const paint=finish(0xf3e5c8,.39,.215,1),glass=finish(0x10212f,.58,.145,.98)
 if(skyLight?.localView)for(const layer of [paint,glass]){
  layer.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{localView:skyLight.localView,sunAxis:skyLight.lightDir,sunset:skyLight.warm,rainCover:skyLight.storm,daylight:skyLight.day})
   shader.fragmentShader='uniform samplerCube localView; uniform vec3 sunAxis; uniform float sunset,rainCover,daylight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 rvMirror=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,normal),viewMatrix);
    float rvEdge=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.);
    float rvWarm=sunset*(1.-rainCover*.9);
    float rvSun=clamp(dot(rvMirror,sunAxis),0.,1.);
    float rvBand=exp(-abs(rvMirror.y-.048)*19.);
    vec3 rvLight=mix(vec3(.45,.7,.99),vec3(1.,.3,.052),rvWarm);
    vec3 localColor=textureCube(localView,rvMirror).rgb;
    outgoingLight=outgoingLight*.79+localColor*(.125+.43*rvEdge);
    outgoingLight+=rvLight*(.035+.24*rvEdge)*rvBand*(.58+daylight);
    outgoingLight+=rvLight*rvWarm*(rvEdge*(.026+.13*rvSun)+pow(rvSun,92.)*.62+pow(rvEdge,3.)*.28);
    #include <opaque_fragment>
   `)
  }
 }
 return {paint,glass,chrome:finish(0xcdd8dd,.89,.18,.45),trim:finish(0x17202a,.28,.38,.2)}
}
export function curve(points,radius){
 return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),Math.max(18,points.length*2),radius,10)
}

// Each station defines height, half-width, rear and front limits.
// Interpolate all four dimensions along the body, including the roof crown.
export function loft(rows,power=.51){
 function sample(t){
  const f=t*(rows.length-1),i=Math.min(Math.floor(f),rows.length-2),s=f-i
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)]
  return b.map((v,k)=>v+.5*s*((c[k]-a[k])+s*((2*a[k]-5*v+4*c[k]-d[k])+s*(3*(v-c[k])+d[k]-a[k]))))
 }
 return (u,v)=>{
  const [y,w,rear,nose]=sample(v)
  const theta=u*2*Math.PI
  const pow=x=>Math.sign(x)*Math.pow(Math.abs(x),power)
  return [w*pow(Math.sin(theta)),y,rear+(nose-rear)*(.5-.5*pow(Math.cos(theta)))]
 }
}
// Clip the indexed skin and bridge its open edges to the inner wheel well.
// Both bumper trim and body use the same swept tyre clearance.
export const axles=[-1.34,1.31]
export function openWells(g,add,trim,liner,center=.332,clearance=.402,wheels=axles){
 const xyz=Array.from(g.attributes.position.array),index=g.index.array
 const kept=[],edges=new Map(),walls=[]
 const distance=(y,z)=>Math.hypot(Math.max(0,y-center),z-wheels[+(z>0)])-clearance
 const gaps=Array.from({length:xyz.length/3},(_,i)=>distance(xyz[i*3+1],xyz[i*3+2]))
 function split(a,b){
  const key=Math.min(a,b)*gaps.length+Math.max(a,b)
  if(edges.has(key))return edges.get(key)
  const t=gaps[a]/(gaps[a]-gaps[b]),idx=xyz.length/3
  for(let k=0;k<3;k++)xyz.push(T.MathUtils.lerp(xyz[a*3+k],xyz[b*3+k],t))
  edges.set(key,idx);return idx
 }
 for(let i=0;i<index.length;i+=3){
  const poly=[],cut=[]
  for(let j=0;j<3;j++){
   const a=index[i+j],b=index[i+(j+1)%3]
   if(gaps[a]>=0)poly.push(a)
   if((gaps[a]<0)!==(gaps[b]<0)){
    const id=split(a,b);poly.push(id);cut.push(id)
   }
  }
  for(let j=2;j<poly.length;j++)kept.push(poly[0],poly[j-1],poly[j])
  if(liner&&cut.length===2){
   const [a,b]=cut.map(id=>xyz.slice(id*3,id*3+3))
   const inner=([x,y,z])=>[Math.sign(x)*.52,y,z]
   walls.push(...a,...b,...inner(a),...inner(a),...b,...inner(b))
  }
 }
 if(liner){
  const well=new T.BufferGeometry()
  well.setAttribute('position',new T.Float32BufferAttribute(walls,3));well.computeVertexNormals()
  add(well,0x11141a)
 }
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(kept)
 g.deleteAttribute('normal');g.computeVertexNormals()
 return g
}
export function coachwork(add,{paint,trim,glass,chrome},compact=false,style='sedan'){
 // One continuous skin from the lower bumper over the rear shoulders
 // to the roof. Glass follows the very same surface as the paint.
 const raised=style==='suv',short=style==='hatch'
 const rows=[[.19,.74,-1.99,1.88],[.235,.854,-2.081,1.986],
 [.31,.913,-2.135,2.043],[.37,.934,-2.15,2.07],
 [.45,.95,-2.165,2.094],[.52,.949,-2.153,2.09],
 [.595,.943,-2.13,2.07],[.73,.95,-2.115,2.04],
 [.83,.948,-2.10,1.99],[.902,.93,-2.074,1.84],
 [.947,.897,-2.009,1.55],[.974,.867,-1.872,1.27],
 [.992,.847,-1.737,1.142],[1.014,.832,-1.633,1.07],
 [1.15,.785,-1.39,.855],[1.32,.716,-1.101,.576],[1.413,.676,-.897,.392],
 [1.467,.62,-.688,.23],[1.489,.53,-.55,.135],[1.507,.34,-.438,.025],[1.514,.001,-.22,-.217]]
 if(short||raised){
  const extra=raised?.143:0
  rows.splice(9,12,[.914,.942,-2.08,1.84],[.97,.921,-2.058,1.55],[.993,.906,-2.045,1.27],
   [1.01,.89,-2.029,1.142],[1.042,.862,-2.01,1.07],[1.204+extra*.4,.821,-1.934,.868],
   [1.39+extra*.7,.778,-1.824,.651],[1.512+extra,.744,-1.741,.491],[1.563+extra,.699,-1.622,.384],
   [1.59+extra,.62,-1.478,.26],[1.604+extra,.39,-1.28,.109],[1.61+extra,.001,-.6,-.599])
 }
 // Compact notchback with a tall passenger cell and short, high deck.
 if(style==='sedan'&&!compact){
  rows.splice(9,12,[.918,.937,-2.086,1.84],[.972,.91,-2.044,1.55],[1.005,.88,-1.958,1.27],
   [1.028,.851,-1.807,1.142],[1.05,.836,-1.713,1.07],[1.197,.789,-1.49,.842],
   [1.367,.73,-1.22,.541],[1.474,.686,-.999,.353],[1.522,.633,-.803,.177],
   [1.548,.545,-.64,.09],[1.565,.355,-.539,-.015],[1.571,.001,-.27,-.268])
 }
 const skin=loft(rows)
 const canopy=(u,v)=>skin(u,(12+8*v)/20)
 const segments=compact?72:224
 const body=openWells(surface(segments,compact?40:100,skin),add,trim,true)
 // Average normals across the seam at the centre of the boot.
 const normals=body.attributes.normal
 for(let i=0;i<(segments+1)*(compact?41:101);i+=segments+1){
  const n=new T.Vector3().fromBufferAttribute(normals,i).add(new T.Vector3().fromBufferAttribute(normals,i+segments)).normalize()
  for(const j of [i,i+segments])normals.setXYZ(j,n.x,n.y,n.z)
 }
 add(body,paint)
 // Wrap glass around the cabin, leaving painted pillars and rubber seals.
 // Tall bodies get a higher sill and a deeper roof edge, so the glass stays in proportion.
 const [level,reach]=raised?[.334,.136]:short?[.316,.16]:[.305,.181]
 function windowPatch(mid,span){
  for(const inset of [0,.014]){
   add(surface(compact?18:42,compact?10:22,(u,v)=>{
    let h=v*2-1,x=u*2-1
    const a=mid+x*(span-inset*.26)*(1-.08*h**8)
    const [px,y,z]=canopy(a,level+h*(reach-inset)*(1-.075*x**10))
    const scale=inset?1.008:1.004
    return [px*scale,y,z*scale]
   }),inset?glass:trim)
  }
 }
 windowPatch(0,.108);windowPatch(.5,.12)
 for(let s of [1,-1]){
  windowPatch(s*.25,raised?.09:.096)
  add(curve([[s*.835,1.006,-.16],[s*.765,1.207,-.16],[s*.668,1.414,-.16]],.024),trim)
 }
 // Trace door gaps, shoulders and rocker mouldings along the actual loft.
 if(!compact&&!short&&!raised)for(const side of [-1,1]){
  const panel=(u,v)=>{
   const [x,y,z]=skin(u*side,v)
   return [x*1.003,y,z*1.002]
  }
  const line=(r,material,fn)=>add(curve(Array.from({length:39},(_,i)=>fn(i/38)),r),material)
  // The superellipse parameter is nonlinear near the doors. Work in
  // physical wheelbase coordinates so no trim spans the open wheel arches.
  const flank=(z,v)=>{
   const end=skin(0,v)[2],nose=skin(.5,v)[2]
   const f=(nose+end-2*z)/(nose-end)
   return panel(Math.acos(Math.sign(f)*Math.abs(f)**(1/.51))/(2*Math.PI),v)
  }
  for(const [z,slant] of [[-.86,-.034],[-.138,-.022],[.83,-.035]])
   line(.004,trim,t=>flank(z+slant*t,.168+t*.425))
  line(.0045,trim,t=>flank(-.86+t*1.69,.17))
  line(.005,chrome,t=>flank(-1.26+2.14*t,.586))
  line(.004,chrome,t=>flank(-.947+1.862*t,.28))
  line(.009,trim,t=>flank(-.92+1.80*t,.151))
  for(const offset of [0,.5])line(.007,trim,t=>panel(offset+.118*t,.277))
 }
 // Mold the dark lower trim directly onto the bumper.
 add(openWells(surface(segments,compact?4:16,(u,v)=>{
  const [x,y,z]=skin(u,v*.142)
  return [x*1.005,y,z*1.004]
 }),add,trim,false),trim)
 return skin
}







