const $=id=>document.getElementById(id)
const choices=['high-performance','low-power','default']
const launch=new URLSearchParams(location.search).get('gpu')
if(choices.includes(launch)&&location.hostname==='127.0.0.1'){
 try{
  localStorage.setItem('rlvGPU',launch)
  history.replaceState(null,'',location.pathname+location.hash)
 }catch{}
}
export function preference(){
 try{
  const choice=localStorage.getItem('rlvGPU')
  if(choices.includes(choice))return choice
 }catch{}
 return 'high-performance'
}

// Which chip will draw the game, before the real picture is set up.
export function chipName(){
 try{
  const g=document.createElement('canvas').getContext('webgl2',{powerPreference:preference()}),e=g.getExtension('WEBGL_debug_renderer_info')
  const name=g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)
  g.getExtension('WEBGL_lose_context')?.loseContext();return name
 }catch{return ''}
}
export function gpuSettings(gl,playing,open){
 const current=gl.getContextAttributes()?.powerPreference||preference()
 const ext=gl.getExtension('WEBGL_debug_renderer_info')
 const adapter=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
 $('adapter').textContent='Active renderer · '+adapter
 const select=$('gpu')
 select.value=preference()
 function explain(){
  const changed=select.value!==preference()
  $('applyGpu').hidden=!changed||playing()
  $('gpuHint').textContent=changed?(playing()?'End the drive before changing GPU.':'Reloading clears session music. Saved builds and settings stay on this device.'):
    (location.port==='39152'?'For a different launch profile, close the game and use Choose-Redline-GPU.cmd. ':'Chrome and Windows choose the actual GPU. ')+'WebGL request · '+current
 }
 select.onchange=explain
 $('applyGpu').onclick=()=>{
  if(playing()||!choices.includes(select.value))return
  try{
   localStorage.setItem('rlvGPU',select.value)
   sessionStorage.setItem('rlvGPUreturn','1')
   location.reload()
  }catch{$('gpuHint').textContent='Enable browser storage to change the GPU preference.'}
 }
 try{
  if(sessionStorage.getItem('rlvGPUreturn')){
   sessionStorage.removeItem('rlvGPUreturn')
   open()
   requestAnimationFrame(()=>$('adapter').scrollIntoView({block:'center'}))
  }
 }catch{}
 return explain
}
