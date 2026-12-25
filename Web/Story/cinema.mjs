import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {at,angle,height,grade} from '../track.mjs'
import {start} from '../drive.mjs'
import {sign} from './sites.mjs'
import {model} from '../traffic.mjs'

const $=id=>document.getElementById(id)
const cuts=[
 ['Last shift',100,17.55,['night','phone','empty','only']],
 ['North ridge',3310,18.12,['box','noise','tail','run']],
 ['Pine checkpoint',640,18.3,['safe','drive','off','badge','choice']]
]
const clamp=x=>Math.min(1,Math.max(0,x))
function props(scene){
 const root=new T.Group();scene.add(root);root.visible=false
 const parcel=new T.Group();root.add(parcel)
 const freight=new T.Group();root.add(freight)
 const truck=model('truck');truck.position.set(-3.4,0,-11);truck.rotation.y=Math.PI;freight.add(truck)
 const back=sign('Carter Transport','#ffab50');back.position.set(0,5.1,-14);back.scale.setScalar(1.55);freight.add(back)
 function part(group,x,y,z,w,h,d,color,r=.003){
  const m=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,r),new T.MeshPhongMaterial({color,shininess:28}))
  m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;group.add(m);return m
 }
 for(const d of [-1,1])part(freight,d*4.7,2.5,-14,.24,5.35,.24,0x21272e)
 // A case on a roadside workbench, with a hinged lid and removable tracking module.
 part(parcel,0,.68,0,1.36,.095,.76,0x2b333d)
 for(const d of [-1,1])part(parcel,d*.54,.33,0,.048,.72,.52,0x252a31)
 part(parcel,0,.79,0,.59,.135,.412,0x945329)
 part(parcel,0,.86,0,.56,.04,.38,0x302725)
 const hinge=new T.Group();hinge.position.set(0,.879,-.204);parcel.add(hinge)
 part(hinge,0,.012,.203,.594,.033,.415,0xc38648)
 part(hinge,0,.031,.204,.133,.005,.41,0xbda57d)
 part(hinge,-.166,.032,.236,.165,.008,.124,0xf4ecd1)
 for(let i=0;i<24;i++)part(hinge,-.23+i*.0054,.037,.226,.0015+(i%4)*.0007,.002,.068,0x182232,.0002)
 const drive=new T.Group();parcel.add(drive)
 part(drive,-.029,.906,0,.33,.067,.22,0x738495,.012)
 part(drive,-.031,.943,0,.299,.016,.183,0x171f2a,.008)
 for(let i=0;i<12;i++)part(drive,-.157+i*.012,.954,0,.006,.006,.134,0x323e4c)
 for(let x of [-.17,.11])for(let z of [-.087,.087])part(drive,x,.953,z,.012,.006,.012,0xd4d5d7)
 const tag=new T.Group();drive.add(tag)
 part(tag,0,0,0,.099,.039,.11,0x193b3d)
 const led=part(tag,0,.023,0,.021,.008,.021,0xed230a)
 const lamp=new T.PointLight(0xff2000,.016,.34);lamp.position.y=.05;tag.add(lamp)
 const fill=new T.PointLight(0xffdea5,3.6,3.2);fill.position.set(.3,1.74,.63);parcel.add(fill)
 return {root,parcel,freight,hinge,drive,tag,led,lamp}
}
export function cinema({scene,cam,renderer,world,getCar,sound,getAudio}){
 const kit=props(scene),lines=JSON.parse($('chapterOne').textContent)
 const samples=new Map(),playing=new Set()
 let current=null,muted=false,ctx,bus
 try{muted=localStorage.getItem('uc.muted')==='1'}catch{}
 function init(){
  sound()
  if(ctx)return
  ctx=getAudio()
  bus=ctx.createGain();bus.gain.value=muted?0:1;bus.connect(ctx.destination)
  for(const [id,line] of Object.entries(lines)){
   const data=Uint8Array.from(atob(line.audio),c=>c.charCodeAt(0))
   samples.set(id,ctx.decodeAudioData(data.buffer).catch(()=>null))
  }
 }
 function volume(){
  if(bus)bus.gain.setTargetAtTime(muted?0:1,ctx.currentTime,.02)
  $('filmMute').textContent=muted?'Unmute':'Mute'
  $('voiceSetting').textContent=muted?'Off':'On'
 }
 function toggle(){
  muted=!muted;volume()
  try{localStorage.setItem('uc.muted',muted?'1':'0')}catch{}
 }
 $('voiceSetting').onclick=$('filmMute').onclick=toggle;volume()
 function source(node){
  node.onended=()=>{node.disconnect();playing.delete(node)}
  playing.add(node);return node
 }
 function play(buffer){
  if(!buffer)return
  const src=source(ctx.createBufferSource())
  src.buffer=buffer;src.connect(bus);src.start()
 }
 function stop(){
  for(const node of playing){try{node.stop()}catch{}}
  playing.clear()
 }
 function tone(freq,duration,gain,delay=0,kind='sine'){
  const o=source(ctx.createOscillator()),g=ctx.createGain(),at=ctx.currentTime+delay
  o.frequency.value=freq;o.type=kind
  g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(gain,at+Math.min(.15,duration*.07))
  g.gain.exponentialRampToValueAtTime(.0001,at+duration)
  o.connect(g);g.connect(bus);o.start(at);o.stop(at+duration)
 }
 function finish(){
  if(!current)return
  const old=current;current=null
  stop();if(old.paused)ctx.resume()
  kit.root.visible=false;document.body.classList.remove('filming');$('film').hidden=true
  $('speech').textContent='';$('speaker').textContent=''
  cam.near=.035;cam.clearViewOffset();cam.updateProjectionMatrix()
  old.done()
 }
 function pause(force){
  if(!current)return
  current.paused=force??!current.paused
  if(current.paused)ctx.suspend();else ctx.resume()
  $('filmPause').textContent=current.paused?'Resume':'Pause'
 }
 $('filmSkip').onclick=finish;$('filmPause').onclick=()=>pause()
 function begin(i,done){
  init();stop()
  const [name,s,hour,ids]=cuts[i],q=start(s)
  Object.assign(q,{vehicle:'sedan',wet:0,wipers:'auto',inFilm:true,brake:1})
  if(i>0){q.a+=Math.PI;q.slope=-q.slope}
  q.side=2.15;if(i>0){const [x,z]=at(s);q.x=x-2.15*Math.cos(angle(s));q.z=z+2.15*Math.sin(angle(s))}
  const c=current={i,q,hour,ids,done,index:-1,paused:false,begin:ctx.currentTime,until:ctx.currentTime+.68,voiceTime:0}
  document.body.classList.add('filming');$('film').hidden=false
  $('sceneCode').textContent='THE PACKAGE   /   0'+(i+1)+'   OF   03'
  $('sceneName').textContent=name;$('filmPause').textContent='Pause';$('filmBar').style.width='0%'
  $('transcript').style.opacity=0
  kit.root.visible=true;kit.freight.visible=i===0
  kit.root.position.set(q.x,q.y,q.z);kit.root.rotation.y=q.a
  kit.parcel.position.set(-1.7,0,-3.7)
  kit.parcel.rotation.y=0
  tone(65.4,5,.055);tone(98,4,.034)
 }
 async function speak(c){
  c.waiting=true
  const id=c.ids[++c.index]
  if(!id){finish();return}
  const audio=await samples.get(id)
  if(current!==c)return
  c.waiting=false;c.voiceTime=ctx.currentTime
  c.len=(audio?.duration||lines[id].text.length/14)+.37;c.until=c.voiceTime+c.len
  $('speaker').textContent=lines[id].name
  $('speech').textContent=lines[id].text
  $('transcript').style.opacity=1
  play(audio)
  tone([73.42,55,65.41,49,58.27][c.index],c.len,.052)
  if(id==='phone'||id==='noise'){tone(735,.12,.037);tone(979,.12,.019,.09)}
  if(id==='tail'){tone(312,.72,.04,.11,'triangle');tone(399,.46,.05,.16,'triangle')}
  if(id==='box'||id==='drive')for(let j=0;j<4;j++)tone(1090,.09,.03,.4+j*.78)
 }
 function frame(dt){
  const c=current
  if(!c||c.paused)return
  const now=ctx.currentTime
  if(!c.waiting&&now>c.until)speak(c)
  if(current!==c)return
  const {q,i}=c,j=Math.max(0,c.index),u=c.len?clamp((now-c.voiceTime)/c.len):0
  const elapsed=now-c.begin
  const night=world(q,dt,c.hour)
  getCar().update(q,false,q.a,0,0,dt,night)
  kit.parcel.visible=i===1&&j<2||i===2&&j>=1
  kit.drive.visible=i===2&&(j>1||u>.07)
  kit.hinge.rotation.x=i===2?-1.82*(j===1?clamp(u*2.9):1):0
  const removed=i===2&&j>=2?clamp((j-2+u)*4):0
  kit.tag.position.set(.071+.3*removed,.975+.17*Math.sin(removed*Math.PI)-.2*removed,.012)
  kit.lamp.visible=removed<.5&&Math.sin(elapsed*9)>0
  kit.led.material.emissive.setHex(kit.lamp.visible?0xff1600:0x330000)
  let focus=[0,.84,0],eye,fov=40
  if(i===0){
   if(j===0){eye=[-8+5*u,6-4.6*u,14-6*u];focus=[0,1,-2];fov=44}
   else if(j===1){eye=[1.85,1.94,6.1-1.6*u];focus=[0,.82,.62];fov=34}
   else if(j===2){eye=[-3.6,.98,2.2-2*u];focus=[0,1.06,.16];fov=28}
   else{eye=[-1.6+u,1.25+u,-5.9];focus=[0,1,3];fov=46}
  }else if(kit.parcel.visible){
   const opened=i===2
   const a=(j%2?-.62:.42)+u*.28
   const radius=opened?.64-u*.09:1.18-.27*u
   eye=[-1.7+Math.sin(a)*radius,(opened?1.64:1.54)+.18*u,-3.7+Math.cos(a)*radius]
   focus=[-1.7,opened?.945:.86,-3.7];fov=opened?34:37
  }else if(i===1){
   eye=j===2?[-3.6,1.44,2.1-u]:[1.5-2*u,2.9,7+u]
   focus=j===2?[0,1,-12]:[0,.74,-2];fov=j===2?30:42
  }else{
   eye=[-10+3*u,6-2*u,12];focus=[0,1,0];fov=47
  }
  const point=v=>new T.Vector3(...v).applyAxisAngle(new T.Vector3(0,1,0),q.a).add(kit.root.position)
  cam.position.copy(point(eye));cam.lookAt(point(focus));cam.near=.025
  cam.fov=Math.min(91,fov+Math.max(0,1.48-cam.aspect)*35);cam.updateProjectionMatrix()
  $('filmBar').style.width=100*(j+u)/c.ids.length+'%'
  renderer.render(scene,cam)
 }
 let serial=0
 async function radio(index){
  if(index<0||index>3)return
  init();const token=++serial
  const buffer=await samples.get(['van','eyes','mirror','gate'][index])
  if(serial===token&&!current)play(buffer)
 }
 return {begin,frame,finish,pause,radio,silence(){serial++;if(!current)stop()},get active(){return !!current}}
}
