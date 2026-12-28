import {fleet} from './fleet.mjs'
// Positions 0–4 are the original garage save. New fields default to stock.
export const fields=['finish','rims','wing','kit','ornament','motorStage','induction','gearSet','springs','stoppers','rimTint','leather','pattern','lampTone','housing','pipes','nose','tail','plateText']
export const paints=['Factory','Rally red','Midnight','Ocean blue','Forest','Marigold','Pearl','Aubergine','Silver','Bronze','Black','Apex blue','Sage','Copper','Ice']
export const colors=['#999b9b','#df2038','#191d27','#1a69c6','#247054','#ffb029','#f6f4eb','#713668','#c4c7ce','#876d40','#151515','#1256ea','#88a98c','#b75426','#82c9de']
export const models={sedan:'Konkan S',e30:'Classic Sedan',skynix:'Skynix Coupé',hatch:'Hatchback',suv:'Sahyadri',bike:'Roadster',...Object.fromEntries(Object.entries(fleet).map(([id,c])=>[id,c.name]))}
export const factory={e30:'#252a33',sedan:'#edf0f2',hatch:'#e99922',suv:'#202937',skynix:'#1050e7',bike:'#bf391f',...Object.fromEntries(Object.entries(fleet).map(([id,c])=>[id,c.colour]))}
export const lampColors=[0xffedce,0xffba68,0xfff8e9,0xbcdeff,0xffdd39]
export const options={
 finish:paints,rims:['Factory','Five spoke','Bronze multi','Graphite six','Split Y','Turbine','Mesh sport'],
 wing:['Factory','Deck lip','GT wing','Ducktail','Touring blade','High swan neck','Wing delete'],
 kit:['Factory','Street','Club sport','Aero fins','Carbon blade'],
 ornament:['Spring duck','None'],
 motorStage:['Stock','Stage 1 · Street','Stage 2 · Sport','Stage 3 · Race'],
 induction:['No turbo','Single turbo','Twin turbo'],
 gearSet:['Factory','Level 1 · Street','Level 2 · Close ratio','Level 3 · Race'],
 springs:['Factory','Sport springs','Track coilovers','Rally lift'],
 stoppers:['Factory','Vented sport','Drilled race','Carbon ceramic'],
 rimTint:paints,leather:['Factory','Graphite','Saddle','Crimson','Ivory','Cobalt','Plum','Tan'],
 pattern:['Classic rib','Smooth leather','Diamond stitch','Sport stripes'],
 lampTone:['Factory','Warm · 3200 K','White · 4300 K','Cool · 6000 K','Rally yellow'],
 housing:['Factory','Carbon race','Chrome touring','Body colour GT'],
 pipes:['Factory','Wide single','Twin rolled','Quad sport','Titanium slash','Oval touring'],
 nose:['Factory','Street lip','Aero canards','GT splitter'],
 tail:['Factory','Street valance','Race diffuser','Club fins']
}
export const seatColors=[0,0x262a33,0x98542c,0xb9263b,0xe9ded0,0x204b98,0x6a3969,0xd19963]
export const plateText=v=>typeof v==='string'?v.slice(0,48).toUpperCase().replace(/[^A-Z0-9 -]/g,'').replace(/ +/g,' ').trim().slice(0,12):''
export function clean(data){
 const v=Array.isArray(data)?data.slice(0,fields.length):[]
 // The original street and club kits also installed matching front and rear lips.
 if(v.length===5&&[1,2].includes(v[3]))v[16]=v[17]=v[3]
 return fields.map((key,i)=>key==='plateText'?plateText(v[i]):Number.isInteger(v[i])&&v[i]>=0&&v[i]<options[key].length?v[i]:0)
}
export function specFor(id){
 try{return clean(JSON.parse(localStorage.getItem('rlv-parts-'+id)))}catch{return clean()}
}
export function buildStats(spec){
 const [,,,,,motor,turbo,box,ride,brakes]=spec
 return {motor,turbo,box,ride,brakes,beam:lampColors[spec[13]],pipe:spec[15],
  power:[1,1.085,1.17,1.27][motor],boost:[0,.125,.215][turbo],
  shift:[1,.82,.62,.445][box],grip:[1,1.044,1.083,1.019][ride],
  roll:[1,.79,.61,1.08][ride],drop:[0,.013,.024,-.046][ride],
  stop:[1,1.08,1.155,1.225][brakes]}
}
export const baseTune=buildStats(clean())
