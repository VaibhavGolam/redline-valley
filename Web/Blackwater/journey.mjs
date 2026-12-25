import * as T from 'three'
import {visit,planning,forget,exits,bore,MID} from './network.mjs'
import {key,mouths} from './regions.mjs'
import {construct} from './scene.mjs'
import {plotTraffic} from './traffic.mjs'
const {hypot,sin,cos,PI}=Math
// Keeps the current town and builds the next one a few milliseconds at a time while
// the player approaches a tunnel. The change happens half way through the tunnel,
// where both ends look the same.
export function journey(scene,asphalt,water){
 const kept=new Map()
 let now,job=null
 function* build(id,from,meshes){
  yield* planning()
  const root=new T.Group();root.userData=scene.userData;root.visible=!from;scene.add(root)
  const town={id,root,update:null,traffic:null,used:performance.now()}
  town.update=yield* construct(root,asphalt,water)
  if(from){
   town.traffic=yield* plotTraffic(scene,meshes())
   const mouth=mouths(id).find(m=>m.to===from)
   yield* town.update.prepare(mouth.x,mouth.z)
  }
  return town
 }
 function advance(budget){
  const back=visit(job.id),until=performance.now()+budget
  let step
  try{do step=job.work.next();while(!step.done&&performance.now()<until)}finally{visit(back)}
  if(step.done){kept.set(job.id,step.value);job=null}
 }
 function drop(town){
  kept.delete(town.id);forget(town.id);scene.remove(town.root)
  town.root.traverse(m=>{
   if(m.isInstancedMesh)m.dispose()
   m.geometry?.dispose()
   if(m.material?.map&&m.material.map.isCanvasTexture)m.material.map.dispose()
  })
 }
 {
  const work=build(key,null)
  let step;do step=work.next();while(!step.done)
  now=step.value;kept.set(key,now)
 }
 return {
  update:(...args)=>now.update(...args),
  get id(){return now.id},
  get busy(){return job?.id||null},
  adopt(traffic){now.traffic=traffic},
  // Start on the next town early. Work faster when the tunnel is close.
  tick(p){
   let best=null,near=950
   for(const e of exits){
    const d=hypot(p.x-e.x,p.z-e.z)
    if(d<near){near=d;best=e}
   }
   if(!job&&best&&!kept.has(best.to))job={id:best.to,work:build(best.to,now.id,()=>now.traffic.fleet.map(f=>f.mesh))}
   if(job)advance(near<260?9:4)
   const tube=bore(p.x,p.z)
   p.tunnel=tube&&tube.u>3?tube.e:null
   if(!tube||tube.u<MID)return null
   // Over the line: finish anything left, then move the car to the same spot in the other tunnel.
   const {e}=tube,from=now.id
   while(job&&!kept.has(e.to))advance(60)
   if(!kept.has(e.to)){job={id:e.to,work:build(e.to,from,()=>now.traffic.fleet.map(f=>f.mesh))};while(job)advance(60)}
   now.root.visible=false;now.used=performance.now()
   for(const f of now.traffic.fleet)f.mesh.visible=false
   visit(e.to);now=kept.get(e.to);now.root.visible=true;now.update.wake()
   const there=exits.find(q=>q.to===from),turn=there.a+PI-e.a,c=cos(turn),s=sin(turn)
   const shift=(q,lift=true)=>{
    const x=q.x-e.x-e.dx*MID,z=q.z-e.z-e.dz*MID
    q.x=there.x+there.dx*MID+x*c+z*s;q.z=there.z+there.dz*MID+z*c-x*s
    q.a+=turn;if(lift&&q.y!==undefined)q.y+=there.y-e.y
    return q
   }
   shift(p);p.safe=null;p.run=null;p.event=null;p.tunnel=there
   while(kept.size>3)drop([...kept.values()].filter(t=>t!==now).sort((a,b)=>a.used-b.used)[0])
   return {from,to:now.id,turn,shift,traffic:now.traffic}
  }
 }
}
