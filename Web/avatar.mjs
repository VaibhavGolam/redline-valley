import * as T from 'three'
import {waitForView} from './loading.mjs'
import {makeDriver,outfit,palette} from './driver-model.mjs'
export {outfit}
const $=id=>document.getElementById(id)
const key='rv-driver-16'
const sections=[
 ['Face',['skin','eyes','mood','beard']],
 ['Hair & gear',['hair','hairTint','hat','glasses']],
 ['Outfit',['top','jacket','accent','gloves','trousers','shoes']]
]
const options={
 skin:['Skin tone','Caramel','Umber','Honey','Tan','Sand','Espresso','Peach'],
 eyes:['Eye colour','Chestnut','Amber','Hazel','Ocean','Brown'],
 hair:['Hairstyle','Side sweep','Curls','High bun','Buzz cut','Quiff','Long waves','Ponytail'],
 hairTint:['Hair colour','Midnight','Walnut','Auburn','Blonde','Silver','Indigo','Plum'],
 beard:['Facial hair','Clean shave','Moustache','Boxed beard','Goatee','Full beard'],
 hat:['Headwear','None','Racing cap','Beanie'],
 glasses:['Eyewear','None','Smoke','Clear rounds','Amber rounds','Sunset sport'],
 mood:['Expression','Relaxed','Grin','Focused'],
 top:['Style','Track jacket','Hoodie','Varsity','Leather biker'],
 jacket:['Jacket','Valley red','Midnight','Alpine blue','Ivory','Teal','Mulberry','Saffron','Graphite'],
 accent:['Trim','Ivory','Scarlet','Gold','Aqua','Cobalt','Lime','Onyx'],
 gloves:['Gloves','Charcoal','Scarlet','Tobacco','Pearl','Blue'],
 trousers:['Trousers','Indigo denim','Olive cargo','Black joggers','Sand chinos','Washed denim','Burgundy'],
 shoes:['Footwear','White sneakers','Racing boots','Sandals','Red trainers','Hiking boots','Blue trainers']
}
const fields=Object.keys(options)
const hex=c=>'#'+c.toString(16).padStart(6,'0')
export function character(renderer,menu){
 let stored
 try{stored=JSON.parse(localStorage.getItem(key))}catch{}
 let saved=Object.fromEntries(fields.map(k=>[k,Number.isInteger(stored?.[k])&&stored[k]>=0&&stored[k]<options[k].length-1?stored[k]:0]))
 const {scene,rig,model,expression,apply}=makeDriver()
 const lens=new T.OrthographicCamera(-1,1,1,-1,1,7000)
 const color=new T.Color(),view=$('turntable')
 const screen=document.createElement('canvas')
 view.append(screen)
 // Only refresh when an edit or turn changes the pose. The game HUD reuses four stills.
 function paint(canvas,w,h,height,y,angle,portrait=false){
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,samples:4})
  const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
  renderer.getClearColor(color)
  lens.top=height/2;lens.bottom=-height/2;lens.right=height*w/(2*h);lens.left=-lens.right
  lens.position.set(0,y,4000);lens.updateProjectionMatrix()
  rig.rotation.y=angle;model.pose({hip:[0,945,-13],curl:0,head:[portrait?-.11:0,0]})
  renderer.setClearColor(0,0);renderer.setRenderTarget(target)
  renderer.render(scene,lens)
  const bytes=new Uint8Array(4*w*h)
  renderer.readRenderTargetPixels(target,0,0,w,h,bytes)
  renderer.setRenderTarget(previous);renderer.setClearColor(color,alpha);target.dispose()
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d'),image=c.createImageData(w,h)
  for(let y=0;y<h;y++)image.data.set(bytes.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4)
  c.putImageData(image,0,0)
  return canvas
 }
 let faces,last=-1,close=true,yaw=.16,drag=null,frame=0,draft
 function draw(){
  frame=0
  if($('studioPreview').hidden||!view.clientHeight)return
  const ratio=view.clientWidth/view.clientHeight
  const h=Math.round(Math.min(drag?500:1260,view.clientHeight*Math.max(1.25,devicePixelRatio)))
  const w=Math.round(h*Math.min(ratio,close?1.2:.54))
  paint(screen,w,h,close?Math.max(430,300/ratio):Math.max(1900,760/ratio),close?1628:893,yaw)
 }
 function repaint(){if(!frame)frame=requestAnimationFrame(draw)}
 function zoom(face){
  close=face
  $('focusFace').setAttribute('aria-pressed',face)
  $('focusBody').setAttribute('aria-pressed',!face)
  repaint()
 }
 function update(){
  apply(draft)
  for(const k of fields){
   $(k).value=draft[k]
   for(const b of $(k).parentNode.querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',+b.dataset.color===draft[k])
  }
  repaint()
 }
 function show(i){
  for(const [n,b] of [...$('wardrobeTabs').children].entries()){
   b.setAttribute('aria-pressed',n===i)
   $('fit'+n).hidden=i!==n
  }
  zoom(i!==2)
  $('layout').scrollTop=0
 }
 for(const [i,[title,keys]] of sections.entries()){
  const tab=document.createElement('button'),pane=document.createElement('div')
  tab.textContent=title;tab.onclick=()=>show(i)
  pane.id='fit'+i;pane.className='wardrobe'
  $('wardrobeTabs').append(tab);$('fitting').append(pane)
  for(const k of keys){
   const [name,...names]=options[k],field=document.createElement('div')
   field.className='styleRow'
   const label=document.createElement('label');label.htmlFor=k;label.textContent=name
   const input=document.createElement('select');input.id=k
   input.replaceChildren(...names.map((s,j)=>new Option(s,j)))
   input.onchange=()=>{
    draft[k]=+input.value
    if(k==='hair')draft.hat=0
    update()
   }
   field.append(label,input)
   if(palette[k]){
    const swatches=document.createElement('div')
    swatches.className='tones'
    palette[k].forEach((c,j)=>{
     const b=document.createElement('button')
     b.style.setProperty('--tone',hex(c));b.title=names[j]
     b.setAttribute('aria-label',name+' · '+names[j]);b.dataset.color=j
     b.onclick=()=>{draft[k]=j;update()}
     swatches.append(b)
    })
    field.append(swatches)
   }
   pane.append(field)
  }
 }
 $('focusFace').onclick=()=>zoom(true);$('focusBody').onclick=()=>zoom(false)
 $('turnLeft').onclick=()=>{yaw-=Math.PI/6;repaint()}
 $('turnRight').onclick=()=>{yaw+=Math.PI/6;repaint()}
 view.onpointerdown=e=>{
  if(drag)return
  view.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,yaw}
 }
 view.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return
  yaw=drag.yaw+(e.clientX-drag.x)*.012;repaint()
 }
 view.onlostpointercapture=()=>{drag=null;repaint()}
 new ResizeObserver(repaint).observe(view)
 $('studioPreview').addEventListener('fit',()=>{
  draft={...saved};yaw=.16;show(0);update()
 })
 $('shuffle').onclick=()=>{
  for(const k of fields)draft[k]=Math.floor(Math.random()*(options[k].length-1))
  if(Math.random()<.66)draft.hat=0
  yaw=.16;update()
 }
 function load(){
  apply(saved)
  const still=()=>document.createElement('canvas')
  $('driverModel').replaceChildren(paint(still(),420,970,1880,900,.3,true))
  faces=[0,1,2,3].map(i=>{expression(i);return paint(still(),144,144,318,1652,.18,true)})
  expression(saved.mood)
  last=-1
 }
 $('saveDriver').onclick=()=>{
  waitForView('Saving driver')
  saved={...draft}
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
  load();menu('title')
 }
 $('cancelDriver').onclick=()=>{apply(saved);menu('title')}
 load()
 return p=>{
  const mood=p.shock>.04?3:p.finished||p.drift>.3?1:Math.abs(p.v)>29||p.brake>.5?2:saved.mood
  if(last!==mood){$('portrait').replaceChildren(faces[mood]);last=mood}
 }
}
