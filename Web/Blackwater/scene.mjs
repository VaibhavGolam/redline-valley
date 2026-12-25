import * as T from 'three'
import {landscapeTiles,asphalt} from './surface.mjs'
import {settle} from '../frame.mjs'
import {surface} from '../detail.mjs'
import {nature,leafy} from '../nature.mjs'
import {meadow} from './meadow.mjs'
import {model} from '../traffic.mjs'
import {swap,join} from '../lod.mjs'
import {area,key,arid} from './regions.mjs'
import {loadKit,streets} from './life.mjs'
import {city} from './city.mjs'
import {facades,tinted,stack,looks} from './facades.mjs'
import {tunnels,within} from './plan.mjs'
import {ground,level,nearest,waters,roads,checkpoints,solid,shore,extent,pointAt,exits,bore,services,traps} from './network.mjs'
import {portals} from './portal.mjs'
const {PI,sin,cos,atan2,hypot,abs,min,max}=Math
// Share simplified, vertex-coloured silhouettes across all far cells. Use the
// same instance transforms, material and bounding volumes as the near meshes.
function distanceModels(){
 const forms={}
 function shape(id,parts){
  const vertices=[],colors=[],color=new T.Color()
  for(const [c,y,w,h,d,z=0,cone=false] of parts){
   const g=(cone?new T.ConeGeometry(.5,1,6):new T.BoxGeometry()).scale(w,h,d).translate(0,y,z)
   color.setHex(c)
   for(const index of g.index.array){
    const p=g.attributes.position
    vertices.push(p.getX(index),p.getY(index),p.getZ(index))
    colors.push(color.r,color.g,color.b)
   }
   g.dispose()
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  forms[id]=join(g)
 }
 shape('cedar',[[0x60432b,2,.45,4,.45],[0x215849,5,6,6,6,0,true],[0x306c4a,7.88,4.16,6.6,4.16,0,true]])
 forms.pineTree=forms.cedar
 for(const [id,c,roof] of [['chalet',0xbd7747,0x393240],['villa',0xecca93,0xb24127],['shop',0xca693e,0x38434a],['inn',0xe9c582,0x235457],['depot',0x753d2c,0x33424f],['cantina',0xb0764c,0xac4225],['arcade',0x4a6470,0x12706a]]){
  shape(id,[[c,3,11,6,9],[roof,6.56,11.9,1.18,10],[0x1b3039,1.4,10.4,2.7,.21,4.56],[roof,3.1,11.42,.31,2.2,5.25]])
 }
 return forms
}
// Half-width and half-depth of the street furniture you can drive into.
const footprints={bench:[1.04,.3],stall:[1.4,1],shelter:[2.7,1.2],flowers:[.85,.75],cactus:[.35,.35],fence:[1.07,.14]}
// A soft round patch of light for the ground below a street lamp.
function lampPool(){
 const n=64,data=new Uint8Array(n*n*4)
 for(let i=0;i<n*n;i++){
  const r=min(1,hypot(i%n-31.5,Math.floor(i/n)-31.5)/31),v=255*(1-r*r)**2
  data.set([v,v,v,255],i*4)
 }
 const map=new T.DataTexture(data,n,n)
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
 return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,fog:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-40})
}
export function buildWorld(...args){
 const work=construct(...args)
 for(;;){const {done,value}=work.next();if(done)return value}
}
// Shapes shared by every town.
let kit,houses
const homes=()=>houses||=facades()
function* shapes(flora){
 if(kit)return kit
 const distant=distanceModels(),simple={},forms={}
 yield* loadKit(forms,simple)
 return kit={distant,simple,forms}
}
// Built in short steps, so the next town can go up while the player drives.
export function* construct(scene,asphaltMap,water){
 const terrain=yield* landscapeTiles(scene),rain=yield* asphalt(scene,asphaltMap)
 const settleWater=()=>{water.position.set(0,-.65,0)}
 if(!water.userData.town){water.geometry.dispose();water.geometry=new T.PlaneGeometry(2900,2660);water.userData.town=true}
 settleWater()
 const cells=new Map(),lit=new T.MeshLambertMaterial({emissive:0xffbf73})
 const clay=surface(new T.MeshLambertMaterial(),'wall'),painted=surface(new T.MeshLambertMaterial({vertexColors:true}),'wall'),pool=lampPool()
 const stone=surface(new T.MeshLambertMaterial({vertexColors:true}),'stone',{mossy:arid?0:.75}),flora=nature(),front=surface(tinted(new T.MeshLambertMaterial({vertexColors:true})),'wall',{built:1}),storeys=homes()
 front.customProgramCacheKey=(key=>()=>key()+'front')(front.customProgramCacheKey)
 const forms={
  pool:new T.PlaneGeometry().rotateX(-PI/2),
  block:new T.BoxGeometry(),lamp:new T.BoxGeometry(),
  dome:new T.SphereGeometry(.5,24,12),crown:new T.IcosahedronGeometry(.59,0),rock:new T.DodecahedronGeometry(.56,0),
  pine:new T.ConeGeometry(.58,1,7),pole:new T.CylinderGeometry(.4,.52,1,7)
 }
 const ready=area?yield* shapes():null
 const distant=area?{...ready.distant}:{},simple=area?{...ready.simple}:{}
 if(area)Object.assign(forms,ready.forms)
 const whiteTint=0xffffff;forms.pineTree=forms.pine;forms.pine=new T.ConeGeometry(.58,1,7)
 Object.assign(forms,storeys.near);Object.assign(simple,storeys.mid);Object.assign(distant,storeys.far)
 Object.assign(forms,flora.forms);Object.assign(distant,flora.far)
 let seed=233
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const one=items=>items[Math.floor(items.length*rand())]
 const obj=new T.Object3D(),color=new T.Color()
 function tile(x,z){
  const i=Math.floor(x/250),j=Math.floor(z/250),k=i*100+j
  if(!cells.has(k)){
   const root=new T.Group();root.visible=false;scene.add(root)
   cells.set(k,{x:i*250+125,z:j*250+125,root,batches:new Map()})
  }
  return cells.get(k)
 }
 const furniture=[]
 function put(kind,c,x,y,z,w,h,d,a=0,roll=0,pitch=0){
  const m=tile(x,z).batches
  if(!m.has(kind))m.set(kind,[])
  m.get(kind).push([c,x,y,z,w,h,d,a,roll,pitch])
  if(footprints[kind]){furniture.push([kind,x,z]);barrier(x,z,a,footprints[kind][0]*w,footprints[kind][1]*d)}
 }
 // A row of discs follows the object at any angle.
 function barrier(x,z,a,w,d){
  const r=min(w,d),reach=max(w,d)-r,n=Math.ceil(reach/r)
  const u=w>d?cos(a):sin(a),v=w>d?-sin(a):cos(a)
  for(let i=-n;i<=n;i++){const s=n?reach*i/n:0;solid(x+u*s,z+v*s,r,r,true)}
 }
 // Light on the ground, tilted with the street.
 function light(x,z,size){
  const y=level(z,x)
  put('pool',0xffd9a6,x,y+.05,z,size,1,size,0,level(z,x+1)-y,y-level(z+1,x))
 }
 const box=(...v)=>put('block',...v)
 const glow=(...v)=>put('lamp',...v)
 function beam(c,x,y,z,X,Y,Z,r){
  const dx=X-x,dy=Y-y,dz=Z-z
  box(c,(x+X)/2,(y+Y)/2,(z+Z)/2,r,r,hypot(dx,dy,dz),atan2(dx,dz),0,-atan2(dy,hypot(dx,dz)))
 }
 const boards=new Map(),details=[],parked=new Map()
 function park(x,z,a){
  const tint=one([0xa42e2e,0xd5d0c9,0x287476,0x404b62,0x22639a,0xd69142])
  if(!parked.has(tint))parked.set(tint,model('car',tint))
  const m=parked.get(tint).clone(false)
  const y=area?level(z,x):0
  m.position.set(x,y+(area?.1:.047),z)
  m.rotation.set(y-level(z+cos(a),x+sin(a)),a,level(z-sin(a),x+cos(a))-y,'YXZ')
  m.castShadow=true
  tile(x,z).root.add(m);details.push(m);solid(x,z,.94+abs(sin(a))*1.06,.94+abs(cos(a))*1.06)
 }
 function sign(text,x,y,z,a,w=5,h=1.2,col='#105758'){
  const k=[text,col,w,h].join(':')
  if(!boards.has(k)){
   const canvas=document.createElement('canvas')
   canvas.width=768;canvas.height=Math.round(768*h/w)
   const c=canvas.getContext('2d')
   c.fillStyle=col;c.fillRect(0,0,768,canvas.height)
   c.strokeStyle=c.fillStyle='#fff7db';c.lineWidth=5;c.strokeRect(10,10,748,canvas.height-20)
   c.textAlign='center';c.textBaseline='middle'
   c.font='bold '+Math.round(canvas.height*.58)+'px Segoe UI, Arial'
   c.fillText(text,384,canvas.height*.475,700)
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
   boards.set(k,new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex})))
  }
  const m=boards.get(k).clone()
  m.position.set(x,y,z);m.rotation.y=a;tile(x,z).root.add(m);details.push(m)
  furniture.push(['sign',x,z,y-h/2,text])
 }
 const trunk=0x61442f,metal=0x38414b,trim=0xe7d5af,rail=0xd2d2c6,red=0xb9382a,glass=0x234652
 function tree(x,z,h,type='broad'){
  if(area&&nearest(x,z).gap<1)return
  const y=ground(x,z)
  if(area&&type==='fir'){
   solid(x,z,.24,.24,true)
   put(rand()<.23?'pineTree':'cedar',[0xffffff,0xd8f0cf,0xc4e2d0,0xf3f1c4][abs(Math.floor(x*7+z*3))%4],x,y-.32,z,h*.11,h*.11,h*.11,rand()*PI)
   return
  }
  const pine=type==='fir',palm=type==='palm',r=palm?.18:.24
  solid(x,z,r,r,true)
  if(pine){
   const size=h/10.5;rand();rand();rand()
   put('cedar',[0xffffff,0xd8f0cf,0xc4e2d0][abs(Math.floor(x*5+z))%3],x,y-.32,z,size,size,size,x)
  }else if(false){
   const shade=one([0x215349,0x18463b,0x2b6148,0x476636])
   for(let i=0;i<3;i++)put('pine',shade,x,y+(.44+i*.212)*h,z,(.56-.106*i)*h,h*.46,(.56-.106*i)*h,rand()*PI)
  }else if(palm){
   for(let i=0;i<9;i++)rand()
   put('palm',[0xffffff,0xe6f0c8,0xd0e6b4][abs(Math.floor(x*3+z))%3],x,y,z,h*.1,h*.103,h*.1,z)
  }else{
   const shade=one(arid?[0xd9c787,0xc9b878,0xb9b06c,0xd2bd74,0xc0ab66,0xe0c98c]:[0xe4eeb4,0xa9cf9a,0xc8dd96,0xb4d38a,0xdcdc8c,0xf0dc84])
   const form=arid?'acacia':['oak','oak','poplar','oak','acacia'][abs(Math.floor(x*13+z*5))%5]
   put(form,shade,x,y-.1,z,h*.1,h*(.095+.018*sin(x+z)),h*.1,x)
  }
 }
 function lamp(x,z,a){
  if(area&&nearest(x,z).gap<.5)return
  const y=level(z,x),dx=sin(a),dz=cos(a)
  solid(x,z,.14,.14,true)
  put('pole',metal,x,y+3.8,z,.23,7.8,.23)
  beam(metal,x,y+7.2,z,x+dx*1.9,y+8,z+dz*1.9,.14)
  box(metal,x+dx*2.2,y+8,z+dz*2.2,.6,.15,1.25,a)
  glow(0xfff2c7,x+dx*2.2,y+7.9,z+dz*2.2,.54,.1,1.18,a)
  light(x+dx*3.6,z+dz*3.6,19)
 }
 // Lakefront: arcades, roof plant, shop fascias and shade trees. Leave driveable
 // central courts and alleys between the four street-facing rows.
 const colors=[0xd3ac79,0xf2e4cb,0xd2875e,0x9fb9ad,0xc1c8c9,0xd1c8bb,0x92a7bc]
 const awnings=[0xcd4e36,0x087778,0x204963,0xd79832,0x862c42]
 const stores=['VALLEY MOTORS','MARINA CAFÉ','CYCLE WORKS','PINE & CO.','KONKAN TEA','HOTEL BAYVIEW','ATLAS BANK','LAKE MARKET']
 function building(x,z,w,d,floors,side){
  const h=3.75+floors*3.32,c=floors>8?one([0xa3acac,0x727c82,0xc7b497]):one(colors),awning=one(awnings)
  const front=x+side*w/2
  solid(x,z,w/2,d/2)
  const look=floors>8?looks[1+2*(abs(Math.floor(x+z))%2)]:looks[abs(Math.floor(x*7+z*3))%4],a=side*PI/2
  stack(put,{look,tone:c,x,z,y:0,w:d,d:w,floors,a,high:3.32,lobby:true})
  // Coloured canopy and name over the street side.
  box(awning,front+side*.5,3.5,z,1,.24,d-1.4)
  sign(one(stores),front+side*1.12,3.98,z,side*PI/2,min(10,d-1),1.1,'#1a2c38')
  rand()
  if(floors>8){put('pole',rail,x,h+6,z,.31,8,.31);glow(red,x,h+10,z,.48,.6,.48)}
 }
 const life=area?yield* streets({scene,light,park,box,glow,put,beam,tree,lamp,sign,rand,one}):null
 if(!area)city({park,box,glow,put,beam,tree,building,lamp,sign,rand})
 portals(scene,{box,sign,beam,glow})
 yield
 // Summit arch and directional gates on the optional rolling-start time trial.
 for(const [i,e] of checkpoints.entries()){
  const {x,y,z}=e.a,a=atan2(e.dx,e.dz),c=i===0?0x128b70:i===4?red:0xe7a138
  for(const s of [-1,1]){
   const X=x+cos(a)*s*(e.width+.58),Z=z-sin(a)*s*(e.width+.58)
   solid(X,Z,.24,.24,true)
   box(c,X,y+3,Z,.46,6.9,.46,a)
   glow(0xfff3c8,X,y+2.1,Z,.48,.31,.48,a)
  }
  box(c,x,y+6,z,2*e.width+1.65,1.47,.4,a)
  sign(i===0?(area?.run||'Pine Drop').toUpperCase()+'   /   START':i===4?(area?.run||'Pine Drop').toUpperCase()+'   /   FINISH':'GATE   0'+i,x-sin(a)*.23,y+6,z-cos(a)*.23,a+PI,10,1.4,i===4?'#99211e':'#132b39')
 }
 for(const route of roads){
  yield
  if(!area&&!exits.some(e=>e.route===route)&&!['Western Pass','Pine Drop','East Ridge','Lakeshore Highway','High Ridge','South Interchange'].includes(route.name))continue
  for(let d=10;d<route.length-10;d+=10){
   const pt=pointAt(route,d)
   const end=pointAt(route,d+10)
   const s=cos(pt.a)>=0?1:-1,r=route.width+.93
   const x=pt.x+s*cos(pt.a)*r,z=pt.z-s*sin(pt.a)*r
   if(nearest(x,z).gap<.48||bore(x,z,20)?.u>-12||life?.occupied(x,z,1))continue
   if(area&&(abs(x)<540&&abs(z)<375||shore(x,z)<9))continue
   const h=level(z,x)
   box(rail,x,h+.47,z,.16,1.3,.16,pt.a)
   glow(0xffad3b,x,h+1,z,.2,.21,.19,pt.a)
   if(d%80===0&&pt.z>500&&abs(end.a-pt.a)>.12){
    box(metal,x,h+1.4,z,.12,2.8,.12)
    sign(sin(end.a-pt.a)>0?'❮':'❯',x,h+2.36,z,pt.a+PI,1.25,1.45,'#a46317')
   }
  }
 }
 // Dormant volcano ridges and mixed forests frame the valley. Keep clear verges,
 // intersections and building courtyards free from generated boulders and trees.
 for(let i=0;i<26500;i++){
  if(i%120===0)yield
  const x=rand()*3090-1545,z=rand()*3090-1545
  if(bore(x,z,24)?.u>-14)continue
  if(!area&&(services.some(q=>hypot(q.x-x,q.z-z)<21||hypot(q.entry.x-x,q.entry.z-z)<11)||traps.some(q=>hypot(q.x-x,q.z-z)<9)))continue
  if(area?(shore(x,z)<6||life.occupied(x,z,6)):x> -1075&&x<994&&z> -1130&&z<76||shore(x,z)<8||tunnels.some(s=>within(x,z,s,24)))continue
  const {gap}=nearest(x,z)
  if(gap<4)continue
  const y=ground(x,z,gap),m=rand()
  if(area&&gap<8)continue
  if(area&&arid&&m>.37){
   if(m<.5&&gap<35)put(m<.425?'cactus':'agave',whiteTint,x,y-.1,z,1,1,1,rand()*PI)
   continue
  }
  if(area&&m<.13&&gap>9){
   const size=4+rand()*(arid?18:9)
   put('rock',arid?one([0xb95128,0x833c20,0xe38843]):one([0x8b8f8c,0x9a958a,0x7f8686]),x,y,z,size,size*(.82+rand()),size,rand()*PI,.13)
   solid(x,z,.39*size,.39*size,true)
  }else if(area){
   if(m<.3||arid)put('shrub',arid?0xd8bd77:0xb4d08c,x,y+.3,z,2.7,1.65,2.7,rand())
   else tree(x,z,7+rand()*10,(key==='pine'||key==='blackwood'||z>500)&&rand()<.59?'fir':'broad')
  }else if(m<.093&&gap>9){
   const size=2+rand()*(z>500?9:4)
   put('rock',one([0x464645,0x535953,0x3c4141]),x,y,z,size,size*(.68+rand()),size,rand()*PI,.31)
   solid(x,z,.45*size,.45*size,true)
  }else if(m<.28)put('shrub',one([0xd2e29a,0xa8cfa0,0xe8dc92]),x,y+.31,z,2.7,1.85,2.7,rand())
  else tree(x,z,6+rand()*10,z>520&&rand()>.18?'fir':x>850&&rand()>.6?'palm':'broad')
 }
 // The cut slopes get exposed stone, ferns and clumps of grass. Keep a
 // clear shoulder around the painted lines and at every crossing.
 if(area)for(const route of roads){
  yield
  for(let s=3;s<route.length;s+=3.2){
   const pt=pointAt(route,s)
   if(bore(pt.x,pt.z,24)?.u>-14)continue
   if(abs(pt.z)<315&&abs(pt.x)<545)continue
   const d=(route.width+2.5+rand()*13)*(rand()<.5?-1:1)
   const x=pt.x+d*cos(pt.a),z=pt.z-d*sin(pt.a)
   if(shore(x,z)<3||life.occupied(x,z,2.4))continue
   const {gap}=nearest(x,z)
   if(gap<2)continue
   const y=ground(x,z,gap)
   if(gap>6&&rand()<.28){
    const w=2+rand()*6
    const cliff=arid?one([0x913918,0xa95228,0x6a392e]):one([0x8f9086,0x838b8d,0x9b8a78])
    put('rock',cliff,x,y-.45,z,w*.85,w*(.56+rand()*.48),w,pt.a,.13)
    solid(x,z,w*.38,w*.38,true)
   }else{
    const size=.58+rand()*1.26
    put(arid?'agave':'fern',arid?0xf9cd9f:0xd2e6b4,x,y-.12,z,size,size,size,pt.a)
    if(!arid&&rand()<.46)put('shrub',one([0xdce69a,0xc2da82,0xa0c896]),x+.8,y+.27,z,1.4,1.14,1.65,pt.a)
   }
  }
 }
 // A low fence marks the full 3 km square, separate from the driveable roads.
 for(const s of [-1,1])for(let n=-extent;n<extent;n+=10){
  for(const [x,z,dx,dz] of [[s*extent,n,0,10],[n,s*extent,10,0]]){
   if(bore(x,z,26))continue
   const y=ground(x,z),Y=ground(x+dx,z+dz)
   box(trunk,x,y+.7,z,.27,2.1,.27)
   beam(trunk,x,y+1.1,z,x+dx,Y+1.1,z+dz,.2)
  }
 }
 // The physics grid is persistent. Only materialize nearby render batches,
 // and keep a small margin around the previous set to avoid churn at boundaries.
 function enter(cell){
  for(const [kind,items] of cell.batches){
   // Thin trim goes last, so distant cells can leave it out by drawing fewer boxes.
   const thickness=v=>v[4]+v[5]+v[6]-max(v[4],v[5],v[6])-min(v[4],v[5],v[6])
   if(kind==='block'&&!cell.sorted){items.sort((a,b)=>thickness(b)-thickness(a));cell.sorted=true}
   const m=new T.InstancedMesh(forms[kind],kind==='pool'?pool:kind==='lamp'?lit:leafy.has(kind)?flora.material:kind==='rock'?stone:storeys.near[kind]?front:forms[kind].attributes.color?painted:clay,items.length)
   for(const [i,[c,x,y,z,w,h,d,a,r,t]] of items.entries()){
    obj.position.set(x,y,z);obj.rotation.set(t,a,r,'YXZ');obj.scale.set(w,h,d);obj.updateMatrix()
    m.setMatrixAt(i,obj.matrix);m.setColorAt(i,color.setHex(c))
   }
   if(distant[kind])m.userData.lod=kind
   if(leafy.has(kind))m.userData.crowd=items.length
   if(kind==='block'){
    m.userData.bold=[.3,.5].map(limit=>{const n=items.findIndex(v=>thickness(v)<limit);return n<0?items.length:n}).concat(items.length)
    // Thin trim has no shadow worth drawing on a small graphics chip.
    let full=0
    m.onBeforeShadow=()=>{full=m.count;if(scene.userData.slim||scene.userData.eco)m.count=min(full,m.userData.bold[0])}
    m.onAfterShadow=()=>{m.count=full}
   }
   if(area&&['agave','fern','bench','stall','shelter','flowers','cactus','fence'].includes(kind)){
    m.userData.small=true;m.layers.set(1)
   }
   m.castShadow=kind!=='lamp'&&kind!=='pool';m.receiveShadow=kind!=='pool'
   cell.root.add(m)
  }
  cell.loaded=true
 }
 const all=[...cells.values()]
 yield
 for(const m of terrain)settle(m)
 for(const cell of all)settle(cell.root)
 // At ~800 m the fog is effectively opaque. Avoid the mirrored scene pass
 // inland, including drives through the mountain ranges and desert.
 const banks=[]
 for(const polygon of waters)for(let i=0;i<polygon.length;i++){
  const [x,z]=polygon[i],[u,v]=polygon[(i+1)%polygon.length],steps=Math.ceil(hypot(x-u,z-v)/64)
  for(let k=0;k<steps;k++)banks.push([x+(u-x)*k/steps,z+(v-z)*k/steps])
 }
 // After a tunnel the new town appears over several frames, nearest first.
 let px=Infinity,pz=Infinity,tier='',allowed=Infinity,sight=0
 function* prepare(x,z){
  for(const cell of all)if(!cell.loaded&&hypot(cell.x-x,cell.z-z)<750){enter(cell);yield}
 }
 // Cells further out are filled one per frame, so driving never waits for a whole row of them.
 const queue=[]
 const grass=area?meadow(scene,flora.forms.grass,flora.material,life.occupied):null
 return Object.assign((wet,dt,p,night)=>{
  if(allowed<Infinity){
   allowed+=2;px=Infinity
   if(allowed>terrain.length+all.length)allowed=Infinity
  }
  while(queue.length){const cell=queue.shift();if(cell.loaded||hypot(cell.x-p.x,cell.z-p.z)>max(760,sight+60))continue;enter(cell);px=Infinity;break}
  pool.visible=night>.05
  // The film picture has room to brighten the road itself, so its grain stays visible.
  const film=!!scene.userData.film
  if(pool.userData.film!==film){
   pool.userData.film=film;pool.blending=film?T.CustomBlending:T.AdditiveBlending
   pool.blendSrc=T.DstColorFactor;pool.blendDst=T.OneFactor;pool.needsUpdate=true
  }
  pool.opacity=film?1:night*.34;pool.color.setScalar(film?night*7:1)
  const {lean,slim}=scene.userData
  grass?.(p,scene.userData.tier,lean)
  if(hypot(p.x-px,p.z-pz)>18||tier!==scene.userData.tier+!!lean||abs(sight-scene.userData.sight)>120){
   px=p.x;pz=p.z;tier=scene.userData.tier
   const eco=tier==='eco',ultra=tier==='ultra'
   tier+=!!lean
   // Performance mode trades distant detail for speed.
   sight=scene.userData.sight||700
   const far=sight,[detailed,shaded]=eco||slim&&lean?[190,150]:ultra?[369,280]:slim?[200,150]:[260,230]
   if(area)water.visible=banks.some(([x,z])=>(px-x)**2+(pz-z)**2<max(850,sight)**2)
   for(const m of details){
    const d=hypot(m.position.x-px,m.position.z-pz)
    m.visible=d<(slim||eco?125:160);if(m.visible){swap(m,d,34);if(m.geometry.userData.near||m.geometry.userData.far)m.castShadow=d<80}
   }
   const order=allowed<Infinity?[...terrain.map(m=>[m,hypot(m.position.x-px,m.position.z-pz)]),...all.map(c=>[c.root,hypot(c.x-px,c.z-pz)])].sort((a,b)=>a[1]-b[1]).slice(0,allowed):null
   const shown=order&&new Set(order.map(v=>v[0]))
   for(const m of terrain){
    const d=hypot(m.position.x-px,m.position.z-pz)
    m.visible=d<(slim||eco?1000:area?Infinity:max(1140,sight+100))&&(!shown||shown.has(m))
    if(area)m.geometry.setIndex(d>(slim||eco?400:935)?m.farIndex:m.nearIndex)
   }
   for(const cell of all){
    const d=hypot(cell.x-px,cell.z-pz)
    if(d<max(750,sight+50)&&!cell.loaded){if(d<430||allowed<Infinity)enter(cell);else if(!queue.includes(cell))queue.push(cell)}
    cell.root.visible=d<far&&(!shown||shown.has(cell.root))
    if(cell.root.visible)for(const m of cell.root.children){
     // Near to far, so hidden walls and ground behind them are skipped.
     if(!m.material.transparent)m.renderOrder=d<150?1:d<330?2:3
     if(m.userData.small)m.visible=d<(eco||slim?230:358)
     const bold=m.userData.bold
     if(bold)m.count=eco&&d>240?bold[1]:d>(slim?300:450)?bold[0]:bold[2]
     // A thinner forest far away looks the same through the haze.
     if(m.userData.crowd)m.count=Math.ceil(m.userData.crowd*(d>900?.4:d>(slim||eco?420:620)?.62:1))
     const type=m.userData.lod
     if(type)m.geometry=(d>detailed?distant:simple[type]&&(eco||scene.userData.slim||d>detailed*.65)?simple:forms)[type]
     if(m.isInstancedMesh&&m.material!==lit&&m.material!==pool)m.castShadow=d<shaded&&!(m.userData.small&&(slim||eco))
    }
    if(cell.loaded&&d>max(940,sight+190)){
     for(const m of [...cell.root.children])if(m.isInstancedMesh){cell.root.remove(m);m.dispose()}
     cell.loaded=false
    }
   }
  }
  life?.update(p,dt,wet)
  lit.emissiveIntensity=.08+night*1.6
  if(!area)water.visible=abs(p.z-135)<1270&&abs(p.x)<1400
  rain(wet,dt,p)
 },{furniture,prepare,wake(){settleWater();px=pz=Infinity;allowed=6}})
}

