import {regions,townName} from '../Blackwater/regions.mjs'
import {models} from '../parts.mjs'
import {wallet,money} from './wallet.mjs'
import {service} from './service.mjs'
const $=id=>document.getElementById(id)
const towns=[...Object.keys(regions),'blackwater']
// Every list a score can go on. Lower times win, other values are higher the better.
const boards=[
 {id:'drift',name:'Best drift',unit:v=>Math.round(v).toLocaleString('en-IN')+' pts',high:true},
 {id:'stars',name:'Total stars',unit:v=>'★ '+Math.round(v),high:true},
 {id:'escape',name:'Highest wanted level escaped',unit:v=>'★'.repeat(Math.round(v)),high:true},
 ...towns.flatMap(t=>[{id:t+'-descent',name:townName(t)+' · Timed run'},{id:t+'-ring',name:townName(t)+' · Ring race'},{id:t+'-streets',name:townName(t)+' · Back Streets race'},{id:t+'-run',name:townName(t)+' · Sprint race'}])
]
export function records(routes,fmt){
 for(const [id,r] of routes)if(!boards.some(b=>b.id===id))boards.push({id,name:'Konkan · '+(r.label||r.name)})
 const mine=b=>b.id==='stars'?wallet.totalStars||undefined:wallet.data.records[b.id]
 const show=(b,v)=>(b.unit||fmt)(v)
 const box=$('recordsBox'),list=$('recordList'),note=$('recordNote'),pick=$('recordBoard')
 for(const b of boards)pick.add(new Option(b.name,b.id))
 $('recordName').value=wallet.data.name||''
 $('recordName').onchange=()=>{$('recordName').value=wallet.data.name=$('recordName').value.replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,16);wallet.save()}
 const online=!!service.url
 $('recordOnline').hidden=!online
 const head={apikey:service.key,'Content-Type':'application/json'}
 function row(cells,me){const tr=document.createElement('tr');tr.className=me?'me':'';for(const c of cells){const td=document.createElement('td');td.textContent=c;tr.append(td)}return tr}
 function local(){
  const have=boards.filter(b=>mine(b)!==undefined)
  list.replaceChildren(...have.map(b=>row([b.name,show(b,mine(b))])))
  note.textContent=have.length?'Saved on this device.':'No records yet. Drift, race or finish a timed run to set one.'
 }
 let ticket=0
 async function world(){
  const b=boards.find(b=>b.id===pick.value),turn=++ticket
  list.replaceChildren();note.textContent='Loading…'
  try{
   const r=await fetch(service.url+'/rest/v1/rlv_scores?select=name,value,vehicle&board=eq.'+encodeURIComponent(b.id)+'&order=value.'+(b.high?'desc':'asc')+'&limit=100',{headers:head,signal:AbortSignal.timeout(8000)})
   if(!r.ok)throw Error(r.status)
   const seen=new Set(),rows=(await r.json()).filter(q=>!seen.has(q.name)&&seen.add(q.name)).slice(0,20);if(turn!==ticket)return
   list.replaceChildren(...rows.map((q,i)=>row([i+1+'.  '+q.name,models[q.vehicle]||'',show(b,+q.value)],q.name===wallet.data.name)))
   note.textContent=(rows.length?'':'Nobody is on this list yet. ')+(mine(b)!==undefined?'Your best: '+show(b,mine(b)):'')
  }catch{if(turn===ticket)note.textContent='The online leaderboard cannot be reached. Your records are safe on this device.'}
 }
 async function send(){
  const b=boards.find(b=>b.id===pick.value),value=mine(b),name=wallet.data.name
  if(!name){note.textContent='Choose a nickname first.';$('recordName').focus();return}
  if(value===undefined){note.textContent='You have no result for this list yet.';return}
  $('recordSend').disabled=true
  try{
   const r=await fetch(service.url+'/rest/v1/rlv_scores',{method:'POST',headers:{...head,Prefer:'return=minimal'},body:JSON.stringify({board:b.id,name,value:Math.round(value*1000)/1000,vehicle:$('model').value}),signal:AbortSignal.timeout(8000)})
   if(!r.ok&&r.status!==409)throw Error(r.status)
   await world()
  }catch{note.textContent='Your result could not be sent. Try again later.'}
  $('recordSend').disabled=false
 }
 let global=false
 function tab(on){global=on;$('recordMine').setAttribute('aria-pressed',String(!on));$('recordWorld').setAttribute('aria-pressed',String(on));$('recordBar').hidden=!on;on?world():local()}
 $('recordMine').onclick=()=>tab(false);$('recordWorld').onclick=()=>tab(true);pick.onchange=world;$('recordSend').onclick=send
 $('closeRecords').onclick=()=>box.close()
 $('records').onclick=()=>{$('recordSum').textContent=money(wallet.coins)+'   ·   ★ '+wallet.totalStars+'   ·   '+wallet.data.wins+' race wins   ·   '+wallet.data.escapes+' escapes';box.showModal();tab(global&&online)}
}
