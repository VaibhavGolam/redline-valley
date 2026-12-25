import * as T from 'three'
import {fleet,liftOf} from './fleet.mjs'
import {wallet,money} from './Street/wallet.mjs'
import {interior} from './Street/shops.mjs'
import {fields,options,clean,specFor,colors,paints,models,factory,plateText} from './parts.mjs'

const $=id=>document.getElementById(id)
const titles=['Paint','Wheel style','Spoiler','Side skirts','Dashboard','Engine','Turbo','Transmission','Suspension','Brakes','Wheel colour','Seat colour','Seat cover','Headlights','Mirrors','Exhaust','Front bumper','Rear bumper','Number plate']
const tabs=[
 ['Paint','Paint & identification',[0,13,18],'Choose a finish and enter up to 12 letters, digits, spaces or hyphens.'],
 ['Power','Engine & drivetrain',[5,6,7],''],
 ['Chassis','Wheels & handling',[1,10,8,9],''],
 ['Body','Aero & trim',[16,17,3,2,14,15],''],
 ['Cabin','Upholstery & dash',[11,12,4],'Seat colours carry over to the door inserts. Press C while driving for the cockpit.']
]
const details={5:'Engine stages increase available torque. Hard launches can break rear traction.',6:'Boost builds under throttle. Choose the sound separately in Settings.',7:'Higher levels shorten shift times and change the gearing for both automatic and manual driving.',8:'Track coilovers lower the car and reduce body roll. Rally suspension increases clearance.',9:'Upgraded brakes add stopping force to the brake pedal. Rain still increases stopping distance.',1:'Drag the car to rotate it. Select a wheel to see it fitted.',10:'Use Factory to match the original finish of this wheel design.',2:'Choose a low lip or a tall wing. Wing delete removes the original spoiler.',15:'The outlet style also changes the exhaust note.',13:'Select a colour to change both the lamps and the beam at night.',18:'Both plates update as you type. Leave this blank to restore the factory plate.'}
const focus=['full','wheel','wing','side','dashboard','engine','engine','trans','shock','brake','wheel','seats','seats','light','mirror','back','front','back','plate']
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const rad=Math.PI/180
const ease=x=>x*x*(3-2*x)

function shot(name,id){
 const car=fleet[id]
 if(car){
  const L=liftOf(id),{w,f,b,axles,wheel,bottom,cabin:{roof}}=car,mid=(f+b)/2,R=.337*wheel,tall=['chimni','gadh','pravas'].includes(id),hood=car.top.at(-2)[1]
  return ({
   full:[0,roof*.51,mid,43,11,(f-b)*1.13+(roof-1.3)*1.2],wheel:[w*.85,R+.08,axles[1],67,11,1.7],shock:[w+.5,R+.19,axles[1],32,18,2.3],brake:[w+.52,R+.09,axles[1],44,13,2.2],
   engine:id==='pravas'?[0,1.12,f-.5,14,33,3.1]:[0,hood+.07,f-.55,17,47,2.5],trans:[1.967,.46,.483,45,26,2.19],side:[0,roof*.46,mid,89,6,(f-b)*1.26],wing:[0,tall?roof:car.top[0][1]+.13,b+.3,145,15,2.9],
   lever:[-.122,.847+L,.071,84,31,.769],seats:[0,.781+L,-.34,16,18,2.17],dashboard:[.05,.979+L,.708,168,22,.788],
   light:[0,(hood+bottom)*.56,f-.1,14,9,2.8],mirror:[w,car.cabin.belt+.17,car.cabin.base[1]-.35,117,10,1.3],back:[0,bottom+.35,b+.1,158,6,2.95],plate:[0,.6,b,172,9,2.3],front:[0,bottom+.33,f,22,7,2.95]
  })[name]
 }
 const suv=id==='suv',h=id==='hatch',a=suv?.24:0,d=h?-.292:0
 return ({
 full:[0,id==='bike'?.86:suv?.932:.736,0,43,11,id==='bike'?3.8:5.91],
 wheel:[.82,.418,1.3+d,67,11,1.64],shock:[1.441,.523,1.31+d,32,18,2.2],brake:[1.456,.426,1.31+d,44,13,2.12],
 engine:[0,.977+a,1.514+d,17,47,2.32],trans:[1.967,.46,.483,45,26,2.19],
 side:[0,.636,0,89,6,5.64],wing:[0,1.063+(suv?.762:h?.597:0),-1.79-d,145,15,2.78],
 lever:[-.122,.847+(suv?.192:0),.071,84,31,.769],
 seats:[0,.781+(suv?.192:0),-.34,16,18,2.17],dashboard:[.05,.979+(suv?.222:0),.708,168,22,.788],
 light:[0,.623+a,1.978+d,14,9,2.73],mirror:[.925,1.029+a,.601,117,10,1.215],
 back:[0,.439+a*.54,-1.989-d,158,6,2.801],plate:[0,(suv?.94:h?.693:id==='skynix'?.394:.635),-2.029-d,172,9,2.3],
 front:[0,.435+a*.49,2.056+d,22,7,2.86]
 })[name]
}
function studio(){
 const world=new T.Scene()
 world.background=new T.Color(0x172132)
 const floor=new T.MeshStandardMaterial({color:0x252b35,metalness:.33,roughness:.54})
 function part(g,m,y){
  const obj=new T.Mesh(g,typeof m==='number'?new T.MeshBasicMaterial({color:m}):m)
  obj.position.y=y;world.add(obj);return obj
 }
 const ground=part(new T.CircleGeometry(25,96),floor,-.028)
 ground.rotation.x=-Math.PI/2
 const deck=part(new T.CylinderGeometry(3.32,3.43,.101,128),new T.MeshStandardMaterial({color:0x303947,metalness:.31,roughness:.55}),-.055)
 deck.receiveShadow=ground.receiveShadow=true
 const c=document.createElement('canvas');c.width=16;c.height=512
 const t=c.getContext('2d'),fill=t.createLinearGradient(0,0,0,512)
 for(const [k,col] of [[0,'#090e16'],[.36,'#162132'],[.55,'#2b384b'],[.72,'#485669'],[.843,'#74808e'],[.86,'#2e3847'],[1,'#0d111b']])fill.addColorStop(k,col)
 t.fillStyle=fill;t.fillRect(0,0,16,512)
 for(const y of [425,430,488]){t.fillStyle=y===425?'#fff6dc':y===430?'#ff3346':'#929db1';t.fillRect(0,y,16,y===425?3:2)}
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 part(new T.CylinderGeometry(9,9,10,144,1,true),new T.MeshBasicMaterial({map:tex,side:T.BackSide}),4.96)
 for(const [r,w,m] of [[3.23,.016,0xbac7d7],[3.273,.03,0xe6253d],[2.911,.008,0x798492],[3.56,.022,0x111724]]){
  part(new T.RingGeometry(r,r+w,160),m,r>3.32?-.026:0).rotation.x=-Math.PI/2
 }
 // The same workshop you drive into on the street.
 const shop=interior('garage',true);shop.position.set(0,-.06,1.1);shop.visible=false;world.add(shop);world.userData.shop=shop
 world.add(new T.HemisphereLight(0xf1f6ff,0xbbc4d3,1.31))
 for(const [color,x,y,z,i] of [[0xfff6e9,4,7,3,2.13],[0xd9eaff,-4,3,-4,1.54],[0xffe4d8,2,2,-6,.45]]){
  const l=new T.DirectionalLight(color,i);world.add(l);l.position.set(x,y,z)
  if(x===4){
   l.castShadow=true;l.shadow.mapSize.set(1024,1024)
   Object.assign(l.shadow.camera,{left:-3.8,right:3.8,bottom:-3.8,top:3.8,near:.5,far:17})
   l.shadow.camera.updateProjectionMatrix();l.shadow.normalBias=.012;l.shadow.bias=-.00012
  }
 }
 return world
}

export function workshop({menu,prefs,audition,current,scene,renderer}){
 const cam=new T.PerspectiveCamera(33,1,.026,36)
 const zone=$('spinZone'),slider=$('previewAngle'),rows=[],buttons=[]
 let world,id,spec,car,active,tab,view,dest,from,pose,anim,fit,drag,swapping=false,dirty=false
 const rev=$('revBench'),lever=$('leverBench'),copy=$('copyCar')
 let revving=false,audible=0,motor
 function silence(){
  revving=false;audible=0;motor?.reset()
  rev.textContent='Hold to rev'
  state.gas=state.boost=0;state.rpm=910
 }
 function revStart(){
  motor=audition()
  if(!audible){state.rpm=910;state.gas=state.boost=0}
  revving=true;audible=1
 }
 const lift=()=>{revving=false}
 rev.onpointerdown=e=>{rev.setPointerCapture(e.pointerId);revStart()}
 rev.onpointerup=rev.onpointercancel=rev.onlostpointercapture=rev.onblur=lift
 rev.onkeydown=e=>{if([' ','Enter'].includes(e.key)&&!e.repeat)revStart()}
 rev.onkeyup=lift
 window.addEventListener('blur',()=>{if(dirty)silence()})
 function auditionFrame(dt){
  if(!audible)return
  if(!revving)audible=Math.max(0,audible-dt*.71)
  if(!audible){silence();return}
  const mix=(a,b,k)=>T.MathUtils.damp(a,b,k,dt)
  state.vehicle=id;state.tune=car.tune;state.turbo=prefs.turbo
  state.gas=mix(state.gas,+revving,18)
  state.rpm=mix(state.rpm,revving?6500:910,revving?1.74:3.15)
  state.lift=(id==='hatch'||fleet[id]?.voice==='hatch')&&state.rpm>4900?1:0
  state.boost=mix(state.boost,state.tune.turbo?state.gas*Math.max(0,(state.rpm-2150)/4350):0,state.tune.turbo===2?5:3.7)
  motor.update(state,false,dt)
  rev.textContent=(revving?'Release':'Hold to rev')+'  ·  '+Math.round(state.rpm)+' RPM'
 }
 lever.onclick=()=>{
  const engaged=lever.getAttribute('aria-pressed')!=='true'
  if(view!=='lever'){inspect(-1);move('lever')}
  state.handbrake=engaged
  lever.setAttribute('aria-pressed',String(engaged))
  lever.textContent=engaged?'Release handbrake':'Test handbrake'
  $('vehicleTitle').textContent='Handbrake'
  $('vehicleDetails').textContent=state.handbrake?'ENGAGED':'RELEASED'
  $('benchHint').textContent='Hold Space or the touch handbrake while driving to pull the lever.'
 }
 copy.onchange=()=>{
  if(!copy.value)return
  const source=copy.value
  const plate=spec[18]
  spec=specFor(source);spec[18]=plate
  sync();inspect(0);fit=1;swapping=false;copy.value=''
  $('benchHint').textContent='Copied the saved '+models[source]+' build. Your plate stays with this car. Save to keep the changes.'
 }
 function inspect(i){
  active=i
  const viewName=i<0||id==='bike'?'full':focus[i]
  move(viewName)
  $('vehicleTitle').textContent=i<0?models[id]:rows[i].firstChild.textContent
  $('vehicleDetails').textContent=i<0?'DRAG TO ROTATE':i===18?spec[i]||'FACTORY PLATE':$(fields[i]).selectedOptions[0].text
  $('benchHint').textContent=id==='bike'?'Changes apply to the Roadster only.':details[i]||tabs[tab][3]||'Select a part to inspect it. Drag the preview to orbit.'
  rows.forEach((row,n)=>row.classList.toggle('active',n===i))
 }
 function move(next){
  if(next!=='lever'){lever.setAttribute('aria-pressed','false');state.handbrake=false;lever.textContent='Test handbrake'}
  view=next
  dest=shot(view,id)
  dest.push(+(view==='engine'),+(view==='trans'),+(view==='brake'||view==='shock'))
  from=pose?.slice()||dest.slice()
  from[3]=dest[3]+((from[3]-dest[3]+540)%360-180)
  anim=0
  slider.value=dest[3]>180?dest[3]-360:dest[3]
  $('rotation').textContent=slider.value+'°'
 }
 function sync(){
  car.apply(spec)
  fields.forEach((key,i)=>rows[i].lastChild.value=spec[i])
  for(const b of $('swatches').children){
   const selected=spec[0]===+b.value
   b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))
  }
  price()
  $('garageCount').textContent=spec.filter(Boolean).length+' CHANGES'
  $('tuneReadout').hidden=id==='bike'
  const t=car.tune
  if(t){
   const stats=[[t.power*(1+t.boost)-1,.55,'Torque'],[1-t.shift,.56,'Shift time'],[t.grip-1,.09,'Grip'],[t.stop-1,.23,'Braking']]
   $('tuneReadout').replaceChildren(...stats.map(([n,limit,name])=>{
    const item=document.createElement('div')
    item.innerHTML=name+'<b>'+(n?(name==='Shift time'?'−':'+')+Math.round(100*n)+'%':'Stock')+'</b><i></i>'
    item.style.setProperty('--rate',Math.min(100,12+n/limit*88)+'%')
    return item
   }))
  }
 }
 // New parts cost coins once. Parts you have bought before stay yours.
 const cost=()=>wallet.quote(id,spec,specFor(id))
 function price(){const n=cost();$('saveParts').textContent=n?'Buy & fit  ·  '+money(n):'Save build →'}
 function change(i){
  const previous=spec.slice()
  spec[i]=i===18?plateText($(fields[i]).value):+$(fields[i]).value
  sync();inspect(i)
  swapping=!reduced.matches&&[1,5,6,7,8,9,10].includes(i)
  fit=swapping?0:1
  if(swapping)car.apply(previous)
 }
 fields.forEach((key,i)=>{
  const row=document.createElement('label')
  const input=document.createElement(i===18?'input':'select')
  const label=document.createElement('span')
  label.textContent=titles[i];row.htmlFor=key
  input.id=key;input.setAttribute('aria-label',titles[i])
  if(i===18){
   input.maxLength=12;input.placeholder='Factory';input.autocomplete='off'
   input.oninput=()=>{
    const old=input.value
    spec[i]=plateText(old);car.apply(spec)
    input.value=old.toUpperCase().replace(/[^A-Z0-9 -]/g,'')
    if(active!==i)inspect(i)
    $('vehicleDetails').textContent=spec[i]||'FACTORY PLATE'
    $('garageCount').textContent=spec.filter(Boolean).length+' CHANGES'
   }
  }else input.onchange=()=>change(i)
  input.onfocus=()=>{if(active!==i)inspect(i)}
  input.onpointerdown=()=>{if(active!==i)inspect(i)}
  row.append(label,input)
  rows.push(row)
 })
 function chooseTab(n){
  silence()
  rev.hidden=id==='bike'||(n!==1&&n!==3)
  lever.hidden=id==='bike'||n!==4
  $('copyRow').hidden=id==='bike'||n!==0||copy.disabled
  tab=n
  const [,name,every]=tabs[n],electric=fleet[id]?.voice==='electric',indices=every.filter(i=>!(electric&&i===15))
  $('swatches').hidden=n!==0
  $('benchName').textContent=id==='bike'?'Roadster · Equipment':name
  const ids=id==='bike'?[0,1,2,3]:indices
  $('benchFields').replaceChildren(...ids.map(i=>rows[i]))
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(n===i)))
  inspect(ids[0]);fit=1
 }
 tabs.forEach(([title],i)=>{
  const b=document.createElement('button')
  b.textContent=title;b.onclick=()=>chooseTab(i);b.dataset.category=title
  $('benchTabs').append(b);buttons.push(b)
 })
 $('customize').onclick=()=>{
  id=prefs.model;car=current();spec=specFor(id)
  const bike=id==='bike'
  copy.replaceChildren(new Option('Select saved car…',''),...Object.keys(models).filter(k=>k!=='bike'&&k!==id&&specFor(k).slice(0,18).some(Boolean)).map(k=>new Option(models[k],k)))
  if(copy.length===1)copy.options[0].text='No other builds yet'
  copy.disabled=copy.length===1
  const electric=fleet[id]?.voice==='electric'
  rows[5].firstChild.textContent=electric?'Motor':titles[5];rows[6].firstChild.textContent=electric?'Power boost':titles[6]
  rows[2].firstChild.textContent=bike?'Tail':'Spoiler'
  rows[3].firstChild.textContent=bike?'Equipment':'Side skirts'
  $('benchTabs').hidden=bike
  $('which').textContent=models[id]
  $('saveError').textContent=''
  const variants=electric?{induction:['Factory','Single inverter','Dual inverter']}:bike?{rims:options.rims.slice(0,4),wing:['Factory','Luggage rack','Top box'],kit:['Factory','Engine guards','Touring cases']}:
   id==='suv'?{kit:['Factory','Side steps','Trail armour','Trail fins','Carbon board'],nose:['Factory','Street guard','Trail guard','Rally guard'],wing:['Factory','Roof lip','GT wing','Roof kick','Touring blade','High wing','Wing delete']}:
   ['hatch','chimni','pravas','gadh'].includes(id)?{wing:['Factory','Roof lip','GT wing','Roof kick','Touring blade','High wing','Wing delete']}:{}
  fields.slice(0,-1).forEach((key,i)=>rows[i].lastChild.replaceChildren(...(variants[key]||options[key]).map((label,j)=>new Option(label,j))))
  $('swatches').replaceChildren(...[0,6,8,2,10,9,13,1,5,12,4,14,3,11,7].map(i=>{
   const b=document.createElement('button')
   b.className='swatch';b.value=i;b.title=paints[i];b.setAttribute('aria-label',paints[i])
   b.style.backgroundColor=i?colors[i]:factory[id]
   b.onclick=()=>{spec[0]=i;sync();inspect(0)}
   return b
  }))
  world??=studio();world.userData.shop.visible=!!document.body.dataset.visit
  wallet.keep(id,spec)
  world.add(car.root);car.previewMirrors?.(true)
  dirty=true
  pose=null;menu('shop');$('angleBar').hidden=false;sync();chooseTab(0)
 }
 function orbit(angle){
  angle=((angle+540)%360)-180
  slider.value=angle;$('rotation').textContent=Math.round(angle)+'°'
  dest[3]=from[3]=angle
 }
 slider.oninput=()=>orbit(+slider.value)
 zone.onpointerdown=e=>{zone.setPointerCapture(e.pointerId);drag=[e.clientX,+slider.value]}
 zone.onpointermove=e=>{if(drag)orbit(drag[1]-(e.clientX-drag[0])*245/zone.clientWidth)}
 zone.onlostpointercapture=()=>drag=null
 $('wideView').onclick=()=>inspect(-1)
 $('stock').onclick=()=>{spec=clean();sync();chooseTab(tab)}
 function close(save){
  if(!dirty)return
  if(save){
   const n=cost()
   if(!wallet.spend(n)){$('saveError').textContent='You need '+money(n-wallet.coins)+' more coins for this build.';return}
   wallet.keep(id,spec)
   car.apply(spec)
   try{localStorage.setItem('rlv-parts-'+id,JSON.stringify(spec))}
   catch{$('saveError').textContent='Save failed. Check browser storage or cancel to restore your previous build.';return}
  }else car.apply(specFor(id))
  silence()
  car.inspect?.(0,0,0,0,0,'full')
  scene.add(car.root);car.previewMirrors?.(false)
  $('angleBar').hidden=true
  dirty=swapping=false;menu('title')
 }
 $('saveParts').onclick=()=>close(true)
 $('discard').onclick=()=>close(false)
 const state={x:0,y:0,z:0,a:0,slope:0,roll:0,pitch:0,steer:0,spin:0,rearSpin:0,gas:0,brake:0,rpm:900,gear:1,wet:0,v:0,dents:[0,0,0,0],showroom:true}
 return dt=>{
  anim=reduced.matches?1:Math.min(1,anim+dt/.76)
  fit=reduced.matches?1:Math.min(1,fit+dt/.62)
  if(swapping&&fit>=.5){car.apply(spec);swapping=false}
  pose=dest.map((v,i)=>T.MathUtils.lerp(from[i],v,ease(anim)))
  const [x,y,z,a,b,span,hood,trans,pull]=pose
  auditionFrame(dt)
  state.handbrake=view==='lever'&&lever.getAttribute('aria-pressed')==='true'&&anim>.5
  car.update(state,view==='lever'||view==='dashboard',0,0,0,dt,.082)
  const pulse=fit===1?0:Math.sin(Math.PI*fit)**2
  car.inspect?.(ease(hood),ease(trans),ease(pull),view==='engine'||view==='trans'?pulse:0,view==='wheel'||view==='shock'||view==='brake'?pulse:0,view)
  const {left,top,width,height}=zone.getBoundingClientRect()
  const w=innerWidth,h=innerHeight
  const aspect=Math.max(.3,width/(height*.75))
  const dist=span*.5/Math.tan(cam.fov*rad*.5)*(view==='dashboard'||view==='lever'?Math.min(.56,1/aspect):Math.max(.53,1/aspect))
  cam.position.set(x+dist*sinD(a)*cosD(b),y+dist*sinD(b),z+dist*cosD(a)*cosD(b))
  cam.lookAt(x,y,z)
  const scale=Math.max(90,height*.75)/h
  cam.setViewOffset(w*scale,h*scale,w*scale/2-left-width/2,h*scale/2-top-height*.493,w,h)
  renderer.render(world,cam)
 }
}
const sinD=x=>Math.sin(x*rad),cosD=x=>Math.cos(x*rad)
