import {valleys} from './valleys.mjs'
import {collisionCost,wrap} from '../drive.mjs'

const {sin,cos,atan2,min,max,hypot,abs}=Math
// Clockwise or counter-clockwise circuits use the same road links as free roam.
export function loop(t){
 const {w,i}=t
 const points=[
  [[-150,0],[0,0],[0,200],[-w,200],[-w,0],[-150,0]],
  [[-150,0],[200,0],[200,200],[-200,200],[-200,-100],[0,-100],[0,0],[-150,0]],
  [[-150,0],[w,0],[w,200],[0,200],[0,-100],[-200,-100],[-200,0],[-150,0]],
  [[-150,0],[100,0],[100,-200],[w,-200],[w,200],[0,200],[0,100],[-200,100],[-200,0],[-150,0]],
  [[-150,0],[0,0],[0,200],[w,200],[w,-200],[-w,-200],[-w,0],[-150,0]]
 ][i]
 // Subdivide the longer stretches so missing a corner cannot skip a district.
 const path=[]
 let length=0
 for(let k=1;k<points.length;k++){
  const [x,z]=points[k-1],[X,Z]=points[k],delta=hypot(X-x,Z-z),n=Math.ceil(delta/150)
  for(let j=0;j<n;j++){
   path.push({x:t.x+x+(X-x)*j/n,z:t.z+z+(Z-z)*j/n,a:atan2(X-x,Z-z),s:length,len:delta/n})
   length+=delta/n
  }
 }
 const last=path.at(-1)
 path.push({...path[0],a:last.a,s:length,len:0})
 return {kind:'circuit',city:t,path,title:valleys[i][3]+' GP',region:i,count:3,who:3+i,
  line:'Beat the three rivals. Pass each yellow gate in order and brake for the sharp turns. Win 600 credits on your first victory.',
  from:t.s-150,to:t.s-150,dir:1,hour:[16.6,17.9,11.3,18.5,16][i],wet:i===3?.31:0,length}
}
function pointAlong(r,s){
 const j=r.path.findIndex(q=>q.s>s)
 const a=r.path[j<=0?r.path.length-2:j-1]
 return [a.x+sin(a.a)*(s-a.s),a.z+cos(a.a)*(s-a.s)]
}
export function streetRace(r){
 const {city:t,path}=r
 const state={r,remaining:r.length,elapsed:0,started:false,pressure:0,rank:r.count+1,next:1,bots:[]}
 for(let i=0;i<r.count;i++)state.bots.push({index:i,v:0,distance:5+i*6,lane:i%2?2.16:-2.2,s:r.from})
 const position=(b,d)=>{
  const [x,z]=pointAlong(r,b.distance),[ax,az]=pointAlong(r,b.distance-6),[bx,bz]=pointAlong(r,b.distance+6)
  const a=atan2(bx-ax,bz-az)
  b.urban={x:(ax+bx+2*x)/4+cos(a)*b.lane,y:t.y,z:(az+bz+2*z)/4-sin(a)*b.lane,slope:0,a}
  b.s=t.s+b.urban.x-t.x
 }
 state.bots.forEach(position)
 state.tick=(p,dt)=>{
  if(!state.started&&p.gas<.05&&abs(p.v)<.2&&!p.time)return
  state.started=true;state.elapsed+=dt
  let q=path[state.next],a=path[state.next-1]
  const dist=hypot(p.x-q.x,p.z-q.z)
  if(dist<(state.next===path.length-1?7:12)){
   if(++state.next===path.length)return true
   a=q;q=path[state.next]
  }
  const progress=a.s+min(a.len,max(0,(p.x-a.x)*sin(a.a)+(p.z-a.z)*cos(a.a)))
  state.remaining=r.length-progress
  state.rank=1
  for(const b of state.bots){
   let turn=Infinity
   for(let j=1;j<path.length-1;j++){
    if(path[j].a!==path[j-1].a)turn=min(turn,abs(path[j].s-b.distance))
   }
   let pace=min(18.5+t.i*.75-b.index*.62,6.5+turn*.31)
   const gap=progress-b.distance
   if(abs(gap)<19&&hypot(p.x-b.urban.x,p.z-b.urban.z)<20){
    const offset=(p.x-b.urban.x)*cos(b.urban.a)-(p.z-b.urban.z)*sin(b.urban.a)
    if(abs(offset)<2.5)b.lane+=(offset>0?-1:1)*dt*2.3
    if(abs(offset)<1.8&&abs(gap)<4&&hypot(p.x-b.urban.x,p.z-b.urban.z)<4.4){
     if(!p.cooldown){collisionCost(p,abs(b.v-p.v));p.cooldown=.6}
     if(gap>0)pace=min(pace,max(0,p.v-1))
     else p.v=min(b.v,p.v)
    }
   }
   b.lane=min(3.8,max(-3.8,b.lane))
   b.v+=min(4.4*dt,max(-11*dt,pace-b.v));b.distance+=b.v*dt
   position(b)
   if(b.distance>progress)state.rank++
   if(b.distance>=r.length)return 'A rival took the chequered flag. Brake early and follow the gold line.'
  }
  if(abs(p.s-t.s)>t.radius)return 'You left the city circuit.'
 }
 return state
}
export function raceHud(state,p,gate){
 const {r,next}=state,q=r.path[next],last=r.path[next-1]
 const turn=wrap(last.a-q.a),d=hypot(q.x-p.x,q.z-p.z)
 const away=abs(wrap(atan2(q.x-p.x,q.z-p.z)-p.a))>2
 gate.position.set(q.x,r.city.y,q.z);gate.rotation.y=last.a+Math.PI
 const dir=away?'Turn back':next===r.path.length-1?'Finish':abs(turn)<.1?'Straight':turn>0?'Right':'Left'
 return dir+' / '+Math.round(d)+' m   ·   Gate '+next+' / '+(r.path.length-1)
}
export function raceMap(ctx,{r,next,bots}){
 ctx.save()
 ctx.beginPath()
 for(const q of r.path)ctx.lineTo(q.x,q.z)
 ctx.strokeStyle='#ffb94d';ctx.lineWidth=9;ctx.stroke()
 for(const q of [r.path[next],...bots.map(b=>b.urban)]){
  ctx.beginPath();ctx.arc(q.x,q.z,q.s===undefined?8:14,0,2*Math.PI)
  ctx.fillStyle=q.s===undefined?'#ff464c':'#ffed96';ctx.fill();ctx.strokeStyle='#292431';ctx.lineWidth=3;ctx.stroke()
 }
 ctx.restore()
}

