import * as T from 'three'
import {canvas,texture} from './world.mjs'

export function windscreen(cab){
 // Use small static textures for the wipers and droplets. Only transforms change.
 const pane=new T.Group()
 pane.position.set(0,1.235,.741);pane.rotation.x=-.806;cab.add(pane)
 const bead=canvas(42,52),grad=bead.createRadialGradient(17,14,1,22,26,21)
 grad.addColorStop(0,'#ffffff9c');grad.addColorStop(.24,'#b5e3fa2c');grad.addColorStop(.72,'#193c563c');grad.addColorStop(.92,'#17344e90');grad.addColorStop(1,'#d6edfca0')
 bead.fillStyle=grad;bead.beginPath();bead.ellipse(21,26,19,23,0,0,Math.PI*2);bead.fill()
 bead.fillStyle='#ffffffbc';bead.beginPath();bead.ellipse(14,12,6,2,-.55,0,Math.PI*2);bead.fill()
 const glass=ctx=>new T.MeshBasicMaterial({map:texture(ctx),transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false})
 const layer=new T.InstancedMesh(new T.PlaneGeometry(),glass(bead),2300)
 layer.instanceMatrix.setUsage(T.DynamicDrawUsage);layer.frustumCulled=false;layer.renderOrder=5;pane.add(layer)
 const m=new T.Matrix4(),sx=1.61/1200,sy=.84/620
 const blade=canvas(550,48)
 blade.translate(14,24);blade.lineCap='round'
 function stroke(x,y,X,Y,c,w){blade.strokeStyle=c;blade.lineWidth=w;blade.beginPath();blade.moveTo(x,y);blade.lineTo(X,Y);blade.stroke()}
 stroke(0,0,285,9,'#141f27',13);stroke(48,0,522,0,'#10181a',11)
 stroke(48,-4,522,-4,'#50606a',2);stroke(216,2,334,2,'#27343c',16)
 const rubber=glass(blade)
 const wipers=[105,624].map(x=>{
  const w=new T.Mesh(new T.PlaneGeometry(550*sx,48*sy).translate(261*sx,0,0),rubber)
  w.position.set((x-600)*sx,(310-605)*sy,-.002);w.renderOrder=6;pane.add(w);return w
 })
 let phase=0,last=0,prior=0
 const drops=[]
 function spawn(){
  const r=1.5+Math.random()**3*9.5
  drops.push({x:Math.random()*1200,y:Math.random()*620,r,life:2+Math.random()*9})
 }
 return (p,dt,amount,mode)=>{
  pane.visible=amount>0||drops.length>0||phase>0
  if(!pane.visible)return
  if(amount&&!prior)for(let j=0;j<amount*450;j++)spawn()
  prior=amount
  const speed=mode==='auto'?(amount>.65?1.19:amount?.61:0):mode==='fast'?1.48:mode==='slow'?.62:0
  if(speed||phase)phase+=dt*(speed||1.14)
  if(phase>=1)phase=speed?phase%1:0
  const angle=.056+1.631*(.5-.5*Math.cos(phase*Math.PI*2))
  const low=Math.min(angle,last)-.024,high=Math.max(angle,last)+.024
  let count=0
  for(let j=0;j<dt*amount*(575+Math.abs(p.v)*7)&&drops.length<2300;j++)spawn()
  for(let j=drops.length-1;j>=0;j--){
   const b=drops[j];b.life-=dt;b.y+=dt*(b.r*b.r*.56-Math.abs(p.v)*.35);b.x+=dt*(b.r*.69+p.yaw*27)
   let clear=false
   for(const pivot of [105,624]){
    const x=b.x-pivot,y=605-b.y,a=Math.atan2(y,x),r=Math.hypot(x,y)
    if(a>=low&&a<=high&&r<529&&r>45)clear=true
   }
   if(clear||b.life<0||b.y>630||b.y< -15){drops[j]=drops[drops.length-1];drops.pop();continue}
   m.makeScale(b.r*2*sx,b.r*2.27*sy,1)
   m.setPosition((b.x-600)*sx,(310-b.y)*sy,0)
   layer.setMatrixAt(count++,m)
  }
  layer.count=count;layer.instanceMatrix.clearUpdateRanges()
  if(count){layer.instanceMatrix.addUpdateRange(0,count*16);layer.instanceMatrix.needsUpdate=true}
  for(const w of wipers)w.rotation.z=angle
  last=angle
 }
}
