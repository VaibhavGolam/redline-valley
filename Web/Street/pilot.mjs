import {step,start,wrap,footprint} from '../drive.mjs'
import {nodes,roads,nearest,solidsAt,ground,shore} from '../Blackwater/network.mjs'
import {push} from '../Blackwater/movement.mjs'
import {overlap} from '../Blackwater/traffic.mjs'
const {sin,cos,atan2,hypot,min,max,abs,sqrt,ceil}=Math
// Computer drivers use the same car physics as the player.
export function pilot(vehicle,x,z,a,v=0){
 const p=Object.assign(start(),{x,z,a,v,vehicle,wet:0,tune:null,safe:null,keys:{},stuck:0,y:ground(x,z)})
 return p
}
export function closest(x,z){
 const near=nearest(x,z)
 if(near.edge)return near.t<near.edge.d/2?near.edge.a:near.edge.b
 let best=nodes[0],d=Infinity
 for(const n of nodes){const q=(n.x-x)**2+(n.z-z)**2;if(q<d){d=q;best=n}}
 return best
}
// Shortest way to one node from everywhere within `limit` metres of it.
export function flow(goal,limit=900){
 const far=new Map([[goal.id,0]]),next=new Map(),queue=[goal]
 for(let i=0;i<queue.length;i++){
  const n=queue[i],d=far.get(n.id)
  for(const e of n.links){
   const m=e.a===n?e.b:e.a,q=d+e.d
   if(q<limit&&q<(far.get(m.id)??Infinity)-.01){far.set(m.id,q);next.set(m.id,n);queue.push(m)}
  }
 }
 return {next,far}
}
// Can one point see another? Buildings and hills block the view. Trees and poles do not.
export function sees(x,z,X,Z){
 const d=hypot(X-x,Z-z),n=ceil(d/5),y=ground(x,z)+1.5,Y=ground(X,Z)+1.2
 for(let i=1;i<n;i++){
  const t=i/n,u=x+(X-x)*t,v=z+(Z-z)*t
  if(i%2===0&&ground(u,v)>y+(Y-y)*t+1.4)return false
  for(const b of solidsAt(u,v))if(b.rx>1.6&&abs(u-b.x)<b.rx&&abs(v-b.z)<(b.rz??b.rx))return false
 }
 return true
}
export function steer(p,x,z,speed,dt){
 const err=wrap(atan2(x-p.x,z-p.z)-p.a),k=p.keys
 // Back out after pushing against something.
 if(abs(p.v)<1.2&&speed>3&&!p.reverse)p.stuck+=dt;else if(!p.reverse)p.stuck=max(0,p.stuck-dt*2)
 if(p.stuck>1.1&&!p.reverse){p.reverse=1.5;p.stuck=0;p.tries=(p.tries||0)+1}
 if(p.reverse){
  p.reverse=max(0,p.reverse-dt)
  k.w=false;k.s=true;k[' ']=false;k.axis=max(-1,min(1,err*1.6))||.01
  return
 }
 if(p.v>8)p.tries=0
 const limit=speed/(1+max(0,abs(err)-.35)*1.6)
 k.axis=max(-1,min(1,-err*2.4+p.yaw*.0))||.001
 k.w=p.v<limit;k.s=p.v>limit+2.2;k[' ']=false
}
export const advance=(p,dt)=>step(p,p.keys,dt)
// Bodies push each other apart. `cost` decides the damage.
export const soft=(p,impact)=>{const d=min(.05,impact*.0035);p.v*=1-min(.3,impact*.012);p.damage=min(1,p.damage+d);return d}
export function bump(a,b,costA=soft,costB=soft){
 if((a.x-b.x)**2+(a.z-b.z)**2>30||abs((a.y||0)-(b.y||0))>2.5)return 0
 const hit=overlap(a.x,a.z,a.a,...footprint(a),b.x,b.z,b.a,...footprint(b))
 if(!hit)return 0
 const va=[sin(a.a)*a.v+cos(a.a)*a.lat,cos(a.a)*a.v-sin(a.a)*a.lat],vb=[sin(b.a)*b.v+cos(b.a)*b.lat,cos(b.a)*b.v-sin(b.a)*b.lat]
 const close=max(0,(va[0]-vb[0])*hit.x+(va[1]-vb[1])*hit.z)
 const share=(p,nx,nz,v,cost,mass)=>{
  // Move into the other body's frame, so two cars at the same speed barely touch.
  const kick=close*mass
  p.x+=nx*hit.depth*mass;p.z+=nz*hit.depth*mass
  p.v+=(nx*sin(p.a)+nz*cos(p.a))*kick;p.lat+=(nx*cos(p.a)-nz*sin(p.a))*kick
  if(close>1.4&&!p.cooldown){
   const f=nx*sin(p.a)+nz*cos(p.a),s=nx*cos(p.a)-nz*sin(p.a),side=s<0?1:-1,end=f<0?1:-1,force=min(1,close/14)
   p.contact={x:p.x,z:p.z,a:p.a,side,end,force,impact:close};p.cooldown=.4
   const i=(side>0?2:0)+(end>0?1:0);p.dents[i]=min(1,p.dents[i]+force*.2+cost(p,close))
  }
 }
 share(a,-hit.x,-hit.z,va,costA,b.fixed?1:.5);if(!b.fixed)share(b,hit.x,hit.z,vb,costB,.5)
 return close
}
// A racing line: evenly spaced points with a safe speed at each one.
export function line(path,loop,lane=0){
 const raw=path.map((n,i)=>{
  const a=path[i?i-1:loop?path.length-1:0],b=path[i<path.length-1?i+1:loop?0:i],d=hypot(b.x-a.x,b.z-a.z)||1
  return {x:n.x+(b.z-a.z)/d*lane,z:n.z-(b.x-a.x)/d*lane}
 })
 if(loop)raw.push(raw[0])
 const pts=[];let left=0
 for(let i=1;i<raw.length;i++){
  const a=raw[i-1],b=raw[i],d=hypot(b.x-a.x,b.z-a.z)
  while(left<d){pts.push({x:a.x+(b.x-a.x)*left/d,z:a.z+(b.z-a.z)*left/d});left+=4}
  left-=d
 }
 const n=pts.length,at=i=>loop?pts[(i+n*4)%n]:pts[max(0,min(n-1,i))]
 // Round the corners a little, the way a driver would.
 for(let k=0;k<3;k++){
  const old=pts.map(q=>({...q}))
  for(let i=loop?0:1;i<(loop?n:n-1);i++){const a=old[(i+n-1)%n],b=old[(i+1)%n];pts[i].x=(a.x+b.x+2*old[i].x)/4;pts[i].z=(a.z+b.z+2*old[i].z)/4}
 }
 for(let i=0;i<n;i++){
  const a=at(i-3),b=at(i),c=at(i+3),h=wrap(atan2(c.x-b.x,c.z-b.z)-atan2(b.x-a.x,b.z-a.z)),R=hypot(c.x-a.x,c.z-a.z)/2/max(.004,abs(h))
  pts[i].v=min(58,sqrt(9.6*R));pts[i].a=atan2(c.x-a.x,c.z-a.z)
 }
 for(let k=0;k<(loop?2:1);k++)for(let i=n-1;i>=0;i--){const q=at(i+1);pts[i].v=min(pts[i].v,sqrt(q.v*q.v+2*6.2*4))}
 pts.at=at;pts.loop=loop;pts.length_m=n*4
 return pts
}
// Follow a racing line. `f.i` is the closest point. Returns the target for steer().
export function chase(f,pts,skill=1,offset=0){
 const n=pts.length
 let best=Infinity,k=f.i
 for(let j=-4;j<14;j++){const q=pts.at(f.i+j),d=(q.x-f.p.x)**2+(q.z-f.p.z)**2;if(d<best){best=d;k=f.i+j}}
 if(!pts.loop)k=max(0,min(n-1,k))
 f.gone+=k-f.i;f.i=pts.loop?(k+n)%n:k;f.wide=sqrt(best)
 const q=pts.at(f.i+2+Math.round(f.p.v*.16)),s=pts.at(f.i+1)
 return {x:q.x+cos(q.a)*offset,z:q.z-sin(q.a)*offset,v:s.v*skill}
}
