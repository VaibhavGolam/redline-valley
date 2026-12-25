import * as T from 'three'
import {services,solid,yard,nearest} from '../Blackwater/network.mjs'
import {footprint} from '../drive.mjs'
import {colors,paints,specFor} from '../parts.mjs'
import {parts,board} from './forms.mjs'
import {wallet,money} from './wallet.mjs'
const {abs,sin,cos,hypot,min,max,atan2,PI,random,floor,exp}=Math
const $=id=>document.getElementById(id)
const wrap=a=>atan2(sin(a),cos(a)),ease=t=>{t=max(0,min(1,t));return t*t*(3-2*t)}
// Local axes: +Z faces the road. The door is in the front wall at z = FRONT.
const W=5.6,FRONT=7,BACK=-6.4,TALL=4.7,DOOR=2.35,LINTEL=3.6,BAY=-.6
export const styles={
 garage:{name:'REDLINE CUSTOMS',sub:'TUNING  ·  REPAIRS',wall:0x353c45,trim:0xe32636,floor:0x7d8288,inner:0xb9bfc4,back:'#15191f',line:'#ff4a5c',icon:'G',label:'Garage'},
 spray:{name:'RANG SPRAY SHOP',sub:'NEW COLOUR  ·  NO QUESTIONS',wall:0x1f7f78,trim:0xffa12b,floor:0xd8d8d2,inner:0xf0f1ec,back:'#0f4a46',line:'#ffb648',icon:'S',label:'Respray'},
 wash:{name:'CHAKACHAK CAR WASH',sub:'SHINE LIKE MONSOON RAIN',wall:0xe8ecef,trim:0x1c7fd0,floor:0x9fb2bd,inner:0xd5e8f1,back:'#125d9e',line:'#9fe0ff',icon:'W',label:'Car wash'}
}
const plain=new T.MeshLambertMaterial({vertexColors:true}),paving=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),room=new T.MeshBasicMaterial({vertexColors:true}),bright=new T.MeshBasicMaterial({color:0xf4fbff})
function outside(type){
 const s=styles[type],k=parts(),g=new T.Group(),deep=FRONT-BACK,mid=(FRONT+BACK)/2
 for(const x of [-1,1])k.box(s.wall,x*(W+.12),TALL/2,mid,.24,TALL,deep)
 k.box(s.wall,0,TALL/2,BACK-.12,W*2+.48,TALL,.24)
 for(const x of [-1,1]){k.box(s.wall,x*(W+DOOR)/2,TALL/2,FRONT,W-DOOR,TALL,.26);k.box(s.trim,x*(DOOR+.1),LINTEL/2,FRONT+.1,.2,LINTEL,.3)}
 k.box(s.wall,0,(TALL+LINTEL)/2,FRONT,DOOR*2,TALL-LINTEL,.26);k.box(s.trim,0,LINTEL+.1,FRONT+.1,DOOR*2+.4,.2,.3)
 k.box(0x4a5157,0,TALL+.12,mid,W*2+1,.26,deep+.8);k.box(s.trim,0,TALL+.35,FRONT+.3,W*2+1.1,.34,.3)
 k.box(0x8b9094,2.6,TALL+.65,-2,1.8,.9,1.5);k.tube(0x8b9094,-2.4,TALL+.9,-1,.35,1.4)
 for(const x of [-1,1]){k.box(0x22313b,x*4.05,2.15,FRONT+.14,1.9,1.3,.06);k.box(s.trim,x*4.05,1.42,FRONT+.18,2.1,.1,.2)}
 // The slab under the building and a painted guide lane.
 k.box(0x85888a,0,-.42,mid,W*2+1.2,.92,deep+.6)
 for(const x of [-1,1])k.box(0xf2c53a,x*(DOOR+.1),.066,FRONT+2.8,.12,.012,5.2)
 if(type==='garage'){for(let i=0;i<4;i++)k.ring(0x1a1d20,-4.7,.18+i*.24,FRONT+1,.3,.13,0,PI/2);k.tube(0xb23a2a,4.8,.5,FRONT+1,.32,.95)}
 if(type==='spray')for(let i=0;i<5;i++)k.tube([0xe33b3b,0x2f7fe0,0xf0b323,0x39a85a,0x8d45c4][i],-4.9+i*.42,.24,FRONT+.7,.17,.45)
 if(type==='wash')for(const x of [-1,1])k.tube(0x1c7fd0,x*4.9,.8,FRONT+1,.25,1.6)
 const m=k.mesh(plain);m.castShadow=m.receiveShadow=true;g.add(m)
 const sign=board(s.name,8.6,1.55,{back:s.back,sub:s.sub,line:s.line});sign.position.set(0,TALL+1.45,FRONT+.32);g.add(sign)
 const rear=new T.Mesh(sign.geometry,new T.MeshLambertMaterial({color:0x2d3338}));rear.position.set(0,TALL+1.45,FRONT+.28);rear.rotation.y=PI;g.add(rear)
 const d=parts();for(let i=0;i<9;i++)d.box(i%2?0x9ba4aa:0xaeb7bc,0,LINTEL-.2-i*.4,0,DOOR*2,.39,.09)
 const door=d.mesh(plain);door.position.set(0,0,FRONT+.02);door.castShadow=true;g.add(door)
 g.userData={door};return g
}
// Paving from the door to the tarmac. It follows the same heights as the wheels.
function driveway(q){
 const pos=[],col=[],idx=[],c=new T.Color(),S=sin(q.a),C=cos(q.a),cols=16,rows=20
 const world=(u,v)=>[q.x+u*S+v*C,q.z+u*C-v*S]
 const vertex=(u,v,y,hex)=>{pos.push(v,y-q.y,u);c.set(hex).toArray(col,col.length)}
 for(let i=0;i<=cols;i++){
  const t=i/cols*2-1
  // Find the edge of the road on this line. The mouth is wider than the yard.
  let end=q.reach-2
  for(let u=12.8;u<q.reach;u+=.1)if(nearest(...world(u,t*8.4)).gap<-.12){end=u;break}
  for(let j=0;j<=rows;j++){
   const f=j/rows,u=FRONT-.1+(end-FRONT+.1)*f,flare=6.4+1.95*max(0,(u-12.8)/(end-12.8)),v=t*flare
   const h=yard(q,...world(u,v)),slab=floor(u/3.2)%2?0x85888a:0x7d8183
   vertex(u,v,(h?.y??q.y)+.022,j===rows?0x6f7274:slab)
  }
 }
 const n=rows+1
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const a=i*n+j,b=a+n;idx.push(a,a+1,b,b,a+1,b+1)}
 // Kerbs close the two sides down to the soil.
 for(const [i,flip] of [[0,false],[cols,true]]){
  const from=pos.length/3
  for(let j=0;j<=rows;j++){const k=(i*n+j)*3,[v,y,u]=pos.slice(k,k+3);vertex(u,v,y+q.y,0x9a9da0);vertex(u,v,y+q.y-.8,0x5d6062)}
  for(let j=0;j<rows;j++){const a=from+j*2,b=a+2;flip?idx.push(a,a+1,b,b,a+1,b+1):idx.push(a,b,a+1,b,b+1,a+1)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx)
 const flat=g.toNonIndexed();flat.computeVertexNormals();g.dispose()
 const m=new T.Mesh(flat,paving);m.receiveShadow=true;return m
}
// The room is lit by its own lamps, day and night.
export function interior(type,studio=false){
 const s=styles[type],k=parts(),g=new T.Group(),z0=BACK+.02,z1=FRONT-.16,mid=(z0+z1)/2,deep=z1-z0,w=studio?7:W-.02,dark=0x23292f
 const wall=(c,x,y,z,W,H,D)=>k.box(c,x,y,z,W,H,D)
 wall(s.floor,0,.045,mid,w*2,.012,deep)
 for(let i=-5;i<=5;i+=2)for(let j=0;j<7;j++)if((i+j)%2)k.box(type==='garage'?0x6b7076:0xc4cdd2,i*w/6,.053,z0+1+j*deep/7,w/3.2,.004,deep/7.4)
 wall(s.inner,-w,TALL/2,mid,.02,TALL,deep);wall(s.inner,w,TALL/2,mid,.02,TALL,deep);wall(s.inner,0,TALL/2,z0,w*2,TALL,.02);wall(dark,0,TALL-.03,mid,w*2,.02,deep)
 for(const x of [-1,1])wall(s.inner,x*(w+DOOR)/2,TALL/2,z1,w-DOOR,TALL,.02)
 wall(s.inner,0,(TALL+LINTEL)/2,z1,DOOR*2,TALL-LINTEL,.02)
 for(const x of [-1,1]){wall(s.trim,x*(w-.02),1.25,mid,.03,.16,deep);wall(0x4b545b,x*(w-.02),.2,mid,.04,.34,deep)}
 wall(s.trim,0,1.25,z0+.02,w*2,.16,.03)
 if(type==='garage'){
  // Lift posts, tool chests, a tyre rack, a bench and an engine on a stand.
  for(const x of [-1.72,1.72]){k.box(0xc42a34,x,1.6,BAY,.24,3.2,.34);k.box(0x3c444b,x*.8,.16,BAY,.7,.09,.2);k.box(0x3c444b,x,.07,BAY,.6,.06,.7)}
  k.box(0xc42a34,0,3.2,BAY,3.7,.14,.26)
  for(let i=0;i<3;i++){k.box([0xd03038,0x2d5f9e,0xd03038][i],-4.6+i*1.15,.62,z0+.5,1.05,1.15,.65);for(let j=0;j<4;j++)k.box(0xcfd5d9,-4.6+i*1.15,.24+j*.27,z0+.84,.85,.03,.03)}
  k.box(0x72583a,3.1,.95,z0+.55,3.2,.1,.8);for(const x of [1.7,4.5])k.box(dark,x,.47,z0+.55,.1,.9,.7)
  k.box(0x9aa4ab,2.4,1.18,z0+.5,.6,.34,.4);k.tube(0xc42a34,3.5,1.18,z0+.5,.13,.36);k.box(0x2d5f9e,4.2,1.14,z0+.5,.45,.28,.36)
  k.box(0x2f363c,3,2.4,z0+.06,3.4,1.3,.06);for(let i=0;i<11;i++)k.box(0xc7ced3,1.6+i*.28,2.4+(i%3)*.13,z0+.12,.05,.7-(i%4)*.12,.04)
  for(let r=0;r<3;r++){k.box(dark,-w+.45,.5+r*1.05,1.6,.7,.06,4.2);for(let i=0;i<5;i++)k.ring(0x17191c,-w+.45,.88+r*1.05,-.1+i*.84,.25,.11,PI/2)}
  k.box(0x3c444b,w-.75,.45,2.4,.8,.1,.9);k.box(0x8f989e,w-.75,.85,2.4,.55,.6,.75);k.box(0xc42a34,w-.75,1.2,2.4,.46,.14,.7);for(let i=0;i<4;i++)k.tube(0x30373d,w-.75,1.33,2.13+i*.18,.05,.2)
  const sign=board('REDLINE CUSTOMS',4.4,.95,{back:'#15191f',line:'#ff4a5c'});sign.position.set(-2.3,3.15,z0+.05);g.add(sign)
 }else if(type==='spray'){
  for(const x of [-1,1])for(let i=0;i<9;i++)k.box(0xffffff,x*(w-.05),2.6,z0+1+i*1.4,.04,2.6,.5)
  for(let i=0;i<7;i++)k.box(0x8b9298,0,.058,z0+1.4+i*1.6,3.4,.01,.5)
  for(let i=0;i<8;i++)k.tube([0xe33b3b,0x2f7fe0,0xf0b323,0x39a85a,0x8d45c4,0xf2f2ee,0x20242a,0xef6f2a][i],-w+.5,1.62,-3+i*.5,.15,.36)
  k.box(0x6d767c,-w+.5,1.4,-1.25,.6,.07,4.4);for(const x of [-1,1])k.box(0x5f686e,x*3.1,.075,BAY,.12,.05,8)
 }else{
  for(const x of [-1,1]){k.box(0x36556a,x*2.75,.09,mid,.16,.1,deep-1);for(let i=0;i<4;i++)k.tube([0x1c7fd0,0xff7fb0,0xf0c93a,0x43c08a][i],x*(w-.5),.55,-4.2+i*.75,.26,.95)}
  for(let i=0;i<9;i++)k.box(0x4d6573,0,.058,z0+1+i*1.35,2,.01,.12)
 }
 const m=k.mesh(room,(x,y,z,nx,ny)=>{const lamp=exp(-(((abs(x)-2.6)/3.4)**2));return (.42+.36*lamp+.2*ny+.14*y/TALL)*(1-.22*exp(-y*2.2)*(ny<.5?1:0))})
 g.add(m)
 for(const x of [-2.6,2.6])for(const z of [-3.4,.4,4.2]){const l=new T.Mesh(new T.BoxGeometry(.32,.06,2.4),bright);l.position.set(x,TALL-.12,z);g.add(l)}
 return g
}
export function shops(scene,{sfx,fx,toast,award,police,repaint,hooks}){
 let list=[],root=null,visit=null,bristles,guns
 const done=new WeakSet()
 function rollers(){
  if(bristles)return
  bristles=new T.Group()
  const roll=(h)=>{const k=parts();k.tube(0x2c4f86,0,0,0,.09,h);for(let r=0;r<Math.ceil(h/.16);r++)for(let i=0;i<9;i++)k.box((r+i)%3?0x1c7fd0:0xff5f8f,cos(i*.7+r)*.24,-h/2+.08+r*.16,sin(i*.7+r)*.24,.34,.03,.07,-(i*.7+r));return k.mesh(plain)}
  const frame=parts();for(const x of [-1,1])frame.box(0x36556a,x*2.75,1.4,0,.24,2.7,.5);frame.box(0x36556a,0,2.75,0,5.7,.24,.5);bristles.add(frame.mesh(plain))
  const l=roll(2),r=roll(2),t=roll(2.5);t.rotation.z=PI/2;bristles.add(l,r,t);bristles.userData={l,r,t}
  guns=[-1,1].map(s=>{const k=parts();k.box(0x5f686e,0,.45,0,.3,.7,.3);k.box(0xffa12b,-s*.35,1.15,0,1,.1,.1);k.tube(0x20262b,-s*.9,1.1,0,.05,.3,0,0,PI/2);k.box(0x5f686e,0,.95,0,.12,.6,.12);return k.mesh(plain)})
 }
 function near(p){
  let best=null,d=20
  for(const b of list){
   const dx=p.x-b.q.x,dz=p.z-b.q.z,u=dx*sin(b.q.a)+dz*cos(b.q.a),v=dx*cos(b.q.a)-dz*sin(b.q.a)
   if(u>FRONT-.5&&u<FRONT+12&&abs(v)<6){const e=hypot(u-FRONT,v);if(e<d){d=e;best=b}}
  }
  return best
 }
 // A smooth path between two parked positions, in the shop's own axes.
 function path(A,B,t){
  const L=hypot(B.x-A.x,B.z-A.z)*.9,h=t*t,k=h*t,a=2*k-3*h+1,b=k-2*h+t,c=3*h-2*k,d=k-h
  const x=a*A.x+b*L*sin(A.a)+c*B.x+d*L*sin(B.a),z=a*A.z+b*L*cos(A.a)+c*B.z+d*L*cos(B.a)
  return [x,z]
 }
 const place=(b,x,z)=>[b.q.x+x*cos(b.q.a)+z*sin(b.q.a),b.q.z-x*sin(b.q.a)+z*cos(b.q.a)]
 function pose(p,b,A,B,t,dt){
  const [x,z]=path(A,B,ease(t)),[X,Z]=path(A,B,ease(min(1,t+.02))),d=hypot(X-x,Z-z)
  const local=d>.004?atan2(X-x,Z-z):t<.5?A.a:B.a,[wx,wz]=place(b,x,z),out=z>FRONT+3?yard(b.q,wx,wz):null,old=hypot(wx-p.x,wz-p.z)
  p.steer=max(-1,min(1,wrap(p.a-local-b.q.a)*9));p.x=wx;p.z=wz;p.a=local+b.q.a;p.y=out?.paved||z>FRONT+7?(out||yard(b.q,wx,wz))?.y??p.y:b.q.y+.05
  p.spin+=old/.34;p.rearSpin=p.spin;p.v=old/max(.001,dt);p.slope=p.crossSlope=p.pitch=p.roll=0;p.rpm=1100+p.v*160;p.gas=.2
 }
 function say(text,f){$('curtain').classList.add('shut');setTimeout(()=>{f();$('curtain').classList.remove('shut')},text)}
 function leave(){
  const v=visit;if(!v||v.stage==='turn')return
  v.stage='turn';$('booth').hidden=true
  say(300,()=>{
   const {p,b}=v;p.a=b.q.a;[p.x,p.z]=place(b,0,BAY);p.v=0;v.stage='out';v.t=0;v.open=0;sfx.door()
   if(v.foam)v.foam.visible=false;if(bristles)bristles.visible=false;for(const g of guns||[])g.visible=false
  })
 }
 function begin(stage){visit.stage=stage;visit.t=0}
 function booth(){
  const v=visit,now=specFor(v.p.vehicle)[0]
  v.pick=[8,2,10,9,13,1,5,12,4,14,3,11,7,6].filter(i=>i!==now)[floor(random()*13)]
  $('booth').hidden=false
  $('booth').firstElementChild.textContent=police.active?'New colour, clean record':'Pick a colour'
  $('boothSwatches').replaceChildren(...[6,8,2,10,9,13,1,5,12,4,14,3,11,7].map(i=>{
   const e=document.createElement('button');e.style.backgroundColor=colors[i];e.title=paints[i];e.setAttribute('aria-label',paints[i])
   e.setAttribute('aria-pressed',String(i===v.pick));e.onclick=()=>{v.pick=i;for(const o of $('boothSwatches').children)o.setAttribute('aria-pressed',String(o===e))};return e
  }))
  $('boothGo').textContent='Respray  ·  '+money(200)
  $('boothGo').onclick=()=>{
   if(!wallet.spend(200)){toast('Not enough coins');return}
   $('booth').hidden=true;v.from=hooks.paint().color.clone();v.to=new T.Color(colors[v.pick]);begin('spray');sfx.spray(4.6);v.p.damage=v.p.flat=0;v.p.dents.fill(0)
  }
  $('boothLeave').onclick=leave
 }
 // Foam sticks to the real shape of the car. A few rays a frame find the spots.
 function lather(v,dt){
  if(!v.foam){
   v.foam=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial({color:0xffffff,emissive:0x8fa3ad,transparent:true,opacity:.93}),170);v.foam.count=0;v.foam.frustumCulled=false;scene.add(v.foam);v.blobs=[];v.ray=new T.Raycaster();v.ray.camera=new T.PerspectiveCamera()
  }
  const car=hooks.car(),[w,l]=footprint(v.p)
  if(v.blobs.length<170)for(let i=0;i<4;i++){
   const top=random()<.55,s=random()<.5?1:-1,z=(random()*2-1)*l,o=top?new T.Vector3((random()*2-1)*w*.95,3,z):new T.Vector3(s*2.2,.35+random()*.8,z)
   v.ray.set(o.applyMatrix4(car.root.matrixWorld),new T.Vector3(top?0:-s,top?-1:0,0).transformDirection(car.root.matrixWorld));v.ray.far=3.2
   const hit=v.ray.intersectObject(car.root,true).find(h=>h.object.visible&&!h.object.material.transparent)
   if(hit)v.blobs.push({at:hit.point,z,size:.07+random()*.12,seed:random()})
  }
 }
 function foam(v,cover,rinse){
  const o=new T.Object3D();let n=0
  for(const b of v.blobs){const f=(b.z+2.5)/5,k=ease((cover*1.3-f)*4)*(1-ease((rinse*1.4-f)*4));if(k<.02)continue;o.position.copy(b.at);o.position.y-=rinse*.1*b.seed;o.scale.setScalar(b.size*k);o.updateMatrix();v.foam.setMatrixAt(n++,o.matrix)}
  v.foam.count=n;v.foam.instanceMatrix.needsUpdate=true
 }
 return {
  get list(){return list},get busy(){return !!visit},get visit(){return visit},
  enter(){
   if(root)scene.remove(root)
   root=new T.Group();scene.add(root)
   list=services.map(q=>{
    const g=outside(q.type),inn=interior(q.type);g.add(inn,driveway(q));g.position.set(q.x,q.y,q.z);g.rotation.y=q.a;root.add(g)
    const ring=new T.Mesh(new T.RingGeometry(1.25,1.6,40).rotateX(-PI/2),new T.MeshBasicMaterial({color:styles[q.type].line,transparent:true,opacity:.75,depthWrite:false}));ring.position.set(0,.08,FRONT+4);g.add(ring)
    const b={q,g,inn,ring,door:g.userData.door,open:0}
    if(!done.has(q)){
     done.add(q)
     const post=(x,z)=>{const [X,Z]=place(b,x,z);solid(X,Z,.32,.32,true)}
     for(let z=BACK;z<=FRONT;z+=.6){post(-W-.1,z);post(W+.1,z)}
     for(let x=-W;x<=W;x+=.6){post(x,BACK-.1);post(x,FRONT)}
     const [X,Z]=place(b,0,0);solid(X,Z,4.2,4.2)
    }
    return b
   })
  },
  prompt(p){
   if(visit||p.air)return null
   const b=near(p);if(!b||abs(p.v)>9)return null
   const {type}=b.q
   if(type!=='garage'&&p.vehicle==='bike'&&type==='spray')return {text:'The spray shop only takes cars',no:true}
   if(police.active&&police.watched)return {text:type==='spray'?'Lose sight of the police first':'Not while the police can see you',no:true}
   if(police.active&&type!=='spray')return {text:'Shake off the police first',no:true}
   if(p.racing||p.job)return {text:'Finish what you started first',no:true}
   return {text:type==='garage'?'Enter garage':type==='spray'?'Respray  ·  '+money(200):'Wash the car  ·  '+money(60),act:()=>this.start(p,b)}
  },
  start(p,b){
   if(b.q.type==='wash'&&wallet.coins<60)return toast('Not enough coins')
   rollers()
   const dx=p.x-b.q.x,dz=p.z-b.q.z
   visit={p,b,type:b.q.type,stage:'in',t:0,open:b.open,A:{x:dx*cos(b.q.a)-dz*sin(b.q.a),z:dx*sin(b.q.a)+dz*cos(b.q.a),a:wrap(p.a-b.q.a)},B:{x:0,z:BAY,a:PI}}
   // Turn towards the door in one movement, even from the wrong side.
   if(abs(wrap(visit.A.a-PI))>1.9)visit.A.a=PI
   p.lat=p.yaw=0;p.brake=0;p.indoors=true;hooks.hold(true);sfx.door()
  },
  leave,
  // Runs the visit. Returns true while the shop controls the car and the camera.
  update(dt,p,cam){
   for(const b of list){
    const d=hypot(p.x-b.q.x,p.z-b.q.z);b.g.visible=d<330;b.inn.visible=d<60
    const want=visit?.b===b?visit.open:0
    b.open+=(want-b.open)*min(1,dt*4.5);b.door.scale.y=max(.04,1-b.open*.96);b.door.position.y=LINTEL*(1-b.door.scale.y)
    b.ring.visible=!visit;b.ring.scale.setScalar(1+.07*sin(performance.now()*.004))
   }
   if(!visit)return false
   const v=visit,{b,type}=v;v.t+=dt
   const look=(x,y,z,X,Y,Z,fov=52)=>{const [a,c]=place(b,x,z),[d,e]=place(b,X,Z);cam.position.set(a,b.q.y+y,c);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(d,b.q.y+Y,e)}
   if(v.stage==='in'){
    v.open=1
    const t=v.t/2.7;pose(p,b,v.A,v.B,t,dt)
    const dx=p.x-b.q.x,dz=p.z-b.q.z,z=dx*sin(b.q.a)+dz*cos(b.q.a),x=dx*cos(b.q.a)-dz*sin(b.q.a)
    if(t<.46)look(8.4,2.3,FRONT+9.5,x,1,z,48);else look(-4.3,2.2,BACK+1.2,x,.8,z,62)
    if(t>=1){p.v=0;p.steer=0;begin('close');v.open=0;sfx.door()}
   }else if(v.stage==='close'){
    look(-4.3+v.t*.5,2.2-v.t*.2,BACK+1.2,0,.8,BAY,62)
    if(v.t>1.05){
     if(type==='garage'){begin('menu');hooks.garage(()=>{begin('back')})}
     else if(type==='spray'){begin('pick');booth()}
     else{wallet.spend(60);begin('soap');sfx.water(2.4);const [x,z]=place(b,0,BAY-3.4);bristles.position.set(x,b.q.y+.05,z);bristles.rotation.y=b.q.a;bristles.visible=true;if(!bristles.parent)scene.add(bristles)}
    }
   }else if(v.stage==='menu')look(4.4,1.9,4.6,0,.8,BAY,54)
   else if(v.stage==='back'){look(4.4,1.9,4.6,0,.8,BAY,54);if(v.t>.35)leave()}
   else if(v.stage==='pick'){const a=v.t*.16+.6;look(sin(a)*4.6,1.7,BAY+cos(a)*4.9,-.9*cos(a),.7,BAY,50)}
   else if(v.stage==='spray'){
    const t=min(1,v.t/4.6),pass=sin(v.t*2.7)*2.3,paint=hooks.paint()
    paint.color.lerpColors(v.from,v.to,ease((t-.12)/.72))
    guns.forEach((g,i)=>{const s=i?1:-1,[x,z]=place(b,s*3.1,BAY+pass*(i?1:-1));g.position.set(x,b.q.y,z);g.rotation.y=b.q.a;g.visible=true;if(!g.parent)scene.add(g)
     if(t<.9)for(let k=0;k<2;k++){const [X,Z]=place(b,s*2.15,BAY+pass*(i?1:-1)),d=[-s*cos(b.q.a),s*sin(b.q.a)];fx.add({x:X,y:b.q.y+1.1,z:Z,vx:d[0]*3+random()-.5,vz:d[1]*3+random()-.5,vy:random()*.8-.3,size:.16,grow:1.5,life:.75,c:v.to,alpha:.17,drag:2.4})}})
    const a=.9+v.t*.42;look(sin(a)*4.7,1.5+.5*sin(v.t*.7),BAY+cos(a)*5,0,.75,BAY,52)
    if(t===1){
     repaint(v.pick);const free=police.active;police.clear();p.dirt=0
     award(free?'CLEAN RECORD':paints[v.pick].toUpperCase(),free?'The police no longer recognise your car':'Fresh paint and full repair','good');sfx.star();begin('show')
    }
   }else if(v.stage==='show'){const a=2.8+v.t*.5;look(sin(a)*4.4,1.25,BAY+cos(a)*4.8,0,.7,BAY,48);if(v.t>1.7)leave()}
   else if(['soap','scrub','rinse','dry'].includes(v.stage)){
    const len={soap:2.4,scrub:3.2,rinse:2.2,dry:1.9}[v.stage],t=min(1,v.t/len),{l,r,t:top}=bristles.userData
    const along=v.stage==='soap'?-3.4+6.8*t:v.stage==='scrub'?3.4-6.8*t:v.stage==='rinse'?-3.4+6.8*t:3.4-6.8*t
    const [x,z]=place(b,0,BAY+along);bristles.position.set(x,b.q.y+.05,z)
    const scrub=v.stage==='scrub',[w]=footprint(p),hug=scrub?w+.42:2.35,over=abs(along)<1.1?1.62:abs(along)<2.2?1.25:.95
    l.position.x+=(-hug-l.position.x)*min(1,dt*6);r.position.x+=(hug-r.position.x)*min(1,dt*6);l.position.y=r.position.y=1.1
    top.position.y+=((scrub?over+.2:2.35)-top.position.y)*min(1,dt*5)
    if(scrub){l.rotation.y+=dt*13;r.rotation.y-=dt*13;top.rotation.x-=dt*13}
    lather(v,dt)
    const wet=v.stage==='soap'||v.stage==='rinse'
    for(let k=0;k<(wet?5:3);k++){
     const s=random()<.5?1:-1,up=random()<.4,[X,Z]=place(b,up?(random()*3-1.5):s*2.5,BAY+along+(random()-.5)*.4),d=[-s*cos(b.q.a),s*sin(b.q.a)]
     if(v.stage==='dry')fx.add({x:X,y:b.q.y+(up?2.5:1.2),z:Z,vx:up?0:d[0]*7,vz:up?0:d[1]*7,vy:up?-6:0,size:.12,grow:1.2,life:.35,c:0xe9f6ff,alpha:.12})
     else fx.add({x:X,y:b.q.y+(up?2.55:.5+random()*1.4),z:Z,vx:up?random()-.5:d[0]*(5+random()*2),vz:up?random()-.5:d[1]*(5+random()*2),vy:up?-4:random()-.2,size:wet?.07:.13,grow:wet?.5:.35,life:wet?.42:.8,c:v.stage==='rinse'?0xcfefff:0xffffff,alpha:.5,fall:wet?5:2,floor:b.q.y+.08})
    }
    foam(v,v.stage==='soap'?t:1,v.stage==='rinse'?t:v.stage==='dry'?1:0)
    if(scrub)p.dirt=min(p.dirt||0,1-t)
    // Look along the bay, through the arch, so its posts never hide the car.
    if(v.stage==='soap')look(-1.7+t*.5,2.1,FRONT-1,0,.75,BAY,50);else if(scrub)look(1.9-t*.7,1.5,FRONT-1.1,0,.85,BAY,48);else if(v.stage==='rinse')look(-1.8+t*.4,1.9,BACK+.5,0,.75,BAY,56);else look(1.2-t*2,1.2,FRONT-1.2,0,.7,BAY,46)
    if(t===1){
     const next={soap:'scrub',scrub:'rinse',rinse:'dry'}[v.stage]
     if(next){begin(next);next==='scrub'?sfx.brush(3.2):next==='rinse'?sfx.water(2.2):sfx.blow(1.9)}
     else{p.dirt=0;p.shine=300;award('CHAKACHAK','Sparkling clean  ·  +20% coins for five minutes','good');sfx.star();begin('show')}
    }
   }else if(v.stage==='turn'){look(4.4,1.9,4.6,0,.8,BAY,54)}
   else if(v.stage==='out'){
    v.open=1
    const t=max(0,(v.t-.75)/2.1);pose(p,b,{x:0,z:BAY,a:0},{x:0,z:FRONT+6.2,a:0},min(1,t),dt)
    look(6.4,1.9,FRONT+11,0,.9,(BAY+(FRONT+6.2-BAY)*min(1,t))*.8+1,46)
    if(t>=1){
     v.foam?.removeFromParent();v.foam?.dispose()
     Object.assign(p,{v:2,steer:0,lat:0,yaw:0,indoors:false,gear:p.manual?1:p.gear||1});visit=null;hooks.hold(false);return false
    }
   }
   return true
  }
 }
}
