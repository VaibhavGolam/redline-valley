import * as T from 'three'
import {angle,at,height,junction,selected,passAt} from './track.mjs'

// A small roadside market around the shared NH 166G / SH 114 node. The
// eastbound road to Kolhapur is outside the stage and closed at the junction.
export function buildJunction(scene,batch,box){
 const root=new T.Group()
 const [x,z]=at(junction)
 root.position.set(x,height(junction),z)
 const north=Math.cos(angle(junction))>0
 root.rotation.y=angle(junction)+(north?0:Math.PI)
 scene.add(root)
 const solid=[],windows=[]
 const put=(x,y,z,w,h,d,c,yaw=0,roll=0,pitch=0)=>solid.push([x,y,z,w,h,d,yaw,c,roll,pitch])
 const metal=0x373d40,white=0xf9edd5,black=0x1a2930,clay=0xab442b
 function board(x,y,z,w,h,a,b,angle,bg='#075343'){
  const sheet=document.createElement('canvas');sheet.width=1024;sheet.height=256
  const c=sheet.getContext('2d')
  c.fillStyle=bg;c.fillRect(0,0,1024,256)
  c.strokeStyle=c.fillStyle='#fff7e6';c.lineWidth=7;c.strokeRect(8,8,1008,240)
  c.textAlign='center';c.font='bold 109px "Nirmala UI",Mangal,sans-serif';c.fillText(a,512,119,956)
  c.font='bold 73px Arial';c.fillText(b,512,213,955)
  const tex=new T.CanvasTexture(sheet);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map:tex,emissiveMap:tex,emissive:0x767676}))
  m.position.set(x,y,z);m.rotation.y=angle;root.add(m)
 }
 // East branch and a marked pedestrian crossing on each side of the node.
 put(-26,-.54,0,44,1,13,0x48494c, -.30)
 for(const side of [-1,1]){
  put(side*16,-1.98,0,20,3.55,90,0x877766)
  for(let i=-5;i<=5;i++)put(i*.76,.035,side*8,.41,.01,2.6,white)
  put(side*5.6,3.06,0,.22,6.22,.22,metal)
  put(side*5.6,.4,0,.44,.8,.44,0xc7ba9d)
 }
 put(0,6.07,0,11.44,.3,.32,metal)
 const next=selected.linked?passAt(junction):null
 for(const side of [-1,1]){
  const front=side===(north?-1:1)
  const destination=next&&front?next.name:side<0?'Bhuibawada Ghat':'Karul Ghat'
  board(0,5.81,side*.22,9.65,2.14,'गगनबावडा','GAGANBAWADA    •    '+destination.toUpperCase()+'  ↑',side<0?Math.PI:0)
 }
 // Route markers sit behind the continuous crash rail on the third arm.
 for(let i=-5;i<=5;i++){
  put(-6.5,.52,i*.91,.75,1,.86,i%2?white:0xc63024)
  put(-6.5,1.05,i*.91,.16,.13,.25,0xffb731)
 }
 board(-9,2.75,-.5,6.25,1.6,'कोल्हापूर','KOLHAPUR   •   ROAD CLOSED',Math.PI/2,'#90311f')
 for(const side of [-1,1])put(-9,1.4,side*2.43-.5,.13,2.8,.13,metal)
 const signs=[
  ['कोल्हापुरी मिसळ','MISAL & TEA','#a63821'],['सह्याद्री किराणा','GENERAL STORE','#13487a'],
  ['गगनबावडा बाजार','LOCAL MARKET','#246552'],['कोकण मेवा','CASHEWS & SPICES','#8a4325'],
  ['दूध डेअरी','MILK & LASSI','#235d79'],['घाटमाथा हॉटेल','FAMILY RESTAURANT','#8a3026']
 ]
 for(const side of [-1,1])for(let j=0;j<6;j++){
  const z=[-35,-26,-17,17,26,35][j],x=side*14
  const [title,sub,tint]=signs[side>0?j:5-j]
  const wall=[0xe8c282,0x88b8a7,0xcca689,0xd6b3a0][(j+side+1)%4]
  const h=j%3===0?6:3.5
  put(x,h/2-1,z,8,h+2,8.6,wall)
  for(const r of [-1,1])put(x,h+.82,z+r*2.2,9.6,.22,5,clay,0,0,r*.36)
  put(x-side*4.1,1.22,z,.18,2.6,6.85,black)
  if(h>4)for(let k=-1;k<=1;k++)windows.push([x-side*4.12,4.55,z+2.35*k,.2,1.65,1.43,0,0xf0c897])
  const yaw=side>0?-Math.PI/2:Math.PI/2
  board(x-side*4.23,3.03,z,6.32,1.37,title,sub,yaw,tint)
  for(let k=-5;k<=5;k++)put(x-side*5.25,2.16,z+k*.7,2.66,.15,.703,k%2?clay:white,0,side*.16)
  put(x-side*5.31,.48,z,1.17,.99,5.8,0x64432c)
  for(let k=-3;k<=3;k++)put(x-side*5.31,1.14,z+k*.7,.92,.36,.65,[0xedab3a,0xb73527,0x799243][(k+3)%3])
 }
 // Waiting shelter opposite the side road.
 put(10,1.43,0,.26,3.1,7,0xadb895)
 put(8.6,3.1,0,3.65,.26,7.6,0x1b6468)
 put(9,.49,0,1,.25,5.8,0x694434)
 for(const z of [-3,3])put(7.3,1.45,z,.13,3.25,.13,metal)
 board(7.05,3.08,0,4.56,1.05,'बस थांबा','BUS STOP',-Math.PI/2,'#175986')
 batch(root,box,solid)
 batch(root,box,windows)
 const glass=root.children.at(-1)
 glass.material=glass.material.clone()
 return (p,night)=>{
  root.visible=Math.hypot(p.x-x,p.z-z)<Math.min(530,80+2.8/scene.fog.density)
  if(root.visible)glass.material.emissive.setRGB(night*.56,night*.31,night*.1)
 }
}
