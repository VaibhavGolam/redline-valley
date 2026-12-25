import * as T from 'three'
// Final picture: HDR scene, contact shadows, glow, film curve and grading.
// Built-in graphics chips skip all that: they draw a smaller picture, smooth its
// edges and stretch it to the screen in one cheap step.
const vertex='varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}'
export function finisher(renderer){
 const size=new T.Vector2(),flat=new T.Camera(),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false
 const pass=(fragmentShader,uniforms)=>new T.ShaderMaterial({vertexShader:vertex,fragmentShader:'varying vec2 st;\n'+fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped:false})
 const u=v=>({value:v}),px=()=>u(new T.Vector2())
 const bright=pass(`uniform sampler2D image;uniform vec2 px;
 void main(){vec3 c=vec3(0.);
  for(int i=0;i<4;i++){vec3 s=min(texture2D(image,st+px*vec2(i<2?-.5:.5,i%2==0?-.5:.5)).rgb,vec3(6.));c+=s/(1.+max(s.r,max(s.g,s.b))*.3);}
  c*=.25;float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.72,1.25,m),1.);}`,{image:u(),px:px()})
 const down=pass(`uniform sampler2D image;uniform vec2 px;
 void main(){vec3 c=texture2D(image,st).rgb*4.;
  for(int i=0;i<4;i++)c+=texture2D(image,st+px*vec2(i<2?-1.:1.,i%2==0?-1.:1.)).rgb;gl_FragColor=vec4(c/8.,1.);}`,{image:u(),px:px()})
 const up=pass(`uniform sampler2D image,base;uniform vec2 px;
 void main(){vec3 c=texture2D(image,st+px*vec2(-1,0)).rgb+texture2D(image,st+px*vec2(1,0)).rgb+texture2D(image,st+px*vec2(0,-1)).rgb+texture2D(image,st+px*vec2(0,1)).rgb;
  c+=2.*(texture2D(image,st+px*vec2(-.5,.5)).rgb+texture2D(image,st+px*vec2(.5,.5)).rgb+texture2D(image,st+px*vec2(-.5,-.5)).rgb+texture2D(image,st+px*vec2(.5,-.5)).rgb);
  gl_FragColor=vec4(texture2D(base,st).rgb+c/12.*.95,1.);}`,{image:u(),base:u(),px:px()})
 const shade=pass(`uniform sampler2D depth;uniform mat4 unproject,project;uniform vec2 px;
 vec3 at(vec2 q){vec4 v=unproject*vec4(q*2.-1.,texture2D(depth,q).r*2.-1.,1.);return v.xyz/v.w;}
 void main(){
  vec3 p=at(st);float far=-p.z;
  if(far>110.){gl_FragColor=vec4(1.,1.,0.,1.);return;}
  vec3 l=p-at(st-vec2(px.x,0.)),r=at(st+vec2(px.x,0.))-p,d=p-at(st-vec2(0.,px.y)),t=at(st+vec2(0.,px.y))-p;
  vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(t.z)?d:t));
  float turn=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),reach=.55+far*.022,sum=0.;
  vec2 span=min(reach*vec2(project[0][0],project[1][1])*.5/far,vec2(.16));
  for(int i=0;i<12;i++){
   float k=(float(i)+.5)/12.,g=turn+float(i)*2.4;
   vec3 v=at(st+span*sqrt(k)*vec2(cos(g),sin(g)))-p;float len=length(v);
   sum+=max(0.,dot(v,n)/(len+.001)-.09-.0009*far)*(1.-smoothstep(reach*.4,reach*2.2,len));
  }
  gl_FragColor=vec4(mix(clamp(1.-sum/12.*2.15,0.,1.),1.,smoothstep(60.,110.,far)),far/110.,0.,1.);
 }`,{depth:u(),unproject:u(),project:u(),px:px()})
 const soften=pass(`uniform sampler2D image;uniform vec2 px;
 void main(){vec2 c=texture2D(image,st).rg;float a=0.,w=0.;
  for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 s=texture2D(image,st+(vec2(x,y)+.5)*px).rg;float k=1./(1.+abs(s.g-c.g)*400.);a+=s.r*k;w+=k;}
  gl_FragColor=vec4(a/w,c.g,0.,1.);}`,{image:u(),px:px()})
 const grade=pass(`uniform sampler2D image,glow,contact;uniform float occlusion,strength,night,seed;
 void main(){
  vec3 c=texture2D(image,st).rgb;
  if(occlusion>.5)c*=mix(vec3(1.),vec3(.16,.19,.27)+vec3(.84,.81,.73)*texture2D(contact,st).r,.92);
  c+=texture2D(glow,st).rgb*strength;
  c*=mix(1.1,1.2,night);
  // Keep colours true and roll highlights off gently.
  float peak=max(c.r,max(c.g,c.b)),knee=.7;
  if(peak>knee){float soft=1.-(1.-knee)*(1.-knee)/(peak+1.-2.*knee);c*=soft/peak;c=mix(c,vec3(soft),1.-1./(.13*(peak-soft)+1.));}
  float l=dot(c,vec3(.213,.715,.072));c=max(vec3(0.),mix(vec3(l),c,1.02));
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  c=mix(c,c*c*(3.-2.*c),.2);
  c+=mix(vec3(-.006,.0,.014),vec3(.012,.004,-.012),smoothstep(.1,.8,l))*(1.-night*.5);
  vec2 v=st-.5;c*=1.-dot(v,v)*.36;
  c+=(fract(sin(dot(gl_FragCoord.xy+seed,vec2(12.98,78.23)))*43758.5)-.5)/255.;
  gl_FragColor=vec4(c,1.);
 }`,{image:u(),glow:u(),contact:u(),occlusion:u(0),strength:u(.3),night:u(0),seed:u(0)})
 // Edge smoothing along the contrast, FXAA style. Flat areas leave early.
 const smooth=pass(`uniform sampler2D image;uniform vec2 px,part;
 vec3 S(vec2 o){return texture2D(image,clamp(st*part+o*px,px*.5,part-px*.5)).rgb;}
 float L(vec3 c){return dot(c,vec3(.3,.59,.11));}
 void main(){
  vec3 m=S(vec2(0.));float a=L(S(vec2(-1,-1))),b=L(S(vec2(1,-1))),c=L(S(vec2(-1,1))),d=L(S(vec2(1,1))),l=L(m);
  float low=min(l,min(min(a,b),min(c,d))),high=max(l,max(max(a,b),max(c,d)));
  if(high-low>max(.035,high*.09)){
   vec2 way=vec2(c+d-a-b,a+c-b-d);
   way=clamp(way/(min(abs(way.x),abs(way.y))+max((a+b+c+d)*.03,.008)),-6.,6.);
   vec3 near=.5*(S(way*-.1667)+S(way*.1667)),wide=near*.5+.25*(S(way*-.5)+S(way*.5));
   float w=L(wide);m=w<low||w>high?near:wide;
  }
  gl_FragColor=vec4(m,1.);
 }`,{image:u(),px:px(),part:px()})
 const copy=pass('uniform sampler2D image;uniform vec2 px,part;void main(){gl_FragColor=vec4(texture2D(image,min(st*part,part-px)).rgb,1.);}',{image:u(),px:px(),part:px()})
 let main,levels=[],half=[],key='',small=null,past=null
 // Keep the finished frame at half size for the reflections on wet roads in the next one.
 function remember(scene,from,k,type){
  if(!(scene.userData.rain>.005)){scene.userData.past=null;return}
  const w=from.width>>1,h=from.height>>1
  if(!past||past.width!==w||past.height!==h||past.texture.type!==type){past?.dispose();past=target(w,h,type)}
  set(copy,from);copy.uniforms.part.value.set(k,k);run(copy,past);scene.userData.past=past.texture
 }
 function light(scene,cam,k){
  renderer.getDrawingBufferSize(size)
  if(!small||small.width!==size.x||small.height!==size.y){
   small?.dispose();small=new T.WebGLRenderTarget(size.x,size.y,{generateMipmaps:false,colorSpace:T.SRGBColorSpace})
   // Treated like the screen: shaders write display colours, so the look stays the same.
   small.isXRRenderTarget=true;small.scissorTest=true
  }
  const w=Math.max(2,Math.round(size.x*k)),h=Math.max(2,Math.round(size.y*k))
  small.viewport.set(0,0,w,h);small.scissor.set(0,0,w,h)
  scene.userData.target=small;renderer.setRenderTarget(small);renderer.render(scene,cam)
  const shadows=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false
  remember(scene,small,w/size.x,T.UnsignedByteType)
  set(smooth,small);smooth.uniforms.part.value.set(w/size.x,h/size.y);run(smooth,null)
  renderer.shadowMap.autoUpdate=shadows
 }
 function target(w,h,type=T.HalfFloatType){
  return new T.WebGLRenderTarget(Math.max(1,w|0),Math.max(1,h|0),{type,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 }
 function build(ultra){
  const id=[size.x,size.y,ultra].join()
  if(id===key)return
  key=id
  for(const t of [main,...levels,...half])if(t){t.depthTexture?.dispose();t.dispose()}
  main=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType,samples:4,generateMipmaps:false})
  if(ultra)main.depthTexture=new T.DepthTexture(size.x,size.y,T.UnsignedIntType)
  levels=[];for(let i=1,n=ultra?6:5;i<=n;i++)levels.push(target(size.x/2**i,size.y/2**i),target(size.x/2**i,size.y/2**i))
  half=ultra?[target(size.x/2,size.y/2),target(size.x/2,size.y/2)]:[]
 }
 function run(material,to){
  quad.material=material;renderer.setRenderTarget(to);renderer.render(quad,flat)
 }
 const set=(m,from)=>{m.uniforms.image.value=from.texture;m.uniforms.px.value.set(1/from.width,1/from.height)}
 return (scene,cam,night=0)=>{
  const tier=scene.userData.tier
  if(!scene.userData.film){
   scene.userData.past=scene.userData.target=null
   if(scene.userData.slim)light(scene,cam,scene.userData.part||1);else renderer.render(scene,cam)
   return
  }
  renderer.getDrawingBufferSize(size);build(tier==='ultra')
  scene.userData.target=main;renderer.setRenderTarget(main);renderer.render(scene,cam)
  const shadows=renderer.shadowMap.autoUpdate,clear=renderer.autoClear;renderer.shadowMap.autoUpdate=false;renderer.autoClear=false
  if(tier==='ultra'){
   const s=shade.uniforms;s.depth.value=main.depthTexture;s.unproject.value=cam.projectionMatrixInverse;s.project.value=cam.projectionMatrix;s.px.value.set(1/size.x,1/size.y)
   run(shade,half[0]);set(soften,half[0]);run(soften,half[1]);grade.uniforms.contact.value=half[1].texture
  }
  remember(scene,main,1,T.HalfFloatType)
  set(bright,main);run(bright,levels[0])
  const n=levels.length/2
  for(let i=1;i<n;i++){set(down,levels[i*2-2]);run(down,levels[i*2])}
  let last=levels[n*2-2]
  for(let i=n-2;i>=0;i--){set(up,last);up.uniforms.base.value=levels[i*2].texture;run(up,levels[i*2+1]);last=levels[i*2+1]}
  const g=grade.uniforms
  g.image.value=main.texture;g.glow.value=last.texture;g.occlusion.value=tier==='ultra'?1:0;g.night.value=night;g.strength.value=.13+.12*night;g.seed.value=performance.now()%97
  run(grade,null)
  renderer.shadowMap.autoUpdate=shadows;renderer.autoClear=clear
 }
}
