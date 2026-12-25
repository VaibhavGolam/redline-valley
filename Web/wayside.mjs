import * as T from 'three'
import {angle,at,height,legs,passAt} from './track.mjs'

// Distances measured from the lower gate so both directions share one world.
const amboli=[
 [1160,'सह्याद्री चहा','चहा  •  पोहे  •  वडापाव',0x16605d],
 [4360,null],[5120,'कोकण कट्टा','कोकम सरबत  •  मिसळ पाव',0xa33222],
 [8190,'घाटमाथा','कांदा भजी  •  गरम चहा',0x20527a],
 [9630,null],[12680,'आंबोली नाश्ता','मका  •  भजी  •  चहा',0x91452f],
 [13954,'धबधबा चहा','आले चहा  •  वडापाव',0x137362],
 [13962,'माऊली उपाहारगृह','गरम भजी  •  पोहे',0xb43921],
 [14056,'कोकण मेवा','काजू  •  आंबा पोळी',0x245e77],
 [14470,null]
]
export const stops=legs.flatMap(({pass,length,dir,station})=>{
 if(pass.circuit)return []
 const sites=pass.key==='amboli'?amboli:[
  [.09*length,'कोकण कट्टा','सोलकढी  •  पोहे  •  वडापाव',0x17685f],
  [.26*length,null],[.42*length,pass.local+' चहा','कांदा भजी  •  गरम चहा',0xa33222],
  [.59*length,null],[.71*length,'सह्याद्री नाश्ता','मिसळ पाव  •  कोकम सरबत',0x20527a],
  [.87*length,null],[.963*length,'घाटमाथा','आले चहा  •  भजी',0x863a24]
 ]
 return sites.map(([at,title,sub,tint])=>{
  let d=station(at)
  // Keep the shop fronts and viewing decks off the apex of a tight bend.
  if(pass.key!=='amboli'){
   for(let i=0;i<=180;i+=8){
    const s=station(at+i)
    if(Math.abs(Math.sin(angle(s+12)-angle(s-12)))<.11){d=s;break}
   }
  }
  return [d,dir,title,sub,tint]
 })
})
export function wayside(scene,batch,box){
 const sites=[],ball=new T.SphereGeometry(1,10,7),rod=new T.CylinderGeometry(1,1,1,10)
 function sign(g,title,sub,x,y,z,w,h,color,turn=0){
  const c=document.createElement('canvas');c.width=1024;c.height=272
  const ctx=c.getContext('2d')
  ctx.fillStyle='#'+color.toString(16).padStart(6,'0');ctx.fillRect(0,0,1024,272)
  ctx.strokeStyle='#ffda81';ctx.lineWidth=9;ctx.strokeRect(10,10,1004,252)
  ctx.textAlign='center';ctx.font='bold 118px "Nirmala UI", Mangal, sans-serif'
  ctx.fillStyle='#fff8dd';ctx.fillText(title,512,130,941)
  ctx.font='bold 67px "Nirmala UI", Mangal, sans-serif';ctx.fillStyle='#ffe289';ctx.fillText(sub,512,228,940)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
  m.position.set(x,y,z);m.rotation.y=turn;g.add(m)
 }
 for(const [d,dir,title,sub,tint] of stops){
  const a=angle(d),[x,z]=at(d),y=height(d)
  const g=new T.Group(),people=new T.Group(),arm=new T.Group()
  g.position.set(x+dir*8.35*Math.cos(a),y,z-dir*8.35*Math.sin(a));g.rotation.y=a-dir*Math.PI/2
  scene.add(g);g.add(people);people.add(arm)
  sites.push({g,people,arm,x,z,title})
  const fixed=[],round=[],poles=[],clothes=[],heads=[]
  const put=(arr,x,y,z,w,h,l,c,r=0)=>arr.push([x,y,z,w,h,l,0,c,0,r])
  const block=(...args)=>put(fixed,...args)
  const steel=0x434a4f,ivory=0xf4ddaa
  block(0,-.2,0,7.65,.38,5.75,0x73665c)
  for(const i of [-1,1])block(i*2.9,-4,0,.54,8,4.8,0x514742)
  if(title){
   block(0,1.27,-1.59,5.92,2.63,.13,tint)
   block(0,1.28,-.34,5.5,2.55,.09,0x392621)
   for(const i of [-1,1]){
    block(2.91*i,1.3,-.08,.13,2.72,3.23,tint)
    put(poles,2.83*i,1.34,1.98,.057,2.72,.057,steel)
    sign(g,title,sub,3.01*i,2.03,.07,3.15,.97,tint,i*Math.PI/2)
   }
   block(0,2.69,.11,6.51,.17,4.33,0x783522,.079)
   for(let i=-14;i<=14;i++)block(i*.22,2.81,.11,.064,.058,4.34,0xb75839,.079)
   block(0,3.17,2.245,5.96,1.04,.17,steel)
   sign(g,title,sub,0,3.17,2.34,5.9,1.02,tint)
   for(let i=0;i<16;i++)block((i-7.5)*.403,2.41,2.29,.4,.24,.055,i%2?ivory:tint)
   block(0,.5,1.08,4.86,1,.83,tint)
   block(0,1.04,1.08,5.1,.093,.94,ivory)
   block(0,.39,1.52,4.72,.089,.036,ivory)
   for(let i=0;i<4;i++){
    put(poles,-1.92+i*.397,1.262,1.23,.146,.366,.146,i===3?0xafb6ad:0xc98228)
    put(poles,-1.92+i*.397,1.467,1.23,.156,.048,.156,steel)
   }
   for(let j=0;j<2;j++)for(let i=0;i<11;i++)block(-2.34+i*.202,2.14-.29*j,.31,.185,.26,.049,[0xec9e16,0xb22622,0x74a42e,0x295eb5][(i+j)%4])
   for(let j=0;j<8;j++)put(round,1+(j%4)*.23,1.17+Math.floor(j/4)*.163,1.31,.13,.106,.116,0xffb833)
   block(.25,1.28,.11,.52,.82,.4,ivory)
   put(round,.25,1.89,.11,.187,.241,.184,0xa96338)
   put(round,.25,2.03,.09,.194,.143,.20,0x231815)
   block(-1.44,.46,2.17,2.45,.115,.42,0x995637)
   for(const i of [-1,1])block(-1.44+i*.94,.21,2.17,.104,.44,.38,steel)
  }else{
   for(let i=-3;i<=3;i++)block(i*1.18,.58,-2.48,.075,1.18,.075,steel)
   for(let j=1;j<4;j++)block(0,j*.37,-2.48,7.19,.059,.059,ivory)
   sign(g,'निसर्ग दर्शन',passAt(d).local,-2.34,1.61,-2.43,2.73,.806,0x17534c)
   for(const side of [-1,1])block(-2.34+side*1.15,.83,-2.5,.06,1.7,.06,steel)
   for(let i=0;i<4;i++){
    const x=(i-1.5)*.58+.35,y=[1.46,1.62,1.54,1.37][i],z=[-.08,.05,.18,.01][i]
    const skin=[0xb57549,0x9e5831,0xca8c5e,0xcc895b][i],shirt=[0xee5932,0xfebc27,0x4288c1,0xa83765][i]
    for(const k of [-1,1]){
     put(clothes,x+k*.106,.376,z,.147,.758,.184,0x25364b)
     put(clothes,x+k*.106,.057,z+.042,.17,.109,.252,0xede7d6)
     if(i!==2||k!==1)put(heads,x+k*.24,y-.56,z,.073,.28,.086,skin)
    }
    put(heads,x,(y-.19+.63)/2,z,.255,(y-.19-.63)/2+.065,.161,shirt)
    put(heads,x,y,z,.169,.208,.168,skin)
    put(heads,x,y+.13,z-.023,.181,.116,.172,0x201c19)
    for(const k of [-1,1])put(heads,x+k*.067,y+.015,z+.154,.021,.017,.015,0x241d1a)
    if(i===2)arm.position.set(x+.19,y-.31,z)
   }
   const handset=[]
   put(handset,0,.20,.25,.118,.133,.679,0xc68b60,-.61)
   put(handset,0,.46,.566,.26,.152,.05,0x141824)
   put(handset,.085,.487,.586,.033,.032,.01,0xd7e7f6)
   batch(arm,box,handset)
   batch(people,box,clothes);batch(people,ball,heads)
  }
  batch(g,box,fixed);batch(g,ball,round);batch(g,rod,poles)
 }
 let t=0
 return (p,dt,wet,hour)=>{
  t+=dt
  for(const {g,x,z,title,people,arm} of sites){
   g.visible=(p.x-x)**2+(p.z-z)**2<Math.min(350,12+2.9/scene.fog.density)**2
   if(!g.visible||title)continue
   people.visible=wet<.08&&(Math.abs(hour-6.5)<1.1||Math.abs(hour-17.6)<1.2)
   arm.rotation.x=-.46+.13*Math.sin(t*1.81)+.78*Math.max(0,Math.sin(t*.77))**6
   arm.rotation.y=.29*Math.sin(t*.81)
  }
 }
}
