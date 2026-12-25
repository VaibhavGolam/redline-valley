import {regions,highways,townName,mouths,makeRegion,setArea,xy,key} from './regions.mjs'
import {cityPlan,blocks,X,Z} from './plan.mjs'
import {aerial} from '../relief.mjs'
import {paintLand,details,names,passes,summits} from './country.mjs'
const {PI,hypot,min,max,abs,exp,round,sign}=Math
// One map of the whole country. Each town keeps its true scale: a square of 3 km.
// Its centre is given here in metres, with north up and west on the left.
const M=12.4
export const centres=Object.fromEntries(Object.entries({blackwood:[250,250],pine:[640,240],harbor:[640,600],blackwater:[96,640],silver:[1010,470],redstone:[1010,860],dead:[560,960]}).map(([id,[x,y]])=>[id,[x*M,y*M]]))
const towns=Object.keys(centres),HALF=1500
const span={x0:min(...towns.map(id=>centres[id][0]))-1900,x1:max(...towns.map(id=>centres[id][0]))+1900,y0:min(...towns.map(id=>centres[id][1]))-1900,y1:max(...towns.map(id=>centres[id][1]))+1900}
// The painted country goes on past the towns, so wide screens have no bare edges.
const land={x:span.x0-9000,y:span.y0-5000,w:span.x1-span.x0+18000,h:span.y1-span.y0+10000}
const chart=(id,x,z)=>[centres[id][0]-x,centres[id][1]-z]
// Roads of a town that is not loaded, drawn from the same plan as the real ones.
const plans=new Map()
function sketch(id){
 if(plans.has(id))return plans.get(id)
 const before=key,built=blocks.length,path=new Path2D(),course=new Path2D()
 const trace=(to,pts)=>pts.forEach(([x,z,r],i)=>{
  if(!i)return to.moveTo(x,z)
  if(!r)return to.lineTo(x,z)
  const toward=([u,v])=>{const f=r/hypot(u-x,v-z);return [x+(u-x)*f,z+(v-z)*f]}
  to.lineTo(...toward(pts[i-1]));to.quadraticCurveTo(x,z,...toward(pts[i+1]))
 })
 let places,run
 setArea(id)
 try{
  const road=(name,pts)=>{trace(path,pts);return pts}
  run=regions[id]?makeRegion(road):cityPlan(road)
  places=regions[id]?regions[id].places.map(([name,u,v,type])=>[name,...xy([u,v]),type]):[['Old Town',494,603],['Downtown',630,660],['Waterfront',786,640],['Industrial Zone',471,736],['Airport',711,795],['Pine Drop',610,235],['Silver Tunnel',735,255],['Skybridge',885,632]].map(([n,u,v])=>[n,X(u),Z(v),n==='Airport'?'station':'sight'])
 }finally{setArea(before);blocks.length=built}
 trace(course,run)
 for(const m of mouths(id)){path.moveTo(...m.from);path.quadraticCurveTo(...m.bend,m.x,m.z)}
 const plan={path,course,places};plans.set(id,plan);return plan
}
// Country between the towns, tinted by the land around each of them.
let country
const backdrop=()=>country??=paintLand(land,towns.map(id=>{const t=regions[id]?.tone??0x6b8a48;return [(t>>16)&255,(t>>8)&255,t&255,...centres[id]]}))
// What each kind of landmark looks like on the map.
const signs={hospital:['✚','#d23b45'],college:['✎','#6a52b8'],port:['⚓','#1d6f96'],villa:['⌂','#8a6a3c'],inn:['⌂','#8a6a3c'],dam:['≋','#2b7fa3'],falls:['≋','#2b9fb3'],plant:['⚙','#5d6a73'],mill:['⚙','#7a5a38'],camp:['▲','#3f7d43'],tower:['◬','#7b6a4c'],radio:['◬','#7b6a4c'],station:['▤','#38507d'],police:['★','#2753a8'],market:['▦','#b2662a'],bus:['▤','#38507d'],square:['◆','#a13f6b'],mine:['⚒','#6c5846'],wind:['✣','#4f8f8a'],ranch:['❦','#7d8d3b'],dome:['☾','#5b4f9a'],fuel:['F','#c1512c'],truck:['▤','#38507d'],truckyard:['▤','#38507d'],sight:['◆','#a13f6b']}
const photos=new Map()
// The picture of a town with soft edges, so it lies in the country without a frame.
function photo(id,ready){
 if(!photos.has(id)){
  const q={img:null,soft:null};photos.set(id,q)
  q.img=aerial(id,()=>{
   const n=1024,c=document.createElement('canvas');c.width=c.height=n
   const g=c.getContext('2d');g.drawImage(q.img,0,0,n,n);g.globalCompositeOperation='destination-in'
   for(const [X,Y] of [[n,0],[0,n]]){const f=g.createLinearGradient(0,0,X,Y);for(const [s,a] of [[0,0],[.1,1],[.9,1],[1,0]])f.addColorStop(s,'rgba(0,0,0,'+a+')');g.fillStyle=f;g.fillRect(0,0,n,n)}
   q.soft=c;ready()
  })
 }
 return photos.get(id)
}
export const kind=q=>q.text==='₹'?'lifts':q.text==='⚑'?'races':q.small?'challenges':'shops'
const curves=highways.map(([name,[a,,,[x,z]],[b,,,[u,v]]])=>{
 const p=chart(a,x,z),q=chart(b,u,v),r=max(420,hypot(p[0]-q[0],p[1]-q[1])*.42)
 const out=(x,z)=>[abs(x)===HALF?-sign(x)*r:0,abs(z)===HALF?-sign(z)*r:0],[ax,ay]=out(x,z),[bx,by]=out(u,v)
 let path
 return {name,ends:[a,b],get path(){if(!path){path=new Path2D();path.moveTo(...p);path.bezierCurveTo(p[0]+ax,p[1]+ay,q[0]+bx,q[1]+by,...q)}return path},km:(hypot(p[0]-q[0],p[1]-q[1])*1.12+800)/1000,mid:[(p[0]+q[0]+3*(p[0]+ax+q[0]+bx))/8,(p[1]+q[1]+3*(p[1]+ay+q[1]+by))/8]}
})
// Pan and zoom. `state()` gives what to draw, `tap(town,x,z)` receives a click in a town's own metres.
export function atlas(canvas,{state,tap,pass}){
 const c=canvas.getContext('2d'),view={x:0,y:0,k:.1},goal={x:0,y:0,k:.1}
 let w=1,h=1,ratio=1,live=false
 const least=()=>min(w/(span.x1-span.x0),h/(span.y1-span.y0)),most=()=>1.7*ratio
 function clamp(v){
  v.k=max(least(),min(most(),v.k))
  for(const [a,p,q,s] of [['x',span.x0,span.x1,w],['y',span.y0,span.y1,h]]){const half=s/2/v.k;v[a]=q-p<=half*2?(p+q)/2:max(p+half,min(q-half,v[a]))}
 }
 function fit(){
  const r=canvas.getBoundingClientRect();ratio=min(2,devicePixelRatio||1)
  const W=max(1,round(r.width*ratio)),H=max(1,round(r.height*ratio))
  if(W!==w||H!==h||canvas.width!==W){w=canvas.width=W;h=canvas.height=H}
 }
 let queued=false
 function redraw(){if(!queued&&live){queued=true;requestAnimationFrame(tick)}}
 let clock=0
 function tick(t){
  queued=false;if(!live)return
  const f=1-exp(-min(.05,(t-clock)/1000||.016)*13);clock=t
  let moving=false
  for(const a of ['x','y'])if(abs(goal[a]-view[a])*view.k>.4){view[a]+=(goal[a]-view[a])*f;moving=true}else view[a]=goal[a]
  if(abs(goal.k/view.k-1)>.002){view.k*=(goal.k/view.k)**f;moving=true}else view.k=goal.k
  paint();if(moving)redraw()
 }
 const screen=(X,Y)=>[(X-view.x)*view.k+w/2,(Y-view.y)*view.k+h/2]
 const world=(X,Y,v=view)=>[(X-w/2)/v.k+v.x,(Y-h/2)/v.k+v.y]
 const local=id=>{const [x,y]=screen(...centres[id]);c.setTransform(-view.k,0,0,-view.k,x,y)}
 const country=()=>c.setTransform(view.k,0,0,view.k,w/2-view.x*view.k,h/2-view.y*view.k)
 const flat=()=>c.setTransform(1,0,0,1,0,0)
 // Widths in screen pixels, never thinner than the real road.
 const stroke=(path,color,px,metres=0)=>{c.strokeStyle=color;c.lineWidth=max(px*ratio/view.k,metres);c.stroke(path)}
 let taken=[]
 function text(label,x,y,{size=13,color='#fff',back='#0b141bd9',force=false,weight=700,pad=6,icon=null}={}){
  c.font=weight+' '+size*ratio+'px Segoe UI, sans-serif'
  const W=c.measureText(label).width+pad*2*ratio,H=(size+9)*ratio,box=[x-W/2,y-H/2,x+W/2,y+H/2]
  if(!force&&(x<-W||y<-H||x>w+W||y>h+H||taken.some(b=>box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1])))return false
  taken.push(box)
  if(back){c.beginPath();c.roundRect(box[0],box[1],W,H,5*ratio);c.fillStyle=back;c.fill()}
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle'
  if(!back){c.lineWidth=3*ratio;c.strokeStyle='#0b141bb0';c.strokeText(label,x,y+ratio)}
  c.fillText(label,x,y+ratio);c.textBaseline='alphabetic';return true
 }
 function disc(x,y,r,fill,ring='#fff',line=2){c.beginPath();c.arc(x,y,r*ratio,0,2*PI);c.fillStyle=fill;c.fill();if(line){c.lineWidth=line*ratio;c.strokeStyle=ring;c.stroke()}}
 function paint(){
  const s=state(),{k}=view,px=k/ratio,seen=id=>{const [x,y]=screen(...centres[id]),r=1700*k;return x>-r&&y>-r&&x<w+r&&y<h+r}
  taken=[];c.lineJoin=c.lineCap='round';c.imageSmoothingQuality='high'
  flat();c.fillStyle='#131f26';c.fillRect(0,0,w,h)
  country();c.drawImage(backdrop(),land.x,land.y,land.w,land.h);details(c,ratio,k)
  const here=towns.filter(seen)
  for(const id of here){
   const {img,soft}=photo(id,redraw),[x,y]=centres[id]
   if(!soft)continue
   c.drawImage(soft,x-HALF,y-HALF,2*HALF,2*HALF)
   if(px>.3){const e=.1,n=img.naturalWidth;c.drawImage(img,n*e,n*e,n*(1-2*e),n*(1-2*e),x-HALF*(1-2*e),y-HALF*(1-2*e),2*HALF*(1-2*e),2*HALF*(1-2*e))}
  }
  const dim=!!s.race
  for(const q of curves){const on=q.ends.every((id,i)=>s.way.has([...q.ends].sort().join()));stroke(q.path,'#05090d',px<.12?5.4:8,17);stroke(q.path,on?'#4bf6e1':dim?'#8d8672':'#ffd98a',px<.12?3:5,12.8)}
  for(const id of here){
   const mine=id===s.key,p=sketch(id)
   local(id)
   const path=mine?s.plan:p.path,thin=px<.12
   stroke(path,'#0d161c',thin?2.6:5,16);stroke(path,mine&&dim?'#8d8672':'#fff6da',thin?1.3:2.8,11);stroke(mine?s.run:p.course,mine&&dim?'#8d8672':'#ffad41',thin?1.8:3.4,11)
   if(!mine)continue
   if(s.zone){c.beginPath();c.arc(s.zone.x,s.zone.z,s.zone.r,0,2*PI);c.fillStyle='#ff30402e';c.fill();c.lineWidth=2.5*ratio/k;c.strokeStyle='#ff5463';c.stroke()}
   if(dim)for(const [color,width] of [['#231204',10],['#ff8a1f',6]])stroke(s.race.line,color,width,width===6?11:17)
   if(s.path&&!dim){stroke(s.path,'#07302e',9,18);stroke(s.path,'#4bf6e1',5.5,11)}
  }
  flat()
  const at=(id,x,z)=>screen(...chart(id,x,z))
  if(dim)for(const q of s.race.stops){const [x,y]=at(s.key,q.x,q.z),r=max(5*ratio,q.half*k);c.strokeStyle='#ff2f43';c.lineWidth=4*ratio;c.beginPath();c.moveTo(x-q.dz*r,y+q.dx*r);c.lineTo(x+q.dz*r,y-q.dx*r);c.stroke()}
  if(s.goal){const [x,y]=at(s.key,s.goal.x,s.goal.z);disc(x,y,9,'#4bf6e1','#06302d',4)}
  if(s.trip){const [x,y]=at(s.trip.id,s.trip.x??0,s.trip.z??0);disc(x,y,9,'#4bf6e1','#06302d',4)}
  for(const q of s.marks){
   if(!q.live&&s.hide.has(kind(q)))continue
   if(q.small&&px<.16||!q.text&&!q.live||px<.09&&!q.live)continue
   const [x,y]=at(s.key,q.x,q.z),r=q.live?6:q.small?9:12
   if(x<-20||y<-20||x>w+20||y>h+20)continue
   disc(x,y,r,q.c,q.stars===3?'#ffd35c':'#fff',2);taken.push([x-r*ratio,y-r*ratio,x+r*ratio,y+r*ratio])
   if(q.text){c.fillStyle=q.ink||'#fff';c.font='900 '+r*1.2*ratio+'px Segoe UI Symbol, Segoe UI, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(q.text,x,y+r*.07*ratio);c.textBaseline='alphabetic'}
  }
  {const [x,y]=at(s.key,s.player.x,s.player.z),r=ratio*(px<.12?.62:.8)
   c.save();c.translate(x,y);c.rotate(-s.player.a);c.scale(r,r);c.beginPath();c.moveTo(0,-22);c.lineTo(16,17);c.lineTo(0,11);c.lineTo(-16,17);c.closePath();c.lineWidth=5;c.strokeStyle='#fff';c.stroke();c.fillStyle='#ff354e';c.fill();c.restore();taken.push([x-16*ratio,y-16*ratio,x+16*ratio,y+16*ratio])}
  if(px<.5)for(const id of towns){const [x,y]=screen(...centres[id]),mine=id===s.key;text(townName(id).toUpperCase(),x,px<.12?y+HALF*k*.86:y-HALF*k*.93,{size:px<.12?13:17,weight:900,color:mine?'#fff':s.trip?.id===id?'#04211f':'#fff6da',back:mine?'#d5213a':s.trip?.id===id?'#4bf6e1':'#0b141be8',force:px<.12})}
  if(px>.3)for(const q of s.marks)if(q.name&&!q.small&&!s.hide.has(kind(q))){const [x,y]=at(s.key,q.x,q.z);text(q.name,x,y+23*ratio,{size:12})}
  if(px>.1&&!s.hide.has('sights'))for(const id of here)for(const [name,x,z,type] of sketch(id).places){
   const [X,Y]=at(id,x,z),[glyph,tint]=signs[type]||signs.sight
   if(X<-30||Y<-30||X>w+30||Y>h+30||id===s.key&&s.marks.some(q=>q.name===name))continue
   const r=px<.17?7:9.5;disc(X,Y,r,tint,'#ffffffd0',1.5);taken.push([X-r*ratio,Y-r*ratio,X+r*ratio,Y+r*ratio])
   c.fillStyle='#fff';c.font='700 '+r*1.25*ratio+'px Segoe UI Symbol, Segoe UI, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(glyph,X,Y+r*.08*ratio);c.textBaseline='alphabetic'
   if(px>.17)text(name,X,Y+20*ratio,{size:12,back:'#0b141ba8',color:'#e9f4ff'})
  }
  if(px>.04&&px<.7)for(const q of curves)text(q.name+'   '+q.km.toFixed(1)+' km',...screen(...q.mid),{size:11.5,back:'#0f5a3c',weight:800})
  if(px<.75){
   for(const q of passes){const [X,Y]=screen(q.x,q.y+520);text(px<.09?q.name.replace(' Ghat',''):q.name+'   '+q.km.toFixed(1)+' km',X,Y,{size:px<.09?10.5:12,back:s.pass===q.id?'#ff9d5c':'#5a2c12e0',color:s.pass===q.id?'#231204':'#ffe2c8',weight:800})}
   {const [X,Y]=screen(2180,9620);text('KONKAN PASSES',X,Y,{size:15,weight:900,back:'#5a2c12e8',color:'#ffd2ab'})}
   if(px>.045)for(const [name,x,y,high] of summits)text('▲ '+name+'  '+high.toLocaleString('en-IN')+' m',...screen(x,y),{size:11,back:null,color:'#fff4dc',weight:700})
   if(px>.05)for(const [name,x,y] of names.villages)text(name,...screen(x,y+250),{size:11,back:null,color:'#fdf6e3',weight:600})
   for(const [name,x,y] of names.rivers)text(name,...screen(x,y),{size:name==='ARABIAN SEA'?15:11.5,back:null,color:'#c9f1ff',weight:name==='ARABIAN SEA'?800:600})
  }
  // Scale and compass.
  const step=[100,200,500,1000,2000,5000].find(m=>m*k>70*ratio)||5000,X=16*ratio,Y=h-18*ratio
  c.fillStyle='#0b141bd9';c.beginPath();c.roundRect(X-8*ratio,Y-20*ratio,step*k+16*ratio,30*ratio,6*ratio);c.fill()
  c.fillStyle='#fff';c.fillRect(X,Y,step*k,3*ratio);c.font='700 '+11*ratio+'px Segoe UI, sans-serif';c.textAlign='left';c.fillText(step<1000?step+' m':step/1000+' km',X,Y-5*ratio)
  c.textAlign='center';disc(26*ratio,28*ratio,15,'#0b141be8','#ffffff80',1.5);c.fillStyle='#fff';c.font='800 '+14*ratio+'px Segoe UI, sans-serif';c.fillText('N',26*ratio,33*ratio);canvas.dataset.zoom=px.toFixed(3)
 }
 const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.x)*ratio,(e.clientY-r.y)*ratio]}
 function zoom(f,at=[w/2,h/2]){const [X,Y]=world(...at,goal),k=goal.k;goal.k=max(least(),min(most(),k*f));goal.x=X-(at[0]-w/2)/goal.k;goal.y=Y-(at[1]-h/2)/goal.k;clamp(goal);redraw()}
 canvas.onwheel=e=>{e.preventDefault();zoom(exp(-max(-240,min(240,e.deltaY*(e.deltaMode?33:1)))*.0022),point(e))}
 const fingers=new Map();let moved=0,wide=0
 canvas.onpointerdown=e=>{if(e.button)return;canvas.setPointerCapture(e.pointerId);if(!fingers.size)moved=0;fingers.set(e.pointerId,point(e));wide=0}
 canvas.onpointermove=e=>{
  const old=fingers.get(e.pointerId);if(!old)return
  const now=point(e);fingers.set(e.pointerId,now);moved+=hypot(now[0]-old[0],now[1]-old[1])/ratio
  if(fingers.size===1){if(moved<7)return;goal.x-=(now[0]-old[0])/goal.k;goal.y-=(now[1]-old[1])/goal.k;canvas.style.cursor='grabbing'}
  else{moved=99;const [a,b]=[...fingers.values()],d=hypot(a[0]-b[0],a[1]-b[1]);if(wide)zoom(d/wide,[(a[0]+b[0])/2,(a[1]+b[1])/2]);wide=d;goal.x-=(now[0]-old[0])/2/goal.k;goal.y-=(now[1]-old[1])/2/goal.k}
  clamp(goal);view.x=goal.x;view.y=goal.y;if(fingers.size>1)view.k=goal.k;redraw()
 }
 canvas.onlostpointercapture=canvas.onpointercancel=e=>{fingers.delete(e.pointerId);wide=0;canvas.style.cursor=''}
 canvas.onpointerup=e=>{
  if(!fingers.delete(e.pointerId)||moved>=7||fingers.size)return
  const [x,y]=world(...point(e)),near=passes.find(q=>abs(q.x-x)<860&&abs(q.y-y)<620)
  if(near)return pass?.(near)
  const id=towns.reduce((a,b)=>max(abs(centres[b][0]-x),abs(centres[b][1]-y))<max(abs(centres[a][0]-x),abs(centres[a][1]-y))?b:a)
  if(max(abs(centres[id][0]-x),abs(centres[id][1]-y))<HALF+160)tap(id,centres[id][0]-x,centres[id][1]-y,14*ratio/view.k)
 }
 const look=(id,x,z,metres=1500,snap=false)=>{[goal.x,goal.y]=chart(id,x,z);goal.k=min(w,h)/metres;clamp(goal);if(snap)Object.assign(view,goal);redraw()}
 return {
  redraw,zoom,look,
  open(id,x,z){live=true;fit();look(id,x,z,1500,true);fit();redraw()},
  close(){live=false},
  all(){goal.k=least();clamp(goal);redraw()},
  pan(x,y){goal.x+=x*w*.2/goal.k;goal.y+=y*h*.2/goal.k;clamp(goal);redraw()},
  resize(){if(!live)return;fit();clamp(goal);clamp(view);redraw()},
  // Where a spot is on screen, for tests and hints.
  spot(id,x,z){const r=canvas.getBoundingClientRect(),[X,Y]=screen(...chart(id,x,z));return [r.x+X/ratio,r.y+Y/ratio]}
 }
}
