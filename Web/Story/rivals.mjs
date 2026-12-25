import * as T from 'three'
import {vehicle} from '../car.mjs'
import {start} from '../drive.mjs'
import {location} from './sites.mjs'
import {angle,grade} from '../track.mjs'

// Keep a garage of race-ready cars. The shells, paint, wheels and brake lights
// are the same models used by the player. Each starting grid has a distinct build.
const grid=[
 ['e30',[5,2,2,2,0]],['hatch',[1,3,1,1,0]],['suv',[3,1,2,2,0]],['sedan',[7,2,1,1,0]]
]
export function rivals(scene){
 const pool=new Map()
 function clear(){for(const v of pool.values())v.root.visible=false}
 function assign(b,r){
  const type=(b.index+(r.kind==='tail'?0:r.region))%grid.length
  const id=grid[type][0],key=id+(r.police?'-patrol':'')
  if(!pool.has(key)){
   const v=vehicle(scene,id,false)
   v.pose=start();v.pose.vehicle=id;v.root.visible=false
   if(r.police){
    v.blues=[]
    const y=id==='suv'?1.97:id==='hatch'?1.62:id==='e30'?1.434:1.57
    for(const side of [-1,1]){
     const lamp=new T.Mesh(new T.BoxGeometry(.48,.112,.24),new T.MeshBasicMaterial({color:side<0?0xff1527:0x208dff}))
     lamp.position.set(side*.245,y,0)
     v.root.add(lamp);v.blues.push(lamp)
    }
   }
   pool.set(key,v)
  }
  const v=b.racer=pool.get(key)
  v.apply(r.police?[b.index%2?6:2,1,1,1,0]:grid[type][1])
  v.pose.spin=v.pose.rearSpin=0
 }
 function draw(b,r,night,t,dt,visible){
  const {racer:v}=b,q=v.pose
  v.root.visible=visible
  if(!visible)return
  if(b.urban){Object.assign(q,b.urban)}
  else{
   ;[q.x,q.y,q.z]=location(b.s,b.lane)
   q.a=angle(b.s)+(r.dir<0?Math.PI:0)
   q.slope=r.dir*Math.atan(grade(b.s))
  }
  q.wet=r.wet;q.brake=+(q.v>b.v+.02);q.v=b.v;q.spin+=dt*b.v/.34;q.rearSpin=q.spin
  v.update(q,false,q.a,0,0,dt,Math.max(night,r.kind==='escape'?.6:0))
  v.blues?.forEach((l,i)=>l.visible=(Math.floor(t*6)+b.index)%2===i)
 }
 return {assign,clear,draw}
}
