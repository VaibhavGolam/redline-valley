import data from '../Assets/Tracks/amboli.json' with {type:'json'}
import {valleyRoad} from './Story/valleys.mjs'
import {routes,loadStage} from './routes.mjs'
// The public V25 build keeps the campaign dormant. Node simulations still run it.
const storyEnabled=typeof STORY_ENABLED==='undefined'||STORY_ENABLED
export const undercover=storyEnabled&&globalThis.location?.hash==='#story'
if(!storyEnabled&&globalThis.location?.hash==='#story')history.replaceState(null,'','#up')
import {buildPlan} from './Blackwater/network.mjs'
import {area} from './Blackwater/regions.mjs'
export const blackwater=!!globalThis.location&&(!!area||location.hash==='#blackwater')
if(blackwater)buildPlan()
export const selected=blackwater?{id:'blackwater',name:area?.name||'Blackwater Lake',title:(area?.name||'Blackwater Lake')+' · Open world',circuit:true,world:true}:routes.get(globalThis.location?.hash.slice(1))??routes.get(globalThis.location?'up':'lake')
export const downhill=selected.reverse
export const ghat=!selected.circuit
const source=loadStage(selected)
export const terrainGrid=source?.grid??{w:551,h:326,x0:-20000,z0:-2000,grid:data.grid}
let joinIndex=-1
const {sin,cos,hypot,atan2}=Math
let controls=[[255,256],[279,251],[326,284],[341,315],[333,342],[344,454],[324,493],[306,519],[287,534],[257,514],[285,445],[234,414],[202,337],[212,262]],points=[]
let mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
controls.forEach(([x,z],i)=>{let p=[x,z],a=mix(p,controls[(i+13)%14],.23),b=mix(p,controls[(i+1)%14],.23);for(let j=0;j<=24;j++){let t=j/24,[X,Z]=mix(mix(a,p,t),mix(p,b,t),t);points.push([(X-255)*2.3,(Z-256)*2.3])}})
export const lakeOutline=points.map(([x,z])=>[z,-x])
if(undercover)points=valleyRoad()
else if(source){
 points=source.points
 if(downhill)points.reverse()
 if(selected.linked)joinIndex=downhill?points.length-1-source.join:source.join
}
else if(ghat){
 // Trim once on the Sawantwadi side before reversing. Match V07 chainage exactly.
 let remaining=14000
 for(let i=1;i<data.path.length;i++){
  const a=data.path[i-1],b=data.path[i],d=hypot(b[0]-a[0],b[1]-a[1])
  if(remaining<d){points=[mix(a,b,remaining/d),...data.path.slice(i)];break}
  remaining-=d
 }
 if(downhill)points.reverse()
}
let L=0,path=[]
points.forEach(([x,z],i)=>{if(ghat&&i===points.length-1)return;let [X,Z]=points[(i+1)%points.length],d=hypot(X-x,Z-z);if(d>.001){path.push({x,z,i,a:atan2(X-x,Z-z),s:L,d});L+=d}})
// Distance to the Gaganbawada node in this direction of travel.
export const junction=joinIndex>=0?path[joinIndex].s:(source?.grid&&['karul','bhuibawada'].includes(selected.key))?(downhill?0:L):null
export function passAt(s){
 if(!selected.linked)return selected
 return routes.get(s<junction?(downhill?'bhuibawada-up':'karul-up'):(downhill?'karul-down':'bhuibawada-down'))
}
// Route-relative distance for props positioned from each pass's lower gate.
export const legs=(selected.linked?[[0,junction],[junction,L]]:[[0,L]]).map(([a,b])=>{
 const pass=passAt((a+b)/2),dir=pass.reverse?-1:1
 return {pass,length:b-a,dir,station:d=>dir>0?a+d:b-d}
})
function segment(s){
 let lo=0,hi=path.length
 while(lo+1<hi){const mid=(lo+hi)>>1;if(path[mid].s<=s)lo=mid;else hi=mid}
 return path[lo]
}
function at(s){
 if(!ghat)s=(s%L+L)%L
 const p=segment(s)
 return [p.x+sin(p.a)*(s-p.s),p.z+cos(p.a)*(s-p.s)]
}
export function height(s){
 if(!ghat)return 0
 const {i,d,s:a}=segment(s)
 return points[i][2]+(points[i+1][2]-points[i][2])*(s-a)/d
}
export const grade=s=>(height(s+5)-height(s-5))/10
function angle(s){let a=at(s-3),b=at(s+3);return atan2(b[0]-a[0],b[1]-a[1])}
export {L,points,angle,at}
