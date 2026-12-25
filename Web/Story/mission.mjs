import {angle,L,at} from '../track.mjs'
import {start,collisionCost,wrap,footprint} from '../drive.mjs'
const {min,max,abs,sign,sin,cos}=Math
export const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
export const instructions=r=>({
 race:'Finish first against '+r.count+(r.count>1?' racers':' rival'),
 escape:'Reach safety before the chase meter fills',
 trial:'Cross the finish before time runs out',
 stop:'Brake to under 12 km/h within 25 m of the marker',
 tail:'Keep the gold car 12–110 m ahead. Follow it to the marker',
 delivery:'Deliver with less than '+Math.round(r.maxDamage*100)+'% new damage',
 drift:'Earn '+r.score+' drift points before the finish',
 roam:'Explore the pass. Open Menu to return to the safehouse'
})[r.kind]
export function place(r,damage){
 const p=start(r.from)
 p.side=2.15*r.dir
 const [x,z]=at(p.s)
 p.x=x+cos(p.a)*p.side;p.z=z-sin(p.a)*p.side
 if(r.dir<0){p.a+=Math.PI;p.slope*=-1}
 p.damage=damage
 return p
}
export function mission(r,heat,initial=0){
 const {dir,kind}=r,chase=kind==='escape',tail=kind==='tail'
 const bots=Array.from({length:r.count},(_,i)=>({
  index:i,lane:(i%2?2.12:-2.12)*dir,
  s:r.from+dir*(chase?-12-i*6:tail?44:7*i),v:0
 }))
 let nextHorn=1
 const state={r,bots,started:false,elapsed:0,pressure:0,drift:0,remaining:r.length,rank:1,gap:44,damage:0}
 function tick(p,dt,honk){
  if(!state.started){
   if(p.gas<.05&&abs(p.v)<.2&&!p.time)return
   state.started=true
  }
  state.elapsed+=dt
  state.remaining=(r.to-p.s)*dir
  let close=0
  state.rank=1
  for(const b of bots){
   const i=b.index,distance=(p.s-b.s)*dir
   const bend=abs(wrap(angle(b.s+dir*34)-angle(b.s+dir*4)))
   let speed=(r.pace-i*.47)*max(.68,1-bend*.63)
   let lane=(i%2?2.12:-2.12)*dir
   if(chase){
    speed=min(40,22+heat*.074+max(-4,distance*.18)-i*.67)
    if(distance<18)lane=i===0?max(-3,min(3,p.side)):(i%2?3:-3)
    if(distance<5.2+i*3.7)speed=min(speed,max(0,abs(p.v)-.7))
    if(distance<14)close++
   }else if(tail){
    speed=min(speed,max(0,(r.to+45-b.s)*dir*.8))
    if(b.s*dir>p.s*dir+82)speed*=.8
   }else if(abs(distance)<22&&abs(b.lane-p.side)<2.5)lane=p.side>0?-2.35:2.35
   if(!chase&&!tail){
    for(const other of bots){
     const gap=(other.s-b.s)*dir
     if(gap>0&&gap<8&&abs(b.lane-other.lane)<2)speed=min(speed,other.v)
    }
   }
   b.lane+=min(1,dt*2)*(lane-b.lane)
   b.v+=max(-10*dt,min((chase?6.4:4.5)*dt,speed-b.v))
   b.s+=dir*dt*b.v
   const ahead=(b.s-p.s)*dir
   if(chase){
    if(ahead> -4.7-i*4.35){b.s=p.s-dir*(4.7+i*4.35);b.v=min(b.v,abs(p.v))}
   }else if(tail)state.gap=ahead
   else{
    const [width,length]=footprint(p),space=length+1.95
    if(abs(ahead)<space&&abs(b.lane-p.side)<width+.85){
     const impact=abs(p.v-b.v)
     if(impact>3&&!p.cooldown){collisionCost(p,impact);p.cooldown=.6}
     if(ahead>0&&abs(ahead)>space*.65){
      const correction=(ahead-space)*dir
      p.x+=sin(angle(p.s))*correction;p.z+=cos(angle(p.s))*correction;p.s+=correction;p.v=min(p.v,b.v)
     }else if(ahead<0&&abs(ahead)>space*.65){
      b.s=p.s-dir*space;b.v=min(b.v,abs(p.v))
     }else b.lane=p.side>0?-2.4:2.4
    }
    if(ahead>0)state.rank++
    if((b.s-r.to)*dir>=0&&ahead>0)return 'A rival got to the line first.'
   }
  }
  if(chase){
   if(state.elapsed>nextHorn&&abs(p.s-bots[0].s)<58){honk?.();nextHorn=state.elapsed+2.7}
   state.pressure=max(0,state.pressure+dt*(close&&abs(p.v)<15?.16+heat*.0008:-.21))
   if(state.pressure>=1)return 'The convoy boxed you in. Keep moving when they close the gap.'
  }
  if(tail){
   const seen=state.gap<12,lost=state.gap>110
   state.pressure=max(0,state.pressure+dt*(seen||lost?.21+heat*.00055:-.35))
   if(state.pressure>=1||state.gap< -4)return seen?'You blew your cover. Drop back.':'You lost the escort. Stay within 110 m.'
  }
  state.remaining=(r.to-p.s)*dir
  if(kind==='drift'&&p.drift>.35&&abs(p.v)>7)state.drift+=p.drift*dt*abs(p.v)*4
  state.damage=max(0,p.damage-initial)
  if(r.limit&&state.elapsed>r.limit)return 'Time ran out before you reached the marker.'
  if(r.maxDamage&&state.damage>=r.maxDamage)return 'The cargo was damaged in transit.'
  if(p.s<=0||p.s>=L)return kind==='roam'?true:'End of the pass. Stay on the marked route.'
  if(kind==='stop'){
   if(abs(state.remaining)<=25&&abs(p.side)<7&&abs(p.v)<3.33)return true
   if(state.remaining< -105)return 'You passed the stop. Brake before the amber gate.'
  }else if(state.remaining<=0&&abs(p.side)<7){
   if(kind==='drift'&&state.drift<r.score)return 'Only '+Math.floor(state.drift)+' points. Use the handbrake on bends.'
   if(tail&&state.gap<12)return 'The escort spotted you at the gate.'
   return true
  }
 }
 return Object.assign(state,{tick})
}
export const roam={title:'Five Valley Pass',kind:'roam',count:0,length:17800,dir:1,from:100,to:17900,hour:15,wet:0,region:0,who:0}

