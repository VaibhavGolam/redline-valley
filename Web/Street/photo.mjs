const {sin,cos,max,min}=Math
const $=id=>document.getElementById(id)
// Freeze the drive and move the camera freely around the car.
export function photoMode(view,close){
 let on=false,a=0,b=.16,d=6,up=.8,fov=46,drag=null,save=false
 $('photoSave').onclick=()=>save=true
 $('photoClose').onclick=()=>close()
 view.addEventListener('wheel',e=>{if(on)d=max(2.2,min(26,d*(1+e.deltaY*.001)))},{passive:true})
 view.addEventListener('pointerdown',e=>{if(on)drag=[e.clientX,e.clientY,a,b]},true)
 addEventListener('pointermove',e=>{if(on&&drag){a=drag[2]-(e.clientX-drag[0])*.006;b=max(-.06,min(1.35,drag[3]+(e.clientY-drag[1])*.004))}})
 addEventListener('pointerup',()=>drag=null)
 return {
  get on(){return on},
  open(p){on=true;a=p.a+.75;b=.16;d=6.2;up=.8;fov=46;save=false;document.body.classList.add('photo');$('photoBar').hidden=false},
  shut(){on=false;drag=null;document.body.classList.remove('photo');$('photoBar').hidden=true},
  key(k){if(k==='arrowup')up=min(5,up+.12);if(k==='arrowdown')up=max(.2,up-.12);if(k==='arrowleft')fov=max(18,fov-2);if(k==='arrowright')fov=min(95,fov+2)},
  aim(cam,p,ground){
   const x=p.x+sin(a)*cos(b)*d,z=p.z+cos(a)*cos(b)*d
   cam.position.set(x,max(ground(x,z)+.25,p.y+up+sin(b)*d),z);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(p.x,p.y+up,p.z)
  },
  // Call straight after the frame is drawn.
  grab(canvas){
   if(!save)return
   save=false
   canvas.toBlob(blob=>{const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='redline-valley-'+Date.now()+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000)})
  }
 }
}
