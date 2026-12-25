import * as T from 'three'
import {towns,bays} from './streets.mjs'
import {valleys} from './valleys.mjs'
import {sign} from './sites.mjs'
import {model} from '../traffic.mjs'
import {collisionCost} from '../drive.mjs'
import {riverfront} from './riverfront.mjs'

const asphalt=0x363c44,stone=0xb4afa3,steel=0x223341,chalk=0xf1ead4
const accent=[0xb93623,0x1d6c8c,0xc78024,0xa23455,0x514589]
const names=['Pine Market','Sterling Plaza','Cinder Works','Ember Arcade','Crown Towers']
const wall=[0xf7d6a0,0xdbc8bc,0x91a5a3,0xe6c992,0xc6b6a6,0xe2ddd2]
function atlas(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'))
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}
// Different sets of windows, mullions and balconies per building style.
function facade(kind){
 const glass=kind===1,industry=kind===2
 const map=atlas(512,512,c=>{
  c.fillStyle=glass?'#274155':'#f4f1e6';c.fillRect(0,0,512,512)
  const rows=glass?12:industry?2:5,cols=glass?10:industry?9:6
  const H=512/rows,W=512/cols
  for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
   let x=k*W,y=j*H,lit=(k*7+j*13+j*k)%8===0
   const m=glass?2:industry?5:13,n=glass?3:industry?71:20
   c.fillStyle=lit?'#ffe0a5':glass?['#467187','#63879b','#365b72'][(j*11+k*k)%3]:'#263b48'
   c.fillRect(x+m,y+n,W-2*m,H-2*n)
   c.fillStyle='#0d162b55';c.fillRect(x+m,y+n,W-2*m,7)
   c.fillStyle='#a6c8d32c';c.fillRect(x+m,y+n,W/2-m,H-2*n)
   c.fillStyle=glass?'#a2b3b8':'#d9cfc2';c.fillRect(x+W/2,y+n,2,H-2*n)
   c.fillStyle='#152533';c.fillRect(x,y+H-n-2,W,4)
   if(kind===0){
    c.fillStyle='#788082';c.fillRect(x+4,y+H-30,W-8,3)
    for(let l=8;l<W-5;l+=8)c.fillRect(x+l,y+H-30,2,11)
    c.fillStyle='#fff5e2';c.fillRect(x,y+H-19,W,6)
   }
  }
 })
 return new T.MeshPhongMaterial({map,shininess:glass?35:4,specular:glass?0x4f636f:0x080807})
}
function streetscape(){
 const box=new T.BoxGeometry(),canopy=new T.IcosahedronGeometry(1,1),pole=new T.CylinderGeometry(.5,.5,1,8)
 const wallbox=new T.BoxGeometry(),face=[0,1,2].map(facade)
 const plain=new T.MeshLambertMaterial(),lit=new T.MeshBasicMaterial(),road=new T.MeshPhongMaterial({shininess:11})
 const grain=atlas(512,512,c=>{
  const noise=c.createImageData(512,512)
  let seed=32
  for(let k=0;k<noise.data.length;k+=4){
   seed=seed*16807%2147483647
   noise.data[k]=noise.data[k+1]=noise.data[k+2]=191+seed%65;noise.data[k+3]=255
  }
  c.putImageData(noise,0,0)
  c.fillStyle='#17141b20'
  for(const x of [76,128,384,436])c.fillRect(x-8,0,16,512)
 })
 road.map=grain
 const dummy=new T.Object3D(),tint=new T.Color()
 const batches=new Map()
 const make=(parent,g,m,x,y,z,w,h,d,c,a=0,tilt=0,pitch=0)=>{
  const key=parent.id+'/'+g.id+'/'+m.id+'/'+Math.floor(x/260)+'/'+Math.floor(z/260)
  if(!batches.has(key))batches.set(key,{parent,g,m,rows:[]})
  batches.get(key).rows.push([x,y,z,w,h,d,c,a,tilt,pitch])
 }
 function flush(){
  for(const {parent,g,m,rows} of batches.values()){
   const mesh=new T.InstancedMesh(g,m,rows.length)
   rows.forEach(([x,y,z,w,h,d,c,a,tilt,pitch],i)=>{
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(pitch,a,tilt,'YXZ');dummy.updateMatrix()
    mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,tint.setHex(c))
   })
   mesh.receiveShadow=true;mesh.castShadow=m!==lit&&m!==road
   mesh.computeBoundingSphere();parent.add(mesh)
  }
  batches.clear()
 }
 return {box,canopy,pole,wallbox,plain,lit,road,face,make,flush}
}
export function createTowns(scene){
 const kit=streetscape()
 const {box,canopy,pole,wallbox,plain,lit,road,face,make,flush}=kit
 const parked=[0xf5efd7,0x9f3e32,0x41698c,0x343e4d,0xc4b798].map(c=>model('car',c))
 const built=new Map()
 function build(t){
  const {i,w,h}=t,group=new T.Group(),roofs=[],traffic=[],spinner=[]
  group.position.set(t.x,t.y,t.z);scene.add(group)
  let seed=11271+i*137
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const b=(x,y,z,W,H,D,c,a=0,roll=0,pitch=0)=>make(group,box,plain,x,y,z,W,H,D,c,a,roll,pitch)
  const light=(x,y,z,W,H,D,c)=>make(group,box,lit,x,y,z,W,H,D,c)
  const deck=(x,z,W,D,y=0,c=asphalt)=>make(group,box,road,x,y-.13,z,W,.26,D,c)
  const tube=(x,y,z,W,H,D,c)=>make(group,pole,plain,x,y,z,W,H,D,c)
  const board=(x,y,z,text,color,dir=0,scale=1)=>{
   const panel=sign(text,color);panel.position.set(x,y,z);panel.rotation.y=dir;panel.scale.setScalar(scale);group.add(panel)
  }
  function tree(x,z,size=1){
   const s=(.78+random()*.6)*size
   tube(x,2.5*s,z,.46*s,6*s,.46*s,0x60402f)
   for(let k=0;k<3;k++){
    make(group,canopy,plain,x+(k-1)*1.6*s,(k===1?7.3:5.5)*s,z+Math.sin(k*4)*1.3*s,2.85*s,3.28*s,2.8*s,[0x385f31,0x577f35,0x749945][Math.floor(random()*3)],k)
   }
  }
  function lamp(x,z,axis){
   b(x,3.6,z,.14,7.3,.14,steel)
   const dx=axis===0?0:1.24,dz=axis===0?1.24:0
   b(x-dx,7.18,z-dz,.2+dx*2,.18,.2+dz*2,steel)
   light(x-1.8*dx,7.04,z-1.8*dz,.54+dx*.68,.1,.54+dz*.68,0xffebbc)
  }
  const car=(x,z,yaw,k=0)=>{
   const m=parked[k%parked.length].clone();m.position.set(x,.045,z);m.rotation.y=yaw
   m.children[1].visible=false;group.add(m);return m
  }
  // Terraces sit above a continuous river. Only the bridge spans are driveable over water.
  b(0,-1.92,(104-h-28)/2,2*w+62,3.46,h+28+104,0x73884b)
  b(0,-1.92,(196+h+28)/2,2*w+62,3.46,h+28-196,0x849957)
  const water=new T.Mesh(new T.PlaneGeometry(2*w+60,93,120,16),new T.MeshPhongMaterial({color:0x18798b,specular:0xb8e6f1,shininess:36,side:T.DoubleSide}))
  water.rotation.x=-Math.PI/2;water.position.set(0,-2.05,150);group.add(water)
  const surface=water.geometry.attributes.position
  for(let k=0;k<surface.count;k++)surface.setZ(k,random()*.36)
  water.geometry.computeVertexNormals()
  for(let k=0;k<130;k++)b((random()-.5)*2*w,-1.8,112+random()*76,2+random()*8,.035,.12,0x73b5b8)
  for(const side of [-1,1]){
   deck(side*(w+7),0,22,10,.006)
   for(let k=-1;k<=1;k+=2)b(side*(w+11),.018,k*4.36,19,.02,.12,chalk)
   for(let k=0;k<28;k++)tree(side*(w+19+random()*6),-h+random()*h*2)
  }
  for(const r of t.roads){
   const {x,z,vertical:v,bridge}=r
   const bar=(offset,cross,y,l,d,H,color)=>b(x+(v?cross:offset),y,z+(v?offset:cross),v?d:l,H,v?l:d,color)
   deck(x,z,v?14:86.01,v?86.01:14,0,bridge?0x4b5055:asphalt)
   for(let k=-36;k<=36;k+=9)bar(k,0,.017,4,.16,.027,0xffdc85)
   for(const d of [-1,1]){
    bar(0,6.3*d,.014,85,.14,.025,chalk)
    bar(d*39,0,.02,.3,12.64,.025,chalk)
    if(!bridge&&(x===0||z===0||z===-100||x===100))
     for(let k=-5;k<=5;k++)bar(d*41,k,.028,2.3,.48,.03,0xe9e5d9)
   }
   if(bridge){
    for(const d of [-1,1]){
     bar(0,d*6.93,.5,86,.42,1,steel)
     bar(0,d*6.93,1.07,86,.24,.19,chalk)
     for(const n of [-1,1]){
      bar(n*23,d*7.3,9,1.6,1.1,25,accent[i])
      bar(n*23,0,19,1.24,15.8,1.15,accent[i])
      for(let k=1;k<=4;k++)for(const end of [-1,1]){
       const span=k*4.6*end
       b(x+d*7.25,9.6,z+n*23+span*.5,.14,Math.hypot(span,17.1),.14,0xe7dccc,0,0,-Math.atan2(span,17.1))
      }
     }
     for(let k=-38;k<=38;k+=7)bar(k,d*6.89,1.25,.4,.43,.26,0xffce72)
    }
   }else if(!v&&z===0&&!bays.some(q=>q.x===x))lamp(x,z+7.65,0)
   else if(v&&Math.abs(z)%200===50)lamp(x+7.53,z,1)
  }
  for(const n of t.nodes){
   deck(n.x,n.z,14.02,14.02,.001)
   if(n.z===0&&n.x%200===0)for(const d of [-1,1]){
    const x=n.x+d*8.8,z=n.z-d*8.55
    b(x,2.75,z,.17,5.5,.17,steel)
    b(x,4.44,z,.66,1.69,.66,steel)
    for(let l=0;l<3;l++)light(x,4.97-.52*l,z,.705,.34,.7,[0x892e27,0x7f623a,0x4ce98e][l])
    b(x,3.13,z,2.6,.56,.17,0x006859)
   }
  }
  for(let x=-w+50;x<w;x+=100){
   for(let d of [-1,1])if(!t.roads.some(r=>r.bridge&&r.x===x+50*d)){
    b(x+50*d,.39,107.5,14,.85,.48,steel);b(x+50*d,.39,192.5,14,.85,.48,steel)
   }
   for(const z of [108,192]){
    b(x,.36,z,86,.78,.48,steel)
    b(x,1.02,z,86,.13,.21,stone)
   }
   if(x%300===50){
    const z=138+random()*27
    b(x,-1.54,z,13,1.52,4.3,0xece1c5);b(x,-.16,z,6,1.9,3.5,0x206273);b(x,.94,z,7,.32,4.4,0xd9764a)
    tube(x,3,z,.16,6,.16,steel)
   }
  }
  const theme=valleys[i][4]
  for(const site of bays){
   const {x,z,id,color,name}=site,d=Math.sign(z),tone=Number('0x'+color.slice(1))
   const yaw=d>0?Math.PI:0
   deck(x,d*12,16,20,.009,0x666c6c)
   deck(x,d*30,62,26,.012,0x585f64)
   deck(x,d*51,17,23,.015,0x38444c)
   // Parking aprons are free of props, with a painted box recessed into the building.
   for(const q of [-1,1]){
    b(x+q*6.6,.039,z,.25,.03,18,tone)
    b(x+q*8.42,3.78,z+d*1.5,.95,7.6,22,steel)
    b(x+q*8.28,3.8,d*40,.54,7.65,.55,tone)
    light(x+q*7.95,6.7,z,.14,.28,16,0xffedd8)
    b(x+q*17,2.43,d*14,.28,5,.28,steel)
    board(x+q*17,4.86,d*14,site.icon+'   '+name,color,q*Math.PI/2,1.16)
    for(let k=0;k<=4;k++)b(x+q*(11+4.8*k),.038,d*38,.12,.022,8.6,0xeee5c3)
    const v=car(x+q*25,d*39,yaw,id==='police'?3:i+2)
    if(id==='police'){
     for(const c of [-1,1]){
      const l=new T.Mesh(new T.BoxGeometry(.46,.13,.24),new T.MeshBasicMaterial({color:c>0?0x288aff:0xff3035}))
      l.position.set(c*.25,1.54,0);v.add(l)
     }
    }
   }
   b(x,.045,z+d*7,13.3,.04,.18,tone)
   b(x,4,d*62,18,8,.65,steel)
   b(x,3,d*61.5,13.7,6,.34,0x45535c)
   for(let l=0;l<11;l++)b(x,.5+l*.48,d*61.27,13.7,.052,.12,0x212830)
   for(let l=-1;l<=1;l++)b(x,6.64,d*(51+4*l),15.5,.15,.16,0xf9efdc)
   const roof=new T.Group();group.add(roof);roofs.push({roof,site})
   make(roof,box,plain,x,7.96,z,19,1.1,25,steel)
   make(roof,box,lit,x,7.4,d*38.34,19,.26,.2,tone)
   const fascia=sign(id==='garage'?(i===0?"Jake's Garage":valleys[i][0]+' Motors'):id==='club'?valleys[i][1]+' Racing':name,color)
   fascia.position.set(x,8.27,d*38.07);fascia.rotation.y=yaw;fascia.scale.setScalar(2.36);roof.add(fascia)
   for(const q of [-1,1]){
    const H=id==='police'?21:id==='hospital'?28:10
    make(group,wallbox,face[id==='hospital'?1:0],x+q*21,H/2,d*57,23,H,27,id==='police'?0x779fc1:id==='hospital'?0xdfeafa:0xd9c5ab)
    b(x+q*21,H+.18,d*57,24,.72,28,steel)
    b(x+q*21,4,d*43.2,23,.92,.68,tone)
    b(x+q*21,H+1.4,d*57,9,2.5,6,0x697378)
    tree(x+q*34,d*25)
   }
   // Fit out the back and sides of the bay without blocking the marked stall.
   board(x,4.96,d*60.98,id==='garage'?'SERVICE  /  01':id==='police'?'REPORTING DESK':name,color,yaw,1.24)
   for(let j=-4;j<=4;j++){
    b(x+j*1.38,.048,d*43.2,.68,.018,.31,tone,.43)
    b(x+j*1.38,.048,d*57,.68,.018,.31,tone,.43)
   }
   for(const q of [-1,1]){
    b(x+7.74*q,1.16,z,.12,.4,18,tone)
    b(x+7.74*q,1.64,z,.12,.1,18,chalk)
    b(x+q*7.15,.5,d*42,.38,1,.38,0xffb13f)
    light(x+q*7.15,.74,d*42,.4,.12,.4,0xffffff)
    if(id==='garage'){
     b(x+q*5.33,.84,d*60.25,3,1.68,1.5,0xb12b25)
     b(x+q*5.33,1.74,d*60.24,3.11,.14,1.56,steel)
     for(let j=0;j<5;j++)b(x+q*5.33,.34+j*.28,d*59.46,2.52,.058,.068,0xdadad2)
     for(let j=0;j<5;j++)tube(x+q*6.9,.18+j*.33,d*54.7,1.32,.31,1.32,0x14181e)
     for(let j=0;j<4;j++){
      b(x+q*7.15,2.3,d*(45+j*2.1),.6,4.6,.6,0x285279)
      light(x+q*6.82,3.55,d*(45+j*2.1),.06,.97,.22,0xeafaff)
     }
    }
    if(id==='police'){
     b(x+q*6.8,.79,d*59.8,2.2,1.56,3,0x15385d)
     for(const k of [-1,1])b(x+q*6.8+k,2.4,d*58.26,.075,1.88,.12,steel)
     b(x+q*6.8,2.65,d*58.26,2,.99,.1,0x528397)
     b(x+q*5.7,3,d*59.35,.26,6,.31,0xf4f4ea)
     b(x+q*9.9,2.2,d*14,4.5,4.4,4.5,0x385477)
     b(x+q*9.9,2.76,d*14,4.6,1.72,4.6,0x234255)
     b(x+q*9.9,4.35,d*14,5.1,.52,5.1,chalk)
     for(let j=0;j<6;j++)b(x+q*7.5,j*.85+.5,d*13.3,.22,.86,.25,j%2?0xc62b2e:chalk)
     light(x+q*9.9,4.76,d*14,1.7,.32,.62,q>0?0xff3a24:0x2f8dff)
    }
   }
   if(id==='police'){
    for(const q of [-1,1])b(x+q*9.8,10,d*52,2.55,20,17,0x345978)
    b(x,18,d*52,22,5,18,0x1f3959)
    board(x,18.3,d*42.8,'METRO POLICE',color,yaw,2.84)
    b(x,1.1,d*59.45,11.6,2,2.2,0x28486a);b(x,2.2,d*59.45,11.8,.18,2.5,stone)
    for(let j=-2;j<=2;j++)b(x+j*2,3,d*60.02,1.72,1.62,.42,0x29475b)
   }
   if(id==='hospital')for(const q of [0,1])light(x+21,24,d*43.24,q?6:1.8,q?1.8:6,.5,0xf12e42)
   if(id==='fuel')for(const q of [-1,1]){
    b(x+q*20,5,d*39,14,.72,7,0x3d9c6b)
    for(const k of [-1,1])b(x+q*20+4*k,2.5,d*41,1.6,5,1.65,chalk)
   }
  }
  function building(x,z,W,D,H,kind,c){
   make(group,wallbox,face[kind],x,H/2+.25,z,W,H,D,c)
   b(x,H+.48,z,W+1.2,.62,D+1.2,steel)
   b(x,H+1.5,z,W*.38,2.2,D*.37,0x788389)
   for(const d of [-1,1]){
    b(x,2.8,z+d*D*.5,W,.32,2.02,accent[i])
    b(x+d*W*.5,2.8,z,1.78,.36,D,accent[i])
    b(x,1.29,z+d*(D*.5+.16),3.66,2.57,.4,steel)
   }
   if(H>38){
    b(x,H-2,z,W+.5,.51,D+.5,accent[i])
    tube(x,H+6,z,.24,11,.24,steel)
    light(x,H+11.5,z,.51,.51,.51,0xff5541)
   }
  }
  const animate=riverfront(i,group,{b,light,tube,tree,board,building,theme})
  for(let x=-w+50;x<w;x+=100)for(let z=-h+50;z<h;z+=100){
   if(x===-50&&z===50)continue
   if(z===150||bays.some(q=>x===q.x&&z===Math.sign(q.z)*50))continue
   const field=z< -200&&i!==1||z>=350&&x>30
   const park=!field&&(random()<.14||z===-150&&x===-50)
   const industry=i===2||z>200&&x<0
   b(x,-.17,z,85,.59,85,park||field?0x82a349:stone)
   if(field){
    for(let k=0;k<21;k++)b(x,.38,z+4*k-40,82,.45,2.8,[0x83a343,0xacc25d,0xd8b75e][(k+i)%3])
    if(x%300===50){
     tube(x,16,z,1.65,32,1.65,0xeae7d8)
     const hub=new T.Group();hub.position.set(x,32,z+1.66);group.add(hub);spinner.push(hub)
     for(let k=0;k<3;k++){
      const a=k*2*Math.PI/3
      make(hub,box,plain,-7*Math.sin(a),7*Math.cos(a),0,1.1,15,.46,chalk,0,a)
     }
    }
   }else if(park){
    for(let n=0;n<16;n++)tree(x+random()*66-33,z+random()*66-33,1.38)
    b(x,.18,z,84,.1,3.3,stone);b(x,.18,z,3.3,.1,84,stone)
    tube(x,.33,z,19,.9,19,0xcbbfb2);tube(x,.85,z,17,.22,17,0x42aabb)
    tube(x,2,z,.86,3,.86,stone)
   }else if(industry){
    building(x,z,62,54,10+random()*6,2,0x96a4aa)
    for(let k=-1;k<=1;k++)tube(x+k*17,9,z-34,10,18,10,0xaabbba)
    for(let k=0;k<4;k++)b(x-21+k*14,1.68,z+34,12,3.1,5,k%2?0x275a7c:0xb3462c)
   }else{
    const high=i===1||Math.abs(x)<195&&Math.abs(z)<=160||i===4
    for(let a of [-1,1])for(let d of [-1,1]){
     const X=x+21*a,Z=z+21*d,H=high?20+Math.floor(random()*14)*4:9+Math.floor(random()*4)*2
     building(X,Z,25+random()*6,25+random()*7,H,high&&H>30?1:0,wall[Math.floor(random()*wall.length)])
    }
    if(Math.abs(z)===50)board(x-21,4.9,z-Math.sign(z)*37.6,names[i],theme,z>0?Math.PI:0,2.27)
    for(let k=-1;k<=1;k++)tree(x+k*15,z+39)
   }
  }
  flush()
  // Traffic circulates on independent neighbourhood blocks, with an open passing lane.
  const paths=[[-w,-200],[w-100,-200],[-200,-100],[0,-200],[200,-100]]
  for(const [k,[x,z]] of paths.entries()){
   if(!t.nodes.some(n=>n.x===x&&n.z===z))continue
   for(let j=0;j<2;j++)traffic.push({m:car(0,0,0,k+j),x,z,phase:45*k+200*j,v:7+k*.55})
  }
  return {group,roofs,spinner,traffic,water,animate}
 }
 return (p,dt,wet,night)=>{
  road.specular.setScalar(.04+.25*wet)
  for(const t of towns){
   const near=Math.abs(p.s-t.s)<t.w+1040
   if(near&&!built.has(t))built.set(t,build(t))
   const city=built.get(t)
   if(!city)continue
   city.group.visible=near
   if(!near)continue
   city.animate?.(dt)
   for(const hub of city.spinner)hub.rotation.z+=dt*.46
   city.water.position.y=-2.05+.074*Math.sin(p.time)
   for(const {site,roof} of city.roofs)roof.visible=Math.abs(p.x-t.x-site.x)>10||Math.abs(p.z-t.z-site.z)>16
   for(const f of city.traffic){
    if(p.urbanRace){f.m.visible=false;continue}
    f.m.visible=true
    const index=Math.floor(f.phase/100)%4,F=f.phase%100
    const X=f.x+[F,100,100-F,0][index],Z=f.z+[0,F,100,100-F][index]
    const a=Math.PI/2-index*Math.PI/2
    const dx=p.x-t.x-X,dz=p.z-t.z-Z,along=dx*Math.sin(a)+dz*Math.cos(a)
    const cross=dx*Math.cos(a)-dz*Math.sin(a)
    if(!p.inFilm&&!(along>-2&&along<14&&Math.abs(cross)<2.9))f.phase=(f.phase+dt*f.v)%400
    if(p.cityDrive&&!p.cooldown&&Math.abs(along)<3.9&&Math.abs(cross)<1.78&&Math.abs(p.v)>3){
     collisionCost(p,Math.min(17,Math.abs(p.v)*.65));p.cooldown=.72
    }
    f.m.position.set(X,.025,Z);f.m.rotation.y=a
    f.m.children[1].visible=night>.27
   }
  }
 }
}

