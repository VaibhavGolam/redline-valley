const $=id=>document.getElementById(id)
import {ratings} from './fleet.mjs'
import {regions,area,key as areaId} from './Blackwater/regions.mjs'
import {loadRoad} from './loading.mjs'
import {blackwater,lakeOutline} from './track.mjs'
import {courses,routes,traceFor} from './routes.mjs'
const tabs=document.querySelectorAll('#home [data-page]')

function mapIcon(course){
 const points=course.circuit?lakeOutline:traceFor(course.key)
 const x=points.map(p=>p[0]),y=points.map(p=>p[1])
 const x0=Math.min(...x),y0=Math.min(...y)
 const w=Math.max(...x)-x0,h=Math.max(...y)-y0,k=Math.min(108/w,74/h)
 const icon=document.createElement('canvas')
 icon.width=128;icon.height=90
 const c=icon.getContext('2d')
 c.translate(64-w*k/2,45-h*k/2)
 c.lineCap=c.lineJoin='round'
 c.beginPath()
 for(const [u,v] of points)c.lineTo((u-x0)*k,(v-y0)*k)
 if(course.circuit)c.closePath()
 c.strokeStyle=course.linked?'#ffcc83':'#f7f4ec';c.lineWidth=4;c.stroke()
 c.fillStyle='#ff354b';c.beginPath();c.arc((x[0]-x0)*k,(y[0]-y0)*k,6,0,Math.PI*2);c.fill()
 icon.setAttribute('aria-hidden','true')
 return icon
}
export function initMenu(route,screen,menu){
 const roads=$('raceRoute')
 const picker=$('routePicker')
 document.body.classList.toggle('blackwater',blackwater)
 for(const [button,active] of [[$('blackwaterMode'),blackwater],[$('konkanMode'),!blackwater]]){
  button.setAttribute('aria-pressed',String(active))
 }
 if(!blackwater){
  try{sessionStorage.setItem('konkanRoute',route)}catch{}
  $('blackwaterMode').onclick=()=>loadRoad('harbor')
 }else{
  $('konkanMode').onclick=()=>picker.showModal()
  $('chooseRoute').setAttribute('aria-controls','atlas')
  $('chooseRoute').textContent='View world map   ↗'
  $('chooseRoute').onclick=()=>$('atlas').dispatchEvent(new Event('preview'))
 }
 if(!blackwater)$('chooseRoute').onclick=()=>{
  picker.showModal()
  picker.querySelector('.active')?.focus()
 }
 $('closeRoutes').onclick=()=>picker.close()
 if(blackwater){
  const towns=$('townSelect')
  for(const [id,region] of Object.entries(regions))towns.add(new Option(region.name,id))
  towns.add(new Option('Blackwater Lake · V23','blackwater'))
  towns.value=areaId
  towns.onchange=()=>loadRoad(towns.value)
 }
 $('routeName').textContent=blackwater?(area?.name||'Blackwater Lake'):routes.get(route).name
 for(const course of courses){
  const {name,road,rise,km,linked,circuit,variants}=course
  const row=document.createElement('div'),options=document.createElement('optgroup')
  options.label=name
  row.className='passRow'+(linked?' through':'')
  row.innerHTML='<div><strong></strong><small></small></div>'
  row.querySelector('strong').textContent=linked?'Karul ↔ Bhuibawada':name
  row.querySelector('small').textContent=km.toFixed(2)+' km   ·   '+(linked?'via Gaganbawada':circuit?'Sawantwadi':rise+' m rise   ·   '+road)
  row.prepend(mapIcon(course))
  for(const entry of variants){
   const {id,title,reverse}=entry
   const option=new Option(title,id)
   options.append(option)
   const button=document.createElement('button'),current=!blackwater&&id===route
   button.className='routecard'+(current?' active':'')
   button.dataset.route=id
   button.title=entry.label
   button.setAttribute('aria-pressed',String(current))
   button.setAttribute('aria-label',title)
   button.textContent=linked?entry.ends[0]+' first':circuit?'Circuit':reverse?'↘ Downhill':'↗ Uphill'
   button.onclick=()=>{
    if(current)return picker.close()
    $('routeHelp').textContent='Loading '+title+'…'
    for(const el of $('routes').querySelectorAll('button'))el.disabled=true
    loadRoad(id)
   }
   row.append(button)
  }
  roads.append(options)
  $('routes').append(row)
 }
 roads.value=route
 $('selectedVehicle').replaceChildren(...Array.from($('model').children,o=>o.cloneNode(true)))
 $('selectedVehicle').onchange=()=>{
  $('model').value=$('selectedVehicle').value
  $('model').onchange()
 }
 for(const [id,step] of [['prevCar',-1],['nextCar',1]])$(id).onclick=()=>{
  const list=$('selectedVehicle'),n=list.options.length
  list.selectedIndex=(list.selectedIndex+step+n)%n;list.onchange()
 }
 // Close the old panel first. Garage, settings and lobby own their button actions.
 for(const tab of tabs)tab.addEventListener('click',e=>{
  const from=screen(),to=tab.dataset.page
  if(from===to){e.stopImmediatePropagation();return}
  const back={driver:'cancelDriver',lobby:'leave',shop:'discard',settings:'back',quit:'reopen'}[from]
  if(back)$(back).click()
  if(to==='driver')menu('driver')
 },true)
 // Keep the scroll position visible on browsers that hide their native scrollbar.
 const list=$('options'),track=$('scrollTrack')
 function scrollMarker(){
  const {clientHeight,scrollHeight,scrollTop}=list
  track.hidden=scrollHeight<=clientHeight
  if(track.hidden)return
  track.firstChild.style.height=100*clientHeight/scrollHeight+'%'
  track.firstChild.style.transform='translateY('+100*scrollTop/clientHeight+'%)'
 }
 list.addEventListener('scroll',scrollMarker,{passive:true})
 new ResizeObserver(scrollMarker).observe(list)
 $('showCredits').onclick=()=>$('crew').showModal()
 $('closeCredits').onclick=()=>$('crew').close()
}

export function refreshVehicle(){
 const model=$('model').value
 $('selectedVehicle').value=model
 $('ratings').replaceChildren(...ratings(model).map((n,i)=>{
  const el=document.createElement('div'),name=['Speed','Launch','Grip'][i]
  el.innerHTML=name+'<i></i>';el.style.setProperty('--rate',n*10+'%');el.title=name+' '+n.toFixed(1)+' / 10'
  return el
 }))
 $('vehicleTitle').textContent=$('model').selectedOptions[0].text
 $('vehicleDetails').textContent='DRIVE CONFIGURATION / LIVE PREVIEW'
}

export function showPage(mode,running){
 $('layout').scrollTop=$('options').scrollTop=0
 for(const tab of tabs){
  const active=tab.dataset.page===mode
  tab.classList.toggle('active',active)
  if(active)tab.setAttribute('aria-current','page')
  else tab.removeAttribute('aria-current')
  tab.hidden=running&&!active
 }
 $('chooseRoute').hidden=running
 $('studioPreview').hidden=mode!=='driver'
 if(mode==='driver')$('studioPreview').dispatchEvent(new Event('fit'))
 if(mode==='title')$('routeDock').append($('course'))
 if(mode==='lobby')$('home').append($('course'))
 for(const button of $('routes').querySelectorAll('button'))button.disabled=running
 $('vehicleInfo').hidden=mode!=='settings'&&mode!=='shop'
 if(mode==='settings'||mode==='title')refreshVehicle()
 if(!blackwater)$('roadName').textContent=(mode==='lobby'?'PRIVATE RACE / ':'')+routes.get($('raceRoute').value).label
 $('routeHelp').textContent=''
}

export function raceDetails(route,config){
 $('raceVehicle').textContent=$('model').selectedOptions[0].text.replace(' · SUV','')
 $('raceType').textContent=routes.get(route).type.toUpperCase()+(route==='lake'?' · '+config.laps+(config.laps===1?' lap':' laps'):'')
 $('raceWeather').textContent=({'-1':'Dynamic',0:'Clear',0.48:'Rain',1:'Monsoon'})[config.weather]
 $('raceTime').textContent=String(Math.floor(config.hour)).padStart(2,'0')+(config.hour%1?':30':':00')
}
