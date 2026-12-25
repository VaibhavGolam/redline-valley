// The playable city is a 750 × 750 crop of the supplied 1254 px regional chart.
// The chart's printed scale belongs to the larger concept, not this prototype.
export const scale=4, origin=[630,565]
export const X=u=>(630-u)*scale,Z=v=>(565-v)*scale
export const world=([u,v])=>[X(u),Z(v)]
export const cityX=[420,456,492,528,564,600,636,672,708,744,780,816]
export const cityZ=[628,660,692,724,756,788,820]
export const blocks=[]
export const runway={x:X(772),z:Z(779),a:1.47,width:39,length:520}
export function onRunway(x,z){
 const u=x-runway.x,v=z-runway.z,c=Math.cos(runway.a),s=Math.sin(runway.a)
 return Math.abs(u*c-v*s)<runway.width/2&&Math.abs(u*s+v*c)<runway.length/2
}
// Single shoreline with the city peninsula on the south side.
export const outline=[
 [521,312],[565,300],[638,301],[681,316],[725,345],[808,371],[863,392],[895,419],
 [907,448],[891,482],[902,512],[920,539],[918,580],[926,610],[945,644],[956,685],
 [951,719],[942,779],[921,766],[915,716],[887,683],[864,667],[844,649],[815,615],[766,591],
 [736,585],[694,601],[653,605],[610,597],[588,572],[566,540],[498,546],[445,539],
 [409,513],[391,522],[392,555],[382,602],[374,636],[365,663],[352,686],[358,720],
 [390,772],[424,811],[486,821],[533,840],[521,848],[453,824],[398,794],[350,762],
 [333,726],[331,688],[344,653],[350,592],[362,548],[383,509],[379,473],[397,435],
 [418,413],[449,377],[477,359]
].map(world)
export const bridges=[
 {name:'Skybridge',a:[816,660],b:[958,600],width:7},
 {name:'Old Port Bridge',a:[420,556],b:[306,556],width:6},
 {name:'Foundry Bridge',a:[420,692],b:[291,692],width:6},
 {name:'Airport Bridge',a:[876,756],b:[975,775],width:6}
]
export const tunnels=[{name:'Silver Tunnel',a:[688,255],b:[783,255],width:6}]
for(const s of [...bridges,...tunnels]){
 const [x,z]=world(s.a),[X,Z]=world(s.b)
 const length=Math.hypot(X-x,Z-z),a=Math.atan2(X-x,Z-z)
 Object.assign(s,{x,z,length,angle:a,dx:(X-x)/length,dz:(Z-z)/length})
}
export function within(x,z,s,margin=0){
 const u=x-s.x,v=z-s.z,d=u*s.dx+v*s.dz
 return d>=0&&d<=s.length&&Math.abs(u*s.dz-v*s.dx)<s.width+margin
}
export function cityPlan(build){
 const road=(name,uv,w)=>build(name,uv.map(([x,z,r])=>[X(x),Z(z),r*scale]),w)
 const cn=['Harbour Road','Chapel Lane','Station Road','Foundry Street','Civic Avenue','Market Street','Central Avenue','Union Street','Terminal Way','Park Road','Quay Street','Marina Drive']
 const rn=['Lake Drive','King Street','Grand Boulevard','Exchange Road','Mill Lane','Freight Road','South Quay']
 const grid=cityX.map((u,i)=>cityZ.filter((v,j)=>j<=3||j<=5&&i<=6||i>=3&&i<=6))
 grid.forEach((vs,i)=>{
  const x=cityX[i]
  const top=i<5?[556,592]:i===5||i===6||i===7?[616]:i===8?[608]:i===9?[602]:i===10?[612]:[]
  road(cn[i],[...top,...vs].map(v=>[x,v]),i%4===0?9.2:7.6)
 })
 cityZ.forEach((v,j)=>road(rn[j],cityX.filter((u,i)=>grid[i].includes(v)).map(u=>[u,v]),[0,2].includes(j)?9.2:7.6))
 for(let j=0;j<cityZ.length-1;j++)for(let i=0;i<cityX.length-1;i++){
  if(grid[i].includes(cityZ[j])&&grid[i+1].includes(cityZ[j])&&grid[i].includes(cityZ[j+1])&&grid[i+1].includes(cityZ[j+1]))
   blocks.push([cityX[i],cityZ[j],cityX[i+1],cityZ[j+1]])
 }
 for(const v of [556,592])road(v===556?'Old Town Quay':'Clocktower Lane',cityX.slice(0,5).map(x=>[x,v]),7.6)
 for(const v of [556,592])for(const x of cityX.slice(0,4))blocks.push([x,v,x+36,v+36])
 road('Waterfront Promenade',[[564,556],[584,596,8],[600,616],[636,616],[672,616],[708,608],[744,602],[780,612],[816,628]],7.6)
 road('Harbour Loop',[[420,556],[396,575,6],[395,613,13],[390,654],[378,692],[376,726,10],[404,775,9],[465,805,12],[528,820]],6)
 road('Fish Market',[[390,654],[420,660]])
 road('Airport Parkway',[[636,820],[680,820],[748,836,16],[810,833,14],[876,800,13],[896,776,7],[876,756],[858,711,10],[816,660]],6.5)
 road('Arrivals',[[636,756],[660,756,8],[680,779,8],[680,820]])
 road('Cargo Road',[[672,724],[698,737,10],[816,724],[876,756]])
 road('Departures',[[680,820],[737,811,8],[803,817,9],[854,793,12],[876,756]])
 road('South Ring',[[528,820],[555,853,14],[627,870],[695,852,9],[680,820]],6)
 road('South Interchange',[[627,870],[623,920,12],[815,882,18],[975,775]],6)
 road('Western Pass',[[291,692],[289,617,20],[306,556],[280,477,17],[298,418,20],[386,366,13],[444,320,14],[520,296]],6)
 road('Lakeshore Highway',[[306,556],[353,532,12],[354,475,18],[374,420,12],[428,378,12],[489,325,10],[520,296],[581,286],[651,289,10],[744,339,9],[843,365,12],[918,397,12],[950,435],[945,496,10],[961,551,10],[958,600],[980,659,11],[975,775]],6.5)
 road('High Ridge',[[520,296],[478,264,10],[471,230,13],[545,205,10],[615,209],[662,212,12],[688,255]],6)
 road('East Ridge',[[783,255],[850,288,16],[913,356,9],[980,382,18],[950,435]],6)
 for(const s of [...bridges,...tunnels])road(s.name,s.name==='Foundry Bridge'?[s.a,[378,692],s.b]:[s.a,s.b],s.width)
 return road('Pine Drop',[[615,209],[615,220,4],[544,226,7],[539,235,4],[554,240,5],[646,242,7],[663,250,6],[657,260,5],[582,266,7],[575,275,4],[581,286]],5.6)
}
