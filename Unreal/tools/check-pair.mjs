import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const data=role=>readFileSync(process.argv[2]+'/'+role+'/sync.txt','utf8').trim().split(/\r?\n/).map(row=>{
 const [time,density,bots,count,a,b,...positions]=row.trim().split(' ')
 return {t:+time,density:+density,bots:+bots,count:+count,ai:[+a,+b],world:positions.map(p=>p.split(',').map(Number))}
}).filter(v=>v.t>2)
const hosts=data('host'), guests=data('nearby')
let comparisons=0,matches=0,samples=0,errors=[]
for(const h of hosts){
 const g=guests.reduce((best,r)=>Math.abs(h.t-r.t)<Math.abs(h.t-best.t)?r:best)
 if(Math.abs(h.t-g.t)>.2)continue
 for(const p of [h,g]){
  assert.equal(p.density,3)
  assert.equal(p.bots,2)
  assert.ok(p.count>0)
  assert.ok(p.ai.every(n=>n>0))
 }
 for(const [x,y] of h.world){
  if(g.world.some(([a,b])=>Math.hypot(a-x,b-y)<4))matches++
  comparisons++
 }
 samples++
 errors.push(...h.ai.map((v,i)=>Math.abs(v-g.ai[i])))
}
errors.sort((a,b)=>a-b)
console.log({samples,comparisons,matches,medianAIErrorMetres:errors[Math.floor(errors.length/2)],lastHost:hosts.at(-1)?.ai,lastGuest:guests.at(-1)?.ai})
assert.ok(samples>=12 && matches/comparisons>.75 && errors[Math.floor(errors.length/2)]<10)
assert.ok(hosts.at(-1).ai.every(v=>v>50))