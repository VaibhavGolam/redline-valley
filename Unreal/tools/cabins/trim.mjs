import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const themes={
 sedan:['Saffron',0xd99846,0x653d2a,0],e30:['Heritage Touring',0xdda45a,0x622f1b,1],hatch:['RS',0xf44936,0x252731,2],suv:['Sahyadri',0xc6a663,0x443e33,3],
 vayu:['Aero',0xc1ff3f,0x14171c,4],rudra:['V8',0xd39c55,0x23332f,2],toofan:['Sport',0xff6040,0x272023,4],bijli:['Electric',0x47edff,0x223643,5],
 chimni:['City',0x73e6dd,0x215467,1],gadh:['4 × 4',0xf8b43a,0x424532,3],bhaar:['Heavy Duty',0xf08d32,0x382e23,3],pravas:['Tourer',0x6ee4cc,0x244c50,0],
 kaze:['GT',0xff315b,0x391b2d,4],taxi:['CITY TAXI',0xffcc35,0x242322,0],konkan:['Coast',0x7dffdb,0x194740,1],raigad:['Trail',0xff6937,0x343338,3],
 vortex:['Track',0x8b9bff,0x242542,4],shogun:['Sport',0xf64442,0x341921,2],thunder:['Storm',0xffde48,0x292d37,5],coastal:['Club',0x4ae6ff,0x193950,0],
 heritage:['Classic',0xf2ce91,0x6e311b,1],zenith:['Executive',0xc4afff,0x362747,5],malvan:['Sea Line',0xf4a659,0x47301f,0],phantom:['Night',0xb989ff,0x241f38,5]
}
export function trim(style,cab,parts,spots,encode,place,rim){
 const base=cab.children.find(o=>o.isGroup&&Math.abs(o.position.x-.035)<.0001&&Math.abs(o.position.z-.724)<.001)
 if(!base) throw Error('missing dash mount '+style)
 base.visible=true
 const group=()=>new T.Group()
 function mesh(g,geo,c,x,y,z,m=0){
  const o=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,metalness:m,roughness:m?.3:.58}))
  o.position.set(x,y,z);g.add(o);return o
 }
 function oval(g,c,x,y,z,w,h,d){const o=mesh(g,new T.SphereGeometry(1,20,14),c,x,y,z);o.scale.set(w,h,d);return o}
 function box(g,c,x,y,z,w,h,d,r=.005){return mesh(g,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z)}
 const black=0x151921,white=0xfef5dd,red=0xe74723
 const toy=base.children.find(o=>o.isGroup)
 toy.rotation.set(0,-.42,0)
 const mascot=(g,i)=>encode(g).map(p=>({...p,when:{4:[i]}}))
 const duck=group();duck.add(toy)
 parts.mascot=mascot(duck,0)
 const cat=group(), racer=group(), cactus=group()
 for(const g of [cat,racer,cactus])g.rotation.y=-.42
 oval(cat,white,0,.05,0,.031,.035,.028)
 oval(cat,white,0,.085,0,.037,.03,.029)
 oval(cat,red,0,.063,0,.034,.005,.03)
 oval(cat,0xe59471,0,.082,-.029,.005,.003,.003)
 oval(racer,red,0,.049,0,.033,.022,.024)
 oval(racer,white,0,.082,0,.04,.039,.038)
 oval(racer,0x152f47,0,.084,-.014,.041,.018,.032)
 box(racer,red,0,.117,0,.011,.007,.026)
 box(cactus,0xcf552d,0,.044,0,.059,.036,.053,.01)
 box(cactus,0xf29458,0,.058,0,.066,.009,.058)
 oval(cactus,0x4aaf56,0,.085,0,.019,.04,.017)
 oval(cactus,0xee438b,0,.124,0,.011,.009,.012)
 for(const sign of [-1,1]){
  mesh(cat,new T.ConeGeometry(.016,.029,12),0xdf8744,.022*sign,.111,0).rotation.z=-sign*.19
  oval(cat,black,.015*sign,.09,-.026,.0035,.005,.003)
  oval(racer,red,.039*sign,.081,0,.005,.011,.011)
  oval(cactus,0x398b49,.022*sign,.084,0,.018,.009,.009)
  oval(cactus,0x4fb35e,.032*sign,.094,0,.009,.018,.009)
  oval(cactus,black,.007*sign,.098,-.015,.0025,.004,.002)
 }
 ;[cat,racer,cactus].forEach((g,j)=>{const scene=group();scene.add(g);parts.mascot.push(...mascot(scene,j+2))})
 spots.mascot=place(base,cab)
 const mount=encode(base).map(p=>({...p,when:{4:[0,2,3,4]}}))
 parts.mascot.push(...mount)
 cab.remove(base)
 if(style==='skynix')return
 const [label,accent,panel,type]=themes[style]
 // Keep the hands on the original wheel radius. Change grip sections,
 // hub style and switching hardware without changing the animation rig.
 for(const side of [-1,1]){
  const arc=[.8,1.05,.7,1.14,.59,.86][type]
  const grip=mesh(rim,new T.TorusGeometry(.174,.017,10,24,arc),type===1?panel:0x24262c,0,0,0)
  grip.rotation.z=(side>0?0:Math.PI)-arc*.5
  for(const edge of [-1,1]){
   const band=mesh(rim,new T.TorusGeometry(.174,.0177,9,4,.038),accent,0,0,0)
   band.rotation.z=grip.rotation.z+(edge>0?arc:0)-.019
  }
  if(type!==1){
   box(rim,black,side*.098,.003,-.012,.048,.042,.018)
   for(let j=0;j<(type===3?2:3);j++)box(rim,j===0?accent:0x666a76,side*(.084+j*.014),.004,-.023,.01,.017,.005,.002)
  }
  if(type===2||type===4)box(rim,accent,side*.113,.048,.026,.026,.09,.009).rotation.z=side*-.27
 }
 if(type===1||type===0)oval(rim,panel,0,0,-.027,.046,.046,.014)
 else box(rim,panel,0,0,-.03,type===3?.102:.09,type===5?.041:.057,.024,.011)
 const emblem=mesh(rim,new T.TorusGeometry(.017,.0025,9,type===4?6:28),accent,0,0,-.043,.5)
 box(rim,accent,0,0,-.044,.024,.004,.003)
 for(const x of [-.4773,-.2427])mesh(cab,new T.TorusGeometry(.077,.0024,9,56),accent,x,.882,.385)
 if(style!=='suv')for(const x of [.036,.222,-.682]){
  const z=.485+.115*x*x
  if(type===0||type===1||type===2)mesh(cab,new T.TorusGeometry(.066,.003,9,48),accent,x,.81,z-.024)
  else{
   box(cab,panel,x,.81,z-.041,.153,.127,.025,.018)
   for(let j=-2;j<=2;j++)box(cab,j===0?accent:0x101117,x,.81+j*.021,z-.056,.13,.01,.012)
  }
 }
 const board=group();cab.add(board)
 board.position.set(.503,style==='suv'?.838:.84,.462)
 board.rotation.y=style==='suv'?-.034:style==='hatch'?-.18:-.12
 const w=.37+(Object.keys(themes).indexOf(style)%5)*.017
 box(board,panel,0,0,0,w,.089,.069,.021)
 box(board,accent,0,-.031,-.034,w-.036,.004,.004)
 const badge=document.createElement('canvas');badge.width=512;badge.height=104
 const ctx=badge.getContext('2d')
 ctx.fillStyle='#'+panel.toString(16).padStart(6,'0');ctx.fillRect(0,0,512,104)
 ctx.fillStyle='#'+accent.toString(16).padStart(6,'0');ctx.font='italic bold 60px Arial';ctx.textAlign='center';ctx.fillText(style.toUpperCase()+'  /  '+label,256,74,486)
 const plate=mesh(board,new T.PlaneGeometry(.222,.044),0xffffff,-.053,.005,-.0355)
 plate.rotation.y=Math.PI;plate.material.map=new T.CanvasTexture(badge)
 const ring=(x,y,r,c)=>mesh(board,new T.TorusGeometry(r,.003,8,32),c,x,y,-.04,.6)
 if(type===1||type===2){
  for(const x of type===1?[.126]:[.095,.155]){
   oval(board,black,x,.005,-.035,.029,.029,.006);ring(x,.005,.029,accent)
   for(let k=0;k<5;k++)box(board,accent,x,.005+(k-2)*.009,-.041,.043-.004*Math.abs(k-2),.002,.002)
  }
 }else if(type===3){
  box(board,black,.118,0,-.059,.14,.018,.024)
  for(const x of [.055,.18])box(board,accent,x,0,-.045,.021,.037,.05)
 }else for(let k=0;k<(type===5?8:5);k++){
   const o=box(board,k%3===0?accent:black,.077+k*(type===5?.013:.021),.004,-.036,.009,type===5?.012+k*.005:.041,.006)
   o.rotation.z=type===4?-.48:0
 }
 // Contrasting door inlays.
 for(const side of [-1,1])box(cab,accent,side*.706,.65,.085,.014,.012,.245)
}

export function instruments(style,source){
 const c=document.createElement('canvas');c.width=source.width;c.height=source.height
 const g=c.getContext('2d');g.drawImage(source,0,0)
 const [label,accent,panel,type]=themes[style]||['GT',0x57aaff,0x121a25,4]
 const ink='#'+accent.toString(16).padStart(6,'0')
 g.globalCompositeOperation='source-atop';g.globalAlpha=.3;g.fillStyle='#'+panel.toString(16).padStart(6,'0');g.fillRect(0,0,c.width,c.height);g.globalAlpha=1
 for(const x of [156,612]){
  g.lineWidth=type===3?7:4;g.strokeStyle=ink
  g.setLineDash(type===2||type===4?[9,4]:[])
  g.beginPath();g.arc(x,152,135,2.35,7.07);g.stroke()
  g.fillStyle=ink;g.textAlign='center';g.font='bold 17px Arial';g.fillText(x===156?style.toUpperCase():label.toUpperCase(),x,110,95)
 }
 return c
}
