import * as T from 'three'
import {combine} from './workshop.mjs'
import {clean,specFor,buildStats,seatColors,colors} from './parts.mjs'
import {canvas} from './world.mjs'
import {curve} from './sculpt.mjs'
import {mechanics} from './mechanics.mjs'
const {cos,sin,PI}=Math
export function accessories(ctx){
 const {id,outside,shell,root,tyres,tools,paint,trim,chrome,duck,bulbs,leather,cover,seats,stitch,pleats,cab}=ctx
 const {mesh,box,ring,oval,panel}=tools
 const suv=id==='suv',hatch=id==='hatch',sky=id==='skynix',classic=id==='e30'
 const solid=(color,metalness=.29,roughness=.32)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
 const black=solid(0x0e1118),carbon=solid(0x252b35),silver=solid(0xbdc6d4,.54,.21)
 const red=solid(0xef271b),titanium=solid(0x5441b9,.6,.24)
 const original=paint.color.clone(),hide=leather.color.clone(),inlay=cover.color.clone()
 const outerSeats=outside.userData.outerSeats
 const originalSeat=outerSeats?.color.clone()
 const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
 const choose=(root,build)=>{
  const groups=[]
  return level=>{
   if(level&&!groups[level]){const g=groups[level]=group(root);build(g,level);combine(g)}
   groups.forEach((g,i)=>g.visible=i===level)
  }
 }
 const fit=outside.userData.fit
 const [front,rear,base,z,low,wide]=fit?[fit.front,fit.rear,fit.base,fit.z,fit.low,fit.wide]:({
  sedan:[2.136,-2.162,.947,-1.923,.215,.936],
  hatch:[1.844,-1.87,1.59,-1.48,.215,.936],
  skynix:[2.273,-2.263,.955,-1.986,.133,.89],
  suv:[2.154,-2.286,1.885,-2.061,.296,.965],
  e30:[2.169,-2.167,.871,-1.926,.145,.881]
 })[id]
 const spoiler=choose(outside,(g,n)=>{
  if(n===6)return
  const tall=n===2||n===5,lift=[0,.039,.217,.09,.146,.303][n],r=n===5?.853:n===2?.81:.729
  const y=base+lift
  for(const s of [-1,1]){
   const x=s*(n===5?.438:n===4?.628:.528)
   if(n===5)mesh(g,curve([[x,base-.056,z],[x,y-.077,z+.123],[x,y+.064,z+.111],[x,y+.043,z]],.021),carbon,0,0,0)
   else box(g,tall?black:paint,x,base+lift/2-.021,z,n===4?.085:.044,lift+.067,.137).rotation.x=.24
   if(tall)box(g,carbon,s*r,y+.016,z,.023,n===5?.171:.126,.318).rotation.x=.185
  }
  box(g,tall?carbon:paint,0,y,z,2*r,.049,n===3?.139:.235).rotation.x=n===3?.55:.141
  box(g,n===5?red:paint,0,y+.022,z-.089,2*r,.028,.039)
  if(n===3)box(g,paint,0,y-.071,z+.043,1.433,.117,.124)
 })
 const skirts=choose(outside,(g,n)=>{
  const length=fit?fit.length:hatch?1.282:1.806
  for(const s of [-1,1]){
   box(g,n===1||n===3?paint:carbon,s*wide,low+.063,0,suv?.156:.097,.126,length)
   box(g,n===2?silver:n===4?red:trim,s*(wide+.04),low+.004,0,.07,.027,length)
   if(n>=3)for(let j=0;j<(n===3?3:1);j++)box(g,carbon,s*(wide+.048),low+.073,-length*.411+j*.088,.031,.139,.049).rotation.x=-.46
  }
 })
 const bumper=end=>choose(outside,(g,n)=>{
  const depth=end>0?front:rear
  const y=low+(sky?.012:.018)
  const half=wide-.052
  const curveDepth=(s)=>depth-end*(fit?.2:sky||classic||suv?.172:.352)*s**4
  for(const [h,r,m] of [[.022,.044,n===1?paint:carbon],[-.014,.019,n===3?red:n===1?trim:paint]]){
   const pts=Array.from({length:33},(_,j)=>[half*(j/16-1),y+h,curveDepth(j/16-1)+end*(n===3?.08:.027)])
   mesh(g,curve(pts,r),m,0,0,0)
  }
  if(end<0){
   box(g,black,0,y+.081,depth+.039,.811,.126,.132)
   for(let i=0;i<2*n;i++)box(g,n===3?carbon:silver,(i/(2*n-1)-.5)*.704,y+.036,depth-.019,.019,.12,.17).rotation.x=-.3
  }else{
   box(g,n===1?paint:black,0,y+.065,depth-.024,.773,.095,.113)
   for(const s of [-1,1]){
    box(g,n===1?paint:carbon,s*.667,y+.086,curveDepth(.77),.318,.169,.114).rotation.y=s*(sky||classic||fit?.28:.6)
    box(g,black,s*.666,y+.108,curveDepth(.77)+.056,.213,.07,.046).rotation.y=s*(sky||classic||fit?.28:.6)
    if(n>1)for(let j=0;j<n-1;j++)box(g,carbon,s*(wide-.083),y+.131+.082*j,curveDepth(.914)+.02,.169,.021,.228).rotation.set(.29,s*.424,-s*.21)
    if(n===3)mesh(g,curve([[s*.41,y+.037,depth+.088],[s*.46,y+.18,depth-.03]],.008),silver,0,0,0)
   }
  }
  for(const s of [-1,1])box(g,n===3?carbon:paint,s*(half-.018),y+.072,curveDepth(1)-end*.067,.075,.163,.204).rotation.y=end*s*.41
 })
 const nose=bumper(1),tail=bumper(-1)
 const tips=choose(outside,(g,n)=>{
  if(n===6&&fit?.electric)return
  const single=n===1||n===4||sky&&n===6
  const pair=n===3||n===2||classic&&n===6
  const y=fit?fit.tip[0]:suv?.253:sky?.236:classic?.226:.294
  for(const side of (single||n===2||classic&&n===6?[1]:[-1,1])){
   for(const offset of pair?[-.059,.059]:[0]){
    const x=side*(fit?fit.tip[1]:suv?.591:sky?.6:.534)+offset
    const pipe=group(g,x,y,rear-(single?.052:.033))
    if(n===5)pipe.scale.set(1.47,.79,1)
    if(n===4)pipe.rotation.set(-.155,-.218,0)
    const r=pair?.046:single?.084:n===5?.064:.055
    for(const [m,d,l] of [[carbon,.187,.37],[n===4?titanium:silver,.034,.079]]){
     mesh(pipe,new T.CylinderGeometry(r,r,l,36,1,true),m,0,0,d).rotation.x=PI/2
    }
    ring(pipe,n===4?titanium:chrome,0,0,0,r,.008)
    mesh(pipe,new T.CircleGeometry(r,36),solid(0x020205,0,1),0,0,.009)
    combine(pipe)
   }
  }
 })
 const mirrors=shell.children.filter(g=>g.name==='wingMirror').map(g=>{
  const cover=group(g,0,.022,.044)
  oval(cover,carbon,0,0,.026,.152,.06,.051)
  box(cover,chrome,0,-.027,.067,.174,.009,.01)
  return n=>{
   cover.visible=n!==0
   cover.children[0].material=[paint,carbon,chrome,paint][n]
   g.scale.set([1,.88,1.13,1.07][n],[1,.73,1.22,.9][n],[1,.96,1.06,1.14][n])
   g.rotation.z=Math.sign(g.position.x)*[0,.19,-.036,.086][n]
   cover.scale.set([1,1.16,.91,1][n],[1,.96,1.09,.85][n],1)
  }
 })
 // Plate faces have their own canvas maps so text never becomes markup.
 const plates=(fit?.plates||{
  sedan:[[.463,2.142],[.693,-2.148]],hatch:[[.463,1.85],[.693,-1.856]],
  skynix:[[.511,2.27],[.357,-2.276]],e30:[[.295,2.181],[.627,-2.145]],
  suv:[[.708,2.157],[.944,-2.274]]
 }[id]).map(([y,z])=>{
  const sign=Math.sign(z),ctx=canvas(640,144)
  box(outside,black,0,y,z-sign*.012,.546,.143,.033)
  const face=panel(outside,ctx,0,y,z+sign*.008,.501,.112)
  if(sign>0)face.rotation.y=0
  return text=>{
   ctx.fillStyle='#fffcef';ctx.fillRect(0,0,640,144)
   ctx.fillStyle='#144d88';ctx.fillRect(0,0,47,144);ctx.fillStyle='white';ctx.font='bold 18px Arial'
   ctx.textAlign='center';ctx.fillText('IND',24,109)
   ctx.fillStyle='#10141c';ctx.font='bold 94px Arial'
   ctx.fillText(text||(sky?'MH 07 0034':classic?'MH 07 1181':id==='taxi'?'MH 01 5500':'MH 07 2103'),344,107,561)
   face.material.map.needsUpdate=true
  }
 })
 const rimColor=silver.clone(),rotor=solid(0x939698,.43),caliper=solid(0x34383c)
 const corners=tyres.map(w=>{
  const s=Math.sign(w.position.x),center=w.position.x,stock=w.children.filter(m=>m.userData.spoke)
  const stockMats=[]
  stock.forEach(g=>g.traverse(m=>{if(m.isMesh)stockMats.push([m,m.material])}))
  const spokes=choose(w,(g,n)=>{
   const count=[0,5,10,6,5,11,14][n]
   for(let j=0;j<count;j++){
    const a=j*PI*2/count
    for(const d of n===4||n===6?[-1,1]:[1]){
     const b=a+d*[0,0,.071,.18,.244,.281,.384][n]
     const y=.044*cos(a),z=.044*sin(a),Y=.219*cos(b),Z=.219*sin(b)
     const v=box(g,rimColor,s*.149,(y+Y)/2,(z+Z)/2,.02,Math.hypot(Y-y,Z-z),[0,.05,.017,.041,.022,.029,.011][n])
     v.rotation.x=Math.atan2(Z-z,Y-y)
    }
   }
   ring(g,rimColor,s*.143,0,0,.214,.012).rotation.y=PI/2
   oval(g,rimColor,s*.148,0,0,.011,.061,.061)
  })
  const hub=group(root,center,w.position.y,w.position.z);hub.scale.copy(w.scale)
  const disc=group(hub,s*.103,0,0)
  mesh(disc,new T.CylinderGeometry(.167,.167,.018,56),rotor,0,0,0).rotation.z=PI/2
  ring(disc,silver,s*.012,0,0,.147,.003).rotation.y=PI/2
  oval(disc,carbon,s*.012,0,0,.012,.074,.074)
  const pads=group(hub,s*.119,0,-.139)
  box(pads,caliper,0,0,0,.034,.145,.063)
  box(pads,caliper,0,0,.027,.039,.099,.033)
  for(const i of [-1,1])oval(pads,chrome,s*.021,i*.043,0,.004,.008,.008)
  const perforations=group(disc)
  for(let j=0;j<22;j++){
   const a=j*PI/11
   for(const r of [.106,.129])oval(perforations,black,s*.011,r*cos(a+r),r*sin(a+r),.001,.004,.004)
  }
  combine(perforations);combine(disc);combine(pads)
  return {hub,w,center,s,disc,apply(n,tint,brake){
   stock.forEach(g=>g.visible=n===0)
   stockMats.forEach(([m,mat])=>m.material=tint?rimColor:mat)
   spokes(n)
   const scale=[.862,.958,1.008,1.087][brake]
   disc.scale.set(1,scale,scale);pads.position.z=-.138*scale
   pads.scale.y=scale;perforations.visible=brake>0
  }}
 })
 // Keep the seat material instances in the driving cabin and the cutaway identical.
 const covers=seats.map(seat=>choose(seat,(g,n)=>{
  if(n===1)return
  if(n===3){
   for(const s of [-1,1])box(g,stitch,s*.059,.312,.123,.046,.517,.005)
   return
  }
  for(const s of [-1,1])for(let j=-2;j<=5;j++){
   const x0=Math.max(-.147,(.064-j*.094-.092)*.702)
   const x1=Math.min(.147,(.552-j*.094-.092)*.702)
   if(x1>x0)mesh(g,curve([x0,x1].map(x=>[s*x,.092+j*.094+x/.702,.123]),.0023),stitch,0,0,0)
  }
 }))
 let spec,stats,parts,hidden
 function apply(data){
  const prev=spec
  spec=clean(data);stats=buildStats(spec)
  const [color,wheel,wing,skirt,ornament,,,,,brake,tint,upholstery,style,tone,mirror,tip,frontKit,rearKit,text]=spec
  paint.color.copy(original);if(color)paint.color.set(colors[color])
  if(outside.userData.factoryWing)outside.userData.factoryWing.visible=!wing
  if(outside.userData.stopLight)outside.userData.stopLight.visible=!wing
  spoiler(wing);skirts(skirt);nose(frontKit);tail(rearKit);tips(tip||6)
  duck.visible=!ornament
  shell.position.y=-stats.drop
  mirrors.forEach(f=>f(mirror))
  if(!prev||prev[18]!==text)plates.forEach(f=>f(text))
  rimColor.color.set(tint?colors[tint]:wheel===2?0xc18b4f:wheel===3||wheel===5?0x252b35:0xbfcada)
  rotor.color.setHex([0x74767c,0xbec2cc,0x8f919b,0x47474c][brake])
  caliper.color.setHex([0x3d444b,0x2469de,0xe11d29,0xffac15][brake])
  corners.forEach(c=>c.apply(wheel,tint,brake))
  leather.color.copy(hide);cover.color.copy(inlay)
  if(upholstery){
   cover.color.setHex(seatColors[upholstery])
   leather.color.copy(cover.color).multiplyScalar(.64)
  }
  if(outerSeats)outerSeats.color.copy(upholstery?cover.color:originalSeat)
  cover.roughness=style===1?.37:.69
  stitch.color.setHex(style===3?0xffcc83:upholstery===4?0x5c473e:0xe1b687)
  covers.forEach(f=>f(style));pleats.forEach(p=>p.visible=!style)
  for(const m of [bulbs,bulbs.userData.optic])if(m){m.color.setHex(stats.beam);m.emissive.setHex(stats.beam)}
 }
 function wheels(inside){
  for(const {hub,w,disc} of corners){
   hub.visible=!inside;hub.rotation.y=w.rotation.y;disc.rotation.x=w.rotation.x
  }
 }
 function inspect(hood,trans,pull,swap,spin,view){
  if(hood>.001||trans>.001||pull>.001)parts??=mechanics(ctx)
  parts?.(spec,hood,trans,pull,swap)
  const seatsOnly=view==='seats',dash=view==='dashboard'||view==='lever'
  cab.visible=seatsOnly||dash
  outside.visible=!cab.visible
  if(seatsOnly&&!hidden){
   hidden=cab.children.filter(c=>!seats.includes(c)&&c.name!=='seatBase'&&c.visible)
   hidden.forEach(c=>c.visible=false)
  }
  if(!seatsOnly&&hidden){hidden.forEach(c=>c.visible=true);hidden=null}
  duck.visible=!seatsOnly&&!spec[4]
  for(const {w,center,s,hub} of corners){
   const front=w.position.z>0
   w.visible=hub.visible=!cab.visible
   w.position.x=center+s*((front?pull*1.32:0)+spin*.197)
   w.rotation.x=spin*3.24
   if(front)hub.position.x=center+s*.314*pull
  }
 }
 apply(specFor(id))
 return {apply,wheels,inspect,turning:corners.flatMap((c,i)=>[[c.hub,c.hub],[c.disc,tyres[i]]]),get tune(){return stats}}
}
