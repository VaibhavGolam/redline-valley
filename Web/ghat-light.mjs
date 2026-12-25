import * as T from 'three'
import {townAt} from './Story/streets.mjs'
import {undercover,angle,at,height,grade,L} from './track.mjs'

// Reuse the current opaque frame. Each road triangle reflects about its own incline.
export function roadFilm(){
 const u={frame:{value:null},rain:{value:0},time:{value:0}}
 const mat=new T.ShaderMaterial({depthWrite:false,side:T.DoubleSide,transparent:true,uniforms:u,
 vertexShader:`varying vec3 eye,normalEye; varying vec2 asphalt;
 void main(){
 vec4 e=modelViewMatrix*vec4(position,1.);
 eye=e.xyz; normalEye=normalMatrix*normal; asphalt=uv;
 gl_Position=projectionMatrix*e;
 }`,
 fragmentShader:`uniform mat4 projectionMatrix; uniform sampler2D frame;
 uniform float rain,time; varying vec3 eye,normalEye; varying vec2 asphalt;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 void main(){
 float d=length(eye);
 vec3 reflection=reflect(normalize(eye),normalize(normalEye));
 vec4 samplePoint=projectionMatrix*vec4(eye+reflection*clamp(d*2.,9.,48.),1.);
 vec2 uv=.5+.5*samplePoint.xy/samplePoint.w;
 float puddle=smoothstep(-.8,1.2,sin(asphalt.y*9.+sin(asphalt.x*16.))+cos(asphalt.x*21.+asphalt.y*5.));
 float noise=hash(gl_FragCoord.xy)-.5;
 vec2 p=asphalt*15.;
 float age=fract(time*1.6+hash(floor(p)));
 float ripple=sin(68.*length(fract(p)-.5)-age*16.)*(1.-age);
 uv.y+=(noise*.066+ripple*.013)*(1.-puddle*.76);
 float visible=smoothstep(0.,.09,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 vec2 blur=vec2(.002,.009)*(1.1-.75*puddle);
 vec3 col=texture2D(frame,uv).rgb*.5+.25*(texture2D(frame,uv+blur).rgb+texture2D(frame,uv-blur).rgb);
 gl_FragColor=vec4(col*.92,rain*visible*(.23+.37*puddle)*(1.-smoothstep(28.,100.,d)));
 }`})
 const size=new T.Vector2(),patches=[]
 let captured=false
 function add(group,geo,s){
  const film=new T.Mesh(geo,mat)
  film.layers.set(1) // Only the main camera has a matching screen texture.
  film.position.y=.006;film.renderOrder=-20
  film.onBeforeRender=(renderer,scene)=>{
   const to=renderer.getRenderTarget(),{target,past}=scene.userData
   if(to){
    if(to===target&&past){if(u.frame.value?.isFramebufferTexture)u.frame.value.dispose();u.frame.value=past}
    return
   }
   if(captured)return
   if(u.frame.value&&!u.frame.value.isFramebufferTexture)u.frame.value=null
   renderer.getDrawingBufferSize(size)
   const old=u.frame.value
   if(!old||old.image.width!==size.x||old.image.height!==size.y){
    old?.dispose()
    const tex=new T.FramebufferTexture(size.x,size.y)
    tex.minFilter=tex.magFilter=T.LinearFilter
    u.frame.value=tex
   }
   renderer.copyFramebufferToTexture(u.frame.value);captured=true
  }
  group.add(film);patches.push({film,s})
 }
 function update(p,wet,dt){
  captured=false;u.time.value+=dt;u.rain.value=wet
  for(const {film,s} of patches)film.visible=wet>.01&&Math.abs(p.s-s)<200
 }
 return {add,update}
}

export function lighting(scene){
 const glow=document.createElement('canvas');glow.width=glow.height=128
 const ctx=glow.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#fff4cc');g.addColorStop(.29,'#ffc47480');g.addColorStop(1,'#ffbe6500')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 const tex=new T.CanvasTexture(glow)
 const metal=new T.MeshStandardMaterial({color:0x42494c,metalness:.52,roughness:.46})
 const bulb=new T.MeshBasicMaterial({color:0xffefb9})
 const pool=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2})
 const flare=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 const slots=[],n=17,helper=new T.Object3D()
 function batch(geometry,material,count){
  const m=new T.InstancedMesh(geometry,material,count);m.frustumCulled=false;scene.add(m);return m
 }
 const posts=batch(new T.BoxGeometry(),metal,n*3),lights=batch(new T.BoxGeometry(),bulb,n)
 const pools=batch(new T.PlaneGeometry(9,14).rotateX(-Math.PI/2),pool,n)
 const glints=pool.clone()
 glints.color.set(0xffe7bb)
 const streaks=batch(new T.PlaneGeometry(1.65,15).rotateX(-Math.PI/2),glints,n)
 const axis=new T.Vector3()
 function put(mesh,i,x,y,z,w,h,d,a,b=0){
  helper.position.set(x,y,z);helper.rotation.set(b,a,0,'YXZ');helper.scale.set(w,h,d);helper.updateMatrix()
  mesh.setMatrixAt(i,helper.matrix)
 }
 for(let i=0;i<n;i++){const halo=new T.Sprite(flare);halo.scale.set(3.3,3.3,1);scene.add(halo);slots.push(halo)}
 let last
 return (p,night)=>{
  const power=Math.min(1,night*1.5+(p.wet||0)*.38)
  flare.opacity=power*.67;pool.opacity=power*.51
  bulb.color.setHex(power>.2?0xfff0bd:0xa9a69a)
  pools.visible=power>.015
  glints.opacity=(p.wet||0)*power*.73
  streaks.visible=glints.opacity>.01
  const start=Math.max(0,Math.min(Math.floor(L/38)-n,Math.floor(p.s/38)-8))
  if(last===start)return
  last=start
  for(let i=0;i<n;i++){
   const j=start+i,s=j*38+18,a=angle(s),[x,z]=at(s),y=height(s)-(undercover&&townAt(s)?90:0),side=j%2?-1:1
   axis.set(Math.cos(a)*side,0,-Math.sin(a)*side)
   const X=u=>x+axis.x*u,Z=u=>z+axis.z*u
   put(posts,3*i,X(5.31),y+3.3,Z(5.31),.13,7.1,.13,a)
   put(posts,3*i+1,X(4.35),y+6.78,Z(4.35),2.02,.12,.13,a)
   put(posts,3*i+2,X(3.22),y+6.77,Z(3.22),1.04,.18,.46,a)
   put(lights,i,X(3.22),y+6.666,Z(3.22),.94,.065,.41,a)
   put(pools,i,X(1.4),y+.037,Z(1.4),1,1,1,a,-Math.atan(grade(s)))
   put(streaks,i,X(2.7),y+.043,Z(2.7),1,1,1,a,-Math.atan(grade(s)))
   slots[i].position.set(X(3.22),y+6.57,Z(3.22))
  }
  for(const m of [posts,lights,pools,streaks])m.instanceMatrix.needsUpdate=true
 }
}
