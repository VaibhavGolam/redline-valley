import {clean,specFor} from './workshop.mjs'
import {models as names} from './parts.mjs'
import Peer from 'peerjs'
import {L,ghat} from './track.mjs'
import {routes} from './routes.mjs'
const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const models=Object.keys(names)
const validMove=m=>Array.isArray(m)&&m.length===6&&m.every(Number.isFinite)&&Math.abs(m[1])<5.6&&Math.abs(m[2])<10000&&Math.abs(m[3])<69&&Math.abs(m[4])<=1.01
const player=(model,spec=specFor(model))=>({model,spec:clean(spec),ready:false,time:null})
const id=code=>'redline-valley-v25-'+code
// A private WebRTC data channel carries driving updates. The creator owns the race clock.
export function connectRace(input,events){
 const host=!input.code
 const code=input.code||(routes.get(input.config.route).code+
  [...crypto.getRandomValues(new Uint8Array(6))].map(n=>letters[n%32]).join(''))
 const opts={secure:true,debug:0}
 const peer=host?new Peer(id(code),opts):new Peer(opts)
 let channel,closed=false,connected=false,timeout,heartbeat,lastSeen=0
 const config={...input.config,laps:ghat?1:input.config.laps}
 const state={code,config,start:0,pausedAt:0,players:[player(input.model)]}
 const total=L*config.laps
 let distances,stamps
 function close(){
  if(closed)return
  closed=true;clearTimeout(timeout);clearInterval(heartbeat)
  channel?.close();peer.destroy()
 }
 function fail(reason){if(!closed){close();events.error(reason)}}
 const send=(type,data)=>{if(channel?.open)channel.send([type,data])}
 function publish(){
  send('room',{...state,index:1})
  events.room(structuredClone({...state,index:0}))
 }
 function ready(i){
  if(state.start||!state.players[i])return
  const p=state.players[i];p.ready=!p.ready
  if(state.players.length===2&&state.players.every(p=>p.ready)){
   state.start=Date.now()+5000
   distances=[0,0];stamps=[state.start,state.start]
   state.players.forEach(p=>p.time=null)
  }
  publish()
 }
 // The host suspends both race clocks, including the start countdown.
 function pause(value){
  if(typeof value!=='boolean'||!state.start||!!state.pausedAt===value)return
  const now=Date.now()
  if(value)state.pausedAt=now
  else{
   const stopped=now-state.pausedAt
   state.start+=stopped
   stamps=stamps.map(t=>t+stopped)
   state.pausedAt=0
  }
  publish()
 }
 function move(i,data){
  const now=Date.now(),p=state.players[i]
  if(!state.start||state.pausedAt||!p||p.time!==null||now<state.start||!validMove(data))return
  const d=data[0]
  if(Math.abs(d-distances[i])>Math.min(300,95*(now-stamps[i])/1000+12)||d>total+5)return
  distances[i]=d;stamps[i]=now
  if(i)events.move(data);else send('move',data)
  if(d>=total-.001){
   p.time=now-state.start
   if(state.players.every(q=>q.time!==null)){
    state.start=0
    state.players.forEach(q=>q.ready=false)
   }
   publish()
  }
 }
 function dropped(c){
  if(closed||channel!==c)return
  channel=null;connected=false;clearInterval(heartbeat);clearTimeout(timeout)
  c.close()
  if(!host)return fail('Host disconnected. Rejoin with the room code.')
  state.start=state.pausedAt=0;state.players=[player(input.model)];publish()
 }
 function wire(c){
  if(closed)return c.close()
  if(channel){
   c.on('open',()=>{c.send(['full']);setTimeout(()=>c.close(),700)})
   return
  }
  channel=c
  if(host)timeout=setTimeout(()=>dropped(c),20000)
  c.on('close',()=>dropped(c));c.on('error',()=>dropped(c))
  c.on('open',()=>{
   if(closed||channel!==c)return
   lastSeen=Date.now()
   heartbeat=setInterval(()=>{
    if(Date.now()-lastSeen>20000)return dropped(c)
    send('ping',Date.now())
   },4000)
   if(!host){
    send('join',player(input.model))
    for(let i=0;i<5;i++)setTimeout(()=>{if(!closed&&channel===c)send('ping',Date.now())},i*230)
   }
  })
  c.on('data',packet=>{
   if(closed||channel!==c||!Array.isArray(packet))return
   lastSeen=Date.now()
   const [type,data]=packet
   if(type==='ping'&&Number.isFinite(data))return send('pong',[data,Date.now()])
   if(type==='pong'&&!host&&Array.isArray(data)&&data.length===2&&data.every(Number.isFinite))return events.clock(...data)
   if(host){
    if(type==='join'&&!connected&&models.includes(data?.model)){
     connected=true;clearTimeout(timeout);state.players.push(player(data.model,clean(data.spec)));publish()
    }
    if(type==='ready')ready(1)
    if(type==='pause')pause(data)
    if(type==='move')move(1,data)
   }else{
    if(type==='full')return fail('Both seats are taken.')
    if(type==='move'&&validMove(data)&&Math.abs(data[0])<100000)events.move(data)
    if(type==='room'&&data?.code===code&&data.index===1&&data.config?.route===config.route&&
     Number.isInteger(data.config.laps)&&data.config.laps>=1&&data.config.laps<=(ghat?1:10)&&[-1,0,.48,1].includes(data.config.weather)&&[0,3,12,30].includes(data.config.cycle)&&Number.isInteger(data.config.seed)&&
     Number.isFinite(data.config.hour)&&Number.isFinite(data.start)&&Number.isFinite(data.pausedAt)&&Array.isArray(data.players)&&
     data.players.length===2&&data.players.every(p=>models.includes(p?.model)&&(p.time===null||Number.isFinite(p.time)))){
     clearTimeout(timeout);connected=true;events.room(data)
    }
   }
  })
 }
 timeout=setTimeout(()=>fail('Could not connect. Check the code and try another network.'),30000)
 peer.on('open',()=>{
  if(host){clearTimeout(timeout);publish()}
  else if(!channel)wire(peer.connect(id(code),{reliable:true,serialization:'json'}))
 })
 peer.on('connection',c=>host?wire(c):c.close())
 peer.on('error',e=>{
  if(closed||connected)return
  fail(e.type==='peer-unavailable'?'Room not found. Check the code.':'Connection failed. Try again or switch networks.')
 })
 peer.on('disconnected',()=>{if(!closed&&!peer.destroyed)setTimeout(()=>{if(!closed&&peer.disconnected)peer.reconnect()},2500)})
 return {close,pause:value=>host?pause(value):send('pause',value),ready:()=>host?ready(0):send('ready'),move:data=>host?move(0,data):send('move',data)}
}
