// Each thumb owns a pointer. Holding a pedal doesn't change wheel capture.
export function touchControls(sound,getKeys){
 const pad=document.getElementById('touch'),wheel=document.getElementById('touchWheel')
 for(const b of document.querySelectorAll('nav button')){
  const label=()=>b.dataset.touch=b.textContent.replace(/^[A-Z☰]\s+/u,'').trim()
  new MutationObserver(label).observe(b,{childList:true,characterData:true,subtree:true})
  label()
 }
 const held=new Map()
 let owner=null,angle=0,last,rect
 const polar=e=>Math.atan2(e.clientY-rect.top-rect.height*.5,e.clientX-rect.left-rect.width*.5)
 function steer(value){
  angle=Math.max(-2.36,Math.min(2.36,value))
  wheel.firstElementChild.style.transform='rotate('+angle+'rad)'
  const fraction=angle/2.36
  getKeys().axis=Math.sign(fraction)*Math.pow(Math.abs(fraction),1.25)
 }
 function release(){
  owner=null;wheel.classList.remove('pressed');steer(0)
 }
 function reset(){
  release()
  for(const b of held.values()){getKeys()[b.dataset.key]=false;b.classList.remove('pressed')}
  held.clear()
 }
 for(const b of pad.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{
   e.preventDefault();sound();b.setPointerCapture(e.pointerId)
   held.set(e.pointerId,b);b.classList.add('pressed');getKeys()[b.dataset.key]=true
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
   if(!held.delete(e.pointerId)||[...held.values()].includes(b))return
   b.classList.remove('pressed');getKeys()[b.dataset.key]=false
  }
 }
 wheel.onpointerdown=e=>{
  if(owner!==null)return
  e.preventDefault();sound();wheel.setPointerCapture(e.pointerId)
  rect=wheel.getBoundingClientRect();owner=e.pointerId;last=polar(e);wheel.classList.add('pressed')
 }
 wheel.onpointermove=e=>{
  if(e.pointerId!==owner)return
  const a=polar(e),delta=a-last
  if(Math.hypot(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)>rect.width*.10)
   steer(angle+Math.atan2(Math.sin(delta),Math.cos(delta)))
  last=a
 }
 wheel.onlostpointercapture=wheel.onpointerup=wheel.onpointercancel=e=>{if(e.pointerId===owner)release()}
 pad.oncontextmenu=e=>e.preventDefault()
 window.addEventListener('blur',reset)
 window.addEventListener('orientationchange',reset)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})
 return mode=>{
  reset()
  pad.classList.toggle('wheel',mode==='wheel')
  document.body.classList.toggle('touchMode',matchMedia('(any-pointer:coarse)').matches||navigator.maxTouchPoints>0)
 }
}
