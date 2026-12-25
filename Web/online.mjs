import {raceDetails} from './menu-ui.mjs'
import {banner} from './course.mjs'
import {connectRace} from './peer-race.mjs'
import {at,angle,grade,height,L,ghat} from './track.mjs'
import {start,wrap,follow} from './drive.mjs'
import {vehicle} from './car.mjs'
import {bike} from './bike.mjs'
const $=id=>document.getElementById(id)
import {loadRoad,waitForRoom} from './loading.mjs'
const info=t=>$('info').textContent=t
import {models} from './parts.mjs'
const vehicleName=id=>models[id].toUpperCase()
import {routes,roomRoutes} from './routes.mjs'
const summary=c=>(c.route==='lake'?'Moti Talav · '+c.laps+' lap'+(c.laps>1?'s':''):routes.get(c.route).title)+' · '+({'-1':'Dynamic',0:'Clear',0.48:'Rain',1:'Monsoon'}[c.weather])+' · '+Math.floor(c.hour)+':'+(c.hour%1?'30':'00')
export function multiplayer({scene,prefs,route,menu,begin,stop,sound,fmt,pauseChanged}){
 const local=['127.0.0.1','localhost','redline-valley.localhost'].includes(location.hostname)
 if(local)$('invite').textContent='COPY ROOM CODE'
 const models=new Map()
 let announced=false,socket,room,remote,clock=0,lag=Infinity,active=false,elapsed=0,target,q,last=0,localDistance=0
 const config=()=>({route,seed:crypto.getRandomValues(new Uint32Array(1))[0],cycle:+prefs.cycle,weather:+prefs.weather,hour:+prefs.hour,laps:+$('laps').value})
 let endWait
 function close(){
  endWait?.()
  socket?.close();socket=null;room=null
  if(remote)scene.remove(remote.root)
  active=false;$('raceHud').hidden=$('countdown').hidden=true
 }
 function open(msg=''){
  close();menu('lobby');info(msg)
  $('roomTitle').textContent='Multiplayer'
  raceDetails(route,config())
  $('lapChoice').hidden=ghat
  $('setup').hidden=false;$('seats').hidden=true
  $('leave').textContent='← Back to menu'
  if(location.protocol==='file:')info('Open the hosted game link to race online.')
 }

 $('raceRoute').value=route
 $('raceRoute').onchange=()=>{
  sessionStorage.setItem('rlvLobby','1')
  loadRoad($('raceRoute').value)
 }
 $('online').onclick=()=>open()
 $('leave').onclick=()=>{close();menu('title')}
 $('invite').onclick=async()=>{
  const text=local?room.code:location.href.split('#')[0]+'#'+room.config.route+'\nRoom code · '+room.code
  try{await navigator.clipboard.writeText(text);info(local?'Code copied. Both players need Redline Valley V28.':'Link and code copied. Send both to your friend.')}catch{info(text)}
 }
 $('ready').onclick=()=>{sound();socket?.ready()}
 function lobby(r){
  endWait?.()
  const was=active,frozen=!!room?.pausedAt
  room=r
  const mine=r.players[r.index],other=r.players[1-r.index]
  if(was&&mine.time!==null&&!announced){announced=true;banner('Finish',fmt(mine.time/1000))}
  if(r.start){
   if(!active){
    announced=false;active=true;last=localDistance=0
    if(!models.has(other.model))models.set(other.model,other.model==='bike'?bike(scene):vehicle(scene,other.model,false))
    remote=models.get(other.model)
    if(!remote.root.parent)scene.add(remote.root)
    remote.apply(other.spec);remote.root.visible=true
    q=start();q.side=r.index?2.15:-2.15;q.vehicle=other.model
    target=[0,q.side,q.a,0,0,0]
    begin(r.config,r.index)
   }
   if(frozen!==!!r.pausedAt){
    elapsed=((r.pausedAt||Date.now()+clock)-r.start)/1000
    pauseChanged(!!r.pausedAt)
   }
   return
  }
  if(was){
   active=false;scene.remove(remote.root);stop()
   $('raceHud').hidden=$('countdown').hidden=true
  }
  $('setup').hidden=true;$('seats').hidden=false
  $('raceCode').textContent=r.code;$('conditions').textContent=summary(r.config)
  $('leave').textContent='← Leave room'
  const result=mine.time!==null
  $('roomTitle').textContent=result?(mine.time===other.time?'Tie':mine.time<other.time?'You won':'2nd place'):'Race room'
  $('roster').textContent=[mine,other].map((a,i)=>!a?'Waiting for a friend…':(i?'Friend':'You')+'  ·  '+vehicleName(a.model)+'  ·  '+(a.time!==null?fmt(a.time/1000)+'  ·  ':'')+(a.ready?'Ready':'Waiting')).join('\n')
  $('ready').textContent=mine.ready?'CANCEL READY':result?'REMATCH':'READY'
  info(was&&!other?'Your friend disconnected. Share the same code to restart.':'Both drivers must be ready. Traffic and collisions between players are off.')
 }
 function connect(code){
  if(location.protocol==='file:')return info('Use the online link for multiplayer.')
  if(code&&roomRoutes.get(code[0])!==route){
   sessionStorage.setItem('redlineJoin',code)
   loadRoad(roomRoutes.get(code[0]));return
  }
  close();info('Connecting…');lag=Infinity
  endWait=waitForRoom(code?'Joining private race':'Creating private room',()=>open('Connection cancelled.'))
  clock=0
  socket=connectRace({code,config:config(),model:prefs.model},{
   room:lobby,move:data=>{target=data},
   error:reason=>{if(active)stop();open(reason)},
   clock:(sent,t)=>{const ping=Date.now()-sent;if(ping<lag){lag=ping;clock=t-sent-ping/2}}
  })
 }
 $('create').onclick=()=>connect('')
 $('join').onclick=()=>{
  const code=$('code').value.trim().toUpperCase()
  if(!roomRoutes.has(code[0])||!/^[A-Z][A-HJ-NP-Z2-9]{6}$/.test(code))return info('Enter the seven-character room code.')
  connect(code)
 }
 $('code').onkeydown=e=>{if(e.key==='Enter')$('join').click()}
 $('laps').onchange=()=>raceDetails(route,config())
 try{
  if(sessionStorage.getItem('rlvLobby')){sessionStorage.removeItem('rlvLobby');open()}
  const code=sessionStorage.getItem('redlineJoin')
  if(code){sessionStorage.removeItem('redlineJoin');open();$('code').value=code;$('join').click()}
 }catch{}
 function tick(p){
  if(!active)return true
  elapsed=(Date.now()+clock-room.start)/1000
  const done=room.players[room.index].time!==null
  $('countdown').hidden=elapsed>1||done
  $('countdown').textContent=done?'FINISHED':elapsed>0?'GO':Math.ceil(-elapsed)
  return elapsed>=0&&!done&&!p.finished&&p.lap<room.config.laps
 }
 function render(p,dt,night){
  if(!active)return
  const mine=room.players[room.index],other=room.players[1-room.index]
  localDistance=p.lap*L+p.travel
  if(elapsed>=0&&mine.time===null&&performance.now()-last>=48){
   last=performance.now()
   socket.move([localDistance,p.side??2.15,p.a,p.v,p.steer,p.brake])
  }
  if(!active)return
  const [distance,side,a,v,steer,brake]=target
  q.s=follow(q.s,distance,15,dt);q.side=follow(q.side,side,15,dt)
  q.a+=wrap(a-q.a)*(1-Math.exp(-dt*16));q.steer=steer;q.brake=brake;q.spin+=v*dt/.34;q.rearSpin=q.spin
  const [x,z]=at(q.s),h=angle(q.s)
  q.x=x+q.side*Math.cos(h);q.z=z-q.side*Math.sin(h);q.y=height(q.s);q.slope=Math.atan(grade(q.s))
  remote.root.visible=Math.hypot(q.x-p.x,q.z-p.z)<Math.min(450,8+2.85/scene.fog.density)
  if(remote.root.visible)remote.update(q,false,q.a,0,0,dt,night)
  $('raceHud').hidden=false
  $('raceHud').textContent=mine.time!==null?'Waiting for friend · '+fmt(mine.time/1000):other.time!==null?'Friend finished · '+fmt(other.time/1000):(localDistance>=distance?'P1':'P2')+' / 2   ·   '+Math.round(Math.abs(localDistance-distance))+' m gap'
  $('timer').textContent=fmt(mine.time!==null?mine.time/1000:Math.max(0,elapsed))
  if(!ghat)$('lap').textContent='Lap '+Math.min(room.config.laps,p.lap+1)+' / '+room.config.laps
 }
 return {tick,render,pause:value=>socket?.pause(value),get active(){return active},get conditions(){return room.config},get seconds(){return Math.max(0,elapsed)},get rival(){return active?q:null},
 leave(){if(active)stop();close();menu('title')}}
}
