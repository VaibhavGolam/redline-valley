import {figure,clasp,onWheel} from './figure.mjs'
import * as T from 'three'
import {curve} from './sculpt.mjs'

export function driver(cab,wheel,rim,box,oval,mesh,chrome,trim,suv=false){
 const rubber=0x171e27,glove=0x28303a,stitch=0xc88643
 const pivot=new T.Group();cab.add(pivot);pivot.position.set(-.018,suv?.54:.674,.274)
 box(cab,rubber,-.018,suv?.513:.647,.266,.218,.072,.272)
 for(let j=0;j<4;j++)box(cab,glove,-.018,(suv?.56:.694)+j*.012,.274,.165-j*.021,.023,.188-j*.02)
 if(suv){
  box(cab,chrome,-.018,.636,.274,.176,.012,.185)
  oval(cab,rubber,-.018,.641,.274,.087,.029,.091)
  for(let j=0;j<3;j++)oval(pivot,glove,0,.12+.012*j,0,.05-.009*j,.014,.055-.01*j)
 }
 box(pivot,chrome,0,.115,0,.021,.23,.021)
 oval(pivot,trim,0,.221,0,.037,.043,.038)
 oval(pivot,suv?chrome:stitch,0,.25,0,.027,.015,.028)
 // Console lever. Keep the contact point and thumb on the moving grip.
 const lever=new T.Group()
 lever.name='handbrake';cab.add(lever);lever.position.set(-.126,.713,-.10)
 oval(cab,rubber,-.126,.658,-.093,.066,.063,.152)
 oval(cab,chrome,-.126,.691,-.104,.042,.031,.085)
 function shaft(z,len,r1,r2,material){
  const m=mesh(lever,new T.CylinderGeometry(r1,r2,len,24),material,0,0,z)
  m.rotation.x=Math.PI/2
 }
 shaft(.088,.2,.015,.029,rubber)
 shaft(.206,.08,.014,.015,chrome)
 shaft(.309,.159,.023,.02,trim)
 shaft(.229,.012,.023,.021,chrome)
 shaft(.388,.013,.02,.024,chrome)
 shaft(.401,.023,.011,.011,rubber)
 oval(lever,chrome,0,0,.411,.011,.011,.006)
 for(const side of [-1,1])mesh(lever,curve([[side*.011,.017,.24],[side*.011,.018,.29],[side*.011,.019,.38]],.0016),stitch,0,0,0)
 const gripPoint=new T.Vector3(),palm=new T.Quaternion()
 const crank=new T.Vector3(1,0,0)
 let travel=0,hold=0,pressed=false
 const hands=[]
 for(const side of [-1,1]){
  const hand=new T.Group();hand.name=side>0?'driverLeft':'driverRight';cab.add(hand)
  hands.push({side,hand})
 }
 const man=figure({show:['body','grip','feet']});cab.add(man.root);man.root.traverse(o=>o.castShadow=false)
 const reach=new T.Vector3(),mixed=new T.Quaternion(),holds={L:{at:new T.Vector3(),q:new T.Quaternion()},R:{at:new T.Vector3(),q:new T.Quaternion()}}
 const feet={L:{at:[-.2,.42,.3],pitch:-.4},R:{at:[-.5,.42,.3],pitch:-.4}}
 const knob=new T.Quaternion().setFromEuler(new T.Euler(.6,.32,-.76)).invert().multiply(clasp(1,new T.Vector3(-.97,0,.24),new T.Vector3(.24,-.1,.965).normalize(),new T.Vector3(-.025,-.995,-.097).normalize()))
 const gate=g=>g<0?[0,0]:[(g===0?-1:1-Math.floor((g-1)/2))*.297,(g%2?1:-1)*.33]
 let holding=false,current=1,from=gate(1),elapsed=1
 function pose(p,dt){
  if(current!==p.gear||p.preview!=null&&!holding){
   from=[-pivot.rotation.z,pivot.rotation.x];current=p.gear;elapsed=0
  }
  if(holding&&p.preview==null){
   from=[-pivot.rotation.z,pivot.rotation.x]
   elapsed=Math.min(elapsed,.17)
  }
  holding=p.preview!=null
  elapsed+=dt
  const held=p.preview!=null
  const t=elapsed/(p.manual?.62:.46)
  const ease=(a,b)=>T.MathUtils.smoothstep(t,a,b)
  const [x,z]=gate(current)
  pivot.rotation.z=-T.MathUtils.lerp(from[0],x,ease(.37,.57))
  pivot.rotation.x=from[1]*(1-ease(.22,.4))+z*ease(.54,.74)
  if(held){
   const [x,z]=gate(p.preview)
   pivot.rotation.x=T.MathUtils.lerp(from[1],z,ease(.2,.42))
   pivot.rotation.z=-T.MathUtils.lerp(from[0],x,ease(.2,.42))
  }
  reach.set(0,.23,0).applyQuaternion(pivot.quaternion).add(pivot.position)
  // The first half of the travel is reaching or returning. Finish even a quick tap.
  if(p.handbrake&&!pressed)hold=.31
  pressed=!!p.handbrake
  travel=T.MathUtils.clamp(travel+(pressed||hold>0?dt/.265:-dt/.33),0,1)
  hold=Math.max(0,hold-dt)
  const grasp=T.MathUtils.smoothstep(travel,0,.5),pull=T.MathUtils.smoothstep(travel,.48,1)
  lever.rotation.x=-.135-.794*pull
  gripPoint.set(0,0,.337).applyQuaternion(lever.quaternion).add(lever.position)
  palm.setFromAxisAngle(crank,Math.PI/2+lever.rotation.x)
  rim.rotation.z=p.steer*1.16
  const turn=wheel.quaternion.clone().multiply(rim.quaternion)
  for(const {side,hand} of hands){
   const blend=side>0?ease(0,.23)*(held?1:1-ease(.74,1)):0
   hand.position.set(side*.153,.011,0).applyQuaternion(turn).add(wheel.position)
   hand.position.lerp(reach,blend);hand.position.y+=Math.sin(blend*Math.PI)*.075
   hand.quaternion.copy(turn).slerp(new T.Quaternion().setFromEuler(new T.Euler(.6,.32,-.76)),blend)
   if(side>0&&grasp>0){
    hand.position.lerp(gripPoint,grasp)
    hand.position.y+=.07*Math.sin(grasp*Math.PI)
    hand.quaternion.slerp(palm,grasp)
   }
   // From the wheel to the gear knob the palm turns to face down.
   const h=holds[side>0?'L':'R'];h.at.copy(hand.position);h.q.copy(hand.quaternion).multiply(side>0&&blend>0?mixed.copy(onWheel[1]).slerp(knob,blend*(1-grasp)):onWheel[side>0?1:0])
  }
  man.pose({hip:[-.375,.575,-.325],lean:.02,curl:-.02,hands:holds,feet,elbow:.8})
 }
 return {pose,pivot,feet}
}
