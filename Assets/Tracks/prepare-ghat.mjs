import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
const dem=gunzipSync(fs.readFileSync(new URL('N15E073.hgt.gz',import.meta.url)))
const route=JSON.parse(fs.readFileSync(new URL('amboli-route.json',import.meta.url))).routes[0]
const X=107060,Z=110658,lerp=(a,b,t)=>a+t*(b-a)
function terrain(x,z){
 const u=Math.min(3599.99,Math.max(0,(.82-x/X)*3600)),v=(.1-z/Z)*3600
 const i=Math.floor(u),j=Math.floor(v),read=k=>lerp(dem.readInt16BE(2*k),dem.readInt16BE(2*k+2),u-i)
 return lerp(read(j*3601+i),read((j+1)*3601+i),v-j)
}
let length=0,prev
const nodes=route.geometry.coordinates.map(([lon,lat])=>{
 const x=(73.82-lon)*X,z=(lat-15.9)*Z
 if(prev)length+=Math.hypot(x-prev.x,z-prev.z)
 return prev={x,z,s:length}
})
let j=1
const raw=[]
for(let s=0;s<=length;s+=2){
 while(nodes[j].s<s)j++
 const a=nodes[j-1],b=nodes[j],t=(s-a.s)/(b.s-a.s)
 raw.push([lerp(a.x,b.x,t),lerp(a.z,b.z,t)])
}
function smooth(arr,r){
 const w=Array.from({length:6*r+1},(_,i)=>Math.exp(-.5*((i-3*r)/r)**2))
 return arr.map((_,i)=>{
  let v=0,n=0
  for(let k=Math.max(0,i-3*r);k<=Math.min(arr.length-1,i+3*r);k++){
   const weight=w[k-i+3*r];v+=arr[k]*weight;n+=weight
  }
  return v/n
 })
}
const x=smooth(raw.map(a=>a[0]),3),z=smooth(raw.map(a=>a[1]),3)
const h=smooth(x.map((a,i)=>terrain(a,z[i])),34)
for(let i=1;i<h.length;i++){
 const d=.105*Math.hypot(x[i]-x[i-1],z[i]-z[i-1])
 h[i]=Math.max(h[i-1]-d,Math.min(h[i-1]+d,h[i]))
}
const y=smooth(h,6)
const path=x.map((a,i)=>[a,z[i],y[i]].map(v=>+v.toFixed(2)))
const grid=[]
for(let b=-2000;b<=11000;b+=40)for(let a=-20000;a<=2000;a+=40)grid.push(Math.round(terrain(a,b)/4))
console.log(length,path[0],path.at(-1),Math.min(...z),Math.max(...z),y.filter((_,i)=>i%500===0).map(Math.round))
fs.writeFileSync(new URL('amboli.json',import.meta.url),JSON.stringify({path,grid:Buffer.from(grid).toString('base64')}))
