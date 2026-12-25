import * as T from 'three'
import {valleys} from './valleys.mjs'
import {angle,at,height,grade} from '../track.mjs'

export function location(s,lateral=0,h=0){
 const [x,z]=at(s),a=angle(s)
 return [x+lateral*Math.cos(a),height(s)+h,z-lateral*Math.sin(a)]
}
export function sign(text,accent){
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=96
 const c=canvas.getContext('2d')
 c.fillStyle='#0d1822';c.fillRect(0,0,512,96)
 c.fillStyle=accent;c.fillRect(0,88,512,8);c.fillRect(0,0,10,96);c.fillRect(502,0,10,96)
 c.textAlign='center';c.font='900 52px Arial';c.fillStyle='#fffcf3'
 c.fillText(text.toUpperCase(),256,63,460)
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 return new T.Mesh(new T.PlaneGeometry(6.4,1.2),new T.MeshBasicMaterial({map:tex}))
}
export function landmarks(scene,batch,box){
 const sites=[]
 function site(s,build){
  const group=new T.Group(),items=[]
  function block(s,u,y,w,h,l,color,tilt=0,pitch=0,offset=0){
   // Architectural details share the building's local axes, even on bends.
   const [x,Y,z]=location(s,u,y),a=angle(s)
   items.push([x+Math.sin(a)*offset,Y,z+Math.cos(a)*offset,w,h,l,a,color,tilt,pitch])
  }
  function board(d,u,y,title,color,dir=0){
   const panel=sign(title,color)
   panel.position.set(...location(d,u,y));panel.rotation.y=angle(d)+(dir===0?-Math.sign(u)*Math.PI/2:dir>0?Math.PI:0)
   group.add(panel)
  }
  build(block,board)
  batch(group,box,items);scene.add(group);group.visible=false;sites.push({s,group})
 }
 valleys.forEach(([name,crew,,town,hex,hide],i)=>{
  const base=i*3600,tint=Number('0x'+hex.slice(1)),ink=0x14212c
  const wall=[0x876243,0xcac4b7,0x7b8079,0x854637,0x48526a][i]
  const light=[0xffcb78,0xb5efff,0xffb777,0xfdb48d,0xbbaeff][i]
  site(base+640,(b,label)=>{
   for(const d of [-1,1]){
    b(base+640,d*5.7,2.7,.38,5.5,.38,ink)
    b(base+640,d*8.7,.72,4,3.8,6,0x325078)
    b(base+640,d*8.7,2.68,4.5,.22,6.4,0xe2e0cf)
    b(base+640,d*6.65,1.65,.1,.87,4.8,light)
    label(base+640-d*.26,0,5,'Police  /  '+name,'#37cdff',d)
   }
   b(base+640,0,5,11.7,1.3,.48,ink)
  })
  site(base+(i===4?2520:2770),(b,label)=>{
   for(let k=0;k<3;k++)b(base+(i===4?2520:2770),9.8,k*2.46,5,2.45,12,k%2?wall:ink)
   label(base+(i===4?2520:2770),7.25,3,hide,hex)
  })
  // Portal lights follow the grade instead of cutting through the uphill lanes.
  const centre=i===4?15840:base+3520
  site(centre,(b,label)=>{
   for(let k=-15;k<=15;k++){
    const s=centre+k*4,p=-Math.atan(grade(s))
    b(s,0,6.28,14,1,4.6,0x353944,0,p)
    for(const d of [-1,1]){
     b(s,d*6.3,2.1,1.27,7.5,4.6,ink,0,p)
     b(s,d*5.6,1.21,.15,.23,4.6,tint,0,p)
     if(k%2===0)b(s,d*3.5,5.71,.45,.2,2.9,light,0,p)
    }
   }
   for(const d of [-1,1])label(centre-63*d,0,5,i===4?'Dead Valley':valleys[i+(d>0?1:0)][0]+' Valley',hex,d)
  })
  if(i===1||i===4)site(base+920,b=>{
   for(let k=-9;k<=9;k++){
    const s=base+920+k*6
    for(const d of [-1,1]){
     b(s,d*5.65,4,.4,8,.4,ink)
     b(s,d*5.65,4,.32,10,.32,tint,0,k%2?.66:-.66)
    }
    b(s,0,8,11.7,.36,.5,ink)
   }
  })
 })
 site(16700,(b,label)=>{
  const steel=0x283342
  for(let k=-12;k<=12;k++)for(const side of [-1,1]){
   const s=16700+6*k,pitch=-Math.atan(grade(s))
   const add=(u,h,w,H,d,col,roll=0)=>b(s,side*u,h,w,H,d,col,roll,pitch)
   add(6.2,.32,.6,2,6.56,0xd3cabe)
   add(6,1.07,.37,.33,6.56,k%3?0xa72531:0xf0d5a4)
   add(6,2.5,.12,2.86,.16,steel)
   for(let j=0;j<7;j++)add(6,1.5+j*.38,.07,.046,6.67,steel)
   for(let j=0;j<9;j++){
    add(7+j,j*.46-.53,1.1,3,6.71,0x696b72)
    if(k%5)add(7.38+j,j*.46+1.19,.16,.46,5.78,(k+1)%3?0x962531:0x434f63)
   }
   add(15,5.5,.29,10,.22,steel)
   add(10.9,8.1,11,.22,7,0x657582,-side*.12)
   add(5.7,8.52,.19,.58,6.7,0x322838)
   add(10.7,7.47,9.8,.24,.28,steel,-side*.17)
   add(7.3,8.2,.22,.12,4.48,0xfff2c4)
  }
  for(const d of [-1,1]){
   const s=16700-d*105
   for(const side of [-1,1])b(s,side*5.7,3,.56,6,.56,steel)
   b(s,0,6,12.6,1.6,.4,steel)
   label(s-d*.27,0,6,'Crown Motor Park','#ca4848',d)
   for(let w=-1;w<=1;w+=2)for(let j=0;j<5;j++)for(let k=0;k<3;k++)
    b(s-d*.23,w*(3.7+j*.44),5.55+.45*k,.45,.46,.06,(k+j)%2?0x141620:0xfbf8e7)
  }
 })
 return p=>{for(const {s,group} of sites)group.visible=Math.abs(p.s-s)<640}
}

