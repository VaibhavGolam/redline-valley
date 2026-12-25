// Local metres. North is +Z, west is +X, matching the vehicle's forward axis.
// Roads share exact junction vertices. The mesh, map and tyres use the same samples.
const {sin,cos,hypot,min,max,floor,abs}=Math
export const extent=1500
import {X,Z,outline,bridges,tunnels,within,cityPlan} from './plan.mjs'
import {area,key as townId,xy,makeRegion,setArea,mouths} from './regions.mjs'
// Everything below describes the current town. Two towns can be loaded at once:
// `visit` switches between their plans, so the same code drives or builds either.
export let waters,spawn,roads,nodes,junctions,exits,sites,services,traps,descent,checkpoints
let grid,shared,obstacles,parcels,waterField,current
const plans=new Map()
function blank(id){
 return {id,waters:[],spawn:null,roads:[],nodes:[],junctions:[],exits:[],sites:[],services:[],traps:[],descent:null,checkpoints:null,grid:new Map(),shared:new Map(),obstacles:new Map(),parcels:new Map(),waterField:null,built:false}
}
function load(plan){
 current=plan;setArea(plan.id)
 ;({waters,spawn,roads,nodes,junctions,exits,sites,services,traps,descent,checkpoints,grid,shared,obstacles,parcels,waterField}=plan)
}
export function visit(id){
 if(current?.id===id)return id
 const before=current?.id
 if(current)Object.assign(current,{waters,spawn,exits,descent,checkpoints,waterField})
 if(!plans.has(id))plans.set(id,blank(id))
 load(plans.get(id))
 if(!spawn)survey()
 return before
}
export const forget=id=>{if(current?.id!==id)plans.delete(id)}
// Portals stand on the map edge. The road is level for the last stretch before each.
export const TUBE=240,MID=TUBE/2
function survey(){
 waters=area?[area.water,area.bay||[]].filter(a=>a.length).map(line=>line.map(xy)):[outline]
 exits=[]
 const found=mouths(townId).map(m=>({...m,a:Math.atan2(m.dx,m.dz),y:level(m.z,m.x)}))
 exits=found
 const [sx,sz]=area?xy(area.start):[0,0]
 spawn=area?{x:sx,z:sz+2.6,a:-Math.PI/2,y:level(sz+2.6,sx)}:{x:X(793),z:Z(660)+2.8,a:-Math.PI/2,y:0}
}
// Distance past a tunnel mouth, and across its centre line.
export function bore(x,z,margin=7.2){
 if(max(abs(x),abs(z))<1340)return null
 for(const e of exits){
  const u=(x-e.x)*e.dx+(z-e.z)*e.dz,v=(x-e.x)*e.dz-(z-e.z)*e.dx
  if(u>-160&&u<TUBE+30&&abs(v)<margin)return {e,u,v}
 }
 return null
}
const key=(x,z)=>floor(x/32)*256+floor(z/32)
function index(grid,item,x0,z0,x1,z1){
 for(let i=floor(x0/32);i<=floor(x1/32);i++)for(let j=floor(z0/32);j<=floor(z1/32);j++){
  const k=i*256+j
  if(!grid.has(k))grid.set(k,[])
  grid.get(k).push(item)
 }
}
export function solid(x,z,rx,rz=rx,round=false){
 index(obstacles,{x,z,rx,rz,round},x-rx-4,z-rz-4,x+rx+4,z+rz+4)
}
// Temporary obstacles. Returns a function that takes them away again.
export function fence(items){
 const map=obstacles
 for(const b of items)index(map,b,b.x-b.rx-4,b.z-b.rz-4,b.x+b.rx+4,b.z+b.rz+4)
 return ()=>{const gone=new Set(items);for(const [k,list] of map)if(list.some(b=>gone.has(b)))map.set(k,list.filter(b=>!gone.has(b)))}
}
export const solidsAt=(x,z)=>obstacles.get(key(x,z))||[]
export function ramp(t){t=max(0,min(1,t));return t*t*(3-2*t)}
export function level(z,x=0){
 const h=lay(z,x)
 if(max(abs(x),abs(z))>1340)for(const e of exits){
  const u=(x-e.x)*e.dx+(z-e.z)*e.dz,v=abs((x-e.x)*e.dz-(z-e.z)*e.dx)
  if(u>-150&&v<130)return h+(e.y-h)*ramp((u+150)/115)*(1-ramp((v-40)/90))
 }
 return h
}
function lay(z,x){
 if(area){
  const {base,rise}=area
  const n=max(0,z-135)
  // Flatten the north crest and valley floor, with the steepest climb in between.
  const hill=rise*.72*ramp(n/765)
  const roll=12*sin(x*.0058+z*.002)+8*sin(z*.006-x*.0025)+5*cos(x*.008+z*.006)
  const rim=max(0,abs(x)-610)*.095+max(0,-z-345)*.094
  const h=base+roll*(1-.54*ramp(n/420))+hill+rim
  return min(h,base+rise+112)
 }
 const rise=t=>t<=0?0:t<50?t*t/100:t-25
 return .169*rise(z-1080)+.123*rise(-z-1185)+.097*rise(abs(x)-1330)
}
// A signed bank distance sampled every two metres near the lake. It stays
// independent of the atlas art, which has decorative boats and island labels.
const size=1503
function* bakeWater(){
 waterField=new Float32Array(size*size)
 waterField.fill(90)
 for(const outline of waters){
 for(let i=0;i<outline.length;i++){
  yield
  const [x,z]=outline[i],[u,v]=outline[(i+1)%outline.length]
  const dx=u-x,dz=v-z,l=dx*dx+dz*dz
  for(let j=floor((min(z,v)-90)/2)+751;j<=751+(max(z,v)+90)/2;j++)
   for(let k=floor((min(x,u)-90)/2)+751;k<=751+(max(x,u)+90)/2;k++){
    const X=(k-751)*2-x,Z=(j-751)*2-z,t=max(0,min(1,(X*dx+Z*dz)/l))
    if(k<0||j<0||j>=size||k>=size)continue
    const index=j*size+k
    waterField[index]=min(waterField[index],Math.sqrt((X-t*dx)**2+(Z-t*dz)**2))
   }
 }
 for(let j=0;j<size;j++){
  if(j%150===0)yield
  const z=(j-751)*2,hits=[]
  outline.forEach(([x,a],i)=>{
   const [u,b]=outline[(i+1)%outline.length]
   if((a>z)!==(b>z))hits.push((x+(u-x)*(z-a)/(b-a))*.5+751)
  })
  hits.sort((a,b)=>a-b)
  for(let i=0;i<hits.length;i+=2)for(let k=Math.ceil(hits[i]);k<hits[i+1];k++)waterField[j*size+k]*=-1
 }
}
}
export function shore(x,z){
 if(abs(x)>1500||abs(z)>1500)return 90
 const u=x*.5+751,v=z*.5+751,i=floor(u),j=floor(v),f=u-i,g=v-j,k=j*size+i
 return (waterField[k]*(1-f)+waterField[k+1]*f)*(1-g)+(waterField[k+size]*(1-f)+waterField[k+size+1]*f)*g
}
export const onSpan=(x,z)=>area?nearest(x,z).gap<.55:bridges.some(s=>within(x,z,s,.48))
export const inBore=(x,z)=>!area&&tunnels.some(s=>within(x,z,s,1))
function node(x,z){
 const k=x+','+z
 if(!shared.has(k)){
  const n={x,z,y:level(z,x),id:nodes.length,links:[]}
  nodes.push(n);shared.set(k,n)
 }
 return shared.get(k)
}
// Optional third component rounds an interior bend, in metres along each tangent.
function road(name,controls,width=5.6){
 const path=[],segments=[]
 let length=0
 function add(x,z){
  const a=path.at(-1),b=node(x,z)
  if(a){
   const dx=x-a.x,dz=z-a.z,d=hypot(dx,dz)
   if(d<.001)return
   const e={a,b,dx:dx/d,dz:dz/d,d,s:length,name,width}
   segments.push(e);a.links.push(e);b.links.push(e)
   const radius=area?84:40
   index(grid,e,min(a.x,x)-radius,min(a.z,z)-radius,max(a.x,x)+radius,max(a.z,z)+radius)
   length+=d
  }
  path.push(b)
 }
 function line(x,z){
  const a=path.at(-1)
  if(a){
   const count=Math.ceil(hypot(x-a.x,z-a.z)/5)
   for(let i=1;i<count;i++)add(a.x+(x-a.x)*i/count,a.z+(z-a.z)*i/count)
  }
  add(x,z)
 }
 for(const [i,[x,z,r]] of controls.entries()){
  if(!r){line(x,z);continue}
  function toward([u,v]){
   const f=r/hypot(u-x,v-z)
   return [x+(u-x)*f,z+(v-z)*f]
  }
  const [ax,az]=toward(controls[i-1]),[bx,bz]=toward(controls[i+1])
  line(ax,az)
  const count=Math.ceil(r*.62)
  for(let j=1;j<=count;j++){
   const t=j/count,u=1-t
   add(u*u*ax+2*u*t*x+t*t*bx,u*u*az+2*u*t*z+t*t*bz)
  }
 }
 // City streets have two lanes each way, kerbs and pavements.
 const route={name,path,segments,length,width,town:width>7.5}
 roads.push(route);return route
}
// Pick buildable roadside plots. Keep their approach clear of shops and trees.
// Both the GPS and the terrain use the same plot and entrance coordinates.
function* prepareSites(){
 for(const [name,u,v,type] of area.places){
  yield
  const [X,Z]=xy([u,v])
  const radius=type==='wind'?54:26
  const waterworks=type==='falls'||type==='dam'
  let best=Infinity,site
  for(const n of nodes){
   const d=hypot(n.x-X,n.z-Z)
   if(d>best+radius+25||n.links.length!==2||shore(n.x,n.z)<4)continue
   const edge=n.links[0],dist=radius+edge.width+10
   for(const side of [-1,1]){
    const x=n.x+side*edge.dz*dist,z=n.z-side*edge.dx*dist
    const offset=hypot(X-x,Z-z)
    if(offset>=best||abs(x)>1450||abs(z)>1450)continue
    if(shore(x,z)<(waterworks?3:radius*.9)||nearest(x,z).gap<radius+2)continue
    if(sites.some(q=>hypot(q.x-x,q.z-z)<radius+q.radius+10))continue
    best=offset
    site={x,z,name,type,radius,entry:n,y:n.y,a:Math.atan2(n.x-x,n.z-z),waterworks}
   }
  }
  if(!site)throw Error('Missing plot for '+name)
  sites.push(site)
  const pad=radius+42
  index(parcels,site,site.x-pad,site.z-pad,site.x+pad,site.z+pad)
 }
}
// Garage, spray shop and car wash close to the centre, and things to knock over beside the roads.
function* prepareStreet(){
 const clear=(x,z,r)=>(area||x< -1100||x>1020||z>110)&&sites.every(q=>hypot(q.x-x,q.z-z)>r+q.radius+12)&&services.every(q=>hypot(q.x-x,q.z-z)>r+70)
 for(const [type,ideal] of [['garage',170],['spray',330],['wash',430]]){
  let best=Infinity,site
  yield
  for(const n of nodes){
   if(n.links.length!==2||shore(n.x,n.z)<20)continue
   const edge=n.links[0],d=abs(hypot(n.x-spawn.x,n.z-spawn.z)-ideal)
   if(d>=best||junctions.some(j=>hypot(j.x-n.x,j.z-n.z)<24)||edge.name===descent.name||exits.some(e=>e.route.name===edge.name))continue
   for(const side of [-1,1]){
    const dist=edge.width+17.5,x=n.x+side*edge.dz*dist,z=n.z-side*edge.dx*dist
    if(nearest(x,z).gap<14||shore(x,z)<20||!clear(x,z,11)||abs(level(z,x)-n.y)>2.4)continue
    best=d;site={x,z,type,radius:11,reach:dist,entry:n,y:n.y,a:Math.atan2(n.x-x,n.z-z)}
   }
  }
  if(site){services.push(site);index(parcels,site,x0(site,-30),z0(site,-30),x0(site,30),z0(site,30))}
 }
 const kinds=['tank','hoarding','logs','tank','scaffold','hoarding']
 for(let k=0;k<nodes.length&&traps.length<6;k++){
  if(k%200===0)yield
  const n=nodes[(k*379+91)%nodes.length],edge=n.links[0]
  if(n.links.length!==2||abs(n.x)>1250||abs(n.z)>1250||shore(n.x,n.z)<18||edge.name===descent.name)continue
  if(junctions.some(j=>hypot(j.x-n.x,j.z-n.z)<30)||hypot(n.x-spawn.x,n.z-spawn.z)<90||exits.some(e=>e.route.name===edge.name))continue
  for(const side of [-1,1]){
   const dist=edge.width+4.3,x=n.x+side*edge.dz*dist,z=n.z-side*edge.dx*dist
   if(nearest(x,z).gap<3.6||shore(x,z)<9||!clear(x,z,8)||abs(ground(x,z)-n.y)>1.3||traps.some(q=>hypot(q.x-x,q.z-z)<330))continue
   traps.push({x,z,y:ground(x,z),kind:kinds[traps.length],a:Math.atan2(n.x-x,n.z-z),road:Math.atan2(edge.dx,edge.dz),reach:dist});break
  }
 }
}
const x0=(q,d)=>q.x+d,z0=(q,d)=>q.z+d
export function buildPlan(id=townId){
 visit(id)
 for(const _ of planning());
}
export function* planning(){
 if(current.built)return
 current.built=true
 yield* bakeWater()
 descent=area?makeRegion(road):cityPlan(road)
 yield
 for(const e of exits){
  const from=nodes.reduce((a,n)=>hypot(n.x-e.from[0],n.z-e.from[1])<hypot(a.x-e.from[0],a.z-e.from[1])?n:a)
  const [bx,bz]=e.bend,reach=min(70,hypot(bx-from.x,bz-from.z)*.45,hypot(e.x-bx,e.z-bz)*.45)
  e.route=road(e.name,[[from.x,from.z],[bx,bz,reach],[e.x,e.z],[e.x+e.dx*TUBE,e.z+e.dz*TUBE]],6.4)
  e.node=e.route.path.at(-1)
 }
 checkpoints=[area?26:15, .21*descent.length, .49*descent.length,.75*descent.length,descent.length-17].map(s=>descent.segments.find(e=>e.s>=s))
 for(const n of nodes)if(n.links.length>2){n.reach=max(12,...n.links.map(e=>e.width+6));junctions.push(n)}
 for(const road of roads){
  for(const s of road.segments){
   s.near=junctions.some(n=>(s.a.x-n.x)**2+(s.a.z-n.z)**2<n.reach**2)
  }
 }
 yield
 if(area){
  yield* prepareSites()
  // Place timing arches on clear stretches, away from merging lanes.
  checkpoints=checkpoints.map(e=>{
   const clear=q=>!q.near&&[-1,1].map(s=>s*(q.width+.58)).every(d=>nearest(q.a.x+q.dz*d,q.a.z-q.dx*d).gap>.16)
   return descent.segments.filter(q=>Math.abs(q.s-e.s)<125&&q.s>=12&&q.s<descent.length-12&&clear(q))
    .sort((a,b)=>abs(a.s-e.s)-abs(b.s-e.s))[0]||e
  })
  yield* prepareStreet()
  return
 }
 yield* prepareStreet()
 for(const s of [...bridges,...tunnels])for(let i=0;i<s.length;i+=.72){
  if(bridges.includes(s)?shore(s.x+i*s.dx,s.z+i*s.dz)>9:i<8||i>s.length-8)continue
  for(const side of [-1,1]){
   const r=side*(s.width+.46)
   solid(s.x+i*s.dx+s.dz*r,s.z+i*s.dz-s.dx*r,.49,.49,true)
  }
 }
}
export function nearest(x,z){
 let edge,best=Infinity,t=0
 const edges=grid.get(key(x,z))
 if(edges)for(const e of edges){
  const u=x-e.a.x,v=z-e.a.z,l=max(0,min(e.d,u*e.dx+v*e.dz))
  const d=(u-e.dx*l)**2+(v-e.dz*l)**2
  if(d<best){best=d;edge=e;t=l}
 }
 if(!edge)return {dist:Infinity,gap:Infinity}
 const dist=Math.sqrt(best)
 return {edge,dist,gap:dist-edge.width,x:edge.a.x+t*edge.dx,z:edge.a.z+t*edge.dz,t}
}
export function ground(x,z,gap=nearest(x,z).gap){
 const shoreDist=shore(x,z)
 if(shoreDist<0&&!onSpan(x,z))return max(-6,shoreDist*.26)
 const base=level(z,x)
 if(area){
  const h=area.rise*ramp((abs(z)+abs(x)*.31-170)/680)
  const ridge=.55+.17*sin(z*.024+x*.016)+.14*sin(x*.041-z*.004)+.11*cos(x*.009+z*.033)
  const side=8+h*.68+38*ramp((abs(x)-720)/350)
  const openSlope=ramp((abs(x)+abs(z)-360)/290)*ramp((sin(x*.006+z*.004)+.15)/.86)
  const relief=side*ridge*(1-openSlope)-min(base*.59,side*.55)*openSlope
  // Smooth bank transitions outside the road bed. The plateau remains intact on bridges.
  const bank=ramp((gap-1)/25)*(1-ramp(shoreDist/78))
  let y=base*(1-.99*bank)+relief*ramp((gap-9)/65)*ramp(shoreDist/48)
  return settled(x,z,gap,y)
 }
 if(gap<5||x>=-1000&&x<=960&&z>=-1110&&z<=60)return settled(x,z,gap,base)
 const hills=8+52*ramp((z-915)/290)+24*ramp((abs(x)-950)/300)+14*ramp((-z-1095)/285)
 const v=.47+.22*sin(.019*x+.004*z)+.18*cos(.024*z-.006*x)+.11*cos(.012*x+.023*z)
 return settled(x,z,gap,base+v*hills*ramp((gap-5)/34)*ramp(shoreDist/44))
}
// The level yard of a shop, and its driveway down or up to the edge of the road.
const YARD=12.8
export function yard(q,x,z,gap=nearest(x,z).gap){
 const dx=x-q.x,dz=z-q.z,u=dx*sin(q.a)+dz*cos(q.a),v=abs(dx*cos(q.a)-dz*sin(q.a))
 if(u>q.reach)return null
 const run=max(0,u-YARD),s=run/(run+max(.01,gap)),side=max(0,v-6.6-1.8*s,-7.6-u)
 return side>14?null:{y:q.y+.04+(level(z,x)-q.y-.04)*ramp(s),k:1-ramp(side/14),paved:side<=0}
}
// Level plots for the landmarks and shops.
function settled(x,z,gap,y){
 const lots=gap>0&&parcels.get(key(x,z))
 if(lots)for(const q of lots){
  if(q.reach){const c=yard(q,x,z,gap);if(c)y+=(c.y-y)*c.k;continue}
  if(gap>.5)y+=(q.y-y)*ramp((gap-.5)/10)*(1-ramp((hypot(x-q.x,z-q.z)-q.radius)/42))
 }
 return y
}
// Soil below a shop's paving lies deeper, so the coarse terrain never shows through it.
export function soil(x,z){
 const {gap}=nearest(x,z),y=ground(x,z,gap)
 return services.some(q=>abs(x-q.x)<32&&abs(z-q.z)<32&&yard(q,x,z,gap)?.paved)?y-.3:y
}
visit(townId)
export function district(x,z){
 const tunnel=bore(x,z)
 if(tunnel?.u>0)return tunnel.e.name
 if(area){
  if(shore(x,z)<0)return 'Bridge'
  for(const site of sites)if(hypot(x-site.x,z-site.z)<119)return site.name
  return area.name
 }
 const u=630-x/4,v=565-z/4
 const span=bridges.find(s=>within(x,z,s,.48))
 if(span)return span.name
 if(inBore(x,z))return 'Silver Tunnel'
 if(v<290)return 'North Ridge'
 if(v<546||u<375||u>920)return 'Lakeshore'
 if(v>=735&&u>=640)return 'Airport District'
 if(v>704&&u<560)return 'Industrial Zone'
 if(u<570&&v<=635)return 'Old Town'
 if(u>=740||v<634)return 'Waterfront'
 return 'Downtown'
}
export function pointAt(route,s){
 const arr=route.segments
 let lo=0,hi=arr.length
 while(hi-lo>1){const m=(hi+lo)>>1;if(arr[m].s<=s)lo=m;else hi=m}
 const e=arr[lo],l=s-e.s
 return {x:e.a.x+e.dx*l,z:e.a.z+e.dz*l,a:Math.atan2(e.dx,e.dz)}
}
