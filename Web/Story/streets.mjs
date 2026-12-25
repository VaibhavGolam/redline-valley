// Town plans are shared by the road mesh, collision, GPS and race marshals.
// Local x follows the pass east, local z points south. All dimensions in metres.
export const bays=[
 {id:'garage',icon:'G',name:'Garage',x:-150,z:-51,color:'#ffb04a'},
 {id:'police',icon:'P',name:'Police station',x:150,z:51,color:'#61baff'},
 {id:'fuel',icon:'F',name:'Fuel & service',x:-250,z:51,color:'#74e0a4'},
 {id:'hospital',icon:'H',name:'Medical centre',x:50,z:-51,color:'#f87e92'},
 {id:'club',icon:'R',name:'Race club',x:250,z:-51,color:'#d0acff'}
]
export const landmarks=['Clock square','Quay wheel','Freight terminal','Growers market','Crown stadium']
export const towns=[1780,5380,8980,12580,17420].map((s,i)=>{
 const w=[500,500,400,400,300][i],h=[400,400,300,400,300][i]
 const roads=[],surfaces=[],nodes=new Map()
 const rect=(x,z,w,h,type='road')=>surfaces.push({x,z,w,h,type})
 function node(x,z){
  const key=x+','+z
  if(!nodes.has(key))nodes.set(key,{x,z,links:[]})
  return nodes.get(key)
 }
 function road(x1,z1,x2,z2,bridge=false){
  const a=node(x1,z1),b=node(x2,z2),x=(x1+x2)/2,z=(z1+z2)/2
  a.links.push(b);b.links.push(a)
  const r={x,z,vertical:x1===x2,bridge,a,b}
  roads.push(r)
  rect(x,z,r.vertical?7:57,r.vertical?57:7)
 }
 for(let z=-h;z<=h;z+=100)for(let x=-w;x<=w;x+=100){
  if(x<w&&(z!==-300||h===300||i===1||Math.abs(x)<100))road(x,z,x+100,z)
  if(z<h){
   const bridge=z===100
   if(bridge&&Math.abs(x)!==w&&x!==0&&!(i===1&&Math.abs(x)===200))continue
   if(z<=-300&&Math.abs(x)!==w&&x%200!==0)continue
   if(z===200&&x%200!==0&&Math.abs(x)!==w)continue
   road(x,z,x,z+100,bridge)
  }
 }
 for(const b of bays){
  const d=Math.sign(b.z)
  rect(b.x,d*13,8,14,'access')
  rect(b.x,d*30,31,13,'yard')
  rect(b.x,d*49,7.8,12,'bay')
 }
 // Merge into the two-lane mountain pass beyond the outskirts.
 for(const side of [-1,1])rect(side*(w+25),0,29,4.96)
 return {s,i,w,h,roads,surfaces,nodes:[...nodes.values()],radius:w+46}
})
export const townAt=s=>towns.find(t=>Math.abs(s-t.s)<t.radius)
export const blockAt=(x,z)=>towns.find(t=>Math.abs(x-t.x)<t.w+34&&Math.abs(z-t.z)<t.h+38)
export function canDrive(t,x,z,pad=1.04){
 return t.surfaces.some(b=>Math.abs(x-b.x)<=b.w-pad&&Math.abs(z-b.z)<=b.h-pad)
}
export function nearestBay(t,p){
 if(!t)return
 return bays.find(b=>Math.abs(p.x-t.x-b.x)<6.3&&Math.abs(p.z-t.z-b.z)<7.8)
}
export function directions(t,x,z,dest){
 const gate={x:dest.x,z:0}
 if(Math.abs(z)<7.1)return [gate,dest]
 const yard=bays.find(b=>Math.sign(b.z)===Math.sign(z)&&Math.abs(z)<62&&
  Math.abs(b.x-x)<(Math.abs(z)>17&&Math.abs(z)<43?31:8))
 if(yard){
  const via=Math.abs(yard.x-x)>7?[{x:yard.x,z}]:[]
  return yard===dest?[...via,dest]:[...via,{x:yard.x,z:0},gate,dest]
 }
 // Search back from both ends of the destination block. Compare both
 // directions from our current road so the route never doubles back.
 const queue=t.nodes.filter(n=>n.z===0&&Math.abs(n.x-dest.x)===50)
 const next=new Map(queue.map(n=>[n,null])),steps=new Map(queue.map(n=>[n,0]))
 for(const n of queue)for(const v of n.links)if(!next.has(v)){
  next.set(v,n);steps.set(v,steps.get(n)+1);queue.push(v)
 }
 let best,cost=Infinity
 for(const r of t.roads){
  if(Math.abs(x-r.x)>(r.vertical?7.1:57)||Math.abs(z-r.z)>(r.vertical?57:7.1))continue
  for(const n of [r.a,r.b]){
   const distance=steps.get(n)*100+Math.hypot(n.x-x,n.z-z)
   if(distance<cost){cost=distance;best=n}
  }
 }
 const path=[]
 for(let n=best;n;n=next.get(n))path.push(n)
 return [...path,gate,dest]
}
// Constrain only at physical curbs. Steering is independent of the highway heading.
export function cityStep(p,t,ox,oz,collisionCost){
 const x=p.x-t.x,z=p.z-t.z,oldX=ox-t.x,oldZ=oz-t.z
 const pad=p.vehicle==='bike'?.55:1.06
 let nx=x,nz=z
 if(!canDrive(t,x,z,pad)){
  const vx=canDrive(t,x,oldZ,pad),vz=canDrive(t,oldX,z,pad)
  if(vx&&(!vz||Math.abs(x-oldX)>Math.abs(z-oldZ)))nz=oldZ
  else if(vz)nx=oldX
  else{nx=oldX;nz=oldZ}
  const into=Math.min(1,Math.abs(nx!==x?Math.sin(p.a):Math.cos(p.a)))
  const impact=Math.abs(p.v)*into
  if(impact>2&&!p.cooldown){
   collisionCost(p,impact);p.cooldown=.55
   p.contact={side:1,end:p.v>0?1:-1,force:Math.min(1,impact/16),impact,x:p.x,z:p.z,a:p.a}
  }
  p.lat*=.32;p.drift=0;p.v*=1-.45*into
  if(into>.9&&Math.abs(p.v)<.4)p.v=0
 }
 p.x=t.x+nx;p.z=t.z+nz;p.s=p.travel=t.s+nx;p.y=t.y;p.slope=0
 p.side=-nz;p.wall=0
}

