import * as T from 'three'
// Jointed people drawn together. Each one has a stride, a wave, a seat pose and its own clothes.
const {sin,cos,PI}=Math
// zones: which colour a part takes. joints: what it hangs from.
const SHIRT=0,SKIN=1,LEGS=2,HAIR=3,SHOE=4,DARK=5
const BODY=0,HEAD=1,ARM=2,FORE=3,THIGH=4,SHIN=5,KURTA=6,LONG=7,CAP=8,BROLLY=9,BAG=10,SHORT=11
function shape(sides){
 const pos=[],index=[],mark=[]
 // Rings from bottom to top: [height, half width, half depth, x, z].
 function loft(zone,joint,side,rings,n=sides){
  const base=pos.length/3
  const row=([y,w,d,x=0,z=0])=>{for(let i=0;i<n;i++){const a=2*PI*i/n;pos.push(x+w*sin(a),y,z+d*cos(a));mark.push(joint,zone,side)}}
  rings.forEach(row)
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const a=base+j*n+i,b=base+j*n+(i+1)%n;index.push(a,b,b+n,a,b+n,a+n)}
  for(const [j,flip] of [[0,true],[rings.length-1,false]]){
   const [y,,,x=0,z=0]=rings[j],c=pos.length/3;pos.push(x,y,z);mark.push(joint,zone,side)
   for(let i=0;i<n;i++){const a=base+j*n+i,b=base+j*n+(i+1)%n;flip?index.push(b,a,c):index.push(a,b,c)}
  }
 }
 const fine=sides>8
 loft(SHIRT,BODY,0,[[.9,.15,.105],[1,.15,.108],[1.1,.145,.1],[1.24,.172,.117],[1.36,.195,.115],[1.43,.17,.092],[1.47,.085,.068]])
 loft(LEGS,BODY,0,[[.83,.115,.095],[.89,.155,.112],[.97,.152,.11]])
 loft(SKIN,BODY,0,[[1.43,.056,.056],[1.55,.05,.054,0,.008]],fine?8:5)
 // Head with chin, cheeks and brow, a nose, ears and eyes.
 loft(SKIN,HEAD,0,[[1.5,.03,.034,0,.045],[1.525,.058,.07,0,.024],[1.565,.075,.092,0,.012],[1.62,.082,.1,0,.006],[1.67,.082,.102],[1.72,.07,.09,0,-.004],[1.755,.035,.048,0,-.006]])
 if(fine){
  loft(SKIN,HEAD,0,[[1.585,.014,.012,0,.106],[1.6,.017,.02,0,.108],[1.64,.008,.01,0,.103]],5)
  for(const s of [-1,1]){loft(SKIN,HEAD,0,[[1.585,.008,.014,s*.084,-.002],[1.615,.013,.022,s*.088,-.004],[1.645,.008,.016,s*.086,-.006]],5);loft(DARK,HEAD,0,[[1.63,.006,.004,s*.032,.1],[1.638,.011,.007,s*.032,.1],[1.646,.006,.004,s*.032,.099]],5);loft(HAIR,HEAD,0,[[1.656,.02,.007,s*.033,.1],[1.664,.018,.007,s*.034,.098]],5)}
 }
 loft(HAIR,SHORT,0,[[1.6,.066,.03,0,-.075],[1.65,.088,.068,0,-.045],[1.69,.092,.09,0,-.022],[1.735,.084,.098,0,-.008],[1.775,.05,.062,0,-.008]])
 loft(HAIR,LONG,0,[[1.36,.075,.026,0,-.1],[1.46,.095,.042,0,-.085],[1.57,.098,.06,0,-.06],[1.65,.096,.074,0,-.045],[1.7,.094,.094,0,-.018],[1.745,.082,.098,0,-.008],[1.782,.045,.058,0,-.01]])
 loft(SHIRT,CAP,0,[[1.685,.092,.112,0,-.002],[1.73,.088,.104,0,-.006],[1.775,.055,.066,0,-.008],[1.785,.01,.012,0,-.008]])
 loft(SHIRT,CAP,0,[[1.684,.07,.075,0,.1],[1.697,.066,.07,0,.098]],fine?8:5)
 for(const s of [-1,1]){
  loft(SHIRT,ARM,s,[[1.13,.04,.043,s*.225],[1.24,.047,.05,s*.218],[1.36,.055,.056,s*.205],[1.42,.04,.044,s*.192]],fine?8:5)
  loft(SHIRT,FORE,s,[[1.06,.036,.039,s*.23],[1.14,.041,.044,s*.226]],fine?8:5)
  loft(SKIN,FORE,s,[[.78,.012,.02,s*.238,.006],[.82,.026,.04,s*.24,.004],[.87,.024,.036,s*.24],[.9,.024,.026,s*.238],[1.08,.034,.036,s*.23]],fine?8:5)
  loft(LEGS,THIGH,s,[[.47,.058,.064,s*.098],[.62,.068,.075,s*.097],[.8,.082,.09,s*.09],[.92,.08,.092,s*.08]],fine?8:5)
  loft(LEGS,SHIN,s,[[.09,.052,.057,s*.1,-.006],[.3,.056,.064,s*.1,-.01],[.44,.057,.063,s*.099],[.5,.05,.055,s*.098]],fine?8:5)
  loft(SHOE,SHIN,s,[[.012,.05,.125,s*.102,.042],[.05,.054,.13,s*.102,.042],[.085,.047,.1,s*.101,.022],[.13,.04,.05,s*.1,-.01]],fine?8:5)
 }
 // A long kurta or dress, a backpack, and an umbrella for the rain.
 loft(SHIRT,KURTA,0,[[.46,.215,.18],[.7,.185,.148],[.93,.158,.114],[1.02,.151,.109]])
 loft(LEGS,BAG,0,[[1.03,.11,.05,0,-.15],[1.08,.13,.075,0,-.165],[1.3,.125,.072,0,-.165],[1.4,.08,.035,0,-.135]])
 loft(DARK,BROLLY,0,[[1.1,.011,.011,.2,.2],[2.12,.011,.011,.2,.2]],5)
 loft(SHIRT,BROLLY,0,[[1.94,.62,.62,.12,.1],[2.05,.44,.44,.12,.1],[2.14,.05,.05,.12,.1]],fine?10:6)
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();g.setAttribute('mark',new T.Float32BufferAttribute(mark,3))
 return g
}
const joints=`
attribute vec3 mark;attribute vec4 pose,outfit;attribute vec3 cShirt,cSkin,cLegs,cHair;
void bend(inout vec3 p,inout vec3 n,vec3 at,float a){float c=cos(a),s=sin(a);p-=at;p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c)+at;n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c);}
void lean(inout vec3 p,inout vec3 n,vec3 at,float a){float c=cos(a),s=sin(a);p-=at;p=vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z)+at;n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);}
void figure(inout vec3 p,inout vec3 n){
 float j=mark.x,side=mark.z,walk=pose.y,wave=pose.z,sit=pose.w,t=pose.x+(side>0.?0.:3.14159);
 bool gone=j==6.&&outfit.x<.5||j==7.&&outfit.y!=1.||j==8.&&outfit.y!=2.||j==11.&&outfit.y==1.||j==9.&&outfit.z<.5||j==10.&&outfit.w<.5;
 if(gone){p=vec3(0.,1.,0.);return;}
 if(j==5.)bend(p,n,vec3(0.,.485,0.),walk*(.16+.8*max(0.,cos(t)))+1.45*sit);
 if(j==4.||j==5.)bend(p,n,vec3(0.,.89,0.),walk*(.5*sin(t)-.1)-1.5*sit);
 if(j==6.){float low=clamp((1.02-p.y)/.56,0.,1.);p.z+=low*(walk*.05*sin(pose.x*2.)+sit*.42);p.y+=low*sit*.36;}
 if(j==3.){float a=-.18-walk*.4-.9*sit;if(side>0.&&outfit.z>.5)a=-1.9;bend(p,n,vec3(0.,1.13,0.),a);if(side>0.&&wave>0.)lean(p,n,vec3(.225,1.13,0.),wave*(.25+.5*sin(pose.x*1.6)));}
 if(j==2.||j==3.){
  bend(p,n,vec3(0.,1.4,0.),walk*-.42*sin(t)*(side>0.&&outfit.z>.5?0.:1.)*(1.-(side>0.?wave:0.))-.5*sit);
  lean(p,n,vec3(side*.2,1.4,0.),side*(.07+(side>0.?wave*2.45:0.)));
 }
 if(j==1.||j==7.||j==8.||j==11.)bend(p,n,vec3(0.,1.48,0.),.28*sit);
 // Weight shifts with every step.
 float up=walk*.024*abs(cos(pose.x));p.y+=up;
}
`
function dress(material,tint){
 material.onBeforeCompile=s=>{
  s.vertexShader=joints+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position;{vec3 unused=normal;figure(transformed,unused);}')
  if(tint)s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=normal;{vec3 unused=position;figure(unused,objectNormal);}')
   .replace('#include <color_vertex>',`float zone=mark.y;vColor=vec4(zone<.5?cShirt:zone<1.5?cSkin:zone<2.5?cLegs:zone<3.5?cHair:zone<4.5?vec3(.035,.03,.028):vec3(.012,.01,.01),1.);`)
 }
 material.customProgramCacheKey=()=>'people'+tint
 return material
}
let fine,plain
export function figures(scene,most){
 fine||=shape(12);plain||=shape(6)
 const own=[fine,plain].map(g=>{const c=new T.InstancedBufferGeometry();c.setIndex(g.index);for(const k of ['position','normal','mark'])c.setAttribute(k,g.attributes[k]);return c})
 const make=n=>new T.InstancedBufferAttribute(new Float32Array(most*n),n).setUsage(T.DynamicDrawUsage)
 const data={pose:make(4),outfit:make(4),cShirt:make(3),cSkin:make(3),cLegs:make(3),cHair:make(3)}
 for(const g of own)for(const [k,a] of Object.entries(data))g.setAttribute(k,a)
 const mesh=new T.InstancedMesh(own[0],dress(new T.MeshLambertMaterial({vertexColors:true}),true),most)
 // The colours come from the instances; this only switches vertex colours on.
 for(const g of own)g.setAttribute('color',g.attributes.normal)
 mesh.customDepthMaterial=dress(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),false)
 mesh.frustumCulled=false;mesh.castShadow=true;mesh.count=0;mesh.visible=false;scene.add(mesh)
 const obj=new T.Object3D(),tint=new T.Color();let n=0
 return {mesh,
  begin(){n=0;const {slim,eco}=scene.userData;mesh.geometry=own[+!!(slim||eco)]},
  add({x,y,z,a,size=1,tilt=0,phase=0,walk=0,wave=0,sit=0,look}){
   if(n>=most)return
   obj.position.set(x,y,z);obj.rotation.set(tilt,a,0,'YXZ');obj.scale.setScalar(size);obj.updateMatrix();mesh.setMatrixAt(n,obj.matrix)
   data.pose.setXYZW(n,phase,walk,wave,sit);data.outfit.setXYZW(n,look.kurta?1:0,look.hair,look.brolly?1:0,look.bag?1:0)
   for(const [k,c] of [['cShirt',look.shirt],['cSkin',look.skin],['cLegs',look.legs],['cHair',look.dark]]){tint.setHex(c);data[k].setXYZ(n,tint.r,tint.g,tint.b)}
   n++
  },
  end(){mesh.count=n;mesh.visible=n>0;if(n){mesh.instanceMatrix.needsUpdate=true;for(const a of Object.values(data))a.needsUpdate=true}},
  drop(){scene.remove(mesh);mesh.dispose()}
 }
}
// Clothes and hair chosen from one number, so a person always looks the same.
export function outfit(seed,shirt,skin){
 const r=k=>{const v=sin(seed*(12.9+k*3.7)+k*78.2)*43758.5;return v-Math.floor(v)}
 const pick=(k,list)=>list[Math.floor(r(k)*list.length)]
 const kurta=r(1)<.34
 return {shirt:shirt??pick(2,[0xe0452c,0x168599,0xe5a51d,0x775bc5,0x1d4f63,0xbd3961,0xe1dabc,0x3f7d4a]),skin:skin??pick(3,[0xbb7853,0x85462d,0xe6a878,0x9c5e3a]),
  legs:pick(4,kurta?[0xe9e2d2,0x35313c,0x7a2f3d,0x2d4a63]:[0x24354a,0x2b3647,0x5b5142,0x1f2126,0x6b7480]),dark:pick(5,[0x120d0b,0x1d1411,0x2c1a10,0x4b4642]),
  kurta,hair:kurta&&r(6)<.75?1:r(6)<.22?1:r(7)<.24?2:0,bag:r(8)<.22,size:.93+r(9)*.13}
}
