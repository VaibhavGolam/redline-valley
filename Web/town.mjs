import {L,angle,at} from "./track.mjs"
const {sin,cos,min}=Math
export function town(face,foliage,shops,turf=[]){
let seed=713,rnd=()=>((seed=seed*16807%2147483647)/2147483647),verts=[],faces=[]
function shade(c,k){return (min(255,(c>>16)*k)<<16)|(min(255,(c>>8&255)*k)<<8)|min(255,(c&255)*k)}
function frame(x,z,a){return (u,y,v=0)=>[x+cos(a)*u+sin(a)*v,y,z-sin(a)*u+cos(a)*v]}
function box(f,c,u,y,v,w,h,d){
let p=(i,j,k)=>f(u+w*i/2,y+h*j,v+d*k/2),A=p(-1,0,-1),B=p(1,0,-1),C=p(1,0,1),D=p(-1,0,1),E=p(-1,1,-1),F=p(1,1,-1),G=p(1,1,1),H=p(-1,1,1)
face(c,A,B,F,E);face(shade(c,.83),B,C,G,F);face(c,C,D,H,G);face(c===0x304451?c:shade(c,.7),D,A,E,H);face(shade(c,1.13),E,F,G,H)}
function crown(f,u,y,v,w,h,c,n=7){for(let i=0;i<n;i++){let p=j=>f(u+w*sin(j*6.283/n),y,v+w*cos(j*6.283/n));face(shade(c,.75+rnd()*.42),p(i),p(i+1),f(u,y+h,v));face(shade(c,.67),p(i),p(i+1),f(u,y-h*.48,v))}}
function trunk(f,u,h,v=0){
 const bend=(rnd()-.5)*1.3
 if(u>0)for(let n=0;n<26;n++){
  const q=n*2.399+u,r=Math.sqrt(n/26)*1.47
  const [X,Y,Z]=f(u+bend+r*Math.cos(q),.054,v+r*Math.sin(q))
  turf.push([X,Y,Z,.18+.25*(n%9)/8,n%9===2?3:n%3,(1+Math.cos(q*3.41))*.5])
 }
 for(let j=0;j<6;j++)for(let k=0;k<8;k++){
  const p=(j,k)=>f(u+(1-j/6)*bend+(.24-.015*j)*cos(k*Math.PI/4),h*j/6,v+(.24-.015*j)*sin(k*Math.PI/4))
  face(j%2?0x74533b:0x806044,p(j,k),p(j+1,k),p(j+1,k+1),p(j,k+1))
 }
}
function leaves(f,u,y,v,w,h){
 const [x,,z]=f(u,y,v);foliage.push([x,y,z,w,h,rnd()])
}
let N=Math.ceil(L/3),ds=L/N,F=s=>frame(...at(s),angle(s))
// positive local x points toward the outside on this clockwise map
let base=frame(0,0,0)
for(let i=0;i<70;i++)crown(base,50+800*sin(i*2.4),0,310+800*cos(i*2.4),220+rnd()*226,41+rnd()*69,0x668c78)
for(let i=0;i<N;i++){
let s=i*ds,f=F(s),g=F(s+ds),strip=(l,r,y,c)=>face(c,f(l,y),f(r,y),g(r,y),g(l,y))
strip(-5,5,0,0x696666);strip(5,140,-.13,0x98a764);strip(-7,-5,-.04,0xb8a48d);strip(5,7,-.02,0xd3ba96)
for(let k of [-1,1]){strip(k*4.66,k*4.78,.012,0xf5ead4);strip(k*4.93,k*5.2,.16,i%2?0x293441:0xf4ddae);face(0x847671,f(k*4.93,0),g(k*4.93,0),g(k*4.93,.16),f(k*4.93,.16))}
if(i%3==0)strip(-.07,.07,.014,0xffe6a0)
box(f,0xebe2c9,-6,.01,0,.22,1.15,.22)
for(let y of [.45,.97])face(0x304e56,f(-6,y),g(-6,y),g(-6,y+.095),f(-6,y+.095))
if(i%9==3){box(f,0x273d47,5.7,0,0,.13,7,.13);box(f,0x293b49,4.55,6.91,0,2.45,.13,.19);box(f,0xffe9ae,3.7,6.78,0,1,.14,.45)}
if(i%5==1){let h=5+rnd()*4,u=i%4?7.7:-6.65;trunk(f,u,h)
if(i%3){for(let j=0;j<13;j++){
 let a=j*2.4,t=(r,y,b=0)=>f(u+r*cos(a)-b*sin(a),h+y,r*sin(a)+b*cos(a))
 let col=[0x39734a,0x629637,0x86a640,0x28684a][j%4],rise=rnd()*2.5,reach=2.6+rnd()*1.6
 for(let k=0;k<10;k++){
  let l=k/10,r=l+.1,y=q=>q*(rise+3)-4.3*q*q,w=.47*sin(l*3.14)
  for(let side of [-1,1])face(shade(col,side>0?1:.8),t(l*reach,y(l)),t(r*reach,y(r)),t((r+.064)*reach,y(r)-w,side*w),t((l+.11)*reach,y(l)-w,side*w))
 }
}}
else {
 for(let j=0;j<8;j++)leaves(f,u+cos(j*2.4)*1.82,h+j*.29,sin(j*2.4)*1.82,1.81+rnd(),1.51+rnd())
 leaves(f,u,h+2.6,0,2.78,2.27)
}}
if(i%2===0){
 let u=8.7+rnd()
 leaves(f,u,.39,0,1.31,.83)
 for(let j=0;j<5;j++)crown(f,u-.4,.81+rnd()*.34,rnd()*1.7-.85,.115,.12,j%2?0xffbe45:0xfff3d5)
}
if(i%9===2){
for(let y of [0,.52])box(f,0x985735,-5.62,.43+y,0,.36,.10,1.9)
for(let k of [-.75,.75])box(f,0x303e43,-5.76,0,k,.1,1,.11)}
if(i%11===0){for(let j=0;j<4;j++)leaves(f,24+rnd()*15,6+rnd()*5,j*4,6,6)}
if(s>685&&s<923&&i%3==0){
for(let j=0;j<4;j++){let u=9+rnd()*8,v=j*2;trunk(f,u,4,v);leaves(f,u,4,v,2.3,3.1)}
box(f,0x496e33,7.3,0,0,.72,.7,8.9)}
if(i%5==0 && !(s>680&&s<930)){let h=4+Math.floor(rnd()*3)*3,c=[0xf8c077,0xede1c0,0xca7051,0x81bbb1,0xf5d398][i%7%5],pal=s>180&&s<265
if(pal){h=10;c=0xf2bb76}
const awning=[0x236960,0xab4c35,0x354e69,0x965432,0x387683][i%7%5]
if(!pal){
 shops.push([s,awning])
 box(f,0x875744,11.86,0,0,.39,.61,14.7)
 box(f,0xb6a18a,10.94,.02,0,2.46,.19,14.9)
 box(f,0x614435,11.79,.19,0,.24,2.55,1.71)
 box(f,0x243b45,11.64,.56,0,.058,1.88,1.45)
 for(const side of [-1,1])box(f,0xf5dcb2,11.54,.2,side*.819,.201,2.59,.134)
 if(h>4&&i%3!==0){
  for(let y=3.32;y<h-1;y+=3){
   box(f,0xfbe6bb,11.16,y,0,1.96,.164,13.91)
   box(f,0x623b2c,10.23,y+1.14,0,.129,.11,13.92)
   for(let j=-6.8;j<7;j+=.48)box(f,0x634234,10.23,y+.11,j,.064,1.08,.065)
   for(let j of [-4.8,3.6]){box(f,0xa25237,10.57,y+.155,j,.42,.366,1.38);leaves(f,10.6,y+.59,j,.601,.388)}
  }
 }
}
box(f,c,17,0,0,10,h,14.8);box(f,0x994530,17,h,0,11,.45,15)
for(let k=0;k<h-1;k+=3)for(let j of [-5,-2,2,5]){box(f,(k>0&&rnd()<.67)||k===0?0x304451:0x314e58,11.93,k+.6,j,.18,1.9,1.65);box(f,0xffe4b0,11.8,k+2.5,j,.45,.21,2)}
box(f,pal?0xffe5ad:0xab4334,11.4,3,0,2,.31,14)
for(let j of [-6,-3,0,3,6])box(f,pal?0xffeba5:0xeee0b9,10.8,0,j,.22,pal?10:3,.24)
for(let j=-7;j<7;j+=.7)box(f,j%1>.4?0xffecca:pal?0xa94225:awning,10.24,2.68,j,.12,.42,.68)
for(let j=-7;j<7;j+=.7){
 const p=(u,v)=>f(u,2.95+.32*(u-10.13),v)
 face(Math.round(j/.7)%2?0xf6dfaf:awning,p(10.13,j),p(10.13,j+.7),p(11.93,j+.7),p(11.93,j))
}
for(let k of [-1,1])face(0xa34029,f(11.4,h+.46,k*7.5),f(22.6,h+.46,k*7.5),f(17,h+3,0))
for(let k of [-1,1])face(k==1?0xbd5431:0xd57142,f(17+k*5.6,h+.46,-7.5),f(17+k*5.6,h+.46,7.5),f(17,h+3,7.5),f(17,h+3,-7.5))
for(let j=-7;j<7.5;j+=.45)for(let k of [-1,1])face(0x9d442e,f(17+k*5.65,h+.48,j),f(17+k*5.65,h+.48,j+.047),f(17,h+3.04,j+.047),f(17,h+3.04,j))
for(let j of [-5,-2,2,5])for(let k=0;k<h-1;k+=3){
box(f,0xffe2bd,11.81,k+.57,j,.28,.1,1.9)
box(f,0x885134,11.8,k+.6,j,.1,1.9,.09)
for(let q of [-1,1])box(f,0x79472d,11.83,k+.6,j+q*.99,.1,1.9,.26)
}
if(pal){box(f,c,13,h,0,4,3,4);crown(f,13,h+3,0,3,3,0xb3482b,8)}
}
}
const boards=[[20,'मोती तलाव','MOTI TALAV'],[160,'राजवाडा','SAWANTWADI PALACE'],[435,'सावंतवाडी','NH 548H'],[760,'शिव उद्यान','SHIV UDYAN'],[1100,'कॉलेज रोड','COLLEGE ROAD'],[1480,'उभा बाजार','UBHA BAZAAR']]
for(let [t] of boards){let f=F(t);box(f,0x464945,5.95,0,0,.12,3.8,.12);box(f,0x075a51,5.95,2.54,0,3.6,1.45,.13)}
for(let t of [32,217,703,1180,1510]){let f=F(t);for(let j=-4;j<=4;j++)box(f,0xe7e4cc,j,.013,0,.57,.009,2.4)}
for(let j=-12;j<12;j++)for(let r=0;r<2;r++)box(F(0),(j+r)%2?0xfef5db:0x222734,j*.4+.2,.015,r*.4,.4,.003,.4)
for(let t of [78,110,178,296,1288,1320]){let f=F(t);for(let j of [-1,1])box(f,0x704127,-8,0,j*1.8,.19,1,.2);box(f,0x9c4921,-8,-.16,0,3,.16,4)}
return boards}
