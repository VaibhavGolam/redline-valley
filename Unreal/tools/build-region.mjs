import fs from 'node:fs'
const data='Unreal/RedlineValley/Content/Data/',cuts={amboli:[1250,6351],kumbharli:[900,6001],varandha:[2500,7601],karul:[575,5675],bhuibawada:[0,5088],tamhini:[0,5101],amba:[1700,6801],sawantwadi:[0,1901]};

const keys=Object.keys(cuts),order=[7,0,3,4,6,1,5,2],reverse=[3,1,2]
const names=['Sawantwadi','Amboli Road','Amboli Nagar','Gaganbawada','Bhuibawada','Amba Heights','Pophali','Mulshi Hills']
const {sin,cos,atan2,hypot,PI,min,max,round}=Math
const dir=(a,b)=>atan2(b[1]-a[1],b[0]-a[0]),dist=(a,b)=>hypot(b[0]-a[0],b[1]-a[1])
const offset=([x,y,h],a,d,u=0)=>[x+d*cos(a)-u*sin(a),y+d*sin(a)+u*cos(a),h]
const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2)
const sections=order.map((k,i)=>{
 const id=keys[k],[s,e]=cuts[id],p=[],a=new Float32Array(fs.readFileSync(data+id+'_road.bin').buffer)
 for(let j=s;j<e;j++)p.push([...a.slice(3*j,3*j+3)])
 if(reverse.includes(k))p.reverse()
 return {id,k:k===5?6:k===6?7:k===7?8:k,down:reverse.includes(k),p}
})
const saw=sections[0].p,west=offset(saw[0],dir(saw[0],saw[12]),-1230),east=offset(saw.at(-1),dir(saw.at(-10),saw.at(-1)),1350)
const axis=dir(west,east),rad=9700,theta=2*Math.asin(dist(west,east)/2/rad),step=(2*PI-theta)/7
const origin=offset(mid(west,east),axis,0,rad*cos(theta/2)),alt=[113,90,370,652,145,653,190,610]
const towns=names.map((name,i)=>{
 const a=axis+(i?theta/2+(i-1)*step:-theta/2),c=offset(origin,a-PI/2,rad); c[2]=alt[i]
 return {name,c,a:i===1?dir(saw.at(-12),saw.at(-1)):a}
})
let points=[],length=0
function append(p){
 if(points.length){let d=dist(points.at(-1),p);if(d<.01)return;length+=d}
 points.push(p)
}
function bridge(end,tangent){
 let a=points.at(-1),d=dist(a,end),b=offset(a,dir(points.at(-6),a),min(370,d*.32)),c=offset(end,tangent,-min(370,d*.32))
 let n=Math.ceil(d/1.6)
 for(let i=1;i<=n;i++){let t=i/n,u=1-t;append(a.map((x,j)=>x*u**3+3*b[j]*t*u*u+3*c[j]*t*t*u+end[j]*t**3))}
}
for(let i=0;i<8;i++){
 let r=sections[i],p=r.p
 if(i){
  const {c,a}=towns[i],next=towns[(i+1)%8].c
  bridge(offset(c,a,-510),a)
  towns[i].s=length+510
  for(let j=-508;j<=510;j+=2)append(offset(c,a,j))
  const axis=dir(c,next),center=mid(c,next),turn=axis-dir(p[0],p.at(-1)),base=mid(p[0],p.at(-1))
  const factor=(next[2]-c[2])/(p.at(-1)[2]-p[0][2]),dh=c[2]-p[0][2]*factor
  Object.assign(r,{turn,center,base,factor,dh})
  p=p.map(([x,y,h])=>[center[0]+(x-base[0])*cos(turn)-(y-base[1])*sin(turn),center[1]+(x-base[0])*sin(turn)+(y-base[1])*cos(turn),h*factor+dh])
  bridge(p[0],dir(p[0],p[6]))
 }
 r.start=length
 for(let q of p)append(q)
 r.end=length
}
const entry=dir(saw[0],saw[6]);bridge(offset(saw[0],entry,-570),entry)
for(let j=-568;j<=0;j+=2)append(offset(saw[0],entry,j))
console.log('Loop',length,sections.map(s=>s.id+':'+round(s.start)).join(' '))
let grid=new Map(),errors=0
for(let j=0;j<points.length;j+=3){
 let p=points[j],x=Math.floor(p[0]/30),y=Math.floor(p[1]/30)
 for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++)for(let k of grid.get(u+','+v)||[]){
 if(j-k>42&&points.length-j+k>42&&dist(p,points[k])<10){if(errors++%70===0)console.log('close',j,k,p.map(round))}
 }
 let key=x+','+y;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(j)
}
console.log('conflicts',errors)

if(errors)throw Error("Route folds back on itself")
const doc=JSON.parse(fs.readFileSync(data+'sawantwadi_town.json'))
doc.regions=[]
doc.pass=sections.map(({k,start,end,down})=>({k,start,end,down}))
doc.props=[]
let seed=1701
const rand=n=>{seed=(seed*16807)%2147483647;return Math.floor(n*seed/2147483647)}
for(let i=1;i<8;i++){
 const {s,c,a,name}=towns[i],pitch=92+i%3*8,width=86+i%4*8
 const center=s+(i%3-1)*24
 // A local street fan. Each axis has its own slope and terminates at a
 // cross street. The sign of the slope follows the contour of the village.
 const [slopes,short,shops,homes,tree,anchor]=[
  null,
  [[0,0,.26,.26,.26,0,0],[1,-2], [0,3,7,8],['house0','house2','shop1'],'palm','pump'],
  [[-.37,-.25,-.13,0,.13,.25,.37],[-1,1], [2,5,9],['house4','house7','wada2'],'banana','hall1'],
  [[.05,.24,.08,0,-.08,-.24,-.05],[2,-2], [4,6],['wada0','wada1','wada3'],'palm','temple'],
  [[-.29,-.29,-.29,-.29,-.29,-.29,-.29],[1,-1,2], [1,7,9],['shop0','house1','house6'],'banana','busstand'],
  [[.31,.17,0,-.12,0,.17,.31],[-2,-1,1], [0,4,5],['block1','block3','block5'],'palm','hall0'],
  [[0,-.16,-.32,-.16,0,.16,.32],[1,2], [3,6,8],['block0','yard','block2'],'banana','stand'],
  [[-.32,-.16,0,.14,0,-.16,-.32],[-1,-2], [2,8],['house3','house5','garden'],'palm','hall2']
 ][i]
 const side=i%2?1:-1
 const axisAt=(k,z)=>k*pitch+slopes[k+3]*z*width
 const xy=(u,v)=>offset(c,a,u+center-s,v)
 const pt=(u,v)=>xy(axisAt(round(u/pitch),v/width),v)
 const ends=k=>short.includes(k)?(side>0?[-1,2]:[-2,1]):[-2,2]
 const street=(p,q)=>doc.streets.push({line:[...p,...q],shut:[false,false],half:4.2})
 const first=doc.streets.length+1
 for(let x=-3;x<=3;x++)street(...ends(x).map(z=>pt(x*pitch,z*width)))
 for(let z of [-2,-1,1,2])street(pt(-3*pitch,z*width),pt(3*pitch,z*width))
 // Outer bypass, two chords and a hill road distinguish each district.

 const trail=[pt(-3*pitch,side*width),xy(-3*pitch-70,side*(width+55)),xy(-3*pitch-78,side*(2*width+36)),xy(-2*pitch,side*(2*width+90)),xy(0,side*(2*width+70+i*5)),xy(2*pitch,side*(2*width+88)),xy(3*pitch+78,side*(2*width+42)),xy(3*pitch+70,side*(width+59)),pt(3*pitch,side*width)]
 // Interpolate the bypass through the exact feeder junctions. Avoid sudden
 // road-normal changes when a tyre is against the outside kerb.
 const arc=[]
 for(let j=0;j<trail.length-1;j++){
  let b=trail[j],c=trail[j+1],a=trail[j-1]??offset(b,towns[i].a,80),d=trail[j+2]??offset(c,towns[i].a,-80)
  let n=Math.ceil(dist(b,c)/2)
  for(let v=0;v<n;v++){
   const t=v/n
   arc.push(b.map((q,k)=>q+(c[k]-q)*t*t*(3-2*t)+.5*t*(1-t)*((c[k]-a[k])*(1-t)-(d[k]-q)*t)))
  }
 }
 arc.push(trail.at(-1))
 doc.streets.push({line:arc.flat(),half:3.8,shut:[false,false]})
 for(let k of [0,2*side])street(pt(k*pitch,2*side*width),trail[4+k/2])
 doc.regions.push({name,center,first,pitch,width})
 function place(id,u,v,yaw){let [x,y]=xy(u,v);doc.props.push([id,x,y,PI/2-a-yaw])}
 for(let x=-3;x<3;x++)for(let z=-2;z<=2;z++)for(let face of [-1,1]){
  const main=z===0, landmark=x===0&&main&&face===1
  const l=axisAt(x,z),r=axisAt(x+1,z),midpoint=(l+r)/2
  if(landmark)place(anchor,pitch*.5,24,-PI/2)
  if(main&&x===0&&face===-1)continue // skyline landmark across the road
  let count=min(5,Math.floor((r-l-23)/19))
  for(let j=0;j<count;j++){
   const u=midpoint+(j-(count-1)/2)*19,v=z*width+face*(main?16:17+rand(5))
   if(!landmark){
    let model=homes[rand(homes.length)]
    if(main){
     // Shops cluster around the central square. The approaches retain their own skyline.
     const row=[null,['shop0','shop7','drive','shop8'],['house4','garden','house7','wada2'],
      ['wada3','wada0','wada1','toys1'],['market0','market1','market2','shop9'],
      ['block5','block1','block3','shop4'],['yard','block0','block2','yard'],
      ['garden','house3','garden','house5']][i]
     model=x===-1&&face===1?'shop'+shops[rand(shops.length)]:row[(j+x+3)%row.length]
    }
    place(model,u,v,-face*PI/2)
   }
   if((j===0||j===count-1)&&(!main||i===1||i===7||x%2===0))place(tree+rand(tree==='palm'?3:2),u,z*width+face*9,0)
  }
  if(face===1)place('lamp',midpoint,z*width+6.5,-PI/2)
  if(main&&face===-1&&x!==0)place('bench',midpoint+5,-8,PI/2)
 }
}
// Short approach roads share the same junction graph and road surface as the towns.
// End before the pump islands, coach bays or steps. Keep through-road IDs stable.
function access(start,end,district){
 doc.streets.push({line:[...start,...end],half:3.65,shut:[false,true],district})
}
for(const [x,z,h,u,v] of [
 [204.24,1538.54,114.85,193.6,1551.7], // fuel
 [-242.08,1103.14,105.14,-227.5,1101.18], // bus terminal
 [-382.30,713.95,107.78,-414,705.5], // palace gate
 [-385.49,3.27,116.17,-371,8.3] // old jail
])access([x,z,h],[u,v,h],-1)
for(let i=0;i<7;i++){
 const {a,c,s}=towns[i+1],r=doc.regions[i],x=r.center-s+r.pitch*.5
 // Split the approach from the crossing, on the high street side of the building.
 const u=x+(i===0?4:0)
 access(offset(c,a,u,0),offset(c,a,u,[19,14,16,12,14,17,14][i]),i)
}
fs.writeFileSync(data+'region_town.json',JSON.stringify(doc))
fs.writeFileSync(data+'region_road.bin',Buffer.from(new Float32Array(points.flat()).buffer))
// Blend the source hills in the new coordinate system. Flatten street blocks
// and interpolate the gaps between surveys with the connector road heights.
const stepM=20,n=1313,ox=-22400,oy=-20000
const terrain=new Float32Array(n*n+5),ints=new Int32Array(terrain.buffer)
ints[0]=ints[1]=n;terrain.set([ox,oy,stepM],2)
const near=new Float32Array(n*n).fill(1e8),height=new Float32Array(n*n),part=new Int8Array(n*n).fill(-1)
let run=0
points.forEach(([x,y,h],j)=>{
 if(j)run+=dist(points[j],points[j-1])
 if(j%6)return
 const idx=sections.findIndex(r=>run>=r.start&&run<=r.end)
 const col=round((x-ox)/20),row=round((y-oy)/20)
 for(let v=row-65;v<=row+65;v++)for(let u=col-65;u<=col+65;u++){
  let k=v*n+u,d=(x-ox-u*20)**2+(y-oy-v*20)**2
  if(d<near[k]){near[k]=d;part[k]=idx;height[k]=h}
 }
})
const sample=sections.map(({id,turn=0,center=[0,0],base=[0,0],factor=1,dh=0})=>{
 let b=fs.readFileSync(data+(['karul','bhuibawada'].includes(id)?'gaganbawada':id)+'_dem.bin')
 let a=new Float32Array(b.buffer,b.byteOffset,b.byteLength/4),w=b.readInt32LE(),h=b.readInt32LE(4)
 return (x,y)=>{
  let u=round((base[0]+(x-center[0])*cos(turn)+(y-center[1])*sin(turn)-a[2])/a[4]),v=round((base[1]-(x-center[0])*sin(turn)+(y-center[1])*cos(turn)-a[3])/a[4])
  return factor*a[5+max(0,min(h-1,v))*w+max(0,min(w-1,u))]+dh
 }
})
for(let v=0;v<n;v++)for(let u=0;u<n;u++){
 let k=v*n+u,x=ox+u*20,y=oy+v*20,d=Math.sqrt(near[k]),p=part[k],z=height[k]
 let rise=sin(x/225)+cos(y/367)+sin(x/83+y/91)*.22
 let h=p>=0?sample[p](x,y):z+min(d*.25,170)*rise
 if(hypot(x+400,y-400)<1900)h=sample[0](x,y)
 for(let i=1;i<=7;i++){
  let {c,a}=towns[i],r=max(Math.abs((x-c[0])*cos(a)+(y-c[1])*sin(a))-456,Math.abs((x-c[0])*sin(a)-(y-c[1])*cos(a))-385)
  if(r<240)h=c[2]+max(0,r/240)*(h-c[2])
 }
 terrain[k+5]=h+(570+rise*113-h)*max(0,min(1,(d-650)/550))
}
fs.writeFileSync(data+'region_dem.bin',Buffer.from(terrain.buffer))
console.log(doc.regions.map(t=>t.name+' '+round(t.center)),doc.props.length,doc.streets.length)
