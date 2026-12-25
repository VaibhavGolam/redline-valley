import * as T from 'three'
import {shaders} from '../lod.mjs'
import {vehicle} from '../car.mjs'
import {fleet as garage,ratings} from '../fleet.mjs'
import {clean,buildStats,models} from '../parts.mjs'
import {descent,services,spawn,junctions} from '../Blackwater/network.mjs'
import {area,key} from '../Blackwater/regions.mjs'
import {loop} from '../Blackwater/traffic.mjs'
import {wallet,money} from './wallet.mjs'
import {parts,board} from './forms.mjs'
import {cordon} from './cordon.mjs'
import {marks} from '../Blackwater/map.mjs'
import {pilot,line,chase,steer,advance,bump,soft} from './pilot.mjs'
const {abs,sin,cos,hypot,min,max,PI,random,floor,round,ceil}=Math
const $=id=>document.getElementById(id)
const crew=['Kabir','Tara','Imran','Leela','Dev','Zoya','Rohan','Mira']
const place=n=>n+(['TH','ST','ND','RD'][n%100>10&&n%100<14?0:n%10]||'TH')
const GRID=9
// Street races on the town's own roads, with rivals that use the player's physics.
export function racing(scene,{toast,award,sfx,hooks,fmt}){
 let list=[],root=null,race=null
 const cars=new Map(),plans=new Map()
 const neon=new T.MeshBasicMaterial({color:0xffb12e,transparent:true,opacity:.9}),goal=new T.MeshBasicMaterial({color:0x58e08a,transparent:true,opacity:.9})
 const gate=[0,1].map(()=>{const g=new T.Group();for(const s of [-1,1]){const m=new T.Mesh(new T.CylinderGeometry(.16,.16,5,8),neon);m.position.set(s*7,2.5,0);g.add(m);const c=new T.Mesh(new T.ConeGeometry(.6,1.1,4),neon);c.position.set(s*7,5.7,0);c.rotation.x=PI;g.add(c)}g.visible=false;scene.add(g);return g})
 function plan(){
  const out=[]
  const start=path=>{let best=0,far=-1;path.forEach((n,i)=>{if(n.links.length!==2)return;const d=min(60,...junctions.map(j=>hypot(j.x-n.x,j.z-n.z)),...services.map(q=>hypot(q.entry.x-n.x,q.entry.z-n.z)),hypot(spawn.x-n.x,spawn.z-n.z)*.8);if(d>far+.5){far=d;best=i}});return [...path.slice(best),...path.slice(0,best)]}
  const add=(id,name,path,laps,skill,entry,prize)=>{const pts=line(path,laps>0);pts.y=path;out.push({id:key+'-'+id,name,pts,laps,skill,entry,prize,x:pts[GRID].x,z:pts[GRID].z,a:pts[GRID].a})}
  add('ring',(area?.name||'Blackwater')+' Ring',start(loop(0)),2,.84,100,900)
  add('streets','Back Streets',start(loop(2)),3,.93,200,1700)
  add('run',descent.name.replace(/ Sprint$/,'')+' Sprint',descent.path,0,.99,300,2600)
  return out
 }
 function shut(result){
  if(!race)return
  for(const g of gate)g.visible=false
  $('racePanel').hidden=true;race.done=true;race.left=4;hooks.traffic(true);race.p.racing=false
  race.cordon?.remove();race.cordon=null;marks.race=null
  if(result)return
  for(const f of race.rivals)f.car.root.visible=false
  race=null
 }
 return {
  get list(){return list},get current(){return race},get frozen(){return !!race&&race.count>0},
  enter(){
   if(root)scene.remove(root)
   if(!plans.has(key))plans.set(key,plan())
   list=plans.get(key);root=new T.Group();scene.add(root)
   for(const q of list){
    // A chequered line across the road and a board beside it.
    const k=parts();for(let i=-6;i<6;i++)for(let j=0;j<2;j++)k.box((i+j)%2?0xf5f5f0:0x17191d,i*.9+.45,.035,j*.9,.9,.012,.9)
    const m=k.mesh(new T.MeshLambertMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-3}));m.receiveShadow=true
    const g=new T.Group();g.add(m)
    const s=board(q.name.toUpperCase(),3.6,1.1,{back:'#15191f',ink:'#ffb12e',sub:'STREET RACE',line:'#fff7db'});s.position.set(7.6,2.6,-.3);s.rotation.y=PI;g.add(s)
    const post=parts();for(const x of [6.2,9])post.box(0x4d565d,x,1.3,-.24,.1,2.7,.1);post.box(0x20262c,7.6,2.6,-.2,3.7,1.2,.06);g.add(post.mesh(new T.MeshLambertMaterial({vertexColors:true})))
    const y=hooks.height(q.x,q.z),Y=hooks.height(q.x+sin(q.a),q.z+cos(q.a));g.position.set(q.x,y,q.z);g.rotation.set(-Math.atan(Y-y),q.a,0,'YXZ');root.add(g)
   }
  },
  prompt(p){
   if(race||p.racing||p.job||p.air)return null
   const q=list.find(q=>hypot(q.x-p.x,q.z-p.z)<8);if(!q||abs(p.v)>4)return null
   const best=wallet.data.records[q.id]
   return {text:q.name+'  ·  '+(q.laps?q.laps+' laps':'Sprint')+'  ·  Entry '+money(q.entry)+'  ·  Win '+money(q.prize)+(best?'  ·  Best '+fmt(best):''),act:()=>this.begin(p,q)}
  },
  begin(p,q){
   if(!wallet.spend(q.entry))return toast('Not enough coins for the entry fee')
   $('curtain').classList.add('shut');p.racing=true;p.v=0
   const mine=ratings(p.vehicle)[0],near=Object.keys(models).filter(id=>id!=='bike'&&id!==p.vehicle).sort((a,b)=>abs(ratings(a)[0]-mine)-abs(ratings(b)[0]-mine)).slice(0,6).sort(()=>random()-.5).slice(0,4)
   race={q,p,rivals:[],time:0,count:0,near,me:{p,i:GRID-7,gone:-7,wide:0},lost:0,back:0,building:true}
   hooks.traffic(false);race.cordon=cordon(scene,q);marks.race={path:q.pts.y,loop:q.laps>0,stops:race.cordon.stops}
  },
  // Builds one rival per frame behind the curtain.
  prepare(){
   const {q,p,near}=race,id=near[race.rivals.length]
   if(id){
    if(!cars.has(id))cars.set(id,vehicle(scene,id))
    const car=cars.get(id),i=race.rivals.length,at=GRID-1-floor(i/2)*2-(i%2),s=i%2?-2.1:2.1,n=q.pts.at(at)
    if(!car.root.parent)scene.add(car.root)
    const level=1+floor(q.skill*3-1.6),spec=clean([1+floor(random()*14)]);car.apply(spec);car.root.visible=true;car.prepare()
    const r=pilot(id,n.x+cos(n.a)*s,n.z-sin(n.a)*s,n.a);r.tune={...buildStats(spec),power:1+level*.06,grip:1.04+level*.02,stop:1.1};r.racing=r.plain=true
    race.rivals.push({car,p:r,i:at,gone:at-GRID,wide:0,name:crew[(i*3+q.name.length)%8],offset:s*.4,skill:q.skill*(1.02-i*.028),shift:random()*9});return
   }
   // Shaders for the new cars and barriers are made ready before the curtain opens.
   if(!race.ready){race.ready='wait';const r=race;shaders.ready().finally(()=>r.ready='done')}
   if(race.ready!=='done')return
   const n=q.pts.at(GRID-6);Object.assign(p,{x:n.x+cos(n.a)*2.1,z:n.z-sin(n.a)*2.1,a:n.a,v:0,lat:0,yaw:0,steer:0,gear:1,gas:0,drift:0,run:null})
   race.me.i=GRID-6;race.me.gone=-6;race.building=false;race.count=3.6;race.beep=4
   hooks.settle();$('curtain').classList.remove('shut');$('racePanel').hidden=false
  },
  quit(){if(race){const r=race;shut();r.p.racing=false}},
  tick(p,dt){
   if(!race||race.building)return
   if(race.count>0)return
   const {q}=race,n=q.pts.length,laps=max(1,q.laps),total=q.laps?laps*n:n-GRID-6
   race.time+=dt
   const me=race.me;chase(me,q.pts)
   for(const f of race.rivals){
    const t=chase(f,q.pts,f.skill,f.offset+sin(race.time*.5+f.shift)*.8)
    const gap=(me.gone-f.gone)*4,push=race.done?.8:1+max(-.13,min(.15,gap/300))
    // Go around whoever is in the way.
    for(const o of [me,...race.rivals])if(o!==f){const dx=o.p.x-f.p.x,dz=o.p.z-f.p.z,u=dx*sin(f.p.a)+dz*cos(f.p.a),v=dx*cos(f.p.a)-dz*sin(f.p.a);if(u>0&&u<13&&abs(v)<2.3&&o.p.v<f.p.v+1.5){const s=v>0?-2.7:2.7;t.x+=cos(f.p.a)*s*(1-u/16);t.z-=sin(f.p.a)*s*(1-u/16)}}
    steer(f.p,t.x,t.z,f.finished&&!q.laps?0:t.v*push,dt)
    if(gap>25&&f.p.v>8&&f.p.v<t.v*push)f.p.v+=dt*1.6
    const before=f.p.damage;advance(f.p,dt);f.p.damage=min(.5,before+(f.p.damage-before)*.2);f.p.contact=null
    // Lost or stuck out of sight: set down on the line again.
    if((f.wide>14||f.p.tries>2)&&hypot(f.p.x-p.x,f.p.z-p.z)>70){const s=q.pts.at(f.i);Object.assign(f.p,{x:s.x,z:s.z,a:s.a,v:8,lat:0,yaw:0,tries:0,stuck:0,reverse:0})}
    bump(p,f.p,soft,()=>0)
    if(!f.finished&&f.gone>=total){f.finished=race.time;race.home=(race.home||0)+1}
   }
   for(let i=0;i<race.rivals.length;i++)for(let j=i+1;j<race.rivals.length;j++)bump(race.rivals[i].p,race.rivals[j].p,()=>0,()=>0)
   if(race.done){race.left-=dt;if(race.left<0){for(const f of race.rivals)f.car.root.visible=false;race=null}return}
   if(me.gone>=total){
    const at=(race.home||0)+1,share=[0,1,.5,.25][at]||0,coins=wallet.earn(q.prize*share)
    const best=wallet.best(q.id,race.time)
    if(at===1){wallet.data.wins++;wallet.star(q.id+'-win',3);wallet.save()}
    award(at===1?'YOU WIN':place(at)+' PLACE',fmt(race.time)+(best?'  ·  Best time':'')+(coins?'   +'+money(coins):''),at===1?'good':at>3?'bad':'');at===1?sfx.star():sfx.beep(true)
    shut(true);hooks.after(at);return
   }
   // Over the grass or the wrong way round: put the car back on the course.
   const s=q.pts.at(me.i),turned=abs(p.v)>5&&cos(p.a-s.a)*p.v<-2
   race.lost=me.wide>27?race.lost+dt:0;race.back=turned?race.back+dt:0
   if(race.lost>1||race.back>3.5){
    toast(race.lost>1?'Off course':'Wrong way');race.lost=race.back=0
    Object.assign(p,{x:s.x,z:s.z,a:s.a,y:hooks.height(s.x,s.z),v:race.back?0:min(12,abs(p.v)),lat:0,yaw:0,steer:0,drift:0,air:null,vy:0,gear:1});hooks.settle()
   }
  },
  draw(p,dt,night,paused){
   if(!race)return
   if(race.building){if(!paused)this.prepare();return}
   if(race.count>0&&!paused){
    race.count-=dt;const n=ceil(race.count)
    if(n<race.beep){race.beep=n;$('countdown').hidden=false;$('countdown').textContent=n>0?min(3,n):'GO';sfx.beep(n<=0);if(n<=0)setTimeout(()=>$('countdown').hidden=true,800)}
   }
   for(const f of race.rivals){const d=hypot(f.p.x-p.x,f.p.z-p.z),{slim,eco,tier}=scene.userData;f.car.detail(d>(tier==='ultra'?34:17)?2:slim||eco||d>9?1:0);f.car.update(f.p,false,f.p.a,0,0,dt,night)}
   const {q,me}=race,n=q.pts.length,ahead=1+race.rivals.filter(f=>f.finished||f.gone>me.gone).length
   if(race.done)return
   race.cordon.update(dt)
   const every=42,total=q.laps?q.laps*n:n-GRID-6
   gate.forEach((g,i)=>{
    const at=min(total,(floor(max(0,me.gone)/every)+1+i)*every),s=q.pts.at(GRID+at),y=hooks.height(s.x,s.z)
    g.visible=!(i&&at===total&&gate[0].userData.at===at);g.userData.at=at;g.position.set(s.x,y,s.z);g.rotation.y=s.a
    for(const m of g.children)m.material=at===total?goal:neon
   })
   $('racePanel').firstElementChild.textContent=ahead+' / '+(race.rivals.length+1)
   $('racePanel').lastElementChild.textContent=(q.laps?'Lap '+min(q.laps,1+floor(max(0,me.gone)/n))+' / '+q.laps:round(100*max(0,me.gone)/total)+'%')+'   '+fmt(race.time)
  }
 }
}
