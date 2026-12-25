import {towns,blockAt} from './streets.mjs'
// Distances in the case files are metres along one continuous, reversible road.
export const valleys=[
 ['Pine','The Wolves','Marcus Reed','High Pines','#ff574e','Timber yard'],
 ['Silver','The Kings','Victor Hayes','Sterling Quay','#faba51','Bonded vault'],
 ['Blackwood','The Reapers','Daniel Cross','Cinder Mill','#70dcb3','Quarry 6'],
 ['Redstone','The Vipers','Isabella Torres','Ember Heights','#fb528b','Relay station'],
 ['Crown','The Syndicate','Richard Blackwell','Old Crown','#ab96ff','Grandstand']
]
export const width=3600
export const district=s=>Math.max(0,Math.min(4,Math.floor(s/width)))
export const gravel=s=>s>7440&&s<10320
export const tunnel=s=>[3520,7120,10720,14320,15840].some(v=>Math.abs(s-v)<78)
const {cos,sin,PI,abs}=Math
const interpolate=(a,b,t)=>a+(b-a)*t
const heights=[86,357,194,326,183,420]
function roadHeight(s){
 const i=district(s),f=(s-i*width)/width
 const t=towns[i],c=t.s-i*width,half=t.radius+18,u=s-i*width
 const ratio=u<c-half?u/(c-half)*(c/width):u>c+half?c/width+(u-c-half)/(width-c-half)*(1-c/width):c/width
 const edge=Math.min(1,Math.max(0,(abs(s-t.s)-half)/130))
 const ramp=ratio-.13*sin(2*PI*ratio)/(2*PI)
 return interpolate(heights[i],heights[i+1],ramp)+edge*(2.9*sin(s*.006)+1.2*sin(s*.017))
}
export function valleyRoad(){
 let x=-18700,z=4100
 const points=[]
 for(let s=0;s<=18000;s+=2){
  points.push([x,z,roadHeight(s)])
  const [amount,period]=[[.74,107],[.38,166],[.86,79],[.64,88],[.71,115]][district(s)]
  const edge=Math.min(1,Math.min(s%width,width-s%width)/265)
  const town=towns[district(s)]
  if(s===town.s)Object.assign(town,{x,z,y:roadHeight(s)})
  const blend=Math.min(1,Math.max(0,(abs(s-town.s)-town.radius-18)/240))
  const turn=(.26*sin(s/332)+edge*(amount*sin(s/period)+.215*cos(s/48)))*blend**2*(3-2*blend)
  x+=2*cos(turn);z+=2*sin(turn)
 }
 return points
}
// Match the terrain height to the road, then raise wooded ridges farther out.
export function valleyTerrain(points){
 return (x,z)=>{
  const town=blockAt(x,z)
  if(town)return town.y+(z-town.z>99&&z-town.z<201?-6:2)
  let i=0,b=points.length-1
  while(b-i>1){const n=(i+b)>>1;if(points[n][0]>x)b=n;else i=n}
  const a=points[i],c=points[b],t=Math.max(0,Math.min(1,(x-a[0])/(c[0]-a[0])))
  const dz=z-interpolate(a[1],c[1],t),r=abs(dz),base=interpolate(a[2],c[2],t)
  const relief=.13+.36*sin(x/283)*Math.sign(dz)+.17*sin(z/96+x/145)+.1*cos(z/43)
  const result=base+2+Math.min(540,Math.max(0,r-19))*relief+Math.max(0,Math.min(1,(r-110)/460))*(100+89*sin(x/306)+69*cos(z/231))
  const apron=towns.find(t=>abs(x-t.x)<t.w+285&&abs(z-t.z)<t.h+285)
  if(!apron)return result
  const gap=Math.max(0,abs(x-apron.x)-apron.w-34,abs(z-apron.z)-apron.h-38)
  const k=Math.min(1,gap/240)
  return interpolate(apron.y+2,result,k*k*(3-2*k))
 }
}
