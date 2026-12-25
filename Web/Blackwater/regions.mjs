// Reference map coordinates. One chart unit represents two game metres.
export const xy=([u,v])=>[(768-u)*2,(512-v)*2]
export const regions={
 harbor:{name:'Blackwater City',tone:0x448644,accent:0x157e83,run:'Heights Sprint',base:52,
  xs:[525,600,676,756,838,916],ys:[372,448,525,615],start:[710,525],rise:95,
  water:[[610,28],[695,35],[626,138],[457,210],[410,299],[264,392],[212,523],[262,676],[278,771],[202,866],[145,867],[226,745],[169,530],[197,376],[340,274],[405,173],[560,120]],
  bay:[[1200,370],[1470,340],[1470,970],[455,970],[501,851],[710,790],[871,782],[1030,676],[1178,622],[1232,517]],
  places:[['City Hospital',962,397,'hospital'],['University',404,508,'college'],['Container Port',812,722,'port'],['Northside Heights',971,176,'villa'],['Riverside Homes',627,302,'villa'],['Eastshore',1091,482,'villa'],['Steelworks',385,705,'plant'],['Blackwater Dam',610,96,'dam']],
  lines:[
   ['University Drive',[525,525],[310,597],[288,503,45],[348,420,30],[430,386],[525,372]],
   ['West Bridge',[310,597],[132,552,45],[77,586,28],[97,745,35],[252,835],[345,804,25],[525,615]],
   ['Port Way',[310,597],[337,650,21],[525,615],[550,713,24],[698,725],[760,665],[916,615],[1042,625,26],[1095,575]],
   ['Container Road',[698,725],[811,750,22],[941,688,24],[916,615]],
   ['Blackwater Dam',[430,386],[386,310,34],[388,155,50],[530,87,38],[689,115],[824,185,46],[866,284]],
   ['Riverside Way',[525,372],[501,312,26],[566,246,26],[716,223,30],[805,256,26],[866,284],[916,372]],
   ['Heights Sprint',[961,90],[888,125,24],[932,184,23],[843,210,29],[866,284],[676,332,20],[676,372]],
   ['East Shore',[961,90],[1086,86],[1053,181,25],[1124,224,31],[1067,340],[916,372]],
   ['Mariners Row',[916,448],[1012,438,26],[1067,340],[1193,293,45],[1372,286,25],[1434,249,27],[1374,161,34],[1086,86]],
   ['Harbour Crescent',[916,525],[1024,525,26],[1095,575],[1160,599,25],[1197,493,36],[1154,424,28],[1067,340]]
  ]},
 pine:{name:'Pine Valley',tone:0x326b46,accent:0x317447,run:'Forest Peak',base:46,
  xs:[575,664,763,852,938],ys:[391,461,521,579],start:[711,521],rise:160,
  water:[[1220,243],[1251,242],[1200,352],[1136,405],[1110,551],[1040,619],[950,624],[886,705],[958,770],[921,859],[773,893],[645,835],[613,745],[688,683],[825,667],[927,598],[1021,593],[1086,530],[1110,392],[1173,332]],
  places:[['Forest Station',1001,447,'station'],['Pine Ridge Camp',391,361,'camp'],['Lookout Tower',562,176,'tower'],['Waterfall Point',1215,263,'falls'],['Lumber Mill',446,672,'mill'],['Ranger Base',1140,734,'radio'],['West Outpost',186,486,'tower'],['East Outpost',1347,508,'tower']],
  lines:[
   ['Forest Peak',[875,96],[792,111,26],[863,163,22],[956,206,29],[922,264,24],[800,273,26],[763,331,24],[763,391]],
   ['Lookout Pass',[875,96],[793,55,26],[672,115,27],[536,151,36],[506,274,40],[444,343],[493,393,22],[575,391]],
   ['Pine Ridge',[575,521],[465,488],[324,539,35],[169,521,34],[194,419,38],[327,372,25],[444,343]],
   ['Mill Road',[465,488],[520,563,24],[355,611,24],[439,710,23],[597,727],[575,579]],
   ['Pine Lake',[597,727],[588,852,34],[721,921,50],[939,908,41],[1049,813,38],[1192,787],[1361,760,35],[1320,582,32],[1340,510]],
   ['Forest Bridge',[938,521],[1050,473,26],[1127,521],[1221,472,34],[1340,510],[1380,304,51],[1257,209,34],[990,120,40],[875,96]],
   ['Ranger Way',[938,579],[997,657,22],[1070,677,30],[1192,787]]
  ]},
 blackwood:{name:'Blackwood',tone:0x315935,accent:0x8b3d39,run:'Logging Pass',base:36,
  xs:[405,562,698,798,911,1083],ys:[393,491,540,634],start:[622,540],rise:118,
  water:[[180,212],[209,222],[143,425],[249,570],[265,627],[167,780],[292,958],[138,954],[93,783],[197,607],[95,448]],
  places:[['Town Square',748,574,'square'],['Police Station',480,437,'police'],['Rail Yard',1184,674,'station'],['Hospital',996,449,'hospital'],['Market',495,582,'market'],['Bus Terminal',627,681,'bus'],['Blackwood Falls',182,231,'falls'],['Logging Camp',599,158,'mill'],['Comms Tower',1065,231,'radio'],['Factory',893,707,'plant'],['Blackwood Dam',207,891,'dam']],
  lines:[
   ['Logging Pass',[600,111],[519,133,21],[584,196,26],[423,232],[358,316,33],[230,383,27],[256,540]],
   ['King Street',[256,540],[405,540]],['Market Row',[256,540],[326,603,27],[405,634]],
   ['Dam Road',[256,540],[71,565,27],[58,806,31],[109,915,23],[330,876,25],[405,781,27],[562,736],[562,634]],
   ['North Road',[600,111],[776,135,34],[867,258],[745,301],[562,284],[423,232]],
   ['Rail Road',[562,284],[562,393]],['Station Road',[745,301],[698,393]],
   ['Relay Hill',[867,258],[978,184,28],[1109,272,27],[1083,393]],
   ['Freight Bypass',[1083,540],[1202,545,31],[1354,621,26],[1304,730,28],[1074,805,34],[800,807,33],[698,736],[562,736]],
   ['Terminal Lane',[698,736],[698,634]]
  ]},
 silver:{name:'Silver Hills',tone:0x729042,accent:0xaf6928,run:'Observatory Run',base:66,
  start:[735,404],rise:149,
  water:[[1426,373],[1482,392],[1389,492],[1247,568],[1162,734],[1189,942],[905,965],[942,816],[1077,694],[1175,518],[1331,475]],
  places:[['Silver Observatory',842,134,'dome'],['Hilltop Lookout',273,222,'tower'],['Silverstone Quarry',1197,274,'mine'],['Comms Tower',210,470,'radio'],['Hospital',512,445,'hospital'],['College',1001,548,'college'],['Fuel Station',745,699,'fuel'],['Silver Hills Dam',1078,756,'dam'],['Industrial Zone',427,676,'plant']],
  lines:[
   ['Observatory Run',[846,105],[705,94,28],[738,154,18],[606,155,24],[651,213,22],[557,260],[620,343,26],[620,500]],
   ['Outlook Drive',[557,260],[414,336],[220,382,23],[296,301,23],[200,259,23],[328,182,29],[542,100,39],[742,41,23],[846,105]],
   ['Silverstone Road',[846,105],[807,224,37],[929,281],[1024,356],[1216,324,37],[1284,433]],
   ['College Avenue',[929,281],[888,396,25],[878,500],[1024,356],[1140,443,31],[1284,433]],
   ['East Bridge',[1284,433],[1447,482,40],[1408,674,33],[1212,753],[939,794],[803,734,38],[749,640]],
   ['West Way',[620,500],[509,543,18],[353,490],[414,336]],
   ['Factory Road',[353,490],[288,609,27],[498,719,32],[609,738],[749,640]],
   ['Silver Dam',[609,738],[548,879,36],[714,854,40],[939,794]]
  ]},
 redstone:{name:'Redstone Valley',tone:0xc46c38,accent:0xb73420,run:'Canyon Run',base:39,
  xs:[592,684,773,861,948,1050],ys:[351,417,500,575],start:[724,500],rise:127,
  water:[[953,108],[987,124],[935,290],[933,428],[766,605],[686,718],[660,875],[564,914],[605,720],[734,557],[889,406],[901,270]],
  places:[['Redstone Mine',435,276,'mine'],['North Ridge',729,115,'radio'],['Windfarm',1102,140,'wind'],['Ranch Fields',1210,273,'ranch'],['Refinery',1328,587,'plant'],['Valley Station',909,699,'station'],['Redstone Dam',662,789,'dam'],['Canyon Overlook',310,466,'tower']],
  lines:[
   ['Canyon Run',[739,72],[861,131],[831,191,25],[692,210,25],[605,300,24],[684,351]],
   ['Mine Road',[739,72],[546,150,45],[363,192,29],[312,342,38],[406,390],[592,417]],
   ['Overlook',[406,390],[230,481,37],[321,549,25],[436,522,22],[592,500]],
   ['Ranch Drive',[861,131],[1024,212,43],[1234,182,35],[1403,302,40],[1353,421],[1193,400,33],[1050,417]],
   ['Refinery Road',[1050,575],[1190,546,39],[1353,421],[1412,654,37],[1224,782,26],[991,714],[948,575]],
   ['Dam Highway',[592,575],[438,606,23],[386,756,24],[545,834,26],[732,803],[991,714]],
   ['Valley Station',[732,803],[785,723,20],[861,699,26],[861,575]]
  ]},
 dead:{name:'Dead Valley',tone:0xa77a4d,accent:0x91412b,run:'Quarry Rush',base:68,
  xs:[569,668,771,881,1001],ys:[364,434,503,575,653],start:[714,503],rise:141,water:[],
  places:[['Abandoned Mine',376,439,'mill'],['Radio Tower',338,242,'radio'],['Dead Valley Quarry',986,192,'mine'],['Processing Plant',1153,452,'plant'],['Truck Yard',1124,684,'truck'],['Motel',522,729,'inn'],['Highway Outpost',721,824,'tower'],['Medical Centre',605,538,'hospital'],['Fuel Station',940,544,'fuel'],['Market',718,472,'market']],
  lines:[
   ['Quarry Rush',[957,92],[801,113],[823,197,32],[713,239,32],[779,294,22],[668,364]],
   ['Radio Ridge',[801,113],[570,127,33],[412,236,22],[504,259,26],[428,321,24],[569,364]],
   ['Mine Street',[428,321],[298,391,28],[262,573,36],[440,575],[569,575]],
   ['Outpost Pass',[440,575],[539,666,27],[412,795,27],[657,872,41],[769,797],[771,653]],
   ['Truck Bypass',[769,797],[942,747,35],[1197,799,26],[1256,642,32],[1113,575],[1001,575]],
   ['Works Road',[1113,575],[1271,410,35],[1158,338,29],[1001,364]],
   ['Quarry Track',[1158,338],[1100,260,24],[1222,191,30],[1104,112,26],[957,92]]
  ]}
}
// The town being driven or built. Everything that reads these follows a change of town.
export let key,area,arid
export function setArea(id){
 key=id;area=Object.hasOwn(regions,id)?regions[id]:null;arid=['redstone','dead'].includes(id)
}
setArea(globalThis.location?(location.hash?.slice(1)||'harbor'):'')
export const townName=id=>regions[id]?.name||'Blackwater Lake'
// Highways between the towns. Each end: town, road node it leaves from, bend, tunnel mouth on the map edge.
export const highways=[
 ['Timber Highway',['blackwood',[-671.1,464.3],[-1200,425],[-1500,425]],['pine',[1181.8,48],[1320,200],[1500,200]]],
 ['Pine Highway',['pine',[-306.6,-789.8],[-450,-1410],[-450,-1500]],['harbor',[-621.3,851.5],[-550,1200],[-550,1500]]],
 ['Lake Highway',['harbor',[753.9,664.6],[1200,525],[1500,525]],['blackwater',[-1372.3,727.7],[-1410,775],[-1500,775]]],
 ['Crown Highway',['harbor',[-1313.6,539],[-1410,525],[-1500,525]],['silver',[1115.5,509.5],[1410,425],[1500,425]]],
 ['Canyon Highway',['silver',[-984.9,233.5],[-1320,375],[-1500,375]],['redstone',[62.6,878.1],[150,1320],[150,1500]]],
 ['Mesa Highway',['redstone',[884.4,421.3],[1320,300],[1500,300]],['dead',[-392.8,838],[-400,1200],[-400,1500]]],
 ['Western Highway',['dead',[996.3,-94.8],[1410,-325],[1500,-325]],['blackwood',[-469.2,-587],[-475,-1200],[-475,-1500]]]
]
// Tunnel mouths of one town, with the outward direction.
export function mouths(id){
 return highways.flatMap(([name,...ends])=>ends.flatMap(([town,from,bend,[x,z]],i)=>town!==id?[]:[{
  name,to:ends[1-i][0],from,bend,x,z,dx:Math.abs(x)===1500?Math.sign(x):0,dz:Math.abs(z)===1500?Math.sign(z):0
 }]))
}
// Next highway to take between two towns, by the fewest tunnels.
export function hop(from,goal){
 const seen=new Map([[from,null]]),queue=[from]
 while(queue.length){
  const id=queue.shift()
  if(id===goal)break
  for(const m of mouths(id))if(!seen.has(m.to)){seen.set(m.to,id);queue.push(m.to)}
 }
 if(!seen.has(goal))return null
 let id=goal,count=1
 while(seen.get(id)!==from&&seen.get(id)){id=seen.get(id);count++}
 return {to:id,count}
}
export function makeRegion(road){
 const {xs,ys,lines,run}=area
 function add(name,pts,w){return road(name,pts.map(([u,v,r])=>[...xy([u,v]),r*2]),w)}
 if(xs){
  for(const [i,u] of xs.entries())add(['West Street','Market Lane','Civic Avenue','Union Road','East Avenue','Church Road'][i],ys.map(v=>[u,v]),7.8)
  for(const [i,v] of ys.entries())add(['North Road','Park Street','Main Street','South Road','Depot Lane'][i],xs.map(u=>[u,v]),i===2?9.4:7.8)
 }else{
  const circle=[[749,360],[839,404],[878,500],[838,599],[749,640],[664,600],[620,500],[655,404]]
  const inner=[[749,430],[794,451],[815,500],[791,548],[749,561],[702,545],[685,500],[708,451]]
  for(const [i,ring] of [circle,inner].entries())add(i?'Crown Circle':'Hill Ring',[...ring,ring[0]],8.4)
  circle.forEach((p,i)=>add('Radial '+(i+1),[p,inner[i]],7.6))
  add('Hill Street',[[655,404],[735,404],[839,404]],7.8)
 }
 let course
 for(const [name,...pts] of lines){
  const route=add(name,pts,name===run?6.4:7.2)
  if(name===run)course=route
 }
 return course
}
