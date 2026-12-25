import {blocks,bridges,tunnels,world,X,Z,runway} from './plan.mjs'
import {junctions,level,nearest,shore,solid} from './network.mjs'
const {abs,hypot,PI,sin,cos}=Math
export function city({park,box,glow,put,beam,tree,building,lamp,sign,rand}){
 const trim=0xe7d5af,metal=0x38414b,rail=0xd2d2c6,red=0xb9382a,glass=0x234652
 for(const [u,v,U,V] of blocks){
  const cx=(X(u)+X(U))*.5,cz=(Z(v)+Z(V))*.5,w=X(u)-X(U),d=Z(v)-Z(V)
  const old=v<628,factory=v>=724&&u<560,centre=u>=560&&u<705
  if((u===564&&v===660)||(u===456&&v===592)||(u===708&&v===628)){
   box(0xa6a38d,cx,-.03,cz,5,.12,d-16)
   box(0xa6a38d,cx,-.03,cz,w-16,.12,5)
   for(let i=0;i<25;i++){
    const x=cx+(rand()-.5)*(w-27),z=cz+(rand()-.5)*(d-27)
    if(abs(cx-x)>5&&abs(cz-z)>5)tree(x,z,8+rand()*7)
   }
   continue
  }
  box(0xaca499,cx,-.068,cz,w-21,.21,d-21)
  if(factory){
   box(0x927864,cx,5,cz,73,10,47);solid(cx,cz,36.5,23.5)
   for(let j=-1;j<=1;j++){
    box(0x665c52,cx+23*j,3,cz+23.6,14,6,.3)
    box(0x8b443a,cx+23*j,7,cz+25,20,.6,4)
    const x=cx+j*21
    put('pole',0xb3b0a1,x,6,cz-38,12,12,12)
    solid(x,cz-38,6,6,true)
   }
   for(let j=0;j<6;j++)put('pole',j%2?0xf7ecdc:0xc44b36,cx-32,12+j*4,cz-15,4,4,4)
   sign('BLACKWATER   /   FREIGHT',cx,8.7,cz+23.8,0,24,2.4,'#482828')
   continue
  }
  for(const s of [-1,1]){
   const edge=cx+s*w/2
   const count=centre?2:old?4:3
   for(let n=0;n<count;n++){
    const z=cz+(n-(count-1)/2)*(d-24)/count,width=centre?39:21+rand()*12
    const h=old?1+Math.floor(rand()*2):centre?5+Math.floor(rand()*11):2+Math.floor(rand()*4)
    building(edge-s*(14+width/2),z,width,(d-25)/count-2,h,s)
    tree(edge-s*12.2,z-6,6+rand()*5,u>685||n===1?'palm':'broad')
    if(old){
     const x=edge-s*(14+width/2)
     for(const dir of [-1,1])box(0xb65436,x+width*dir*.25,4.42+h*3.32+width*.05,z,width*.54,.64,(d-25)/count-.9,0,-dir*.22)
    }
   }
   if(!centre||rand()<.6){
    for(const slot of [-2,0,2])if(rand()<.61)park(cx+(slot+.5)*3,cz+s*(d/2-16),s>0?0:PI)
    for(const end of [-1,1]){
     const x=cx+end*13.3,z=cz+s*(d/2-17)
     tree(x,z,7+rand()*4,v<628?'broad':'palm')
     box(0x637144,x,.31,z,2.3,.58,5.65)
    }
   }
   for(let n=-3;n<=3;n++)box(0xf5ebc6,cx+n*3,.065,cz+s*(d/2-16),.11,.03,5)
  }
 }
 // Crossings leave a clear square between the four road approaches.
 for(const {x,z,links} of junctions){
  if(x<X(816)||x>X(420)||z>Z(556)||z<Z(820))continue
  for(const e of links){
   const s=e.a.x===x&&e.a.z===z?1:-1,a=Math.atan2(e.dx*s,e.dz*s)
   if(abs(sin(a*2))>.001)continue
   const W=Math.max(...links.map(o=>o.width)),D=W+2.8,wide=Math.floor((e.width-.7)/1.07)
   for(let i=-wide;i<=wide;i++)box(0xf5ebd2,x+s*(e.dx*D+e.dz*i*1.07),.023,z+s*(e.dz*D-e.dx*i*1.07),.52,.024,2.7,a)
   if(e.width>7.5)box(0xf0e9d6,x+s*(e.dx*(D+2.5)-e.dz*e.width/2),.023,z+s*(e.dz*(D+2.5)+e.dx*e.width/2),e.width-.9,.024,.42,a)
   const X1=x+s*(e.dx*(W+1.2)+e.dz*(W+1.2)),Z1=z+s*(e.dz*(W+1.2)-e.dx*(W+1.2))
   box(metal,X1,1.6,Z1,.1,3.2,.1)
   sign(e.name.toUpperCase(),X1,3,Z1,a,3.4,.62)
  }
 }
 for(const [u,v,U,V] of blocks){
  for(const k of [.25,.75])lamp(X(u)-10.4,Z(v+(V-v)*k),PI/2)
  if(u===780||v===556||u===420)for(const k of [.2,.56,.87]){
   const x=X(u+(U-u)*k),z=Z(v)+12
   if(nearest(x,z).gap>2)tree(x,z,11,'palm')
  }
 }
 // High-clearance signs for the main arterials.
 for(const [u,v,a,text] of [[799,660,-PI/2,'↖ Skybridge    /    Airport →'],[600,693,0,'↑ City Centre    /    Old Town ←'],[444,692,PI/2,'↑ Foundry Bridge'],[730,692,-PI/2,'↑ Waterfront    /    Airport →'],[420,615,0,'↑ Old Town    /    Lake Drive'],[430,556,PI/2,'↑ Old Port Bridge'],[499,788,-PI/2,'↑ South Quay']]){
  const [x,z]=world([u,v])
  for(const s of [-1,1])box(metal,x+cos(a)*s*10.1,3.82,z-sin(a)*s*10.1,.17,7.64,.17)
  beam(metal,x+cos(a)*10.1,7.65,z-sin(a)*10.1,x-cos(a)*10.1,7.65,z+sin(a)*10.1,.23)
  sign(text,x,6.65,z,a+PI,13.1,1.82)
 }
 // Marina, moorings and a row of sailboats outside the Waterfront district.
 for(const u of [476,521,686,737,788]){
  const x=X(u)
  let z=Z(u<560?556:616)
  while(shore(x,z)>0&&z<600)z+=2
  box(0x9b714a,x,-.2,z+26,5,.42,57)
  for(let k=0;k<6;k++)for(const s of [-1,1])put('pole',0x66472d,x+s*2.2,.15,z+k*10,.35,1.8,.35)
  for(let k=0;k<5;k++){
   const X1=x+(k%2?1:-1)*(10+rand()*20),Z1=z+18+k*17
   put('rock',0xf1ebd5,X1,-.52,Z1,3.2,1.6,10)
   box(trim,X1,3.65,Z1,.1,8.4,.12)
   for(let j=0;j<10;j++)box(k%2?0xffcb7b:0xfff3dc,X1,1+j*.69,Z1+(10-j)*.18,.11,.7,(10-j)*.36)
  }
 }
 // Airport terminal, control tower and an open runway with threshold lights.
 const {x:ax,z:az,a}=runway
 box(0x49494d,ax,.012,az,runway.width,.046,runway.length,a)
 for(let i=-245;i<250;i+=14){
  box(0xf7f2dd,ax+sin(a)*i,.05,az+cos(a)*i,.45,.021,6,a)
  for(const s of [-1,1])glow(0x76bee4,ax+sin(a)*i+cos(a)*s*19,.15,az+cos(a)*i-sin(a)*s*19,.42,.3,.42)
 }
 const tx=X(732),tz=Z(752)
 box(glass,tx,6,tz,116,12,26);solid(tx,tz,58,13)
 box(0xc2c6c8,tx,12.5,tz,121,1.1,39)
 sign('BLACKWATER    /    TERMINAL    01',tx,9,tz+13.1,0,61,4.7,'#123c5d')
 for(let i=-6;i<=6;i++)box(rail,tx+i*9,5.9,tz+13,.5,12,1)
 put('pole',0x999c9d,tx-91,17,tz,10,34,10)
 put('pole',glass,tx-91,35,tz,20,6,20)
 put('pole',rail,tx-91,38.6,tz,23,1.6,23)
 glow(red,tx-91,40,tz,1,1.2,1);solid(tx-91,tz,5,5,true)
 for(const u of [750,781,807]){
  const x=X(u),z=Z(754)
  put('rock',0xe9e9e1,x,3.1,z,4,4,31)
  box(0xb2bdc7,x,3,z-2,26,.48,3.7)
  box(red,x,5.3,z-12,.7,5.5,4,0,0,.32)
  box(rail,x,4,z-11,11,.39,2)
  solid(x,z,2,14);solid(x,z-2,13,1.88)
 }

 // Bridge rails stop before every junction, with towers on the main span only.
 for(const span of bridges){
  const {x,z,dx,dz,length:L,width:w,angle:a}=span
  const point=(t,r=0)=>[x+t*dx+r*dz,z+t*dz-r*dx]
  const high=span.name==='Skybridge'
  for(let t=1;t<L;t+=5){
   const [X1,Z1]=point(t)
   if(shore(X1,Z1)>9)continue
   box(0x555968,X1,-.56,Z1,w*2+1.2,1,5.25,a)
   for(const s of [-1,1]){
    const [u,v]=point(t,s*(w+.26))
    box(rail,u,.29,v,.53,.6,5.1,a)
    box(metal,u,.86,v,.14,.9,.16,a)
    box(metal,u,1.23,v,.16,.12,5.1,a)
    if(t%40===1)lamp(u,v,a-s*PI/2)
   }
  }
  if(!high)continue
  for(const s of [-1,1]){
   const points=[L*.17,L*.355,L*.612,L*.81]
   for(const t of points.slice(1,-1)){
    const [u,v]=point(t,s*(w+1.9)),[U,V]=point(t)
    box(0xb74935,u,21,v,2.83,52,3.95,a)
    if(s===1)for(const y of [14,41])box(red,U,y,V,19,2.8,3.52,a)
    glow(0xff9750,u,47.45,v,.9,.88,1)
   }
   for(let i=1;i<4;i++){
    let last
    for(let j=0;j<=20;j++){
     const f=j/20,t=points[i-1]+f*(points[i]-points[i-1])
     const [u,v]=point(t,s*(w+.59))
     const y=i===1?2+44*f*f:i===3?2+44*(1-f)**2:11+35*(2*f-1)**2
     if(last)beam(red,...last,u,y,v,.44)
     box(rail,u,y*.5,v,.12,y,.12)
     last=[u,y,v]
    }
   }
  }
 }
 for(const bore of tunnels){
  const {x,z,width:w,length:L}=bore
  // Straight eastbound bore cut through the ridge.
  const y=level(z,x)
  for(let d=10;d<L-9;d+=4){
   const u=x-d
   box(0x373941,u,y+8.2,z,4.2,1.2,15)
   for(const s of [-1,1]){
    box(0x6e6e6d,u,y+3.75,z+s*(w+.5),4.2,8.5,1)
    glow(0xffc46e,u,y+.66,z+s*(w-.08),4.1,.16,.16)
    if(d%16===10)glow(0xffeee1,u,y+7.46,z+s*3.6,3.4,.3,.82)
    if(d%12===10)put('rock',0x4a4b4c,u,y+4,z+s*23,24,28+rand()*17,25,rand())
   }
   if(d%12===10)put('rock',0x425f42,u,y+21,z,33,19,38,rand())
  }
  for(const s of [-1,1]){
   const u=x-(s===1?9:L-9)
   box(0x858379,u,y+9.2,z,2,3.4,24)
   for(const k of [-1,1]){
    box(0x858379,u,y+3.7,z+k*9,2,8.25,6)
    solid(u,z+k*9,1,3)
   }
   sign('SILVER TUNNEL',u+s*1.12,y+9,z,s*PI/2,11,1.8)
  }
 }
}

