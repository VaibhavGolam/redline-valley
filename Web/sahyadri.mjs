import {hollow,cabinOf} from './cabin.mjs'
import {shellMesh,projection} from './skynix.mjs'
import * as T from 'three'
import {surface,curve,openWells,axles} from './sculpt.mjs'
import {canvas} from './world.mjs'
import {combine} from './workshop.mjs'
const {abs,sign,cos,sin,PI,pow,sqrt}=Math
const smooth=T.MathUtils.smoothstep
const signed=(v,n)=>sign(v)*pow(abs(v),n)
const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const solid=(color,more={})=>new T.MeshStandardMaterial({color,side:T.DoubleSide,...more})
// A pair of offset ridges for the new model badge.
function badge(parent,mesh,chrome,y,z,s,front=1){
 for(const side of [-1,1]){
  const pts=[[-.48,-.17],[-.12,.21],[.14,-.079],[.27,.084],[.48,-.16]]
  if(side>0)mesh(parent,curve(pts.map(([x,h])=>[x*s*front,y+h*s,z]),.048*s),chrome,0,0,0)
 }
}
export function sahyadri({root,shell,outside:o,mesh,oval,box,ring,panel,materials,tyres,lights,bulbs,rear}){
 const {paint,trim,chrome,glass}=materials
 paint.color.setHex(0x202937);paint.roughness=.27;paint.envMapIntensity=1.04
 const black=solid(0x080b0f),rubber=solid(0x12151b,{roughness:.88}),satin=solid(0x262b32,{metalness:.25}),steel=solid(0xbfc6cc,{metalness:.35,roughness:.25})
 const red=solid(0x8b0811,{roughness:.19}),white=solid(0xd3e9fa),amber=solid(0xf6a343)
 const add=(g,c)=>mesh(o,g,c,0,0,0)
 const block=(c,...v)=>box(o,c,...v)
 const tube=(c,pts,r)=>add(curve(pts,r),c)
 function lettering(text,w,h,x,y,z,front,bg='#10141b',ink='white'){
  const ctx=canvas(600,138);ctx.fillStyle=bg;ctx.fillRect(0,0,600,138);ctx.fillStyle=ink
  ctx.textAlign='center';ctx.font='bold 104px Arial';ctx.fillText(text,300,105,556)
  const m=panel(o,ctx,x,y,z,w,h);if(front)m.rotation.y=0
  return m
 }
 // The rounded overhangs and stamped bonnet are now part of the Blender mesh.
 const skin=shellMesh('Sahyadri')
 const nose=projection(skin,true),flank=projection(skin,false)
 const tail=projection(skin.clone().scale(1,1,-1),true)
 const sideAt=(z,y)=>flank(z,y)
 const corner=t=>pow(Math.max(.00001,1-pow(Math.min(1,abs(t)),7)),1/7)
 hollow(add(openWells(skin,add,trim,true,.375,.438),paint),cabinOf('suv'))
 block(black,0,.365,-.07,1.389,.232,3.87)
 for(const z of axles)block(black,0,.564,z,1.23,.54,.842)
 // A tapered greenhouse with a near-vertical tailgate and steep, curved windscreen.
 const cab=v=>[.862-.101*v+.021*sin(PI*v),-2.203+.116*v,1.166-.657*v]
 const width=(z,v)=>{const [w,b,f]=cab(v);return w*corner((2*z-b-f)/(f-b))}
 const edge=(x,v,end)=>{const [w,b,f]=cab(v);return (f+b)/2+end*(f-b)/2*corner(x/w)}
 add(surface(208,22,(u,v)=>{
  const [w,b,f]=cab(v),t=u*2*PI,k=(Math.abs(sin(t))**7+Math.abs(cos(t))**7)**(-1/7)
  return [w*k*sin(t),1.13+.675*v,(b+f)/2-(f-b)/2*k*cos(t)]
 }),paint)
 add(shellMesh('Sahyadri roof'),paint)
 // Window outlines follow the body curvature. Radius eases each corner.
 function pane(fn,material=glass,outline=.019){
  add(surface(36,16,fn),material)
  if(outline){
   for(const k of [0,1]){
    tube(black,line(15,t=>fn(t,k)),outline)
    tube(black,line(12,t=>fn(k,t)),outline)
   }
  }
 }
 for(const end of [-1,1]){
  pane((u,v)=>{
   const q=.09+.813*v,x=(2*u-1)*(.753-.101*q-.029*pow(2*v-1,8))
   return [x,1.13+q*.675,edge(x,q,end)+.012*end]
  })
 }
 // Raised intake flows out of the hood between the two pressed ribs.
 add(surface(42,15,(u,v)=>{
  const t=u*2-1,q=1-t**6
  return [t*(.296+.093*(1-v)),1.202+q*(.036+.065*smooth(v,0,.81)),1.173+.596*v]
 }),paint)
 oval(o,trim,0,1.257,1.74,.28,.04,.05)
 for(let k=-8;k<=8;k++)block(satin,k*.029,1.259,1.788-.016*(k/8)**2,.005,.043,.009).rotation.z=.29
 for(const i of [-1,1]){
  // Separate quarter, rear and front door panes.
  for(const [z0,z1] of [[-1.962,-1.254],[-1.171,-.382],[-.295,1.006]]){
   pane((u,v)=>{
    const q=.09+.795*v,r=.037*pow(2*v-1,10)
    const z=T.MathUtils.lerp(z0+r+(z0<-1.8?.065*v:0),z1-r-(z1>0?.545*v:0),u)
    return [i*(width(z,q)+.012),1.13+.675*q,z]
   },glass,.016)
  }
  for(const z of [-1.21,-.337]){
   pane((u,v)=>{const q=.065+.844*v,D=z+(u-.5)*.091;return [i*(width(D,q)+.016),1.13+.675*q,D]},black,0)
  }
  tube(trim,line(25,t=>{const z=-1.94+2.96*t;return [i*(width(z,.052)+.012),1.165,z]}),.017)
  tube(trim,line(20,t=>[i*.61,1.953-.026*pow(2*t-1,8),-1.84+2.14*t]),.026)
  for(const z of [-1.808,-.63,.268])block(satin,i*.61,1.894,z,.074,.098,.155)
  for(const z of [-1.085,-.171]){
   oval(o,trim,i*(sideAt(z,1.03)+.006),1.039,z,.028,.071,.086)
   block(chrome,i*(sideAt(z,1.03)+.043),1.04,z,.038,.039,.218)
  }
  for(const z of [-1.215,-.336,.789]){
   const from=z<-1?.84:.38
   tube(black,line(16,t=>{const y=T.MathUtils.lerp(from,1.166,t),d=z+.027*t;return [i*(sideAt(d,y)+.003),y,d]}),.0045)
  }
  // Front wing vent, raised cladding line, running boards and side trim.
  const vpts=[[.91,.969],[1.214,.964],[1.035,.883],[.91,.969]]
  tube(steel,vpts.map(([z,y])=>[i*(sideAt(z,y)+.019),y,z]),.009)
  block(trim,i*.904,.943,1.041,.021,.045,.154)
  for(const z of axles){
   tube(trim,line(30,t=>{const a=PI*t,y=.375+.443*sin(a),Z=z+.443*cos(a)
    return [i*(sideAt(Z,y)+.004),y,Z]}),.013)
  }
  tube(satin,line(44,t=>{const z=-1.985+3.92*t
   const y=.69+.227*Math.exp(-(((abs(z)-1.32)/.436)**2))
   return [i*(sideAt(z,y)+.005),y,z]}),.014)
  block(trim,i*.897,.26,0,.172,.083,1.753)
  block(steel,i*.979,.269,0,.022,.022,1.682)
  for(const [z,d] of [[-.588,.382],[.165,.88]]){
   add(surface(24,6,(u,v)=>{
    const y=.475+.045*v,Z=z+d*(u-.5)*(1-.045*(2*v-1)**4)
    return [i*(flank(Z,y)+.008+.006*sin(PI*v)),y,Z]
   }),steel)
  }
  // Brushed sill insert
  const mirror=new T.Group();mirror.name='wingMirror';shell.add(mirror);mirror.position.set(i*.979,1.327,.802);mirror.rotation.y=i*.18
  mesh(shell,curve([[i*.783,1.18,.88],[i*.938,1.205,.832],[i*.979,1.304,.809]],.033),trim,0,0,0)
  box(mirror,trim,0,0,0,.274,.18,.16);oval(mirror,paint,0,.025,.037,.154,.087,.086)
  box(mirror,white,0,-.012,.092,.219,.012,.01)
  rear.lens(mirror,i,.249,.15,-.082,true)
 }

 // Project the grille and lenses onto the actual curved valance. The rounded
 // mask and the perimeter gasket share coordinates, including at the corners.
 function inset(mat,x,y,w,h,offset,end=1,taper=0,rim=0){
  const point=(u,v)=>{
   const a=u*2-1,b=v*2-1
   const X=x+a*w*.5*(1+taper*b-.075*b**8)
   const Y=y+b*h*.5*(1-.10*a**8)
   return [X,Y,end*((end>0?nose:tail)(X,Y)+offset)]
  }
  add(surface(w>.6?44:22,12,point),mat)
  if(rim)for(const k of [0,1]){
   tube(satin,line(24,t=>point(t,k)),rim)
   tube(satin,line(12,t=>point(k,t)),rim)
  }
 }
 inset(black,0,.966,1.008,.323,.01,1,.08,.015)
 for(let j=0;j<5;j++){
  const y=.846+j*.057
  tube(satin,line(20,t=>{const x=(t-.5)*(.88+j*.034);return [x,y,nose(x,y)+.021]}),.009)
 }
 for(const i of [-1,1]){
  for(const x of [.139,.291,.437]){
   const rib=line(18,t=>{
    const X=i*x*(.935+.099*t),Y=.831+.269*t
    return [X,Y,nose(X,Y)+.027+.008*sin(PI*t)]
   })
   tube(chrome,rib,.014)
   tube(steel,rib.map(([x,y,z])=>[x,y,z+.012]),.004)
  }
  inset(trim,i*.665,.972,.305,.226,.009,1,-.05,.009)
  for(const x of [.592,.711]){
   const y=.971,r=x>.6?.062:.047,z=nose(x,y)
   const lamp=new T.Group();o.add(lamp);lamp.position.set(i*x,y,z+.013)
   lamp.rotation.y=i*(x>.6?.65:.26)
   oval(lamp,chrome,0,0,0,r,r,.018)
   oval(lamp,black,0,0,.008,r*.87,r*.87,.018)
   ring(lamp,white,0,0,.023,r*.772,.005)
   oval(lamp,bulbs,0,0,.026,r*.55,r*.55,.012)
   combine(lamp)
  }
  inset(bulbs,i*.66,1.057,.241,.012,.023)
  inset(amber,i*.588,.894,.106,.015,.018)
  inset(rubber,i*.661,.566,.286,.206,.009,1,.083,.008)
  inset(white,i*.663,.633,.259,.018,.021)
  inset(chrome,i*.654,.535,.158,.071,.012)
  inset(bulbs,i*.654,.535,.082,.046,.02)
 }
 badge(o,mesh,steel,1.024,2.133,.169)
 inset(rubber,0,.531,.869,.151,.01,1,-.08,.01)
 for(const y of [.485,.527,.568])inset(satin,0,y,.787,.013,.019)
 inset(steel,0,.365,1.22,.067,.009,1,-.078)
 inset(satin,0,.706,.56,.13,.008)

 // Tailgate surround and swept lamp stacks.
 const lip=add(surface(52,16,(u,v)=>{
  const x=u*2-1,t=v*PI*2
  return [.766*x,1.84-.034*x**6+.032*sin(t),-2.121+.119*cos(t)+.062*x**6]
 }),paint)
 lip.name='factoryLip';o.userData.factoryWing=lip
 block(red,0,1.787,-2.15,.358,.025,.026)
 inset(trim,0,1.065,.745,.068,.015,-1)
 badge(o,mesh,steel,1.069,-2.246,.112,-1)
 inset(trim,0,.942,.59,.178,.014,-1,.035,.007)
 tube(satin,line(40,t=>{const x=1.36*(t-.5);return [x,.765,-tail(x,.765)-.004]}),.005)
 inset(chrome,-.503,.948,.178,.026,.014,-1)
 lettering('SAHYADRI',.199,.045,.493,1.004,-2.231,false)
 tube(black,[[-.045,1.216,-2.24],[-.116,1.323,-2.225],[-.224,1.341,-2.222]],.014)
 block(black,-.281,1.345,-2.217,.513,.022,.022)
 inset(satin,0,.399,1.56,.161,.008,-1,.025)
 inset(steel,0,.369,.921,.035,.015,-1)
 for(const i of [-1,1]){
  tube(trim,line(30,t=>{const y=.5+.63*t;return [i*.673,y,-tail(.673,y)-.003]}),.005)
  const shape=(u,v,off)=>{
   const x=.711-.067*v+.094*u,y=1.12+.619*v,q=(y-1.13)/.675
   return [i*x,y,edge(x,q,-1)-.019-off]
  }
  pane((u,v)=>shape(u,v,0),red,.013)
  for(let k=0;k<3;k++)tube(lights,line(12,t=>shape(.16+k*.29,.088+t*.844,.009)),.006)
  inset(red,i*.742,.957,.148,.35,.011,-1,.04,.007)
  for(const y of [.882,1.034]){
   inset(lights,i*.742,y,.124,.077,.019,-1)
   inset(y>1?amber:white,i*.744,y,.077,.033,.027,-1)
  }
  inset(red,i*.632,.411,.145,.038,.016,-1)
  block(black,i*.777,.236,-1.771,.236,.219,.025)
  for(const z of axles){
   const wheel=new T.Group();root.add(wheel);tyres.push(wheel);wheel.position.set(i*.798,.375,z)
   const cyl=(r,h,c,x)=>mesh(wheel,new T.CylinderGeometry(r,r,h,48),c,i*x,0,0).rotation.z=PI/2
   cyl(.364,.176,rubber,0);cyl(.235,.164,satin,0)
   for(const x of [.056,-.056])ring(wheel,rubber,i*x,0,0,.319,.056).rotation.y=PI/2
   for(const [r,c] of [[.23,steel],[.207,trim],[.288,black],[.314,black]])ring(wheel,c,i*(r>.26?.109:.125),0,0,r,.005).rotation.y=PI/2
   const cap=new T.Group();cap.userData.spoke=true;wheel.add(cap)
   for(let n=0;n<5;n++){
    const a=2*PI*n/5,y=cos(a),Z=sin(a)
    box(cap,trim,i*.129,y*.133,Z*.133,.033,.188,.083).rotation.x=a
    box(cap,steel,i*.149,y*.182,Z*.182,.011,.081,.062).rotation.x=a
    oval(cap,chrome,i*.164,y*.054,Z*.054,.008,.009,.009)
   }
   cyl(.073,.031,trim,.145)
   combine(cap);combine(wheel)
  }
 }
}


export function console13({cab,mesh,box,ring,panel,chrome,face}){
 const black=solid(0x101216),cream=solid(0xdfc59b),steel=solid(0xbbc0c5),graphite=solid(0x25262a)
 const group=new T.Group();cab.add(group)
 const b=(c,...args)=>box(group,c,...args)
 b(black,.11,.661,.461,.347,.274,.075)
 b(chrome,.11,.681,.419,.301,.157,.018)
 b(black,.11,.681,.407,.294,.149,.018)
 face.position.set(.11,.69,.394);face.scale.set(1.136,.91,1)
 const display=canvas(490,98)
 display.fillStyle='#07122b';display.fillRect(0,0,490,98)
 display.fillStyle='#91d5ff';display.font='bold 38px Arial';display.fillText('♫    ◀     Ⅱ     ▶       ⚙',31,60)
 panel(cab,display,.11,.63,.394,.258,.03)
 b(black,.108,.842,.481,.335,.126,.067)
 for(const x of [.027,.193,.695,-.689]){
  const z=abs(x)>.6?.469:.444
  b(steel,x,.845,z,.139,.095,.031)
  b(black,x,.845,z-.009,.131,.087,.03)
  for(let i=-2;i<=2;i++)b(graphite,x,.845+i*.015,z-.024,.116,.006,.007)
  b(chrome,x,.846,z-.028,.039,.009,.012)
 }
 for(const i of [-1,1]){
  const x=.11+i*.111
  b(chrome,.11+i*.009,.848,.42,.006,.043,.006)
  ring(group,chrome,x,.55,.392,.03,.004)
  b(black,x,.55,.404,.057,.057,.024)
  b(black,i*.753,.802,.143,.034,.063,.361)
  b(cream,i*.759,.716,.215,.024,.112,.34)
  b(chrome,i*.74,.739,.239,.024,.031,.144)
 }
 const ac=canvas(260,60);ac.fillStyle='#10191d';ac.fillRect(0,0,260,60)
 ac.fillStyle='#6fd6ff';ac.font='bold 42px Arial';ac.fillText('A/C   26°',38,47)
 panel(cab,ac,.11,.553,.39,.148,.034)
 b(black,.497,.818,.476,.412,.014,.034)
 const badge=canvas(460,106)
 badge.fillStyle='#171921';badge.fillRect(0,0,460,106);badge.fillStyle='#eeeeed';badge.font='bold italic 73px Arial';badge.fillText('SAHYADRI',30,81)
 panel(cab,badge,.66,.761,.443,.161,.036)
 combine(group)
}
export function steering13({rim,mesh,box,chrome}){
 const dark=solid(0x17191f),rimBlack=solid(0x090c10),metal=solid(0xb2bcc8)
 const b=(c,...v)=>box(rim,c,...v)
 for(const i of [-1,1]){
  b(dark,i*.107,.025,.001,.097,.068,.043).rotation.z=.147*i
  b(metal,i*.114,.024,-.019,.067,.052,.014)
  b(rimBlack,i*.112,.024,-.024,.056,.049,.014)
  for(const y of [.012,.033])for(const x of [.1,.125])b(metal,i*x,y,-.032,.01,.003,.003)
  const path=[[i*.087,.034,-.02],[i*.077,-.054,-.02],[i*.067,-.126,-.009],[i*.058,-.159,.004]]
  mesh(rim,curve(path,.016),rimBlack,0,0,0)
  mesh(rim,curve(path.map(([x,y,z])=>[x+i*.009,y,z-.014]),.003),chrome,0,0,0)
 }
 b(dark,0,.01,-.013,.165,.147,.056)
 b(dark,0,-.044,-.011,.145,.061,.047)
 badge(rim,mesh,metal,.028,-.043,.059,-1)
 combine(rim)
}
