import * as T from 'three'
import {location,sign} from './sites.mjs'
import {angle,grade,at} from '../track.mjs'
import {district,valleys} from './valleys.mjs'
import {raceMap,raceHud} from './circuit.mjs'
import {rivals} from './rivals.mjs'
import {model} from '../traffic.mjs'
import {names} from './campaign.mjs'
import {transmissions,caches} from './intel.mjs'
import {clock} from './mission.mjs'
const $=id=>document.getElementById(id)
const km=n=>Math.abs(n)<1000?Math.round(Math.abs(n))+' m':(Math.abs(n)/1000).toFixed(2)+' km'
export function stageScene(scene){
 const grid=rivals(scene)
 let group
 function clear(){
  grid.clear()
  if(group){
   scene.remove(group)
   group.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}})
   group=null
  }
  $('storyHud').hidden=true;$('comms').hidden=true
 }
 function setup(state){
  clear()
  const {r,bots}=state,tail=r.kind==='tail'
  group=new T.Group();scene.add(group)
  const accent=(r.kind==='stop'||r.kind==='circuit')?'#ffba49':'#42ead2'
  const gate=new T.Group();group.add(gate)
  const label=sign(r.kind==='circuit'?'CHECKPOINT':r.marker||'FINISH',accent)
  label.position.y=4.94;gate.add(label)
  gate.position.set(...location(r.to));gate.rotation.y=angle(r.to)+(r.dir>0?Math.PI:0)
  const glow=new T.MeshBasicMaterial({color:accent})
  for(const side of [-1,1]){
   const post=new T.Mesh(new T.BoxGeometry(.2,5.6,.22),glow)
   post.position.set(side*4.83,2.7,0);gate.add(post)
  }
  const top=new T.Mesh(new T.BoxGeometry(9.9,.15,.24),glow);top.position.y=5.64;gate.add(top)
  const line=new T.Mesh(new T.BoxGeometry(9.72,.012,.64),glow)
  line.position.y=.046;line.rotation.x=r.dir*Math.atan(grade(r.to));gate.add(line)
  for(const b of bots)grid.assign(b,r)
  if(r.title==='The Collector'){
   const m=model('car',0xac5134);m.position.set(...location(r.to,-3.5));m.rotation.y=angle(r.to);m.rotation.order='YXZ';m.rotation.x=-Math.atan(grade(r.to));group.add(m)
  }
  $('storyHud').hidden=false
  let radioIndex=0,until=-1
  const script=transmissions[r.title]||[]
  const markers=r.kind==='roam'?caches.map(item=>{
   const m=sign('Search  /  '+item.site,'#48bffe')
   m.position.set(...location(item.s,0,4.4));m.rotation.y=angle(item.s)+Math.PI;group.add(m)
   return {m,...item}
  }):[]
  state.lineup=()=>{for(const b of bots)grid.draw(b,r,.62,0,0,true)}
  state.draw=(p,night,dt=0)=>{
   const fraction=1-state.remaining/r.length
   if(script[radioIndex]&&fraction>(radioIndex?.69:.21)){
    if(r.title==='Last pickup'||r.title==='Three in the mirror')state.radio?.((r.title==='Last pickup'?0:2)+radioIndex)
    const [who,text]=script[radioIndex++]
    $('comms').innerHTML='<div class="ucImage" style="background-position:'+who%3*50+'% '+Math.floor(who/3)*50+'%"></div><div><div class="ucTag">'+names[who]+' / Radio</div>'+text+'</div>'
    until=state.elapsed+5.8
   }
   $('comms').hidden=state.elapsed>until
   let search=''
   for(const item of markers){
    const d=item.s-p.s
    item.m.visible=Math.abs(d)<320&&!state.files.includes(item.file)
    if(item.m.visible&&Math.abs(d)<220)search=d< -23?'Reverse to search':Math.abs(d)<23?'Stop to search':'Search in '+km(d)
   }
   if(state.elapsed<state.foundUntil)search='Recovered / '+state.found+' +110 CR'
   group.visible=true
   gate.visible=r.kind==='circuit'||Math.abs(state.remaining)<460
   for(const b of bots)grid.draw(b,r,night,state.elapsed,dt,Math.abs(b.s-p.s)<300)
   $('trackName').textContent=valleys[district(p.s)][0].toUpperCase()+' VALLEY'
   $('dist').textContent=km(Math.max(0,r.length-state.remaining))+' / '+km(r.length)
   const remain=state.remaining
   const status={
    circuit:'P'+state.rank+' / '+(bots.length+1),
    race:'P'+state.rank+' / '+(bots.length+1),
    tail:(state.gap<12?'Back off':state.gap>110?'Close in':'Following')+' · '+Math.round(state.gap)+' m',
    stop:remain< -25?'Reverse to gate':remain<135?'Brake to stop':'Stop at gate',
    trial:'Time trial',roam:search||'Explore',
    delivery:'Damage '+Math.round(state.damage*100)+' / '+Math.round(r.maxDamage*100)+'%',
    escape:'Chase '+Math.round(state.pressure*100)+'%',
    drift:Math.floor(state.drift)+' / '+r.score+' pts'
   }[r.kind]
   const tip=Math.abs(p.side)>7&&!['circuit','roam'].includes(r.kind)?'Return to the main road':!state.started?'Accelerate to start':tail&&state.pressure>.05?'Cover at risk · '+Math.ceil(state.pressure*100)+'%':status
   $('storyObjective').textContent=r.kind==='circuit'?raceHud(state,p,gate):r.kind==='roam'?valleys[district(p.s)][3]+' / '+(p.s/1000).toFixed(2)+' km':r.title+'   /   '+km(remain)
   $('storyMetric').textContent=tip+(r.limit?'   ·   '+clock(Math.max(0,Math.ceil(r.limit-state.elapsed))):'')
   $('storyLine').style.width=(100*Math.max(0,Math.min(1,1-remain/r.length)))+'%'
   $('storyHud').classList.toggle('risk',state.pressure>.3||remain<135&&r.kind==='stop'||r.limit-state.elapsed<20)
  }
  state.markers=ctx=>{
   if(r.kind==='circuit')return raceMap(ctx,state)
   function dot(s,color){
    ctx.beginPath();ctx.arc(...at(s),9,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#102432';ctx.lineWidth=3;ctx.stroke()
   }
   for(const m of markers)if(m.m.visible)dot(m.s,'#48bffe')
   dot(r.to,accent)
   for(const b of bots)dot(b.s,tail?'#ffc338':r.police?'#45b5ff':'#fe5b4c')
  }
 }
 return {setup,clear,hide(){grid.clear();if(group)group.visible=false}}
}

