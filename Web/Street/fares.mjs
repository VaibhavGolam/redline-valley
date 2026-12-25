import * as T from 'three'
import {sites} from '../Blackwater/network.mjs'
import {figures,outfit} from '../Blackwater/people.mjs'
import {footprint} from '../drive.mjs'
import {liftOf} from '../fleet.mjs'
import {wallet,money} from './wallet.mjs'
const {hypot,abs,sin,cos,max,min,random,floor,atan2,PI,exp}=Math
const ease=t=>{t=max(0,min(1,t));return t*t*(3-2*t)},wrap=a=>atan2(sin(a),cos(a))
// A door on the outside of the car, with the dark cabin behind it.
function carDoor(scene){
 const outline=top=>{const s=new T.Shape();s.moveTo(-.5,.12);s.quadraticCurveTo(-.52,0,-.4,0);s.lineTo(.42,0);s.quadraticCurveTo(.5,0,.5,.1);s.lineTo(.5,.62);if(top){s.lineTo(.2,1.02);s.quadraticCurveTo(.16,1.06,.08,1.06);s.lineTo(-.42,1.04);s.quadraticCurveTo(-.5,1.03,-.5,.92)}else s.lineTo(-.5,.64);s.closePath();return s}
 const skin=new T.MeshStandardMaterial({metalness:.35,roughness:.3}),dark=new T.MeshBasicMaterial({color:0x08090b,side:T.DoubleSide}),pane=new T.MeshStandardMaterial({color:0x1b2c36,roughness:.12,metalness:.4,transparent:true,opacity:.72,side:T.DoubleSide}),lining=new T.MeshLambertMaterial({color:0x2c2622,side:T.DoubleSide})
 const root=new T.Group(),leaf=new T.Group(),hinge=new T.Group(),put=(to,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);to.add(o);return o}
 // Shapes are drawn front to the right, then turned to lie along the car.
 const flat=s=>new T.ShapeGeometry(s).rotateY(-PI/2)
 put(root,flat(outline(true)),dark)
 put(leaf,new T.ExtrudeGeometry(outline(false),{depth:.045,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelSegments:2,curveSegments:6}).rotateY(-PI/2),skin)
 put(leaf,flat(outline(false)),lining,-.062)
 const w=new T.Shape();w.moveTo(-.44,.66);w.lineTo(.44,.66);w.lineTo(.14,.99);w.lineTo(-.44,.98);w.closePath();put(leaf,flat(w),pane,-.02)
 for(const [z,y,h,r] of [[-.47,.82,.4,0],[-.16,1,.62,PI/2],[.32,.82,.47,-.72]])put(leaf,new T.CylinderGeometry(.018,.018,h,8),skin,-.02,y,z).rotation.x=r
 put(leaf,new T.CapsuleGeometry(.014,.12,3,8).rotateX(PI/2),new T.MeshStandardMaterial({color:0xcfd6da,metalness:.8,roughness:.25}),.02,.56,-.36)
 // It swings around the front edge.
 hinge.position.z=.5;leaf.position.z=-.5;hinge.add(leaf);root.add(hinge);root.visible=false;scene.add(root)
 const painted=[];leaf.traverse(m=>{if(m.material===skin)painted.push(m)})
 return {root,place(p,side,open,paint){
  const [w]=footprint(p),high=liftOf(p.vehicle)
  root.visible=open>.004;if(!root.visible)return
  if(paint?.isMaterial)for(const m of painted)m.material=paint
  root.rotation.set(-p.slope,p.a,0,'YXZ');root.scale.set(side,1+high*.32,1)
  const X=side*(w+.02),Z=-.12;root.position.set(p.x+cos(p.a)*X+sin(p.a)*Z,p.y+.3+high*.45,p.z-sin(p.a)*X+cos(p.a)*Z)
  hinge.rotation.y=-open*1.12
 },drop(){scene.remove(root)}}
}
// People at the landmarks who need a lift across town.
export function fares(scene,{toast,award,sfx,hooks}){
 let waiting=[],job=null,act=null,leaving=[],pool=null,door=null,count=floor(random()*50)
 const face=(w,a,k,dt)=>w.a+=wrap(a-w.a)*(1-exp(-k*dt))
 function person(q){
  const {entry}=q,e=entry.links[0],side=(q.x-entry.x)*e.dz-(q.z-entry.z)*e.dx>0?1:-1,d=e.width+1.3
  const x=entry.x+side*e.dz*d,z=entry.z-side*e.dx*d,look=outfit(++count*7.3);look.bag=true
  return {q,x,z,y:hooks.height(x,z),a:atan2(entry.x-x,entry.z-z),look,phase:random()*6}
 }
 function fill(p){
  while(waiting.length<3&&sites.length>4){
   const free=sites.filter(q=>q.type!=='falls'&&waiting.every(w=>w.q!==q)&&(!p||hypot(q.entry.x-p.x,q.entry.z-p.z)>60))
   if(!free.length)break
   waiting.push(person(free[floor(random()*free.length)]))
  }
 }
 function end(p){job=null;p.job=null;hooks.pin(null)}
 // A place level with the door, `out` metres from the side of the car.
 const beside=(p,side,out)=>{const X=side*(footprint(p)[0]+out);return {x:p.x+cos(p.a)*X-sin(p.a)*.3,z:p.z-sin(p.a)*X-cos(p.a)*.3}}
 function stop(p){p.v=p.lat=p.yaw=p.gas=0;hooks.hold(true)}
 function board(p,w,q){
  stop(p);act={kind:'in',w,q,side:(w.x-p.x)*cos(p.a)-(w.z-p.z)*sin(p.a)>0?1:-1,t:0,stage:'walk'}
 }
 // Get out on the kerb side.
 function alight(p,j,done){
  stop(p);const to=person(j.q),gap=s=>{const b=beside(p,s,3);return hypot(b.x-to.x,b.z-to.z)}
  act={kind:'out',w:{look:j.look,to,phase:0,x:p.x,z:p.z,y:p.y,a:p.a,shown:false},side:gap(1)<gap(-1)?1:-1,t:0,stage:'open',done};sfx.door()
 }
 function finish(){act=null;if(door)door.root.visible=false;hooks.hold(false)}
 function play(p,dt){
  const {w,side}=act,into=act.kind==='in',stand=beside(p,side,.62),seat=beside(p,side,-.42),kerb=hooks.height(stand.x,stand.z),low=p.y-.43+liftOf(p.vehicle)*.7
  let open=0;act.t+=dt;w.walk=w.wave=0
  if(act.stage==='walk'){
   const d=hypot(stand.x-w.x,stand.z-w.z),a=atan2(stand.x-w.x,stand.z-w.z),v=min(d,dt*(d>4?3.3:1.9))
   face(w,a,9,dt);w.x+=sin(a)*v;w.z+=cos(a)*v;w.y=hooks.height(w.x,w.z);w.walk=min(1,d*2);w.phase+=dt*(d>4?10:7)
   if(d<.06||act.t>5){act.stage='open';act.t=0;sfx.door()}
  }else if(act.stage==='open'){
   open=ease(act.t/.45)
   if(into)face(w,p.a-side*PI/2,9,dt)
   else Object.assign(w,seat,{y:low,a:p.a,sit:1,shown:act.t>.25})
   if(act.t>.5){act.stage='move';act.t=0}
  }else if(act.stage==='move'){
   // Step in, duck under the roof, sit down and face forward. Getting out is the reverse.
   const k=ease(act.t/.85),u=into?k:1-k,turn=into?p.a-side*PI/2:p.a+side*PI/2
   open=1;w.shown=true;w.x=stand.x+(seat.x-stand.x)*u;w.z=stand.z+(seat.z-stand.z)*u;w.y=kerb+(low-kerb)*ease(u*1.45)
   w.sit=ease(u*1.25);w.tilt=.52*sin(PI*min(1,u*1.1));w.a=turn+wrap(p.a-turn)*ease(u*1.3)
   if(act.t>.9){act.stage='close';act.t=0;w.tilt=0;if(into)w.shown=false}
  }else{
   open=1-ease(act.t/.38)
   if(!into){w.sit=0;w.y=kerb;w.wave=ease(act.t/.3);w.phase+=dt*7;face(w,atan2(p.x-w.x,p.z-w.z),7,dt)}
   if(act.t>.34&&!act.shut){act.shut=true;sfx.door()}
   if(act.t>(into?.55:1.35)){
    const a=act;finish()
    if(into)start(p,w,a.q);else{leaving.push(Object.assign(w,{left:9,wave:0}));a.done()}
    return
   }
  }
  door.place(p,side,open,hooks.paint())
 }
 function start(p,w,q){
  const d=hypot(q.entry.x-p.x,q.entry.z-p.z)
  job={q,look:w.look,time:18+d*.105,pay:80+d*.32,bumps:0};p.job=job;hooks.pin(q.entry,q.name);toast('Take me to '+q.name)
 }
 return {
  get waiting(){return waiting},get job(){return job},get act(){return act},
  enter(p){
   if(act)finish();pool?.drop();door?.drop();pool=figures(scene,8);door=carDoor(scene)
   waiting=[];leaving=[];if(job)end(p);fill()
  },
  quit(p){if(act)finish();if(job)end(p)},
  prompt(p){
   if(job||act||p.racing||p.vehicle==='bike')return null
   const w=waiting.find(w=>hypot(w.x-p.x,w.z-p.z)<9);if(!w||abs(p.v)>3)return null
   return {text:'Give a lift',act:()=>{
    const far=sites.filter(q=>hypot(q.entry.x-p.x,q.entry.z-p.z)>380),q=far[floor(random()*far.length)]
    if(!q)return toast('They changed their mind')
    waiting.splice(waiting.indexOf(w),1);board(p,w,q)
   }}
  },
  tick(p,dt){
   if(!job||act)return
   job.time-=dt
   if(p.contact&&p.contact.force>.2){job.bumps++;job.pay*=.88}
   const j=job
   if(hypot(j.q.entry.x-p.x,j.q.entry.z-p.z)<16&&abs(p.v)<3){
    const taxi=p.vehicle==='taxi'?1.5:1,tip=max(0,j.time)*4;end(p)
    alight(p,j,()=>{
     const n=wallet.earn((j.pay+tip)*taxi)
     award('FARE COMPLETE',(j.bumps?'Bumpy ride':'Smooth ride')+(tip>20?'  ·  Tip for speed':'')+(taxi>1?'  ·  Taxi bonus':'')+'   +'+money(n),'good');sfx.coin();fill(p)
    })
   }else if(j.time<0){
    award('TOO LATE','Your passenger will not pay','bad');sfx.fail();end(p)
    if(abs(p.v)<3)alight(p,j,()=>fill(p));else fill(p)
   }
  },
  // Every drawn frame. Returns true while its own camera is in charge.
  show(p,dt,cam,paused){
   if(!pool)return false
   if(paused)return !!act
   if(act)play(p,dt)
   for(const w of leaving){
    const d=hypot(w.to.x-w.x,w.to.z-w.z);w.left-=dt;w.walk=0
    if(d>.3){face(w,atan2(w.to.x-w.x,w.to.z-w.z),6,dt);w.x+=sin(w.a)*dt*1.5;w.z+=cos(w.a)*dt*1.5;w.walk=1;w.phase+=dt*6.4}
    w.y=hooks.height(w.x,w.z)
   }
   leaving=leaving.filter(w=>w.left>0)
   const put=w=>pool.add({...w,y:w.y+.02,size:w.look.size})
   pool.begin()
   for(const w of waiting){
    const d=hypot(w.x-p.x,w.z-p.z);if(d>190)continue
    // Watch the car arrive and wave it down.
    if(d<45)face(w,atan2(p.x-w.x,p.z-w.z),3,dt)
    w.phase+=dt*5;w.wave=(w.wave||0)+((d<60)-(w.wave||0))*(1-exp(-4*dt));put(w)
   }
   leaving.forEach(put);if(act&&act.w.shown!==false)put(act.w)
   pool.end()
   if(!act)return false
   // Watch from in front of the car, on the passenger's side.
   const s=act.side,f=3.8,o=3.7,X=p.x+cos(p.a)*s*o+sin(p.a)*f,Z=p.z-sin(p.a)*s*o+cos(p.a)*f
   cam.position.set(X,max(p.y,hooks.height(X,Z))+1.75,Z);cam.fov=48;cam.updateProjectionMatrix()
   cam.lookAt(p.x+cos(p.a)*s*.95-sin(p.a)*.1,p.y+1.02,p.z-sin(p.a)*s*.95-cos(p.a)*.1);cam.updateMatrixWorld()
   return true
  },
  label:()=>job?job.q.name+'   '+Math.ceil(max(0,job.time))+' s':''
 }
}
