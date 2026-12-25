// Real internet radio, found through the free community directory radio-browser.info.
// Nothing is contacted until the player turns the dial to Live radio.
const hosts=['de1','fi1','all'].map(n=>'https://'+n+'.api.radio-browser.info/json/')
export const tastes={bollywood:'Bollywood',marathi:'Marathi',hindi:'Hindi',pop:'Pop hits',dance:'Dance',synthwave:'Synthwave',rock:'Rock',hiphop:'Hip-hop',lofi:'Lo-fi',jazz:'Jazz',classical:'Classical'}
async function ask(path){
 for(const host of hosts)try{
  const r=await fetch(host+path,{signal:AbortSignal.timeout(7000),referrerPolicy:'no-referrer',credentials:'omit'})
  if(r.ok)return await r.json()
 }catch{}
 return null
}
export function liveRadio(notify){
 const lists=new Map()
 let player=null,want=false,volume=.4,taste='bollywood',at=0,fails=0,turn=0,timer
 async function load(key){
  if(lists.has(key))return lists.get(key)
  const found=new Map(),q='hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=40'
  const results=await Promise.all([ask('stations/search?tag='+key+'&'+q),key==='hindi'||key==='marathi'?ask('stations/search?language='+key+'&'+q):null])
  if(results.every(r=>!r))return null
  for(const s of results.flatMap(r=>r||[])){
   const url=s.url_resolved||s.url
   if(s.hls||!/^https:/.test(url)||/\.m3u8?($|\?)|\.pls/i.test(url)||!/MP3|AAC|OGG/i.test(s.codec)||s.bitrate&&s.bitrate<56)continue
   const name=String(s.name).replace(/\s+/g,' ').trim().slice(0,46);if(name&&!found.has(name))found.set(name,{name,url,id:s.stationuuid})
  }
  const list=[...found.values()].slice(0,24);if(list.length)lists.set(key,list)
  return list
 }
 function silence(){clearTimeout(timer);if(!player)return;player.onerror=player.onplaying=null;player.pause();player.removeAttribute('src');player.load();player=null}
 async function tune(){
  const mine=++turn;silence();notify('Live radio','Finding '+tastes[taste]+' stations…')
  const list=await load(taste)
  if(mine!==turn||!want)return
  if(!list?.length)return notify('Live radio',list?'No '+tastes[taste]+' station is on air. Pick another type in Settings.':'No internet connection. The other stations work offline.')
  const s=list[at%list.length]
  // Played directly, so stations work whether or not they allow mixing.
  player=new Audio();player.preload='none';player.volume=volume;player.src=s.url
  const next=()=>{if(mine!==turn||!want)return;if(++fails>Math.min(6,list.length)){silence();notify('Live radio','These stations are not answering. Press Y to try again.');fails=0;return}at++;tune()}
  player.onerror=next;player.onplaying=()=>{clearTimeout(timer);fails=0;notify(s.name,'Live  ·  '+tastes[taste]+'  ·  Y for next')}
  timer=setTimeout(next,11000);notify(s.name,'Connecting…');player.play().catch(e=>{if(e.name==='NotAllowedError')notify('Live radio','Click the game once to start the radio')})
 }
 return {
  set(on,v){volume=Math.max(0,Math.min(1,v));if(player)player.volume=volume;if(on===want)return;want=on;if(on)tune();else{turn++;silence()}},
  taste(v){if(!tastes[v]||v===taste)return;taste=v;at=0;if(want)tune()},
  next(){if(!want)return false;at++;fails=0;tune();return true}
 }
}
