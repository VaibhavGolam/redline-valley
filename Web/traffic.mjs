import {footprint,collisionCost} from './drive.mjs'
import {coachwork,surface,loft} from './sculpt.mjs'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {pair,swap} from './lod.mjs'
import {L,at,angle,height,grade,ghat} from './track.mjs'
const gap=(a,b)=>ghat?a-b:(a-b+1.5*L)%L-L/2
const paint=[0xb94732,0x38888e,0xf7be46,0xf1e3c7,0x37649c,0x71914e]
export function model(kind,paintOverride){
 const parts=[],body=paintOverride??paint[Math.floor(Math.random()*paint.length)],dark=0x1b2630,glass=0x203747,alloy=0xa8b5bc,amber=0xffab34
 function part(g,c,x,y,z,rot=0){
  g.deleteAttribute("uv");g.rotateZ(rot);g.translate(x,y,z)
  const colors=new Float32Array(g.attributes.position.count*3),color=new T.Color(c)
  for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
  g.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(g.index?g.toNonIndexed():g)
 }
 const box=(c,x,y,z,w,h,d,r=0)=>part(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z)
 const ball=(c,x,y,z,w,h,d)=>part(new T.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z)
 const tyre=(x,z,r,w)=>{
  for(let [radius,width,c] of [[r,w,0x15171b],[r*.61,w+.014,alloy],[r*.52,w+.023,0x343940],[r*.21,w+.034,alloy]])
   part(new T.CylinderGeometry(radius,radius,width,20),c,x,r,z,Math.PI/2)
 }
 if(kind==='scooter'||kind==='bike'){
  for(let z of [-.617,.617])tyre(0,z,.29,.134)
  box(dark,0,.32,0,.29,.14,1.2,.05)
  box(body,0,.56,-.395,.43,.38,.85,.14)
  box(dark,0,.77,-.31,.38,.116,.69,.05)
  box(body,0,.71,.49,.36,.74,.23,.08)
  if(kind==='bike')ball(body,0,.75,.204,.205,.189,.31)
  box(dark,0,1.05,.48,.764,.052,.058)
  ball(0xfff4ce,0,1.03,.604,.104,.092,.061)
  box(0xeb321c,0,.624,-.836,.204,.105,.04)
  ball(body,0,1.116,-.131,.231,.369,.172)
  for(const i of [-1,1]){
   box(dark,i*.169,.588,.082,.135,.543,.177,.06)
   box(dark,i*.169,.774,-.033,.149,.156,.427,.058)
   box(body,i*.225,1.145,.154,.118,.133,.583,.05)
   ball(dark,i*.243,1.08,.444,.07,.066,.093)
  }
  ball(dark,0,1.604,-.078,.177,.197,.185)
  ball(glass,0,1.61,.049,.171,.097,.085)
 }else{
  const truck=kind==='truck',d=5.72
  if(truck){
   // Curved cab-over profile with a raked glass band, visor, step and wheel brows.
   const cloth=Math.random()<.5?0x386967:0x405065
   box(dark,0,.53,-.02,1.64,.25,5.47,.08)
   const shell=(rows,c)=>part(surface(44,(rows.length-1)*2,loft(rows,.325)),c,0,0,0)
   shell([[.42,.83,1.24,2.69],[.53,.96,1.17,2.823],[.83,1.002,1.146,2.844],
    [1.13,1.018,1.14,2.829],[1.27,1.008,1.153,2.808],[1.38,.985,1.17,2.794],
    [1.98,.929,1.215,2.675],[2.123,.923,1.219,2.63],[2.232,.837,1.292,2.529],
    [2.28,.667,1.413,2.381],[2.3,.02,1.88,1.92]],body)
   shell([[1.346,.992,1.267,2.807],[1.396,1,1.246,2.821],[1.899,.965,1.286,2.719],[2.014,.935,1.318,2.682]],glass)
   part(new T.BoxGeometry(.039,.678,.042).rotateX(-.186),dark,0,1.683,2.768)
   for(const i of [-1,1]){
    part(new T.BoxGeometry(.61,.019,.024).rotateZ(.102*i),dark,i*.369,1.405,2.819)
    part(new T.BoxGeometry(.074,.712,.071).rotateX(-.195),body,i*.788,1.682,2.674)
   }
   box(dark,0,2.04,2.672,1.904,.083,.299,.038)
   box(0xe6e8de,0,2.096,2.66,1.84,.052,.268,.024)
   box(dark,0,.921,2.83,1.166,.433,.073,.032)
   for(let j=0;j<5;j++)box(j===4?alloy:0x4c565a,0,.765+j*.08,2.876,1.085,.022,.015)
   box(dark,0,.469,2.799,1.94,.209,.155,.066)
   box(0xffcf54,0,.484,2.887,.409,.106,.02)
   // Painted lorry bed. Raised bows and cinch straps follow the load.
   box(dark,0,.866,-.903,2.102,.186,3.858,.062)
   box(body,0,1.385,-.905,2.043,.878,3.758,.087)
   const tarp=loft([[1.756,1.04,-2.8,.988],[1.867,1.06,-2.814,1.004],
    [2.28,1.035,-2.798,.993],[2.576,.967,-2.737,.939],
    [2.721,.763,-2.671,.867],[2.788,.481,-2.614,.802],[2.806,.017,-2.598,.782]],.28)
   part(surface(56,14,tarp),cloth,0,0,0)
   for(let j=0;j<6;j++){
    const z=-2.42+.61*j
    part(surface(20,1,(u,v)=>{
     const a=Math.PI*u
     return [1.066*Math.cos(a),1.752+1.063*Math.sin(a)**.55,z+.043*v]
    }),0x1d2829,0,0,0)
   }
   for(const y of [1.01,1.72])box(0xfac563,0,y,-.901,2.101,.058,3.849)
   for(const y of [1.18,1.37,1.55])box(0x71442e,0,y,-.907,2.082,.026,3.815)
   for(const x of [-.92,-.37,.37,.92])box(dark,x,1.374,-2.818,.063,.818,.042)
   box(dark,0,.443,-2.795,2.022,.124,.134,.032)
   for(const i of [-1,1]){
    for(const z of [1.886,-1.839]){
     part(surface(18,5,(u,v)=>{
      const a=Math.PI*u,r=.455+.039*Math.sin(Math.PI*v)
      return [i*(.856+.231*v),.415+r*Math.sin(a),z+r*Math.cos(a)]
     }),dark,0,0,0)
     box(dark,i*.966,.321,z-.433,.239,.333,.034)
    }
    box(amber,i*.981,1.306,2.407,.036,.043,.17,.015)
    box(body,i*.973,1.68,1.442,.084,.72,.109)
    box(alloy,i*1.017,1.169,1.561,.024,.041,.157)
    box(amber,i*.755,2.103,2.8,.221,.053,.064,.019)
    box(dark,i*1.047,1.813,2.34,.347,.035,.047)
    box(dark,i*1.173,1.672,2.344,.148,.312,.102,.048)
    box(alloy,i*1.174,1.677,2.286,.126,.266,.027,.013)
    box(alloy,i*.896,.526,-.074,.224,.446,1.308,.092)
    for(let k=0;k<7;k++)box(dark,i*1.048,1.361,-2.73+.611*k,.042,.821,.056)
    for(let k=0;k<3;k++)box(amber,i*1.059,.881,.884-k*1.795,.023,.062,.116)
    box(0x111721,i*.755,.7,2.797,.391,.227,.13,.062)
    box(amber,i*.919,.697,2.867,.049,.117,.041)
    box(0xf33723,i*.717,.678,-2.837,.306,.156,.061,.029)
    box(0xfff2be,i*.717,.694,2.856,.25,.135,.057,.026)
    for(const k of [-1,1])tyre(i*.955,k*d*.322,.405,.236)
   }
   box(0xffd367,0,.598,-2.837,.419,.119,.033)
  }else{
   const tall=Math.random()<.45
   coachwork((g,c)=>{
    const pos=g.attributes.position
    for(let k=0;k<pos.count;k++){
     const t=Math.max(0,pos.getY(k)-.91)
     pos.setXYZ(k,pos.getX(k)*.921,pos.getY(k)+(tall?.035:-.055)*t,pos.getZ(k)*.916-.05*t)
    }
    part(g,c,0,0,0)
   },{paint:body,trim:dark,glass,chrome:0xbbc3c8},true,tall?'hatch':'sedan')
   box(dark,0,.492,1.921,.762,.196,.056,.026)
   box(0xe8e5ca,0,.599,1.949,.376,.082,.03)
   box(0xffd367,0,.65,-1.957,.408,.111,.03)
   for(const i of [-1,1]){
    for(const z of [-1.34,1.31]){
     tyre(i*.745,z*.916,.326,.219)
     for(let j=0;j<5;j++)part(new T.BoxGeometry(.019,.028,.307).rotateX(j*Math.PI/5),dark,i*.868,.326,z*.916)
    }
    // Wrap the light lenses around the same superellipse as the body.
    for(const end of [-1,1]){
     function lens(color,w,h,depth){
      part(surface(16,6,(u,v)=>{
       const a=u*2-1,b=v*2-1
       const x=.54+w*a*(1-.18*b**4),y=.722+h*b*(1-.25*a**4)
       const f=(1-(x/.872)**3.92)**.255
       const z=-.034+end*(1.911*f+depth-(y-.722)*(end>0?.45:.2))
       return [i*x,y,z]
      }),color,0,0,0)
     }
     lens(dark,.197,.09,.018)
     lens(end>0?0xfff4db:0xbe2026,.178,.065,.033)
     lens(end>0?0xffeca8:0xf74a2f,.155,.019,.039)
    }
    ball(dark,i*.843,1.016,.625,.088,.029,.037)
    ball(body,i*.919,1.047,.618,.099,.057,.082)
    ball(glass,i*.924,1.046,.569,.087,.048,.038)
    for(const z of [-.729,.062])box(alloy,i*.878,.819,z,.024,.027,.135,.012)
    box(dark,i*.873,.287,0,.04,.081,1.573,.019)
    box(alloy,i*.892,.263,0,.012,.011,1.537)
    box(dark,i*.875,.626,-.162,.007,.597,.009)
    box(dark,i*.573,.392,1.86,.286,.078,.041,.02)
    box(0xfff4dc,i*.568,.397,1.885,.19,.016,.018)
    if(tall)box(dark,i*.521,1.594,-.746,.051,.06,1.321,.024)
    else part(new T.CylinderGeometry(.035,.035,.171,12).rotateX(Math.PI/2),alloy,i*.568,.241,-1.836)
   }
   if(tall)box(body,0,1.491,-1.582,1.252,.064,.219,.03)
   else box(body,0,.933,-1.726,1.29,.065,.218,.032)
  }
 }
 const g=pair(mergeGeometries(parts))
 parts.forEach(part=>part.dispose())
 const mesh=new T.Mesh(g,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:32,specular:0x323638}))
 const truck=kind==='truck',car=kind==='car'
 for(const [name,color,front] of [['brakes',0xff2410,false],['beams',0xffefbc,true]]){
  const m=new T.MeshBasicMaterial({color})
  const pair=new T.Group();mesh.add(pair);pair.name=name
  for(const sign of (car||truck?[-1,1]:[0])){
   const lamp=new T.Mesh(new T.SphereGeometry(1,12,6),m)
   lamp.scale.set(car?.116:truck?.127:.075,car?.035:.049,car?.017:.028)
   if(car)lamp.rotation.y=sign*(front?1:-1)*.51
   lamp.position.set(sign*(truck?.717:front?.532:.548),truck?.68:car?.72:front?1.03:.624,truck?(front?2.886:-2.886):car?(front?1.836:-1.893):front?.66:-.865)
   pair.add(lamp)
  }
 }
 return mesh
}

export function horn(ctx,kind='car',level=.15,pan=0){
 if(!ctx||ctx.state!=='running')return
 const t=ctx.currentTime,amp=ctx.createGain(),stereo=ctx.createStereoPanner()
 stereo.pan.value=T.MathUtils.clamp(pan,-1,1)
 const base=kind==='truck'?223:kind==='car'?395:537
 const duration=kind==='truck'?.42:.23
 amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(level,t+.015)
 amp.gain.setTargetAtTime(0,t+duration,.022)
 amp.connect(stereo);stereo.connect(ctx.destination)
 for(const factor of [1,1.217]){
  const tone=ctx.createOscillator();tone.type='triangle'
  tone.frequency.setValueAtTime(base*factor,t);tone.frequency.linearRampToValueAtTime((base-8)*factor,t+duration)
  tone.connect(amp);tone.start(t);tone.stop(t+duration+.16)
 }
}
export function traffic(scene){
 let fleet=[]
 let hornDelay=0,decision=0
 const aheadOf=(f,b)=>gap(b.s,f.s)*f.dir
 function plan(p,playerV){
  const [width,length]=footprint(p)
  const player={s:p.s,lane:p.side??2.15,width,length,v:Math.abs(playerV),dir:playerV<0?-1:1}
  const all=[...fleet,player]
  for(const f of fleet){
   const d=f.dir
   const bend=Math.abs(Math.sin(angle(f.s+5*d)-angle(f.s+29*d)))
   f.limit=Math.min(f.cruise,Math.sqrt(110/(bend+.08)))
   if(f.pass){
    if(f.pass.player)f.pass.lead=player
    const gapToLead=aheadOf(f,f.pass.lead)
    const clear=all.every(b=>b===f||Math.abs(b.lane-f.home)>b.width+f.width+.32||Math.abs(aheadOf(f,b))>f.length+b.length+3)
    const danger=all.some(b=>b!==f&&b.dir!==d&&Math.abs(b.lane-f.pass.lane)<b.width+f.width+.32&&aheadOf(f,b)>0&&aheadOf(f,b)<36)
    if(clear&&(gapToLead< -6||danger||gapToLead>34))f.pass=null
    else if(danger&&gapToLead>5)f.limit=0
    continue
   }
   if(bend>.34&&f.v>2)continue
   let lead,dist=27
   for(const b of all){
    const z=aheadOf(f,b)
    if(b!==f&&b.dir===d&&z>0&&z<dist&&Math.abs(b.lane-f.lane)<f.width+b.width+.4){lead=b;dist=z}
   }
   if(!lead||lead.pass||f.cruise-lead.v<2.1||dist<3.4)continue
   if(f.kind==='truck'&&lead.v>2)continue
   const lane=d*(lead.lane*d-lead.width-f.width-.73)
   const seconds=(dist+9)/(f.cruise+2-lead.v)+1+(f.v<3?1.35:0)
   if(seconds>8)continue
   const safe=all.every(b=>{
    if(b===f||b===lead)return true
    const z=aheadOf(f,b)
    if(b.pass&&Math.abs(z)<70)return false
    if(b.dir!==d)return z< -8||z>(f.cruise+2+b.v)*seconds+14||Math.abs(b.lane-lane)>b.width+f.width+.62
    return z< -12||z>dist+26||Math.abs(b.lane-lane)>b.width+f.width+.5&&z<dist
   })
   if(safe)f.pass={lane,lead,player:lead===player}
  }
 }
 const types=['car','scooter','truck','bike','car']
 for(const dir of [1,-1])for(let i=0;i<13;i++){
  const kind=i<4?types[i]:types[Math.floor(Math.random()*types.length)]
  const mesh=model(kind);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)
  const small=kind==='scooter'||kind==='bike',truck=kind==='truck'
  const lane=dir*(small?3.22:2.23)
  const start=(dir===1?-17:46)+(ghat?1540:L)*i/13+(i?Math.random()*48-24:0)
  const cruise=(truck?8:small?10:12)+Math.random()*4
  fleet.push({pass:null,limit:cruise,braking:false,kind,mesh,dir,lane,home:lane,cruise,s:start,initial:start,v:cruise,width:small?.38:truck?1.07:.89,length:small?.87:truck?2.87:1.93})
 }
 const allCars=fleet
 function density(count,p){
  const before=new Set(fleet)
  for(const f of allCars)f.mesh.visible=false
  fleet=allCars.filter((f,i)=>count===26||count===12&&i%13%2===0&&i%13<12)
  for(const f of allCars)f.pass=null
  if(!p)return
  // Vehicles switched on mid-drive join clear of the player and each other.
  const span=ghat?1540:L,placed=fleet.filter(f=>before.has(f))
  for(const f of fleet){
   if(before.has(f))continue
   const from=gap(f.s,p.s)
   for(let k=0;k<span/10;k++){
    const d=((from+k*10+span/2)%span+span)%span-span/2
    f.s=ghat?p.s+d:(p.s+d+L)%L
    if(Math.abs(d)>60&&placed.every(o=>o.dir!==f.dir||Math.abs(gap(o.s,f.s))>14))break
   }
   f.v=f.cruise;f.lane=f.home;placed.push(f)
  }
 }
 function reset(offset=0){
  decision=hornDelay=0
  for(const f of fleet){f.pass=null;f.s=offset+f.initial;f.v=f.cruise;f.lane=f.home}
 }
 function update(p,dt,ctx){
  const [width,length]=footprint(p)
  const road=angle(p.s),align=Math.cos(p.a-road)
  const playerV=p.v*align-p.lat*Math.sin(p.a-road)
  decision-=dt;hornDelay-=dt
  if(decision<=0){plan(p,playerV);decision=.16}
  for(const f of fleet){
   const ahead=gap(p.s,f.s)*f.dir,dy=(p.side??2.15)-f.lane
   let target=(f.limit+(f.pass&&f.limit>0?2:0))*(1-.16*(p.wet||0))
   for(const b of fleet){
    if(b.dir!==f.dir||b===f||Math.abs(f.lane-b.lane)>f.width+b.width+.31)continue
    const space=gap(b.s,f.s)*f.dir-f.length-b.length
    if(space>-3&&space<34)target=Math.min(target,Math.max(0,b.v+(space-3-.91*f.v)*.91))
   }
   const close=ahead>-4&&ahead<35&&Math.abs(dy)<f.width+width+.48
   const opposing=f.dir*playerV<-.4
   if(close&&ahead>0&&!opposing)target=Math.min(target,Math.max(0,(ahead-f.length-4)*.8))
   const wanted=f.pass?f.pass.lane:close&&opposing?f.dir*(4.64-f.width):f.home
   const change=T.MathUtils.clamp((wanted-f.lane)*2.1,-2.2,2.2)
   f.lane+=change*dt;f.turn=Math.atan2(change*f.dir,Math.max(f.v,6))
   f.braking=target<f.v-.72||target<.4
   if(hornDelay<=0&&p.time&&Math.abs(ahead)<32&&((close&&ahead>2&&ahead<15&&(opposing||f.v-playerV*f.dir>4))||(f.pass?.player&&ahead>5&&ahead<17))){
    horn(ctx,f.kind,.105/(1+Math.abs(ahead)*.045),dy*.25);hornDelay=4+Math.random()*3
   }
   f.v+=T.MathUtils.clamp(target-f.v,-10*dt,2.7*dt)
   if(ghat){f.s+=dt*f.v*f.dir;if(Math.abs(f.s-p.s)>770){f.s+=1540*Math.round((p.s-f.s)/1540);f.pass=null;f.lane=f.home}}else f.s=(f.s+dt*f.v*f.dir+L)%L
   const dist=gap(f.s,p.s)
   if(Math.abs(dist)<f.length+length&&Math.abs(dy)<f.width+width){
    const relative=Math.abs(playerV-f.dir*f.v)
    const end=dist*Math.cos(p.a-angle(p.s))>0?1:-1
    const side=(dy>0?-1:1)*(Math.cos(p.a-angle(p.s))>0?1:-1)
    if(!p.cooldown&&relative>1){
     const force=Math.min(1,relative/21)
     p.contact={side,end,force,impact:relative,x:p.x,z:p.z,a:p.a}
     p.dents[(side>0?2:0)+(end>0?1:0)]=Math.min(1,p.dents[(side>0?2:0)+(end>0?1:0)]+force*.66)
     p.cooldown=.55
     const initial=Math.abs(p.v);collisionCost(p,relative);if(opposing)p.v*=.76;p.lost=Math.round((initial-Math.abs(p.v))*3.6)
    }
    // Keep following impacts longitudinal, with a small buffer at the bumper.
    const overlap=f.length+length-Math.abs(dist)
    if(!opposing&&overlap<f.width+width-Math.abs(dy)){
     if(dist*f.dir>0){
      const correction=-Math.sign(dist)*overlap
      p.x+=Math.sin(road)*correction;p.z+=Math.cos(road)*correction
      p.s=ghat?T.MathUtils.clamp(p.s+correction,0,L):(p.s+correction+L)%L;p.travel=ghat?p.s:p.travel+correction
      p.v=Math.sign(p.v)*Math.min(Math.abs(p.v),f.v)
     }else{
      f.s=p.s-f.dir*(f.length+length+.02);if(!ghat)f.s=(f.s+L)%L
      f.v=Math.min(f.v,Math.abs(playerV))
     }
     continue
    }
    // Separate towards the open lane so a collision cannot trap the player.
    const n=Math.abs(dy)>.12&&Math.abs(f.lane+Math.sign(dy)*(f.width+1))<3.92?Math.sign(dy):-f.dir
    const depth=f.lane+n*(f.width+width+.005)-(p.side??2.15)
    const correction=T.MathUtils.clamp(depth,-4*dt,4*dt)
    f.lane=T.MathUtils.clamp(f.lane-(depth-correction),-4.83+f.width,4.83-f.width)
    const a=angle(p.s)
    p.x+=correction*Math.cos(a);p.z-=correction*Math.sin(a)
    p.side=(p.side??2.15)+correction
   }
  }
 }
 function draw(p,night=0){
  for(const f of fleet){
   f.mesh.visible=Math.abs(gap(f.s,p.s))<230
   if(!f.mesh.visible)continue
   swap(f.mesh,Math.abs(gap(f.s,p.s)),24)
   const [x,z]=at(f.s),a=angle(f.s)
   f.mesh.position.set(x+f.lane*Math.cos(a),height(f.s),z-f.lane*Math.sin(a))
   f.mesh.rotation.order="YXZ";f.mesh.rotation.x=-f.dir*Math.atan(grade(f.s));f.mesh.rotation.y=a+(f.dir<0?Math.PI:0)+(f.turn||0)
   f.mesh.children[0].visible=f.braking||night>.32
   f.mesh.children[0].children[0].material.color.setHex(f.braking?0xff3419:0xac1608)
   f.mesh.children[1].visible=night>.25
  }
 }
 return {reset,update,draw,density,get fleet(){return fleet}}
}
