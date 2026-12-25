import {area,key,regions,townName,hop,xy} from './regions.mjs'
import {aerial,lay,disc as dial,thumbnail} from '../relief.mjs'
import {atlas} from './atlas.mjs'
import {sites,waters,roads,spawn,descent,nodes,checkpoints,district,extent,exits} from './network.mjs'
const {PI,hypot,max}=Math
const $=id=>document.getElementById(id)
import {X,Z} from './plan.mjs'
function closest(x,z){
 let nearest,best=Infinity
 for(const n of nodes){
  const d=(n.x-x)**2+(n.z-z)**2
  if(d<best){best=d;nearest=n}
 }
 return nearest
}
// One reverse shortest-path search when the pin changes. Missing a turn just
// changes the entry node into the tree, never the car's physical position.
export function directions(goal){
 const distance=new Float64Array(nodes.length).fill(Infinity)
 const next=new Array(nodes.length),queue=[goal],pending=new Set(queue)
 distance[goal.id]=0
 while(queue.length){
  const n=queue.shift()
  pending.delete(n)
  for(const e of n.links){
   const v=n===e.a?e.b:e.a,newDist=distance[n.id]+e.d
   if(newDist>=distance[v.id])continue
   distance[v.id]=newDist;next[v.id]=n
   if(!pending.has(v)){queue.push(v);pending.add(v)}
  }
 }
 return {next,distance}
}
function line(path,p){
 path.moveTo(p[0].x,p[0].z)
 for(const n of p)path.lineTo(n.x,n.z)
}
function draw(c,path,color,width){
 c.strokeStyle=color;c.lineWidth=width;c.stroke(path)
}
function disc(c,x,z,r,color){
 c.beginPath();c.arc(x,z,r,0,PI*2);c.fillStyle=color;c.fill()
}
// Icons for shops, races and challenges, and the area the police are searching.
// During a race, `race` holds the course and the closed side roads.
export const marks={list:[],zone:null,race:null}
// The town being driven to, and the place to reach there.
let trip=null
export const tripTo=()=>trip?.id||null
export function navigation(){
 const plan=new Path2D(),lake=new Path2D(),run=new Path2D()
 const streets=roads.reduce((km,r)=>{line(plan,r.path);return km+r.length/1000},0)
 line(run,descent.path)
 for(const polygon of waters){lake.moveTo(...polygon[0]);for(const [x,z] of polygon)lake.lineTo(x,z);lake.closePath()}
 // The same aerial picture feeds the home card, the minimap and the big map.
 const photo=aerial(area?key:'blackwater',()=>card())
 const ground=c=>{if(photo.naturalWidth)lay(c,photo,0,0,2*extent)}
 const spots=roads.flatMap(r=>r.path)
 function card(){
  thumbnail($('outline').getContext('2d'),spots.map(n=>n.x),spots.map(n=>n.z),ground,(c,px)=>{
   draw(c,plan,'#0d161c',6*px);draw(c,plan,'#fff6da',2.6*px);draw(c,run,'#ff4659',4.5*px)
  },{pad:.94})
 }
 $('direction').textContent='OPEN WORLD  /  3 × 3 KM'
 $('roadName').textContent=streets.toFixed(1)+' km of roads · Free roam'
 const panel=$('atlas'),canvas=$('worldMap')
 const mini=$('map').getContext('2d')
 $('atlasTitle').textContent=area?.name||'Blackwater Lake'
 canvas.setAttribute('aria-label','Map of all towns. Select any road to navigate.')
 $('findStart').textContent=descent.name+' start'
 let pinLabel=''
 card()
 let goal,tree,path,remaining,px,pz,player,way=[]
 function route(p){
  if(!goal)return
  px=p.x;pz=p.z
  let n=closest(px,pz)
  remaining=tree.distance[n.id]+hypot(px-n.x,pz-n.z)
  way=[];while(n){way.push(n);n=tree.next[n.id]}
  // The closest corner may lie just behind the car.
  if(way.length>1&&((way[0].x-px)*(way[1].x-way[0].x)+(way[0].z-pz)*(way[1].z-way[0].z)<0||hypot(way[0].x-px,way[0].z-pz)<5))way.shift()
  path=new Path2D();path.moveTo(px,pz);for(const n of way)path.lineTo(n.x,n.z)
 }
 function roadsAndPin(c){
  c.lineJoin=c.lineCap='round'
  if(marks.race){
   // Only the course counts now. Red bars mark the closed roads.
   draw(c,plan,'#0d161c',12);draw(c,plan,'#7c7a6e',5);draw(c,course(),'#231204',19);draw(c,course(),'#ff8a1f',12)
   c.beginPath();for(const q of marks.race.stops){c.moveTo(q.x+q.dz*14,q.z-q.dx*14);c.lineTo(q.x-q.dz*14,q.z+q.dx*14)}c.strokeStyle='#ff2f43';c.lineWidth=7;c.stroke()
   return icons(c)
  }
  draw(c,plan,'#0d161c',16);draw(c,plan,'#fff6da',8);draw(c,run,'#ffad41',9)
  for(const q of sites){disc(c,q.x,q.z,16,'#122738');disc(c,q.x,q.z,10,'#76dcff')}
  for(const e of checkpoints){disc(c,e.a.x,e.a.z,15,'#132028');disc(c,e.a.x,e.a.z,10,'#ffb455')}
  for(const e of exits){disc(c,e.x,e.z,24,'#0e2a1d');disc(c,e.x,e.z,17,'#58e08a')}
  if(marks.zone){c.beginPath();c.arc(marks.zone.x,marks.zone.z,marks.zone.r,0,PI*2);c.fillStyle='#ff30402e';c.fill();c.lineWidth=5;c.strokeStyle='#ff5463';c.stroke()}
  if(goal){
  c.lineJoin=c.lineCap='round'
  draw(c,path,'#112330',14);draw(c,path,'#4bf6e1',8)
  disc(c,goal.x,goal.z,18,'#082727')
  disc(c,goal.x,goal.z,11,'#4bf6e1')
  }
  icons(c)
 }
 function course(){
  const r=marks.race
  if(!r.line){r.line=new Path2D();line(r.line,r.path);if(r.loop)r.line.closePath()}
  return r.line
 }
 function icons(c){
  const turn=player?.a||0
  for(const q of marks.list){
   const r=(q.live?13:q.small?17:23)
   if(marks.race&&!q.live)continue
   if(player&&hypot(q.x-player.x,q.z-player.z)>330)continue
   c.beginPath();c.arc(q.x,q.z,r,0,PI*2);c.fillStyle=q.c;c.fill();c.lineWidth=q.live?3:4;c.strokeStyle=q.stars===3?'#ffd35c':'#fff';c.stroke()
   if(!q.text)continue
   // The map itself is drawn mirrored, so turn the letters upright.
   c.save();c.translate(q.x,q.z);c.rotate(-turn);c.scale(-1,-1);c.fillStyle=q.ink||'#fff';c.font='900 '+r*1.25+'px Segoe UI Symbol, Segoe UI, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(q.text,0,r*.06);c.textBaseline='alphabetic';c.restore()
  }
 }
 // The big map asks for this each time it draws.
 function state(){
  const ways=new Set()
  if(trip)for(let at=key;at!==trip.id;){const next=hop(at,trip.id).to;ways.add([at,next].sort().join());at=next}
  if(marks.race)course()
  return {key,hide,pass:chosen?.id,plan,run,path:goal?path:null,goal,trip,way:ways,player,marks:marks.race?marks.list.filter(q=>q.live):marks.list,zone:marks.zone,race:marks.race}
 }
 function paint(){
  const ways=trip&&hop(key,trip.id)
  $('pinText').textContent=marks.race?'Race on  ·  Side roads are closed':ways?(trip.label?trip.label+', ':'')+townName(trip.id)+'  ·  '+ways.count+(ways.count>1?' highways':' highway'):goal?(pinLabel||goal.links[0].name)+'  ·  '+(remaining/1000).toFixed(2)+' km':'Tap any road or place in any town'
  $('clearPin').disabled=!goal
  for(const id of ['findCity','findStart','landmarks','findLake'])if($(id))$(id).disabled=!!marks.race
  chart.redraw()
 }
 // A mountain pass is its own drive, reached from here with one button.
 let chosen=null
 const hide=new Set(),start=$('passStart')
 for(const b of document.querySelectorAll('#mapKey button'))b.onclick=()=>{const k=b.dataset.kind,off=!hide.delete(k);if(off)hide.add(k);b.setAttribute('aria-pressed',!off);chart.redraw()}
 start.onclick=()=>import('../loading.mjs').then(m=>m.loadRoad(chosen.id))
 function choose(q){
  chosen=q;start.hidden=!q
  if(q){$('pinText').textContent=q.name+'  ·  '+q.km.toFixed(1)+' km'+(q.circuit?' circuit':'  ·  climbs '+Math.round(q.rise)+' m');start.textContent='Drive '+q.name}
  chart.redraw()
 }
 const chart=atlas(canvas,{state,pass(q){if(!marks.race)choose(q)},tap(id,x,z,reach){
  if(marks.race)return
  choose(null)
  if(id!==key){
   const site=regions[id]?.places.map(([name,...uv])=>[name,...xy(uv)]).sort((a,b)=>hypot(a[1]-x,a[2]-z)-hypot(b[1]-x,b[2]-z))[0]
   return travel(id,site&&hypot(site[1]-x,site[2]-z)<reach*2+40?{x:site[1],z:site[2],label:site[0]}:{x,z})
  }
  const out=exits.find(q=>hypot(q.x-x,q.z-z)<reach*1.6)
  if(out)return travel(out.to)
  const mark=marks.list.filter(q=>q.name).sort((a,b)=>hypot(a.x-x,a.z-z)-hypot(b.x-x,b.z-z))[0]
  if(mark&&hypot(mark.x-x,mark.z-z)<reach)return pin(mark.entry||closest(mark.x,mark.z),mark.name)
  const place=sites.find(q=>hypot(q.x-x,q.z-z)<max(34,reach))
  if(place)pin(place.entry,place.name)
  else pin(closest(x,z))
 }})
 // Lead to the next tunnel until the chosen town is reached.
 function travel(id,to={}){
  trip=id===key?null:{id,...to}
  if(!trip)return pin(null)
  const next=hop(key,id).to,e=exits.find(q=>q.to===next)
  pin(e.route.path.findLast(n=>(n.x-e.x)*e.dx+(n.z-e.z)*e.dz<100),townName(id),true)
 }
 function pin(n,label='',onward=false){
  if(!onward)trip=null
  pinLabel=label
  tree=n?directions(n):null;goal=n
  route(player);paint()
 }
 // Set a waypoint from the side panel and show it.
 const show=(n,label)=>{pin(n,label);chart.look(key,(n.x+player.x)/2,(n.z+player.z)/2,max(1100,hypot(n.x-player.x,n.z-player.z)*1.5))}
 $('mapIn').onclick=()=>chart.zoom(1.7)
 $('mapOut').onclick=()=>chart.zoom(1/1.7)
 $('mapMe').onclick=()=>chart.look(key,player.x,player.z)
 $('mapAll').onclick=()=>chart.all()
 panel.onkeydown=e=>{
  const act={'+':()=>chart.zoom(1.5),'=':()=>chart.zoom(1.5),'-':()=>chart.zoom(1/1.5),'0':()=>chart.all(),Home:()=>chart.look(key,player.x,player.z),ArrowLeft:()=>chart.pan(-1,0),ArrowRight:()=>chart.pan(1,0),ArrowUp:()=>chart.pan(0,-1),ArrowDown:()=>chart.pan(0,1)}[e.key]
  if(act&&e.target.tagName!=='SELECT'){e.preventDefault();act()}
 }
 panel.addEventListener('close',()=>chart.close())
 new ResizeObserver(()=>chart.resize()).observe(canvas)
 $('findCity').onclick=()=>show(area?closest(spawn.x,spawn.z):closest(X(636),Z(660)),'Downtown')
 $('clearPin').onclick=()=>pin(null)
 $('findStart').onclick=()=>show(descent.path[0],descent.name+' start')
 if(area){
  const list=document.createElement('select')
  list.id='landmarks';list.setAttribute('aria-label','Route to landmark')
  list.add(new Option('Landmarks…',''))
  for(const [i,[name]] of area.places.entries())list.add(new Option(name,String(i)))
  list.onpointerdown=list.onfocus=()=>{
   if(list.dataset.full)return
   list.dataset.full=1
   for(const q of marks.list)if(q.name&&!q.small&&!q.name.startsWith('Lift'))list.add(new Option(q.name,'*'+q.name))
  }
  list.onchange=()=>{
   if(!list.value)return
   if(list.value[0]==='*'){const q=marks.list.find(q=>'*'+q.name===list.value);if(q)show(q.entry||closest(q.x,q.z),q.name);list.value='';return}
   const site=sites[+list.value]
   show(site.entry,site.name);list.value=''
  }
  ;($('findLake')||$('landmarks')).replaceWith(list)
 }else{
  const button=document.createElement('button');button.id='findLake';button.textContent='Waterfront';button.onclick=()=>show(closest(spawn.x,spawn.z))
  ;($('findLake')||$('landmarks')).replaceWith(button)
 }
 // Still on the way somewhere: carry on to the next tunnel.
 if(trip){
  player=spawn
  if(trip.id!==key)travel(trip.id,trip)
  else{const q=trip;trip=null;if(q.x!==undefined)pin(closest(q.x,q.z),q.label)}
 }
 let turn=0
 function update(p,notify){
  if(goal&&!trip&&hypot(p.x-goal.x,p.z-goal.z)<16){goal=null;notify('Waypoint reached')}
  if(goal&&hypot(p.x-px,p.z-pz)>6)route(p)
  $('trackName').textContent=district(p.x,p.z).toUpperCase()
  $('lap').textContent=p.run?descent.name+'   ·   '+(p.run.next-1)+' / 3 gates':p.road
  $('dist').textContent=(p.travel/1000).toFixed(2)+' km'
  // Redraw the minimap on alternate frames.
  if(turn++%2)return
  player=p
  dial(mini,p,p.a,.62,208,ground,roadsAndPin)
  mini.textAlign='center'
  mini.fillStyle='#121b23';mini.fillRect(75,363,210,49)
  mini.font='bold 25px Arial';mini.fillStyle=marks.race?'#ff8a1f':goal?'#4bf6e1':'white'
  mini.fillText(marks.race?'RACE':goal?(remaining/1000).toFixed(2)+' KM':'TAB  /  MAP',180,396)
 }
 // What lies ahead on the way to the pin.
 function ahead(){
  if(!goal||!way.length)return null
  const list=way.slice(0,60).map((n,i)=>({x:n.x,z:n.z,fork:n.links.length>2,road:i?n.links.find(e=>e.a===way[i-1]||e.b===way[i-1])?.name:''}))
  return {list,left:remaining,label:trip?'To '+townName(trip.id):pinLabel}
 }
 return {update,ahead,pin(n,label){player??=spawn;pin(n,label)},open(p){player=p;route(p);if(!panel.open)panel.showModal();chart.open(key,p.x,p.z);paint()},chart}
}
