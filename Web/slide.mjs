const {sin,cos,atan2,hypot,abs,min,max,sign,exp}=Math
const clamp=(x,n)=>min(n,max(-n,x))
// How far the nose points away from the direction of travel. Positive in a right-hand drift.
export const angleOf=p=>atan2(p.lat,max(.1,p.v))
export function letGo(p){
 if(!p.skid)return
 p.skid=0;p.swing=0;p.idle=0;p.drift*=.3
 // A long clean slide pushes the car out of the corner.
 if(p.charge>.45)p.kick=min(.8,p.charge/2)
 p.charge=0
}
// A short drift. The handbrake keeps it alive. Once it is off, the tyres bite
// again within a second. Steering sets the angle, opposite lock swings the car
// over to the other side and letting go straightens it at once.
// Returns true when it moved the car.
export function slide(p,{k,input,hand,pull,traction,gravity,heavy,able,top},d){
 const V=hypot(p.v,p.lat)
 if(!p.skid){
  if(!able||p.v<7||abs(input)<.2||abs(p.steer)<.22)return false
  if(!hand&&!(k.w&&k.s))return false
  p.skid=sign(input);p.swing=p.skid*1.1;p.idle=p.charge=0;p.hold=.7
 }
 if(!able||V<4.4){p.charge=0;letGo(p);return false}
 const s=p.skid,b=angleOf(p),into=p.steer*s,gas=max(p.gas,hand?.9:0)
 p.idle=abs(input)<.15&&!hand?p.idle+d:0
 p.hold=hand?max(p.hold,.7):max(0,p.hold-d)
 const fade=(1-min(1,max(0,p.idle-.03)/.14))*min(1,p.hold/.45)
 const want=(.32+.24*max(0,into)+.12*hand)*(.4+.6*gas)*fade*(heavy?.86:1)+.55*min(0,into)
 p.swing+=(44*(s*want-b)-12.2*p.swing)*d
 const n=clamp(b+p.swing*d,1.12),size=abs(n)
 // The tyres still pull the car round the corner, harder at a bigger angle.
 const bend=clamp(b/.12,1)*traction*(.6+.42*min(1,size/.5))*(.8+.2*into)/max(6.5,V)
 const cost=.42+.00145*V*V+traction*.42*sin(b)**2+(hand?4.6:0)+(k.w?0:8*p.pressure)
 const speed=max(0,V+((V<top?pull:0)*(.6+.4*cos(b))-gravity*cos(b)-cost)*d)
 const turn=bend*d+(n-b)
 p.a-=turn;p.v=speed*cos(n);p.lat=speed*sin(n)
 p.yaw+=(turn/d-p.yaw)*(1-exp(-16*d))
 p.drift+=(1-p.drift)*(1-exp(-10*d));p.slip=size
 p.wheelSlip=max(p.wheelSlip,.62*gas)
 if(size>.2)p.charge+=d*min(1.3,size/.5)
 if(n*s<.04){
  if(into<-.5&&p.gas>.35){p.skid=-s;p.idle=0;p.hold=.6}
  else if(into<.2)letGo(p)
 }
 if(p.skid&&!(fade>0)&&size<.13)letGo(p)
 return true
}
