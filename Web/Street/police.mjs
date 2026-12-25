import * as T from 'three'
import {model} from '../traffic.mjs'
import {swap} from '../lod.mjs'
import {collisionCost} from '../drive.mjs'
import {baseTune} from '../parts.mjs'
import {nodes,nearest,ground,junctions,bore,spawn,level} from '../Blackwater/network.mjs'
import {wallet,money} from './wallet.mjs'
import {parts,board} from './forms.mjs'
import {pilot,closest,flow,sees,steer,advance,bump,soft} from './pilot.mjs'
const {abs,sin,cos,hypot,min,max,atan2,PI,random,round,sqrt}=Math
const wrap=a=>atan2(sin(a),cos(a))
const squad=[0,2,3,4,5,6]
let shape,blue,red
export function patrolCar(){
 if(!shape){
  shape=model('car',0xf1f3f4)
  const kit=parts(),navy=0x173a7a,dark=0x15191f
  for(const s of [-1,1]){
   kit.box(navy,s*.868,.56,.02,.02,.2,2.5);kit.box(0xe9b52c,s*.872,.68,.02,.016,.035,2.5)
   for(const z of [-.6,.6])kit.tube(dark,s*.5,.62,2.0,.03,.42)
  }
  kit.box(dark,0,.8,2.02,1.05,.05,.05);kit.box(dark,0,.5,2.04,1.05,.05,.05)
  kit.box(dark,0,1.5,-.22,1.12,.05,.3)
  shape.add(kit.mesh(new T.MeshLambertMaterial({vertexColors:true})))
  blue=new T.MeshBasicMaterial({color:0x2a6cff});red=new T.MeshBasicMaterial({color:0xff2b33})
  for(const [s,m] of [[1,blue],[-1,red]]){const o=new T.Mesh(new T.BoxGeometry(.48,.13,.24),m);o.position.set(s*.29,1.585,-.22);shape.add(o)}
  for(const s of [-1,1]){const t=board('POLICE',1.05,.24,{back:'#f1f3f4',ink:'#173a7a',line:'#f1f3f4',lit:false});t.position.set(s*.885,.86,-.05);t.rotation.y=s*PI/2;shape.add(t)}
 }
 const m=shape.clone();m.castShadow=m.receiveShadow=true;m.rotation.order='YXZ';return m
}
export function police(scene,{toast,award,sfx,fx}){
 const units=[],tune={...baseTune,power:1.22,grip:1.07,stop:1.1}
 const strip=new T.Group();strip.visible=false;scene.add(strip)
 {const k=parts();k.box(0x20262c,0,.03,0,4.2,.05,.42);for(let i=0;i<20;i++)k.add(new T.ConeGeometry(.045,.16,5),0xc9d1d6,-2+i*.21,.12,(i%2?.1:-.1));strip.add(k.mesh(new T.MeshLambertMaterial({vertexColors:true})))}
 const s={heat:0,seen:false,hidden:0,points:0,last:null,busted:0,wrecked:0,since:0}
 let map=null,goal=null,think=0,spawnIn=0,block=14,patrolIn=3,clock=0,onBusted=()=>{},level_=0
 function add(mode,x,z,a,v=0){
  const mesh=patrolCar();scene.add(mesh)
  const u={p:pilot('toofan',x,z,a,v),mesh,mode,t:0,see:false,look:random()*.3}
  u.p.tune=tune;units.push(u);return u
 }
 function remove(u){scene.remove(u.mesh);units.splice(units.indexOf(u),1)}
 function raise(n,why){
  n=min(5,n)
  if(n<=s.heat)return
  if(!s.heat){s.since=0;s.wrecked=0;spawnIn=.4;block=14}
  s.heat=n;s.hidden=0;s.seen=true;sfx.fail();toast(why)
  for(const u of units)if(u.mode==='patrol')u.mode='hunt'
 }
 function clear(){s.heat=s.points=s.hidden=s.busted=0;s.seen=false;map=goal=null;strip.visible=false;sfx.siren(0);for(const u of units)if(u.mode!=='wreck')u.mode='leave'}
 // Breaking the law only counts when an officer or a caller notices.
 function crime(weight,why,p){
  if(p.racing&&!s.heat)return
  const witness=units.some(u=>u.mode!=='wreck'&&u.see&&hypot(u.p.x-p.x,u.p.z-p.z)<110)
  if(!s.heat&&!witness&&random()>weight*.4)return
  s.points+=weight
  raise(max(s.heat,1,s.points>9?5:s.points>6?4:s.points>3.6?3:s.points>1.6?2:1),why)
 }
 function wreck(u,why){
  if(u.mode==='wreck')return
  u.mode='wreck';u.t=0;u.p.keys={}
  if(s.heat){s.wrecked++;crime(.8,'Backup called',u.p);const n=wallet.earn(200);toast(why+'   +'+money(n))}
  for(let i=0;i<14;i++)fx.add({x:u.p.x,y:u.p.y+.9,z:u.p.z,vx:random()*3-1.5,vy:1+random()*2,vz:random()*3-1.5,size:.5,grow:1.1,life:1.4,c:0x6d7074,alpha:.5})
 }
 // Find a clear piece of road ahead of the player.
 function ahead(p,far){
  let n=closest(p.x,p.z),a=p.a,d=0
  for(let i=0;i<90&&d<far;i++){
   let best=null,turn=1.3
   for(const e of n.links){const m=e.a===n?e.b:e.a,h=atan2(m.x-n.x,m.z-n.z),q=abs(wrap(h-a));if(q<turn){turn=q;best=[m,h,e]}}
   if(!best)return null
   d+=best[2].d;n=best[0];a=best[1]
   if(d>=far-6&&!junctions.some(j=>hypot(j.x-n.x,j.z-n.z)<22)&&!bore(n.x,n.z,12))return {n,a,e:best[2]}
  }
  return null
 }
 function roadblock(p){
  const q=ahead(p,185);if(!q)return
  const side=random()<.5?1:-1,w=q.e.width
  for(const d of [-3.4,.95]){
   const v=d*side,u=add('block',q.n.x+cos(q.a)*v,q.n.z-sin(q.a)*v,q.a+PI/2)
   u.p.fixed=true
  }
  if(s.heat>=4){
   const v=side*(w-1.9);strip.position.set(q.n.x+cos(q.a)*v-sin(q.a)*2,q.n.y+.02,q.n.z-sin(q.a)*v-cos(q.a)*2);strip.rotation.y=q.a;strip.visible=true
  }
  toast('Roadblock ahead')
 }
 function brain(u,p,dt){
  const c=u.p,d=hypot(p.x-c.x,p.z-c.z)
  u.t+=dt;u.look-=dt
  if(u.look<0){u.look=.3+random()*.12;u.see=d<140&&!p.indoors&&sees(c.x,c.z,p.x,p.z)}
  if(u.mode==='wreck'){
   c.keys={};c.v*=1-dt*1.6;c.lat*=1-dt*3
   if(random()<dt*9)fx.add({x:c.x+sin(c.a)*1.4,y:c.y+.9,z:c.z+cos(c.a)*1.4,vy:1.4,vx:random()-.5,vz:random()-.5,size:.4,grow:.9,life:1.6,c:0x3a3c3f,alpha:.45})
   if(u.t>14&&d>45||u.t>40)remove(u);return
  }
  if(u.mode==='stuck'){steer(c,c.x+sin(c.a)*5,c.z+cos(c.a)*5,0,dt);if(u.t>9)u.mode='hunt';return}
  if(u.mode==='block'){
   c.keys={}
   const dx=p.x-c.x,dz=p.z-c.z
   if(d<60)u.near=true
   if(!s.heat||u.near&&d>70||d>330){u.mode=s.heat?'hunt':'leave';c.fixed=false;strip.visible=false}
   return
  }
  if(u.mode==='patrol'||u.mode==='leave'){
   if(u.mode==='leave'&&d>150||d>520||c.tries>2){remove(u);return}
   // Cruise along the road on the left, picking a way at each junction.
   const n=closest(c.x,c.z)
   if(!u.way||hypot(u.way.x-c.x,u.way.z-c.z)<9){
    let at=n,from=null,a=c.a
    for(let i=0;i<3;i++){
     const ways=at.links.map(e=>e.a===at?e.b:e.a).filter(m=>m!==from&&!bore(m.x,m.z,12)).map(m=>({m,q:abs(wrap(atan2(m.x-at.x,m.z-at.z)-a))})).sort((x,y)=>x.q-y.q)
     if(!ways.length)break
     const pick=ways.length>1&&random()<.3&&ways[1].q<1.9?ways[1]:ways[0]
     a=atan2(pick.m.x-at.x,pick.m.z-at.z);from=at;at=pick.m
    }
    u.way={x:at.x+cos(a)*2.6,z:at.z-sin(a)*2.6}
   }
   steer(c,u.way.x,u.way.z,d<9?0:11,dt)
   // Speeding past a patrol car starts a chase.
   if(u.mode==='patrol'&&u.see&&d<70&&abs(p.v)>30&&!p.racing)raise(1,'Speeding  ·  Police')
   return
  }
  if(d>430||c.tries>3){remove(u);return}
  const vx=sin(p.a)*p.v,vz=cos(p.a)*p.v,mine=abs(p.v)
  if(u.see&&d<46){
   // Close: box the player in, or aim for the rear corner at speed.
   const lead=min(.75,d/40),side=u.side??=random()<.5?1:-1
   const gx=p.x+vx*lead+(mine>9?cos(p.a)*side*.9-sin(p.a)*1.2:0),gz=p.z+vz*lead+(mine>9?-sin(p.a)*side*.9-cos(p.a)*1.2:0)
   steer(c,gx,gz,mine<2.4&&d<8?0:min(52,mine+5+d*.22),dt)
   if(mine>10&&d>14&&c.v<mine+4)c.v+=dt*(2.5+s.heat*.7)
   return
  }
  // Farther away: take the shortest way along the roads.
  const n=closest(c.x,c.z)
  if(!map||!map.far.has(n.id)){steer(c,(s.last||p).x,(s.last||p).z,14,dt);return}
  let at=n,go=0
  for(let i=0;i<14&&go<7+c.v*.55;i++){const m=map.next.get(at.id);if(!m)break;go+=hypot(m.x-at.x,m.z-at.z);at=m}
  let far=at;for(let i=0;i<7;i++)far=map.next.get(far.id)||far
  const bend=abs(wrap(atan2(far.x-at.x||.01,far.z-at.z||.01)-atan2(at.x-c.x,at.z-c.z)))
  const arrived=map.far.get(n.id)<14
  if(arrived&&!s.seen&&think>.2){goal=nodes[(random()*nodes.length)|0];if(hypot(goal.x-c.x,goal.z-c.z)<240)map=flow(goal,500)}
  steer(c,at.x,at.z,arrived&&!s.seen?7:max(11,(33+s.heat*2.4)*(1-min(.75,bend*.55))),dt)
 }
 return {
  units,state:s,crime,raise,clear,wreck,
  set busted(f){onBusted=f},
  get active(){return s.heat>0},
  // A new colour only works when nobody watched you go in.
  get watched(){return s.heat>0&&(units.some(u=>u.mode==='hunt'&&u.see&&hypot(u.p.x-this.px,u.p.z-this.pz)<130)||s.hidden<1.5)},
  px:0,pz:0,
  arrive(trip,p){
   strip.visible=false;map=goal=null
   for(const u of [...units])if(u.mode==='hunt'&&hypot(u.p.x-this.px,u.p.z-this.pz)<105&&u.p.v>2){trip.shift(u.p);u.p.safe=null;u.p.lip=u.p.air=null}else remove(u)
   if(s.last)s.last={x:p.x,z:p.z}
  },
  quit(){clear();for(const u of [...units])remove(u)},
  // One call for every 1/60 s of driving.
  tick(p,dt,fleet){
   clock+=dt;this.px=p.x;this.pz=p.z
   for(const u of [...units]){
    brain(u,p,dt)
    if(!units.includes(u))continue
    const c=u.p,before=c.damage
    if(!c.fixed)advance(c,dt)
    c.damage=before+(c.damage-before)*.4
    const hit=bump(p,c,u.mode==='block'&&!c.fixed?soft:(q,i)=>soft(q,i*1.25),(q,i)=>soft(q,i*(u.mode==='block'?6:3.2)))
    if(hit>2.2){
     if(u.mode==='block'&&hit>11){c.fixed=false;c.v+=hit*.3;wreck(u,'Roadblock smashed')}
     else if(s.heat)s.points+=.05*hit/6
     else crime(1.4,'You hit a police car',p)
     if(hit>4&&s.points>s.heat*2)crime(.3,'Ramming the police',p)
    }
    if(c.damage>.8&&u.mode==='hunt')wreck(u,'Police car wrecked')
    for(const f of fleet)if(f.mesh.visible&&abs(f.x-c.x)<4&&abs(f.z-c.z)<4&&hypot(f.x-c.x,f.z-c.z)<2.2+f.r*.5){const q=hypot(f.x-c.x,f.z-c.z)||1;c.x-=(f.x-c.x)/q*.12;c.z-=(f.z-c.z)/q*.12;c.v*=.97}
    c.contact=null
   }
   for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++)bump(units[i].p,units[j].p,()=>0,()=>0)
   if(strip.visible&&!p.air){
    const dx=p.x-strip.position.x,dz=p.z-strip.position.z,a=strip.rotation.y
    if(abs(dx*cos(a)-dz*sin(a))<2.7&&abs(dx*sin(a)+dz*cos(a))<1.4){p.flat=11;strip.visible=false;sfx.pop();toast('Tyres burst')}
   }
   // An ordinary patrol keeps an eye on the town.
   if(!s.heat){
    patrolIn-=dt
    if(patrolIn<0){
     patrolIn=9
     if(!p.racing&&!units.some(u=>u.mode==='patrol')){
      const spot=nodes[(random()*nodes.length)|0],d=hypot(spot.x-p.x,spot.z-p.z)
      if(d>110&&d<330&&spot.links.length===2&&!bore(spot.x,spot.z,12)){const e=spot.links[0],a=atan2(e.dx,e.dz);add('patrol',spot.x+cos(a)*2.6,spot.z-sin(a)*2.6,a,8)}
     }
    }
    return
   }
   s.since+=dt;think-=dt;spawnIn-=dt;block-=dt
   s.seen=units.some(u=>u.mode==='hunt'&&u.see&&hypot(u.p.x-p.x,u.p.z-p.z)<75+s.heat*13)||s.since<3
   if(s.seen){s.hidden=0;s.last={x:p.x,z:p.z};if(s.since>38*s.heat*s.heat**.4&&s.heat<3)raise(s.heat+1,'More units join the chase')}
   else s.hidden+=dt
   if(think<0){
    think=.55
    const q=s.last||p,n=closest(q.x,q.z)
    if(s.seen||!map||goal===null){if(n!==goal||!map){goal=n;map=flow(n,900)}}
   }
   if(spawnIn<0&&map&&(s.seen||units.length<2)&&units.filter(u=>u.mode==='hunt').length<squad[s.heat]){
    spawnIn=2.1
    const near=s.since<6?[60,130]:[120,240],list=[]
    for(const n of nodes){const d=map.far.get(n.id);if(d>near[0]&&d<near[1]&&n.links.length===2&&!bore(n.x,n.z,12)&&units.every(u=>hypot(u.p.x-n.x,u.p.z-n.z)>9))list.push(n)}
    for(let i=0;i<7&&list.length;i++){
     const n=list[(random()*list.length)|0]
     if(i<6&&hypot(n.x-p.x,n.z-p.z)<100&&sees(n.x,n.z,p.x,p.z))continue
     const m=map.next.get(n.id);if(m)add('hunt',n.x,n.z,atan2(m.x-n.x,m.z-n.z),15);break
    }
   }
   if(block<0){block=24-s.heat*2;if(s.heat>=3&&s.seen&&abs(p.v)>13&&nearest(p.x,p.z).gap<0&&!p.tunnel)roadblock(p)}
   if(s.hidden>7+s.heat*3.4){
    const n=wallet.earn(150*s.heat*(s.heat+1)+s.wrecked*100);wallet.data.escapes++;wallet.best('escape',s.heat,true);wallet.save()
    award('ESCAPED',"You lost the police   +"+money(n),'good');sfx.star();clear();return
   }
   const caught=abs(p.v)<1.7&&units.some(u=>u.mode==='hunt'&&hypot(u.p.x-p.x,u.p.z-p.z)<7.5)
   s.busted=max(0,s.busted+(caught?dt:-dt*1.5))
   if(s.busted>2.4){
    const fine=wallet.fine(150*s.heat+wallet.coins*.04)
    award('BUSTED','Fine   −'+money(fine),'bad');sfx.fail();clear();for(const u of [...units])remove(u);onBusted()
   }
  },
  draw(p,night,hold){
   const on=Math.floor(clock*5.5)%2===0
   if(blue){blue.color.setHex(on&&s.heat?0x5b9bff:0x12306e);red.color.setHex(!on&&s.heat?0xff4a52:0x641217)}
   let near=0
   for(const {p:c,mesh:m,mode} of units){
    const d=hypot(c.x-p.x,c.z-p.z);m.visible=d<340;if(!m.visible)continue
    swap(m,d,24);m.castShadow=d<75
    m.position.set(c.x,c.y,c.z);m.rotation.set(-c.slope+c.pitch,c.a,c.roll)
    m.children[0].visible=c.brake||night>.32;m.children[1].visible=night>.25
    if(mode==='hunt')near=max(near,1-d/170)
   }
   sfx.siren(hold?0:max(0,near),near>.8?1:0)
  }
 }
}
