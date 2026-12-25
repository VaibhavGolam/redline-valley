// Build offline with Node. Input coordinates are [longitude, latitude] in WGS84.
// Use the same distance convention and gate locations as the route comparison.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const file=name=>new URL(name,import.meta.url)
const roads=JSON.parse(fs.readFileSync(file('roads.json')))
const gates={kumbharli:[4000,16000],varandha:[21500,36700],karul:[8600],bhuibawada:[5800],tamhini:[12800,29600],amba:[5100,18700]}
const junction=[73.831253,16.544616]
const tiles=new Map()
function elevation(lon,lat){
 const t=Math.floor(lat)
 assert(lon>=73&&lon<74&&t>=16&&t<=18)
 if(!tiles.has(t))tiles.set(t,gunzipSync(fs.readFileSync(file('N'+t+'E073.hgt.gz'))))
 const buf=tiles.get(t),x=(lon-73)*3600,y=(t+1-lat)*3600,i=Math.floor(x),j=Math.floor(y)
 const read=(a,b)=>buf.readInt16BE((b*3601+a)*2)
 const row=k=>read(i,k)*(i+1-x)+read(i+1,k)*(x-i)
 return row(j)*(j+1-y)+row(j+1)*(y-j)
}
function smooth(values,sigma){
 const span=Math.ceil(3*sigma),w=Array.from({length:span+1},(_,i)=>Math.exp(-.5*(i/sigma)**2))
 return values.map((_,i)=>{
  let sum=0,total=0
  for(let j=Math.max(i-span,0);j<=Math.min(i+span,values.length-1);j++){
   const weight=w[Math.abs(i-j)];sum+=values[j]*weight;total+=weight
  }
  return sum/total
 })
}
// A two-sided grade constraint rejects DEM cliff spikes without accumulating
// downhill bias. Keep the sampled endpoint heights and soften grade changes.
function gradeLimit(raw,pts){
 const upper=raw.slice(),lower=raw.slice(),last=raw.length-1
 for(const sign of [1,-1]){
  for(let i=sign>0?1:last-1;i>=0&&i<=last;i+=sign){
   const a=pts[i],b=pts[i-sign],limit=.108*Math.hypot(a[0]-b[0],a[1]-b[1])
   upper[i]=Math.min(upper[i],upper[i-sign]+limit)
   lower[i]=Math.max(lower[i],lower[i-sign]-limit)
  }
 }
 const h=smooth(raw.map((_,i)=>(upper[i]+lower[i])/2),5)
 return h.map((v,i)=>v+(raw[0]-h[0])*(1-i/last)+(raw[last]-h[last])*i/last)
}
const path={},grids={},zones={}
for(const [name,[start,finish]] of Object.entries(gates)){
 const coords=roads[name],distance=[0]
 const zone=finish?name:'gaganbawada'
 const [lon,lat]=finish?coords[Math.floor(coords.length/2)]:junction
 const X=111200*Math.cos(lat*Math.PI/180),Z=111200
 for(let i=1;i<coords.length;i++){
  const [u,v]=coords[i-1],[x,y]=coords[i]
  distance[i]=distance[i-1]+Z*Math.hypot((x-u)*Math.cos(y*Math.PI/180),y-v)
 }
 const end=finish??distance[coords.findIndex(([x,y])=>x===lon&&y===lat)]
 assert(end>start&&end<=distance.at(-1))
 let j=1
 function sample(d){
  while(distance[j]<d)j++
  const a=coords[j-1],b=coords[j],t=(d-distance[j-1])/(distance[j]-distance[j-1])
  const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t
  return [(lon-u)*X,(v-lat)*Z,elevation(u,v)]
 }
 const n=Math.round((end-start)/2),step=(end-start)/n,pad=100
 const raw=Array.from({length:n+2*pad+1},(_,i)=>sample(start+step*(i-pad)))
 const h=smooth(raw.map(p=>p[2]),60/step).slice(pad,-pad)
 const road=raw.slice(pad,-pad)
 // Round the vertices on long straight OSM segments while retaining the
 // hairpin apexes. Endpoints are pinned to the two gates.
 const xy=[0,1].map(k=>{
  const v=road.map(p=>p[k]),q=smooth(v,2.9/step)
  return q.map((x,i)=>x+(v[0]-q[0])*Math.max(0,1-i/8)+(v[n]-q[n])*Math.max(0,1-(n-i)/8))
 })
 // Fair only tight corners where the inner guardrail would fold back over
 // itself. Use actual chord length and re-space the samples before grading.
 let pts=h.map((y,i)=>[xy[0][i],xy[1][i],y])
 const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
 for(let pass=0;pass<35;pass++){
  let changed=false
  const next=pts.map((p,i)=>{
   if(!i||i===n)return p
   const a=pts[i-1],b=pts[i+1],u=dist(p,a),v=dist(p,b)
   const dx=(a[0]-p[0])/u+(b[0]-p[0])/v,dz=(a[1]-p[1])/u+(b[1]-p[1])/v
   const bend=Math.hypot(dx,dz),excess=bend-(u+v)/15.6
   if(excess<.0003)return p
   changed=true
   const f=.45*Math.min(u,v)*excess/bend
   return [p[0]+f*dx,p[1]+f*dz,p[2]]
  })
  if(!changed)break
  pts=next
  if(pass%5===4||pass===0){
   const d=[0]
   for(let i=1;i<=n;i++)d[i]=d[i-1]+dist(pts[i],pts[i-1])
   let j=1
   pts=pts.map((p,i)=>{
    if(!i||i===n)return p
    const s=d[n]*i/n
    while(d[j]<s)j++
    return pts[j-1].map((x,k)=>x+(pts[j][k]-x)*(s-d[j-1])/(d[j]-d[j-1]))
   })
  }
 }
 const z=gradeLimit(pts.map(p=>p[2]),pts)
 pts.forEach((p,i)=>p[2]=z[i])
 const terrain=zones[zone]??={lon,lat,X,Z,x:[],z:[]}
 for(const [x,z] of pts){terrain.x.push(x);terrain.z.push(z)}
 path[name]={zone,pts}
}
// Meet at one position and grade. Both branches use this same surface even
// in single-stage drives and in the reverse direction.
const top=(path.karul.pts.at(-1)[2]+path.bhuibawada.pts.at(-1)[2])/2
for(const name of ['karul','bhuibawada']){
 const a=path[name].pts
 for(let i=0;i<30;i++){
  const p=a.at(-1-i),u=i/30
  p[2]=top+(p[2]-top)*u*u*(3-2*u)
 }
}
for(const [name,{lon,lat,X,Z,x,z}] of Object.entries(zones)){
 const x0=Math.floor(Math.min(...x)/40)*40-2480,z0=Math.floor(Math.min(...z)/40)*40-2480
 const w=Math.ceil((Math.max(...x)-x0+2480)/40)+1,h=Math.ceil((Math.max(...z)-z0+2480)/40)+1
 const grid=Buffer.alloc(w*h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const y=elevation(lon-(x0+i*40)/X,lat+(z0+j*40)/Z)
  grid[j*w+i]=Math.min(255,Math.max(0,Math.round(y/4)))
 }
 grids[name]={x0,z0,w,h,grid:grid.toString('base64')}
}
const stages={}
for(const [key,{zone,pts}] of Object.entries(path)){
 // Centimetre precision without bulky arrays of JSON floats.
 const buf=Buffer.alloc(pts.length*12)
 let length=0,maxGrade=0,radius=Infinity
 for(let i=0;i<pts.length;i++){
  const a=pts[i],b=pts[i-1],c=pts[i+1]
  for(let k=0;k<3;k++)buf.writeInt32LE(Math.round(a[k]*100),12*i+k*4)
  if(!i)continue
  const d=Math.hypot(a[0]-b[0],a[1]-b[1])
  length+=d
  maxGrade=Math.max(maxGrade,Math.abs(a[2]-b[2])/d)
  if(!c)continue
  const t=Math.atan2(c[1]-a[1],c[0]-a[0])-Math.atan2(a[1]-b[1],a[0]-b[0])
  radius=Math.min(radius,d/Math.abs(Math.atan2(Math.sin(t),Math.cos(t))))
 }
 console.log(key,Math.round(length),[pts[0],pts.at(-1)].map(p=>p.map(Math.round)),maxGrade.toFixed(3),radius.toFixed(1))
 const trace=pts.filter((_,i)=>i%18===0||i===pts.length-1).map(([x,z])=>[Math.round(-x),Math.round(-z)])
 assert(maxGrade<.12&&radius>6,'Unexpected geometry on '+key)
 stages[key]={zone,trace,km:+(length/1000).toFixed(3),bottom:Math.round(pts[0][2]),top:Math.round(pts.at(-1)[2]),path:buf.toString('base64')}
}
const bundle=JSON.stringify({stages,grids})
if(process.argv.includes('--check'))assert.equal(fs.readFileSync(file('ghats.json'),'utf8'),bundle)
else fs.writeFileSync(file('ghats.json'),bundle)
