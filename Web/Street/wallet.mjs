import {fields} from '../parts.mjs'
// Coins, owned cars and parts, stars and records. Saved in this browser.
export const prices={chimni:4000,taxi:5000,pravas:7000,gadh:9000,bhaar:9500,kaze:12000,toofan:18000,rudra:22000,bijli:26000,vayu:45000}
// Cost of the first upgrade in each garage row. Later options cost more.
const partCost={finish:150,rims:350,wing:300,kit:350,ornament:0,motorStage:1500,induction:2200,gearSet:900,springs:700,stoppers:600,rimTint:100,leather:200,pattern:150,lampTone:120,housing:150,pipes:250,nose:300,tail:300,plateText:0}
const steep=new Set(['motorStage','induction','gearSet','springs','stoppers'])
const store=globalThis.localStorage,KEY='rlvCareer'
const fresh=()=>({coins:1500,cars:[],parts:{},stars:{},records:{},drift:0,jump:0,escapes:0,wins:0,name:''})
let data=fresh()
try{data={...data,...JSON.parse(store?.getItem(KEY)||'{}')}}catch{}
const watchers=new Set()
function save(){
 try{store?.setItem(KEY,JSON.stringify(data))}catch{}
 for(const f of watchers)f(data.coins)
}
export const wallet={
 get coins(){return data.coins},
 get data(){return data},
 save,
 watch(f){watchers.add(f);f(data.coins)},
 earn(n){n=Math.round(n);if(n>0){data.coins+=n;save()}return n},
 spend(n){if(n>data.coins)return false;data.coins-=n;save();return true},
 // A fine never leaves a debt.
 fine(n){n=Math.min(data.coins,Math.round(n));data.coins-=n;save();return n},
 owns:id=>!(id in prices)||data.cars.includes(id),
 buy(id){
  if(this.owns(id))return true
  if(!this.spend(prices[id]))return false
  data.cars.push(id);save();return true
 },
 // What a garage build costs over the saved one. Fitted parts stay owned for good.
 quote(id,spec,saved){
  const had=new Set(data.parts[id]||[])
  return spec.reduce((sum,v,i)=>{
   const key=fields[i],cost=partCost[key]
   if(!cost||!v||typeof v!=='number'||v===saved[i]||had.has(i+':'+v))return sum
   return sum+cost*(steep.has(key)?v*(v+1)/2:1)
  },0)
 },
 keep(id,...specs){
  const had=new Set(data.parts[id]||[])
  for(const spec of specs)spec.forEach((v,i)=>{if(v&&typeof v==='number')had.add(i+':'+v)})
  data.parts[id]=[...had];save()
 },
 // Stars for a challenge. Returns the coins for newly earned ones.
 star(id,n){
  const had=data.stars[id]||0
  if(n<=had)return 0
  data.stars[id]=n
  let coins=0;for(let i=had;i<n;i++)coins+=[150,300,600][i]
  return this.earn(coins)
 },
 stars:id=>data.stars[id]||0,
 get totalStars(){return Object.values(data.stars).reduce((a,b)=>a+b,0)},
 best(key,value,higher=false){
  const old=data.records[key]
  if(old!==undefined&&(higher?old>=value:old<=value))return false
  data.records[key]=value;save();return true
 }
}
export const money=n=>'₹'+Math.round(n).toLocaleString('en-IN')
