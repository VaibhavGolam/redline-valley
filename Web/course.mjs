import {points,ghat,selected,L,at} from './track.mjs'
import {thumbnail} from './relief.mjs'
const $=id=>document.getElementById(id)
export function outline(ground){
 function paint(){
  thumbnail($('outline').getContext('2d'),points.map(p=>p[0]),points.map(p=>p[1]),ground,(c,px)=>{
   c.beginPath();for(const p of points)c.lineTo(...p)
   if(!ghat)c.closePath()
   c.lineWidth=9*px;c.strokeStyle='#0d1015';c.stroke()
   c.lineWidth=4.5*px;c.strokeStyle='#fff5eb';c.stroke()
   const dot=([x,z],color)=>{
    c.beginPath();c.arc(x,z,8*px,0,Math.PI*2);c.fillStyle=color;c.fill()
    c.strokeStyle='#18181b';c.lineWidth=3*px;c.stroke()
   }
   if(ghat)dot(points.at(-1),'#fff')
   dot(points[0],'#fa2639')
   if(selected.linked)dot([0,0],'#ffbf6c')
  },{pad:.8})
 }
 paint();ground.ready?.(paint)
 $('direction').textContent=selected.type.toUpperCase()+'  /  '+(L/1000).toFixed(2)+' KM'
}
// Mark the apex of each tight turn. Use successive 60 m chords so short
// kinks in the survey polyline don't trigger a warning on a straight.
export function bendGuide(){
 const bends=[]
 for(let s=60;ghat&&s<L-60;s+=5){
  const [x,z]=at(s),[x0,z0]=at(s-60),[x1,z1]=at(s+60)
  const delta=Math.atan2(x1-x,z1-z)-Math.atan2(x-x0,z-z0)
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
  if(Math.abs(turn)<1.94)continue
  const prev=bends.at(-1)
  if(prev&&s-prev.s<80&&prev.turn*turn>0){
   if(Math.abs(prev.turn)>=Math.abs(turn))continue
   bends.pop()
  }
  bends.push({s,x,z,turn})
 }
 return (map,p)=>{
  const bend=bends.find(b=>b.s>=p.s)
  if(!bend||bend.s-p.s>165||p.v<0)return
  map.save()
  map.fillStyle='#ffc265';map.strokeStyle='#201618';map.lineWidth=4
  map.beginPath();map.arc(bend.x,bend.z,12,0,2*Math.PI);map.fill();map.stroke()
  map.resetTransform()
  map.fillStyle='#10151ded';map.beginPath();map.roundRect(55,4,250,47,12);map.fill()
  map.fillStyle='#ffc265';map.textAlign='center';map.font='bold 28px "Segoe UI",Arial'
  map.fillText((bend.turn>0?'↶ LEFT':'RIGHT ↷')+'   '+Math.ceil((bend.s-p.s)/5)*5+' m',180,37)
  map.restore()
 }
}
let timeout
export function banner(title,subtitle){
 const el=$('flag')
 clearTimeout(timeout)
 el.firstChild.textContent=title
 el.lastChild.textContent=subtitle
 el.hidden=false
 el.getAnimations().forEach(a=>{a.currentTime=0})
 timeout=setTimeout(()=>el.hidden=true,2000)
}
