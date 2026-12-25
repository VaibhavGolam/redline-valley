import {baseTune} from './parts.mjs'
import {fleet,wheelOf} from './fleet.mjs'
import {slide,letGo} from './slide.mjs'
const sizes={skynix:[.925,2.18],sedan:[.89,1.98],bike:[.43,1.06],suv:[1.02,2.19],hatch:[.89,1.69]}
export const footprint=p=>fleet[p.vehicle]?.size||sizes[p.vehicle]||sizes.sedan
import {cityStep,townAt} from './Story/streets.mjs'
import {gravel} from './Story/valleys.mjs'
import {spawn} from './Blackwater/network.mjs'
import {freeStep} from './Blackwater/movement.mjs'
import {blackwater,undercover,at,angle,L,height,grade,ghat} from './track.mjs'
const {sin,cos,abs,min,max,sign,exp}=Math
const clamp=(x,n)=>min(n,max(-n,x))
function ramp(x,a,b){
 const u=max(0,min(1,(x-a)/(b-a)))
 return u*u*(3-2*u)
}
export const wrap=x=>Math.atan2(sin(x),cos(x))
export const follow=(a,b,k,dt)=>a+(b-a)*(1-exp(-k*dt))
export function start(s=0){
 const [x,z]=at(s),a=angle(s)
 return {wall:0,handbrake:false,lock:0,pressure:0,drift:0,slip:0,damage:0,shock:0,y:height(s),slope:Math.atan(grade(s)),x:x+2.15*cos(a),z:z-2.15*sin(a),s,a,v:0,lat:0,yaw:0,steer:0,gas:0,brake:0,gear:1,manual:false,rpm:900,shift:0,roll:0,pitch:0,time:0,lap:0,travel:0,spin:0,rearSpin:0,wheelSlip:0,burn:0,skid:0,swing:0,charge:0,idle:0,kick:0,reverseHold:0,contact:null,cooldown:0,dents:[0,0,0,0],...(blackwater?{...spawn,s:0,road:'Lake Drive'}:{})}
}
// RPM per metre/second. The first four sedan ratios meet the full-throttle
// shift line at the requested road speeds. Fifth runs out near 190 km/h.
const standard=[131,355,225,165,135,115,98]
const shiftRPM=5850
const shiftPoint=p=>p.vehicle==='hatch'?6370:shiftRPM
const sedan=[131,...[30,60,80,98].map(kmh=>3.6*shiftRPM/kmh),3.6*6490/190]
const skynix=[131,409,268,198,152,109]
const sets=new Map([sedan,skynix,standard].map(r=>[r,[r,...[1,2,3].map(l=>r.map((v,i)=>i?v*(1+l*[0,-.032,-.014,.002,.008,-.022,-.022][i]):v))]]))
const shortFirst=p=>!p.vehicle||p.vehicle==='sedan'||p.vehicle==='e30'
export const gearbox=p=>sets.get(shortFirst(p)?sedan:p.vehicle==='skynix'?skynix:standard)[p.tune?.box||0]
export const label=p=>p.gear<0?'N':p.gear===0?'R':(p.manual?'M':'D')+p.gear
export function selectGear(p,g){
 const ratios=gearbox(p)
 if(!Number.isInteger(g)||g< -1||g>5)return false
 if((g===0&&p.v>.45)||(g>0&&(p.v<-.45||p.v*ratios[g]>6600)))return false
 p.manual=true
 if(g!==p.gear){p.shift=.34*(p.tune||baseTune).shift;p.gas=0;p.gear=g}
 return true
}
export function automatic(p){
 p.manual=false;p.reverseHold=0;p.gas=0
 p.gear=p.v<-.45?0:1
 const ratios=gearbox(p)
 while(p.gear>0&&p.gear<ratios.length-1&&p.v*ratios[p.gear]>=shiftPoint(p))p.gear++
}
// Scale impact energy with approach speed and normal closing velocity.
export function collisionCost(p,normal){
 const speed=abs(p.v),severity=min(1,normal/19)
 const loss=min(.8,(.06+.41*min(1,speed/30)**2)*(.35+.65*severity)+.22*severity)
 p.v*=1-loss
 const damage=min(1,severity*(.22+.72*min(1,speed/30)**2))
 p.damage=min(1,p.damage+damage);p.shock=1.25
 p.lost=Math.round(speed*loss*3.6)
 p.drift=0;p.charge=p.kick=0;letGo(p)
 return damage
}
export function step(p,k,d){
 if(p.finished)return
 // Nothing to push against in the air.
 if(p.air)k={}
 const incline=blackwater?Math.tan(p.slope):grade(p.s)*cos(p.a-angle(p.s))
 const city=undercover&&townAt(p.s)
 const dirt=undercover&&!city&&gravel(p.s)
 const tune=p.tune||baseTune
 const car=fleet[p.vehicle],wet=p.wet||0,bike=p.vehicle==='bike',suv=p.vehicle==='suv',hatch=p.vehicle==='hatch'
 p.clutch=!!(p.manual&&k.shift)
 p.shock=max(0,p.shock-d)
 p.cooldown=max(0,p.cooldown-d)
 let speed=abs(p.v),rev=p.gear===0
 if(!p.manual&&k.w&&speed<.5&&rev){p.gear=1;rev=false}
 p.reverseHold=k.s&&!k.w&&speed<.25?p.reverseHold+d:0
 if(!p.manual&&p.reverseHold>.36){p.gear=0;rev=true}
 p.gas=follow(p.gas,+(!p.manual&&rev?!!k.s:!!k.w),9,d)
 p.brake=+(!p.manual&&rev?!!k.w:!!k.s)
 p.pressure=follow(p.pressure,p.brake,p.brake?32:42,d)
 p.shift=max(0,p.shift-d)
 const ratios=gearbox(p)
 let rpm=speed*(ratios[p.gear]||0)
 if(!p.manual&&!rev&&!p.shift){
  if(rpm>=shiftPoint(p)&&p.gear<ratios.length-1){p.gear++;p.shift=(shortFirst(p)?.19:.24)*tune.shift}
  else if(p.gear>1&&(shortFirst(p)?speed*ratios[p.gear-1]<4500+min(400,4000*abs(incline)):rpm<2750+min(600,6500*abs(incline)))){p.gear--;p.shift=.16*tune.shift}
 }
 rpm=speed*(ratios[p.gear]||0)
 p.rpm=follow(p.rpm,p.clutch||p.gear<0?910+5350*p.gas:max(910+1350*p.gas,min(6640,rpm*(1+p.wheelSlip*.14))),15,d)
 // Dual cam profile. Hysteresis prevents chatter at the crossover.
 p.highCam=hatch&&!rev&&p.gear>0&&!p.clutch&&p.shift<.075&&p.gas>.42&&p.rpm>(p.highCam?4620:4900)
 p.lift=follow(p.lift||0,p.highCam?1:0,p.highCam?19:28,d)
 const hand=!!k[' '],off=blackwater?!!p.off:!city&&abs(p.side||0)>3.95
 p.handbrake=hand&&!bike
 // A cable locks the rear wheels quickly. At parking speed they mostly stop
 // the car. Above that, speed and road friction govern how far they skate.
 const glide=bike?0:ramp(p.v,5.8-1.2*wet,16.5-2*wet)
 p.lock=follow(p.lock||0,+p.handbrake,hand?20:11,d)
 // Brake and accelerator together: the front brakes hold and the driven wheels spin.
 const burning=!!k.w&&!!k.s&&!rev&&p.gear>0&&!hand&&!p.clutch&&!p.air&&speed<8&&fleet[p.vehicle]?.voice!=='bike'
 p.burn=follow(p.burn||0,+burning,burning?5:7,d);if(p.burn<.004)p.burn=0
 let acc=p.gas*(rev?-4.5:8.1/(1+speed*.019))*(p.shift>.09*tune.shift?.24:1)
 if(p.manual){
  if(p.gear<0||p.shift>.09*tune.shift||rpm>6490)acc=0
  else if(!rev)acc*=min(1,(rpm+1250)/(1600+420*p.gear))
 }
 if(p.clutch)acc=0
 let pull=acc
 if(p.brake)acc=0
 const power=(1-.5*p.damage)*(dirt?.84:1);acc*=power;pull*=power*(car?car.pull:suv?.79:hatch?.91+.165*p.lift:1)*(1-.2*wet)*tune.power*(1+tune.boost*(p.boost||0))
 acc*=(car?car.pull:bike?1.31:suv?.79:hatch?.91+.165*p.lift:1)*(1-.2*wet)
 // Driven axle friction circle. Longitudinal torque consumes the rear
 // tyres' cornering capacity. Front steering remains available under power.
 const spool=tune.turbo&&p.gear>0&&!p.clutch&&!p.brake&&p.shift<.04?p.gas*max(0,min(1,(p.rpm-1850)/2840)):0
 p.boost=follow(p.boost||0,spool,spool>(p.boost||0)?(tune.turbo===1?3.7:5):8,d)
 if(!rev)acc*=tune.power*(1+tune.boost*p.boost)*(p.vehicle==='skynix'?1.095:1)
 let rearGrip=1
 if(!bike){
  if(p.gear>0&&shortFirst(p)){
   acc*=[0,1.13,1.045,1.015,1,.98][p.gear]
   if(rpm>6490)acc=0
  }
  if(p.vehicle==='skynix'&&rpm>6490)acc=0
  acc*=1-p.lock
  const load=.5+clamp(acc*.016-.07*p.pressure,.13)
  const budget=(off?8.8:dirt?10.4:14.3)*tune.grip*load*(1-.39*wet)*(1-.85*p.lock*glide)
  const demand=min(.98,abs(p.yaw*p.v)*.48/max(.1,budget))
  const available=budget*Math.sqrt(1-demand*demand)
  const excess=max(0,abs(acc)-available)
  acc=clamp(acc,available)
  p.wheelSlip=follow(p.wheelSlip,hand?0:min(1,excess*.32),excess?12:7,d)
  rearGrip=Math.sqrt(max(.25,1-(acc/budget)**2))*(1-.31*p.wheelSlip)
 }
 if(p.burn){
  p.wheelSlip=max(p.wheelSlip,p.burn)
  if(burning)p.rpm=follow(p.rpm,(p.vehicle==='bike'?5600:6050)+260*sin(p.rearSpin*.9),7,d)
 }
 const from=p.v,gravity=(ghat||blackwater)&&(speed>.15||p.gas>.12)?9.81*sin(Math.atan(incline)):0
 // The push out of a good drift.
 if(p.kick){if(p.gas>.3&&!rev)acc+=5.5*p.kick;p.kick=max(0,p.kick-d*1.05)}
 const drag=(ghat||blackwater)&&!p.clutch&&p.gear>0?(1-p.gas)*rpm*.00015:0
 let v=p.v+(acc-gravity-sign(p.v)*drag)*d
 p.v=clamp(sign(v)*max(0,abs(v)-d*(.42+.00145*speed**2+(13.6*p.pressure*tune.stop*(car?.stop||1)+(bike?5*hand:(7.8-4.95*glide)*p.lock))*(1-.31*wet)*(suv?.92:1)+(blackwater?2.5+.1*speed:2)*off)),(car?.max||58)+2*tune.box+tune.motor)
 if(rev)p.v=max(-9,p.v)
 const input=k.axis||(+!!k.d)-(+!!k.a)
 const rail=p.wall,alongSign=cos(p.a-angle(p.s))>=0?1:-1
 const leaving=rail*input*alongSign>0
 p.steer=follow(p.steer,input,leaving?40:input*p.steer>0?12:19,d)
 // Predict breakaway from lateral demand, rear slip angle and drive torque.
 // Countersteer catches the slide. Throttle can maintain it while the rear
 // tyres are saturated, but cannot manufacture a drift from a standstill.
 const traction=(off?8:dirt?10.7:13.65)*tune.grip*(car?.hold||1)*(1-wet*(bike?.41:.32))*(suv?.91:1)
 const top=(car?.max||58)+2*tune.box+tune.motor
 if(p.skid)p.v=from
 // Computer drivers stay on the simple model.
 const skidding=slide(p,{k,input,hand:p.handbrake,pull:p.gear>0?pull:0,traction,gravity,heavy:suv,top,able:!bike&&!rev&&!p.air&&!p.keys&&p.gear>0},d)
 if(!skidding){
 const counter=p.lat*input<0
 const slip=abs(p.lat)/max(speed,1)
 const corner=ramp(abs(p.steer),.04,.72)
 const saturation=ramp(abs(p.yaw)*speed/traction,.35,1)
 const breakout=p.lock*max(corner,ramp(slip,.055,.25))
 const spin=p.wheelSlip*corner*saturation*.54
 const sustain=ramp(slip,.1,.36)*p.gas*(1-p.pressure)*(.66+.25*p.wheelSlip)*(counter?.38:1)
 // Without the handbrake the player's car grips. Drifts are always on purpose.
 const drift=off||bike||rev||!p.keys&&!p.handbrake?0:glide*max(breakout,spin,sustain)
 p.drift=follow(p.drift,drift,drift>p.drift?10:counter?7:3.5,d)
 let target=p.v*p.steer*.238/(1+.014*speed+.0029*speed**2)
 target*=car?car.turn:bike?1.19:suv?.885:hatch?1.11:p.vehicle==='skynix'?1.047:1
 const grip=traction*(1+.12*p.brake)
 const yawLimit=grip/max(1,speed)
 const rotation=p.drift*(suv?.72:.92)*(1+.38*wet)*(1-.63*ramp(slip,.35,.7))
 p.yaw=follow(p.yaw,clamp(target,yawLimit)*(1+rotation+.21*(1-rearGrip)),(counter?19:15)*tune.grip,d)
 const turn=p.yaw*d
 p.a-=turn
 // Steering during a burnout swings the tail around the front wheels.
 if(p.burn>.05){
  const from=p.a,reach=footprint(p)[1]*.66
  p.a-=p.steer*p.burn*1.75*d
  p.x+=reach*(sin(from)-sin(p.a));p.z+=reach*(cos(from)-cos(p.a))
 }
 // Rotate momentum into body space. The sideways component comes from the
 // forward component, so swinging the tail cannot add kinetic energy.
 if(!bike&&(p.drift>.001||p.lock>.01)){
  const c=cos(turn),s=sin(turn),vx=p.v
  p.v=vx*c-p.lat*s
  p.lat=p.lat*c+vx*s
 }else p.lat+=turn*p.v
 const stiffness=(off?4:dirt?6.8:8.6)*(1-.36*wet)*rearGrip
 const skid=min(.93,max(p.drift*.87,p.lock*.84*glide))
 const recovery=counter?1.7*glide:.0
 p.lat*=exp(-d*(stiffness*(1-skid)+recovery+(!bike?(1-glide)*p.lock*10:0)))
 // On countersteer the front tyres pull us clear. No impulse on passive contact.
 if(leaving&&speed>.2){
  const delta=wrap(p.a-angle(p.s)),normal=rail*(sin(delta)*p.v+cos(delta)*p.lat)
  const rate=min(2.7,speed*.32)
  if(normal>-rate){
   const correction=rail*(normal+rate)*(1-exp(-22*d))
   p.v-=correction*sin(delta);p.lat-=correction*cos(delta)
  }
 }
 p.lat=clamp(p.lat,speed*(bike?.93:.15+.64*glide))
 p.slip=Math.atan2(abs(p.lat),max(1,speed))
 }
 p.roll=follow(p.roll,-p.yaw*p.v*.005*tune.roll,7/tune.roll,d)
 p.pitch=follow(p.pitch,(p.brake*.042-acc*.003)*min(1,speed)*tune.roll,8/tune.roll,d)
 const rollStep=p.v*d/wheelOf(p.vehicle)
 p.spin+=rollStep
 p.rearSpin+=hand&&!bike?0:rollStep*(1+.48*p.wheelSlip)+sign(acc)*p.wheelSlip*d*6+p.burn*d*46
 const ox=p.x,oz=p.z
 p.x+=(sin(p.a)*p.v+cos(p.a)*p.lat)*d
 p.z+=(cos(p.a)*p.v-sin(p.a)*p.lat)*d
 if(blackwater){freeStep(p,ox,oz,...footprint(p),d,collisionCost);return}
 if(city){
  cityStep(p,city,ox,oz,collisionCost)
  if(speed>.1||p.time)p.time+=d
  return
 }
 let s=p.s
 for(let i=0;i<3;i++){
  let [x,z]=at(s),a=angle(s)
  s+=clamp((p.x-x)*sin(a)+(p.z-z)*cos(a),.8)
 }
 const [x,z]=at(s),a=angle(s)
 p.side=(p.x-x)*cos(a)-(p.z-z)*sin(a)
 // Project the footprint onto the road normal. A sideways car touches
 // the barrier earlier than a car travelling parallel to it.
 const angleDiff=wrap(p.a-a),sn=sin(angleDiff),cs=cos(angleDiff)
 const [width,length]=footprint(p)
 const limit=4.93-width*abs(cs)-length*abs(sn)
 if(abs(p.side)<limit-(leaving?.32:.1))p.wall=0
 if(abs(p.side)>limit){
  const initial=abs(p.v),n=sign(p.side),impact=max(0,n*(p.v*sn+p.lat*cs))
  const tangent=p.v*cs-p.lat*sn
  const side=n*(cs<0?-1:1),end=abs(sn)>.07?n*sign(sn):(p.v<0?-1:1)
  const corner=(side>0?2:0)+(end>0?1:0)
  const force=min(1,impact/12)
  if(impact>.85&&!p.cooldown&&p.wall!==n){
   p.contact={side,end,force,impact,x:p.x,z:p.z,a:p.a}
   p.cooldown=.38;p.justHit=true
   p.dents[corner]=min(1,p.dents[corner]+force**1.4*.47+collisionCost(p,impact))
  }
  // Remove only the outward velocity. The car scrubs along the rail until steered away.
  if(impact>0){
   const dir=cs<0?-1:1
   const parallel=tangent*(initial>1e-6?abs(p.v)/initial:1)
   const targetAngle=a+(dir<0?Math.PI:0)
   p.a+=wrap(targetAngle-p.a)*(1-exp(-(leaving?32:18)*d))
   const delta=wrap(p.a-a)
   const along=sign(parallel)*(p.wall===n?abs(parallel):min(abs(p.v),abs(parallel)))*
    (p.wall===n?exp(-d*(.17+.24*abs(input))):1-.24*force)
   p.wall=n
   p.v=along*cos(delta);p.lat=-along*sin(delta)
   p.yaw*=exp(-32*d);p.drift=0;p.charge=0;letGo(p)
   if(p.justHit){p.lost=Math.round((initial-abs(p.v))*3.6);p.justHit=false}
  }
  p.side=n*(4.93-width*abs(cos(p.a-a))-length*abs(sin(p.a-a)))
  p.x=x+p.side*cos(a);p.z=z-p.side*sin(a)
 }
 if(ghat){
  if(s<0){p.x-=s*sin(a);p.z-=s*cos(a);s=0;p.v=p.lat=0}
  p.s=p.travel=min(L,s)
  p.y=height(p.s);p.slope=Math.atan(grade(p.s)*cs/(1-p.side*clamp(wrap(angle(s+2)-angle(s-2))/4,.1)))
  if(speed>.1||p.time)p.time+=d
  if(s>=L){p.finished=true;p.v=p.lat=0}
  return
 }
 p.travel+=s-p.s;p.s=(s+L)%L
 if(speed>.1||p.time)p.time+=d
 if(p.travel>=L){p.travel-=L;p.lap++;p.last=p.time;p.time=0}
}
