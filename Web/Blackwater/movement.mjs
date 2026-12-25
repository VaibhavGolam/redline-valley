import {nearest,solidsAt,shore,onSpan,ground,extent,checkpoints,spawn,descent,bore} from './network.mjs'
import {area} from './regions.mjs'
import {onRunway} from './plan.mjs'
const {sin,cos,min,max,abs,hypot}=Math
// Jump ramps in the current town, set by the challenges. The high end is at `long` metres.
export const ramps=[]
function wedge(x,z){
 for(const r of ramps){
  const u=(x-r.x)*r.dx+(z-r.z)*r.dz,v=(x-r.x)*r.dz-(z-r.z)*r.dx
  if(u>0&&u<r.long&&abs(v)<r.wide/2+.35)return {r,u,h:u<r.long/2?r.high*.72*u/r.long:r.high*(.36+1.28*(u/r.long-.5))}
 }
 return null
}
export function recover(p){
 const safe=p.safe||spawn
 Object.assign(p,safe,{air:null,vy:0,v:0,yaw:0,lat:0,slope:0,crossSlope:0,roll:0,pitch:0,steer:0,gear:1,gas:0,drift:0,skid:0,kick:0,lock:0,shift:0,run:null,off:false})
}
function crossed(p,ox,oz,e){
 const dx=p.x-e.a.x,dz=p.z-e.a.z
 if(abs(dx)>8||abs(dz)>8||abs(dx*e.dz-dz*e.dx)>6)return false
 return dx*e.dx+dz*e.dz>=0&&(ox-e.a.x)*e.dx+(oz-e.a.z)*e.dz<0
}
function gate(p,ox,oz){
 if(p.run&&((p.road!==descent.name||p.off)&&p.time-p.run.lastRoad>3||p.time-p.run.start>600)){
  p.run=null;p.event='Back in free roam';return
 }
 if(p.run&&p.road===descent.name&&!p.off)p.run.lastRoad=p.time
 // The starting arch always restarts the clock, including during a run.
 const i=crossed(p,ox,oz,checkpoints[0])?0:p.run?.next
 if(i===undefined||i&&!crossed(p,ox,oz,checkpoints[i]))return
 if(!i){
  p.run={start:p.time,lastRoad:p.time,next:1}
  p.event=descent.name+' · Clock started'
 }else if(i===checkpoints.length-1){
  p.result=p.time-p.run.start;p.run=null
 }else {
  p.run.next++;p.event=descent.name+' · Gate '+i+' / 3'
 }
}
// Resolve the normal velocity at each contact. The tangent is retained, including in reverse.
export function push(p,nx,nz,depth,cost){
 p.x+=depth*nx;p.z+=depth*nz
 const forward=sin(p.a)*nx+cos(p.a)*nz,side=cos(p.a)*nx-sin(p.a)*nz
 const impact=-(p.v*forward+p.lat*side)
 if(impact<=0)return
 if(impact>1&&!p.cooldown){
  const force=min(1,impact/12),end=forward<0?1:-1,s=side<0?1:-1
  p.contact={x:p.x,z:p.z,a:p.a,side:s,end,force,impact}
  p.cooldown=.45
  const i=(s>0?2:0)+(end>0?1:0)
  p.dents[i]=min(1,p.dents[i]+force*.24+cost(p,impact))
 }
 const normal=min(0,p.v*forward+p.lat*side)
 p.v-=forward*normal;p.lat-=side*normal
 p.yaw*=.82
}
export function freeStep(p,ox,oz,w,l,dt,cost){
 const sn=sin(p.a),cs=cos(p.a),radius=w+.025
 // Three discs sweep the car's footprint across walls, roadside props and the shoreline.
 for(const u of [l-w,w-l,0]){
  let x=p.x+sn*u,z=p.z+cs*u
  for(const b of solidsAt(x,z)){
   let dx=x-b.x,dz=z-b.z,r=radius
   if(b.round)r+=b.rx
   else{dx-=max(-b.rx,min(b.rx,dx));dz-=max(-b.rz,min(b.rz,dz))}
   const d=hypot(dx,dz)
   if(d<r&&d>1e-6){
    push(p,dx/d,dz/d,r-d,cost);x=p.x+sn*u;z=p.z+cs*u
   }
  }
  const gap=shore(x,z)
  if(gap<radius&&!onSpan(x,z)){
   const dx=shore(x+.1,z)-shore(x-.1,z),dz=shore(x,z+.1)-shore(x,z-.1),m=hypot(dx,dz)||1
   push(p,dx/m,dz/m,radius-gap,cost)
  }
  // Between the tunnel walls the map edge is open.
  const tube=bore(x,z)
  if(tube){
   if(tube.u>-1&&abs(tube.v)>6.85-radius){
    const {e,v}=tube,s=v>0?-1:1
    push(p,s*e.dz,-s*e.dx,abs(v)-6.85+radius,cost);x=p.x+sn*u;z=p.z+cs*u
   }
   continue
  }
  for(const [v,nx,nz] of [[x,1,0],[z,0,1]])if(abs(v)>extent-radius){
   push(p,-Math.sign(v)*nx,-Math.sign(v)*nz,abs(v)-extent+radius,cost)
  }
 }
 const road=nearest(p.x,p.z)
 const runway=!area&&onRunway(p.x,p.z)
 p.off=road.gap>0&&!runway
 p.road=runway?'Runway 09':road.gap<2?road.edge.name:'Cross country'
 let floor=runway?.035:ground(p.x,p.z,road.gap)
 const lip=ramps.length?wedge(p.x,p.z):null
 // Driving into the tall end is a wall.
 if(lip&&!p.lip&&!p.air&&lip.h>.55){
  push(p,lip.r.dx,lip.r.dz,min(1.2,lip.r.long-lip.u+.05),cost)
 }else{
  if(lip)floor+=lip.h
  if(p.air){
   p.vy-=9.81*dt;p.y+=p.vy*dt
   if(p.y<=floor){
    const d=hypot(p.x-p.air.x,p.z-p.air.z)
    p.landed={d,x:p.air.x,z:p.air.z,drop:-p.vy};p.pitch=.05;p.air=null;p.vy=0;p.y=floor
   }
  }else if(p.lip&&!lip&&p.v>6){
   p.air={x:p.x,z:p.z};p.vy=p.v*sin(p.slope);p.y+=p.vy*dt
  }else p.y=floor
  p.lip=!!lip&&!p.air
 }
 const f=(x,z)=>ground(x,z,p.off?undefined:-1)
 const grade=(f(p.x+sn*1.65,p.z+cs*1.65)-f(p.x-sn*1.65,p.z-cs*1.65))/3.3
 p.crossSlope=Math.atan(max(-.28,min(.28,(f(p.x+cs,p.z-sn)-f(p.x-cs,p.z+sn))/2)))
 if(p.air)p.slope=max(-.12,p.slope-dt*.24)
 else p.slope=Math.atan(max(-.6,min(.6,grade+(lip?(lip.u<lip.r.long/2?.72:1.28)*lip.r.high/lip.r.long:0))))
 if(road.dist<road.edge?.width-1.4&&!p.cooldown&&p.v>1){
  const e=road.edge
  const dir=e.dx*sn+e.dz*cs>0?1:-1
  if(!p.safe||hypot(p.x-p.safe.x,p.z-p.safe.z)>10){
   p.safe={x:road.x,z:road.z,y:p.y,a:Math.atan2(dir*e.dx,dir*e.dz)}
  }
 }
 p.s=p.travel+=hypot(p.x-ox,p.z-oz)
 if(p.time||p.travel>.001)p.time+=dt
 gate(p,ox,oz)
}
