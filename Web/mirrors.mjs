import * as T from 'three'

// Each lens gets its own rear-facing perspective, horizontally reversed.
export function mirrors(root,scene){
 const views=[]
 function lens(parent,side,w,h,z,rounded=false){
  const target=new T.WebGLRenderTarget(side?256:480,side?128:128)
  const camera=new T.PerspectiveCamera(side?34:21,w/h,.13,1750)
  const shape=new T.Shape()
  if(side&&!rounded)shape.absellipse(0,0,w/2,h/2,0,2*Math.PI,false,0)
  else{
   const x=w/2,y=h/2,r=rounded?.023:.012
   shape.moveTo(-x+r,-y);shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r)
   shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);shape.lineTo(-x+r,y)
   shape.quadraticCurveTo(-x,y,-x,y-r);shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y)
  }
  const g=new T.ShapeGeometry(shape,32),uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,.5-uv.getX(i)/w,.5+uv.getY(i)/h)
  const face=new T.Mesh(g,new T.MeshBasicMaterial({map:target.texture,toneMapped:false}))
  face.position.z=z;face.rotation.y=Math.PI;parent.add(face)
  views.push({side,camera,target,face})
 }
 let tick=0,last=false
 const water=scene.children.find(m=>m.isWater)
 const frustum=new T.Frustum(),matrix=new T.Matrix4()
 function render(renderer,inside,cam){
  if(cam){cam.updateMatrixWorld();frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))}
  const all=inside!==last||tick===0
  last=inside
  const prior=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate
  const before=water?.onBeforeRender
  if(water)water.onBeforeRender=()=>{}
  renderer.shadowMap.autoUpdate=false
  if(scene.matrixWorldAutoUpdate)root.updateWorldMatrix(true,true)
  root.visible=false
  try{
   for(const {side,camera,target,face} of views){
    if(!side&&!inside)continue
    if(!all&&(inside?tick%3!==side+1:tick%20!==(side+1)*5))continue
    if(cam&&!all&&!frustum.intersectsObject(face))continue
    const reach=scene.userData.slim||scene.userData.eco?380:1750
    if(camera.far!==reach){camera.far=reach;camera.updateProjectionMatrix()}
    face.getWorldPosition(camera.position)
    camera.rotation.set((side?-.126:-.069)+root.rotation.x,root.rotation.y-side*.28,0,'YXZ')
    renderer.setRenderTarget(target);renderer.render(scene,camera)
   }
  }finally{
   renderer.setRenderTarget(prior);renderer.shadowMap.autoUpdate=auto
   root.visible=true;if(water)water.onBeforeRender=before
  }
  tick++
 }
 let studio
 function preview(enabled){
  for(const {face,target} of views){
   if(enabled){
    studio??=new T.MeshStandardMaterial({color:0x97abc2,metalness:.16,roughness:.24})
    face.userData.road=face.material;face.material=studio
   }else if(face.userData.road)face.material=face.userData.road
  }
 }
 return {lens,render,preview}
}
