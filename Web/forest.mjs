import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import {angle,at,height,legs} from './track.mjs'
let seed=97413
const rand=()=>((seed=seed*16807%2147483647)/2147483647)
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')
}
function texture(ctx){
 const t=new T.CanvasTexture(ctx.canvas);t.colorSpace=T.SRGBColorSpace;return t
}
export function cascades(scene,terrain,ground,batch,crown,box){
 const basalt=new T.DodecahedronGeometry(1,1)
 const stone=basalt.attributes.position
 for(let i=0;i<stone.count;i++){
  const x=stone.getX(i),y=stone.getY(i),z=stone.getZ(i)
  const k=1+.12*Math.sin(x*8+y*7)*Math.cos(9*z)
  stone.setXYZ(i,x*k,Math.sign(y)*Math.pow(Math.abs(y),.64)*k,z*k)
 }
 basalt.computeVertexNormals()
 const flow=canvas(256,512)
 for(let i=0;i<6800;i++){
  const x=rand()*256,y=rand()*512,w=.4+rand()*2,h=5+rand()*74
  flow.fillStyle='rgba(232,246,255,'+(rand()*.61*Math.sin(x*Math.PI/256))+')'
  for(const t of [y,y-512])flow.fillRect(x,t,w,h)
 }
 const water=texture(flow);water.wrapS=water.wrapT=T.RepeatWrapping
 const cloud=canvas(128,128),g=cloud.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#ffffffcc');g.addColorStop(1,'#ffffff00');cloud.fillStyle=g;cloud.fillRect(0,0,128,128)
 const mist=texture(cloud),spray=new T.SpriteMaterial({map:mist,transparent:true,depthWrite:false})
 const stream=new T.MeshBasicMaterial({map:water,transparent:true,side:T.DoubleSide,depthWrite:false})
 const sites=[]
 for(const {length,pass,station} of legs){
 const targets=pass.key==='amboli'?[350,1950,3780,5410,7130,8880,10420,11960,13320,14010,14840]:
  Array.from({length:pass.falls},(_,i)=>length*(i+.67)/(pass.falls+.4))
 for(const desired of targets){
  let best=-Infinity,site
  for(let j=0;j<(desired===14010?20:320);j+=10)for(const sign of [-1,1]){
   const s=station(desired-j),a=angle(s),[x,z]=at(s),y=height(s)
   const dx=Math.cos(a)*sign,dz=-Math.sin(a)*sign
   const h=terrain(x+dx*40,z+dz*40)-y
   const score=h-.04*j-90*Math.abs(Math.sin(angle(s+10)-angle(s-10)))
   if(pass.key!=='amboli'){
    if(h<5||Math.abs(Math.sin(angle(s+15)-angle(s-15)))>.35)continue
    if([-15,15].some(v=>ground(x+dx*11+v*Math.sin(a),z+dz*11+v*Math.cos(a))[1]<9))continue
   }
   if(score>best&&ground(x+dx*18,z+dz*18)[1]>15){
    best=score;site={s,x,y,z,a,sign,h}
   }
  }
  if(!site)continue
  const {s,x,y,z,a,sign,h}=site
  const group=new T.Group();scene.add(group);group.position.set(x,y,z);group.rotation.y=a
  const stones=[],plants=[],jets=[],fog=[],steps=[],H=Math.min(33,Math.max(17,h*.81))
  // Three successive shelves. Both the cliff and the streams share their profile.
  const shelves=[[17,H],[12.7,H*.52],[9.1,H*.21],[5.94,.08]]
  const palette=[0x37393b,0x272e32,0x424548,0x30373b,0x46463e]
  for(let i=0;i<3;i++){
   const [top,high]=shelves[i],[foot,low]=shelves[i+1]
   for(let j=-9;j<=9;j++){
    const z=j*1.71,edge=Math.abs(j)/9
    for(let k=0;k<=4;k++){
     const t=k/4,depth=top+(foot-top)*t
     const y=(high+(low-high)*t)*(1-.75*edge**2)
     const side=Math.abs(z)>5,face=depth+2.8+rand()*(side?2:1)
     stones.push([sign*face,y,z,2.9+rand()*.7,(high-low)*.21+rand(),1.7+rand(),rand()*.5,palette[Math.floor(rand()*5)],sign*(rand()-.5)*.39])
     if((side||i===0&&k===0)&&rand()<.78){
      const size=2+rand()*4
      plants.push([sign*(face-2.9),y+1,z,size*1.25,size,1,1.57+(rand()-.5)*1.3,rand()<.55?0x95ba65:0x63904a])
     }
    }
   }
   for(let n=0;n<16;n++){
    const positions=[],uv=[],idx=[],u=(n-7.5)/7.5
    const split=Math.sign(u)*(.34+i*.14)
    const width=.62+rand()*.75
    for(let k=0;k<=24;k++){
     const t=k/24,fall=t*t,arc=(1-t)**2
     const depth=foot+(top-foot)*arc-.23-.19*Math.sin(Math.PI*t+n)
     const z=split+u*(2.1+i*1.16+t*1.16)+Math.sin(n*17+t*5)*.26
     for(const side of [-1,1]){
      positions.push(sign*depth,high+.13-(high-low+.23)*fall,z+side*width*(.32+t*.49))
      uv.push((side+1)*.5,t*(high-low)*.26+n*.31)
     }
     const b=k*2
     if(k)idx.push(b-2,b-1,b,b,b-1,b+1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx)
    jets.push(geo)
   }
   for(let n=0;n<39;n++){
    const z=(rand()-.5)*(7+i*2),r=.28+rand()*.8
    stones.push([sign*(foot+.63+rand()*.93),low+rand()*.52,z,r,r*.85,r*1.23,rand()*3,palette[n%5]])
   }
   for(let n=0;n<24;n++){
    const m=new T.Sprite(spray);group.add(m);fog.push({m,foot,low,z:(rand()-.5)*(5+i*2)})
   }
  }
  // Narrow stone viewing steps and steel rails along the bank.
  for(let n=0;n<19;n++){
   const y=n*.18,z=11-n*.33
   steps.push([sign*7.15,y-.18,z,1.6,.46,.37,0,0x777876])
   for(const side of [-1,1]){
    const x=sign*(7.15+side*.76)
    if(n%3===0)steps.push([x,y+.51,z,.052,1.04,.052,0,0xb4b8b6])
    steps.push([x,y+1,z,.064,.061,.409,0,0xc8caca,0,.5])
   }
  }
  batch(group,box,steps);batch(group,basalt,stones);batch(group,crown,plants)
  const streams=Array.from({length:8},(_,j)=>{
   const parts=jets.filter((_,i)=>Math.floor(Math.abs(i%16-7.5))===j)
   const m=new T.Mesh(mergeGeometries(parts),stream);group.add(m);return m
  })
  sites.push({group,fog,jets:streams,s,sign})
 }
 }
 let time=0
 return (p,wet,dt)=>{
  time+=dt;water.offset.y=-time*(1.38+wet*.52)
  const light=scene.fog.color
  stream.color.copy(light).multiplyScalar(1.65);stream.opacity=.63+wet*.34
  spray.opacity=.14+.19*wet;spray.color.copy(stream.color)
  for(const {group,fog,jets,s,sign} of sites){
   group.visible=Math.abs(p.s-s)<(wet>.8?160:690)
   if(!group.visible)continue
   jets.forEach((m,i)=>m.visible=i+.5<=4+wet*4)
   fog.forEach(({m,foot,low,z},i)=>{
    const t=(time*.69+i*.217)%1
    m.position.set(sign*(foot-.65*t),low+.21+1.7*t,z+Math.sin(i*73.7)*t)
    m.scale.setScalar((1.3+wet*2.4)*Math.sin(Math.PI*t))
   })
  }
 }
}
