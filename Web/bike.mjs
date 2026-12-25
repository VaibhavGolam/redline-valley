import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {bikeFittings} from './workshop.mjs'
import * as T from 'three'
import parts from '../Assets/Blender/roadster.json'
import {curve,finishes} from './sculpt.mjs'
import {mirrors} from './mirrors.mjs'
import {canvas,texture} from './world.mjs'
import {label} from './drive.mjs'
import {figure,clasp} from './figure.mjs'
const {PI}=Math

export function bike(scene,look){
 const root=new T.Group(),body=new T.Group(),fork=new T.Group(),rider=new T.Group(),head=new T.Group()
 scene.add(root);root.add(body);body.add(fork,rider)
 const rear=mirrors(root,scene),{chrome,trim,glass,paint}=finishes()
 paint.color.set(0xbf391f)
 const black=0x111820,rubber=0x181a1f
 function add(p,g,c,x=0,y=0,z=0){
  const m=new T.Mesh(g,c.isMaterial?c:new T.MeshStandardMaterial({color:c,side:T.DoubleSide}))
  m.position.set(x,y,z);p.add(m);m.castShadow=true;m.receiveShadow=true;return m
 }
 function ball(p,c,x,y,z,w,h,d){
  const m=add(p,new T.SphereGeometry(1,24,16),c,x,y,z);m.scale.set(w,h,d);return m
 }
 function tube(p,c,r,...points){return add(p,curve(points,r),c)}
 function disc(p,c,x,y,z,r,d,axis='x'){
  const m=add(p,new T.CylinderGeometry(r,r,d,36),c,x,y,z)
  if(axis==='x')m.rotation.z=Math.PI/2
  if(axis==='z')m.rotation.x=Math.PI/2
  return m
 }
 fork.position.set(0,0,.729)
 for(const part of parts){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(part.xyz,3));g.setIndex(part.indices);g.computeVertexNormals()
  const front=part.name==='Front fender'
  add(front?fork:body,g,part.paint.startsWith('b')?paint:parseInt(part.paint,16),0,0,front?-.729:0)
 }
 const wheels=[]
 for(const z of [-.716,.729]){
  const wheel=new T.Group();(z>0?fork:body).add(wheel);wheel.position.set(0,.337,z>0?0:z);wheels.push(wheel)
  for(const [r,t,c] of [[.268,.069,rubber],[.222,.024,chrome],[.192,.017,black]]){
   add(wheel,new T.TorusGeometry(r,t,16,48),c).rotation.y=Math.PI/2
  }
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   tube(wheel,chrome,.009,[0,0,0],[0,.22*Math.cos(a),.22*Math.sin(a)]).userData.spoke=true
  }
  disc(wheel,chrome,0,0,0,.056,.191);disc(wheel,trim,.065,0,0,.125,.017)
 }
 for(let i of [-1,1]){
  tube(body,trim,.033,[i*.103,.34,-.716],[i*.153,.422,-.184],[i*.126,.792,.24])
  tube(body,black,.03,[i*.083,.83,-.86],[i*.116,.667,-.04],[i*.069,.872,.411])
  tube(fork,chrome,.035,[i*.094,.341,0],[i*.094,1.12,-.243])
  tube(fork,trim,.049,[i*.094,.341,0],[i*.094,.606,-.081])
  tube(body,chrome,.029,[i*.09,.623,.22],[i*.112,.43,.337],[i*.168,.279,.131],[i*.201,.287,-.402])
  tube(body,trim,.069,[i*.204,.288,-.321],[i*.22,.393,-.923])
  tube(body,chrome,.071,[i*.219,.381,-.865],[i*.222,.395,-.923])
  disc(body,black,i*.222,.395,-.93,.054,.013,'z')
  disc(body,chrome,i*.153,.513,-.01,.144,.074)
  disc(body,trim,i*.197,.513,-.01,.107,.02)
  for(let j=0;j<8;j++)disc(body,j%2?chrome:trim,i*.086,.556+j*.032,.127,.103,.026,'y')
  tube(fork,trim,.014,[0,1.09,-.24],[i*.084,1.09,-.24],[i*.166,1.15,-.248],[i*.247,1.159,-.26],[i*.412,1.155,-.296])
  tube(fork,black,.009,[0,1.146,-.268],[i*.21,1.151,-.267])
  tube(fork,rubber,.021,[i*.257,1.159,-.262],[i*.412,1.155,-.296])
  for(const x of [.267,.4,.416])disc(fork,trim,i*x,1.155,-.26-(x-.25)*.225,.025,.011)
  for(const z of [-.264,-.216])disc(fork,chrome,i*.068,1.119,z,.008,.01,'y')
  add(fork,new RoundedBoxGeometry(.038,.051,.081,4,.012),trim,i*.068,1.092,-.24)
  add(fork,new RoundedBoxGeometry(.056,.068,.065,4,.014),black,i*.234,1.156,-.26)
  add(fork,new RoundedBoxGeometry(.024,.016,.017,3,.006),i<0?0xe13722:0xe2a834,i*.234,1.177,-.293)
  tube(fork,trim,.008,[i*.207,1.172,-.244],[i*.216,1.243,-.235],[i*.262,1.284,-.223],[i*.367,1.345,-.214])
  tube(fork,black,.005,[i*.242,1.139,-.223],[i*.175,1.083,-.183],[0,1.103,-.203])
  const mirror=new T.Group();fork.add(mirror);mirror.position.set(i*.387,1.357,-.214)
  mirror.rotation.set(.14,-i*.16,i*.07)
  add(mirror,new RoundedBoxGeometry(.171,.106,.035,5,.024),trim)
  rear.lens(mirror,i,.159,.094,-.018,true)
  ball(body,0xfa9223,i*.161,.845,-.894,.044,.036,.061)
  tube(fork,chrome,.008,[i*.248,1.124,-.255],[i*.319,1.133,-.20],[i*.405,1.133,-.213])
 }
 const man=figure({show:['body','grip','feet'],plain:look?null:{coat:0x254452,arm:0x254452,trousers:0x293543}});rider.add(man.root)
 // Full-face helmet, carried by the head joint.
 const lid=new T.Group();lid.position.set(0,176,40);man.bones.head.add(lid);lid.add(head)
 head.position.set(0,0,0)
 const round=(m,w,h,d,...cut)=>{const q=new T.Mesh(new T.SphereGeometry(1,40,28,...cut),m);q.scale.set(w,h,d);q.castShadow=true;head.add(q);return q}
 round(paint,126,142,146).position.set(0,6,-6);round(trim,74,92,80).position.set(0,-120,-26)
round(trim,112,60,120).position.set(0,-104,-2)
 round(paint,110,62,132).position.set(0,-76,14)
 round(glass,127.5,104,148,PI/2-1.12,2.24,PI/2-.42,.72).position.set(0,6,-4)
 round(trim,128.4,107,148.6,PI/2-1.18,2.36,PI/2-.49,.075).position.set(0,6,-4);round(trim,128.4,107,148.6,PI/2-1.18,2.36,PI/2+.29,.075).position.set(0,6,-4)
 const holds={L:{at:new T.Vector3(),q:new T.Quaternion()},R:{at:new T.Vector3(),q:new T.Quaternion()}}
 const bar=[-1,1].map(s=>clasp(s,new T.Vector3(-s*.993,0,.114),new T.Vector3(s*.11,-.25,.962).normalize(),new T.Vector3(-s*.03,-.968,-.25).normalize()))
 disc(body,chrome,0,1.099,.082,.077,.02,'y')
 const beam=new T.MeshStandardMaterial({color:0xfff2d5,emissive:0xffe1a6})
 disc(fork,trim,0,.958,-.073,.164,.202,'z')
 disc(fork,chrome,0,.958,.036,.158,.045,'z')
 disc(fork,beam,0,.958,.059,.135,.019,'z')
 const stop=new T.MeshStandardMaterial({color:0xe22c16,emissive:0xff1904})
 ball(body,stop,0,.851,-.929,.11,.048,.038)
 const dials=[]
 for(const side of [1,-1]){
  const speed=side===1,cluster=new T.Group()
  fork.add(cluster);cluster.position.set(side*.076,1.211,-.133);cluster.rotation.x=.47
  disc(cluster,trim,0,0,.041,.071,.094,'z')
  disc(cluster,chrome,0,0,-.007,.072,.018,'z')
  add(cluster,new T.TorusGeometry(.067,.0048,12,64),chrome,0,0,-.016)
  const c=canvas(512,512),map=texture(c)
  c.translate(256,256)
  const bg=c.createRadialGradient(-50,-120,12,0,0,260)
  bg.addColorStop(0,'#434b56');bg.addColorStop(1,'#101721')
  c.fillStyle=bg;c.fillRect(-256,-256,512,512)
  c.textAlign='center';c.textBaseline='middle'
  c.lineWidth=3;c.strokeStyle='#dce4ee';c.beginPath();c.arc(0,0,230,Math.PI*.83,Math.PI*2.17);c.stroke()
  for(let j=0;j<=50;j++){
   c.save();c.rotate((j/50-.5)*4.2)
   c.fillStyle=!speed&&j>=33?'#ff6547':'#fff4de'
   c.fillRect(-2,-225,j%5?3:6,j%5?11:24)
   if(j%5===0){c.font='bold 32px Arial';c.fillText(speed?j*4:j/5,0,-175)}
   c.restore()
  }
  c.fillStyle='#f7f4dc';c.font='bold 23px Arial';c.fillText(speed?'km/h':'RPM × 1000',0,-95)
  c.font='italic 800 26px Arial';c.fillText(speed?'REDLINE VALLEY':'ROADSTER',0,99)
  const face=add(cluster,new T.CircleGeometry(.064,64),new T.MeshBasicMaterial({map}),0,0,-.017)
  face.rotation.y=Math.PI
  const needle=new T.Group();cluster.add(needle)
  tube(needle,new T.MeshBasicMaterial({color:0xff4823}),.002,[0,-.011,-.02],[0,.055,-.02])
  disc(cluster,chrome,0,0,-.022,.009,.007,'z')
  dials.push({needle,speed})
 }
 disc(fork,trim,0,1.113,-.218,.037,.048,'y')
 disc(fork,chrome,0,1.139,-.218,.022,.006,'y')
 add(fork,new RoundedBoxGeometry(.025,.003,.005,2,.001),black,0,1.143,-.218)
 const lever=new T.Group()
 function update(p,inside,heading,nod,bank,dt,night){
  root.position.set(p.x,p.y,p.z);root.rotation.order="YXZ";root.rotation.x=-p.slope;root.rotation.y=inside?heading:p.a;root.rotation.z=inside?0:p.crossSlope||0
  body.rotation.z=inside?-p.roll*.85:-p.roll*5.4
  fork.rotation.y=-p.steer*(inside?.083:.29)
  for(const [i,k] of ['R','L'].entries()){
   const s=i?1:-1;holds[k].at.set(s*.335,1.157,-.279).applyQuaternion(fork.quaternion).add(fork.position);holds[k].q.copy(fork.quaternion).multiply(bar[i])
  }
  man.pose({hip:[0,.93,-.36],lean:-.3,curl:.1,hands:holds,feet:{L:{at:[.215,.445,-.1],pitch:.12},R:{at:[-.215,.445,-.1],pitch:.12}},head:[-p.steer*.3,.06],elbow:1.3,knee:.35})
  for(const w of wheels)w.rotation.x=p.spin
  head.visible=!inside
  beam.emissiveIntensity=.5+night*2;stop.emissiveIntensity=p.brake?2:.2
  for(const {needle,speed} of dials)needle.rotation.z=(Math.min(1,speed?Math.abs(p.v)*3.6/200:p.rpm/10000)-.5)*4.2
 }
 return {id:'bike',paint,root,apply:bikeFittings(body,wheels,paint,trim),update,lever,renderMirrors:rear.render}
}
