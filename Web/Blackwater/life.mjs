import * as T from 'three'
import kit from '../../Assets/Blender/valleys.mesh.json' with {type:'json'}
// The same buildings with less trim, for mid distances and lighter graphics settings.
import light from '../../Assets/Blender/valleys-light.mesh.json' with {type:'json'}
import {area,xy,key,arid} from './regions.mjs'
import {join} from '../lod.mjs'
import {stack,looks} from './facades.mjs'
import {figures,outfit} from './people.mjs'
import {bore,services,traps,sites,roads,ground,level,nearest,shore,solid,solidsAt,pointAt,junctions} from './network.mjs'
const {cos,sin,PI,hypot,max,min,abs}=Math
const cream=0xffe0ac,metal=0x243544,red=0xb43324,white=0xffffff
export function* loadKit(forms,simple){
 yield* read(kit,forms);yield* read(light,simple)
}
function* read(kit,forms){
 for(const [id,[points,colors,index]] of Object.entries(kit)){
  yield
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors.flatMap(c=>new T.Color(c).toArray()),3))
  g.setIndex(index);const flat=g.toNonIndexed();flat.computeVertexNormals()
  // Round the facing a little, so the two halves of a flat wall share their corners.
  const n=flat.attributes.normal.array;for(let i=0;i<n.length;i++)n[i]=Math.round(n[i]*250)/250
  forms[id]=join(flat);g.dispose()
 }
}
// Only the nearest pedestrians are drawn.
function crowd(scene,walks){
 const pool=figures(scene,36)
 for(const w of walks)w.look=outfit(w.x*.37+w.z*.73+w.phase,w.shirt,w.skin)
 return (p,t,wet)=>{
  const close=walks.filter(w=>(w.dist=(p.x-w.x)**2+(p.z-w.z)**2)<155**2).sort((a,b)=>a.dist-b.dist)
  const {slim,eco}=scene.userData
  pool.begin()
  for(const w of close.slice(0,wet>.62?12:slim||eco?18:36)){
   const phase=t*w.rate+w.phase,s=sin(phase)*w.length,x=w.x+sin(w.a)*s,z=w.z+cos(w.a)*s
   // Slow down, turn round and walk back.
   const turn=Math.atan2(cos(phase)*6,1)/1.4056,a=w.a+(1-turn)*PI/2
   w.look.brolly=wet>.62
   pool.add({x,y:level(z,x)+.09,z,a,size:w.look.size,phase:t*6.2+w.phase,walk:min(1,abs(cos(phase))*2.5),look:w.look})
  }
  pool.end()
 }
}
export function* streets({scene,light,box,glow,beam,put,tree,sign,lamp,rand,one,park}){
 const walks=[],moving=[],plots=[]
 for(const q of services)plots.push([q.x,q.z,12.5],[(q.x+q.entry.x)*.5,(q.z+q.entry.z)*.5,9])
 for(const q of traps)plots.push([q.x,q.z,5.5])
 const local={
  pine:['PINE LODGE','TRAIL GEAR','FOREST CAFE','RANGER SUPPLY','LAKESIDE INN'],
  blackwood:['SAW & MILL','RAILWAY CAFE','THE FOUNDRY','BLACKWOOD BAKES','TIMBER & CO.'],
  dead:['QUARRY MOTORS','MINERS CAFE','MOTEL 24','AUTO PARTS','FUEL & OIL'],
  redstone:['RED MESA','CANYON GRILL','RANCH SUPPLY','SUNDOWN','RIDGE MOTORS'],
  silver:['CROWN HOTEL','GALLERY','BOUTIQUE','HILL CLUB','SILVER CAFE']
 }
 const styles={pine:['chalet','chalet','inn'],blackwood:['depot','inn','shop'],dead:['depot','cantina'],redstone:['cantina','villa'],silver:['inn','villa','arcade'],harbor:['shop','inn','arcade','arcade']}
 const picking=local[key]||['CINEMA','BEAN & BREW','FRESH FRUIT','CYCLE SHOP','LANTERN INN','NORTH BAKES','MOTOR CLUB','COFFEE','STREET FOOD']
 const clothing=[0xe0452c,0x168599,0xe5a51d,0x775bc5,0x1d4f63,0xbd3961,0xe1dabc]
 const patch=(x,z,r)=>plots.some(q=>abs(q[0]-x)<r+q[2]&&abs(q[1]-z)<r+q[2])
 function people(x,z,a,length=6,offset=0){
  if(offset){x+=sin(a)*(length+offset);z+=cos(a)*(length+offset);length=2}
  walks.push({x,z,a,length,phase:rand()*6.28,rate:(1.12+rand()*.8)/length,shirt:one(clothing),skin:one([0xbb7853,0x85462d,0xe6a878,0x9c5e3a])})
 }
 for(const {x,z,name,type,a:front,y,radius,entry} of sites){
  yield
  plots.push([x,z,radius],[(x+entry.x)*.5,(z+entry.z)*.5,15])
  const f=area.accent
  const ax=sin(front),az=cos(front)
  if(!['falls','dam','wind','mine'].includes(type)){
   box(0x858580,x,y-.58,z,40,1.4,39)
   for(const side of [-1,1])for(let k=0;k<4;k++){
    const X=x+ax*(22+k*2)+az*side*5,Z=z+az*(22+k*2)-ax*side*5
    if(nearest(X,Z).gap>2)put('agave',white,X,ground(X,Z),Z,.9,.91,.9,front)
   }
  }
  const base=(w,h,d,col=f)=>{box(col,x,y+h/2-3,z,w,h+6,d);solid(x,z,w/2,d/2)}
  // Public buildings: the same storeys on a stone footing.
  const civic=(w,h,d,look,col=f)=>{const n=Math.round(h/3.3);box(0x8d877b,x,y-1.5,z,w+.4,3.1,d+.4);stack(put,{look,tone:col,x,z,y,w,d,floors:n,high:h/n,roof:false});solid(x,z,w/2,d/2)}
  const cylinder=(u,v,h,r,col)=>put('pole',col,x+u,y+h*.5-1,z+v,r,h+2,r)
  if(['tower','radio','wind'].includes(type)){
   const wind=type==='wind'
   for(const offset of wind?[-43,0,43]:[0]){
    const h=wind?45:type==='radio'?62:29
    const Y=ground(x+offset,z)
    put('pole',cream,x+offset,Y+h/2-1,z,wind?2.5:4,h+2,wind?2.5:4)
    solid(x+offset,z,2,2,true)
    if(wind){
     const hub=new T.Group();scene.add(hub);hub.position.set(x+offset,Y+h,z+2)
     for(let k=0;k<3;k++){
      const leaf=new T.Mesh(new T.ConeGeometry(1.18,31,5),new T.MeshLambertMaterial({color:0xf5efdc}))
      leaf.rotation.z=k*PI*2/3;leaf.translateY(14);hub.add(leaf)
     }
     moving.push(t=>hub.rotation.z=t*.72+offset)
    }else if(type==='radio'){
     for(let k=0;k<7;k++)box(red,x,y+6+k*8,z,3.2,3,3.2)
     glow(red,x,y+h,z,2,1,2)
    }else{
     box(0x5a311b,x,y+27,z,13,1,13);box(metal,x,y+30,z,10,5,10)
     put('pine',red,x,y+35,z,17,7,17)
    }
   }
  }else if(type==='ranch'){
   put('depot',white,x,y,z,2,1.6,1.7)
   for(const side of [-1,1]){
    for(let j=-9;j<10;j++){
     const u=x+j*2.1,v=z+side*17
     put('fence',white,u,ground(u,v)-.2,v,1,.77,1)
    }
    cylinder(15*side,0,12,5,0x9c978a)
    put('pine',red,x+side*15,y+13,z,5.7,3,5.7)
   }
   solid(x,z,17,8)
  }else if(type==='villa'||type==='inn'){
   for(const s of [-1,1]){
    const X=x+s*8
    put(type,white,X,ground(X,z),z,1.32,1.24,1.33)
    solid(X,z,7.3,6)
   }
  }else if(type==='truck'){
   put('depot',white,x,y,z,2.4,1.5,1.1)
   for(const u of [-12,0,12]){
    box(0x354553,x+u,y+.7,z+14,3,1,10)
    box(cream,x+u,y+2.75,z+12,3,3.6,7)
    box(red,x+u,y+2,z+17.6,3,3,3)
    box(0x132733,x+u,y+2.72,z+19.12,2.76,1,.09)
    for(const d of [-1,1])for(const n of [10,17])put('rock',0x171a23,x+u+1.41*d,y+.63,z+n,.67,1.51,1.51)
   }
   solid(x,z+7,14,13)
  }else if(type==='dome'){
   civic(24,12,20,'heritage',cream)
   box(metal,x,y+11.87,z,25,.73,21)
   put('dome',0xe5f0fc,x,y+12,z,22,22,22)
   box(metal,x,y+19,z,2,7,14)
  }else if(type==='port'){
   for(let i=0;i<9;i++){
    const X=x+(i%3-1)*12,Z=z+(i%3-1)*3
    const H=y+1.6+3.2*Math.floor(i/3)
    box(one([0x1d5889,red,0xc78432]),X,H,Z,11,3.2,4)
    for(const side of [-1,1]){
     box(metal,X,H+1.5,Z+side*2,11,.15,.12)
     for(let k=-5;k<=5;k++)box(0x454953,X+k,H,Z+side*2,.076,2.9,.11)
    }
   }
   box(0xe68d29,x,y+16,z,2.2,38,2.2);box(0xe68d29,x,y+32,z,8,3,68)
   beam(metal,x,y+40,z,x,y+33,z-32,.44);beam(metal,x,y+40,z,x,y+33,z+32,.44)
   solid(x,z,18,11)
  }else if(type==='falls'||type==='dam'){
   const stream=type==='falls',h=stream?31:18
   const falls=new T.Group()
   scene.add(falls);falls.position.set(x,y,z);falls.rotation.y=front
   if(stream){
    for(let j=0;j<42;j++){
     const u=(j%2?1:-1)*(11+j%6+2*sin(j)),v=cos(j)*4-1.5
     const X=x+az*u+ax*v,Z=z-ax*u+az*v
     const H=(j%6)*5.7
     put('rock',one([0x38434a,0x434543,0x393633,0x56595c]),X,y+H,Z,10,13,11,front,j*.31)
     if(j%3===0)put('agave',white,X+ax*4,y+H+3,Z+az*4,3,4,3,j)
     if(j%4===0)put('shrub',0x9fc27a,X,y+H+5,Z,9,4,7,j)
    }
   }
   box(stream?0x40494c:0x797876,x,y+h/2-1,z,stream?22:44,h+2,14,front)
   solid(x,z,19,19)
   if(!stream)box(metal,x,y+h+1,z,45,1.25,16,front)
   for(let m=-2;m<=2;m++){
    const u=m*(stream?3.2:8),X=x+az*u+ax*7.4,Z=z-ax*u+az*7.4
    box(0x7fcddd,X,y+h*.46,Z,stream?3.3:6,h+3,1.2,front)
    for(let i=0;i<4;i++){
     const off=i*.84-1.21
     box(i%2?0xb3d8e2:0x88c1ce,X+az*off+ax*1.41,y+h*.45,Z-ax*off+az*1.41,.35+i*.074,h+2,.33,front,0,-.093)
    }
    for(let j=0;j<6;j++){
     const foam=new T.Mesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:0xe3ffff,transparent:true,opacity:.63}))
     falls.add(foam);foam.scale.set(.58,2.46,.57)
     moving.push(t=>{
      const fall=((t*.52+j/6+.14*m+1)%1)**1.45
      foam.position.set(u+sin(m+j+t),h*(1-fall),8+fall*2.7)
     })
    }
    put('rock',0x46939b,X+ax*5,y,Z+az*5,12,1.7,14,front)
    for(let j=-2;j<=2;j++){
     const d=10.6+sin(j*1.7+m),off=u+j*.74
     put('crown',j%2?0xdef7f5:0xb9e8ec,x+ax*d+az*off,y+.7+cos(j)*.3,z+az*d-ax*off,2.73,2.35,2.1,j)
     if(stream&&Math.abs(m)===2)put('rock',0x485459,x+ax*(d+3)+az*off,y+.23,z+az*(d+3)-ax*off,4,3.6,4,j)
    }
   }
  }else if(type==='plant'||type==='mine'||type==='mill'){
   base(33,10,24,arid?0x90502a:0x536772)
   for(const u of [-10,0,10]){
    cylinder(u,0,29+u*.7,5,red)
    box(0x192e32,x+u,y+4,z+12.1,8,8,.25)
   }
   for(const s of [-1,1])for(let j=-3;j<=3;j++){
    box(0x283439,x+j*4,y+6.25,z+s*12.05,3.44,2.42,.12)
    box(0x42616b,x+s*16.54,y+6.25,z+j*3.4,.12,2.42,2.91)
   }
   box(metal,x,y+10,z,34,.72,25)
   if(type==='mine'){
    for(let i=0;i<10;i++)put('rock',0x8f5f38,x+sin(i)*17,y,z+cos(i)*17,8,9,7)
    for(const s of [-1,1])for(const t of [-1,1]){
     beam(metal,x+10*s,y,z+9*t,x+5*s,y+29,z+4*t,1.24)
     beam(cream,x+8*s,y+12,z+7*t,x-5*s,y+27,z+4*t,.51)
    }
    box(metal,x,y+29,z,14,1.37,12)
    beam(0xdb781b,x,y+33,z,x+az*23,y+15,z-ax*23,2.14)
    beam(metal,x,y+34,z,x+az*23,y+16,z-ax*23,.81)
   }
  }else if(['camp','market','fuel','bus','square'].includes(type)){
   for(let j=-1;j<=1;j++)put(type==='bus'?'shelter':'stall',white,x+az*j*7,y,z-ax*j*7,1.6,1.6,1.6,front)
   for(let j=0;j<7;j++){
    const row=6+j*1.77
    people(x+row*ax,z+row*az,front+PI/2,5+j,type==='square'&&j>=2&&j<5?5:0)
   }
   if(type==='square'){
    put('pole',cream,x+ax*11,y+.39,z+az*11,7,.65,7)
    put('pole',0x45959e,x+ax*11,y+.76,z+az*11,6,.18,6)
    put('pole',metal,x+ax*11,y+3.4,z+az*11,.98,6.15,.98)
    put('dome',0xe5a92d,x+ax*11,y+6.8,z+az*11,2,2,2)
    solid(x+ax*11,z+az*11,3.6,3.6,true)
    for(const u of [-11,11])for(let j=0;j<3;j++)put('bench',white,x+ax*10+az*u,y+.15,z+az*10-ax*u+4*j,1,1,1,front)
   }
   if(type==='fuel')box(red,x,y+6,z,24,.9,9)
  }else{
   if(type==='college'){
    for(const side of [-1,1]){
     for(let j=-4;j<5;j++)put('pole',cream,x+j*3,y+5,z+side*10.5,.97,11,.97)
     box(cream,x,y+11.36,z+side*10.5,31,1.37,4)
    }
    put('pole',metal,x,y+13,z,9,5,9)
    put('pine',0x356853,x,y+18,z,11,7,11)
   }
   civic(28,11,19,['police','hospital','station'].includes(type)?'ribbon':'heritage',['police','hospital'].includes(type)?0xf2f2ec:f)
   box(f,x,y+11,z,30,1.1,21)
   if(type==='hospital')for(const [w,h] of [[6,2],[2,6]])glow(0xef2020,x,y+14,z+9.6,w,h,.6)
   if(type==='station')for(let i=0;i<8;i++)box(metal,x-15+i*4,y+.05,z+17,2,.18,9)
  }
  const signX=x+ax*(radius-2)+az*10,signZ=z+az*(radius-2)-ax*10
  if(type!=='falls'&&type!=='dam'&&type!=='wind'&&type!=='mine'){
   const size=hypot(x-entry.x,z-entry.z)
   for(let j=18;j<size-9;j+=1.5){
    const X=x+ax*j,Z=z+az*j
    box(0xbbb49e,X,ground(X,Z)-.165,Z,5.7,.5,1.55,front)
   }
  }
  // Raise the board until a driver on the road can see it over the ground between.
  const eye=entry.y+1.3,reach=hypot(signX-entry.x,signZ-entry.z)
  let rise=0
  for(let j=2;j<reach-.5;j+=.5){
   const t=j/reach,h=ground(entry.x+(signX-entry.x)*t,entry.z+(signZ-entry.z)*t)+.5
   rise=max(rise,eye+(h-eye)/t-y-1.42)
  }
  for(const u of [-4,4])box(metal,signX+az*u,y+.91+rise/2,signZ-ax*u,.18,4+rise,.18)
  sign(name.toUpperCase(),signX+ax*.14,y+2.2+rise,signZ+az*.14,front,10.5,1.55,'#153641')
 }
 // Ferry lane on the bay and boats on Pine Lake. Paths stay inside each basin.
 if(key==='harbor'||key==='pine'){
  const harbor=key==='harbor'
  for(let j=0;j<(harbor?3:2);j++){
   const vessel=new T.Group();scene.add(vessel)
   function hull(x,y,z,w,h,d,c){
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:c}))
    part.position.set(x,y,z);vessel.add(part)
   }
   hull(0,-.4,0,6,2.3,16,metal);hull(0,.84,0,6.2,.44,16,red)
   hull(0,2,-1,5,2.25,11,cream);hull(0,2.38,-1,5.14,.98,11.14,0x1b434c)
   hull(0,3.36,-1,5.6,.44,12,white);hull(0,4.6,-2,1.21,2.55,1.21,metal)
   const [x,z]=xy(harbor?[1100,834]:[782,784]),w=harbor?382:171,d=harbor?103:87
   moving.push(t=>{
    const a=j*2.39+t*.038
    vessel.position.set(x+w*cos(a),-.65+.22*sin(t*1.7+j),z+d*sin(a))
    vessel.rotation.set(.027*sin(t),Math.atan2(-w*sin(a),d*cos(a)),.033*cos(t),'YXZ')
   })
  }
 }
 // Place the town's high street signage on the public pavement.
 const [sx,sz]=xy(area.start),color=area.accent
 const labels={harbor:'HARBOUR  /  03',pine:'PINE RIDGE',silver:'HILL CLUB',dead:'ROUTE  09',redstone:'RED MESA',blackwood:'TIMBER CO.'}
 for(const r of roads){
  if(r.name!=='Main Street'&&r.name!=='Hill Street')continue
  const w=r.width+.8
  for(let x=sx-42;x>sx-347;x-=61){
   if(nearest(x,sz).edge?.name!==r.name||junctions.some(n=>hypot(n.x-x,n.z-sz)<15))continue
   const y=level(sz,x)
   for(const s of [-1,1]){
    const z=sz+w*s,h=level(z,x)
    if(nearest(x,z).gap<.5||shore(x,z)<1)continue
    put('pole',metal,x,h+3.26,z,.14,6.72,.14)
    put('pole',metal,x,h+.43,z,.37,.94,.37)
    solid(x,z,.15,.15,true)
    box(color,x,h+4.18,z+.611*s,.073,2.42,1.14)
    box(cream,x,h+3.12,z+.611*s,.08,.15,1.15)
    box(cream,x,h+4.54,z+.61*s,.08,.62,.62,0,0,.785)
    glow(0xffde87,x,h+6.62,z,.42,.69,.42);light(x,z-2.6*s,16)
   }
   if(key==='harbor'||key==='silver')continue
   // Festoon wires between poles in the market districts.
   for(let j=0;j<19;j++){
    const a=j/19,b=(j+1)/19
    const Y=t=>level(sz+w*(2*t-1),x)+6.25-.83*sin(PI*t)
    beam(metal,x,Y(a),sz+w*(2*a-1),x,Y(b),sz+w*(2*b-1),.038)
    if(key==='pine')glow(cream,x,Y(a)-.12,sz+w*(2*a-1),.18,.24,.18)
    else put('pine',[cream,red,color,0xffae2b][j%4],x,Y(a)-.29,sz+w*(2*a-1),.59,.81,.59,0,PI)
   }
  }
 }
 // Plant on both sides of the road in its local tangent frame.
 for(const r of roads){
  const main=r.name==='Main Street'||r.name==='Hill Street'
  for(let s=14;s<r.length-10;s+=18){
   if(s%90===14)yield
   const {x,z,a}=pointAt(r,s)
   if(bore(x,z,20))continue
   if(shore(x,z)<9)continue
   if(junctions.some(n=>hypot(x-n.x,z-n.z)<15))continue
   const urban=abs(x)<(key==='harbor'?870:570)&&abs(z)<(key==='harbor'?386:318)
   for(const side of [-1,1]){
    const c=cos(a)*side,b=-sin(a)*side,facing=a-side*PI/2
    const pos=d=>[x+c*(r.width+d),z+b*(r.width+d)]
    const [X,Z]=pos(12),[u,v]=pos(2.3)
    if(nearest(u,v).gap<1||nearest(X,Z).gap<9||shore(X,Z)<11||patch(X,Z,6.6))continue
    if(!urban&&(rand()>.085||abs(level(Z+4,X)-level(Z-4,X))>1||r.name===area.run))continue
    const facade=one(styles[key])
    const H=ground(X,Z)
    plots.push([X,Z,7]);solid(X,Z,6,6)
    const block=key==='harbor'&&urban||key==='silver'&&hypot(x,z)<205
    const count=block?2+Math.floor(rand()*7):0
    const col=one([0xca683f,0xe0ae77,0xad4936,0x1c6e75,0x41546c,0xecdab1])
    box(0x564f43,X,H-2.26,Z,11,4.6,9,facing)
    put(facade,white,X,H,Z,1,1,1,facing)
    if(count){
     const h=count*3.18
     stack(put,{look:looks[abs(Math.floor(X*7+Z*3))%4],tone:col,x:X,z:Z,y:H+6,w:12,d:10,floors:count,a:facing})
    }
    const [fx,fz]=pos(6.81)
    sign(main&&side===1&&abs(x-sx+23)<10?labels[key]:one(picking),fx-c*.9,H+(facade==='depot'?5.27:3.83),fz-b*.9,facing,7,.97,one(['#952c20','#163442','#116255','#542340']))
    if(main&&block&&rand()<.39){
     box(metal,fx-c*1.3,H+6.78,fz-b*1.3,1.23,3.1,.34,a)
     for(let j=0;j<4;j++)glow(0xff6424,fx-c*1.3,H+5.83+j*.61,fz-b*1.3,1.29,.14,.4,a)
    }
    const [tx,tz]=pos(4.1)
    if(arid&&rand()<.5)put('cactus',white,tx,level(tz,tx),tz,1,1,1,facing)
    else if(rand()<.48)tree(tx,tz,6+rand()*4,key==='pine'?'fir':key==='harbor'&&rand()<.45?'palm':'broad')
    else if(rand()<.5)lamp(tx,tz,facing)
    const [dx,dz]=pos(3.78),ex=dx+sin(a)*5,ez=dz+cos(a)*5
    const choice=rand()
    if(nearest(ex,ez).gap>2){
     if(choice<.155&&nearest(ex+sin(a)*2,ez+cos(a)*2).gap>2)park(ex,ez,a)
     else if(choice<.28){
      const h=level(ez,ex)
      put('pole',metal,ex,h+1.34,ez,.077,2.68,.077);solid(ex,ez,.7,.7,true)
      put('pine',one([red,0xe6a235,0x0f8385]),ex,h+2.86,ez,3.44,.86,3.44)
      put('pole',cream,ex,h+.93,ez,1.42,.12,1.42)
      for(const t of [-1,1])put('bench',white,ex+sin(a)*t,h+.08,ez+cos(a)*t,.63,.72,.65,a+(t>0?PI:0))
     }else put(choice<.37?'shelter':choice<.52?'stall':choice<.7?'bench':arid?'agave':'flowers',white,ex,level(ez,ex)+.075,ez,1,1,1,facing)
    }
    if(main||rand()<.56)people(u,v,a)
    if(rand()<.34)people(u+c*.68,v+b*.68,a,4)
   }
  }
 }
 // Street lamps on alternating sides of the town roads.
 for(const r of roads){
  yield
  for(let s=22,side=1;s<r.length-10;s+=34,side=-side){
   const {x,z,a}=pointAt(r,s),c=cos(a)*side,b=-sin(a)*side
   if(abs(x)>(key==='harbor'?870:570)||abs(z)>(key==='harbor'?386:318))continue
   const u=x+c*(r.width+1.1),v=z+b*(r.width+1.1)
   if(services.some(q=>hypot(q.entry.x-u,q.entry.z-v)<14))continue
   if(shore(u,v)<3||nearest(u,v).gap<.9||junctions.some(n=>hypot(n.x-x,n.z-z)<13))continue
   if(solidsAt(u,v).some(q=>hypot(q.x-u,q.z-v)<max(q.rx,q.rz)+1.2))continue
   lamp(u,v,a-side*PI/2)
  }
 }
 for(const n of junctions){
  yield
  for(const e of n.links){
   const q=e.a===n?1:-1,a=Math.atan2(q*e.dx,q*e.dz)
   if(e.width<7.5)continue
   // Clear of the wider road it meets.
   const cross=max(...n.links.map(o=>abs(o.dx*e.dx+o.dz*e.dz)<.6?o.width:0))
   if(!cross)continue
   const D=cross+2.6,wide=Math.floor((e.width-.7)/.94),U=-e.width/2,stop=D+2.3
   const X=n.x+q*(e.dx*stop+e.dz*U),Z=n.z+q*(e.dz*stop-e.dx*U),H=level(Z,X)
   box(0xf0e9d6,X,H+.034,Z,e.width-.9,.026,.42,a,level(Z-sin(a),X+cos(a))-H,H-level(Z+cos(a),X+sin(a)))
   for(let i=-wide;i<=wide;i++){
    const x=n.x+q*(e.dx*D+e.dz*i*.94),z=n.z+q*(e.dz*D-e.dx*i*.94)
    const y=level(z,x)
    box(0xf7e5bc,x,y+.038,z,.48,.026,2.18,a,level(z-sin(a),x+cos(a))-y,y-level(z+cos(a),x+sin(a)))
   }
  }
 }
 // Swept rails through bridge spans. No collider extends into a junction.
 for(const r of roads)for(const e of r.segments){
  if(shore(e.a.x,e.a.z)>4||e.near)continue
  yield
  const a=Math.atan2(e.dx,e.dz)
  for(const s of [-1,1]){
   const x=e.a.x+s*e.dz*(r.width+.09),z=e.a.z-s*e.dx*(r.width+.09),y=level(z,x)
   if(nearest(x,z).gap<-.3||nearest(x+e.dx*e.d,z+e.dz*e.d).gap<-.3)continue
   box(metal,x,y+.45,z,.22,1.28,.24,a)
   const X=x+e.d*e.dx,Z=z+e.d*e.dz,H=level(Z,X)
   for(const h of [.44,1])beam(cream,x,y+h,z,X,H+h,Z,.19)
   beam(metal,x,y-.18,z,X,H-.18,Z,.48)
   box(metal,x,y*.5-1,z,.61,y+2,.61)
   for(let k=0;k<e.d;k+=.8)solid(x+k*e.dx,z+k*e.dz,.24,.24,true)
  }
  box(0x444a4e,(e.a.x+e.b.x)/2,(e.a.y+e.b.y)/2-2.3,(e.a.z+e.b.z)/2,2*r.width,1.25,e.d+.1,a,0,-Math.atan2(e.b.y-e.a.y,e.d))
 }
 // Street furniture and parked cars can be placed after a footpath. Shorten or
 // shift a blocked walk. Drop it only when there is no room.
 function open({x,z,a,length}){
  for(let s=-length;s<=length;s+=.4){
   const u=x+sin(a)*s,v=z+cos(a)*s
   if(solidsAt(u,v).some(b=>b.round?b.rx>.25&&hypot(b.x-u,b.z-v)<b.rx+.2:abs(b.x-u)<b.rx+.25&&abs(b.z-v)<b.rz+.25))return false
  }
  return true
 }
 const update=crowd(scene,walks.flatMap(w=>{
  for(const [part,shift] of [[1,0],[.5,.5],[.5,-.5],[.25,0],[.25,.75],[.25,-.75]]){
   const q={...w,x:w.x+sin(w.a)*w.length*shift,z:w.z+cos(w.a)*w.length*shift,length:w.length*part,rate:w.rate/part}
   if((part===1||nearest(q.x,q.z).gap>.3)&&open(q))return [q]
  }
  return []
 }))
 let time=0
 return {occupied:patch,update(p,dt,wet){time+=dt;update(p,time,wet);for(const fn of moving)fn(time)}}
}
