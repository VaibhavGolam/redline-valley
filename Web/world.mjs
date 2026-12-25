import {cover} from './understory.mjs'
import {wetRoad} from './rain.mjs'
import {landscape,cycle} from './landscape.mjs'
import * as T from 'three'
import {Water} from 'three/addons/objects/Water.js'
import {town} from './town.mjs'
import {mountain} from './mountain.mjs'
import {journey} from './Blackwater/journey.mjs'
import {blackwater,ghat,angle,at} from './track.mjs'
import {shore} from './Blackwater/network.mjs'
import {air,surface,tiered,grazing} from './detail.mjs'
import {wind} from './nature.mjs'
export function canvas(w,h){
 let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')
}
export function texture(c){
 let t=new T.CanvasTexture(c.canvas);t.colorSpace=T.SRGBColorSpace;return t
}
export function populate(scene){
 scene.background=new T.Color(0xb6d8e6)
 scene.fog=new T.FogExp2(0xc7dfe3,.0037)
 const hemi=new T.HemisphereLight(0xe5f4ff,0xffd6af,1.62);scene.add(hemi)
 const sun=new T.DirectionalLight(0xffedd1,2.05)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-39,right:39,top:39,bottom:-39,near:1,far:210})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00072;sun.shadow.normalBias=.043
 scene.add(sun,sun.target)
 const sky=new T.Mesh(new T.SphereGeometry(1450,48,24),tiered(new T.ShaderMaterial({
 uniforms:{strike:{value:new T.Vector3()},flash:{value:0},haze:{value:scene.fog.color},storm:{value:0},day:{value:1},warm:{value:0},lightDir:{value:new T.Vector3()},elapsed:{value:0}},side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}',
 fragmentShader:`varying vec3 ray;
 uniform vec3 haze,strike;uniform float flash,storm,day,warm,elapsed;uniform vec3 lightDir;
 float hash(vec2 p){return fract(sin(dot(p,vec2(17.73,72.53)))*43758.54);}
 float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),u.x),u.y);}
 float billow(vec2 p){p+=.35*vec2(noise(p*.7+3.),noise(p*.7+9.));return noise(p)*.5+noise(p*2.1+5.)*.25+noise(p*4.3)*.135+noise(p*8.9)*.07+noise(p*18.)*.045;}
 void main(){vec3 n=normalize(ray);float h=max(.001,n.y);
 vec2 uv=n.xz*1.8/h+vec2(elapsed*.009,0.);
 #if defined(RICH)&&!defined(LITE)
 float clouds=billow(uv);
 float lit=clamp(.62+(clouds-billow(uv+normalize(lightDir.xz+.001)*.22))*2.6,0.,1.);
 #else
 float clouds=noise(uv)*.6+noise(uv*2.4)*.26+noise(uv*5.)*.14,lit=.8;
 #endif
 vec3 c=mix(vec3(.9,.91,.82),vec3(.055,.32,.75),smoothstep(-.12,.57,h));
 c=mix(c,mix(vec3(.50,.60,.73),vec3(1.12,1.07,1.),lit),smoothstep(.5,.72,clouds)*smoothstep(.01,.16,h)*.9);
 float solar=max(0.,dot(lightDir,n));
 float moon=max(0.,dot(-lightDir,n));
 vec3 night=mix(vec3(.047,.081,.163),vec3(.004,.008,.041),smoothstep(.0,.52,h));
 night+=smoothstep(.9975,1.,hash(floor(n.xz*330.)))*smoothstep(.13,.54,h)*.62;
 night+=vec3(.65,.78,1.)*(pow(moon,160.)*.26+smoothstep(.99945,.99969,moon));
 c=mix(night,c,day);
 float facing=smoothstep(-.6,1.,dot(normalize(lightDir.xz),normalize(n.xz+.0001)));
 vec3 rim=mix(vec3(.96,.24,.12),vec3(1.,.56,.17),facing);
 vec3 twilight=mix(rim,vec3(.26,.103,.26),smoothstep(.015,.31,h));
 twilight=mix(twilight,vec3(.035,.067,.18),smoothstep(.21,.82,h));
 twilight+=vec3(1.,.44,.17)*facing*exp(-h*8.);
 twilight=mix(twilight,mix(vec3(.21,.12,.18),vec3(1.,.56,.35),facing),smoothstep(.49,.78,clouds)*.68);
 c=mix(c,twilight,warm*.92);
 c+=vec3(1.,.72,.36)*(pow(solar,18.)*.46+pow(solar,340.)*.98+smoothstep(.99976,.99981,solar)*4.);
 c=mix(c,vec3(.335,.419,.486)*(.21+.79*day)*(.48+clouds*.82),storm*.94);
 ${ghat?`// Distant ridgelines beyond the available terrain grid.
 for(int j=0;j<3;j++){
  float f=float(j);
  float top=.081-.045*f+.11*(noise(n.xz*5.+f*31.)-.5)+.026*noise(n.xz*24.)+.009*noise(n.xz*82.);
  vec3 hills=mix(vec3(.026,.054,.078),mix(vec3(.57,.71,.78),vec3(.28,.47,.51),f*.38),day);
  hills=mix(hills,vec3(.69,.76,.78)*(.23+.77*day),storm);
  hills=mix(hills,mix(vec3(.25,.112,.15),vec3(.51,.265,.24),1.-f*.37),warm*.77);
  hills=mix(haze,hills,smoothstep(-.075,.032,n.y)*.85);
  c=mix(c,hills,1.-smoothstep(top-.003,top+.002,n.y));
 }`:''}
 if(flash>.001){
  // World-space strike stays anchored while the player turns.
  float facingBolt=dot(n.xz,strike.xy);
  float dx=dot(n.xz,vec2(strike.y,-strike.x));
  float t=clamp((n.y+.08)*1.86,0.,1.);
  float drift=sin(t*12.+strike.z)*.032+.037*(noise(vec2(t*21.,strike.z))-0.5)
              +.013*(noise(vec2(t*62.,strike.z+13.))-.5)+.005*(noise(vec2(t*138.,strike.z))-.5);
  float path=dx-.087-drift;
  float d=abs(path);
  float glow=exp(-d*37.)*.37;
  float width=.001+min(.005,.55*fwidth(path));
  float core=1.-smoothstep(width*.46,width*1.52,d);
  float fork=0.;
  for(int j=0;j<4;j++){
   float id=float(j);
   float dist=.29+id*.123-t;
   float offset=dist*(mod(id,2.)<.5?-.618:.71)+min(.019,dist*.55)*(noise(vec2(t*63.,id+strike.z))-.5);
   float dd=abs(path-offset);
   float edge=.00068+min(.003,.48*fwidth(path-offset));
   fork+=step(0.,dist)*(1.-smoothstep(.04,.234,dist))*(1.-smoothstep(edge*.23,edge*1.4,dd));
  }
  float mask=smoothstep(.32,.89,facingBolt)*smoothstep(-.068,.02,n.y)*(1.-smoothstep(.3,.45,n.y));
  c+=flash*vec3(.19,.23,.36)*(.46+clouds*.7);
  c=mix(c,min(c,vec3(.47,.54,.72)),smoothstep(0.,.55,flash));
  c+=mask*pow(flash,.68)*(vec3(.55,.71,1.)*(glow+1.8*fork)+vec3(4.6*core));
 }
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})))
 sky.renderOrder=60;scene.add(sky) // Last, so only the open sky is painted.
 scene.userData.skylight=sky.material.uniforms
 const chunks=new Map(),color=new T.Color()
 const foliage=[],shops=[],turf=[]
 const boards=ghat||blackwater?[]:town((hex,...pts)=>{
  let [x,y,z]=pts[0],road=hex===0x696666
  let key=hex===0x304451?'windows':hex===0xffe9ae?'lamps':road?'road':Math.floor(x/72)+','+Math.floor(z/72)
  if(!chunks.has(key))chunks.set(key,{p:[],c:[],uv:[]})
  let b=chunks.get(key);color.setHex(hex)
  for(let i=2;i<pts.length;i++)for(let v of [pts[0],pts[i-1],pts[i]]){
   b.p.push(...v);b.c.push(color.r,color.g,color.b)
   if(road)b.uv.push(v[0]/9,v[2]/9)
  }
 },foliage,shops,turf)
 if(!ghat&&!blackwater){landscape(scene,foliage,shops);cover()(scene,turf)}
 const asphalt=canvas(512,512)
 for(let i=0;i<512*512;i++){
  let n=180+Math.random()*75|0
  asphalt.fillStyle='rgb('+[n,n,n]+')';asphalt.fillRect(i%512,i>>9,1,1)
 }
 for(let j=0;j<13;j++){
  let x=Math.random()*512,y=Math.random()*512
  asphalt.strokeStyle='#332b262f';asphalt.beginPath();asphalt.moveTo(x,y)
  for(let k=0;k<14;k++)asphalt.lineTo(x+=Math.random()*10-3,y+=Math.random()*7-2)
  asphalt.stroke()
 }
 const map=texture(asphalt);map.wrapS=map.wrapT=T.RepeatWrapping;grazing(map)
 const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
 const windows=mat.clone(),lamps=mat.clone()
 windows.emissive.set(0xffb45c);lamps.emissive.set(0xffcd7a)
 const street=surface(mat.clone(),'road',{course:'vec3(0.)'});street.map=map
 for(let [key,b] of chunks){
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(b.p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(b.c,3))
  if(b.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2))
  g.computeVertexNormals()
  const m=new T.Mesh(g,key==='road'?street:key==='lamps'?lamps:key==='windows'?windows:mat)
  m.castShadow=key!=='road';m.receiveShadow=true;scene.add(m)
 }
 for(let [s,local,en] of boards){
  const c=canvas(768,304);c.fillStyle='#075852';c.fillRect(0,0,768,304)
  c.strokeStyle='#fffbe4';c.lineWidth=9;c.strokeRect(9,9,750,286)
  c.fillStyle='#fffbe4';c.textAlign='center';c.font='bold 92px Nirmala UI';c.fillText(local,384,138)
  c.font='bold 61px Arial';c.fillText(en,384,235,720)
  const m=new T.Mesh(new T.PlaneGeometry(3.58,1.43),new T.MeshBasicMaterial({map:texture(c)}))
  let [x,z]=at(s),a=angle(s);m.rotation.y=a+Math.PI
  m.position.set(x+5.95*Math.cos(a),3.27,z-5.95*Math.sin(a));m.translateZ(.075);scene.add(m)
 }
 // Periodic wind waves in several directions, with mipmaps to tame distant shimmer.
 const data=new Uint8Array(256*256*4)
 let seed=38
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const bands=Array.from({length:38},(_,i)=>{
  const k=5+i*1.36,theta=.55+(rand()-.5)*1.93
  return [Math.round(k*Math.cos(theta)),Math.round(k*Math.sin(theta)),rand()*6.283,10/(1+i*.047)]
 })
 for(let i=0;i<65536;i++){
  const u=i%256*Math.PI/128,v=(i>>8)*Math.PI/128
  let dx=128,dy=128
  for(const [kx,ky,phase,amp] of bands){
   const slope=amp*Math.sin(u*kx+v*ky+phase)/Math.hypot(kx,ky)
   dx+=slope*kx;dy+=slope*ky
  }
  data.set([T.MathUtils.clamp(dx,1,254),T.MathUtils.clamp(dy,1,254),251,255],i*4)
 }
 const normals=new T.DataTexture(data,256,256);normals.wrapS=normals.wrapT=T.RepeatWrapping;normals.magFilter=normals.minFilter=T.LinearFilter;normals.generateMipmaps=true;normals.minFilter=T.LinearMipmapLinearFilter;normals.anisotropy=4;normals.needsUpdate=true
 const lake=new Water(new T.PlaneGeometry(2300,2300),{textureWidth:1024,textureHeight:768,waterNormals:normals,sunDirection:new T.Vector3(44,65,-34).normalize(),sunColor:0xfff6df,waterColor:0x116c73,distortionScale:1.19,fog:true})
 lake.rotation.x=-Math.PI/2;lake.position.set(0,-.55,300);lake.renderOrder=50;if(!ghat)scene.add(lake)
 lake.material.uniforms.size.value=2.85
 lake.material.fragmentShader=lake.material.fragmentShader.replace('100.0, 2.0, 0.5','320.0, 3.0, 0.5').replace('vec3 outgoingLight = albedo;',`
 float swell=0.5+0.5*sin(worldPosition.x*.29+sin(worldPosition.z*.44)+time*.4);
 float glint=pow(max(0.,dot(reflect(-sunDirection,surfaceNormal),eyeDirection)),920.);
 vec3 outgoingLight=mix(albedo,waterColor*(.36+.12*swell),.29+.23*theta)+glint*sunColor*.93;`)
 // The reflection keeps its own projection, so it can be reused for a few frames.
 // Refresh it often beside the water and rarely from the streets.
 const mirror=lake.onBeforeRender
 let reflectionAge=0,every=1,tier='high'
 // Reflect only what is near enough to be recognised in the ripples.
 const eye=new T.PerspectiveCamera()
 lake.onBeforeRender=function(renderer,scene,camera){
  if(reflectionAge++%every)return
  const {slim,eco}=scene.userData,target=lake.material.uniforms.mirrorSampler.value.renderTarget,wide=slim||eco?512:1024
  if(target.width!==wide)target.setSize(wide,wide*.75)
  eye.copy(camera,false);eye.far=slim||eco?300:900;eye.updateProjectionMatrix()
  if(camera.view?.enabled)eye.projectionMatrix.copy(camera.projectionMatrix)
  eye.matrixWorld.copy(camera.matrixWorld);eye.matrixWorldAutoUpdate=false
  mirror.call(this,renderer,scene,eye)
 }
 const light=new T.Color(0xd8e9ff)
 scene.userData.haze=scene.fog.color
 const towns=blackwater?journey(scene,map,lake):null
 const reflect=blackwater?towns.update:ghat?mountain(scene,map):wetRoad(scene,scene.children.find(m=>m.material===street))
 const lighting=cycle(scene,sun,sky,lake,hemi,windows,lamps)
 return Object.assign((p,dt,time=14)=>{
  sky.position.set(p.x,p.y,p.z)
  lake.material.uniforms.time.value+=dt*.34
  every=blackwater&&shore(p.x,p.z)>=89?scene.userData.slim||scene.userData.eco?20:8:scene.userData.slim||scene.userData.eco?scene.userData.lean?9:4:2
  if(tier!==scene.userData.tier+!!scene.userData.lean){
   tier=scene.userData.tier
   // Reach and sharpness of the sun shadows.
   const [pixels,reach]=tier==='ultra'?[4096,74]:tier==='high'&&!scene.userData.lean?[2048,46]:tier==='high'?[1536,40]:[1024,39]
   tier+=!!scene.userData.lean
   sun.shadow.mapSize.setScalar(pixels);sun.shadow.map?.dispose();sun.shadow.map=null
   Object.assign(sun.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,far:260});sun.shadow.camera.updateProjectionMatrix()
  }
  sun.target.position.set(Math.round(p.x/3)*3,p.y,Math.round(p.z/3)*3)
  const night=lighting(p,time,dt),wet=p.wet||0
  sky.material.uniforms.storm.value=wet
  // How far you can see, by graphics level. The haze closes just before things disappear.
  const {slim,eco,lean}=scene.userData,ultra=scene.userData.tier==='ultra'
  const sight=eco?620:slim?lean?640:820:ultra?lean?1200:1500:lean?950:1200
  scene.fog.density=blackwater?1.7/sight+wet*.0087:ghat?(slim||eco?.00153:ultra?.00112:.0013)+wet*.004+wet**3*(.012+.008*(.5+.5*Math.sin(p.s*.021))+.005*p.y/725):.0037+wet*.0094
  if(blackwater)scene.userData.sight=Math.min(sight,1.75/scene.fog.density)
  scene.fog.color.lerp(new T.Color(0x90a5af).multiplyScalar(1-.79*night),wet*.85)
  if(ghat&&wet>.7)scene.fog.color.lerp(new T.Color(0xb2c2c6).multiplyScalar(1-night*.79),.56)
  if(blackwater){
   scene.fog.color.multiplyScalar(.86)
   hemi.intensity*=.84;sun.intensity*=1.18
  }
  // A stronger sun and a softer sky fill give the finished picture more shape.
  if(scene.userData.film){sun.intensity*=1+.42*(1-night);hemi.intensity*=1-.14*(1-night)}
  sun.intensity*=1-.86*wet;hemi.intensity*=1-.18*wet
  const flash=p.flash||0
  sky.material.uniforms.flash.value=flash
  if(flash){
   const a=p.strike.direction
   sky.material.uniforms.strike.value.set(Math.sin(a),Math.cos(a),p.strike.variant)
   hemi.intensity+=flash*2.35;sun.intensity+=flash*1.33;scene.fog.color.lerp(light,flash*.58)
   hemi.color.lerp(light,flash*.59)
  }
  lake.material.uniforms.distortionScale.value=1.19+wet*1.45
  wind.value+=dt*(1+wet*1.6)
  air.night.value=T.MathUtils.smoothstep(night,.35,.85);air.haze.value.copy(scene.fog.color)
  air.zenith.value.setHex(0x4c8fd6).multiplyScalar(1-.93*night).lerp(light.setHex(0xd8e9ff).clone().multiplyScalar(.3*(1-night)),wet)
  reflect(wet,dt,p,night,time)
  return night
 },{towns})
}
