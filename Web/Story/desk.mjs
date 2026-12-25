import {loop,streetRace} from './circuit.mjs'
import {navigation,nearestTown,chart} from './navigation.mjs'
import {towns,bays,townAt,nearestBay,landmarks} from './streets.mjs'
import {leads,investigate,collect,caches} from './intel.mjs'
import {key,requirements,names,chapters,actsFor,vehicles,jobs,endings,load,fresh,complete,decide,eligible,unlocked,territory,current} from './campaign.mjs'
import {valleys} from './valleys.mjs'
import {clock,instructions,place,mission,roam} from './mission.mjs'
import {height} from '../track.mjs'
import {horn} from '../traffic.mjs'
import {stageScene} from './scene.mjs'

const $=id=>document.getElementById(id)
const safe=str=>String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=value=>String(value).padStart(2,'0')
const tag=text=>'<div class="ucTag">'+text+'</div>'
const title=text=>'<div class="ucTitle">'+text+'</div>'
const para=text=>'<div class="ucCopy">'+text+'</div>'
const panel=text=>'<div class="ucBlock">'+text+'</div>'
const btn=(id,text,hot=false,disabled=false)=>'<button type="button" data-uc="'+id+'" class="'+(hot?'ucHot':'')+'" '+(disabled?'disabled':'')+'>'+text+'</button>'
const pic=i=>'<div class="ucImage" style="background-position:'+i%3*50+'% '+Math.floor(i/3)*50+'%" aria-label="'+names[i]+'" role="img"></div>'
const portrait=(i,label,sub)=>'<div class="ucHero">'+pic(i)+'<div class="ucLegend">'+tag(label)+title(names[i])+para(sub)+'</div></div>'
const row=(a,b)=>'<div class="ucRow"><div>'+a+'</div>'+b+'</div>'
const roles=['Undercover officer','Technical contact','Underground mechanic','The Ghost  /  Wolves','Kings  /  Silver','Reapers  /  Blackwood','Vipers  /  Redstone','Syndicate  /  Crown','Deputy police chief']
const km=r=>(r.length/1000).toFixed(2)+' km'
const time=r=>num(Math.floor(r.hour))+':'+num(Math.floor(r.hour*60)%60)
const modelName=id=>vehicles.find(v=>v[0]===id)?.[1]||'Sedan'
const types={stop:'Pickup',race:'Race',trial:'Time trial',delivery:'Transport',escape:'Pursuit',tail:'Surveillance',drift:'Drift',roam:'Cruise'}
function profile(r){
 const h=[],n=100
 for(let i=0;i<=n;i++)h.push(height(r.from+(r.to-r.from)*i/n))
 const lo=Math.min(...h),range=Math.max(...h)-lo
 const trace=h.map((y,i)=>i*4+','+(48-38*(y-lo)/Math.max(1,range)).toFixed(1)).join(' ')
 return '<div class="ucRoute">'+tag(valleys[r.region][0]+' Valley   /   '+km(r)+'   /   '+time(r)+'  '+(r.wet>.76?'Monsoon':r.wet?'Rain':'Clear'))+
  '<svg viewBox="0 0 400 56" aria-label="Road elevation"><polygon points="0,56 '+trace+' 400,56" fill="currentColor" opacity=".12"/><polyline points="'+trace+'" fill="none" stroke="currentColor" stroke-width="2"/></svg></div>'
}
export function changeRoad(route){
 location.replace(location.href.split('#')[0]+'#'+route)
 location.reload()
}
export function createStory({scene,begin,finish,select,menu,resume,film,player}){
 const root=$('storyPanel'),stage=stageScene(scene)
 const gps=navigation()
 let race,tour=roam,area=towns[0],parked=null
 let s=fresh(),disk=true,tab='brief',active=null,failed='',lastJob=-1,report='',pendingEnd=-1,leadIndex=0
 try{s=load(localStorage.getItem(key))}catch{disk=false}
 document.body.classList.add('undercover')
 select(s.car)
 function save(){
  try{localStorage.setItem(key,JSON.stringify(s));disk=true}catch{disk=false}
 }
 function go(id=-1,retry=false){
  const route=id===-3?race:id===-2?tour:current(s,id)
  if(!route||id>=0&&!unlocked(s,id))return
  if(route.kind==='drift'&&s.car==='bike'){tab='garage';report='Choose a car for the drift event.';render();return}
  parked=null
  if(id!==-2)gps.target(null,null)
  lastJob=id;failed=report='';tab='brief'
  const damage=Number(s.damage[s.car])||0
  active=id===-3?streetRace(route):mission(route,Math.max(0,s.heat-s.allies.length*5),damage)
  active.files=s.ending===null?s.files:caches.map(c=>c.file)
  film.silence();active.radio=film.radio
  stage.setup(active)
  begin(place(route,damage),route)
  if(!retry&&id===-1&&s.ch===0){
   active.lineup()
   film.begin(s.leg,()=>{})
  }
 }
 function release(){
  stage.clear();active=null;parked=null;$('roamTools').hidden=true;finish()
 }
 function tick(p,dt,audio){
  if(lastJob===-2){
   const item=collect(s,p)
   if(item){save();active.found=item.file;active.foundUntil=active.elapsed+4}
  }
  const result=active.tick(p,dt,()=>horn(audio,'car',.13))
  if(!result)return false
  if(result===true){
   if(lastJob===-3){
    s.records??={}
    const prior=s.records[area.i]
    if(!prior){s.cash+=600;s.rep+=10}
    s.records[area.i]=Math.min(prior||Infinity,active.elapsed)
    report=race.title+' won in '+active.elapsed.toFixed(2)+' s'+(prior?'':' / +600 CR / +10 REP')
    save()
   }else if(lastJob!==-2){
    const r=active.r
    complete(s,lastJob,p.damage);save()
    report=r.title+' complete   /   +'+(r.kind==='race'?'12 REP   ·   460 CR':'5 REP   ·   270 CR')+(lastJob>=0?' / '+r.after:'')
   }
   tab=lastJob===-3?'explore':lastJob>=0?'jobs':'brief'
  }else failed=result
  const ending=result===true&&lastJob===-1&&s.ch===0&&s.pending
  release()
  if(ending)film.begin(2,()=>menu('story'))
  else menu('story')
  return true
 }
 function split(img,body){return '<div class="ucSplit">'+img+'<div class="ucBody">'+body+'</div></div>'}
 function summary(r){
  if(r.kind==='circuit')return panel(tag('Street race / '+km(r))+para(r.line))
  return panel(tag(types[r.kind]+(r.limit?'   /   '+clock(r.limit):''))+para(instructions(r))+profile(r))
 }
 function art(i){return portrait(i,'Contact '+num(i+1),roles[i])}
 function brief(){
  if(active||failed){
   const r=active?.r||(lastJob===-3?race:lastJob===-2?tour:current(s,lastJob))
   return split(art(r.who),tag(active?'Paused':'Try again')+title(r.title)+para(failed||r.line||'Stop by a blue marker to recover evidence. Check the case file for locations.')+summary(r)+
    (active?btn('resume','Resume   ▶',true):'')+btn('retry','Restart run',!active)+btn('abort','Return to safehouse'))
  }
  if(s.ending!==null){
   const e=endings[s.ending]
   return split(art(e[3]),tag('Case closed  /  '+num(Number(s.ending)+1)+' of 03')+title(e[0])+para(e[2])+panel(tag('Alex Carter  /  Final report')+para(s.files.length+' files secured. '+s.allies.length+' crews allied. '+s.rep+' reputation.'))+btn('files','Read case file')+btn('new','New investigation'))
  }
  const last=s.last?'<div class="ucLast">'+safe(s.last)+'</div>':''
  if(s.ch===15){
   if(pendingEnd!==-1){
    const [label,action,text,id]=endings[pendingEnd]
    return split(art(id),tag('Final decision')+title(label)+para(action+' and close the case. This locks your ending for this save.')+btn('confirm',action,true)+btn('brief','Reconsider'))
   }
   return split(art(0),tag('Final decision')+title('Who gets the drive?')+last+endings.map(([name,action],i)=>btn('end-'+i,action+' · '+(eligible(s)[i]?name:i===0?'Needs 10 files':'Needs 2 alliances'),i===0,!eligible(s)[i])).join('')+para('Side jobs are still available before you decide.'))
  }
  const c=chapters[s.ch]
  if(s.pending){
   const who=[1,3,4,5,6][[0,2,6,8,11].indexOf(s.ch)]
   return split(art(who),tag('Decision  /  '+c.title)+last+title(c.question)+c.choices.map((o,i)=>btn('choice-'+i,o.label+'<span>'+[o.ally!==false?'Alliance':'',o.file?'Evidence':'',o.heat>0?'Suspicion ↑':'Suspicion ↓'].filter(Boolean).join(' · ')+'</span>')).join(''))
  }
  const r=current(s)
  return split(art(r.who),tag('Chapter '+num(s.ch+1)+'   /   '+actsFor(s.ch))+title(c.title)+last+
   '<div class="ucLine">'+tag(names[r.who]+'   /   '+r.title)+para('“'+r.line+'”')+'</div>'+summary(r)+
   btn('start',(s.ch||s.leg?'Start run':'Begin story')+'   ▶ <span>'+modelName(s.car)+'</span>',true))
 }
 function garage(){
  const cost=Math.ceil((s.damage[s.car]||0)*500)
  return split(art(2),tag('Safehouse  /  '+s.cash+' CR')+title('Garage')+para('Jake saves your car and repairs between runs. A failed run costs nothing.')+
   vehicles.map(([id,name,rep,cost],i)=>{
    const owned=s.owned.includes(id)
    return row(name,btn('car-'+i,id===s.car?'Selected':owned?'Drive':rep>s.rep?rep+' REP':cost+' CR',id===s.car,!owned&&(s.rep<rep||s.cash<cost)))
   }).join('')+btn('fix',cost?'Repair  ·  '+cost+' CR':'No repairs needed',false,!cost||s.cash<cost)+btn('custom','Customize '+modelName(s.car)))
 }
 function side(){
  return split(art(2),tag('District events')+title('Side jobs')+para('Progress through the case for new territory. Win races to earn reputation and trust.')+
   jobs.map(([n,t,...runs],i)=>{
    const r=current(s,i),available=r&&unlocked(s,i)
    const reason=!r?'Complete':n>territory(s)?'Locked':s.trust[n]<t?t+' trust':available?'Start ▶':requirements[i]+' REP'
    return row(tag(valleys[n][0]+'  /  '+(r?km(r):'Done'))+runs[0].title+(runs.length>1?' · '+s.side[i]+'/'+runs.length:''),btn('job-'+i,reason,!!available,!available))
   }).join(''))
 }
 function review(){
  const [unlock,name,question,answers]=leads[leadIndex]
  return split(art(1),tag('Evidence review   /   Ryan Miller')+title(name)+para(question)+answers.map((a,i)=>btn('answer-'+i,a)).join('')+btn('files','Back to case file'))
 }
 function files(){
  return '<div class="ucBody ucWide">'+tag('Intelligence  /  '+s.files.length+' files')+title('Case file')+
   '<div class="ucGrid">'+valleys.map(([name,crew,boss],i)=>'<div>'+pic(i+3)+tag(name+' Valley')+para(crew+'<br>'+boss)+tag(s.trust[i]+' trust  /  '+(s.allies.includes(crew)?'Ally':territory(s)>=i?'Contact':'Unknown'))+'</div>').join('')+'</div>'+
   (!active?panel(tag('Chapter 01   /   Film archive')+['Last shift','North ridge','Pine checkpoint'].map((label,i)=>row(label,btn('watch-'+i,'Replay',false,s.ch===0&&s.leg<i))).join('')):'')+
   (s.ending===null?leads.map(([unlock,name,,,,file],i)=>s.ch>=unlock&&!s.files.includes(file)?row(tag('Open lead')+name,btn('lead-'+i,'Investigate',true)):'').join(''):'')+
   panel(tag('Evidence locker')+s.files.map((f,i)=>row(num(i+1)+'  /  '+safe(f),'')).join('')+(!s.files.length?para('Recover the drive to open the first file.'):'') )+
   (s.ending===null?panel(tag('Field evidence')+para('Explore the pass and stop within 23 m of the blue markers to recover files. Each find pays 110 CR.')+caches.map((item,i)=>row(valleys[i][0]+' / '+item.site,s.files.includes(item.file)?'Recovered':(item.s/1000).toFixed(2)+' km')).join('')):'')+
   (s.history.length?panel(tag('Decisions')+s.history.map(([t,o])=>row(safe(t),safe(o))).join('')):'')+
   panel(tag('Campaign')+chapters.map((c,i)=>row(num(i+1)+'   '+(i<=s.ch?c.title:actsFor(i)),i<s.ch?'Cleared':i===s.ch?'Active':'Locked')).join(''))+(!active?btn('new','Reset story progress'):'')+'</div>'
 }
 function atlas(){
  const here=active?player():null
  const choices=towns.map(t=>btn('zone-'+t.i,valleys[t.i][0],t===area)).join('')
  return '<div class="ucBody ucAtlas">'+tag('Free roam   /   18 km mountain pass')+
   '<div class="ucTabs">'+choices+'</div><div class="ucMapSplit"><div>'+chart(area,here,gps.town===area?gps.route:[],gps.town===area?gps.dest:null)+
   tag('North up   /   Gold bridges   /   ★ '+landmarks[area.i])+'</div><div class="ucLegendBox">'+title(valleys[area.i][3])+
   para(active?'Choose a destination for directions. Slow to walking pace inside the marked bay and press E or tap Park.':'Choose a destination and drive there. You can turn at intersections, cross the river or stay on the pass to reach another town.')+
   bays.map((b,i)=>btn('gps-'+i,'<span style="color:'+b.color+'">'+b.icon+'</span> '+(b.id==='club'?valleys[area.i][1]+' club':b.name)+(gps.town===area&&gps.dest===b?' <small>Selected</small>':''))).join('')+
   (active?btn('resume','Resume driving',true):btn('drop','Drive in '+valleys[area.i][3],true)+btn('grid','Street race / '+km(loop(area))+(s.records?.[area.i]?' / '+Number(s.records[area.i]).toFixed(2)+' s':' / 600 CR')))+'</div></div></div>'
 }
 function park(){
  const p=player(),t=townAt(p.s),bay=nearestBay(t,p)
  if(active?.r.kind!=='roam'||!bay||Math.abs(p.v)>1.66)return
  parked=bay;area=t;p.v=p.lat=p.yaw=p.steer=p.gas=0
  s.damage[s.car]=Math.min(.42,p.damage)
  if(bay.id==='garage')tab='garage'
  else if(bay.id==='police'){tab='files';s.heat=Math.max(0,s.heat-3)}
  else if(bay.id==='club'){tab='meet'}
  else if(bay.id==='hospital'){tab='service'}
  else tab='service'
  save();menu('story')
 }
 function service(){
  if(tab==='meet')return split(art(area.i+3),tag(valleys[area.i][1]+'   /   '+valleys[area.i][3])+title('Race club')+para('Meet the local drivers. Leave free roam to enter a race or pick a side job.')+btn('grid','Start street race',true)+btn('raceClub','Side jobs'))
  const med=parked.id==='hospital'
  return split(art(med?1:2),tag(valleys[area.i][3])+title(parked.name)+para(med?'Rest at the clinic to take the heat off your trail.':'The service crew can repair your car and check the tyres. Any damage is cleared before you leave.')+
   btn('serve',med?'Rest  /  5 less suspicion':'Service car  /  50 CR',true,!med&&s.cash<50))
 }
 function depart(){
  const p=player()
  p.vehicle=s.car;p.damage=s.damage[s.car]||0
  if(!p.damage)p.dents.fill(0)
  p.a=parked.z>0?Math.PI:0;p.v=p.lat=p.yaw=0;p.gear=1;p.reverseHold=0
  parked=null;tab='brief';report='';gps.target(null,null);resume()
 }
 $('park').onclick=park
 $('cityMap').onclick=()=>{
  if(active?.r.kind!=='roam')return
  area=nearestTown(player());tab='atlas';menu('story')
 }
 function render(){
  stage.hide();$('roamTools').hidden=true
  if(!active&&!failed&&s.ch===15&&s.ending===null&&tab==='jobs'&&lastJob>=0)report=report||'Return to the briefing to choose your ending.'
  const tabs=[['brief','Mission'],['explore','Free roam'],['jobs','Side jobs'],['garage','Garage'],['files','Case file']]
  const crew=chapters[s.ch]?.crew??4
  const meta=[['Reputation',s.rep],[valleys[crew][0]+' trust',s.trust[crew]],['Suspicion',s.heat+'%'],['Evidence',s.files.length],['Allies',s.allies.length]]
  const heading='<div class="ucHead"><div class="ucLogo">VALLEY RUN <span>UNDERCOVER</span></div><div class="ucActions">'+btn('resetStory','Reset story')+btn('exit','← Redline Valley')+'</div></div>'
  const resetPrompt='<dialog class="ucReset" aria-labelledby="ucResetTitle" aria-describedby="ucResetDetail">'+
   tag('Story mode')+'<h2 id="ucResetTitle" class="ucTitle">Reset story?</h2>'+
   '<p id="ucResetDetail" class="ucCopy">You’ll return to Chapter 1 and lose your story progress on this browser, including choices, evidence, cars, credits and race records. Free drive and settings stay unchanged. This cannot be undone.</p>'+
   '<div class="ucActions">'+btn('keep','Keep my save',true)+btn('erase','Reset to Chapter 1')+'</div></dialog>'
  const status='<div class="ucStats">'+meta.map(([label,v])=>'<div>'+tag(label)+'<div>'+safe(v)+'</div></div>').join('')+'</div>'
  const open=s.ending===null&&leads.some(([u,,,,,f])=>s.ch>=u&&!s.files.includes(f))
  if(open)tabs[4][1]+=' +'
  const nav='<div class="ucTabs">'+tabs.map(([id,name])=>btn(id,name,id===tab,!!(active||failed))).join('')+btn('options','Settings')+'</div>'
  const card=tab==='meet'||tab==='service'?service():tab==='explore'||tab==='atlas'?atlas():tab==='review'?review():tab==='garage'?garage():tab==='jobs'?side():tab==='files'?files():brief()
  root.innerHTML='<div class="ucWrap">'+heading+status+nav+
   (parked?btn('depart','Leave '+parked.name+'  /  Return to car',true):'')+
   (report?'<div class="ucReport">'+safe(report)+'</div>':'')+card+
   '<div class="ucFoot">'+tag(disk?'Single player   /   Autosaves on this browser':'Storage blocked · Progress lasts for this session')+(!active&&!failed?btn('cruise','Explore all 18 km  →'):'')+'</div></div>'+resetPrompt
  root.scrollTop=0
  if(tab==='explore'||tab==='atlas')root.scrollTop=Math.max(0,root.querySelector('.ucAtlas').offsetTop-54)
 }
 function escape(){
  if(root.querySelector('.ucReset[open]'))return root.querySelector('.ucReset').close()
  if(parked)depart()
  else if(active){tab='brief';resume()}
  else{failed='';tab='brief';report='';pendingEnd=-1;render()}
 }
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-uc]')
  if(!button||button.disabled)return
  const [action,value]=button.dataset.uc.split('-'),i=Number(value)
  if(action==='resetStory'||action==='new')return root.querySelector('.ucReset').showModal()
  if(action==='keep')return root.querySelector('.ucReset').close()
  if(action==='erase'){
   const dialog=root.querySelector('.ucReset')
   if(!dialog.open)return
   dialog.close()
   if(active)release()
   s=fresh();tab='brief';pendingEnd=-1;lastJob=-1;failed=''
   race=null;tour=roam;area=towns[0];gps.target(null,null)
   select(s.car);save()
   report=disk?'Story reset. Choose Begin story to play Chapter 1.':'Storage unavailable. Story reset for this session only.'
   return menu('story')
  }
  report=''
  if(action==='exit'){
   let route='up'
   try{route=sessionStorage.getItem('uc.return')||route}catch{}
   changeRoad(['up','down','lake'].includes(route)?route:'up');return
  }
  if(action==='options')return menu('settings')
  if(action==='resume'){tab='brief';return resume()}
  if(action==='serve'&&parked){
   if(parked.id==='hospital')s.heat=Math.max(0,s.heat-5)
   else if(s.cash>=50){s.cash-=50;s.damage[s.car]=0}
   save();return depart()
  }
  if(action==='grid'){
   if(active)release()
   race=loop(area);go(-3);return
  }
  if(action==='raceClub'){release();tab='jobs'}
  if(action==='depart')return depart()
  if(action==='zone'){area=towns[i];gps.target(null,null)}
  if(action==='gps'){
   gps.target(area,bays[i])
   if(active){tab='brief';return resume()}
  }
  if(action==='drop'){
   if(gps.town!==area)gps.target(area,bays[0])
   tour={...roam,from:area.s-area.w+32,title:valleys[area.i][3],region:area.i}
   tour.length=tour.to-tour.from
   return go(-2)
  }
  if(action==='retry')return go(lastJob,true)
  if(action==='abort'){failed='';if(active)release();tab=lastJob>=0?'jobs':'brief'}
  if(action==='start')return go()
  if(action==='cruise'){tour=roam;gps.target(null,null);return go(-2)}
  if(action==='job')return go(i)
  if(action==='custom')return $('customize').click()
  if(action==='watch'&&!active){
   if(i===1){const trailer=mission(chapters[0].runs[1],0);stage.setup(trailer);trailer.lineup()}
   film.begin(i,()=>{stage.clear();render()});return
  }
  if(action==='lead'){tab='review';leadIndex=i}
  if(action==='answer'){
   if(investigate(s,leadIndex,i)){save();tab='files';report='New evidence   /   '+leads[leadIndex][5]}
   else report='Check the details again. That entry does not match.'
  }
  if(action==='choice'){decide(s,i);save()}
  if(action==='end'&&eligible(s)[i])pendingEnd=i
  if(action==='confirm'&&eligible(s)[pendingEnd]){s.ending=pendingEnd;pendingEnd=-1;save()}
  if(action==='car'){
   const [id,,rep,price]=vehicles[i]
   if(!s.owned.includes(id)){
    if(s.rep<rep||s.cash<price)return
    s.cash-=price;s.owned.push(id)
   }
   s.car=id;select(id);save()
  }
  if(action==='fix'){
   const cost=Math.ceil((s.damage[s.car]||0)*500)
   if(s.cash>=cost){s.cash-=cost;s.damage[s.car]=0;save()}
  }
  if(['brief','garage','jobs','files','explore'].includes(action)){tab=action;pendingEnd=-1}
  render()
 })
 return {get job(){return active?.r},render,tick,escape,reset:()=>go(lastJob,true),draw(p,n,dt){
  active.draw(p,n,dt)
  const line=gps.update(p,active.r.kind==='roam')
  if(line&&(!active.foundUntil||active.elapsed>active.foundUntil))$('storyMetric').textContent=line
 },markers:ctx=>active.markers(ctx),streets:(ctx,p)=>gps.mini(ctx,p)}
}
