import * as T from 'three'

// A single local environment for the clearcoat and glass of all nearby cars.
// The showroom is static. On the road, spread cubemap refreshes over frames.
export function reflections(renderer,scene){
 const target=new T.WebGLCubeRenderTarget(128,{generateMipmaps:false,minFilter:T.LinearFilter})
 const probe=new T.CubeCamera(.36,1800,target)
 const lake=scene.children.find(m=>m.isWater)
 const sky=scene.userData.skylight
 sky.localView={value:target.texture}
 let face=0,frame=0,previous='',last=new T.Vector3()
 return (p,mode,light)=>{
  const key=mode==='menu'?mode:mode==='settings'?mode+sky.day.value+p.wet:'drive'
  const full=previous!==key||Math.hypot(p.x-last.x,p.z-last.z)>100
  if(!full&&(mode!=='drive'||++frame%(light?12:5)))return
  previous=key
  const hidden=scene.children.filter(m=>m.visible&&m.userData.reflectiveCar)
  const auto=renderer.shadowMap.autoUpdate,prior=renderer.getRenderTarget(),before=lake?.onBeforeRender
  if(lake)lake.onBeforeRender=()=>{}
  hidden.forEach(m=>m.visible=false)
  renderer.shadowMap.autoUpdate=false
  try{
   const reach=mode!=='drive'?1800:light?170:600
   if(probe.children[0].far!==reach)for(const c of probe.children){c.far=reach;c.updateProjectionMatrix()}
   probe.position.set(p.x,p.y+1.24,p.z)
   last.copy(probe.position)
   if(full)probe.update(renderer,scene)
   else{
    probe.updateMatrixWorld()
    renderer.setRenderTarget(target,face)
    renderer.render(scene,probe.children[face])
    face=(face+1)%6
   }
  }finally{
   renderer.setRenderTarget(prior);renderer.shadowMap.autoUpdate=auto
   hidden.forEach(m=>m.visible=true)
   if(lake)lake.onBeforeRender=before
  }
 }
}
