import * as T from 'three'
import {L,at,angle,height,junction} from './track.mjs'
import {stops} from './wayside.mjs'
import {parts} from './Street/forms.mjs'
import {figures,outfit} from './Blackwater/people.mjs'
const {abs,sin,cos,hypot,min,max,PI,floor}=Math
// Animals, walkers, mist and festival lights along the Konkan passes.
export function ghatLife(scene){
 let seed=2027
 const rand=()=>(seed=seed*16807%2147483647)/2147483647
 const paint=new T.MeshLambertMaterial({vertexColors:true}),glow=new T.MeshBasicMaterial({vertexColors:true})
 const cached=new Map(),once=(k,f)=>{if(!cached.has(k))cached.set(k,f());return cached.get(k)}
 const form=(name,f)=>{const m=new T.Mesh(once(name,()=>{const k=parts();f(k);return k.mesh(paint).geometry}),paint);m.castShadow=true;return m}
 const ball=(k,c,x,y,z,w,h,l,rx=0)=>{const g=new T.SphereGeometry(1,12,9);g.scale(w,h,l);k.add(g,c,x,y,z,0,rx)}
 const quiet=s=>s>70&&s<L-90&&(junction===null||abs(s-junction)>110)
 const straight=s=>abs(sin(angle(s+14)-angle(s-14)))<.2
 const free=s=>quiet(s)&&straight(s)&&stops.every(([d])=>abs(d-s)>28)
 const spot=(s,u)=>{const [x,z]=at(s),a=angle(s);return {x:x+u*cos(a),y:height(s),z:z-u*sin(a),a}}
 const packs=[],crowd=figures(scene,40)
 function pack(s){const q=spot(s,0),g=new T.Group();g.visible=false;scene.add(g);const o={x:q.x,z:q.z,g,all:[]};packs.push(o);return o}
 // Walking animals share one leg swing.
 function beast(o,name,s,u,turn,body,leg,places,tall){
  const g=new T.Group(),b=form(name,body),legs=places.map(([x,z])=>{const l=form(name+'leg',leg);l.position.set(x,tall,z);g.add(l);return l})
  g.add(b);const q=spot(s,u);g.position.set(q.x,q.y,q.z);g.rotation.y=q.a+turn;o.g.add(g)
  const one={g,b,legs,s,u,home:s,turn,pace:0,phase:rand()*9,name};o.all.push(one);return one
 }
 const hides=[[0xf1ead9,0xd9cdb6],[0x8c5a37,0x6d4429],[0xcfc4b2,0x3b332d]]
 function cow(o,s,u,turn){
  const tone=floor(rand()*3),[hide,dark]=hides[tone]
  const c=beast(o,'cow'+tone,s,u,turn,k=>{
   ball(k,hide,0,1.02,-.05,.36,.4,.82);ball(k,dark,0,1.4,.42,.17,.24,.24);ball(k,hide,0,1.12,.72,.2,.32,.3,-.5)
   ball(k,hide,0,1.36,1.12,.155,.17,.27,.45);ball(k,dark,0,1.24,1.34,.1,.09,.1);k.box(hide,0,.78,.62,.05,.34,.4)
   for(const x of [-1,1]){ball(k,dark,x*.22,1.41,1,.13,.055,.07);k.add(new T.ConeGeometry(.04,.34,7),0x4a4038,x*.13,1.62,1.02,0,-.35,-x*.35);ball(k,0x17120f,x*.13,1.4,1.2,.025,.03,.03)}
   k.tube(dark,0,.98,-.9,.022,.75,0,-.12);ball(k,dark,0,.6,-.94,.055,.13,.055);k.ring(0xe8a321,0,1.2,.88,.22,.03,0,.9);ball(k,0xd4a52e,0,.98,1,.05,.06,.05)
  },k=>{k.tube(hide,0,-.33,0,.062,.68,0,0,0,.09);k.tube(0x2b231d,0,-.69,0,.07,.1)},[[-.2,.45],[.2,.45],[-.2,-.52],[.2,-.52]],.74)
  return c
 }
 const dog=(o,s,u)=>{const tone=floor(rand()*3),c=[0xb9874f,0xe5d8bd,0x4a3a2f][tone];return beast(o,'dog'+tone,s,u,0,k=>{
  ball(k,c,0,.5,0,.12,.14,.33);ball(k,c,0,.63,.32,.085,.13,.12,-.5);ball(k,c,0,.75,.44,.09,.09,.11);ball(k,c,0,.71,.57,.045,.045,.09);ball(k,0x17120f,0,.73,.66,.022,.02,.02)
  for(const x of [-1,1]){k.add(new T.ConeGeometry(.04,.12,6),c,x*.06,.85,.42);ball(k,0x17120f,x*.045,.78,.525,.014,.016,.014)}
  k.tube(c,0,.66,-.38,.025,.3,0,-.7,0,.012,8)
 },k=>{k.tube(c,0,-.2,0,.028,.42,0,0,0,.038,8)},[[-.07,.22],[.07,.22],[-.07,-.24],[.07,-.24]],.42)}
 // Langurs sit on the parapet and drop behind it when a car comes close.
 function langur(o,s,side){
  const m=form('langur',k=>{
   const fur=0xb9b3a6,face=0x1d1a19
   ball(k,fur,0,.28,0,.14,.24,.13);ball(k,fur,0,.6,.05,.115,.115,.11);ball(k,face,0,.585,.12,.07,.08,.06);ball(k,0xe9e5da,0,.65,.09,.1,.05,.07)
   for(const x of [-1,1]){ball(k,fur,x*.12,.14,.12,.06,.07,.17);k.tube(fur,x*.13,.3,.13,.03,.34,0,-.5);k.box(face,x*.1,.05,.27,.06,.04,.12)}
   k.tube(fur,0,-.18,-.13,.022,.75,0,.12)
  })
  const q=spot(s,side*5.07);m.position.set(q.x,q.y+.76,q.z);m.rotation.y=q.a-side*PI/2+(rand()-.5)*1.1;o.g.add(m)
  o.all.push({name:'langur',g:m,y:q.y+.76,out:[side*cos(q.a),-side*sin(q.a)],x:q.x,z:q.z,hop:0,phase:rand()*9})
 }
 function walker(o,s,u,look,still){
  // Water pots and bundles are carried on the head.
  const g=new T.Group(),b=look===1||look===3?new T.Group():form('load'+look,k=>{
   if(look===0){k.ring(0xe9dfc8,0,1.81,0,.1,.035,0,PI/2);k.add(new T.SphereGeometry(.17,12,9),0xc47a2c,0,1.98,0);k.tube(0xdc9440,0,2.13,0,.085,.08)}
   if(look===2)k.box(0xc9a26c,0,1.95,0,.75,.28,.42)
  })
  g.add(b);const q=spot(s,u);g.position.set(q.x,q.y,q.z);g.rotation.y=q.a+(u>0?PI:0);o.g.add(g)
  const wear=Object.assign(outfit(s*1.7+u,[0xd64a2c,0x2a74ad,0xe6b22e,0x8d2f6d][look]),{brolly:look===1,size:1})
  if(look===0||look===3)Object.assign(wear,{kurta:true,hair:1,legs:look?0x5b2348:0xd64a2c})
  else if(look===2)Object.assign(wear,{hair:0,bag:false})
  o.all.push({name:'walker',g,b,s,u,home:s,way:u>0?-1:1,phase:rand()*9,still,wear,walk:0,step:rand()*6});return g
 }
 // Mist banks drift across the road, thicker in rain and early in the morning.
 const cloud=document.createElement('canvas');cloud.width=cloud.height=128
 {const c=cloud.getContext('2d');for(let i=0;i<34;i++){const a=rand()*6.28,r=rand()*34,x=64+cos(a)*r,y=64+sin(a)*r*.6,R=12+rand()*20,g=c.createRadialGradient(x,y,0,x,y,R);g.addColorStop(0,'#ffffff20');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128)}}
 const vapour=new T.SpriteMaterial({map:new T.CanvasTexture(cloud),transparent:true,depthWrite:false,opacity:0,fog:true}),banks=[]
 for(let s=260;s<L-100;s+=430+rand()*520){
  const g=new T.Group(),q=spot(s,0);g.visible=false;scene.add(g)
  for(let i=0;i<9;i++){const u=(rand()-.5)*34,p=spot(s+(rand()-.5)*70,u),m=new T.Sprite(vapour),w=13+rand()*15;m.scale.set(w,w*.42,1);m.position.set(p.x,p.y+1+rand()*2.4+max(0,abs(u)-8)*.08,p.z);m.userData={x:p.x,z:p.z,k:rand()*9};g.add(m)}
  banks.push({x:q.x,z:q.z,g})
 }
 for(let s=330;s<L-120;s+=390+rand()*330){
  let d=s;for(let i=0;i<14&&!free(d);i++)d+=16
  if(!free(d))continue
  const o=pack(d),kind=floor(rand()*5),side=rand()<.62?1:-1
  if(kind<2){for(let i=0,n=1+floor(rand()*3);i<n;i++)cow(o,d+i*3.3+rand(),(i%3===2?-side:side)*(4.15+rand()*.25),(rand()<.5?0:PI)+(rand()-.5)*.3);if(rand()<.6)walker(o,d-5,side*4.5,1+floor(rand()*2))}
  else if(kind===2)for(let i=0;i<4;i++)langur(o,d+i*1.5+rand()*.7,side)
  else if(kind===3){dog(o,d,side*4.3);dog(o,d+2.4,side*4.5);walker(o,d+9,-side*4.5,floor(rand()*4))}
  else for(let i=0;i<3;i++)walker(o,d+i*2.2,side*4.55,[0,3,0][i])
 }
 // Every tea stall gets customers and a sleeping dog. Every second one celebrates.
 const steam=[]
 let party=0
 for(const [s,dir,title,,tint] of stops)if(title){
  const o=pack(s)
  for(let i=0;i<3;i++){const g=walker(o,s-1.6+i*1.5+rand()*.4,dir*(5.35-i%2*.25),floor(rand()*4),true);g.rotation.y=angle(s)+dir*PI/2+(rand()-.5)*.9}
  dog(o,s+4.4,dir*5.3).rest=true
  const pot=spot(s+1,dir*7);for(let i=0;i<3;i++){const m=new T.Sprite(new T.SpriteMaterial({map:vapour.map,transparent:true,depthWrite:false,opacity:0}));o.g.add(m);steam.push({m,o,x:pot.x,y:pot.y+1.5,z:pot.z,k:i/3})}
  if(party++%2)continue
  const poles=parts(),lights=parts(),bright=[0xffc247,0xff5a4d,0x5fd37a,0x58b7ff,0xff7ad0]
  for(const step of [-12,-4,4,12])if(quiet(s+step)){
   const A=spot(s+step,-5.35),B=spot(s+step,5.35)
   for(const q of [A,B]){poles.tube(0x8a5a34,q.x,q.y+2.7,q.z,.05,5.6,0,0,0,.04,7);poles.box(tint,q.x,q.y+1,q.z,.13,.5,.13,q.a)}
   for(let i=0;i<=26;i++){
    const t=i/26,sag=1.1*(1-(2*t-1)**2),x=A.x+(B.x-A.x)*t,y=A.y+(B.y-A.y)*t+5.45-sag,z=A.z+(B.z-A.z)*t
    if(abs(step)===12){if(i%2===0){lights.add(new T.SphereGeometry(.085,6,5),bright[i/2%5],x,y-.1,z)}}
    else{// Marigold garland with mango leaves
     poles.add(new T.SphereGeometry(.1,6,5),i%2?0xff9a17:0xf6c21c,x,y,z);if(i%3===1)poles.box(0x3f7f2f,x,y-.22,z,.09,.3,.02,A.a)
     if(i%4===0)lights.add(new T.SphereGeometry(.06,6,5),0xffd98a,x,y-.13,z)
    }
   }
  }
  // Paper lanterns over the stall front
  for(let i=0;i<5;i++){const q=spot(s-2.8+i*1.4,dir*5.7);lights.add(new T.OctahedronGeometry(.2,1),bright[i],q.x,q.y+3.55,q.z);poles.box(0x5b4636,q.x,q.y+3.85,q.z,.012,.3,.012)}
  const P=poles.mesh(paint),Q=lights.mesh(glow);P.castShadow=true
  const g=new T.Group();g.add(P,Q);g.visible=false;scene.add(g);packs.push({x:o.x,z:o.z,g,all:[],party:Q})
 }
 let t=0,bell=0
 return (p,wet,dt,night,hour)=>{
  t+=dt
  const reach=min(330,60+2.4/scene.fog.density),loud=performance.now()-(p.horn||-9999)<700
  vapour.opacity=min(.8,.16+wet*.4+max(0,1-abs(hour-6.7)/2)*.4)*(1-night*.72)
  for(const {x,z,g} of banks){
   const d=hypot(p.x-x,p.z-z);g.visible=d<min(300,reach)
   if(g.visible)for(const m of g.children){const q=m.userData;m.position.x=q.x+sin(t*.05+q.k)*7;m.position.z=q.z+cos(t*.04+q.k)*7}
  }
  crowd.begin()
  for(const o of packs){
   o.g.visible=(p.x-o.x)**2+(p.z-o.z)**2<reach*reach
   if(!o.g.visible)continue
   for(const q of o.all){
    const {g}=q,dx=p.x-g.position.x,dz=p.z-g.position.z,d=hypot(dx,dz)
    if(q.name==='langur'){
     const scared=d<17&&abs(p.v)>3||loud&&d<45
     q.hop=max(0,min(1,q.hop+(scared?dt*2.1:-dt*.55)));const h=q.hop
     g.position.set(q.x+q.out[0]*h*2.3,q.y+sin(h*PI)*.9-h*h*2.6,q.z+q.out[1]*h*2.3);g.rotation.z=sin(t*.9+q.phase)*.05;continue
    }
    const move=v=>{q.s+=v*dt;const n=spot(q.s,q.u);g.position.set(n.x,n.y,n.z);return n.a}
    if(q.name==='walker'){
     if(q.still){g.position.y=height(q.s)+.004*sin(t*2+q.phase);g.rotation.y+=sin(t*.6+q.phase)*dt*.09;crowd.add({x:g.position.x,y:g.position.y+.02,z:g.position.z,a:g.rotation.y,phase:q.step,wave:d<16?max(0,sin(t*.7+q.phase)):0,look:q.wear});q.step+=dt*4;continue}
     // Step to the edge and wait while a car passes.
     const wait=d<13&&abs(p.v)>2;if(!wait){if(abs(q.s-q.home)>17)q.way*=-1,q.s=q.home+Math.sign(q.s-q.home)*17;const a=move(q.way*1.25);g.rotation.y=a+(q.way<0?PI:0)}
     q.walk+=((wait?0:.85)-q.walk)*min(1,dt*7);q.step+=dt*5.4*q.walk;q.b.position.y=-.13+q.walk*.024*abs(cos(q.step))
     crowd.add({x:g.position.x,y:g.position.y+.02,z:g.position.z,a:g.rotation.y,phase:q.step,walk:q.walk,look:q.wear});continue
    }
    if(q.rest){q.b.position.y=-.34;for(const l of q.legs){l.rotation.x=1.45;l.position.y=.12}continue}
    const startled=loud&&d<40||d<9&&abs(p.v)>5
    if(q.name.startsWith('dog')){
     if(abs(q.s-q.home)>14)q.way=q.s>q.home?-1:1
     q.way??=1;const v=startled?4.6:1.7,a=move(q.way*v);g.rotation.y=a+(q.way<0?PI:0);q.legs.forEach((l,i)=>l.rotation.x=sin(t*v*5+(i%3?PI:0))*.55);q.b.position.y=.02*sin(t*v*10)
    }else{
     // A horn sends a cow off the road at its own unhurried pace.
     const to=startled||abs(q.u)>4.5?Math.sign(q.u)*4.75:q.u;q.pace+=((abs(to-q.u)>.03?1:0)-q.pace)*min(1,dt*3)
     q.u+=(to-q.u)*min(1,dt*.9);move(q.pace*.9*(cos(q.turn)>0?1:-1))
     q.legs.forEach((l,i)=>l.rotation.x=q.pace*sin(t*4+(i%3?PI:0))*.36);q.b.rotation.x=.02*sin(t*.8+q.phase)
     if(d<2.1&&abs(p.v)>2){p.v*=.3;p.shock=max(p.shock||0,.35);q.u=Math.sign(q.u)*4.6;if(t-bell>2){bell=t;p.moo=true}}
    }
   }
   if(o.party)o.party.material.color.setScalar(.62+night*.75+.12*sin(t*3+o.x))
  }
  crowd.end()
  for(const s of steam)if(s.o.g.visible){const k=(t*.32+s.k)%1;s.m.position.set(s.x+sin(t+s.k*9)*.08,s.y+k*1.1,s.z);s.m.scale.setScalar(.25+k*.75);s.m.material.opacity=.7*sin(k*PI)*(1-night*.5)}
 }
}
