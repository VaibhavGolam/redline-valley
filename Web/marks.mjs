import * as T from 'three'
// Fixed capacity tyre strips so long sessions don't grow the scene.
export function tyreMarks(scene){
 const g=new T.BufferGeometry(),coords=new T.BufferAttribute(new Float32Array(600*2*6*3),3)
 coords.setUsage(T.DynamicDrawUsage);g.setAttribute('position',coords)
 const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0x241f1c,transparent:true,opacity:.45,side:T.DoubleSide,depthWrite:false}))
 scene.add(m);m.frustumCulled=false
 let previous,index=0
 return (p,hand)=>{
  const burn=p.burn>.35
  if(burn&&!previous)previous={y:p.y,slope:p.slope,x:p.x-.32*Math.sin(p.a),z:p.z-.32*Math.cos(p.a),a:p.a}
  if(!burn&&(Math.abs(p.v)<4||!(hand&&Math.abs(p.v)>7||p.wheelSlip>.44||Math.abs(p.lat)>2.3||p.brake&&Math.abs(p.yaw)>.4))){previous=null;return}
  if(previous&&Math.hypot(previous.x-p.x,previous.z-p.z)<.19)return
  const strip=(q,u)=>[q.x+u*Math.cos(q.a)-1.34*Math.sin(q.a),q.y+.025-1.34*q.slope,q.z-u*Math.sin(q.a)-1.34*Math.cos(q.a)]
  if(previous&&Math.abs(previous.y-p.y)<1&&Math.hypot(previous.x-p.x,previous.z-p.z)<3){
   for(let u of p.vehicle==='bike'?[0]:[-.837,.837]){
    const a=strip(previous,u-.1),b=strip(previous,u+.1),c=strip(p,u-.1),d=strip(p,u+.1)
    coords.array.set([...a,...b,...c,...c,...b,...d],index)
    index=(index+18)%coords.array.length
   }
   coords.needsUpdate=true
  }
  previous={y:p.y,slope:p.slope,x:p.x,z:p.z,a:p.a}
 }
}
