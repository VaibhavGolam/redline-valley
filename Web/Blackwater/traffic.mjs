import {swap} from '../lod.mjs'
import {model,horn} from '../traffic.mjs'
import {collisionCost,footprint} from '../drive.mjs'
import {directions} from './map.mjs'
import {area,xy} from './regions.mjs'
import {world} from './plan.mjs'
import {nodes,junctions,level,spawn,nearest,solidsAt} from './network.mjs'
import {push} from './movement.mjs'
const {sin,cos,atan2,hypot,min,max,abs,sqrt}=Math
// Connected road circuits with two-way left-hand lanes. Keep the timed pass clear.
// The six circuits of a town, as corner points.
function tour(i){
 if(!area)return [
  [[816,660],[958,600],[975,775],[876,756]],
  [[420,556],[420,660],[564,660],[564,556]],
  [[492,692],[492,788],[636,788],[636,692]],
  [[600,628],[780,628],[780,724],[600,724]],
  [[306,556],[291,692],[378,692],[420,692],[420,556]],
  [[520,296],[688,255],[783,255],[950,435],[581,286]]
 ][i]
 // Two circuits serve the main street, one in each direction.
 const {xs,ys}=area
 if(i<2){
  const stops=xs?[[xs[0],ys[2]],[xs.at(-1),ys[2]],[xs.at(-1),ys[0]],[xs[0],ys[0]]]:
   // Return around the ring. Doubling back beside Hill Street overlaps the lanes.
   [[655,404],[735,404],[839,404],[878,500],[749,640],[620,500]]
  return i?stops.reverse():stops
 }
 if(!xs)return i%2?[[749,360],[878,500],[749,640],[620,500]]:[[749,430],[685,500],[749,561],[815,500]]
 const x=xs[i%3],X=xs.at(-1-(i%2)),z=ys[i%2],Z=ys.at(-1),path=[[x,z],[X,z],[X,Z],[x,Z]]
 return i%2?path.reverse():path
}
export const loop=i=>trace(tour(i))
function trace(stops){
 const path=[]
 for(let i=0;i<stops.length;i++){
  const node=uv=>{const [x,z]=area?xy(uv):world(uv);return nodes.find(n=>n.x===x&&n.z===z)}
  const end=node(stops[(i+1)%stops.length]),{next}=directions(end)
  for(let n=node(stops[i]);n!==end;n=next[n.id])path.push(n)
 }
 return path
}
function circuit(stops){
 const path=trace(stops),lanes=[],size=path.length
 // City traffic keeps to the outer of two lanes. Ease over where the road changes width.
 const own=path.map((n,i)=>{const w=(n.links.find(e=>e.a===path[(i+1)%size]||e.b===path[(i+1)%size])||n.links[0]).width;return w>7.5?w*.71:2.75})
 const side=own.map((_,i)=>{let t=0;for(let k=-4;k<=4;k++)t+=own[(i+k+size)%size];return t/9})
 for(let i=0;i<path.length;i++){
  const n=path[i],a=path[(i+path.length-1)%path.length],b=path[(i+1)%path.length]
  const r=side[i]/Math.max(.01,hypot(b.x-a.x,b.z-a.z))
  lanes.push({x:n.x+r*(b.z-a.z),z:n.z-r*(b.x-a.x)})
 }
 const smoothed=lanes.map(({x,z},i)=>{
  const a=lanes[(i+lanes.length-1)%lanes.length],b=lanes[(i+1)%lanes.length]
  return {x:(a.x+b.x+2*x)/4,z:(a.z+b.z+2*z)/4}
 })
 return smoothed.map((n,i)=>{
  const b=smoothed[(i+1)%lanes.length],dx=b.x-n.x,dz=b.z-n.z
  return {...n,dx,dz,len:hypot(dx,dz),a:atan2(dx,dz)}
 })
}
// Half-width and half-length of each vehicle.
const sizes={car:[1.05,2.05],truck:[1.3,3],bike:[.45,1],scooter:[.45,1]}
// How deep two oriented boxes overlap, and the way out for the second one.
export function overlap(x,z,a,w,l,X,Z,A,W,L){
 const dx=X-x,dz=Z-z,C=abs(cos(a-A)),S=abs(sin(a-A))
 let best=null
 for(const [ux,uz,reach] of [[sin(a),cos(a),l+L*C+W*S],[cos(a),-sin(a),w+W*C+L*S],[sin(A),cos(A),L+l*C+w*S],[cos(A),-sin(A),W+w*C+l*S]]){
  const d=dx*ux+dz*uz,depth=reach-abs(d)
  if(depth<=0)return null
  if(!best||depth<best.depth)best={depth,x:d<0?-ux:ux,z:d<0?-uz:uz}
 }
 return best
}
const ease=t=>{t=max(0,min(1,t));return t*t*(3-2*t)}
// Sideways shift from the lane, positive towards the middle of the road.
function shift({from,off,s0,s1,s2,s3},t){
 return t<s2?from+(off-from)*ease((t-s0)/(s1-s0)):off*(1-ease((t-s2)/(s3-s2)))
}
// Junctions a few metres apart share one crossing, so nobody stops between them.
function findCrossings(){
 const crossings=[]
 for(const n of junctions){
  const near=crossings.filter(c=>c.some(m=>hypot(m.x-n.x,m.z-n.z)<27))
  for(const c of near)crossings.splice(crossings.indexOf(c),1)
  crossings.push([n,...near.flat()])
 }
 return crossings
}
// Find the stretches of a lane which pass through a crossing.
function crossingsOn(route,crossings){
 let length=0
 for(const n of route){n.at=length;length+=n.len}
 route.length_m=length;route.visits=[]
 const samples=[]
 for(const n of route)for(let i=0,k=Math.ceil(n.len);i<k;i++){
  const x=n.x+n.dx*i/k,z=n.z+n.dz*i/k
  samples.push({x,z,a:n.a,at:n.at+n.len*i/k,c:crossings.find(c=>c.some(m=>hypot(m.x-x,m.z-z)<m.reach))})
 }
 const first=samples.findIndex((q,i)=>!q.c&&samples[(i+1)%samples.length].c)
 let visit
 for(let i=1;i<=samples.length;i++){
  const q=samples[(first+i)%samples.length]
  if(!q.c){visit=null;continue}
  if(visit?.crossing!==q.c)route.visits.push(visit={crossing:q.c,from:q.at,span:0,lane:[]})
  visit.lane.push(q);visit.span=(q.at-visit.from+length)%length
 }
}
const checked=new Map()
// Vehicles from the same entry simply follow each other. Others conflict if the lanes touch.
function conflicts(a,b){
 if(a===b||a.crossing!==b.crossing)return false
 if(!checked.has(a))checked.set(a,new Map())
 const known=checked.get(a)
 if(!known.has(b)){
  const p=a.lane[0],q=b.lane[0]
  known.set(b,!(hypot(p.x-q.x,p.z-q.z)<1.6&&cos(p.a-q.a)>.8)&&a.lane.some(p=>b.lane.some(q=>hypot(p.x-q.x,p.z-q.z)<3.1)))
 }
 return known.get(b)
}
export function localTraffic(scene){
 const work=plotTraffic(scene)
 for(;;){const {done,value}=work.next();if(done)return value}
}
// Meshes can be handed over from the last town.
export function* plotTraffic(scene,meshes=[]){
 const crossings=findCrossings(),loops=[]
 const plot=Array.from({length:6},(_,i)=>()=>circuit(tour(i)))
 for(const make of plot){const route=make();yield;crossingsOn(route,crossings);loops.push(route);yield}
 const fleet=[],extras=[]
 let count=26,delay=0,tick=0,parked=0
 for(let i=0;i<26;i++){
  const kind=['car','truck','car','bike','scooter'][i%5],route=loops[i%loops.length],mesh=meshes[i]||model(kind)
  if(!meshes[i])yield
  scene.add(mesh);mesh.visible=false;mesh.castShadow=mesh.receiveShadow=true
  let initial=Math.floor(((.11+.194*Math.floor(i/6)+(area?i%6*.059:0))%1)*route.length)
  if(area){
   if(i<2){
    const score=n=>hypot(n.x-spawn.x+(i?65:101),n.z-spawn.z)
    initial=route.reduce((best,n,k)=>score(n)<score(route[best])?k:best,0)
   }
   for(let j=0;j<route.length;j++){
    const n=route[initial]
    if(hypot(n.x-spawn.x,n.z-spawn.z)>19&&fleet.every(f=>hypot(n.x-f.route[f.initial].x,n.z-f.route[f.initial].z)>14))break
    initial=(initial+1)%route.length
   }
  }
  fleet.push({mesh,kind,route,initial,speed:kind==='truck'?10:13,r:kind==='truck'?2.29:kind==='car'?1.8:.85})
 }
 function reset(){
  for(const f of fleet){f.i=f.initial;f.s=f.wait=f.go=0;f.target=f.pass=null;f.off=0;f.front=null;f.forPlayer=f.backing=false;f.holds=[];f.v=f.speed;f.a=f.route[f.i].a;f.mesh.visible=false;f.x=f.route[f.i].x;f.z=f.route[f.i].z}
 }
 reset()
 // Vehicles switched on mid-drive join clear of the player, junctions and each other.
 function enter(f,p,others){
  const arr=f.route,total=arr.length_m
  let best=f.i,far=-1
  for(let k=0;k<arr.length;k++){
   const i=(f.i+k)%arr.length,n=arr[i],d=hypot(n.x-p.x,n.z-p.z)
   if(d<=far||others.some(o=>hypot(n.x-o.x,n.z-o.z)<14))continue
   if(arr.visits.some(v=>(n.at-v.from+7+total)%total<v.span+14))continue
   best=i;far=d
   if(d>60)break
  }
  const n=arr[best]
  Object.assign(f,{i:best,s:0,wait:0,go:0,target:null,pass:null,off:0,front:null,backing:false,forPlayer:false,braking:false,holds:[],v:f.speed,x:n.x,z:n.z,a:n.a})
 }
 // The point u metres along the lane from a vehicle, moved sideways by off.
 function along(f,u,off=0){
  const arr=f.route
  let i=f.i,at=f.s+u
  while(at<0){i=(i+arr.length-1)%arr.length;at+=arr[i].len}
  while(at>=arr[i].len){at-=arr[i].len;i=(i+1)%arr.length}
  const n=arr[i],k=at/n.len,a=arr[(i+arr.length-1)%arr.length],b=arr[(i+1)%arr.length]
  // Blend the direction between bends, so a shifted path has no jumps.
  const turn=k<.5?atan2(sin(a.a-n.a),cos(a.a-n.a))*(.5-k):atan2(sin(b.a-n.a),cos(b.a-n.a))*(k-.5)
  const h=n.a+turn
  return {x:n.x+n.dx*k-cos(h)*off,z:n.z+n.dz*k+sin(h)*off,a:h}
 }
 // Where a point lies relative to the lane ahead of a vehicle.
 function locate(f,x,z,reach){
  let best=null,near=8
  for(let u=-12;u<reach;u+=1){
   const q=along(f,u),d=hypot(x-q.x,z-q.z)
   if(d<near){near=d;best={d:u+(x-q.x)*sin(q.a)+(z-q.z)*cos(q.a),off:-(x-q.x)*cos(q.a)+(z-q.z)*sin(q.a),a:q.a}}
  }
  return best
 }
 const ZONE=24
 const behind=(f,o)=>{
  const dx=o.x-f.x,dz=o.z-f.z,d=dx*sin(f.a)+dz*cos(f.a)
  return d<0&&d>-45&&abs(dx*cos(f.a)-dz*sin(f.a))<3&&cos(o.a-f.a)>.3
 }
 // Is this vehicle waiting in the queue behind f, even around a corner?
 function queued(f,o){
  for(let k=0;o&&k<8;k++,o=o.front)if(o===f)return true
  return false
 }
 // Find a safe way around the parked player, or return nothing and keep waiting.
 function route(f,p){
  const others=fleet.filter((o,j)=>j<count&&o!==f)
  if(others.some(o=>o.pass))return
  const at=locate(f,p.x,p.z,34)
  if(!at)return
  const [half,long]=sizes[f.kind],C=abs(cos(p.a-at.a)),S=abs(sin(p.a-at.a))
  const wide=.95*C+2.1*S+half,deep=2.1*C+.95*S+long
  // Approaching traffic must have room to stop outside the passing zone.
  for(const o of others){
   if(o.v<.5||cos(o.a-at.a)>-.3)continue
   const q=locate(f,o.x,o.z,at.d+ZONE+30)
   if(q&&q.d>-6)return
  }
  // Take every junction in the zone, so nobody turns into it.
  const total=f.route.length_m,here=f.route[f.i].at+f.s,locks=new Set()
  for(const v of f.route.visits){
   const d=(v.from-here+1.5*total)%total-total/2
   if(d<at.d+ZONE+3&&d+v.span>-long)locks.add(v.crossing)
  }
  if(others.some(o=>!behind(f,o)&&!queued(f,o)&&o.holds.some(h=>locks.has(h.crossing))))return
  const stopped=others.filter(o=>o.v<.5&&abs(o.x-f.x)<50&&abs(o.z-f.z)<50)
  const passed=at.d+deep<0
  const ways=passed?[f.off]:[.32,.6,1,1.5].flatMap(gap=>[at.off+wide+gap,at.off-wide-gap]).filter(o=>o<8.2-half&&o>half-2.9).sort((a,b)=>abs(a)-abs(b))
  for(const off of ways)for(const late of [0,.8,1.6]){
   const s1=passed?.01:at.d-deep+late,s0=max(0,s1-9),s2=passed?.02:max(s1,at.d+deep-late*.5)
   if(!passed&&(s1<1||1.5*abs(off-f.off)>1.05*(s1-s0)))continue
   const pass={from:f.off,off,s0,s1,s2,s3:s2+9,t:0,locks,a:at.a}
   if(clear(f,pass,p,stopped))return pass
  }
 }
 function pose(f,pass,t){
  const off=shift(pass,t),q=along(f,t-pass.t,off)
  q.a-=atan2(shift(pass,t+.2)-shift(pass,t-.2),.4)
  return q
 }
 function clear(f,pass,p,stopped){
  const [half,long]=sizes[f.kind]
  for(let t=0;t<pass.s3+1;t+=.7){
   const q=pose(f,pass,t)
   if(overlap(q.x,q.z,q.a,half+.2,long+.2,p.x,p.z,p.a,.95,2.1))return false
   if(nearest(q.x,q.z).gap>.25-half)return false
   for(const b of solidsAt(q.x,q.z))if(hypot(max(0,abs(b.x-q.x)-b.rx),max(0,abs(b.z-q.z)-(b.rz??b.rx)))<half+.1)return false
   for(const o of stopped)if(overlap(q.x,q.z,q.a,half+.1,long+.1,o.x,o.z,o.a,...sizes[o.kind]))return false
  }
  return true
 }
 // Is there room to roll back a little and make space to steer out?
 function canReverse(f){
  const [half,long]=sizes[f.kind],q=along(f,-1.6),rear=f.route[f.i].at+f.s-long-1.6,total=f.route.length_m
  if(f.route.visits.some(v=>!f.holds.includes(v)&&(rear-v.from+total)%total<v.span))return false
  return !fleet.some((o,j)=>j<count&&o!==f&&overlap(q.x,q.z,q.a,half,long,o.x,o.z,o.a,...sizes[o.kind]))
 }
 function decide(f,i,p,n,ahead){
  const arr=f.route
  let target=f.speed/(1+1.4*Math.abs(sin(ahead.a-n.a)))
  const [half,long]=sizes[f.kind],free=target
  let front=null,space=99
  // Follow the lane ahead, including its bends, instead of a straight line.
  function avoid(x,z,a,wide,deep,other){
   if(abs(x-f.x)>32||abs(z-f.z)>32)return
   for(let k=0,at=-f.s;at<26;k++){
    const m=arr[(f.i+k)%arr.length],ux=m.dx/m.len,uz=m.dz/m.len,u=x-m.x,w=z-m.z,d=u*ux+w*uz
    if(k||d>f.s){
     const c=max(0,min(m.len,d)),turn=a-m.a,C=abs(cos(turn)),S=abs(sin(turn))
     if(hypot(u-c*ux,w-c*uz)<half+wide*C+deep*S+.2){
      // Last resort for a jam nobody can leave. One crossing vehicle at a time.
      if(other&&f.wait>25&&f.go>0&&(other.go<=0||i<fleet.indexOf(other))&&other.v<.5&&cos(turn)<.8)return
      // Leave room behind the player to steer around.
      const free=at+c-long-deep*C-wide*S,gap=max(0,free-(other?1.2:6))
      if(free<space){space=free;front=other||p}
      target=min(target,gap*1.2,sqrt(10*gap));return
     }
    }
    at+=m.len
   }
  }
  f.backing=false
  if(f.pass){
   // Follow the planned path and stop before anything that enters it.
   target=min(target,6);f.forPlayer=false
   for(let u=.5;u<13;u+=.7){
    const q=pose(f,f.pass,f.pass.t+u)
    const blocked=overlap(q.x,q.z,q.a,half+.05,long+.05,p.x,p.z,p.a,.95,2.1)||fleet.some((o,j)=>j<count&&o!==f&&!behind(f,o)&&overlap(q.x,q.z,q.a,half+.05,long+.05,o.x,o.z,o.a,...sizes[o.kind]))
    if(blocked){const gap=max(0,u-1);target=min(target,gap*1.2,sqrt(10*gap));break}
   }
  }else{
   avoid(p.x,p.z,p.a,.95,2.1)
   f.forPlayer=target<free
   // Oncoming traffic waits while someone passes the player.
   const passing=fleet.find((o,j)=>j<count&&o.pass)
   if(passing&&abs(p.x-f.x)<75&&abs(p.z-f.z)<75){
    const q=locate(f,p.x,p.z,70),room=q?q.d-long-ZONE:-9
    if(room>-2&&cos(q.a-passing.pass.a)<0)target=min(target,max(0,room)*1.2,sqrt(10*max(0,room)))
   }
  }
  for(let j=0;j<count;j++)if(i!==j&&!f.pass)avoid(fleet[j].x,fleet[j].z,fleet[j].a,...sizes[fleet[j].kind],fleet[j])
  // Police cars and anything else that shares the road.
  if(!f.pass)for(const o of extras)avoid(o.x,o.z,o.a,.95,2.1,o)
  // Reserve the next crossing before entering, or wait at its edge.
  const here=n.at+f.s,total=arr.length_m
  f.holds=f.holds.filter(v=>(here-v.from+long+20+total)%total<v.span+2*long+20)
  for(const v of arr.visits){
   if(f.holds.includes(v))continue
   const ahead=(v.from-here-long+1.5*total)%total-total/2
   if(ahead>20||ahead< -v.span-2*long)continue
   const busy=ahead>-1&&fleet.some((o,j)=>j!==i&&j<count&&(o.pass?.locks.has(v.crossing)||o.holds.some(h=>conflicts(v,h))))
   if(!busy||f.wait>25&&f.go>0)f.holds.push(v)
   else{
    // Stop short of the edge, so creeping up during a long wait never counts as entering.
    const room=max(0,ahead-.7)
    target=min(target,room*1.2,sqrt(10*room))
   }
  }
  f.front=front===p?null:front
  // Roll back when stopped too close, and let the queue behind do the same.
  if(!f.pass&&f.v<.5&&(front===p&&parked>2.5&&space<5.2||front?.backing&&space<2.8)&&canReverse(f)){f.backing=true;return -1.2}
  return target
 }
 function update(p,dt,audio){
  delay-=dt;tick++
  parked=abs(p.v)<.5?parked+dt:0
  // A queue behind the player is not a jam. It clears once the player moves.
  const held=fleet.some((f,i)=>i<count&&f.forPlayer&&f.v<.5)
  for(let i=0;i<count;i++){
   const f=fleet[i],arr=f.route
   let n=arr[f.i]
   if(f.s<0){f.i=(f.i+arr.length-1)%arr.length;n=arr[f.i];f.s+=n.len}
   if(f.s>=n.len){f.s-=n.len;f.i=(f.i+1)%arr.length;n=arr[f.i]}
   const dx=n.dx/n.len,dz=n.dz/n.len
   const ahead=arr[(f.i+2)%arr.length]
   // Movement is updated every step. Each driver looks around on every fourth.
   if(f.target===null||(tick+i)%4===0)f.target=decide(f,i,p,n,ahead)
   // Go around the player when parked. Plan again if something blocks the way.
   if((tick+i)%30===0&&abs(f.v)<.6&&(f.pass?f.target<.3:f.forPlayer&&parked>2.5)){
    const old=f.pass
    f.pass=null;f.pass=route(f,p)||old
    if(f.pass!==old)f.target=decide(f,i,p,n,ahead)
   }
   const target=f.target
   f.go-=dt
   if(f.v>2||held)f.wait=f.go=0
   else if(f.v<.5&&(f.wait+=dt)>2.5+i*.06&&f.go<-1)f.go=3.5
   f.braking=target<f.v-1||target<.5
   f.v+=max(-8*dt,min(2.4*dt,target-f.v));f.s+=f.v*dt
   f.x=n.x+dx*f.s;f.z=n.z+dz*f.s
   f.a=n.a+atan2(sin(ahead.a-n.a),cos(ahead.a-n.a))*.25
   if(f.pass){
    f.pass.t+=f.v*dt
    if(f.pass.t>=f.pass.s3){f.pass=null;f.off=0}
    else{
     const q=pose(f,f.pass,f.pass.t)
     f.off=shift(f.pass,f.pass.t);f.x=q.x;f.z=q.z
     // Steer along the path. Blend with normal lane steering at both ends.
     f.a+=atan2(sin(q.a-f.a),cos(q.a-f.a))*min(ease(f.pass.t),ease(f.pass.s3-f.pass.t))
    }
   }
   const dist=hypot(p.x-f.x,p.z-f.z)
   if(dist<18&&f.braking&&f.forPlayer&&delay<0){horn(audio,f.kind,.075);delay=5}
   if(dist<5){
    const [w,l]=footprint(p),r=f.r+(w+l)*.5
    if(f.pass||parked){
     // Vehicles pass close to a parked player, so use the real body shapes.
     const hit=overlap(f.x,f.z,f.a,...sizes[f.kind],p.x,p.z,p.a,w,l)
     if(hit){push(p,hit.x,hit.z,hit.depth,collisionCost);f.v=0}
    }else if(dist<r&&dist>.01){
     push(p,(p.x-f.x)/dist,(p.z-f.z)/dist,r-dist,collisionCost);f.v=0
    }
   }
  }
 }
 function draw(p,night){
  fleet.forEach((f,i)=>{
   const m=f.mesh
   m.visible=i<count&&hypot(f.x-p.x,f.z-p.z)<310
   if(!m.visible)return
   const near=hypot(f.x-p.x,f.z-p.z);swap(m,near,24);m.castShadow=near<75
   const grade=(level(f.z+cos(f.a),f.x+sin(f.a))-level(f.z-cos(f.a),f.x-sin(f.a)))*.5
   m.position.set(f.x,level(f.z,f.x),f.z);m.rotation.set(-Math.atan(grade),f.a,0,'YXZ')
   m.children[0].visible=f.braking||night>.32;m.children[1].visible=night>.25
  })
 }
 return {fleet,extras,draw,update,reset,density(n,p){
  n=min(n,fleet.length)
  if(p)for(let i=count;i<n;i++)enter(fleet[i],p,fleet.slice(0,i))
  count=n
 }}
}
