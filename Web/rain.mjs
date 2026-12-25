import {fleet} from './fleet.mjs'
import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'

// Overlay only the asphalt. The original lane paint is above this film.
export function wetRoad(scene,street){
 const geometry=street.geometry.clone().rotateX(Math.PI/2)
 const wet=new Reflector(geometry,{textureWidth:768,textureHeight:432,multisample:0,clipBias:.001})
 wet.rotation.x=-Math.PI/2;wet.position.y=.005
 const mat=wet.material
 mat.transparent=true;mat.depthWrite=false;mat.side=T.DoubleSide
 mat.uniforms.rain={value:0};mat.uniforms.elapsed={value:0}
 mat.vertexShader=mat.vertexShader.replace('void main() {','varying vec3 roadPos; void main(){roadPos=(modelMatrix*vec4(position,1.)).xyz;')
 mat.fragmentShader=mat.fragmentShader.replace('void main() {',`
 varying vec3 roadPos;
 uniform float rain,elapsed;
 float h(vec2 p){return fract(sin(dot(p,vec2(21.51,59.13)))*16877.2);}
 float grain(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+1.),u.x),u.y);
 }
 void main(){`).replace(/vec4 base = texture2DProj[\s\S]+?#include <tonemapping_fragment>/,`
 vec2 p=roadPos.xz,uv=vUv.xy/vUv.w;
 float puddle=smoothstep(.33,.78,grain(p*.54)*.72+grain(p*2.)*.28);
 vec2 tile=p*2.3;
 float age=fract(elapsed*1.67+h(floor(tile)));
 float r=length(fract(tile)-.5);
 float ring=sin(r*78.-age*23.)*(1.-smoothstep(.0,.15,abs(r-age*.42)))*(1.-age);
 float dist=length(cameraPosition-roadPos);
 float rough=(grain(p*28.)-.5)*.035*(1.-puddle)+ring*.014;
 uv.y+=rough/(1.+dist*.12);
 vec2 d=vec2(.001,.008)*(1.-puddle*.78);
 vec3 reflection=texture2D(tDiffuse,uv).rgb*.4;
 reflection+=.3*(texture2D(tDiffuse,uv+d).rgb+texture2D(tDiffuse,uv-d).rgb);
 gl_FragColor=vec4(reflection*.82+vec3(.009,.014,.018),rain*(.21+.42*puddle)*exp(-dist*.005));
 #include <tonemapping_fragment>`)
 const render=wet.onBeforeRender
 wet.onBeforeRender=function(renderer,scene,camera,...args){
  const to=renderer.getRenderTarget()
  if(to&&to!==scene.userData.target)return
  const lake=scene.children.find(c=>c.isWater)
  const fn=lake.onBeforeRender;lake.onBeforeRender=()=>{}
  try{render.call(this,renderer,scene,camera,...args)}finally{lake.onBeforeRender=fn}
 }
 scene.add(wet)
 const base=street.material.color.clone()
 return (amount,dt)=>{
  wet.visible=amount>.001;mat.uniforms.rain.value=amount;mat.uniforms.elapsed.value+=dt
  street.material.color.copy(base).multiplyScalar(1-.58*amount)
 }
}

export function showers(scene){
 const count=7200
 const uniforms={time:{value:0},wind:{value:new T.Vector3()},wet:{value:0},night:{value:0},
 speed:{value:0},width:{value:0},axle:{value:0},slope:{value:new T.Vector2()},inside:{value:0}}
 const common='uniform float time,wet,night,speed,width,axle,inside;uniform vec3 wind;uniform vec2 slope;varying float alpha;'
 function particles(n,lines,shader,fragment){
  const data=new Float32Array(n*(lines?6:3))
  for(let i=0;i<data.length;i+=lines?6:3){
   data[i]=Math.random();data[i+1]=Math.random();data[i+2]=Math.random()
   if(lines)data.copyWithin(i+3,i,i+3)
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(data,3))
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:common+shader,fragmentShader:common+fragment})
  const object=lines?new T.LineSegments(geometry,material):new T.Points(geometry,material)
  object.frustumCulled=false;scene.add(object);return object
 }
 const rain=particles(count,true,`
 void main(){
 vec3 v=vec3(3.4,-13.-floor(position.z*7.),1.6);
 vec3 pt=mod(position*vec3(52.,17.,52.)+time*v-wind,vec3(52.,17.,52.))-vec3(26.,0.,26.);
 pt.y+=dot(pt.xz,slope);
 alpha=(inside>.5&&length(pt.xz)<1.67)?0.:.31-night*.135;
 pt+=float(gl_VertexID%2)*v*.014;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
 }`, 'void main(){gl_FragColor=vec4(.82,.91,.99,alpha);}')
 const splash=particles(750,false,`
 void main(){
 vec2 p=fract(position.xz+floor(time*9.+position.y)*vec2(.37,.63))*22.-11.;
 float age=fract(time*9.+position.y);
 vec4 eye=modelViewMatrix*vec4(p.x,dot(p,slope)+.02+.059*sin(age*3.14),p.y,1.);
 gl_Position=projectionMatrix*eye;gl_PointSize=clamp(14./-eye.z,1.,7.);alpha=.54*wet*(1.-age);
 }`, 'void main(){gl_FragColor=vec4(.81,.9,.96,alpha*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));}')
 const plume=particles(660,false,`
 void main(){
 float f=fract(position.z+time*(2.4+.65*abs(speed)));
 float side=float(gl_VertexID%2)*2.-1.,v=abs(speed);
 float x=side*(width+(.16+f*.69)*(position.x-.45));
 float z=-axle-sign(speed)*(.1+f*(.33+v*4.9));
 float lift=.045+v*(.16+position.y*position.y*.66)*sin(f*3.14159);
 vec4 eye=modelViewMatrix*vec4(x,lift,z,1.);
 gl_Position=projectionMatrix*eye;
 float fine=step(.74,position.y);
 gl_PointSize=clamp((24.+f*125.)*(.54+v)*mix(1.,.12,fine)/-eye.z,1.,64.);
 alpha=wet*(.1+.9*v)*(.14+.36*fine)*smoothstep(0.,.11,f)*(1.-smoothstep(.25,1.,f))*(1.-night*.5);
 }`,`void main(){
 vec2 r=gl_PointCoord-.5;float mist=max(0.,1.-4.*dot(r,r));
 gl_FragColor=vec4(.79,.86,.92,alpha*mist*mist);
 }`)
 let seconds=0
 let sound,level,filter
 function audio(ctx,amount,inside){
  if(!ctx)return
  if(!sound){
   const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),x=buffer.getChannelData(0)
   let low=0
   for(let i=0;i<x.length;i++){const n=Math.random()*2-1;low=.91*low+.09*n;x[i]=low+.18*n}
   sound=ctx.createBufferSource();sound.buffer=buffer;sound.loop=true
   level=ctx.createGain();level.gain.value=0;filter=ctx.createBiquadFilter();filter.type='lowpass'
   sound.connect(filter);filter.connect(level);level.connect(ctx.destination);sound.start()
  }
  filter.frequency.setTargetAtTime(inside?1550:5300,ctx.currentTime,.12)
  level.gain.setTargetAtTime(amount*(inside?.104:.164),ctx.currentTime,.11)
 }
 function draw(p,dt,amount,inside,night){
  if(amount<.001){plume.visible=splash.visible=rain.visible=false;return}
  seconds+=dt
  const u=uniforms,bike=p.vehicle==='bike'
  u.time.value=seconds;u.wet.value=amount;u.night.value=night;u.inside.value=+inside
  u.slope.value.set(Math.sin(p.a)*p.slope,Math.cos(p.a)*p.slope)
  u.wind.value.set(p.x%52,0,p.z%52)
  u.speed.value=T.MathUtils.clamp(p.v/30,-1,1)
  u.width.value=bike?0:p.vehicle==='suv'?.89:.8
  u.axle.value=bike?.716:fleet[p.vehicle]?-fleet[p.vehicle].axles[0]:p.vehicle==='hatch'?1.05:p.vehicle==='suv'?1.49:1.34
  plume.visible=Math.abs(p.v)>2
  plume.position.set(p.x,p.y,p.z);plume.rotation.set(-p.slope,p.a,0,'YXZ')
  plume.geometry.setDrawRange(0,bike?350:660)
  rain.visible=splash.visible=true
  rain.position.copy(plume.position);splash.position.copy(plume.position)
  rain.geometry.setDrawRange(0,Math.floor(count*amount)*2)
 }
 return {draw,audio}
}
