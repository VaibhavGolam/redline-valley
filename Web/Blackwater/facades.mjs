import * as T from 'three'
import {join} from '../lod.mjs'
// Storeys for town buildings, 12 m wide, 10 m deep and 3.18 m high with the street side at +Z.
// White parts take the colour of the building. Glass is recognised by its colour in detail.mjs.
const {sin,cos,PI,max,min,abs,floor}=Math
export const TALL=3.18
const WALL=0xffffff,PANE=0x153547,FRAME=0xf1e6cf,DARK=0x2b3843,STONE=0xd8cdb8,LEAF=0x4f8a3f,LEAF2=0x76a94c,CLAY=0xb5623c,TANK=0x3c4650,STEEL=0xaab3b8
export const looks=['balcony','ribbon','heritage','terrace']
export const roofs={balcony:'roofFlat',ribbon:'roofFlat',heritage:'roofCrown',terrace:'roofFlat'}
function builder(){
 const pos=[],nor=[],col=[],tint=new T.Color()
 const tri=(c,a,b,d,na,nb=na,nd=na)=>{
  // Turn the triangle so its front faces the way it is lit.
  const p=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],q=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],m=[na[0]+nb[0]+nd[0],na[1]+nb[1]+nd[1],na[2]+nb[2]+nd[2]]
  if((p[1]*q[2]-p[2]*q[1])*m[0]+(p[2]*q[0]-p[0]*q[2])*m[1]+(p[0]*q[1]-p[1]*q[0])*m[2]<0)[b,d,nb,nd]=[d,b,nd,nb]
  tint.setHex(c);pos.push(...a,...b,...d);nor.push(...na,...nb,...nd);for(let i=0;i<3;i++)col.push(tint.r,tint.g,tint.b)}
 const quad=(c,p,q,r,s,n,m=n)=>{tri(c,p,q,r,n,m,m);tri(c,p,r,s,n,m,n)}
 // Points round a rectangle with round corners, with the direction each faces.
 function loop(w,d,r,seg,x0=0,z0=0){
  const out=[]
  for(const [sx,sz,a0] of [[1,1,0],[1,-1,PI/2],[-1,-1,PI],[-1,1,-PI/2]])for(let i=0;i<=seg;i++){
   const a=a0+PI/2*i/seg,n=[sin(a),0,cos(a)]
   out.push([x0+sx*(w/2-r)+n[0]*r,z0+sz*(d/2-r)+n[2]*r,n])
  }
  return out
 }
 // An upright ring, with an optional lid and floor.
 function band(c,y0,y1,w,d,r,seg=3,{x=0,z=0,top=false,under=false,skip=()=>false}={}){
  const q=loop(w,d,r,seg,x,z),n=q.length
  for(let i=0;i<n;i++){const a=q[i],b=q[(i+1)%n];if(skip((a[0]+b[0])/2-x,(a[1]+b[1])/2-z))continue;quad(c,[a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],a[2],b[2])}
  for(let i=1;i<n-1;i++){
   if(top)tri(c,[q[0][0],y1,q[0][1]],[q[i][0],y1,q[i][1]],[q[i+1][0],y1,q[i+1][1]],[0,1,0])
   if(under)tri(c,[q[0][0],y0,q[0][1]],[q[i+1][0],y0,q[i+1][1]],[q[i][0],y0,q[i][1]],[0,-1,0])
  }
 }
 // Work on one of the four faces: u runs along it, y up, o out from it.
 function face(side,w,d){
  const a=side*PI/2,s=sin(a),c=cos(a),half=side%2?w/2:d/2,out=[s,0,c],along=[c,0,-s]
  const at=(u,y,o)=>[s*(half+o)+c*u,y,c*(half+o)-s*u]
  const flat=(col,u0,u1,y0,y1,o)=>quad(col,at(u0,y0,o),at(u1,y0,o),at(u1,y1,o),at(u0,y1,o),out)
  function bar(col,u0,u1,y0,y1,o0,o1,back=false){
   flat(col,u0,u1,y0,y1,o1)
   quad(col,at(u0,y1,o1),at(u1,y1,o1),at(u1,y1,o0),at(u0,y1,o0),[0,1,0]);quad(col,at(u0,y0,o0),at(u1,y0,o0),at(u1,y0,o1),at(u0,y0,o1),[0,-1,0])
   quad(col,at(u1,y0,o1),at(u1,y0,o0),at(u1,y1,o0),at(u1,y1,o1),along);quad(col,at(u0,y0,o0),at(u0,y0,o1),at(u0,y1,o1),at(u0,y1,o0),along.map(v=>-v))
   if(back)quad(col,at(u1,y0,o0),at(u0,y0,o0),at(u0,y1,o0),at(u1,y1,o0),out.map(v=>-v))
  }
  // Arched or square opening as one smooth outline.
  function hole(col,u,y0,y1,w,o,arch){
   const n=arch||0,rise=arch?w/2:0,pts=[[u-w/2,y0],[u+w/2,y0]]
   for(let i=0;i<=n;i++){const t=n?PI*i/n:0;pts.push(n?[u+cos(t)*w/2,y1-rise+sin(t)*rise]:[u+w/2,y1])}
   if(!n)pts.push([u-w/2,y1])
   for(let i=1;i<pts.length-1;i++)tri(col,at(...pts[0],o),at(...pts[i],o),at(...pts[i+1],o),out)
  }
  // A balcony with a round front.
  function deck(col,u,wide,deep,y0,y1,seg,lid=true){
   const r=min(deep*.8,wide*.3),pts=[[u-wide/2,0]]
   for(const k of [-1,1])for(let i=0;i<=seg;i++){const t=k<0?PI/2*(1-i/seg):PI/2*i/seg;pts.push([u+k*(wide/2-r)+k*sin(t)*r,deep-r+cos(t)*r])}
   pts.push([u+wide/2,0])
   for(let i=0;i<pts.length-1;i++){const [p,q]=[pts[i],pts[i+1]],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,nu=-(q[1]-p[1])/l,no=(q[0]-p[0])/l,n=[c*nu+s*no,0,-s*nu+c*no];quad(col,at(p[0],y0,p[1]),at(q[0],y0,q[1]),at(q[0],y1,q[1]),at(p[0],y1,p[1]),n)}
   if(lid)for(let i=1;i<pts.length-1;i++){tri(col,at(pts[0][0],y1,0),at(pts[i][0],y1,pts[i][1]),at(pts[i+1][0],y1,pts[i+1][1]),[0,1,0]);tri(col,at(pts[0][0],y0,0),at(pts[i+1][0],y0,pts[i+1][1]),at(pts[i][0],y0,pts[i][1]),[0,-1,0])}
  }
  return {at,flat,bar,hole,deck}
 }
 function blob(c,x,y,z,w,h,d,detail=0){
  const g=new T.IcosahedronGeometry(1,detail),p=g.attributes.position
  for(let i=0;i<p.count;i+=3){const v=[0,1,2].map(k=>[p.getX(i+k),p.getY(i+k),p.getZ(i+k)]);tri(c,...v.map(q=>[x+q[0]*w,y+q[1]*h,z+q[2]*d]),...v)}
  g.dispose()
 }
 function drum(c,x,y0,y1,z,r,n=12,r2=r){
  for(let i=0;i<n;i++){const a=2*PI*i/n,b=2*PI*(i+1)/n,p=[sin(a),0,cos(a)],q=[sin(b),0,cos(b)];quad(c,[x+p[0]*r,y0,z+p[2]*r],[x+q[0]*r,y0,z+q[2]*r],[x+q[0]*r2,y1,z+q[2]*r2],[x+p[0]*r2,y1,z+p[2]*r2],p,q);tri(c,[x,y1,z],[x+p[0]*r2,y1,z+p[2]*r2],[x+q[0]*r2,y1,z+q[2]*r2],[0,1,0])}
 }
 return {band,face,blob,drum,quad,done(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  return join(g)
 }}
}
// level 2: close, 1: across the street, 0: far away.
const make={
 balcony(b,level){
  b.band(WALL,0,TALL,12,10,level?1.1:.8,level===2?4:level?2:1)
  if(level)b.band(FRAME,-.09,.1,12.16,10.16,1.15,level===2?4:2)
  for(let side=0;side<4;side++){
   const f=b.face(side,12,10),wide=side%2?10:12,open=side%2===0
   for(const u of side%2?[-2.2,2.2]:[-3.1,3.1]){
    const w=open?3.3:1.7,y0=open?.14:.95
    if(level)f.flat(FRAME,u-w/2-.13,u+w/2+.13,y0-.1,2.66,.02)
    f.flat(PANE,u-w/2,u+w/2,y0,2.54,.045)
    if(level===2){f.bar(FRAME,u-.05,u+.05,y0,2.54,.04,.1);if(!open)f.bar(STONE,u-w/2-.2,u+w/2+.2,y0-.2,y0-.06,0,.2)}
    if(open&&level){
     f.deck(STONE,u,4.7,1.35,-.02,.16,level===2?4:2)
     f.deck(level===2?0x7fa6ad:0x7d9aa0,u,4.6,1.3,.22,.98,level===2?4:2,false)
     if(level===2){f.deck(DARK,u,4.7,1.37,.98,1.06,4);const [x,,z]=f.at(u+(side?1.5:-1.5),0,.75);b.drum(CLAY,x,.16,.5,z,.2,7,.26);b.blob(LEAF,x,.82,z,.42,.5,.42)}
    }
   }
  }
 },
 ribbon(b,level){
  const n=level===2?5:level?3:1
  b.band(WALL,0,.95,12,10,2.1,n);b.band(PANE,.95,2.86,11.76,9.76,2,n);b.band(WALL,2.86,TALL,12,10,2.1,n)
  if(!level)return
  // A sun shade runs round every floor.
  b.band(FRAME,2.8,2.95,12.9,10.9,2.5,n,{top:true,under:true})
  if(level===2){
   b.band(STEEL,.93,1.02,12.05,10.05,2.1,n,{top:true})
   for(let side=0;side<4;side++){const f=b.face(side,11.76,9.76);for(const u of side%2?[-2.6,-.87,.87,2.6]:[-3.4,-1.7,0,1.7,3.4])f.bar(STEEL,u-.045,u+.045,1,2.82,0,.1)}
  }
 },
 heritage(b,level){
  b.band(WALL,0,TALL,12,10,level?.4:.3,level===2?2:1)
  if(level)b.band(STONE,2.98,TALL,12.4,10.4,.5,level===2?2:1,{top:true,under:true})
  for(let side=0;side<4;side++){
   const f=b.face(side,12,10)
   for(const u of side%2?[-2.9,0,2.9]:[-3.9,-1.3,1.3,3.9]){
    const arch=level===2?8:level?4:0
    if(level)f.hole(STONE,u,.5,2.72,1.62,.03,arch)
    f.hole(PANE,u,.68,2.56,1.28,.055,arch)
    if(level===2){f.bar(FRAME,u-.035,u+.035,.68,2.5,.05,.09);f.bar(FRAME,u-.62,u+.62,1.62,1.69,.05,.09);f.bar(STONE,u-.98,u+.98,.42,.56,0,.24)}
   }
   if(level)for(const u of side%2?[-4.5,-1.45,1.45,4.5]:[-5.4,-2.6,0,2.6,5.4])f.bar(WALL,u-.19,u+.19,0,2.98,0,.15)
  }
 },
 terrace(b,level){
  b.band(WALL,0,TALL,12,10,level?1.6:1.2,level===2?4:level?2:1)
  for(let side=0;side<4;side++){
   const f=b.face(side,12,10),wide=side%2?6:8.2
   f.flat(PANE,-wide/2,wide/2,.12,2.62,.035)
   if(level===2)for(let i=-2;i<=2;i++)f.bar(DARK,i*wide/5-.045+wide/10*(i<0?-0:0),i*wide/5+.045,.12,2.62,.03,.1)
  }
  if(!level)return
  // Deep planted balconies wrap the whole floor.
  b.band(FRAME,-.14,.14,14.1,12.1,2.7,level===2?5:2,{top:true,under:true})
  b.band(FRAME,.14,.66,14.1,12.1,2.7,level===2?5:2)
  b.band(STONE,.14,.66,13.6,11.6,2.45,level===2?5:2)
  if(level===2)for(const [x,z,s,c] of [[-4.6,5.6,.8,LEAF],[-2.6,5.65,.55,LEAF2],[1.9,5.65,.66,LEAF],[4.5,5.55,.85,LEAF2],[6.55,2.2,.75,LEAF],[6.5,-2.4,.6,LEAF2],[-6.55,1.1,.8,LEAF2],[-6.5,-3.2,.6,LEAF],[-3.6,-5.6,.8,LEAF],[.6,-5.65,.6,LEAF2],[4.1,-5.6,.75,LEAF]])b.blob(c,x,.78,z,s*(abs(x)>6?.42:1.1),s*.52,s*(abs(x)>6?1.1:.42))
  else for(const s of [-1,1])b.blob(LEAF,s*3.4,.74,5.65,1.9,.36,.35)
 },
 // Ground floor with a rounded glass front, stone columns and curved awnings.
 lobby(b,level){
  const n=level===2?4:level?2:1,H=3.75
  b.band(STONE,0,.42,12,10,1.2,n);b.band(PANE,.42,3.05,11.5,9.5,1,n);b.band(WALL,3.05,H,12,10,1.2,n,{top:true})
  if(!level)return
  for(let side=0;side<4;side++){
   const f=b.face(side,11.5,9.5),long=side%2?3.7:4.6
   for(const u of side%2?[-3.6,0,3.6]:[-4.6,-1.55,1.55,4.6])f.bar(WALL,u-.22,u+.22,.42,3.05,-.05,.3)
   if(level===2)for(const u of side%2?[-1.8,1.8]:[-3.07,0,3.07])f.bar(DARK,u-.04,u+.04,.42,3.05,0,.08)
   // Barrel awning in stripes.
   if(side%2===0)for(let i=0;i<8;i++){
    const u0=-long+long/4*i,u1=u0+long/4,k=level===2?5:3,c=i%2?0xfaf2de:WALL
    for(let j=0;j<k;j++){const p=t=>[2.52+.62*cos(PI/2*(1-t)*1)**1,.28+1.25*sin(PI/2*(1-t))],[y0,o0]=p(j/k),[y1,o1]=p((j+1)/k),m=[0,.7,side?-.7:.7]
     b.quad(c,f.at(u0,y0,o0),f.at(u1,y0,o0),f.at(u1,y1,o1),f.at(u0,y1,o1),m)}
   }
  }
 },
 roofFlat(b,level){
  const n=level===2?4:level?2:1
  b.band(WALL,0,.95,12,10,1.6,n);if(level)b.band(FRAME,.86,1.02,12.3,10.3,1.75,n,{top:false,under:true})
  b.band(0x8f8d84,-.1,.18,11.6,9.6,1.45,n,{top:true})
  if(level){b.band(FRAME,.18,1.02,11.6,9.6,1.45,n)}
  // Lift house, water tanks, air conditioning, solar panels and a small garden.
  b.band(WALL,.18,2.9,4,3.2,.6,n,{x:-2.2,z:-1.6,top:true})
  if(!level)return
  b.band(FRAME,2.86,3.04,4.4,3.6,.75,n,{x:-2.2,z:-1.6,top:true,under:true})
  for(const x of [1.9,3.9]){b.drum(TANK,x,.75,2.35,-2.6,.85,level===2?14:7);b.drum(TANK,x,2.35,2.62,-2.6,.85,level===2?14:7,.25);if(level===2)b.drum(STEEL,x,.18,.75,-2.6,.6,6)}
  if(level===2){
   for(let i=0;i<3;i++){const x=1.2+i*1.75;b.quad(0x1c2c57,[x-.75,.45,2.9],[x+.75,.45,2.9],[x+.75,1.15,1.5],[x-.75,1.15,1.5],[0,.9,.44]);b.quad(STEEL,[x+.75,.45,2.9],[x-.75,.45,2.9],[x-.75,1.15,1.5],[x+.75,1.15,1.5],[0,-.9,-.44])}
   for(const [x,z] of [[-4.6,2.8],[-3.3,3.2],[-2.2,2.7]]){b.drum(CLAY,x,.18,.62,z,.42,8,.5);b.blob(x<-3?LEAF:LEAF2,x,1.05,z,.72,.62,.72)}
  }
 },
 roofCrown(b,level){
  const n=level===2?3:1
  b.band(STONE,0,.36,12.7,10.7,.6,n,{top:true,under:true});b.band(WALL,.36,1.1,12.1,10.1,.45,n)
  b.band(STONE,1.1,1.28,12.5,10.5,.55,n,{top:true,under:true})
  // Set-back attic under a curved roof.
  b.band(WALL,1.28,3.1,8.6,6.8,.5,n)
  const steps=level===2?6:level?3:1
  for(let i=0;i<steps;i++){const t=i/steps,q=(i+1)/steps,s=x=>cos(x*PI/2.25);b.band(0x4d6670,3.1+1.9*sin(t*PI/2),3.1+1.9*sin(q*PI/2),9*s(t),7.2*s(t),.6*s(t)+.02,n,{top:i===steps-1})}
  if(!level)return
  for(let side=0;side<4;side++){const f=b.face(side,8.6,6.8);for(const u of side%2?[-1.6,1.6]:[-2.5,0,2.5]){f.hole(STONE,u,1.6,2.95,1.2,.03,level===2?8:3);f.hole(PANE,u,1.72,2.84,.94,.055,level===2?8:3)}}
  if(level===2){b.drum(STONE,0,4.9,5.6,0,.5,10,.42);b.drum(0x4d6670,0,5.6,6.5,0,.5,10,.02)}
 }
}
export function facades(){
 const near={},mid={},far={}
 for(const id of Object.keys(make))for(const [level,store] of [[2,near],[1,mid],[0,far]]){const b=builder();make[id](b,level);store[id]=b.done()}
 return {near,mid,far}
}
// Only white parts take the building colour.
export function tinted(material){
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
  #ifdef USE_INSTANCING_COLOR
   if(min(color.r,min(color.g,color.b))<.985)vColor.rgb=color.rgb;
  #endif`)
 }
 return material
}
// Stack storeys into one building, split into bays so windows keep their size.
export function stack(put,{look,tone,x,z,y,w,d,floors,a=0,high=TALL,lobby=false,roof=true}){
 const nx=max(1,Math.round(w/13)),nz=max(1,Math.round(d/12)),W=w/nx,D=d/nz,c=cos(a),s=sin(a)
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
  const u=(i-(nx-1)/2)*W,v=(j-(nz-1)/2)*D,X=x+u*c+v*s,Z=z+v*c-u*s
  let h=y
  if(lobby){put('lobby',tone,X,h,Z,W/12,1,D/10,a);h+=3.75}
  for(let k=0;k<floors;k++,h+=high)put(look,tone,X,h,Z,W/12,high/TALL,D/10,a)
  if(roof)put(roofs[look],tone,X,h,Z,W/12,1,D/10,a)
 }
}
