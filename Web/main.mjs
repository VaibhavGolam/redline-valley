import {pacer} from './pace.mjs'
import {reflections} from './reflections.mjs'
import {character,outfit} from './avatar.mjs'
import {touchControls} from './touch.mjs'
import {speedometer} from './dial.mjs'
import {speedPass} from './motion.mjs'
import {preference,gpuSettings,chipName} from './gpu.mjs'
import {shaders,shaderQueue} from './lod.mjs'
import {initMenu,refreshVehicle,showPage} from './menu-ui.mjs'
import {receiver,names,dial as stationNames,musicLibrary,localStation} from './radio.mjs'
import {liveRadio,tastes} from './live.mjs'
import {guide,signpost} from './guide.mjs'
import {banner,outline,bendGuide} from './course.mjs'
import {workshop} from './workshop.mjs'
import {conditions} from './weather.mjs'
import {multiplayer} from './online.mjs'
import {bike} from './bike.mjs'
import {showers} from './rain.mjs'
import {traffic,horn} from './traffic.mjs'
import {label,selectGear,automatic} from './drive.mjs'
import {impacts} from './impact.mjs'
import {engine} from './engine.mjs'
import {tyreMarks} from './marks.mjs'
import * as T from 'three'
import {place} from './frame.mjs'
import {finisher} from './finish.mjs'
import {richness,develop} from './detail.mjs'
import {vehicle} from './car.mjs'
import {fleet,liftOf} from './fleet.mjs'
import {disc} from './relief.mjs'
import {chartFor} from './hills.mjs'
import {populate} from './world.mjs'
import {start,step,wrap,follow} from './drive.mjs'
import {localTraffic} from './Blackwater/traffic.mjs'
import {area,key as areaId} from './Blackwater/regions.mjs'
import {descent,level} from './Blackwater/network.mjs'
import {navigation} from './Blackwater/map.mjs'
import {recover} from './Blackwater/movement.mjs'
import {loadRoad} from './loading.mjs'
import {routes} from './routes.mjs'
import {streetLife} from './Street/street.mjs'
import {wallet,money,prices} from './Street/wallet.mjs'
import {controller} from './Street/pad.mjs'
import {photoMode} from './Street/photo.mjs'
import {records} from './Street/board.mjs'
import {ground as terrain} from './Blackwater/network.mjs'
import {blackwater,selected,passAt,junction,points,L,ghat,downhill,grade,height,at,angle} from './track.mjs'
const $=id=>document.getElementById(id)
import {stage,ready,fail,waitForView} from './loading.mjs'
async function boot(){
await stage('Preparing graphics',1)
await develop()
let route=selected.id
if(blackwater){
 route='up'
 try{const last=sessionStorage.getItem('konkanRoute');if(routes.has(last))route=last}catch{}
}
let gps=blackwater?navigation():null
const ground=blackwater?null:chartFor()
if(!blackwater)outline(ground)
const trackLabel=leg=>(leg.circuit?'':leg.reverse?'↓ ':'↑ ')+leg.name.toUpperCase()
$('trackName').textContent=trackLabel(passAt(0))
const pace=pacer(()=>scene.userData.slim?sharpness():resize())
const chip=chipName()
const strong=/RTX|GTX 1[06]|Radeon RX|Apple M|Arc\b/i.test(chip),slim=!strong&&/Intel|Radeon\(TM\)|Adreno|Mali|PowerVR|SwiftShader|Basic Render/i.test(chip)
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:!slim,powerPreference:preference()})
// Checking every new shader makes the game wait for the graphics chip.
if(!location.hostname||location.search!=='?check')renderer.debug.checkShaderErrors=false
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
const dial=speedometer(),streaks=speedPass(renderer),finish=finisher(renderer)
let rush=0
const scene=new T.Scene(),cam=new T.PerspectiveCamera(59,1,.035,2200)
cam.layers.enable(1)
await stage('Building '+selected.name,2)
let roads=blackwater?localTraffic(scene):traffic(scene)
const crash=impacts(scene),marks=tyreMarks(scene),world=populate(scene),storm=showers(scene)
world.towns?.adopt(roads)
const capture=reflections(renderer,scene)
await stage('Fitting your driver',3)
const avatar=character(renderer,menu)
const garage=new Map()
let car,feet=false,wipers="auto"
let redrawPaused=false,p=start(),heading=p.a,inside=false,paused=false,keys={},audio,motor
let lastHorn=-2000
let climateTime=0,season=0
let screen='title',running=false,sprint=false,hour=14,menuTime=0
const prefs={touchMode:'buttons',chaseFov:'57',cabFov:'68',cabPitch:'0',chasePitch:'0',lightning:true,fpsMeter:false,steady:true,station:'1',liveTaste:'bollywood',musicVol:'45',motion:matchMedia('(prefers-reduced-motion: reduce)').matches?'0':'1',speedZoom:true,turbo:"street",model:'sedan',weather:'-1',hour:'17.5',cycle:'3',density:'26',horns:true,quality:'high',look:0,shiftMode:'auto'}
// Strong graphics cards start on Ultra. A choice made in V25 settings is kept.
try{
 const saved=JSON.parse(localStorage.getItem('redlineValley16')||localStorage.getItem('redlineValley15')||localStorage.getItem('redlineValley14')||localStorage.getItem('redlineValley13')||localStorage.getItem('redlineValley12')||localStorage.getItem('redlineValley10')||'{}')
 for(const key of Object.keys(prefs))if(key in saved)prefs[key]=saved[key]
}catch{}
// Cars and builds from before coins existed stay with their owner.
if(!localStorage.getItem('rlvCareer')){
 for(const id of Object.keys(prices))if(prefs.model===id||localStorage.getItem('rlv-parts-'+id))wallet.data.cars.push(id)
 wallet.save()
}
for(const [i,n] of stationNames.entries()){const o=new Option(n,String(i));o.disabled=i===localStation;$('station').add(o)}
for(const [k,n] of Object.entries(tastes))$('liveTaste').add(new Option(n,k))
if(+prefs.station===localStation||!names[+prefs.station])prefs.station='0'
if(prefs.look!==25){prefs.look=25;if(strong&&prefs.quality==='high')prefs.quality='ultra'}
const gl=renderer.getContext()
let explainGPU
let fpsStart=0,frames=0
function choose(){
 if(car)scene.remove(car.root)
 const id=prefs.model
 if(!garage.has(id))garage.set(id,id==='bike'?bike(scene,outfit):vehicle(scene,id))
 car=garage.get(id);if(!car.root.parent)scene.add(car.root)
 car.root.visible=true
 $('model').value=id;refreshVehicle()
 $('tune').hidden=$('feet').hidden=$('wipe').hidden=id==='bike'
 feet=false;offer()
}
// The main button sells the car until you own it.
function offer(){
 const id=prefs.model,locked=!running&&!wallet.owns(id),button=$('play'),short=prices[id]-wallet.coins
 button.classList.toggle('buy',locked)
 if(locked)$('playText').textContent=short>0?'NEED '+money(short)+' MORE':'BUY  ·  '+money(prices[id])
 else if(button.dataset.text)$('playText').textContent=button.dataset.text
}
await stage('Preparing your vehicle',4)
choose()
$('wipe').onclick=()=>{
 wipers=({auto:'slow',slow:'fast',fast:'off',off:'auto'})[wipers]
 $('wipe').textContent='V　'+wipers.toUpperCase()+' WIPE'
}
$('feet').onclick=()=>{
 if(prefs.model==='bike')return
 if(!inside)$('cam').click()
 feet=!feet;clearView()
}
hour=+prefs.hour
roads.density(+prefs.density)
function sharpness(){
 scene.userData.lean=prefs.steady&&pace.lean
 scene.userData.part=(prefs.steady?pace.scale:1)*(prefs.quality==='eco'?.8:1)
}
function resize(){
 if(!screen&&paused)redrawPaused=true
 scene.userData.tier=prefs.quality;scene.userData.eco=prefs.quality==='eco'
 scene.userData.slim=slim&&prefs.quality!=='ultra';scene.userData.film=!scene.userData.eco&&!scene.userData.slim;richness(scene.userData.eco?0:scene.userData.slim?1:2)
 if(prefs.steady)pace.begin([prefs.quality,chip,innerWidth,innerHeight].join(),scene.userData.slim?2:0)
 sharpness()
 renderer.setPixelRatio(scene.userData.slim?Math.min(1.5,devicePixelRatio):Math.max(.5,(prefs.quality==="eco"?Math.min(.85,devicePixelRatio*.8):Math.min(1.5,devicePixelRatio))*(prefs.steady?pace.scale:1)));renderer.setSize(innerWidth,innerHeight)
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
}
onresize=resize;resize()
let stereo,playingTimer
function nowPlaying(name,title){
 if(screen)return
 const box=$('nowPlaying');box.hidden=true;box.children[0].textContent=name;box.children[1].textContent=title;void box.offsetWidth;box.hidden=false
 clearTimeout(playingTimer);playingTimer=setTimeout(()=>box.hidden=true,5000)
}
const live=liveRadio(nowPlaying)
const library=musicLibrary((text,playing)=>{
 $('queue').textContent=text
 if(playing)nowPlaying('My music',text)
})
$('pickMusic').onclick=()=>$('musicFiles').click()
$('musicFiles').onchange=e=>{
 const files=e.target.files
 if(!files.length)return
 library.set(files)
 const select=$('station'),option=select.options[localStation]
 option.disabled=false;option.text='My music · '+files.length+' tracks'
 select.value=String(localStation);select.onchange()
 e.target.value=''
}
$('tune').onclick=()=>{
 sound()
 const select=$('station')
 select.value=(+prefs.station+1)%names.length
 if(select.selectedOptions[0].disabled)select.value='0'
 select.onchange()
 if(+prefs.station===0)nowPlaying(names[0],'Press T for the next station')
 else if(+prefs.station===localStation)nowPlaying(names[localStation],'Your own files')
}
function sound(){
 if(audio){if(audio.state==='suspended')audio.resume();return}
 audio=new AudioContext();motor=engine(audio);stereo=receiver(audio,library,live,nowPlaying)
}
const view=$('view')
let drag=null,look=0,tilt=0,pan=0,elevation=0,nod=0,bank=0
function center(){
 if(drag&&view.hasPointerCapture(drag.id))view.releasePointerCapture(drag.id)
 drag=null;pan=elevation=0
 view.style.cursor='grab'
}
center()
view.oncontextmenu=e=>e.preventDefault()
let noticeTimer,shifting=null,origin=null
function message(text){
 $('notice').textContent=text;$('notice').hidden=false
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,2100)
}
const slots=[...document.querySelectorAll('[data-g]')]
function displayGear(){
 $('gate').hidden=!p.manual;$('map').hidden=false
 $('mode').textContent=p.manual?'M　MANUAL':'M　AUTO'
 for(const b of slots)b.classList.toggle('active',Number(b.dataset.g)===p.gear)
}
function shift(g){
 if(paused)return
 if(!selectGear(p,g))message(g===0?'Stop before reversing':'Slow down before selecting this gear')
 else displayGear()
}
$('mode').onclick=()=>{
 if(paused)return
 if(p.manual){automatic(p);message(document.body.classList.contains('touchMode')?'Automatic · Hold brake at rest for reverse':'Automatic · Hold S at rest for reverse')}
 else {p.manual=true;if(p.gear>5)p.gear=5;message(document.body.classList.contains('touchMode')?'Manual · Tap or drag to shift':'Manual · W drives, S brakes · 0 for reverse')}
 displayGear()
}
function previewGear(e){
 if(shifting!==e.pointerId)return
 const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-g]')
 let g=b?Number(b.dataset.g):null
 if(g===null&&origin){
  const dx=e.clientX-origin.x,dy=e.clientY-origin.y
  const threshold=Math.max(16,innerHeight*.038)
  if(Math.hypot(dx,dy)>threshold){
   const col=dx<-threshold?0:dx>threshold?2:1
   g=Math.abs(dy)<threshold?-1:[[1,3,5],[2,4,0]][+(dy>0)][col]
  }
 }
 p.preview=g
 for(const b of slots)b.classList.toggle('hover',Number(b.dataset.g)===g)
}
function cancelGear(){
 p.preview=null;shifting=null;origin=null
 for(const b of slots)b.classList.remove('hover')
}
function dropGear(e){
 if(shifting!==e.pointerId)return
 previewGear(e)
 if(p.preview!=null)shift(p.preview)
 cancelGear()
}
for(const b of slots){
 b.onpointerdown=e=>{if(paused)return;sound();shifting=e.pointerId;b.setPointerCapture(e.pointerId);previewGear(e)}
 b.onpointermove=previewGear;b.onpointerup=dropGear
 b.onpointercancel=cancelGear
 b.onclick=e=>{if(!e.detail)shift(Number(b.dataset.g))}
}
const ray=new T.Raycaster()
view.onpointerdown=e=>{
 if(inside&&!paused&&e.button===0){
  ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},cam)
  if(ray.intersectObject(car.lever,true).length){
   if(!p.manual)$('mode').click()
   origin={x:e.clientX,y:e.clientY};shifting=e.pointerId;p.preview=p.gear;view.setPointerCapture(e.pointerId);sound();return
  }
 }
 if(paused||drag||![0,2].includes(e.button))return
 sound()
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle:look,h:tilt}
 view.setPointerCapture(e.pointerId);view.style.cursor='grabbing'
}
view.onpointermove=e=>{
 if(shifting===e.pointerId){previewGear(e);return}
 if(!drag||drag.id!==e.pointerId)return
 pan=T.MathUtils.clamp(drag.angle+(e.clientX-drag.x)*Math.PI/(innerWidth*.32),-Math.PI,Math.PI)
 elevation=T.MathUtils.clamp(drag.h+(drag.y-e.clientY)*1.25/innerHeight,inside?-1.34:-.66,inside?.51:.25)
}
view.onpointerup=dropGear
view.onpointercancel=cancelGear
view.onlostpointercapture=e=>{if(drag?.id===e.pointerId)center()}
function clearView(){
 cancelGear()
 center();look=tilt=nod=bank=rush=0;heading=p.a
}
$('repair').onclick=()=>{if(!street.repairable())return message('No time for repairs now');if(net.active)return message('Repairs available after the race');p.damage=p.shock=0;p.dents.fill(0);$('repair').hidden=true}
function showPause(value){
 const dialog=$('pause')
 cancelGear();paused=value;keys={};setTouch(prefs.touchMode)
 center();motor?.reset()
 $('stop').textContent='Ⅱ  PAUSE'
 if(!value){redrawPaused=false;dialog.close();document.activeElement?.blur();return}
 stereo?.(0,0,false);storm.audio(audio,0,false);street.silence()
 const shared=net.active
 $('pauseMode').textContent=shared?'PRIVATE RACE   /   BOTH DRIVERS':'SINGLE PLAYER'
 $('pauseTitle').textContent=shared?'Race paused':'Drive paused'
 $('pauseRoad').textContent=blackwater?$('routeName').textContent+' · '+p.road:ghat?selected.title:'Moti Talav · Circuit'
 $('pauseClock').textContent=fmt(shared?net.seconds:p.time)+'   ·   '+Math.round(Math.abs(p.v)*3.6)+' KM/H'
 $('pauseQuit').textContent=shared?'Leave race':'End drive'
 $('restartDrive').parentElement.hidden=shared
 if(!dialog.open)dialog.showModal()
}
function pause(value){
 if(screen||finishAt&&!net.active)return
 if(net.active)net.pause(value)
 else showPause(value)
}
$('pause').oncancel=e=>{e.preventDefault();pause(false)}
$('resumeDrive').onclick=()=>pause(false)
$('pauseQuit').onclick=()=>net.active?net.leave():$('quit').click()
$('restartDrive').onclick=()=>{street.quit(p);running=false;play(sprint)}
$('pauseSettings').onclick=()=>menu('settings')
function closeSettings(){
 if(!running)return menu('title')
 screen='';cam.near=.035;cam.clearViewOffset();clearView();displayGear()
 document.body.classList.add('playing')
 redrawPaused=true
 showPause(true)
}
$('stop').onclick=()=>pause(!paused)
$('cam').onclick=()=>{if(street.held)return;feet=false;inside=!inside;clearView();$('cam').textContent=inside?'C　CHASE':'C　COCKPIT'}
$('reset').onclick=()=>{if(net.active||finishAt||street.frozen)return;if(blackwater){recover(p);displayGear();clearView();message('Back on the road');return}const manual=p.manual;p=start();p.manual=manual;roads.reset();displayGear();clearView();pause(false)}
const key=e=>({arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'})[e.key.toLowerCase()]||e.key.toLowerCase()
const atlas=$('atlas')
function openAtlas(){
 if(!blackwater||atlas.open||running&&(paused||street.held))return
 if(running){
  paused=true;keys={};setTouch(prefs.touchMode);cancelGear();center()
  motor?.reset();stereo?.(0,0,false);storm.audio(audio,0,false);street.silence()
 }
 $('closeAtlas').textContent=running?'Back to drive':'Back to menu'
 $('sprintStart').hidden=running||!area
 gps.open(p)
}
if(blackwater){
 atlas.addEventListener('preview',openAtlas)
 $('map').onclick=openAtlas
 $('map').setAttribute('aria-label','Open '+selected.name+' map')
 $('map').title='Open map · Tab'
 $('sprintStart').onclick=()=>{
  if(running||!area)return
  $('clearPin').click()
  atlas.close()
  play(true)
 }
 $('closeAtlas').onclick=()=>atlas.close()
 atlas.onclose=()=>{
  if(running){paused=false;last=performance.now();keys={};setTouch(prefs.touchMode)}
  document.activeElement?.blur()
 }
}
onkeydown=e=>{
 if(atlas.open){
  if(e.key==='Escape'||e.key==='Tab'&&!e.shiftKey&&document.activeElement===$('closeAtlas')){
   e.preventDefault();atlas.close()
  }
  return
 }
 if(blackwater&&e.key==='Tab'&&!screen&&!paused){e.preventDefault();openAtlas();return}
 if(photo.on){
  if(['escape','o'].includes(e.key.toLowerCase())){e.preventDefault();shutPhoto()}else photo.key(e.key.toLowerCase())
  return
 }
 if(e.repeat||$('crew').open||$('routePicker').open||$('recordsBox').open)return
 if(!$('loading').hidden&&!$('loading').classList.contains('closing')){
  if(e.key==='Escape'&&!$('loadAction').hidden)$('loadAction').click()
  return
 }
 if(e.key==='Escape'){
  // The same key press would otherwise cancel the pause dialog opened below.
  e.preventDefault()
  if(!screen){
   if(street.shop?.visit?.stage==='pick'&&!paused){street.shop.leave();return}
   pause(!paused);return
  }
  if(screen==='lobby'){net.leave();return}
  if(screen==='driver'){$('cancelDriver').click();return}
  if(screen==='shop'){$('discard').click();return}
  if(screen==='settings')closeSettings()
  else if(screen==='quit')menu('title')
  else if(screen==='title'&&running)play()
  return
 }
 if(screen){
  if(screen==='title'&&(e.key==='p'&&running||e.key==='Enter'&&document.activeElement===document.body))play()
  return
 }
 if(paused){
  if(e.key.toLowerCase()==='p'){e.preventDefault();pause(false)}
  return
 }
 if(e.key.toLowerCase()==='t')return $('tune').click()
 if(e.key.toLowerCase()==='y'){sound();stereo?.skip();return}
 if(e.key.toLowerCase()==='h'){sound();p.horn=performance.now();if(performance.now()-lastHorn>430){horn(audio,prefs.model==='bike'?'bike':'car');lastHorn=performance.now()}return}
 let k=key(e);if(!['shift','e','o','v','b','a','d','s','w',' ','p','c','r','f','m','n','0','1','2','3','4','5'].includes(k))return
 e.preventDefault();if(e.repeat)return
 sound()
 if(k==='e')street.act()
 else if(k==='o')openPhoto()
 else if(street.held&&k!=='p')return
 else if(k==='v')$('wipe').click()
 else if(k==='b')$('feet').click()
 else if(k==='m')$('mode').click()
 else if('012345n'.includes(k))shift(k==='n'?-1:+k)
 else if(k==='p')pause(!paused)
 else if(k==='f')$('repair').click()
 else if(k==='r')$('reset').click()
 else if(k==='c')$('cam').click()
 else keys[k]=true
}
onkeyup=e=>keys[key(e)]=false
onblur=()=>{center();if(!screen&&!net.active&&!atlas.open&&!photo.on)pause(true);keys={}}
const setTouch=touchControls(sound,()=>keys)
$('prompt').onclick=()=>{street.act();document.activeElement?.blur()}
const photo=photoMode(view,shutPhoto)
function openPhoto(){
 if(screen||paused||net.active||street.held||photo.on)return
 center();keys={};motor?.reset();street.silence();paused=true;photo.open(p)
}
function shutPhoto(){photo.shut();paused=false;last=performance.now();keys={};document.activeElement?.blur()}
const pad=controller({press(k){
 if(photo.on||screen==='shop')return
 if(k==='up'||k==='down'){if(!screen&&!paused&&p.manual)shift(k==='up'?Math.min(5,p.gear+1):Math.max(0,p.gear-1));return}
 if(k==='map'){if(!screen)atlas.open?atlas.close():openAtlas();return}
 if(screen){if(k==='p'||k==='e')$('play').click();return}
 if(paused&&k!=='p')return
 onkeydown(new KeyboardEvent('keydown',{key:k}))
}})
setTouch(prefs.touchMode)
const map=$('map').getContext('2d')
const nextBend=bendGuide(),wholeRoad=new Path2D()
for(const [x,z] of points)wholeRoad.lineTo(x,z)
if(!ghat)wholeRoad.closePath()
const profile=document.createElement('canvas')
profile.width=340;profile.height=66
if(ghat){$('climb').append(profile);$('climb').hidden=false}
const chart=profile.getContext('2d'),line=new Path2D()
const heights=ghat?points.map(pt=>pt[2]):[0,1]
const base=Math.min(...heights),span=Math.max(1,Math.max(...heights)-base)
const altitude=h=>59-(h-base)*52/span
for(let x=0;x<=320;x++)line.lineTo(x+10,altitude(height(L*x/320)))
const gradeFill=new Path2D(line)
gradeFill.lineTo(330,64);gradeFill.lineTo(10,64);gradeFill.closePath()
function paintProfile(){
 chart.clearRect(0,0,340,66)
 const x=10+p.s/L*320
 chart.fillStyle='#99c6af37';chart.fill(gradeFill)
 chart.lineWidth=3;chart.strokeStyle='#F5F1E8';chart.stroke(line)
 chart.save();chart.beginPath();chart.rect(0,0,x,66);chart.clip()
 chart.strokeStyle='#E32636';chart.stroke(line);chart.restore()
 if(selected.linked){
  const m=10+junction/L*320
  chart.fillStyle='#ffbb61';chart.fillRect(m-1,4,2,58)
  $('trackName').textContent=trackLabel(passAt(p.s))
 }
 chart.beginPath();chart.arc(x,altitude(p.y),6,0,2*Math.PI)
 chart.fillStyle='#E32636';chart.fill()
}
const fmt=s=>{const ms=Math.round(s*1000);return Math.floor(ms/60000)+":"+((ms%60000)/1000).toFixed(3).padStart(6,"0")}
let lastProfile
const arrow=guide(scene),sign=signpost()
let mouseTimer,lean=0,kickView=0
addEventListener('pointermove',()=>{document.body.classList.add('mouse');clearTimeout(mouseTimer);mouseTimer=setTimeout(()=>document.body.classList.remove('mouse'),2600)})
// Where to go next: the race course, or the way to the pin.
function wayAhead(){
 const r=blackwater&&street.races?.current
 if(r&&!r.building&&!r.done){const list=[];for(let i=2;i<16;i++){const n=r.q.pts.at(r.me.i+i);if(n)list.push(n)}return {list,race:true}}
 return blackwater&&!net.active?gps.ahead():null
}
// The basic keys, for a few seconds in the first three drives on this device.
let tipLeft=0,tipDrive=false
function tips(dt){
 if(!tipDrive){
  tipDrive=true;let n=3
  try{n=+localStorage.getItem('rlvTips')||0;localStorage.setItem('rlvTips',n+1)}catch{}
  tipLeft=n<3&&!document.body.classList.contains('touchMode')?7:0
 }
 tipLeft-=dt;$('help').hidden=tipLeft<=0
}
function pointers(dt){
 const way=street.held||finishAt?null:wayAhead()
 arrow.update(p,way,{inside,race:!!way?.race,height:prefs.model==='bike'?1.65:fleet[prefs.model]?.tall||(prefs.model==='suv'?1.85:1.42)},dt)
 const errand=blackwater&&!p.run?street.label():''
 // Times and tasks appear only while something is on.
 document.body.classList.toggle('event',!!(net.active||p.run||errand))
 sign(blackwater?p.road||'':selected.title||'',blackwater?$('routeName').textContent:'',street.racing)
}
function hud(){
 $('weatherNow').textContent=p.wet>.76?'MONSOON':p.wet>.08?'RAIN':'CLEAR'
 $('wear').hidden=!p.damage
 $('wear').textContent='DAMAGE  '+Math.ceil(p.damage*100)+'%   ·   ACCEL '+Math.round(100-50*p.damage)+'%'+(p.shock>0&&p.lost>0?'   −'+p.lost+' km/h':'')
 $('slide').hidden=!p.handbrake||p.slip>.13||p.v<1
 $('slide').textContent='HANDBRAKE'
 if(ghat&&lastProfile!==p.s){paintProfile();lastProfile=p.s}
 const feetLabel=feet?'B　DRIVER':'B　PEDALS'
 if($('feet').textContent!==feetLabel)$('feet').textContent=feetLabel
 if(!net.active)$('timer').textContent=fmt(p.time)
 $('clock').textContent=String(Math.floor(hour)).padStart(2,'0')+':'+String(Math.floor(hour%1*60)).padStart(2,'0')
 if(!net.active||ghat)$('lap').textContent=ghat?Math.round(p.y)+' m  ·  '+(p.slope>0?'+':'')+(100*Math.tan(p.slope)).toFixed(1)+'% grade':'Lap '+(p.lap+1)+(p.last?'   ·   Last '+fmt(p.last):'   ·   Sawantwadi')
 $('gear').textContent=label(p)
 $('speed').textContent=Math.round((p.skid?Math.hypot(p.v,p.lat):Math.abs(p.v))*3.6)
 $('lift').hidden=!(p.lift>.55)
 avatar(p)
 dial(p)
 if(blackwater){
  gps.update(p,message)
  const errand=street.label()
  $('timer').textContent=p.run?fmt(p.time-p.run.start):errand?'PASSENGER':'FREE ROAM'
  if(errand)$('lap').textContent=errand
  street.timed(p)
  if(p.event){message(p.event);p.event=null}
  if(p.result){
   let best=p.result
   try{
    best=Math.min(+localStorage.getItem((area?areaId+'Best24':'pineDropBest'))||best,best)
    localStorage.setItem((area?areaId+'Best24':'pineDropBest'),best)
   }catch{}
   street.finish(p.result,descent.name,areaId+'-descent');p.result=null
  }
  return
 }
 if(ghat&&!net.active)street.timed(p)
 if(ghat)$('climbText').textContent=Math.round(p.y)+' m   ·   '+(p.slope>0?'+':'')+(100*Math.tan(p.slope)).toFixed(1)+'%   ·   '+(Math.max(0,p.travel)/1000).toFixed(1)+' of '+(L/1000).toFixed(1)+' km'
 $('dist').textContent=(Math.max(0,p.travel)/1000).toFixed(2)+' km'
 const zoom=ghat?.64:.56
 disc(map,p,ghat?angle(p.s):p.a,zoom,ghat?262:208,ground,()=>{
  // The whole road, so every loop inside the circle shows.
  map.strokeStyle='#0d161c';map.lineWidth=18;map.stroke(wholeRoad);map.strokeStyle='#fff6da';map.lineWidth=10;map.stroke(wholeRoad)
  if(ghat)for(const [q,c] of [[points[0],'#35c46a'],[points.at(-1),'#e32636']]){map.beginPath();map.arc(q[0],q[1],15,0,2*Math.PI);map.fillStyle=c;map.fill();map.strokeStyle='#fff';map.lineWidth=5;map.stroke()}
  if(selected.linked&&Math.abs(p.s-junction)<340){
   map.beginPath();map.arc(...at(junction),12,0,2*Math.PI)
   map.fillStyle='#ffc164';map.fill();map.strokeStyle='#241725';map.lineWidth=3;map.stroke()
  }
  if(net.rival){map.beginPath();map.arc(net.rival.x,net.rival.z,13,0,Math.PI*2);map.fillStyle='#39ece9';map.fill();map.strokeStyle='#103d46';map.lineWidth=4;map.stroke()}
 },guide=>nextBend(guide,p))
}
function menu(mode){
 $('pause').close()
 if(mode==='title')document.activeElement?.blur()
 screen=mode;paused=true;keys={};setTouch(prefs.touchMode);clearView();motor?.reset();stereo?.(0,0,false);storm.audio(audio,0,false)
 $('notice').hidden=true
 document.body.classList.remove('playing')
 $('course').hidden=mode!=='title'&&mode!=='lobby'
 $('driverPage').hidden=mode!=='driver'
 $('home').dataset.screen=mode
 $('workshop').hidden=mode!=='shop'
 $('lobby').hidden=mode!=='lobby'
 $('online').hidden=running
 $('titlePage').hidden=mode!=='title';$('prefs').hidden=mode!=='settings';$('exitPage').hidden=mode!=='quit'
 showPage(mode,running)
 $('play').dataset.text=p.finished?'DRIVE AGAIN':running?'RESUME':blackwater?'FREE ROAM':'START DRIVE';offer()
 $('award').hidden=$('prompt').hidden=true;delete $('prompt').dataset.t;street.silence()
 $('quitText').textContent=running?'QUIT DRIVE':'QUIT'
 $('kicker').textContent=p.finished?'FINISH   /   '+fmt(p.time):running?'PAUSED   /   '+fmt(p.time):'SINGLE PLAYER'
 if(mode==='settings')explainGPU?.()
 if(mode==='settings')$('shiftMode').value=running?(p.manual?'manual':'auto'):prefs.shiftMode
}
function play(summit=false){
 if(!running&&!net.active&&!wallet.owns(prefs.model)){
  if(wallet.buy(prefs.model)){street.sfx.coin();offer()}
  return
 }
 if(!running){
  waitForView('Starting drive')
  season=crypto.getRandomValues(new Uint32Array(1))[0];climateTime=0
  p=start();p.manual=prefs.shiftMode==='manual';hour=+prefs.hour;sprint=summit
  if(summit&&area){
   const {a:{x,y,z},dx,dz}=descent.segments[1]
   Object.assign(p,{x,y,z,a:Math.atan2(dx,dz),road:descent.name})
  }
  roads.reset();acc=0;finishAt=0
  if(!net.active)street.begin(p)
  if(summit&&area)banner(descent.name,'Cross the arch to start the clock')
  else if(!net.active)banner(blackwater?$('routeName').textContent:'Drive',blackwater?'Free roam   ·   Tap the map to navigate':ghat?selected.title:'Moti Talav · Free roam')
 }
 fpsStart=frames=0;screen='';running=true;cam.near=.035;cam.clearViewOffset();clearView();displayGear()
 document.body.classList.add('playing')
 showPause(false);sound();document.activeElement?.blur()
}
$('play').onclick=()=>play()
$('settings').onclick=()=>menu('settings')
$('back').onclick=closeSettings
$('quit').onclick=()=>{
 if(running){
  street.quit(p);running=false;p=start();inside=false;$('cam').textContent='C　COCKPIT';hour=+prefs.hour
  roads.reset();menu('title')
 }else if(globalThis.chrome?.webview)chrome.webview.postMessage('quit')
 else{menu('quit');audio?.suspend()}
}
$('reopen').onclick=()=>menu('title')
for(const key of Object.keys(prefs)){
 const el=$(key)
 if(!el)continue
 if(el.type==='checkbox')el.checked=prefs[key]
 else el.value=prefs[key]
 if(el.type==='range'){
  el.oninput=()=>el.previousElementSibling.textContent=el.value+(key==='musicVol'?'%':'°')
  el.oninput()
 }
 el.onchange=()=>{
  if(key==='model'&&running&&!wallet.owns(el.value)){message('Buy this car from the home screen first');el.value=prefs.model;$('selectedVehicle').value=prefs.model;return}
  prefs[key]=el.type==='checkbox'?el.checked:el.value
  if(key==='model'){if(!garage.has(prefs.model))waitForView('Changing vehicle');choose();p.damage=p.shock=0;p.dents.fill(0)}
  if(key==='touchMode')setTouch(prefs.touchMode)
  if(key==='density')roads.density(+prefs.density,p)
  if(key==='hour')hour=+prefs.hour
  if(key==='steady')resize()
  if(key==='quality'){waitForView('Applying graphics');resize()}
  if(key==='shiftMode'&&running){
   if(prefs.shiftMode==='auto')automatic(p)
   else{p.manual=true;p.gear=Math.min(5,p.gear)}
   displayGear()
  }
  try{localStorage.setItem('redlineValley16',JSON.stringify(prefs))}catch{}
 }
}
initMenu(route,()=>screen,menu)
let leaveGarage=null
const back=mode=>{
 if(!leaveGarage||mode==='shop')return menu(mode)
 const done=leaveGarage;leaveGarage=null;delete document.body.dataset.visit
 p.damage=p.shock=p.flat=0;p.dents.fill(0);play();document.body.classList.add('scripted');done()
}
const street=streetLife({
 scene,town:blackwater,route,context:()=>audio,car:()=>car,fmt,
 density:on=>roads.density(on?+prefs.density:0,p),
 garage(done){leaveGarage=done;document.body.dataset.visit=1;document.body.classList.remove('scripted');$('customize').click()},
 home(){const manual=p.manual;recover(Object.assign(p,{safe:null}));p.manual=manual;p.damage=p.flat=0;p.dents.fill(0);displayGear();clearView()},
 settle:()=>{clearView();displayGear()},
 pin:(n,label)=>gps.pin(n,label),
 cockpit(on){if(on){street.wasInside=inside;inside=false;feet=false}else{inside=!!street.wasInside;clearView();displayGear()}keys={}}
})
if(blackwater)street.begin(p)
records(routes,fmt)
const preview=workshop({menu:back,prefs,audition:()=>{sound();return motor},current:()=>car,scene,renderer:{render:(world,view)=>{world.userData.slim=scene.userData.slim;world.userData.film=false;finish(world,view)}}})
let showcase
function parkShowcase(){
showcase=start(ghat?(selected.linked?junction+30:downhill?(selected.key==='varandha'?L-3870:L-7130):selected.key==='kumbharli'?6480:2695):86)
if(area)Object.assign(showcase,{a:1.38,slope:Math.atan(level(showcase.z,showcase.x+1)-showcase.y)})
else if(blackwater)Object.assign(showcase,{x:-819,z:-347.7,a:1.02})
else{
 // Park across the road and look along it, so tarmac fills the foreground.
 const turn=.44,{slope}=showcase
;[showcase.x,showcase.z]=at(showcase.s)
 Object.assign(showcase,{a:showcase.a-turn,slope:slope*Math.cos(turn),crossSlope:slope*Math.sin(turn),climb:slope})
}
}
parkShowcase()
// The tunnel handed the car to the next town. Turn everything that remembers a direction.
function arrive(trip){
 heading+=trip.turn
 roads=trip.traffic;roads.density(+prefs.density);roads.reset()
 gps=navigation();street.arrive(trip,p)
 history.replaceState(null,'','#'+trip.to)
 parkShowcase()
 $('routeName').textContent=area?.name||'Blackwater Lake';$('townSelect').value=trip.to
 $('map').setAttribute('aria-label','Open '+$('routeName').textContent+' map')
 banner($('routeName').textContent,'You have arrived')
}
menu('title')
const net=multiplayer({pauseChanged:showPause,scene,prefs,route,menu,fmt,sound,
 begin(config,index){
  street.quit(p);running=false;play();roads.density(0);hour=config.hour
  p.side=index?-2.15:2.15
  const [x,z]=at(0);p.x=x+p.side*Math.cos(p.a);p.z=z-p.side*Math.sin(p.a)
  $('reset').hidden=true
 },
 stop(){
  running=false;p=start();roads.density(+prefs.density,p);hour=+prefs.hour
  $('reset').hidden=false;menu('lobby')
 }
})
if(blackwater)$('online').onclick=()=>{
 try{sessionStorage.setItem('rlvLobby','1')}catch{}
 loadRoad(route)
}
explainGPU=gpuSettings(gl,()=>running,()=>menu('settings'))
function titleScene(dt){
 if(screen==='quit'||screen==='driver')return
 if(screen==='shop')return preview(dt)
 menuTime+=dt
 const a=showcase.a+(.717+.064*Math.sin(menuTime*.26)),portrait=cam.aspect<=1
 const large=prefs.model==='suv'||fleet[prefs.model]?.heavy
 const stacked=(portrait||innerWidth<=640)&&!(innerHeight<=525&&innerWidth>innerHeight)
 const side=Math.max(.18,Math.min(.29,document.getElementById('layout').offsetWidth/innerWidth*.46))
 const displayDriver=screen==='title'||screen==='driver'
 const distance=stacked?Math.max(9,6.7/cam.aspect,2.85/Math.max(.11,.34-83/innerHeight)):(large?9.6:8.96)*(1+Math.max(0,side-.22)*2)*(displayDriver?1.16:1)
 cam.near=blackwater?.42:Math.max(.42,distance-11.4)
 cam.fov=stacked?54:Math.max(28,52/cam.aspect)
 cam.position.set(showcase.x+distance*Math.sin(a),showcase.y+1.42+distance*(showcase.climb===undefined?.75*showcase.slope:.94*Math.tan(showcase.climb)),showcase.z+distance*Math.cos(a))
 cam.lookAt(showcase.x,showcase.y+1.02,showcase.z)
 cam.setViewOffset(innerWidth,innerHeight,stacked?(displayDriver?-innerWidth*.06:0):-innerWidth*(side+(displayDriver?.048:0)),stacked?innerHeight*(.33-32/innerHeight):-innerHeight*.004,innerWidth,innerHeight)
 showcase.wet=screen==='settings'?conditions(prefs.weather,season,climateTime):0
 const night=world(showcase,dt,screen==='settings'?hour:17.56)
 storm.draw(showcase,dt,showcase.wet,false,night)
 for(const f of roads.fleet)f.mesh.visible=false
 showcase.showroom=displayDriver
 car.update(showcase,false,showcase.a,0,0,dt,night)
 if(prefs.model!=='bike')capture(showcase,screen==='settings'?'settings':'menu')

 finish(scene,cam,night)
}
let last=performance.now(),acc=0,finishAt=0,lastNight=0
const shopCam=new T.PerspectiveCamera()
// Shared weather clock, one branched strike every 19–39 seconds in heavy rain.
function lightning(wet,seconds,seed){
 if(wet<.8)return 0
 const slot=Math.floor(seconds/29),delay=7+((Math.imul(seed^slot,2654435761)>>>0)%1000)/100
 const age=seconds-29*slot-delay
 if(age<0||age>1.35)return 0
 const charge=Math.min(1,age/.048)*Math.exp(-Math.max(0,age-.15)*4.3)
 return charge*(.93+.07*Math.sin(age*33))*Math.min(1,(wet-.8)*5)
}
function draw(t){
 requestAnimationFrame(draw)
 let elapsed=Math.max(0,(t-last)/1000),dt=Math.min(.1,elapsed);last=t
 if(screen){titleScene(dt);return}
 pad(keys)
 if(paused){
  if(photo.on){
   photo.aim(cam,p,(x,z)=>blackwater?terrain(x,z):-1e4)
   place(scene);scene.matrixWorldAutoUpdate=false;finish(scene,cam,lastNight);scene.matrixWorldAutoUpdate=true;photo.grab(renderer.domElement)
   return
  }
  if(!redrawPaused)return
  elapsed=dt=0;redrawPaused=false
 }
 if(prefs.steady&&!paused&&!document.hidden)pace.tick(elapsed)
 $('fpsReadout').hidden=!prefs.fpsMeter
 if(prefs.fpsMeter&&!paused){
  if(!fpsStart)fpsStart=t
  frames++
  if(t-fpsStart>=600){
   $('fpsReadout').textContent=Math.round(frames*1000/(t-fpsStart))+' FPS   '+Math.round(gl.drawingBufferWidth*(scene.userData.slim?scene.userData.part:1))+' × '+Math.round(gl.drawingBufferHeight*(scene.userData.slim?scene.userData.part:1))
   fpsStart=t;frames=0
  }
 }
 const driveNow=net.tick(p)
 if(net.active){
  const c=net.conditions
  hour=(c.hour+(c.cycle?net.seconds*24/(60*c.cycle):0))%24
  p.wet=conditions(c.weather,c.seed,net.seconds)
 }else{
  climateTime+=elapsed
  if(+prefs.cycle)hour=(hour+elapsed*24/(60*+prefs.cycle))%24
  p.wet=conditions(prefs.weather,season,climateTime)
 }
 p.flash=prefs.lightning?lightning(p.wet,net.active?net.seconds:climateTime,net.active?net.conditions.seed:season):0
 if(p.flash>0&&!p.strike){
  p.strike={direction:heading-look+(downhill?-.54:.38),variant:(net.active?net.seconds:climateTime)%6.21}
 }
 if(!p.flash)p.strike=null
 p.station=+prefs.station
 p.vehicle=prefs.model;p.tune=car.tune;roads.extras?.splice(0,99,...(street.cops?.units.map(u=>u.p)||[]));p.wipers=wipers;p.turbo=prefs.turbo
 const riding=p.vehicle==='bike'
 if(finishAt&&(!p.finished||net.active))finishAt=0
 if(finishAt&&t-finishAt>1960){menu('title');return}
 acc=driveNow&&!finishAt?acc+dt:0
 while(acc>=1/120){
  if(street.frozen){if(!net.active)roads.update(p,1/120,null);acc-=1/120;continue}
  const lap=p.lap,before=p.s
  step(p,keys,1/120);if(!net.active)street.step(p,1/120,roads.fleet)
  if(selected.linked&&before<junction&&p.s>=junction&&!p.crossedTown){
   p.crossedTown=true
   banner('Gaganbawada',passAt(junction).name+' · Descent')
  }
  if(net.active&&(p.finished||p.lap>=net.conditions.laps)){acc=0;break}
  if(p.finished){running=false;finishAt=t;acc=0;if(net.active)banner('Finish',fmt(p.time));else{street.finish(p.time,'Finish',route);street.quit(p);$('award').hidden=false}break}
  if(p.lap>lap)banner('Lap '+p.lap,fmt(p.last))
  if(!net.active)roads.update(p,1/120,prefs.horns?audio:null)
  marks(p,keys[" "]);acc-=1/120
 }
 if(world.towns&&!paused&&!street.frozen){const trip=world.towns.tick(p);if(trip)arrive(trip)}
 const sheltered=p.tunnel||p.indoors?0:p.wet
 let speed=Math.abs(p.v)
 rush=follow(rush,T.MathUtils.smoothstep(speed,6,34),7,dt)
 heading+=wrap(p.a-heading)*(1-Math.exp(-(inside?25:11)*dt))
 // In a drift the view looks where the car is going, not where it points.
 lean=follow(lean,p.skid?Math.atan2(p.lat,Math.max(1,p.v))*.62:0,p.skid?5:3.4,dt);kickView=follow(kickView,p.skid?.5:p.kick>.05?1:0,5,dt)
 look=follow(look,pan,drag?25:10,dt)
 tilt=follow(tilt,elevation,drag?25:10,dt)
 nod=follow(nod,p.pitch*.16,4.6,dt)
 bank=follow(bank,p.roll*.12,4.6,dt)
 if(inside){
  // Keep the eye fixed to the cabin. Dampen horizon motion independently
  // of suspension travel, impacts and steering inputs.
  const seat=new T.Quaternion().setFromEuler(new T.Euler(nod-p.slope,heading,bank,'YXZ'))
  if(riding)cam.position.set(0,1.526,-.123)
  else if(feet)cam.position.set(-.385,.767,.132)
  else cam.position.set(-.36,1.298,prefs.model==='suv'?-.37:-.24)
  cam.position.y+=liftOf(prefs.model)
  cam.position.y-=p.tune?.drop||0
  cam.position.multiply(car.root.scale).applyQuaternion(seat)
  cam.position.y+=p.y;cam.position.x+=p.x;cam.position.z+=p.z
  cam.rotation.set((feet?-1.026:riding?-.269:prefs.model==='suv'?-.278:-.226)+tilt+(feet?0:+prefs.cabPitch*Math.PI/180)+.13*(1-Math.cos(look))*.5,Math.PI-look,0,'YXZ')
  cam.quaternion.premultiply(seat)
 }else{
  const a=heading+lean-look+(finishAt?.38*(1-Math.cos((t-finishAt)*.00155)):0),dist=(riding?4.63:6.76)-(riding||!prefs.speedZoom?0:.86*rush)
  const pitch=+prefs.chasePitch*Math.PI/180,orbit=.296+pitch-tilt
  const back=dist*Math.cos(orbit)/Math.cos(.296)
  cam.position.set(p.x-back*Math.sin(a),p.y-back*p.slope*Math.cos(look)+(riding?2.32:2.76)-(prefs.speedZoom?(riding?.24:prefs.model==='suv'?.46:.67)*rush:0)+Math.sin(p.spin*1.9)*Math.min(.007,speed*.00023)+dist*(Math.sin(orbit)-Math.sin(.296)),p.z-back*Math.cos(a))
  cam.rotation.set(-.177+(prefs.speedZoom?.058*rush:0)-pitch+tilt+p.slope*Math.cos(look),a+Math.PI,p.yaw*.014,'YXZ')
 }
 const zoom=prefs.speedZoom&&!feet?rush*(inside?6:12):0
 const narrow=Math.max(0,Math.min(1,(.85-cam.aspect)*2.5))
 cam.fov=Math.min(105,(inside?(feet?86:+prefs.cabFov):+prefs.chaseFov)+zoom+(feet?0:kickView*5)+narrow*(inside?14:19));cam.updateProjectionMatrix()
 const scripted=!paused&&!net.active?street.frame(p,dt,cam,roads.fleet,!street.frozen&&running):street.held
 if(scripted&&paused)cam.position.copy(shopCam.position),cam.quaternion.copy(shopCam.quaternion),cam.fov=shopCam.fov,cam.updateProjectionMatrix()
 else if(scripted)shopCam.copy(cam)
 if(p.moo){p.moo=false;street.toast('Mind the cow')}
 tips(dt);const indoors=scripted&&!['in','out'].includes(street.shop.visit?.stage),night=world(indoors?Object.assign(Object.create(p),{wet:0}):p,dt,indoors?12:hour);lastNight=night;roads.draw(p,night);car.detail?.(!scripted&&(scene.userData.slim||scene.userData.eco||scene.userData.lean)?1:0);car.update(p,inside,heading,nod,bank,dt,night);hud();pointers(dt);net.render(p,dt,night);if(!net.active)street.draw(p,dt,night,paused)
 if(!paused)crash(p,dt,audio,inside)
 $('repair').hidden=net.active||!street.repairable()||!p.damage&&!p.dents.some(Boolean)
 storm.draw(p,dt,sheltered,inside,night)
 if(!paused){
  storm.audio(audio,sheltered,inside&&!riding)
  live.taste(prefs.liveTaste);stereo?.(p.station,+prefs.musicVol)
  motor?.update(p,inside&&!riding,dt)
 }
 place(scene);scene.matrixWorldAutoUpdate=false
 if(!inside&&!riding)capture(p,'drive',scene.userData.slim||scene.userData.eco)
 car.renderMirrors(renderer,inside,cam)
 scene.userData.rain=p.wet;finish(scene,cam,night)
 scene.matrixWorldAutoUpdate=true
 streaks(!scripted&&!feet&&Math.abs(look)<.48?rush*(+prefs.motion===1?1:+prefs.motion*.55):0,inside,cam,p.yaw,scene.userData.slim&&scene.userData.target)
}
await stage('Rendering first frame',5)
shaderQueue(renderer,scene,cam);await shaders.ready()
last=performance.now()
draw(last)
// Prepare the speed blur too, so it does not hold up the first fast stretch.
streaks(.4,false,cam,0,scene.userData.slim&&scene.userData.target)
await ready()
}
boot().catch(fail)
