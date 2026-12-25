import * as T from 'three'
import {traps} from '../Blackwater/network.mjs'
import {arid} from '../Blackwater/regions.mjs'
import {parts,board} from './forms.mjs'
const {abs,sin,cos,hypot,min,max,PI,random}=Math
const names={tank:'Water tower down',hoarding:'Hoarding down',logs:'Timber loose',scaffold:'Scaffold down'}
const adverts=[['MANGO FIZZ','THIRSTY? PULL OVER.','#e88a12'],['CHAI O’CLOCK','ANY TIME IS TEA TIME','#7b2d1d'],['VALLEY FM 98.6','ALL ROADS, ALL NIGHT','#1d4a7b']]
const soft=new T.MeshLambertMaterial({vertexColors:true})
// Things beside the road which fall across it when a car clips them.
// Local +Z points at the road.
function build(q,n){
 const root=new T.Group();root.position.set(q.x,q.y,q.z);root.rotation.y=q.a
 const arm=new T.Group();root.add(arm)
 const k=parts(),steel=0x5a666d,rust=0x8d5434,wood=0x7d5635
 const extra=[]
 if(q.kind==='tank'){
  for(const x of [-1.25,1.25])for(const z of [-1.25,1.25]){k.box(steel,x,3.1,z,.2,6.2,.2);k.box(0x99958a,x,.1,z,.7,.5,.7)}
  for(const y of [1.6,3.4,5.2])for(const s of [-1.25,1.25]){k.box(steel,s,y,0,.1,.1,2.5);k.box(steel,0,y,s,2.5,.1,.1)}
  for(const s of [-1.25,1.25])for(const r of [.62,-.62]){k.box(rust,s,2.5,0,.06,3.1,.06,0,r);k.box(rust,0,2.5,s,.06,3.1,.06,0,0,r)}
  k.tube(rust,0,6.3,0,2,.22);k.tube(arid?0xc58a4a:0x4f8f9c,0,7.65,0,1.85,2.6,0,0,0,1.85,24)
  for(const y of [6.6,7.6,8.7])k.ring(0x39474e,0,y,0,1.87,.05,0,PI/2)
  k.add(new T.ConeGeometry(2.05,.95,24),arid?0x9b5a2c:0x35656f,0,9.4,0);k.box(steel,1.9,4.6,0,.06,7.6,.4)
 }else if(q.kind==='hoarding'){
  for(const x of [-2.7,2.7]){k.tube(steel,x,4,0,.17,8);k.box(steel,x,2.2,-1.1,.1,4.9,.1,0,.46)}
  k.box(0x2d363c,0,5.9,.05,8.2,4.1,.16);k.box(steel,0,3.75,.35,8,.08,.6)
  const [a,b,c]=adverts[n%3],s=board(a,8,3.9,{back:c,sub:b,lit:false});s.position.set(0,5.9,.14);arm.add(s)
  const o=board(a,8,3.9,{back:c,sub:b,lit:false});o.position.set(0,5.9,-.05);o.rotation.y=PI;arm.add(o)
 }else if(q.kind==='scaffold'){
  for(const x of [-3,-1,1,3])for(const z of [-.7,.7])k.tube(0xa8b1b5,x,4,z,.055,8,0,0,0,.055,8)
  for(const y of [2,4,6,7.8]){for(const z of [-.7,.7])k.box(0xa8b1b5,0,y,z,6.2,.07,.07);k.box(wood,0,y+.06,0,6.2,.07,1.35)}
  for(const [x,y] of [[-2,1],[0,3],[2,5],[-2,5],[2,1]])k.box(0xd0a52e,x,y,.72,.05,2.8,.05,0,0,.8)
  k.box(0x3f7f57,0,5,-.76,6.2,5.8,.03);for(const x of [-2,1.2])k.box(0xb9b1a0,x,4.4,0,1,.6,.9)
 }else{
  for(const x of [-1.9,1.9]){k.box(wood,x,1.1,1.75,.22,2.2,.22);k.box(0x99958a,x,.08,0,.4,.2,3.6)}
  for(const [row,count] of [[0,4],[1,3],[2,2]])for(let i=0;i<count;i++){
   const g=new T.CylinderGeometry(.4,.42,6.4,12).rotateZ(PI/2),l=parts();l.add(g,[0x8a6038,0x7a5230,0x966b40][(row+i)%3]);for(const s of [-1,1])l.tube(0xd8b483,s*3.21,0,0,.34,.02,0,0,PI/2)
   const m=l.mesh(soft);m.castShadow=true;m.userData={y:.62+row*.7,z:(i-(count-1)/2)*.84,go:3.2+random()*7.6+row,spin:0};extra.push(m);root.add(m)
  }
 }
 const m=k.mesh(soft);m.castShadow=m.receiveShadow=true;arm.add(m)
 let pool=null
 if(q.kind==='tank'){pool=new T.Mesh(new T.CircleGeometry(1,40).rotateX(-PI/2),new T.MeshPhongMaterial({color:0x4b8794,transparent:true,opacity:.5,shininess:140,specular:0xffffff,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));pool.position.set(0,.07,q.reach);pool.visible=false;root.add(pool)}
 // A chevron board tells the player what can fall.
 const w=board('⚠',.8,.8,{back:'#f0b323',ink:'#15191f',line:'#15191f',lit:false});w.position.set(q.kind==='logs'?0:1.4,1.3,q.kind==='logs'?1.95:1.62);root.add(w)
 return {q,root,arm,extra,pool,sign:w,t:0,state:'up',count:0}
}
export function breakables(scene,{toast,sfx,fx,police}){
 let list=[],root=null
 function rest(b){
  b.state='up';b.t=0;b.count=0;b.arm.rotation.x=0;b.arm.position.y=0;b.sign.visible=true;if(b.pool)b.pool.visible=false
  for(const m of b.extra){const u=m.userData;m.position.set(0,u.y,u.z);m.rotation.x=0}
 }
 return {
  get list(){return list},
  enter(){
   if(root){scene.remove(root);root.traverse(m=>m.geometry?.dispose())}
   root=new T.Group();scene.add(root);list=traps.map(build);for(const b of list){root.add(b.root);rest(b)}
  },
  hit(b,p){
   b.state='fall';b.t=0;b.sign.visible=false;p.v*=.9;p.shock=.4;sfx.crash()
   toast(names[b.q.kind]);if(!police.active)police.crime(.7,'Damage to property',p)
  },
  update(p,dt){
   for(const b of list){
    const dx=p.x-b.q.x,dz=p.z-b.q.z,d=hypot(dx,dz)
    b.root.visible=d<420
    if(b.state==='up'){if(d<(b.q.kind==='hoarding'||b.q.kind==='scaffold'?3.1:2.7)&&abs(p.v)>5)this.hit(b,p);continue}
    b.t+=dt
    const {a,reach,kind}=b.q,time=kind==='logs'?1.5:1.35
    if(b.state==='fall'){
     const t=min(1,b.t/time)
     if(kind!=='logs')b.arm.rotation.x=t**2.4*(PI/2-(kind==='tank'?.12:.03))
     for(const m of b.extra){const u=m.userData,s=t*u.go*1.05;m.position.z=u.z+s+t*3.2;m.position.y=max(.42,u.y-t*t*4);m.rotation.x=s*2.4}
     if(t===1){
      b.state='down';b.t=0;sfx.crash()
      const cx=b.q.x+sin(a)*reach,cz=b.q.z+cos(a)*reach
      if(kind==='tank'){b.pool.visible=true;sfx.splash()}
      for(let i=0;i<(kind==='tank'?150:55);i++){
       const u=random()*2-1,w=random()*2-1,wet=kind==='tank'
       fx.add({x:cx+cos(a)*u*3.5+sin(a)*w*4,y:b.q.y+.4+random(),z:cz-sin(a)*u*3.5+cos(a)*w*4,vx:u*(wet?9:3.4),vz:w*(wet?9:3.4),vy:wet?2+random()*8:1+random()*2,size:wet?.35:.8,grow:wet?.8:1.4,life:wet?1.3:2,c:wet?0xd3eef5:arid?0xc99868:0xa79f90,alpha:wet?.62:.4,fall:wet?9.8:0,drag:wet?0:1.2,floor:b.q.y+.1})
      }
      if(this.inside(b,p)){p.v*=.3;p.damage=min(1,p.damage+.25);p.shock=1.2;p.lost=0}
     }
    }else{
     if(b.pool)b.pool.scale.setScalar(min(8.5,1+b.t*7))
     if(b.t>75&&d>240)rest(b)
     // Debris slows the player. It stops the police.
     if(this.inside(b,p)&&!p.air&&abs(p.v)>9)p.v*=1-dt*(kind==='tank'?.35:.8)
    }
    if(b.state==='down'&&b.t<60)for(const u of police.units)if(['hunt','block','patrol'].includes(u.mode)&&this.inside(b,u.p)){
     if(b.t<1.2||b.count<2&&u.p.v>13){b.count++;u.p.fixed=false;police.wreck(u,'Police car stopped')}
     else{u.mode='stuck';u.t=0;u.p.v*=.2;if(b.count<9){b.count++;toast('Police car stuck')}}
    }
   }
  },
  inside(b,p){
   const dx=p.x-b.q.x,dz=p.z-b.q.z,u=dx*sin(b.q.a)+dz*cos(b.q.a),v=dx*cos(b.q.a)-dz*sin(b.q.a)
   return u>1.5&&u<b.q.reach+4&&abs(v)<4.6
  }
 }
}
