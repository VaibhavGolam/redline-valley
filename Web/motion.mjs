import * as T from 'three'

// Radial exposure with a short raw-frame echo. Never feed blurred pixels back
// into the next exposure, or trails will linger on camera cuts and slow devices.
export function speedPass(renderer){
 const size=new T.Vector2(),camera=new T.Camera()
 const u={image:{value:null},previous:{value:null},echo:{value:0},strength:{value:0},focus:{value:new T.Vector2()},cockpit:{value:0},part:{value:new T.Vector2(1,1)}}
 const material=new T.ShaderMaterial({
  uniforms:u,depthTest:false,depthWrite:false,
  vertexShader:`varying vec2 st;
  void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader:`varying vec2 st;
  uniform sampler2D image,previous;
  uniform vec2 focus,part;
  uniform float strength,cockpit,echo;
  void main(){
   vec2 ray=st-focus;
   float side=abs(st.x-.5)*2.;
   float speedZone=smoothstep(.12,.86,length(ray*vec2(1.95,1.46)));
   if(cockpit>.5){
    float windshield=smoothstep(.457,.58,st.y)*(1.-smoothstep(.78,.96,st.y));
    float wing=smoothstep(.81,.98,side)*smoothstep(.31,.53,st.y);
    float mirror=smoothstep(.738,.78,st.y)*(1.-smoothstep(.41,.45,st.x))*smoothstep(.16,.2,st.x);
    speedZone*=max(windshield,wing)*(1.-mirror);
   }else{
    // Protect the car silhouette while letting the road streak underneath it.
    speedZone*=smoothstep(.105,.205,abs(st.x-.5)+max(0.,.27-st.y)*.9+max(0.,st.y-.57));
   }
   float k=speedZone*strength;
   if(k<.002)discard;
   vec2 trail=ray*k*.235;
   #ifdef LITE
   // Straight from the small picture: fewer samples and no echo.
   vec3 soft=vec3(0.);float n=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   for(int i=0;i<6;i++)soft+=texture2D(image,(st-trail*(float(i)+n)/6.)*part).rgb;
   gl_FragColor=vec4(soft/6.,smoothstep(0.,.3,k));
   #else
   vec3 sum=vec3(0.);
   float total=0.;
   float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   for(int i=0;i<15;i++){
    float t=(float(i)+jitter)/15.;
    vec3 c=texture2D(image,st-trail*t).rgb;
    float weight=(1.-.68*t)*(1.+dot(c*c,vec3(.28,.72,.15)));
    sum+=c*weight;total+=weight;
   }
   vec3 sharp=texture2D(image,st).rgb;
   vec3 exposed=mix(sharp,sum/total,smoothstep(0.,.34,k)*.94);
   vec3 ghost=texture2D(previous,st-trail*.49).rgb;
   gl_FragColor=vec4(mix(exposed,ghost,echo*k),1.);
   #endif
  }`
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
 quad.frustumCulled=false
 let last=0,lastCamera
 let plain
 const aim=(view,yaw)=>u.focus.value.set(.5+T.MathUtils.clamp(yaw*.08,-.12,.12),.5+T.MathUtils.clamp(view.matrixWorld.elements[9]*.72,-.19,.19))
 function draw(){const clear=renderer.autoClear;renderer.autoClear=false;renderer.render(quad,camera);renderer.autoClear=clear}
 return (amount,inside,view,yaw,small)=>{
  if(amount<.025){last=0;return}
  renderer.getDrawingBufferSize(size)
  const now=performance.now()
  if(small){
   if(!plain){plain=material.clone();plain.defines={LITE:''};plain.transparent=true;for(const k of ['strength','focus','cockpit'])plain.uniforms[k]=u[k]}
   plain.uniforms.image.value=small.texture;plain.uniforms.part.value.set(small.viewport.z/small.width,small.viewport.w/small.height)
   u.strength.value=amount;u.cockpit.value=inside?1:0;aim(view,yaw);last=0
   quad.material=plain;draw();quad.material=material;return
  }
  if(u.image.value?.image.width!==size.x||u.image.value.image.height!==size.y){
   for(const entry of [u.image,u.previous]){
    entry.value?.dispose()
    entry.value=new T.FramebufferTexture(size.x,size.y)
    entry.value.minFilter=entry.value.magFilter=T.LinearFilter
   }
   last=0
  }
  u.echo.value=last&&lastCamera===inside?.24*T.MathUtils.clamp((94-now+last)/66,0,1):0
  lastCamera=inside;last=now
  const current=u.previous.value
  u.previous.value=u.image.value;u.image.value=current
  u.strength.value=amount
  u.cockpit.value=inside?1:0
  aim(view,yaw)
  renderer.copyFramebufferToTexture(current)
  if(!u.echo.value)renderer.copyFramebufferToTexture(u.previous.value)
  draw()
 }
}
