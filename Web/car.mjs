import {sahyadri,console13,steering13} from './sahyadri.mjs'
import {classic,roadWheel,optic} from './classic.mjs'
import {names} from './radio.mjs'
import {skynix} from './skynix.mjs'
import {forge} from './forge.mjs'
import {fleet,liftOf} from './fleet.mjs'
import {hingeBonnet} from './bonnet.mjs'
import {accessories} from './accessories.mjs'
import {combine} from './workshop.mjs'
import {fitCabin} from './cabin.mjs'
import {occupant} from './occupant.mjs'
import {windscreen} from './windscreen.mjs'
import {mirrors} from './mirrors.mjs'
import {driver} from './driver.mjs'
import {label} from './drive.mjs'
import {lighter} from './lod.mjs'
import {panels} from './impact.mjs'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {surface,curve,coachwork,finishes,axles} from './sculpt.mjs'
import {canvas,texture} from './world.mjs'
const tau=2*Math.PI
export function vehicle(scene,style='sedan',local=true){
 const skyCar=style==='skynix',retro=style==='e30',suv=style==='suv',hatch=style==='hatch',made=fleet[style]
 const root=new T.Group(),outside=new T.Group(),cab=new T.Group(),shell=new T.Group()
 root.userData.reflectiveCar=true
 scene.add(root);root.add(shell);shell.add(outside,cab)
 const dark=suv?0x17181c:hatch?0x191a22:0x282329,cream=0xffefcf,black=0x10151a,silver=0xaeb5b3,red=0xc23c22
 function mesh(parent,g,color,x,y,z){
  const m=new T.Mesh(g,color.isMaterial?color:new T.MeshStandardMaterial({color,side:T.DoubleSide}))
  parent.add(m);m.position.set(x,y,z);m.castShadow=parent!==cab;m.receiveShadow=true;return m
 }
 const box=(p,c,x,y,z,w,h,d)=>mesh(p,new RoundedBoxGeometry(w,h,d,3,Math.min(.055,w*.46,h*.46,d*.46)),c,x,y,z)
 function panel(p,ctx,x,y,z,w,h){
  let m=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture(ctx)}),x,y,z);m.rotation.y=Math.PI;m.castShadow=false;return m
 }
 const materials=finishes(scene.userData.skylight),{paint,trim,chrome,glass}=materials
 let skin
 if(!suv&&!retro&&!skyCar&&!made){
 if(hatch)paint.color.set(0xe99922)
 skin=coachwork((g,c)=>mesh(outside,g,c,0,0,0),materials,false,style)

 if(hatch){
  const top=1.58
  outside.userData.factoryWing=box(outside,trim,0,top,-1.73,1.406,.049,.253);outside.userData.factoryWing.name='roofWing'
  outside.userData.stopLight=box(outside,0xbd1b14,0,top-.031,-1.826,.61,.036,.04);outside.userData.stopLight.name='lipLamp'
  for(const side of [-1,1]){
   mesh(outside,curve([[side*.863,1.05,-.82],[side*.81,1.266,-.82],[side*.743,top-.07,-.82]],.026),trim,0,0,0)
   box(outside,chrome,side*.941,.824,-.817,.029,.022,.139)
  }
 }
 }
 const shade=canvas(128,256)
 const gradient=shade.createRadialGradient(64,64,10,64,64,64)
 gradient.addColorStop(0,"#150e0cda");gradient.addColorStop(.72,"#150e0c99");gradient.addColorStop(1,"#150e0c00")
 shade.scale(1,2);shade.fillStyle=gradient;shade.fillRect(0,0,128,128)
 const blob=mesh(outside,new T.PlaneGeometry(3.14,5.65),new T.MeshBasicMaterial({map:texture(shade),transparent:true,depthWrite:false}),0,.029,.24)
 blob.rotation.x=-Math.PI/2;blob.castShadow=false
 const rear=mirrors(root,scene)
 // Two elongated pools of scattered light on the wet tarmac.
 const trail=canvas(128,256)
 let seed=148
 for(let row=0;row<256;row++){
  seed=seed*16807%2147483647
  const n=seed/2147483647,t=row/256,w=12+27*t+15*n
  const grad=trail.createLinearGradient(64-w,0,64+w,0)
  for(const [s,c] of [[0,'#ff261000'],[.37,'#ff251357'],[.5,'#ff4022ff'],[.63,'#ff251357'],[1,'#ff261000']])grad.addColorStop(s,c)
  trail.globalAlpha=(.18+n*.82)*Math.min(1,t*8)*(1-t)**1.8
  trail.fillStyle=grad;trail.fillRect(0,row,128,1)
 }
 const spill=new T.MeshBasicMaterial({map:texture(trail),side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2})
 const reflections=new T.Group();root.add(reflections)
 for(const i of [-1,1]){
  const strip=mesh(reflections,new T.PlaneGeometry(1.65,3.05),spill,i*(suv?.77:.58),.038,hatch?-3:-3.35)
  strip.castShadow=strip.receiveShadow=false;strip.rotation.x=Math.PI/2;strip.renderOrder=4
 }
 const glow=canvas(96,96),falloff=glow.createRadialGradient(48,48,0,48,48,48)
 for(const [x,a] of [[0,1],[.18,.64],[.4,.19],[1,0]])falloff.addColorStop(x,'rgba(255,255,255,'+a+')')
 glow.fillStyle=falloff;glow.fillRect(0,0,96,96)
 const haloMap=texture(glow)
 const haze=color=>new T.SpriteMaterial({map:haloMap,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 const amber=haze(0xffb760),ruby=haze(0xff2612)
 function flare(group,material,x,z,size){
  const lens=new T.Sprite(material)
  lens.position.set(x,0,z);lens.scale.set(size,size,1);group.add(lens)
 }
 const bulbs=new T.MeshStandardMaterial({color:0xfff5cc,emissive:0xffeac1})
 const tyres=[],lights=new T.MeshStandardMaterial({color:0xe12412,emissive:0xff1600})
 const oval=(parent,c,x,y,z,w,h,d)=>{
  const obj=mesh(parent,new T.SphereGeometry(1,32,20),c,x,y,z)
  obj.scale.set(w,h,d);return obj
 }
 const ring=(p,c,x,y,z,r,t)=>mesh(p,new T.TorusGeometry(r,t,12,48),c,x,y,z)
 if(suv){
  cab.position.y=.192
  sahyadri({root,shell,outside,mesh,oval,box,ring,panel,materials,tyres,lights,bulbs,rear})
 }else if(made){
  cab.position.y=liftOf(style)
  forge(style,{root,shell,outside,mesh,oval,box,ring,panel,materials,tyres,lights,bulbs,rear})
 }else{
 if(skyCar)skynix({outside,mesh,oval,box,ring,panel,materials,bulbs,lights})
 else if(retro)classic({outside,mesh,box,ring,panel,materials,bulbs,lights})
 else{
  box(outside,trim,0,.693,-2.114,.574,.177,.054)
  ring(outside,chrome,0,.865,-2.101,.043,.009)
  box(outside,chrome,0,.869,-2.114,.062,.01,.01)
 }
 const lamp=retro||skyCar?null:optic(bulbs)
 for(let i=-1;i<=1;i+=2){
  if(!retro&&!skyCar){
  if(hatch){
   const lampPath=(a,b,y,dz)=>Array.from({length:14},(_,n)=>{
    const x=a+(b-a)*n/13
    return [x*i,y+.062*(x/.82)**4,-2.114+2.08*(1-(1-(x/.95)**3.92)**.255)+dz]
   })
   const start=.363,end=.735
   mesh(outside,curve(lampPath(start,end,.789,0),.078),trim,0,0,0)
   mesh(outside,curve(lampPath(start,end,.805,-.074),.028),lights,0,0,0)
   mesh(outside,curve(lampPath(.45,end,.761,-.07),.012),0xffcc8a,0,0,0)
   }else{
   // Swept tail clusters follow the actual boot surface around the rear quarters.
   for(const [mat,v,h,d,w] of [[trim,.366,.053,1.006,.257],[ruby,.366,.049,1.009,.25],[lights,.389,.009,1.012,.225],[chrome,.354,.012,1.014,.197],[lights,.331,.006,1.016,.193]]){
    mesh(outside,surface(32,10,(a,b)=>{
     const x=a*2-1,y=b*2-1
     const [px,py,pz]=skin(i*(.106+w*.29*x*(1-.1*y**6)),v+h*y*(1-.28*x**4)+.015*x)
     return [px*d,py,pz*d]
    }),mat,0,0,0).material.side=T.DoubleSide
   }
   box(outside,chrome,i*.213,.817,-2.119,.429,.028,.023)
  }
  box(outside,red,i*.651,.464,-2.025,.13,.028,.04).rotation.y=-i*.54
  }
  mesh(shell,curve([[i*.8,1.0,.74],[i*.866,1.003,.679],[i*.946,1.047,.65]],.023),trim,0,0,0)
  // Tapered oval mirror with rubber surround and recessed reflective lens.
  const mirror=new T.Group();mirror.name='wingMirror';shell.add(mirror)
  mirror.position.set(i*.986,1.061,.646);mirror.rotation.y=i*.21
  oval(mirror,paint,0,0,.023,.147,.079,.091)
  oval(mirror,trim,0,0,-.016,.141,.073,.062)
  const surround=mesh(mirror,new T.CylinderGeometry(1,1,1,48),trim,0,0,-.054)
  surround.rotation.x=Math.PI/2;surround.scale.set(.136,.048,.07)
  rear.lens(mirror,i,.248,.121,-.079)
  if(!retro&&!skyCar){
  // Conform every layer of the projector and bezel to the curved bumper.
  function wrap(fn,material){
   const plane=new T.PlaneGeometry(1,1,40,18),pos=plane.attributes.position,uv=plane.attributes.uv
   for(let k=0;k<pos.count;k++){
    let [x,v,d]=fn(2*uv.getX(k)-1,2*uv.getY(k)-1)
    if(!hatch && v>.3){v=.352+(v-.35)*(.98-.37*(x-.55))+.082*(x-.55);x=.56+1.09*(x-.55)}
    const [w,y]=skin(.25,v),z=skin(.5,v)[2],rear=skin(0,v)[2]
    pos.setXYZ(k,i*x,y,z+d-.5*(z-rear)*(1-(1-(x/w)**(2/.51))**.255))
   }
   if(i<0){const ix=plane.index.array;for(let j=0;j<ix.length;j+=3)[ix[j],ix[j+1]]=[ix[j+1],ix[j]]}
   plane.computeVertexNormals()
   mesh(outside,plane,material,0,0,0)
  }
  for(const [m,d,w] of [[chrome,.004,.229],[trim,.007,.224]]){
   wrap((x,h)=>[.55+w*x*(1-.14*h**6),.351+(hatch?.013:.005)*x+(w*.206)*h*(1-.24*x**6),d],m)
  }
  for(const center of [.464,.635]){
   for(const [r,d,m] of [[.076,.01,chrome],[.071,.013,lamp]])wrap((x,y)=>{
    const h=x*Math.sqrt(1-y*y*.5),v=y*Math.sqrt(1-x*x*.5)
    return [center+h*r*(center>.6?.77:.98),.349+(center>.6?1:-1)*(hatch?.006:.002)+v*r*.416,d]
   },m)
  }
  wrap((x,h)=>[.54+x*.132,.312+h*.0024,.016],bulbs)
  if(!hatch){
   for(const [mat,d,w,h] of [[chrome,.006,.366,.065],[trim,.011,.345,.059]]){
    wrap((x,y)=>[(x+1)*.5*w*(1+.21*y-.1*y**6),.231+y*h,d],mat)
   }
   for(const v of [.196,.219,.242,.265])wrap((x,y)=>[(x+1)*(.153+.49*(v-.23)),v+y*.0028,.017],chrome)
   mesh(outside,curve([[i*.008,.752,2.043],[i*.209,.755,2.042],[i*.345,.769,2.031]],.019),chrome,0,0,0)
   oval(outside,trim,i*.654,.454,1.968,.121,.088,.055).rotation.y=i*.5
   oval(outside,chrome,i*.654,.454,2.009,.048,.044,.026)
  }
  if(hatch)box(outside,chrome,i*.943,.81,.323,.018,.027,.17)
  else{
   for(const z of [-.592,.21]){
    oval(outside,trim,i*.947,.813,z,.008,.021,.084)
    oval(outside,chrome,i*.954,.819,z,.012,.012,.078)
   }
   mesh(outside,curve([[i*.054,.335,2.065],[i*.41,.339,2.042],[i*.685,.348,1.91],[i*.819,.36,1.731]],.009),chrome,0,0,0)
  }
  box(outside,trim,i*.924,.31,0,.03,.072,1.805)
  }
  for(let z of axles){
   box(outside,black,i*.49,.449,z,.075,.58,.835)
   let wheel=new T.Group();root.add(wheel);wheel.position.set(i*.801,.337,z)
   tyres.push(wheel)
   roadWheel(wheel,i,mesh,chrome,trim,retro,hatch,skyCar)
  }
 }
 if(hatch){
 box(outside,trim,0,.504,2.069,.975,.168,.094)
 ring(outside,chrome,0,.737,2.048,.041,.008)
 for(let j=-2;j<=2;j++)box(outside,black,0,.5+j*.031,2.12,.82,.013,.012)
 }
 }
 // Right hand drive cabin
 const cabin=(g,c)=>mesh(cab,g,c,0,0,0)
 // Parcel shelf, side rails and rear glass surround for cockpit free look.
 box(cab,dark,0,.783,-1.31,1.71,.366,.668)
 box(cab,dark,0,1.563,-.555,1.59,.128,1.66)
 for(const i of [-1,1]){
  box(cab,dark,i*.833,.582,-.876,.11,.739,1.14)
  cabin(curve([[i*.81,.9,-1.45],[i*.758,1.2,-1.16],[i*.652,1.51,-.81]],.086),dark)
  cabin(curve([[i*.826,.92,-.535],[i*.773,1.25,-.531],[i*.71,1.52,-.522]],.043),dark)
  cabin(curve([[i*.809,.932,-1.44],[i*.826,.926,-.878],[i*.838,.92,-.268]],.034),trim)
 }
 // Upholstered sport seats. Keep the driver's head restraint below the
 // rearward sightline, since the camera is at the driver's eye.
 const fabric=color=>new T.MeshStandardMaterial({color,roughness:.72,side:T.DoubleSide})
 const leather=fabric(suv?0xe5cdaa:hatch||made?0x212739:skyCar?0x161a23:0x47332b)
 const cover=fabric(suv?0xf3e5c9:made?new T.Color(made.colour).lerp(new T.Color(0x3a3f4a),.45).getHex():hatch?0xbe7128:skyCar?0x2b3a56:0xa4633d)
 const stitch=fabric(0xe9b677),seats=[],pleats=[]
 box(cab,black,0,.245,-.29,1.735,.111,2.37)
 box(cab,dark,0,.468,-.018,.225,.34,.965)
 box(cab,leather,0,.641,-.194,.211,.08,.434)
 const centre=new T.Group();cab.add(centre);centre.position.set(-.05,1.473,.547);centre.rotation.y=.21
 box(centre,trim,0,.065,0,.021,.102,.028)
 box(centre,black,0,0,0,.322,.093,.043)
 rear.lens(centre,0,.299,.074,-.023)
 for(const i of [-1,1]){
  const seat=new T.Group();cab.add(seat);seats.push(seat)
  seat.position.set(i*.407,.485,-.538);seat.rotation.x=-.142
  box(seat,leather,0,.291,0,.537,.647,.167)
  box(seat,cover,0,.303,.084,.359,.559,.074)
  for(let j=0;j<7;j++)pleats.push(box(seat,leather,0,.087+j*.068,.12,.34,.006,.004))
  for(const side of [-1,1]){
   oval(seat,leather,side*.212,.293,.085,.071,.317,.092)
   mesh(seat,curve([[side*.154,.057,.126],[side*.153,.316,.143],[side*.156,.546,.121]],.003),stitch,0,0,0)
   box(seat,chrome,side*.079,.642,0,.017,.137,.017)
  }
  {
   box(seat,leather,0,.759,0,.324,.206,.167)
   box(seat,cover,0,.76,.065,.253,.147,.057)
  }
  box(cab,leather,i*.407,.452,-.235,.55,.145,.568).name='seatBase'
  box(cab,cover,i*.407,.505,-.212,.367,.072,.492).name='seatBase'
  box(cab,leather,i*.772,.693,-.03,.075,.252,.93)
  box(cab,chrome,i*.721,.743,.134,.035,.034,.167)
  box(cab,trim,i*.71,.62,.001,.115,.06,.42)
  box(cab,leather,i*.389,.805,-1.125,.719,.396,.166)
  box(cab,cover,i*.389,.816,-1.039,.477,.297,.05)
  box(cab,leather,i*.446,1.008,-1.147,.315,.127,.163)
 }
 // Sculpted bonnet with raised wings and a recessed centre.
 const bonnet=cabin(surface(80,22,(u,v)=>{
  const x=2*u-1
  return [.89*x*(1-.1*v*v),.902-.111*v*v+.033*Math.exp(-((Math.abs(x)-.78)**2)/.015)-.03*x**8, 1.098+v*(.987-.17*x**4)]
 }),paint)
 for(const i of [-1,1]){
  const pillar=[[i*.845,.91,1.088],[i*.813,1.009,.991],[i*.745,1.28,.704],[i*.667,1.48,.46],[i*.626,1.595,.393]]
  cabin(curve(pillar,.055),suv?leather:0x393e45)
  cabin(curve(pillar.map(([x,y,z])=>[x*.937,y,z-.022]),.014),trim)
  box(cab,suv?leather:dark,i*.843,.587,.19,.124,.723,1.72)
  cabin(curve([[i*.837,.92,-.27],[i*.838,.925,.494],[i*.818,.951,1.066]],.038),trim)
  cabin(curve([[i*.788,.88,-.27],[i*.788,.885,.494],[i*.77,.911,1.066]],.006),chrome)
 }
 // Windshield header and padded dashboard with a gently bowed leading edge.
 cabin(surface(60,12,(u,v)=>{
  const x=2*u-1
  return [.91*x,1.566-.044*x**4+.045*v*v,.432-.053*x*x-.27*x**10-.62*v]
 }),dark)
 cabin(curve(Array.from({length:45},(_,j)=>{let x=j/22-1;return [.897*x,1.566-.044*x**4,.43-.05*x*x-.27*x**10]}),.023),trim)
 const accent=made?new T.Color(made.colour).lerp(new T.Color(0xffffff),.12).getHex():suv?0x202125:hatch?0xff582a:skyCar?0x448fff:0xc19a66
 const contour=new T.CatmullRomCurve3([[.38,.58],[.67,.5],[.831,.49],[.897,.52],[.93,.61],[.935,.82],[.923,1.1]].map(([y,z])=>new T.Vector3(0,y,z)))
 const dashPoint=(x,t)=>{
  let {y,z}=contour.getPoint(t)
  return [.845*x,y-.017*x**4+.012*Math.cos(4*x)+(suv?.047:hatch?-.019:0)*Math.max(x,0),z+(suv?.025:hatch?.156:.086)*x*x]
 }
 if(suv){
  function top(x,t){
   const v=dashPoint(x,t)
   v[1]+=(.049*Math.exp(-(((x+.424)/.29)**6))+.034*Math.exp(-(((x-.14)/.22)**6)))*T.MathUtils.smoothstep(t,.39,.69)
   return v
  }
  cabin(surface(80,22,(u,v)=>top(2*u-1,v*.55)),0xead5b4)
  cabin(surface(80,16,(u,v)=>top(2*u-1,.55+v*.45)),0x1c1c20)
 }else cabin(surface(64,32,(u,v)=>dashPoint(2*u-1,v)),hatch?0x222331:skyCar||made?0x151922:0x463931)
 if(!suv)for(const [t,c,r] of [[.39,chrome,.005],[.425,black,.009],[.61,accent,hatch?.009:.005]]){
  cabin(curve(Array.from({length:61},(_,j)=>dashPoint(j/30-1,t)),r),c)
 }
 // Passenger glovebox, brightwork and spring-mounted mascot.
 const lid=box(cab,leather,.515,.708,.501,.437,.208,.054);lid.rotation.y=hatch?-.18:suv?-.034:-.12
 box(cab,chrome,.51,.756,.465,.105,.013,.018)
 if(!suv)box(cab,accent,.512,.844,.478,.423,.017,.035).rotation.y=lid.rotation.y
 const duck=new T.Group();cab.add(duck);duck.position.set(.035,suv?.986:.946,.724)
 oval(duck,trim,0,0,0,.041,.012,.038)
 const toy=new T.Group();duck.add(toy)
 ring(duck,chrome,0,.019,0,.014,.003).rotation.x=Math.PI/2
 ring(duck,chrome,0,.026,0,.014,.003).rotation.x=Math.PI/2
 oval(toy,0xffb719,0,.046,0,.039,.026,.034)
 oval(toy,0xffce38,0,.077,-.012,.028,.029,.027)
 oval(toy,0xed6618,0,.069,-.042,.02,.007,.014)
 for(const i of [-1,1])oval(toy,black,i*.014,.082,-.035,.004,.005,.004)
 toy.rotation.y=-.42
 let wobble=0,rate=0
 if(!suv)for(const x of [.036,.222,-.682]){
  let z=.485+.115*x*x
  oval(cab,black,x,.81,z,.074,.074,.033)
  ring(cab,hatch?accent:chrome,x,.81,z-.018,.066,.006)
  for(let j=-2;j<=2;j++)box(cab,trim,x,.81+j*.018,z-.035,.108-.009*j*j,.007,.012)
 }
 if(!suv)box(cab,black,.129,.635,.474,.324,.158,.074)
 const radio=canvas(416,124),face=panel(cab,radio,.129,.635,.435,.232,.084)
 let channel=-1
 function station(n){
  if(channel===n)return
  channel=n;radio.fillStyle='#092126';radio.fillRect(0,0,416,124)
  radio.fillStyle='#f4c279';radio.font='bold 36px monospace';radio.fillText(names[n].toUpperCase(),32,54)
  radio.fillStyle='#aacbc1';radio.font='26px monospace';radio.fillText(n?'FM 0'+n+'   •   KONKAN':'SAWANTWADI',32,96)
  face.material.map.needsUpdate=true
 }
 if(!suv)for(let j=0;j<3;j++)ring(cab,chrome,.024+j*.102,.497,.457,.035,.005)
 if(suv){
  console13({cab,mesh,box,ring,panel,chrome,face})
 }else if(hatch){
  box(cab,accent,.13,.718,.443,.328,.016,.039)
  box(cab,accent,.129,.548,.443,.328,.016,.039)
 }
 // Instrument binnacle and twin inset dials.
 oval(cab,dark,-.36,.873,.616,.268,.152,.179)
 box(cab,trim,-.36,.878,.461,.442,.205,.126)
 for(const x of [-.4773,-.2427])ring(cab,chrome,x,.882,.39,.077,.0045)
 const dial=canvas(768,304),gauges=panel(cab,dial,-.36,.882,.391,.395,.158)
 const wheel=new T.Group();cab.add(wheel);wheel.position.set(-.36,.881,.259);wheel.rotation.x=.41;wheel.scale.setScalar(.89)
 const rim=new T.Group();wheel.add(rim)
 mesh(rim,new T.TorusGeometry(.174,.016,12,52),black,0,0,0)
 if(suv)steering13({rim,mesh,box,chrome})
 else{
 mesh(rim,new T.TorusGeometry(.174,.0166,12,8,.102),0xe19f44,0,0,0).rotation.z=1.52
 for(const i of [-1,1]){
  mesh(rim,curve([[i*.035,-.01,0],[i*.1,.009,0],[i*.17,.036,0]],.019),trim,0,0,0)
  mesh(rim,curve([[i*.029,-.044,0],[i*.042,-.098,0],[i*.034,-.166,0]],.011),chrome,0,0,0)
  oval(rim,black,i*.157,.061,0,.018,.037,.02)
 }
 oval(rim,trim,0,0,-.004,.074,.06,.029)
 ring(rim,chrome,0,0,-.032,.025,.0025)
 box(rim,silver,0,0,-.035,.035,.005,.002)
 }
 function drawDial(x,value,limit,label){
  let c=dial;c.save();c.translate(x,152);c.fillStyle=suv?'#071324':hatch?'#251922':'#152331';c.beginPath();c.arc(0,0,144,0,tau);c.fill()
  c.textAlign='center';c.font='bold 21px Arial'
  for(let j=0;j<=40;j++){
   let a=2.35+j*4.72/40;c.fillStyle=j>34?'#ff7046':suv?'#51e5ff':'#fff6d9'
   c.save();c.rotate(a);c.fillRect(119,-2,j%5?8:19,4);c.restore()
   if(!(j%5))c.fillText(Math.round(j*limit/40),Math.cos(a)*98,Math.sin(a)*98+7)
  }
  c.fillText(label,0,70);c.restore()
 }
 const needles=[156,612].map(x=>{
  const needle=new T.Mesh(new T.PlaneGeometry(.065,.0042).translate(.026,0,0),new T.MeshBasicMaterial({color:0xff6525}))
  needle.position.set((x/768-.5)*.395,0,.001);gauges.add(needle);return needle
 })
 let displayed
 function updateGear(text){
  if(text===displayed)return
  displayed=text
  dial.fillStyle='#091118';dial.fillRect(0,0,768,304)
  drawDial(156,0,240,'km/h');drawDial(612,0,8,'×1000')
  dial.fillStyle='#ffc055';dial.font='bold 54px Arial';dial.textAlign='center';dial.fillText(text,384,suv?103:174)
  gauges.material.map.needsUpdate=true
 }
 const controls=driver(cab,wheel,rim,box,oval,mesh,chrome,trim,suv)
 if(hatch){
  const shorten=z=>z-.292*T.MathUtils.clamp(z/.835,-1,1)
  for(const w of tyres)w.position.z=shorten(w.position.z)
  for(const part of outside.children){
   if(Math.abs(part.position.z)>.07){part.position.z=shorten(part.position.z);continue}
   if(!part.isMesh)continue
   const g=part.geometry,pos=g.attributes.position
   for(let j=0;j<pos.count;j++)pos.setZ(j,shorten(pos.getZ(j)))
   pos.needsUpdate=true;g.computeVertexNormals()
  }
 }
 const legs=occupant(cab,box,trim,chrome,controls.feet)
 const rain=windscreen(cab)
 const inner=fitCabin({outside,style,glass,chrome,local,colour:cover.color.getHex()}),{clear}=inner
 const bay=hingeBonnet(outside,style)
 combine(bay.pivot);combine(outside)
 const damage=panels(outside)
 const parts=accessories({id:style,root,shell,outside,tyres,tools:{box,mesh,oval,ring,panel},paint,chrome,trim,bay,duck,bulbs,leather,cover,stitch,pleats,seats,cab,controls})
 const hood=bonnet.geometry.attributes.position,original=hood.clone()
 const light=lighter({root,shell,cab,wheels:()=>[...tyres.map(w=>[w,w]),...parts.turning]})
 let left=0,right=0,dents=''
 function buckle(dents){
  if(left===dents[1]&&right===dents[3])return
  left=dents[1];right=dents[3]
  for(let i=0;i<hood.count;i++){
   const x=original.getX(i),z=original.getZ(i)
   const d=T.MathUtils.lerp(left,right,T.MathUtils.smoothstep(x,-.62,.62))
   const f=d*T.MathUtils.smoothstep(z,1.38,1.91)
   hood.setY(i,original.getY(i)+f*(.115+.047*Math.sin(z*23+x*8)))
   hood.setZ(i,z-.17*f)
  }
  hood.needsUpdate=true;bonnet.geometry.computeVertexNormals()
 }
 function update(p,inside,heading,nod,bank,dt,night=0){
  spill.opacity=(p.wet||0)*(.21+.45*night+.46*p.brake)
  reflections.visible=!inside&&spill.opacity>.01
  amber.opacity=.22+night*.67; ruby.opacity=.23+night*.39+(p.brake?.36:0)
  bulbs.emissiveIntensity=.48+night*2.3
  if(bulbs.userData.optic)bulbs.userData.optic.emissiveIntensity=.16+night*3.2
  const sky=scene.userData.skylight
  if(sky){
   const strength=.42+.84*sky.day.value+.17*sky.warm.value-.16*sky.storm.value
   paint.envMapIntensity=strength;glass.envMapIntensity=clear.envMapIntensity=strength*.84
   paint.roughness=.163-.049*(p.wet||0)+mud*.5;paint.envMapIntensity*=1-mud*.65
  }
  damage(p.dents);buckle(p.dents)
  if(!p.plain&&dents!==(dents=p.dents.join()))light.dent()
  root.position.set(p.x,p.y,p.z);root.rotation.order="YXZ";root.rotation.x=-p.slope;root.rotation.y=inside?heading:p.a;root.rotation.z=inside?0:p.crossSlope||0
  shell.rotation.set(inside?nod:p.pitch,0,inside?bank:p.roll)
  inner.man.root.visible=!p.showroom&&far<2
  if(!inside&&!p.showroom&&far<2)inner.drive(p,dt)
  outside.visible=!inside;cab.visible=inside
  lights.emissiveIntensity=p.brake?3:.16+night*.65
  for(let w of tyres){w.visible=!inside;w.rotation.order='YXZ';w.rotation.x=w.position.z<0?p.rearSpin:p.spin;w.rotation.y=w.position.z>0?-Math.max(-1.7,Math.min(1.7,p.steer-(p.skid?Math.atan2(p.lat,Math.max(1,p.v))*2.6:0)))*.36:0}
  parts.wheels(inside)
  light.update(inside||!!p.showroom)
  if(inside){
   const desired=T.MathUtils.clamp(p.roll*5+.048*Math.sin(p.spin*.56)*Math.min(1,Math.abs(p.v)/10),-.42,.42)
   for(let t=0;t<dt;t+=.012){
    const d=Math.min(.012,dt-t)
    rate+=((desired-wobble)*186-rate*7)*d;wobble+=rate*d
   }
   toy.rotation.z=wobble;toy.rotation.x=p.pitch*3+.35*wobble
   legs(p,dt)
   controls.pose(p,dt)
   rain(p,dt,p.wet||0,p.wipers||'auto')
   station(p.station||0)
   updateGear(label(p))
   needles[0].rotation.z=-2.35-Math.abs(p.v)*3.6/240*4.72
   needles[1].rotation.z=-2.35-p.rpm/8000*4.72
  }
 }
 // Dust and mud dull the paint until the next wash.
 let clean=null,mud=0,far=0
 const earth=new T.Color(0x7d6547)
 function soil(d){
  d=Math.round(d*40)/40
  if(d===mud)return
  if(!mud)clean=paint.color.clone()
  mud=d;paint.color.copy(clean).lerp(earth,d*.62)
 }
 return {id:style,paint,soil,root,update,detail(n){far=n;light.want(n)},prepare:light.build,apply(spec){mud=0;parts.apply(spec);light.touch()},get tune(){return parts.tune},inspect:(...v)=>{light.touch();parts.inspect(...v)},previewMirrors:rear.preview,renderMirrors:rear.render,lever:controls.pivot}
}
