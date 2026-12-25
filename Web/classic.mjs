import {hollow,cabinOf} from './cabin.mjs'
import * as T from 'three'
import {surface,curve,axles,openWells} from './sculpt.mjs'
import {canvas,texture} from './world.mjs'
import {combine} from './workshop.mjs'
const {abs,PI,cos,sin,exp}=Math, tau=2*PI
const mix=T.MathUtils.lerp
// Ribbed glass, silver reflector, cutoff and small halogen capsule.
export function optic(bulbs){
 const c=canvas(256,256)
 const g=c.createLinearGradient(0,4,0,249)
 for(const [x,col] of [[0,'#475261'],[.18,'#f9ffff'],[.34,'#a6c1d2'],[.5,'#202737'],[.59,'#131821'],[.69,'#e1ecf7'],[.855,'#ffffff'],[1,'#303541']])g.addColorStop(x,col)
 c.fillStyle=g;c.fillRect(0,0,256,256)
 for(let i=0;i<256;i+=8){
  c.fillStyle='#10172c55';c.fillRect(i,0,2,256);c.fillStyle='#ffffff88';c.fillRect(i+3,0,2,256)
 }
 for(const [r,color] of [[118,'#131722'],[113,'#ebf3ff'],[106,'#778ba2'],[46,'#b6bbc5'],[43,'#222a39']]){
  c.lineWidth=5;c.strokeStyle=color;c.beginPath();c.arc(128,128,r,0,tau);c.stroke()
 }
 const b=c.createRadialGradient(128,128,6,128,128,51)
 b.addColorStop(0,'white');b.addColorStop(.52,'#ffdf9f');b.addColorStop(1,'#ffdf9f00')
 c.fillStyle=b;c.fillRect(72,72,112,112)
 const lens=bulbs.clone()
 lens.map=lens.emissiveMap=texture(c);lens.color.set(0xffffff);lens.roughness=.16;lens.side=T.DoubleSide
 bulbs.userData.optic=lens
 return lens
}

// Smooth superelliptic cross sections, sampled uniformly across the flat faces.
function section(t,n){
 const x=sin(t),z=cos(t),d=(abs(x)**n+abs(z)**n)**(1/n)
 return [x/d,z/d]
}
const edge=(q,n)=>Math.max(0,1-abs(q)**n)**(1/n)
const stations=(rows,t)=>{
 const f=t*(rows.length-1),i=Math.min(rows.length-2,Math.floor(f)),s=f-i
 return rows[i].map((a,k)=>{
  const b=rows[i+1][k],l=rows[Math.max(i-1,0)][k],r=rows[Math.min(i+2,rows.length-1)][k]
  return mix(a,b,s*s*(3-2*s))+.5*s*(1-s)*((1-s)*(b-l)-s*(r-a))
 })
}
export function classic({outside:o,mesh,box,ring,panel,materials,bulbs,lights}){
 const {paint,glass,chrome,trim}=materials
 paint.color.set(0x252a33)
 const dark=new T.MeshStandardMaterial({color:0x080b10,roughness:.44,side:T.DoubleSide})
 const amber=new T.MeshStandardMaterial({color:0xe97123,roughness:.19})
 const add=(g,c)=>mesh(o,g,c,0,0,0)
 const line=(c,r,fn,n=32)=>add(curve(Array.from({length:n+1},(_,i)=>fn(i/n)),r),c)
 const bar=(c,...args)=>box(o,c,...args)
 // Sill, bump strips, belt line and slight convex crown over the hood.
 const rows=[[.145,.858,-2.065,2.122],[.17,.898,-2.094,2.146],[.21,.9,-2.10,2.115],
 [.34,.872,-2.124,2.104],[.388,.887,-2.154,2.147],[.48,.888,-2.16,2.15],
 [.506,.877,-2.13,2.115],[.55,.87,-2.119,2.069],[.738,.876,-2.106,2.075],
 [.778,.865,-2.102,2.116],[.814,.849,-2.089,2.073],[.876,.832,-2.019,1.45],
 [.903,.823,-1.552,1.098],[.915,.8,-1.468,1.03],[.917,.05,-.2,.1]]
 const flare=(y,z)=>.076*T.MathUtils.smoothstep(y,.14,.33)*(1-T.MathUtils.smoothstep(y,.635,.806))*exp(-(((abs(z)-1.32)/.593)**4))
 function skin(u,v,d=0){
  const [y,w,b,f]=stations(rows,v),[x,k]=section(tau*u,10),z=(f+b+k*(f-b))/2
  return [x*(w+flare(y,z)+d),y,z+k*d]
 }
 hollow(add(openWells(surface(288,98,skin),add,trim,true,.337,.368),paint),cabinOf('e30'))
 bar(dark,0,.26,0,1.34,.2,3.98)
 for(const [a,b,c,d] of [[0,1,trim,.009],[4.24,4.91,dark,.008],[4.86,5,chrome,.009],[8.76,8.93,trim,.005]]){
  add(openWells(surface(240,5,(u,v)=>skin(u,mix(a,b,v)/14,d)),add,trim,false,.337,.369),c)
 }
 const canopy=v=>[.809-.124*v+.018*sin(PI*v),-1.49+.608*v,1.058-.574*v]
 function cabin(u,v){
  const [w,b,f]=canopy(v),[x,z]=section(tau*u,8)
  return [w*x,.898+v*.505,(f+b+z*(f-b))/2]
 }
 // Open greenhouse. Build the posts and seals independently of the glazing.
 for(const h of [0,.941])add(surface(192,4,(u,v)=>cabin(u,h+.059*v)),paint)
 const windowGlass=glass
 for(const end of [-1,1])for(const s of [-1,1]){
  add(surface(20,16,(u,v)=>{
   const [w,b,f]=canopy(v),dz=end>0?.206:.286
   const q=1-2*dz/(f-b),k=mix(Math.atan2(.862,edge(.862,8)),Math.atan2(edge(q,8),q)+.015,u)
   const [x,z]=section(k,8)
   return [s*w*x,.898+.505*v,(f+b+end*(f-b)*z)/2]
  }),paint)
 }
 add(surface(192,24,(u,v)=>{
  const [x,z]=section(tau*u,8),q=cos(1.57*v)
  return [.686*q*x,1.401+.069*sin(1.57*v),-.199+.685*q*z]
 }),paint)
 function pane(fn){
  const point=(u,v)=>{
   const h=2*v-1,q=2*u-1
   return fn(q,.5+.456*h,.003)
  }
  add(surface(46,20,point),windowGlass)
  for(const limit of [0,1]){
   line(trim,.014,t=>point(t,limit))
   line(trim,.013,t=>point(limit,t))
  }
 }
 const opticMat=optic(bulbs)
 const wing=new T.Group();o.add(wing);o.userData.factoryWing=wing
 box(wing,paint,0,1.045,-1.943,1.58,.052,.205).rotation.x=.10
 box(wing,trim,0,1.07,-2.023,1.56,.018,.045)
 bar(dark,0,.642,2.04,1.559,.237,.132)
 for(let j=0;j<8;j++)bar(trim,0,.548+j*.026,2.106,1.48,.013,.009)
 bar(dark,0,.278,2.119,.854,.108,.03)
 for(let j=-1;j<=1;j++)bar(trim,0,.28+j*.028,2.137,.806,.009,.012)
 bar(trim,0,.616,-2.115,.58,.173,.034)
 for(const i of [-1,1]){
  pane((q,v,d)=>{
   const [w,b,f]=canopy(v)
   return [q*w*.888,.898+.505*v,(b+f+i*(f-b)*edge(q*.888,8))/2+i*d]
  })
  const side=(z,v,d)=>{
   const [w,b,f]=canopy(v)
   return [i*(w*edge((2*z-f-b)/(f-b),8)+d),.898+.505*v,z]
  }
  for(const front of [false,true])pane((q,v,d)=>{
   const [,b,f]=canopy(v),split=-.336+.016*v
   return side(mix(front?split+.018:b+.286,front?f-.206:split-.019,.5+.5*q),v,d)
  })
  add(surface(4,20,(u,v)=>side(-.361+.016*v+.05*u,v,.003)),trim)
  line(chrome,.006,t=>side(mix(-1.22,.837,t),.044,.009))
  line(trim,.014,t=>[i*(.052+t*.556),.911+.012*sin(t*PI),1.067-.065*t])
  // Two pressed creases and cowl-mounted wipers.
  line(paint,.006,t=>{
   const [y,w,b,f]=stations(rows,(10.08+t*1.82)/14)
   return [i*(.36+t*.158),y+.003,(b+f+(f-b)*edge((.36+t*.158)/w,10))/2]
  })
  line(dark,.009,t=>{
   const x=i*.321+(t-.5)*.561,v=.097+.032*t,[w,b,f]=canopy(v)
   return [x,.898+.505*v,(b+f+(f-b)*edge(x/w,8))/2+.012]
  })
  for(const z of [-.377,.833])line(dark,.004,t=>{
   const [y,w,b,f]=stations(rows,(2.08+t*9.93)/14)
   return [i*((w+flare(y,z))*edge((2*z-f-b)/(f-b),10)+.004),y,z]
  })
  bar(dark,i*.874,.787,-.23,.022,.055,.133)
  bar(chrome,i*.889,.799,-.23,.013,.013,.12)
  box(wing,paint,i*.689,.951,-1.926,.07,.21,.184).rotation.x=-.23
  // Full-width grille with inset fluted optics and two narrow vertical openings.
  bar(chrome,i*.084,.646,2.12,.165,.239,.042)
  bar(dark,i*.084,.646,2.131,.142,.214,.033)
  for(let j=-2;j<=2;j++)bar(trim,i*.084+j*.023,.647,2.149,.008,.196,.006)
  for(const x of [.474,.68]){
   ring(o,dark,i*x,.646,2.107,.092,.014)
   ring(o,chrome,i*x,.646,2.115,.085,.005)
   mesh(o,new T.CircleGeometry(.085,56),opticMat,i*x,.646,2.116)
  }
  bar(dark,i*.617,.437,2.156,.237,.085,.018)
  bar(chrome,i*.617,.437,2.167,.144,.06,.009)
  bar(amber,i*.712,.437,2.165,.041,.06,.01)
  bar(trim,i*.599,.639,-2.064,.414,.202,.122)
  bar(lights,i*.599,.613,-2.126,.398,.106,.026)
  bar(amber,i*.727,.7,-2.128,.142,.049,.022)
  bar(chrome,i*.452,.7,-2.128,.102,.05,.022)
  bar(lights,i*.581,.7,-2.128,.135,.05,.022)
  for(let j=0;j<4;j++)bar(trim,i*.599,.569+.034*j,-2.14,.393,.005,.005)
  // Rolled arch returns follow the openings, including the shoulder swell.
  for(const a of axles)line(paint,.012,t=>{
   const z=a+.38*cos(PI*t),y=.337+.38*sin(PI*t)
   const v=(y<.388?3+(y-.34)/.048:y<.48?4+(y-.388)/.092:y<.506?5+(y-.48)/.026:y<.55?6+(y-.506)/.044:7+(y-.55)/.188)/14
   const [,w,b,f]=stations(rows,v)
   return [i*((w+flare(y,z))*edge((2*z-b-f)/(f-b),10)),y,z]
  })
 }

 for(const [y,z,rx] of [[.829,1.973,-1.48],[.825,-2.094,PI]]){
  ring(o,chrome,0,y,z,.038,.005).rotation.x=rx
  mesh(o,new T.CircleGeometry(.037,28),dark,0,y,z).rotation.x=rx
 }
 combine(wing)
}

export function roadWheel(wheel,i,mesh,chrome,trim,classic,hatch,skyCar,style){
 const rubber=new T.MeshStandardMaterial({color:0x101116,roughness:.68})
 const alloy=chrome.clone();alloy.color.set(style?style.tint:skyCar?0x373f50:classic?0x929ba8:0xc1c5cc);alloy.roughness=.245
 const disc=(r,w,m,x=0)=>{mesh(wheel,new T.CylinderGeometry(r,r,w,64),m,i*x,0,0).rotation.z=PI/2}
 const bead=(r,t,x,m)=>mesh(wheel,new T.TorusGeometry(r,t,10,64),m,i*x,0,0).rotation.y=PI/2
 disc(.324,.172,rubber)
 for(const x of [-.092,.092])bead(.303,.034,x,rubber)
 disc(.235,.176,trim);bead(.223,.011,.13,chrome);bead(.25,.002,.12,rubber)
 disc(.17,.014,alloy,.092)
 const cast=new T.Group();cast.userData.spoke=true;wheel.add(cast)
 const n=style?style.n:skyCar?6:classic?14:hatch?7:6
 for(let j=0;j<n;j++)for(const dir of [-1,1]){
  const a=tau*j/n,b=a+dir*(style?.09+style.twist:classic?.428:skyCar?.086:.141)
  const g=new T.BoxGeometry(.018,classic?.012:.025,1)
  const v=g.attributes.position
  for(let k=0;k<v.count;k++){
   const t=v.getZ(k)+.5,r=t?.222:.049,l=t?b:a,s=v.getY(k)*(t?.74:1.28)
   v.setXYZ(k,i*(.141-.012*t)+v.getX(k),r*cos(l)-s*sin(l),r*sin(l)+s*cos(l))
  }
  g.computeVertexNormals();mesh(cast,g,alloy,0,0,0)
 }
 disc(.065,.025,alloy,.14);disc(.035,.012,trim,.154)
 for(let k=0;k<5;k++)mesh(wheel,new T.CylinderGeometry(.008,.008,.01,6),trim,i*.155,.05*cos(tau*k/5),.05*sin(tau*k/5)).rotation.z=PI/2
 combine(cast);combine(wheel)
}
