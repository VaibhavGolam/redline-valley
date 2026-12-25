import {level,spawn,sites} from '../Blackwater/network.mjs'
import {area,key} from '../Blackwater/regions.mjs'
import {marks} from '../Blackwater/map.mjs'
import {specFor} from '../parts.mjs'
import {wallet,money} from './wallet.mjs'
import {scoring} from './score.mjs'
import {ghostCar} from './ghost.mjs'
import {challenges} from './challenges.mjs'
import {puffs} from './forms.mjs'
import {sounds} from './sfx.mjs'
import {shops,styles} from './shops.mjs'
import {police} from './police.mjs'
import {breakables} from './traps.mjs'
import {racing} from './racing.mjs'
import {fares} from './fares.mjs'
const {abs,min,max,random,sin,cos}=Math
const $=id=>document.getElementById(id)
// Runs everything there is to do on the streets. `town` is false on the Konkan passes,
// which only score drifts and time runs against the ghost.
export function streetLife({scene,town,route,context,car,fmt,density,garage,home,settle,pin,cockpit}){
 let awardTimer,held=false,offer=null,half=0,ox=0,oz=0,shine=1,entered='',splash=0
 const toast=text=>{const e=document.createElement('div');e.textContent=text;$('toasts').append(e);setTimeout(()=>e.remove(),2600);while($('toasts').children.length>4)$('toasts').firstChild.remove()}
 const award=(title,text='',kind='')=>{const e=$('award');e.className=kind;e.firstElementChild.textContent=title;e.lastElementChild.textContent=text;e.hidden=false;clearTimeout(awardTimer);awardTimer=setTimeout(()=>e.hidden=true,3400)}
 const card=$('driftCard');let cardTimer
 const score=scoring({
  show(text,sub,kind,left=0){if(!card.hidden&&kind==='live'&&card.className==='done')return;clearTimeout(cardTimer);card.className=kind;card.hidden=false;card.firstElementChild.textContent=text;card.children[1].textContent=sub;card.style.setProperty('--left',left*100+'%');if(kind!=='live')cardTimer=setTimeout(()=>{card.hidden=true;card.className=''},1700)},
  hide(){if(card.className==='live')card.hidden=true},toast,level(n){sfx.level(n);card.animate([{scale:1.22},{scale:1}],{duration:220,easing:'ease-out'})}
 })
 let shown=wallet.coins
 wallet.watch(n=>{
  $('coins').textContent=money(n);if($('homeCoins'))$('homeCoins').textContent=money(n)
  if(n>shown){$('coins').classList.remove('up');void $('coins').offsetWidth;$('coins').classList.add('up')}
  shown=n
 })
 const sfx=sounds(context),fx=puffs(scene),ghost=ghostCar(scene)
 const hooks={
  hold(on){held=on;document.body.classList.toggle('scripted',on);if(on)cockpit(true);else cockpit(false)},
  car,paint:()=>car().paint,garage,height:(x,z)=>level(z,x),traffic:on=>density(on),settle,pin,
  after(at){if(at===1&&random()<.45)setTimeout(()=>{if(cops&&!cops.active&&!held)cops.raise(2,'Street racing reported')},5200)}
 }
 const cops=town?police(scene,{toast,award,sfx,fx}):null
 const quests=town?challenges(scene,{toast,award(a,b){award(a,b);sfx.star()}}):null
 const traps=town?breakables(scene,{toast,sfx,fx,police:cops}):null
 const shop=town?shops(scene,{sfx,fx,toast,award,police:cops,hooks,repaint(i){
  const id=car().id,spec=specFor(id);spec[0]=i
  try{localStorage.setItem('rlv-parts-'+id,JSON.stringify(spec))}catch{}
  wallet.keep(id,spec);car().apply(spec)
 }}):null
 const races=town?racing(scene,{toast,award,sfx,hooks,fmt}):null
 const lifts=town?fares(scene,{toast,award,sfx,hooks}):null
 if(cops)cops.busted=()=>{lifts.quit(P);home()}
 let P=null
 function enter(p){
  if(entered===key)return
  entered=key;quests.enter();shop.enter();traps.enter();races.enter();lifts.enter(p)
 }
 function blips(p){
  const list=marks.list;list.length=0
  for(const b of shop.list)list.push({x:b.q.x,z:b.q.z,entry:b.q.entry,name:styles[b.q.type].label,text:styles[b.q.type].icon,c:{garage:'#e32636',spray:'#ff9c1f',wash:'#2b95ea'}[b.q.type]})
  for(const q of races.list)list.push({x:q.x,z:q.z,name:q.name,text:'⚑',c:'#111a20',ink:'#ffb12e'})
  for(const q of quests.list)list.push({x:q.x,z:q.z,name:q.name,text:{trap:'◉',drift:'↻',jump:'▲'}[q.type],c:{trap:'#b97700',drift:'#c81f59',jump:'#1782ab'}[q.type],small:true,stars:wallet.stars(q.id)})
  for(const w of lifts.waiting)list.push({x:w.x,z:w.z,entry:w.q.entry,name:'Lift from '+w.q.name,text:'₹',c:'#1c7d4a'})
  if(races.current)for(const f of races.current.rivals)list.push({x:f.p.x,z:f.p.z,text:'',c:'#ff9c1f',live:true})
  const flash=Math.floor(performance.now()/220)%2
  for(const u of cops.units)if(u.mode!=='patrol'&&u.mode!=='leave')list.push({x:u.p.x,z:u.p.z,text:'',c:u.mode==='wreck'?'#6b747c':flash?'#ff3d4d':'#3d86ff',live:true})
  const s=cops.state;marks.zone=s.heat&&!s.seen&&s.last?{...s.last,r:75+s.heat*13}:null
 }
 const race=p=>{const next=races.prompt(p);return next&&cops.active?{text:'Shake off the police first',no:true}:next}
 function heat(){
  const {heat:n,seen}=cops.state,e=$('heat'),k=n+(seen?'s':'u')
  if(e.dataset.k===k)return
  e.dataset.k=k;e.hidden=!n;e.className=seen?'hot':'lost';e.innerHTML='<em>'+'★'.repeat(n)+'</em>'+'☆'.repeat(5-n)
 }
 return {
  toast,award,sfx,fx,ghost,cops,shop,races,lifts,traps,quests,score,
  get held(){return held},
  // Shops, a countdown or a race being set up keep the car still.
  get frozen(){return held||!!races&&(races.frozen||!!races.current?.building)},
  get racing(){return !!races?.current&&!races.current.done},
  begin(p){P=p;ox=p.x;oz=p.z;score.reset();fx.clear();p.dirt=p.dirt||0;if(town){enter(p);blips(p)}else ghost.begin(route)},
  arrive(trip,p){
   P=p;races.quit();lifts.quit(p);cops.arrive(trip,p);enter(p);ox=p.x;oz=p.z
   if(trip.from)toast('Welcome to '+(area?.name||'Blackwater Lake'))
  },
  quit(p){
   ghost.stop();score.reset();offer=null;$('prompt').hidden=true;$('award').hidden=true
   if(!town)return
   races.quit();lifts.quit(p||P);cops.quit();heat()
  },
  act(){if(offer?.act){const f=offer.act;offer=null;$('prompt').hidden=true;f()}},
  repairable:()=>!cops?.active&&!races?.current,
  // Once per 1/120 s of driving.
  step(p,dt,fleet){
   if(p.flat>0){p.flat-=dt;p.v*=1-dt*(abs(p.v)>14?.55:.06);p.lat+=sin(p.time*9)*dt*2.4}
   if(!town)return
   if(++half%2)return
   dt*=2
   cops.tick(p,dt,fleet);races.tick(p,dt)
  },
  // Once per drawn frame, before the camera is used. Returns true when it took the camera.
  frame(p,dt,cam,fleet,active){
   P=p
   if(p.shine>0)p.shine-=dt
   const mud=p.off&&abs(p.v)>4?dt*.022:p.wet>.3&&abs(p.v)>6?dt*.004:dt*.0006*min(1,abs(p.v)/10)
   p.dirt=min(1,(p.dirt||0)+(active?mud:0));car().soil?.(p.dirt)
   if(active){
    score.update(p,dt,fleet)
    if(p.contact&&town&&!cops.active){
     const {force}=p.contact,near=fleet.some(f=>f.mesh.visible&&Math.hypot(f.x-p.x,f.z-p.z)<6.5)
     if(near&&force>.3)cops.crime(force>.65?.9:.45,'Dangerous driving',p)
    }
    // Dust off the road and smoke from sliding tyres.
    splash-=dt
    if(splash<0&&p.skid&&!p.air){
     // Thick smoke rolls off the rear tyres, more at a bigger angle.
     splash=.026;const big=min(1,p.slip/.6),X=sin(p.a)*p.v+cos(p.a)*p.lat,Z=cos(p.a)*p.v-sin(p.a)*p.lat
     for(const s of [-1,1])fx.add({x:p.x-sin(p.a)*1.4+cos(p.a)*s*.8,y:p.y+.16,z:p.z-cos(p.a)*1.4-sin(p.a)*s*.8,vx:X*.22+random()*1.6-.8,vz:Z*.22+random()*1.6-.8,vy:.5+random()*.8,size:.5,grow:1.5+1.2*big,life:.8+random()*.7,drag:1.2,smoke:1,c:p.off?0xb59b76:0xe1e4e7,alpha:big*(p.wet>.4?.16:p.off?.32:.42)})
    }else if(splash<0&&abs(p.v)>7&&!p.air&&(p.off||p.slip>.2)){splash=.045;for(const s of [-1,1])fx.add({x:p.x-sin(p.a)*1.4+cos(p.a)*s*.8,y:p.y+.18,z:p.z-cos(p.a)*1.4-sin(p.a)*s*.8,vy:.5,vx:random()-.5,vz:random()-.5,size:.35,grow:1.5,life:.75,c:p.off?0xb59b76:0xe4e7e8,alpha:p.wet>.4?.1:p.off?.26:.3})}
   }
   const burn=active&&!p.air?p.burn||0:0
   const screech=max(burn>.2?burn:0,active&&!p.air&&(p.skid||p.slip>.2)?min(1,.25+p.slip*1.3):0)
   sfx.squeal(screech*(p.wet>.4?.4:1),p.off)
   if(burn>.25&&splash<-.0){
    splash=.022
    for(const s of p.vehicle==='bike'?[0]:[-1,1])fx.add({x:p.x-sin(p.a)*1.45+cos(p.a)*s*.8,y:p.y+.14,z:p.z-cos(p.a)*1.45-sin(p.a)*s*.8,vx:-sin(p.a)*2.4+cos(p.a)*s*(1.4+random()*2)+random()-.5,vz:-cos(p.a)*2.4-sin(p.a)*s*(1.4+random()*2)+random()-.5,vy:.5+random()*.9,size:.5,grow:1.7,life:1.3+random()*.9,drag:.9,smoke:1,c:p.off?0xb59b76:0xdfe3e6,alpha:burn*(p.wet>.4?.13:p.off?.24:.3)})
   }
   if(town){
    quests.update(p,ox,oz,score);ox=p.x;oz=p.z
    if(active){traps.update(p,dt);lifts.tick(p,dt)}
    blips(p);heat()
    const next=active&&!held?shop.prompt(p)||race(p)||lifts.prompt(p):null
    const text=next?.text||''
    offer=next
    const e=$('prompt');if(e.dataset.t!==text){e.dataset.t=text;e.hidden=!text;e.className=next?.no?'no':'';e.replaceChildren(...(next?.act?[Object.assign(document.createElement('kbd'),{textContent:'E'})]:[]),text)}
   }
   fx.update(dt)
   const own=town&&lifts.show(p,dt,cam,!active&&!held)
   return town?shop.update(dt,p,cam)||own:false
  },
  draw(p,dt,night,paused){if(town){cops.draw(p,night,held||paused);races.draw(p,dt,night,paused)}},
  silence(){sfx.siren(0);sfx.squeal(0)},
  label:()=>lifts?.label()||'',
  // Timed runs: the summit descents and the Konkan passes.
  timed(p){
   if(town){
    if(p.run){if(!ghost.running||p.run.start!==this.runs){this.runs=p.run.start;ghost.begin(key+'-descent')}ghost.sample(p.time-p.run.start,p)}
    else if(ghost.running&&!p.result)ghost.stop()
   }else if(ghost.running)ghost.sample(p.time,p)
  },
  finish(time,name,id){
   const gain=ghost.finish(time),first=gain===Infinity,best=wallet.best(id,time)
   const coins=wallet.earn((town?250:500)+(gain>0&&!first?200:0))
   award(name+'   '+fmt(time),(first?'Ghost saved. Race it next time':gain>0?'Ghost beaten by '+gain.toFixed(2)+' s':'Ghost ahead by '+(-(gain||0)).toFixed(2)+' s')+'   +'+money(coins),gain>0?'good':'')
   if(best)sfx.star()
  }
 }
}
