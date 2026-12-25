import * as T from 'three'
import {landmarks} from './streets.mjs'

// A different skyline on the same corner of each valley's main crossing.
export function riverfront(i,group,{b,light,tube,tree,board,building,theme}){
 const navy=0x213345,white=0xfff4da,gold=0xffbf58,red=0xb84330
 const {PI,sin,cos}=Math
 const x=-50,z=50
 b(x,-.17,z,85,.59,85,i===4?0x4d833d:0xb6b0a2)
 for(const d of [-1,1]){
  for(const s of [-1,1])tree(x+36*d,z+36*s,1.25)
  b(x+34*d,2.1,14,.25,4.2,.25,navy)
  board(x+34*d,4,14,landmarks[i],theme,d*PI/2,1.6)
 }
 if(i===0){
  const stone=0xdec199
  for(const d of [-1,1]){
   building(x+26*d,z,17,45,11,0,stone)
   b(x+26*d,7,z-23,17,.6,3,red)
   for(const k of [-1,1])b(x+26*d,12.8,z+k*11,18,.8,23,red,0,0,.14*k)
   for(let j=-1;j<=1;j++)tree(x+j*12,z+32*d,.95)
  }
  for(let k=0;k<4;k++)b(x,.55+k*.7,z,23-2*k,.75,23-2*k,stone)
  b(x,19,z,11,33,11,0xae6742)
  for(let k=0;k<5;k++)b(x,4+k*8,z,12,.66,12,stone)
  b(x,42,z,13,12,13,navy)
  const dial=new T.CircleGeometry(4.95,40),face=new T.MeshBasicMaterial({color:white})
  for(let a=0;a<4;a++){
   const angle=a*PI/2
   const clock=new T.Mesh(dial,face)
   clock.position.set(x+6.53*sin(angle),42,z+6.53*cos(angle));clock.rotation.y=angle;group.add(clock)
   const hand=(theta,r,width,height,c)=>{
    const u=sin(theta)*r
    b(x+6.6*sin(angle)+u*cos(angle),42+cos(theta)*r,z+6.6*cos(angle)-u*sin(angle),width,height,.11,c,angle,-theta)
   }
   for(let j=0;j<12;j++)hand(j*PI/6,4.34,.19,.69,navy)
   hand(-1,1.39,.41,3.34,navy);hand(.77,1.8,.31,4.26,red)
  }
  b(x,48.4,z,15,.84,15,stone)
  const cap=new T.Mesh(new T.ConeGeometry(11.1,14,4),new T.MeshPhongMaterial({color:0x2a6762}))
  cap.position.set(x,55.5,z);cap.rotation.y=PI/4;group.add(cap)
  tube(x,63,z,.32,7,.32,gold)
  return
 }
 if(i===1){
  const wheel=new T.Group(),cabs=[]
  wheel.position.set(x,37,z);group.add(wheel)
  const rim=new T.TorusGeometry(29,.59,8,72)
  const enamel=new T.MeshPhongMaterial({color:white}),iron=new T.MeshPhongMaterial({color:navy})
  for(const d of [-1,1]){
   const ring=new T.Mesh(rim,enamel);ring.position.z=d*2;wheel.add(ring)
   for(const sign of [-1,1])b(x+sign*9,18.75,z+d*5,1.65,41,1.65,navy,0,sign*.456)
   b(x,2,z+d*7,48,4,4,0x364e68)
   b(x,4.1,z+d*7,48,.4,4,gold)
  }
  const spoke=new T.BoxGeometry(.32,58,.36)
  const cab=new T.BoxGeometry(4.3,3.9,5.4),roof=new T.BoxGeometry(4.66,.39,5.8)
  const hues=[red,0x12b2ab,gold].map(color=>new T.MeshPhongMaterial({color}))
  for(let n=0;n<18;n++){
   const a=PI*n/9
   if(n<9){const spokeMesh=new T.Mesh(spoke,enamel);spokeMesh.rotation.z=a;wheel.add(spokeMesh)}
   const pod=new T.Group()
   pod.position.set(-29*sin(a),29*cos(a),0);wheel.add(pod);cabs.push(pod)
   const glass=new T.Mesh(cab,iron);glass.position.y=-2;pod.add(glass)
   for(const j of [0,-3.6]){
    const trim=new T.Mesh(roof,hues[n%3]);trim.position.y=j;trim.scale.y=j?3:1;pod.add(trim)
   }
  }
  for(let k=-3;k<=3;k++)tree(x+k*10,z-24)
  return dt=>{wheel.rotation.z+=dt*.09;for(const cab of cabs)cab.rotation.z=-wheel.rotation.z}
 }
 if(i===2){
  for(const d of [-1,1]){
   for(const q of [-1,1]){
    b(x+d*26,16,z+q*14,2.6,32,2.6,0xd97527)
    b(x+d*26,16,z+q*7,.79,35,.8,gold,0,0,q*.414)
   }
   b(x+d*26,33,z,3,3,70,gold)
   b(x,32,z+d*14,55,2,1.5,0xe48936)
   b(x+8*d,24,z-d*14,.17,14,.17,navy)
  }
  for(let k=-2;k<=2;k++)for(let j=0;j<4;j++){
   for(let l=0;l<1+((j+k+4)%3);l++)b(x+13*k,1.9+l*3.6,z+21-j*6,12,3.55,5,[0x29747a,red,navy,gold][(j+l+k+4)%4])
  }
  b(x,16,z,18,4,30,red);b(x-20,28,z-20,8,7,8,navy)
  return
 }
 if(i===3){
  for(const d of [-1,1]){
   for(let j=-2;j<=2;j++){
    const u=x+j*14,v=z+d*19
    for(const q of [-1,1]){
     b(u+6*q,2.56,v,.2,5.1,.2,navy)
     for(let k=0;k<8;k++)b(u-5.95+k*1.7,5.56,v+q*4,1.72,.18,8.4,k%2?white:[red,0x23877b,0xe8811f][(j+2)%3],0,0,q*.29)
    }
    b(u,.99,v,11,1.81,6,0x8c5843)
    for(let k=-2;k<=2;k++)b(u+k*2.1,2.14,v,1.76,.53,5.6,[0xfa9738,0x76a345,red][(k+j+6)%3])
   }
   for(let k=-2;k<=2;k++)tree(x+k*12,z+35*d)
  }
  return
 }
 for(const d of [-1,1]){
  for(let k=0;k<9;k++){
   b(x+d*(21+k*2),1.1+k*1.43,z,2.12,2.1+k*2.85,59,k%3===0?white:0x563680)
   b(x+16*d,.22,z+k*3.5-14,.25,.1,3.6,white)
  }
  b(x,.22,z+d*29,32,.1,.25,white)
  for(const q of [-1,1]){
   b(x+d*37,11,z+q*29,.85,22,.85,navy)
   light(x+d*37,22,z+q*29,1.6,3.2,8,white)
   b(x+q*5,2,z+d*28,.23,4,.23,white)
  }
  b(x,4,z+d*28,10.2,.23,.23,white)
  b(x+d*31,17,z,18,.78,61,white,0,-d*.14)
 }
 b(x,.22,z,32,.1,.25,white)
}
