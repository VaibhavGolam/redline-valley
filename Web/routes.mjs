import amboli from '../Assets/Tracks/amboli.json' with {type:'json'}
import expansion from '../Assets/Tracks/WesternGhats/ghats.json' with {type:'json'}
const {stages,grids}=expansion
// Each direction has a permanent invite prefix, independent of the order in
// which the route browser lists it. Keep the three old route hashes valid.
const definitions=[
 ['amboli','Amboli Ghat','आंबोली घाट','Foothills','Amboli Ghat','UD','Sawantwadi',11],
 ['kumbharli','Kumbharli Ghat','कुंभार्ली घाट','Pophali side','Koynanagar side','KW','NH 166E',5],
 ['varandha','Varandha Ghat','वरंधा घाट','Mahad side','Bhor side','VR','NH 965DD',9],
 ['karul','Karul Ghat','करुळ घाट','Vaibhavwadi side','Gaganbawada','AC','NH 166G',6],
 ['bhuibawada','Bhuibawada Ghat','भुईबावडा घाट','Bhuibawada side','Gaganbawada','BH','SH 114',4],
 ['gaganbawada','Gaganbawada','गगनबावडा','Karul','Bhuibawada','GX','Two passes',0],
 ['tamhini','Tamhini Ghat','ताम्हिणी घाट','Nizampur side','Mulshi side','TM','NH 753F',11],
 ['amba','Amba Ghat','आंबा घाट','Sakharpa side','Amba side','ES','NH 166',3],
 ['lake','Moti Talav','मोती तलाव','Sawantwadi','Sawantwadi','L','Circuit',0]
]
export const courses=[],routes=new Map(),roomRoutes=new Map()
for(const [key,name,local,from,to,codes,road,falls] of definitions){
 const linked=key==='gaganbawada',circuit=key==='lake'
 const km=linked?stages.karul.km+stages.bhuibawada.km:circuit?1.64:stages[key]?.km??15.013
 const bounds=stages[key]??{bottom:69,top:724}
 const rise=linked?stages.karul.top-stages.karul.bottom:bounds.top-bounds.bottom
 const details={key,name,local,road,falls,km,linked,circuit,rise}
 const course={...details,variants:[]}
 courses.push(course)
 for(const [i,code] of [...codes].entries()){
  const reverse=i===1
  const id=circuit?'lake':linked?(reverse?'bhuibawada-karul':'karul-bhuibawada'):(key==='amboli'?'':key+'-')+(reverse?'down':'up')
  const type=circuit?'Circuit':linked?'Through drive':reverse?'Descent':'Ascent'
  const ends=reverse?[to,from]:[from,to]
  const label=circuit?'Moti Talav · Circuit':ends.join(' → ')
  const title=circuit||linked?label:name+' · '+type
  const entry={...details,id,code,reverse,type,ends,label,title}
  course.variants.push(entry)
  routes.set(id,entry)
  roomRoutes.set(code,id)
 }
}
export function traceFor(key){
 if(key==='amboli')return amboli.path.slice(7000).filter((_,i)=>i%18===0).map(([x,z])=>[-x,-z])
 if(key==='gaganbawada')return stages.karul.trace.concat(stages.bhuibawada.trace.slice().reverse())
 return stages[key].trace
}
function decode(key){
 const bytes=Uint8Array.from(atob(stages[key].path),c=>c.charCodeAt(0))
 const data=new DataView(bytes.buffer)
 return Array.from({length:bytes.length/12},(_,i)=>[0,4,8].map(k=>data.getInt32(i*12+k,true)/100))
}
export function loadStage(selected){
 if(selected.linked){
  const first=decode('karul'),second=decode('bhuibawada')
  // Both traces end at the same OSM node. Keep it once, with no break in
  // progress, traffic, weather or timing. Forward runs start on Karul.
  const points=first.concat(second.reverse().slice(1))
  return {points,grid:grids.gaganbawada,join:first.length-1}
 }
 if(stages[selected.key]){
  return {points:decode(selected.key),grid:grids[stages[selected.key].zone]}
 }
 return null
}
