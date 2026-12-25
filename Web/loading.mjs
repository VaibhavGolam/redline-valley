const $=id=>document.getElementById(id)
const panel=$('loading'),button=$('loadAction')
let booting=true,cycle=0,request=null
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
function show(label,classes='',cancel){
 const ticket=++cycle
 panel.className='started '+classes
 panel.hidden=false
 $('loadText').textContent=label
 $('loadStep').textContent=''
 button.hidden=!cancel
 if(cancel){
  button.textContent=classes==='problem'?'Retry':'Cancel'
  button.onclick=cancel
 }
 return ticket
}
function hide(ticket,fade){
 if(ticket!==cycle)return
 if(!fade){panel.hidden=true;return}
 panel.classList.add('closing')
 setTimeout(()=>{if(ticket===cycle)panel.hidden=true},210)
}
export async function stage(label,n){
 show(label)
 $('loadStep').textContent=n+' / 5'
 $('loadFill').style.transform='scaleX('+((n-1)/5)+')'
 // Allow a paint before the next synchronous section builds its meshes.
 await frame();await frame()
}
export async function ready(){
 const current=cycle
 $('loadFill').style.transform='scaleX(1)'
 $('loadText').textContent='Ready'
 $('loadFill').style.transition='none'
 await frame()
 $('home').inert=false
 booting=false
 if(request)request.start()
 else hide(current,true)
}
export function fail(e){
 console.error(e)
 show('Could not start the game. Check WebGL and reload.','problem',()=>location.reload())
}
export async function loadRoad(hash){
 document.querySelector('dialog[open]')?.close()
 show('Loading route','waiting')
 await frame();await frame()
 location.replace(location.href.split('#')[0]+'#'+hash)
 location.reload()
}
// Quick transitions stay invisible. Slower first frames reveal the overlay.
export function waitForView(label){
 if(booting||request)return
 const start=performance.now(),ticket=show(label,'waiting brief')
 frame().then(frame).then(()=>hide(ticket,performance.now()-start>375))
}
export function waitForRoom(label,cancel){
 const op={start(){op.ticket=show(label,'waiting brief onlineWait',cancel)}}
 request=op
 if(!booting)op.start()
 return ()=>{
  if(request!==op)return
  request=null
  if(op.ticket)hide(op.ticket,false)
 }
}
