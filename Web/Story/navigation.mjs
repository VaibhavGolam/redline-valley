import {towns,bays,directions,townAt,nearestBay} from './streets.mjs'
import {valleys} from './valleys.mjs'
const $=id=>document.getElementById(id)
export const nearestTown=p=>towns.reduce((a,b)=>Math.abs(a.s-p.s)<Math.abs(b.s-p.s)?a:b)
export function chart(t,player,route,selected){
 const w=t.w+55,h=t.h+55
 const paths=(roads,stroke,width)=>'<path fill="none" stroke="'+stroke+'" stroke-width="'+width+'" d="'+roads.map(r=>'M'+r.a.x+' '+r.a.z+'L'+r.b.x+' '+r.b.z).join('')+'"/>'
 const marker=(x,z,c,label)=>'<circle cx="'+x+'" cy="'+z+'" r="25" fill="'+c+'" stroke="#101823" stroke-width="5"/><text text-anchor="middle" x="'+x+'" y="'+(z+10)+'" fill="#0a1217" font-size="29" font-weight="900">'+label+'</text>'
 return '<svg class="townChart" viewBox="'+[-w,-h,2*w,2*h].join(' ')+'" role="img" aria-label="Road network and service locations">'+
 '<rect x="'+(-w)+'" y="'+(-h)+'" width="100%" height="100%" fill="#16242a"/>'+
 '<rect x="'+(-w)+'" y="110" width="100%" height="80" fill="#246580"/>'+
 '<path d="M-'+w+' 0H'+w+'" stroke="#82949b" stroke-width="14"/>'+
 paths(t.roads,'#364b54',24)+paths(t.roads,'#9aaab1',9)+paths(t.roads.filter(r=>r.bridge),'#f4d293',13)+
 (route?.length?'<polyline points="'+route.map(q=>q.x+','+q.z).join(' ')+'" stroke="#ffb55c" fill="none" stroke-width="14"/>':'')+
 (selected?'<circle cx="'+selected.x+'" cy="'+selected.z+'" r="34" stroke="#fff2ca" fill="none" stroke-width="5"/>':'')+
 marker(-50,50,'#ffe4a0','★')+bays.map(b=>marker(b.x,b.z,b.color,b.icon)).join('')+
 (player&&townAt(player.s)===t?'<path transform="translate('+(player.x-t.x)+' '+(player.z-t.z)+') rotate('+(180-player.a*180/Math.PI)+')" d="M0 -28L-20 21L0 13L20 21Z" fill="#ff4056" stroke="#fff" stroke-width="5"/>':'')+'</svg>'
}
export function navigation(){
 let dest,town,route=[],oldX,oldZ
 function target(t,b){town=t;dest=b;route=[];oldX=undefined}
 function update(p,roaming){
  const t=townAt(p.s)
  const bay=nearestBay(t,p),park=$('park')
  $('roamTools').hidden=!roaming
  park.hidden=!roaming||!bay
  if(!park.hidden){
   park.disabled=Math.abs(p.v)>1.66
   park.textContent=park.disabled?'Brake to park':'Park / E · '+bay.name
  }
  if(!roaming)return
  if(bay)return bay.name+' / '+(park.disabled?'Brake to park':'Ready to park')
  if(!dest)return
  if(t!==town)return valleys[town.i][3]+' / '+Math.round(Math.abs(town.s-p.s))+' m '+(town.s>p.s?'east':'west')
  if(oldX===undefined||Math.hypot(oldX-p.x,oldZ-p.z)>6){
   oldX=p.x;oldZ=p.z;route=directions(t,p.x-t.x,p.z-t.z,dest)
  }
  const dx=dest.x+t.x-p.x,dz=dest.z+t.z-p.z
  return dest.name+' / '+Math.round(Math.hypot(dx,dz))+' m'
 }
 function mini(ctx,p){
  const t=nearestTown(p)
  if(Math.abs(t.s-p.s)>t.w+500)return
  ctx.save();ctx.translate(t.x,t.z)
  ctx.fillStyle='#20404bc4';ctx.fillRect(-t.w-8,-t.h-8,2*t.w+16,2*t.h+16)
  ctx.fillStyle='#247391';ctx.fillRect(-t.w-8,109,2*t.w+16,82)
  ctx.beginPath()
  for(const r of t.roads){ctx.moveTo(r.a.x,r.a.z);ctx.lineTo(r.b.x,r.b.z)}
  ctx.strokeStyle='#0e1724';ctx.lineCap='round';ctx.lineWidth=19;ctx.stroke()
  ctx.strokeStyle='#e0e4da';ctx.lineWidth=9;ctx.stroke()
  if(t===town&&dest&&route.length){
   ctx.beginPath();ctx.moveTo(p.x-t.x,p.z-t.z)
   for(const v of route)ctx.lineTo(v.x,v.z)
   ctx.strokeStyle=dest.color;ctx.lineWidth=12;ctx.stroke()
  }
  for(const v of bays){
   ctx.save();ctx.translate(v.x,v.z);ctx.rotate(Math.PI/2)
   ctx.beginPath();ctx.arc(0,0,18,0,Math.PI*2);ctx.fillStyle=v.color;ctx.fill()
   ctx.fillStyle='#111620';ctx.font='bold 26px Arial';ctx.textAlign='center';ctx.fillText(v.icon,0,9);ctx.restore()
  }
  ctx.restore()
 }
 return {target,update,mini,get route(){return route},get dest(){return dest},get town(){return town}}
}
