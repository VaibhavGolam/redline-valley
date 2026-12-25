import {styles,write,band} from './composer.mjs'
// The dial: built-in stations, then real internet radio, then the player's own files.
export const names=['Radio off',...styles.map(s=>s.name),'Live radio','My music']
export const localStation=names.length-1
export const liveStation=names.length-2
export const dial=names.map((n,i)=>i&&i<liveStation?n+' · '+styles[i-1].kind:n)
// Personal playlists are session-only. Files never leave the browser.
export function musicLibrary(notify){
 const player=new Audio()
 let tracks=[],index=0,bad=0,active=false
 function load(){
  player.src=tracks[index].url
  notify((index+1)+' / '+tracks.length+' · '+tracks[index].name,active)
  if(active)play()
 }
 function play(){
  player.play().catch(e=>{
   if(e.name==='NotAllowedError')notify('Click the game and cycle back to My music.',true)
  })
 }
 player.onended=()=>{index=(index+1)%tracks.length;load()}
 player.onplaying=()=>bad=0
 player.onerror=()=>{
  if(++bad>=tracks.length){notify('Cannot play these tracks. Choose MP3 or WAV files.',active);return}
  player.onended()
 }
 return {
  set(files){
   if(!files.length)return
   player.pause()
   for(const song of tracks)URL.revokeObjectURL(song.url)
   tracks=Array.from(files,file=>({name:file.name,url:URL.createObjectURL(file)}))
   index=bad=0;load()
  },
  skip(){if(active&&tracks.length>1)player.onended()},
  connect(ctx,master){ctx.createMediaElementSource(player).connect(master)},
  enable(value){active=value;if(active&&tracks.length)play();else player.pause()}
 }
}
export function receiver(ctx,library,live,notify=()=>{}){
 const master=ctx.createGain(),limit=ctx.createDynamicsCompressor()
 limit.threshold.value=-3;limit.ratio.value=14;limit.attack.value=.002
 master.gain.value=0;master.connect(limit).connect(ctx.destination)
 library.connect(ctx,master)
 let id=0,timer,next=0,at=0,song=null,previous='',players=null
 const count=styles.map(()=>Math.floor(Math.random()*9000))
 // The game keeps running for a moment after a station is switched off.
 let out=null
 function begin(){
  song=write(styles[id-1],++count[id-1]*97+id);at=0;next=Math.max(next,ctx.currentTime+.06)
  players.tempo(song.tempo);notify(names[id],song.title+'  ·  '+styles[id-1].kind)
 }
 function pump(){
  if(next<ctx.currentTime-.25)next=ctx.currentTime+.05
  while(next<ctx.currentTime+.24){
   if(at>=song.bars.length*16){next+=.7;begin();continue}
   players.step(song,at++,next);next+=15/song.tempo
  }
 }
 function stop(){
  clearInterval(timer);timer=0
  if(out){const g=out;g.gain.setTargetAtTime(0,ctx.currentTime,.04);setTimeout(()=>g.disconnect(),500);out=null}
 }
 // The same sound in the cabin and in the chase view.
 const play=(station,volume)=>{
  const key=[station,volume].join()
  if(key===previous)return
  previous=key
  if(station!==id){
   stop();id=station
   library.enable(id===localStation)
   if(id&&id<liveStation){out=ctx.createGain();out.connect(master);players=band(ctx,out);next=ctx.currentTime+.06;begin();pump();timer=setInterval(pump,60)}
  }
  live?.set(id===liveStation,volume*.0085)
  master.gain.setTargetAtTime(id?volume*.0085:0,ctx.currentTime,.07)
 }
 // Next song or next live station.
 play.skip=()=>{if(id===liveStation)live?.next();else if(id===localStation)library.skip();else if(id){stop();out=ctx.createGain();out.connect(master);players=band(ctx,out);next=ctx.currentTime+.06;begin();pump();timer=setInterval(pump,60)}}
 return play
}
