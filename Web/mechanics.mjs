import * as T from 'three'
import {curve} from './sculpt.mjs'
import {canvas} from './world.mjs'
import {combine} from './workshop.mjs'

const {cos,sin,PI}=Math
// Mechanical previews live in car space and are only built on first inspection.
export function mechanics({outside,root,tyres,tools,bay,id}){
 const {mesh,box,oval,ring,panel}=tools
 const solid=(color,metalness=.32,roughness=.33)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
 const steel=solid(0xdce3ef,.59),alloy=solid(0x79849a),gold=solid(0xf4a03a),dark=solid(0x181c25,.12)
 const rubber=solid(0x0c0e13,.01,.74),scarlet=solid(0xda182d),blue=solid(0x246de2),amber=solid(0xff7a14,.05,.5),ceramic=solid(0x333846)
 const cylinder=(p,m,x,y,z,r,h,axis='y',base=r)=>{
  const c=mesh(p,new T.CylinderGeometry(r,base,h,32),m,x,y,z)
  if(axis==='z')c.rotation.x=PI/2
  if(axis==='x')c.rotation.z=-PI/2
  return c
 }
 const tube=(p,m,pts,r)=>mesh(p,curve(pts,r),m,0,0,0)
 const group=(parent,...pos)=>{
  const g=new T.Group();parent.add(g)
  if(pos.length)g.position.set(...pos)
  return g
 }
 function label(p,text,x,y,z,w,h,ink='#fafcff'){
  const ctx=canvas(600,112)
  ctx.fillStyle='#10141d';ctx.fillRect(0,0,600,112)
  ctx.fillStyle=ink;ctx.font='italic bold 73px Arial';ctx.textAlign='center';ctx.fillText(text,300,83,554)
  const plate=panel(p,ctx,x,y,z,w,h);plate.rotation.set(-PI/2,0,0)
 }
 const {height:H,back:B,front:F,half:W,sill:Y}=bay
 const well=group(outside,0,Y-.015,(F+B)/2)
 well.scale.set(W/.56,1,(F-B)/.84)
 box(well,dark,0,-.136,0,1.12,.114,.848)
 for(const s of [-1,1]){
  box(well,rubber,s*.544,-.055,0,.043,.144,.844)
  box(well,dark,0,-.043,s*.409,1.088,.114,.033)
  cylinder(well,alloy,s*.47,.024,-.257,.072,.077)
  cylinder(well,rubber,s*.47,.067,-.257,.052,.017)
  cylinder(well,steel,s*.47,.082,-.257,.021,.013)
  for(let j=0;j<3;j++)cylinder(well,steel,s*.47+.054*cos(j*2.094),.072,-.257+.054*sin(j*2.094),.007,.012)
  box(well,alloy,s*.498,.003,.1,.078,.105,.179)
  tube(well,rubber,[[s*.5,.03,.17],[s*.5,.035,.26],[s*.36,.023,.32],[s*.28,.018,.274]],.017)
 }
 box(well,rubber,0,.003,.343,.781,.103,.075)
 for(let j=-18;j<=18;j++)box(well,alloy,.019*j,.056,.343,.009,.012,.062)
 cylinder(well,steel,-.294,.073,.343,.029,.019)
 combine(well)
 const lining=group(bay.pivot)
 const span=F-B,dy=Y-H
 for(const side of [-1,1]){
  tube(lining,dark,[[.87*W*side,-.03,.03],[.86*W*side,dy*.42-.033,span*.53],[.79*W*side,dy-.025,span*.93]],.015)
  tube(lining,ceramic,[[.85*W*side,-.057,.052],[0,dy*.44-.049,span*.51],[.73*W*-side,dy-.021,span*.88]],.013)
  box(lining,dark,0,side>0?-.046:dy-.022,side>0?.053:span*.91,1.62*W,.025,.06)
 }
 combine(lining)
 const electric=outside.userData.fit?.electric
 // Drive unit, inverters and orange high-voltage cables for the electric car.
 function driveUnit(stage){
  const p=group(well),finish=[alloy,blue,scarlet,gold][stage]
  box(p,ceramic,0,-.03,-.04,.62,.13,.5);box(p,finish,0,.05,-.05,.5,.07,.36)
  for(let j=-5;j<=5;j++)box(p,stage?steel:dark,j*.041,.091,-.05,.012,.016,.32)
  label(p,['RV • ELECTRIC','STAGE 1','STAGE 2','STAGE 3'][stage],0,.101,.09,.3,.052)
  for(const s of [-1,1]){
   cylinder(p,steel,s*.29,.01,.2,.075,.16,'x');cylinder(p,dark,s*.38,.01,.2,.05,.05,'x')
   for(let j=0;j<=stage;j++)tube(p,amber,[[s*(.2-j*.035),.07,-.2],[s*(.27-j*.03),.13,-.27],[s*.42,.09,-.18+j*.045],[s*.4,.03,.06]],.013)
  }
  combine(p);return p
 }
 function inverter(type){
  const p=group(well)
  for(const s of [-1,1]){
   const on=type===2||type===1&&s===1
   box(p,on?blue:ceramic,s*.4,.05,.03,.15,.09,.25)
   for(let j=-4;j<=4;j++)box(p,on?steel:dark,s*.4,.102,.03+j*.025,.12,.014,.008)
   if(on)tube(p,amber,[[s*.4,.09,.15],[s*.36,.13,.22],[s*.2,.1,.26],[s*.12,.05,.21]],.015)
  }
  combine(p);return p
 }
 const motors=[],blowers=[],boxes=[]
 function engine(stage){
  const p=group(well),finish=[alloy,blue,scarlet,gold][stage]
  const width=[.276,.33,.364,.403][stage],length=id==='hatch'?.419:.538
  const y=.045+.016*stage,n=id==='hatch'?4:6
  box(p,ceramic,0,-.041,-.04,width,.172,length+.06)
  box(p,steel,0,.035,-.04,width+.033,.049,length+.015)
  for(const s of [-1,1]){
   box(p,finish,s*width*.28,y+.018,-.048,width*.439,.072+stage*.01,length,.029)
   for(const k of [-1,1])box(p,stage?steel:dark,s*width*.28+k*.027,y+.056+stage*.005,-.047,.007,.007,length*.846)
   for(let j=0;j<n;j++){
    const z=-.035+length*((j+.5)/n-.5)
    const a=width*.52
    tube(p,s<0?stage>1?gold:steel:alloy,[[s*a,.007,z],[s*(a+.042),.052,z],[s*(a+.079),.044,z],[s*(a+.118),-.015,z*.83]],stage>1?.019:.014)
    cylinder(p,dark,s*width*.41,y+.057+stage*.005,z,.006,.008)
   }
  }
  box(p,dark,0,y+.031,-.05,width*.245,.074,length*.98)
  label(p,['RV • STOCK','STAGE 1','STAGE 2','STAGE 3'][stage],0,y+.071,-.045,width*.74,.048)
  cylinder(p,dark,-width*.27,y+.069,-.186,.032,.027)
  cylinder(p,gold,-width*.27,y+.086,-.186,.019,.012)
  for(let i=0;i<3;i++){
   const x=.087*(i-1),z=length*.5-.02
   cylinder(p,rubber,x,.009,z,.044,.043,'z')
   cylinder(p,alloy,x,.009,z+.023,.027,.016,'z')
  }
  if(stage>=1)tube(p,stage===3?scarlet:steel,[[-.47,.091,-.25],[-.28,.16,-.31],[.28,.16,-.31],[.47,.091,-.25]],.014)
  if(stage>=2){
   for(let j=0;j<5;j++)box(p,steel,0,.089,.342+j*.011,.544,.017,.006)
   for(const s of [-1,1])box(p,blue,s*.292,.087,.36,.048,.063,.075)
  }
  if(stage===3){
   for(const s of [-1,1])tube(p,steel,[[s*.162,.04,.17],[s*.205,.145,.222],[s*.289,.141,.287],[s*.295,.079,.331]],.024)
  }
  combine(p);return p
 }
 function turbo(type){
  const p=group(well)
  for(const s of [-1,1]){
   const x=s*.37
   if(type===2||type===1&&s===1){
    const turbo=group(p,x,.103,.028)
    ring(turbo,steel,0,0,0,.069,.034).rotation.x=-.73
    cylinder(turbo,alloy,0,.013,.021,.055,.086,'z').rotation.x=.84
    const rotor=group(turbo,0,.049,.06);rotor.rotation.x=-.73
    cylinder(rotor,dark,0,0,0,.047,.019,'z')
    for(let j=0;j<9;j++){
     const a=j*PI*2/9
     box(rotor,steel,cos(a)*.024,sin(a)*.024,.013,.036,.005,.008).rotation.z=a+.51
    }
    cylinder(rotor,gold,0,0,.018,.01,.009,'z')
    tube(p,steel,[[x,.138,-.034],[x+s*.058,.16,-.078],[x+s*.079,.129,.14],[x,.046,.221],[s*.275,.018,.279]],.027)
    tube(p,blue,[[x,.058,.212],[s*.339,.03,.245]],.033)
    combine(rotor)
   }else{
    box(p,rubber,x,.027,.017,.133,.084,.238)
    for(let j=-4;j<=4;j++)box(p,ceramic,x,.075,j*.021,.11,.013,.009)
    if(s===1)box(p,scarlet,x,.083,-.054,.076,.011,.026)
   }
  }
  combine(p);return p
 }
 // Move the gearbox out on its own inspection stand.
 const stand=group(root)
 box(stand,dark,0,.081,0,1.057,.145,1.49)
 box(stand,scarlet,0,.155,0,1.04,.015,1.475)
 box(stand,ceramic,0,.181,0,1.024,.046,1.455)
 for(const d of [-1,1])box(stand,alloy,0,.289,d*.27,.53,.177,.064)
 function gearbox(level){
  const p=group(stand,0,.516,0),m=[alloy,steel,blue,gold][level]
  cylinder(p,m,0,0,.335,.304,.263,'z',.193)
  cylinder(p,dark,0,0,.47,.256,.025,'z')
  cylinder(p,alloy,0,0,.483,.222,.019,'z')
  cylinder(p,steel,0,0,.56,.041,.165,'z')
  for(let k=0;k<12;k++){
   const a=k*PI/6
   cylinder(p,steel,.28*cos(a),.28*sin(a),.475,.013,.026,'z')
   box(p,dark,.172*cos(a),.172*sin(a),.498,.072,.026,.019).rotation.z=a+.16
  }
  const length=.41+.052*level
  cylinder(p,ceramic,0,0,.208-length/2,.183,length,'z',.157)
  for(let k=0;k<5+level;k++)cylinder(p,m,0,0,.17-k*.066,.19,.031,'z')
  cylinder(p,alloy,0,0,.09-length,.168,.261,'z',.084)
  cylinder(p,rubber,0,0,-.035-length,.092,.058,'z')
  box(p,m,0,.173,-.04,.168,.061,length*.8)
  label(p,level?'LEVEL 0'+level:'STOCK',0,.206,-.035,.156,.054)
  combine(p);return p
 }
 const struts=[]
 for(const w of tyres.filter(w=>w.position.z>0)){
  const s=Math.sign(w.position.x),p=group(root,s*.765,w.position.y,w.position.z)
  cylinder(p,dark,0,.265,0,.061,.35)
  cylinder(p,steel,0,.405,0,.023,.263)
  for(const h of [.159,.492])cylinder(p,alloy,0,h,0,.093,.031)
  const spring=solid(0xfbc243)
  tube(p,spring,Array.from({length:108},(_,j)=>[.081*cos(j*.406),.172+j*.00284,.081*sin(j*.406)]),.013)
  combine(p);struts.push({p,s,spring})
 }
 return function pose(spec,hood,showBox,pull,swap){
  const motor=spec[5],boost=spec[6],shift=spec[7]
  bay.pivot.rotation.x=(bay.flip?-2.35:-1.155)*hood
  well.visible=hood>.002;lining.visible=well.visible&&!bay.flip
  if(well.visible){
   motors[motor]??=(electric?driveUnit:engine)(motor);blowers[boost]??=(electric?inverter:turbo)(boost)
   motors.forEach((g,i)=>{g.visible=i===motor;g.position.y=swap*.204})
   blowers.forEach((g,i)=>{g.visible=i===boost;g.position.y=swap*.134})
  }
  stand.visible=showBox>.005
  if(stand.visible){
   stand.position.set(showBox*1.99,0,.475)
   boxes[shift]??=gearbox(shift)
   boxes.forEach((g,i)=>{g.visible=i===shift;g.position.y=.516+swap*.178;g.rotation.y=-.51*(1-showBox)+swap*.34})
  }
  for(const {p,s,spring} of struts){
   p.visible=pull>.002;p.position.x=s*(.766+.326*pull)
   p.scale.y=[1,.93,.864,1.134][spec[8]]
   spring.color.setHex([0x8596a8,0xf22a31,0x43b7ff,0xffac32][spec[8]])
  }
 }
}
