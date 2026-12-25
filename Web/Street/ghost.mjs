import * as T from 'three'
import {model} from '../traffic.mjs'
const {round,floor}=Math
// Records a timed drive ten times a second and plays your best one back as a see-through car.
const RATE=10
export function ghostCar(scene){
 const mesh=model('car',0x62f1ff)
 mesh.material=new T.MeshLambertMaterial({color:0x7df3ff,emissive:0x1b8f9c,transparent:true,opacity:.34,depthWrite:false})
 for(const c of mesh.children)c.visible=false
 mesh.visible=false;mesh.castShadow=false;mesh.renderOrder=3;scene.add(mesh)
 let key='',track=null,tape=[],live=false,best=Infinity
 const slot=k=>'rlvGhost-'+k
 function load(k){
  key=k;track=null;best=Infinity
  try{const d=JSON.parse(localStorage.getItem(slot(k)));if(d?.p?.length>8){track=d.p;best=d.t}}catch{}
 }
 return {
  get best(){return best},
  get running(){return live},
  // Drives longer than this are not worth keeping.
  begin(k){if(k!==key)load(k);tape=[];live=true},
  sample(t,p){
   if(!live)return
   while(tape.length/4<=t*RATE&&tape.length<RATE*4*1500)tape.push(round(p.x*20),round(p.y*20),round(p.z*20),round(p.a*200))
   if(!track){mesh.visible=false;return}
   const n=track.length/4,at=t*RATE,i=floor(at)
   mesh.visible=i<n-1
   if(!mesh.visible)return
   const f=at-i,a=i*4,b=a+4,mix=k=>track[a+k]+(track[b+k]-track[a+k])*f
   const turn=track[b+3]-track[a+3]
   mesh.position.set(mix(0)/20,mix(1)/20,mix(2)/20)
   const run=Math.hypot(track[b]-track[a],track[b+2]-track[a+2])
   mesh.rotation.set(run>4?-Math.atan((track[b+1]-track[a+1])/run):0,(track[a+3]+turn*f)/200,0,'YXZ')
  },
  // Returns how far ahead of the old best this finish was.
  finish(t){
   if(!live)return null
   live=false;mesh.visible=false
   const gain=best-t
   if(gain>0){
    track=tape;best=t
    try{localStorage.setItem(slot(key),JSON.stringify({t,p:tape}))}catch{}
   }
   return gain
  },
  stop(){live=false;mesh.visible=false}
 }
}
