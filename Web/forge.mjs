import {hollow} from './cabin.mjs'
import * as T from 'three'
import {fleet} from './fleet.mjs'
import {surface,curve,openWells} from './sculpt.mjs'
import {optic,roadWheel} from './classic.mjs'
import {canvas} from './world.mjs'
import {combine} from './workshop.mjs'
const {PI,sin,cos,abs,sign,max,min,hypot,exp}=Math
const mix=T.MathUtils.lerp,clamp=T.MathUtils.clamp
const edge=(k,n)=>max(0,1-min(1,abs(k))**n)**(1/n)
// Monotone cubic through [position, value...] rows, so creases never overshoot.
function spline(rows){
 const n=rows.length,slope=rows.map(()=>[])
 const width=rows[0].length-1
 for(let k=1;k<=width;k++){
  const d=rows.slice(1).map((r,i)=>(r[k]-rows[i][k])/(r[0]-rows[i][0]))
  rows.forEach((_,i)=>slope[i][k]=i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]))
 }
 return (x,k=1)=>{
  x=clamp(x,rows[0][0],rows[n-1][0])
  let i=0;while(i<n-2&&x>rows[i+1][0])i++
  const [a,b]=[rows[i],rows[i+1]],h=b[0]-a[0],t=(x-a[0])/h
  return a[k]*(1+2*t)*(1-t)**2+b[k]*t*t*(3-2*t)+h*(slope[i][k]*t*(1-t)**2-slope[i+1][k]*t*t*(1-t))
 }
}
export function forge(id,{root,shell,outside:o,mesh,oval,box,ring,panel,materials,tyres,bulbs,lights,rear}){
 const c=fleet[id],{paint,trim,glass,chrome}=materials
 const {w,f,b,axles,bottom,r,crown,plan,cabin:g}=c
 paint.color.set(c.colour);bulbs.side=lights.side=T.DoubleSide
 const solid=(color,more={})=>new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.4,...more})
 const dark=solid(0x090b0f,{roughness:.55}),amber=solid(0xff8a2a,{roughness:.2}),ruby=solid(0x76050f,{roughness:.16}),steel=solid(0xc3c9d0,{metalness:.55,roughness:.24}),rubber=solid(0x111318,{roughness:.85})
 const second=paint.clone();second.onBeforeCompile=paint.onBeforeCompile
 const add=(q,m)=>mesh(o,q,m,0,0,0)
 const block=(m,...v)=>box(o,m,...v)
 const line=(m,rad,fn,n=30)=>add(curve(Array.from({length:n+1},(_,i)=>fn(i/n)),rad),m)
 const top=spline(c.top),side0=spline(c.sides)
 const R=.337*c.wheel,open=R+.05
 const flare=(y,z)=>c.flare*exp(-((min(abs(z-axles[0]),abs(z-axles[1]))/.56)**4))*T.MathUtils.smoothstep(y,bottom,bottom+.2)*(1-T.MathUtils.smoothstep(y,R+.3,R+.58))
 const profile=q=>[w+side0(q,1),b+side0(q,2),f+side0(q,3)]
 const share=(y,z)=>clamp((y-bottom)/(top(z)-r-bottom),0,1)
 // Points on the finished sheet metal: nose and tail, flanks, bonnet and deck.
 function end(e,x,y,d=0){
  // The shoulder drops towards the bumper, so settle height and depth together.
  let z=e>0?f:b
  for(let i=0;i<9;i++){
   const [W,B,F]=profile(share(y,z))
   z=(z+(F+B)/2+e*(F-B)/2*edge(x/W,plan[+(e>0)]))/2
  }
  return [x,y,z+e*d]
 }
 function flank(z,y,s,d=0){
  const [W,B,F]=profile(share(y,z)),k=(2*z-B-F)/(F-B)
  return [s*(W*edge(k,plan[+(k>0)])+flare(y,z)+d),y,z]
 }
 function deck(x,z,d=0){
  const [W,B,F]=profile(1),k=(2*z-B-F)/(F-B-2*r),n=plan[+(k>0)]
  const s=min(1,(abs(x/(W-r))**n+abs(k)**n)**(1/n))
  return [x,top(z)+crown*(1-s*s)+d,z]
 }
 const hull=add(openWells(surface(300,84,(u,v)=>{
  const a=2*PI*u,n=plan[+(cos(a)>0)],m=(abs(sin(a))**n+abs(cos(a))**n)**(-1/n),kx=sin(a)*m,kz=cos(a)*m
  if(v<.62){
   const q=v/.62,[W,B,F]=profile(q),z=(F+B)/2+kz*(F-B)/2,y=bottom+q*(top(z)-r-bottom)
   return [kx*W+sign(kx)*abs(kx)**4*flare(y,z),y,z]
  }
  const [W,B,F]=profile(1)
  if(v<.76){
   const t=(v-.62)/.14*PI/2,i=r*(1-cos(t)),z=(F+B)/2+kz*((F-B)/2-i)
   return [kx*(W-i),top(z)-r+r*sin(t),z]
  }
  const s=1-(v-.76)/.24,z=(F+B)/2+kz*((F-B)/2-r)*s
  return [kx*(W-r)*s,top(z)+crown*(1-s*s),z]
 }),add,trim,true,R,R+.042,axles),paint)
 hollow(hull,g)
 block(dark,0,bottom+.1,(f+b)/2,w*1.42,.19,f-b-.34)
 // Tapered greenhouse, roof cap, and glazing that follows both curves.
 const tall=g.roof-g.belt
 const canopy=v=>[mix(g.wide[0],g.wide[1],v)+.016*sin(PI*v),mix(g.base[0],g.peak[0],v),mix(g.base[1],g.peak[1],v)]
 const glassEnd=(e,x,v,d)=>{const [W,B,F]=canopy(v);return [x*W,g.belt+tall*v,(F+B)/2+e*((F-B)/2*edge(x,g.n)+d)]}
 const glassSide=(z,v,s,d)=>{const [W,B,F]=canopy(v);return [s*(W*edge((2*z-B-F)/(F-B),g.n)+d),g.belt+tall*v,z]}
 const roofPaint=['pravas','chimni','taxi'].includes(id)?second:paint
 if(roofPaint===second)second.color.set(id==='taxi'?0xf4b414:0xf5efdf)
 const ringAt=(a)=>{const m=(abs(sin(a))**g.n+abs(cos(a))**g.n)**(-1/g.n);return [sin(a)*m,cos(a)*m]}
 const pillar=id==='bijli'||id==='vayu'?dark:roofPaint
 add(surface(200,22,(u,v)=>{const [x,z]=ringAt(2*PI*u),[W,B,F]=canopy(v);return [x*W,g.belt+tall*v,(F+B)/2+z*(F-B)/2]}),pillar)
 const cap=c.heavy?.045:.055
 add(surface(200,20,(u,v)=>{
  const [x,z]=ringAt(2*PI*u),[W,B,F]=canopy(1),t=v<.4?v/.4*PI/2:PI/2,i=cap*(1-cos(t)),s=v<.4?1:1-(v-.4)/.6
  return [x*(W-i)*s,g.roof+cap*sin(t)*.8+(1-s*s)*.03,(F+B)/2+z*((F-B)/2-i)*s]
 }),id==='bijli'?glass:roofPaint)
 function pane(fn,m=glass,seal=.011){
  add(surface(36,18,fn),m)
  if(seal)for(const k of [0,1]){line(dark,seal,t=>fn(t,k),22);line(dark,seal,t=>fn(k,t),16)}
 }
 const lowV=c.heavy?.21:.16,highV=c.heavy?.855:.91
 pane((u,t)=>glassEnd(1,(2*u-1)*(.87-.02*(2*t-1)**6),mix(lowV,highV+.02,t),.007))
 pane((u,t)=>glassEnd(-1,(2*u-1)*(g.rear||.84),mix(lowV+.03,highV,t),.007))
 for(const s of [-1,1]){
  const bounds=v=>{const [,B,F]=canopy(v);return [B+g.quarter*(1-v*.35)+.09,F-(c.heavy?.13:.2)-.1*(1-v)]}
  const cuts=[...(g.extra?[g.extra]:[]),...(g.split===null?[]:[g.split])]
  for(let i=0;i<=cuts.length;i++)pane((u,t)=>{
   const v=mix(lowV,highV,t),[B,F]=bounds(v)
   return glassSide(mix(i?cuts[i-1]+.035:B,i<cuts.length?cuts[i]-.035:F,u),v,s,.007)
  })
  line(id==='rudra'||id==='taxi'||id==='pravas'?chrome:trim,.009,t=>glassSide(mix(...bounds(.04),t),.05,s,.008))
 }
 // Doors, handles, sills and rolled arch lips.
 const doorBack=g.split===null?-.62:g.split-.035,doorFront=min(axles[1]-open-.1,g.base[1]-.12)
 const shut=[doorBack,doorFront,...(g.split===null||id==='bhaar'?[]:[max(axles[0]+open*.72,g.base[0]+.2)])]
 const beltY=z=>top(z)-r-.01
 for(const s of [-1,1]){
  for(const z of shut)line(dark,.0042,t=>{const y=mix(z<axles[0]+open?R+.36:bottom+.12,beltY(z),t);return flank(z,y,s,.001)})
  line(dark,.004,t=>flank(mix(shut.at(-1),doorFront,t),bottom+.12,s,.001))
  for(const z of g.split===null?[doorBack+.16]:[doorBack+.16,shut[2]+.13].filter(z=>z)){
   const [x,y]=flank(z,beltY(z)-.075,s)
   if(id==='bijli'||id==='vayu')block(dark,x,y,z,.012,.026,.15)
   else{block(dark,x-s*.004,y-.004,z,.02,.045,.14);block(c.heavy||id==='toofan'?dark:chrome,x+s*.014,y+.006,z,.016,.018,.15)}
  }
  block(c.heavy?rubber:dark,s*(w-.035),bottom+.045,(axles[0]+axles[1])/2,.09,.08,axles[1]-axles[0]-2*open)
  const lip=c.heavy&&id!=='pravas'
  for(const a of axles){
   line(lip?rubber:paint,lip?.045:.012,t=>{
    const rad=open+(lip?.03:0),z=a+rad*cos(PI*(1.06*t-.03)),y=R+rad*sin(PI*(1.06*t-.03))
    return flank(z,y,s,lip?.012:0)
   },36)
   box(o,dark,s*(w-.42),R+.12,a,.08,.56,.8)
  }
  block(amber,...flank(axles[1]-open-.05,R+.27,s,.003),.012,.03,.07)
 }
 // Lift a point along the local normal, so lamps stay proud on steep corners.
 function raised(e,x,y,d){
  const h=.004,[,,z]=end(e,x,y),slope=(a,b)=>clamp((a-b)/(2*h),-5,5)
  const gx=slope(end(e,x+h,y)[2],end(e,x-h,y)[2]),gy=slope(end(e,x,y+h)[2],end(e,x,y-h)[2]),n=d*e/hypot(1,gx,gy)
  return [x-gx*n,y-gy*n,z+n]
 }
 // A patch moulded to the nose (e=1) or tail (e=-1), given in metres.
 function patch(e,m,d,cx,cy,hw,hh,{round=.1,power=8,lean=0,rise=0,disc=false}={}){
  const shape=surface(48,18,(u,v)=>{
   let x=2*u-1,y=2*v-1
   if(disc)[x,y]=[x*Math.sqrt(1-y*y/2),y*Math.sqrt(1-x*x/2)]
   else[x,y]=[x*(1-round*y**power),y*(1-round*x**power)]
   return raised(e,cx+x*hw+y*lean*sign(cx||1),cy+y*hh+x*rise*sign(cx||1),d+.004)
  }),pos=shape.attributes.position,uv=[]
  for(let i=0;i<pos.count;i++)uv.push(.5+(pos.getX(i)-cx)/(2*hw),.5+(pos.getY(i)-cy)/(2*hh))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return add(shape,m)
 }
 const pair=fn=>{for(const s of [-1,1])fn(s)}
 const lens=optic(bulbs)
 function roundLamp(x,y,rad,rim=chrome,proud=.012){
  pair(s=>{
   const [,,z]=end(1,s*x,y),pod=new T.Group();o.add(pod);pod.position.set(s*x,y,z+proud);pod.rotation.y=s*.1
   mesh(pod,new T.CylinderGeometry(rad*1.12,rad*1.16,.12,40),dark,0,0,-.05).rotation.x=PI/2
   mesh(pod,new T.CircleGeometry(rad,40),lens,0,0,.014)
   ring(pod,rim,0,0,.014,rad*1.04,rad*.09)
  })
 }
 function roundTail(x,y,rad){
  pair(s=>{
   const [,,z]=end(-1,s*x,y),pod=new T.Group();o.add(pod);pod.position.set(s*x,y,z-.012);pod.rotation.y=-s*.1
   ring(pod,chrome,0,0,0,rad*1.05,rad*.11);oval(pod,ruby,0,0,.006,rad,rad,.022)
   ring(pod,lights,0,0,-.014,rad*.66,rad*.13);oval(pod,lights,0,0,-.012,rad*.25,rad*.25,.012)
  })
 }
 function slats(cx,y0,y1,hw,n,m=trim){for(let i=0;i<n;i++)patch(1,m,.016,cx,mix(y0,y1,(i+.5)/n),hw,.006,{round:0})}
 function bumper(e,y,m=chrome,hw=w*.93,h=.05){
  patch(e,m,.06,0,y,hw,h,{round:.05});patch(e,dark,.052,0,y-h,hw,.012,{round:0})
  pair(s=>block(m,s*(w-.02),y,end(e,s*w*.9,y)[2]-e*.05,.07,h*1.9,.3))
 }
 function splitter(m=dark){
  line(m,.022,t=>{const x=(t*2-1)*w*.86,[,,z]=end(1,x,bottom+.03);return [x,bottom+.005,z+.035]},44)
 }
 function diffuser(){
  patch(-1,dark,.006,0,bottom+.1,w*.62,.1,{round:.08})
  for(let i=-3;i<=3;i++)block(dark,i*.15,bottom+.05,b+.03,.014,.13,.2)
 }
 const wing=new T.Group();o.add(wing);o.userData.factoryWing=wing
 function aerofoil(y,z,half,post,m=paint,chord=.25){
  mesh(wing,surface(44,10,(u,v)=>{const x=2*u-1,a=v*2*PI;return [x*half,y+.018*sin(a)+.03*x**6-.02*cos(a),z+chord/2*cos(a)]}),m,0,0,0)
  pair(s=>{
   box(wing,m,s*half,y+.02,z,.022,.13,chord+.05)
   const base=deck(s*post,z)[1];box(wing,dark,s*post,(y+base)/2-.01,z+.02,.03,y-base+.04,.13)
  })
 }
 const lipWing=(z,h=.03)=>mesh(wing,curve(Array.from({length:25},(_,i)=>{const x=(i/12-1)*w*.8;return deck(x,z+.06*(x/w)**4,h*.4)}),h),paint,0,0,0)
 const script=(text,y,wide=.32,e=-1,ink='#ffffff',back='#10131a')=>{
  const q=canvas(512,96);q.fillStyle=back;q.fillRect(0,0,512,96);q.fillStyle=ink;q.textAlign='center';q.font='italic 900 72px Arial';q.fillText(text,256,74,480)
  const m=panel(o,q,0,y,end(e,0,y,.012)[2],wide,wide*.1875);if(e>0)m.rotation.y=0
 }
 const stripe=(m,x,hw,z0,z1)=>add(surface(8,60,(u,v)=>deck(x+(2*u-1)*hw,mix(z0,z1,v),.0045)),m)
 const roofStripe=(m,x,hw)=>add(surface(6,30,(u,v)=>{
  const [,B,F]=canopy(1),z=mix(B+.05,F-.05,v);return [x+(2*u-1)*hw,g.roof+cap*.8+.0345*(1-((2*z-B-F)/(F-B))**2)+.003,z]
 }),m)
 let plate=[.45,.6],wheelStyle={n:c.spokes[0],tint:c.spokes[1],twist:c.spokes[2]}
 const roofTop=g.roof+cap*.8+.03
 function rack(z0,z1,half,h=.1,m=dark){
  pair(s=>{
   line(m,.016,t=>[s*half,roofTop+h,mix(z0,z1,t)])
   for(const z of [z0,(z0+z1)/2,z1])block(m,s*half,roofTop+h/2-.02,z,.03,h+.04,.03)
  })
  for(let i=0;i<5;i++)block(m,0,roofTop+h,mix(z0,z1,i/4),half*2,.022,.03)
 }
 ;({
  vayu(){
   pair(s=>{
    patch(1,dark,.004,s*.66,.47,.2,.05,{rise:.045});patch(1,bulbs,.01,s*.66,.485,.17,.011,{rise:.045,round:0})
    for(const x of [.58,.68,.78])patch(1,lens,.009,s*x,.45+(x-.66)*.23,.034,.021)
    patch(1,dark,.004,s*.62,.27,.23,.07,{round:.16,lean:.03});patch(1,paint,.02,s*.6,.27,.012,.07,{round:0})
    // Tall intake behind the door and a blade across it.
    add(surface(16,16,(u,v)=>{const y=mix(.36,.74,v);return flank(mix(-.92+.24*v,-.6+.1*v,u),y,s,.004)}),dark)
    add(surface(20,8,(u,v)=>deck(s*mix(.16,.44,u),mix(1.5,1.72,v),.004)),dark)
   })
   for(let i=0;i<6;i++){const z=-1.72+i*.1;add(surface(20,4,(u,v)=>deck((2*u-1)*(.4-.015*i),z+.05*v,.004+.026*v)),dark)}
   patch(-1,dark,.005,0,.63,w*.84,.085,{round:.05});patch(-1,lights,.014,0,.67,w*.8,.013,{round:0})
   pair(s=>{patch(-1,lights,.014,s*.68,.62,.16,.007,{round:0})})
   aerofoil(1.09,-1.98,.88,.52,dark,.27);splitter();diffuser();script('VAYU',.745,.24);plate=[.34,.43]
  },
  rudra(){
   patch(1,dark,.006,0,.66,w*.88,.115,{round:.05});slats(0,.57,.75,w*.5,6,steel)
   roundLamp(.76,.66,.082);roundLamp(.555,.66,.07);bumper(1,.44);bumper(-1,.47)
   patch(1,dark,.005,0,.29,.55,.05);patch(-1,dark,.006,0,.73,w*.86,.09,{round:.04})
   pair(s=>{for(const x of [.42,.55,.68])patch(-1,lights,.016,s*x,.73,.045,.068,{round:.05});patch(1,amber,.01,s*.72,.29,.07,.024)})
   const cream=solid(0xf2e8cc,{roughness:.25})
   for(const x of [-.19,.19]){stripe(cream,x,.105,1.0,2.24);roofStripe(cream,x,.105);stripe(cream,x,.105,-2.24,-2.02)}
   add(surface(24,14,(u,v)=>{const x=(2*u-1)*.29,z=mix(1.18,1.74,v),p=deck(x,z);return [p[0],p[1]+.075*(1-(2*u-1)**6)*sin(PI*min(1,.25+v*.75))**.6,z]}),paint)
   block(dark,0,deck(0,1.74)[1]+.03,1.725,.44,.036,.04)
   lipWing(-2.13,.032);script('RUDRA',.765,.26);plate=[.3,.625]
   pair(s=>add(surface(10,10,(u,v)=>flank(mix(-1.0+.12*v,-.78+.06*v,u),mix(.66,.8,v),s,.004)),dark))
  },
  toofan(){
   pair(s=>{
    patch(1,dark,.005,s*.64,.63,.21,.07,{rise:.018,round:.14});patch(1,chrome,.008,s*.64,.63,.19,.058,{rise:.018,round:.16})
    for(const x of [.55,.71])patch(1,lens,.013,s*x,.63+(x-.64)*.1,.052,.05,{disc:true})
    patch(1,dark,.005,s*.66,.33,.15,.075,{round:.12});patch(1,bulbs,.012,s*.66,.33,.045,.045,{disc:true})
    patch(-1,ruby,.006,s*.66,.79,.2,.07,{round:.13});patch(-1,lights,.012,s*.7,.79,.12,.045,{round:.14});patch(-1,steel,.013,s*.51,.77,.045,.03)
    // Layered rally graphic along the doors.
    const teal=solid(0x0aa3a0,{roughness:.25}),red=solid(0xe1262f,{roughness:.25}),navy=solid(0x16275f,{roughness:.25})
    for(const [m,y,h] of [[navy,.52,.045],[teal,.6,.03],[red,.655,.018]])add(surface(60,3,(u,v)=>{const z=mix(axles[0]+open+.03,axles[1]-open-.03,u);return flank(z,y+(2*v-1)*h+.1*(-z/2.6)**3+.03*z,s,.0035)}),m)
    block(rubber,s*.76,.27,axles[0]-.45,.23,.3,.014)
   })
   patch(1,dark,.005,0,.62,.36,.055,{round:.1});slats(0,.575,.665,.33,3);patch(1,dark,.005,0,.36,.44,.1,{round:.09});slats(0,.28,.44,.4,4)
   add(surface(24,14,(u,v)=>{const x=(2*u-1)*.27,z=mix(1.05,1.5,v),p=deck(x,z);return [p[0],p[1]+.09*(1-(2*u-1)**6)*min(1,.2+v),z]}),paint)
   block(dark,0,deck(0,1.5)[1]+.045,1.495,.44,.055,.02)
   aerofoil(1.29,-2.0,.78,.6,paint,.27);splitter();diffuser();script('TOOFAN RS',.84,.32);plate=[.5,.62]
   for(const x of [-.5,-.17,.17,.5])block(dark,x*.7,g.roof+.05,g.peak[0]+.06,.03,.07,.12)
  },
  bijli(){
   patch(1,dark,.004,0,.58,w*.82,.03,{round:.06});patch(1,bulbs,.011,0,.592,w*.8,.0085,{round:0})
   pair(s=>{patch(1,lens,.01,s*.66,.565,.11,.017);patch(1,dark,.004,s*.68,.32,.11,.09,{round:.18,lean:.02})})
   patch(1,dark,.004,0,.29,.46,.05,{round:.12})
   patch(-1,dark,.004,0,.84,w*.84,.034,{round:.05});patch(-1,lights,.012,0,.84,w*.82,.011,{round:0});pair(s=>patch(-1,lights,.012,s*.74,.815,.08,.022))
   patch(-1,dark,.004,0,.3,.6,.085,{round:.1});lipWing(-2.12,.018);script('BIJLI',.735,.24,-1,'#dff6ff','#26323e');plate=[.42,.55]
   pair(s=>line(steel,.007,t=>flank(mix(axles[0]+.5,axles[1]-.5,t),.3,s,.004)))
  },
  chimni(){
   roundLamp(.55,.66,.105);roundTail(.6,.74,.075)
   patch(1,dark,.005,0,.42,.44,.06,{round:.2});slats(0,.37,.47,.39,3,chrome);line(chrome,.011,t=>end(1,mix(-.36,.36,t),.7-.05*(2*t-1)**2,.012))
   ring(o,chrome,0,.66,end(1,0,.66,.015)[2],.045,.01)
   pair(s=>{patch(1,amber,.008,s*.6,.46,.045,.022,{disc:true});line(second,.012,t=>flank(mix(-1.42,1.42,t),.7,s,.003))})
   patch(-1,dark,.004,0,.36,.5,.07,{round:.15});block(second,0,g.roof+.035,g.peak[0]-.06,1.05,.035,.2)
   for(const x of [-.16,.16])stripe(second,x,.05,1.03,1.6);script('CHIMNI',.62,.26);plate=[.33,.47]
  },
  gadh(){
   patch(1,dark,.006,0,.93,w*.86,.15,{round:.04});for(let i=-3;i<=3;i++)patch(1,paint,.02,i*.115,.93,.026,.12,{round:.1})
   roundLamp(.66,.94,.108,steel);pair(s=>{oval(o,amber,s*.86,1.13,end(1,s*.86,1.1)[2]-.09,.04,.03,.05);patch(-1,ruby,.02,s*.8,.86,.06,.13);patch(-1,lights,.03,s*.8,.9,.045,.06);patch(-1,amber,.03,s*.8,.79,.045,.03)})
   for(const e of [1,-1]){const z=end(e,0,.55)[2];block(rubber,0,.56,z+e*.09,1.86,.17,.2);block(steel,0,.63,z+e*.16,.5,.045,.06)}
   pair(s=>{ring(o,steel,s*.36,.57,f+.2,.05,.014);block(rubber,s*1.0,.4,0,.17,.05,1.5)})
   // Winch, bull bar, spare wheel, snorkel and expedition rack.
   mesh(o,new T.CylinderGeometry(.055,.055,.34,20),steel,0,.6,f+.2).rotation.z=PI/2
   line(rubber,.026,t=>{const x=(2*t-1)*.5;return [x,.68+.33*(1-abs(2*t-1)**5),f+.17]},36)
   const spare=new T.Group();o.add(spare);spare.position.set(.12,1.2,b-.14);spare.rotation.y=PI/2;spare.scale.setScalar(1.08);roadWheel(spare,1,mesh,chrome,trim,false,false,false,wheelStyle)
   line(rubber,.036,t=>t<.5?[-.99,mix(1.05,1.25,t*2),1.0-.16*t]:[-.99+.02*t,mix(1.25,2.05,t*2-1),.92-.24*(t*2-1)],24);block(rubber,-.98,2.1,.69,.1,.12,.12)
   rack(-1.75,.35,.72,.12);block(solid(0x8a6a3c),-.3,roofTop+.24,-1.1,.62,.24,.7);block(solid(0x2f3b2a),.38,roofTop+.23,-1.2,.42,.22,.5)
   for(let i=-2;i<=2;i++){block(dark,i*.25,roofTop+.14,.43,.2,.12,.08);block(bulbs,i*.25,roofTop+.14,.475,.17,.085,.015)}
   stripe(dark,0,.42,1.05,1.75);script('GADH',1.09,.24);plate=[.75,.62]
  },
  bhaar(){
   patch(1,dark,.006,0,.8,.62,.15,{round:.06});patch(1,chrome,.02,0,.8,.6,.026,{round:0});slats(0,.67,.93,.56,7)
   pair(s=>{patch(1,dark,.005,s*.79,.82,.13,.13,{round:.08});patch(1,lens,.011,s*.79,.85,.105,.07,{round:.09});patch(1,amber,.011,s*.79,.73,.1,.022);patch(-1,ruby,.007,s*.86,.86,.06,.17,{round:.08});patch(-1,lights,.014,s*.86,.92,.045,.07)})
   bumper(1,.5,steel,w*.92,.085);bumper(-1,.5,steel,w*.92,.07)
   // Lined load bed, raised rails, roll bar and tailgate lettering.
   add(surface(20,50,(u,v)=>[(2*u-1)*.76,1.13+crown+.008,mix(-2.38,-.78,v)]),rubber)
   for(let i=-4;i<=4;i++)block(dark,i*.17,1.18,-1.58,.035,.014,1.55)
   pair(s=>{block(paint,s*.86,1.2,-1.6,.13,.13,1.72);block(rubber,s*.86,1.272,-1.6,.14,.02,1.72);line(dark,.04,t=>[s*.7,mix(1.2,1.76,t),-.92-.1*t]);line(dark,.032,t=>[s*.7,mix(1.72,1.25,t),mix(-1.02,-1.75,t)])})
   block(paint,0,1.2,-2.44,1.78,.13,.08);line(dark,.04,t=>[(2*t-1)*.7,1.76,-1.02])
   pair(s=>{block(dark,s*.3,1.83,-1.02,.2,.11,.07);block(bulbs,s*.3,1.83,-.98,.17,.08,.015);block(rubber,s*1.02,.42,0,.15,.05,1.7)})
   block(dark,0,.44,f+.03,1.2,.05,.1);script('BHAAR',.9,.62,-1,'#f3d9b6','#7c2813');plate=[.52,.66]
   stripe(dark,-.36,.035,1.3,2.25);stripe(dark,.36,.035,1.3,2.25)
  },
  pravas(){
   roundLamp(.62,.76,.108);pair(s=>{patch(1,amber,.01,s*.62,.94,.06,.025);patch(-1,ruby,.008,s*.8,.8,.05,.14);patch(-1,lights,.015,s*.8,.85,.038,.06)})
   // Cream swoosh on the nose, whitewall-style bumpers and ventilation slats.
   for(const k of [0,1])line(second,.016,t=>end(1,mix(-.82,.82,t),1.04-.36*(1-abs(2*t-1)**1.7)-.02*k,.006),50)
   ring(o,chrome,0,.83,end(1,0,.83,.014)[2],.1,.012);line(chrome,.01,t=>[mix(-.065,.065,t),.83+.05*sin(t*PI*2),end(1,0,.83,.018)[2]])
   patch(1,dark,.005,0,.56,.42,.035,{round:.1});bumper(1,.4,second,w*.95,.06);bumper(-1,.4,second,w*.95,.06)
   pair(s=>{line(second,.012,t=>flank(mix(-2.0,1.9,t),1.0,s,.004),50);for(let i=0;i<6;i++)block(dark,...flank(-1.9+i*.07,.93,s,.002),.012,.1,.03)
    line(chrome,.008,t=>flank(mix(-1.2,.45,t),.92,s,.007))})
   rack(-1.75,.9,.66,.09,steel)
   const board=mesh(o,new T.SphereGeometry(1,28,14),solid(0xf08a35,{roughness:.25}),-.28,roofTop+.15,-.4);board.scale.set(.26,.035,1.15)
   const band=mesh(o,new T.SphereGeometry(1,28,14),solid(0xfff4dc,{roughness:.25}),-.28,roofTop+.156,-.4);band.scale.set(.07,.036,1.13)
   block(solid(0x7a4b28,{roughness:.7}),.32,roofTop+.2,-1.1,.5,.2,.75);block(solid(0xc7a15d,{roughness:.7}),.32,roofTop+.18,-.35,.46,.16,.5)
   script('PRAVAS',.98,.36,-1,'#fff6df','#145f66');plate=[.58,.66]
  },
  kaze(){
   // Raised pop-up lamps.
   pair(s=>{
    const z=1.79,y=deck(s*.6,z)[1];block(paint,s*.6,y+.045,z-.05,.31,.13,.2);block(dark,s*.6,y+.045,z+.052,.275,.1,.012);block(lens,s*.6,y+.045,z+.061,.235,.076,.008)
    patch(1,amber,.008,s*.72,.53,.12,.028);patch(1,bulbs,.008,s*.5,.53,.07,.026)
    patch(-1,ruby,.007,s*.61,.79,.23,.06,{round:.04});patch(-1,lights,.013,s*.66,.79,.15,.042,{round:.04});patch(-1,amber,.014,s*.44,.79,.04,.042,{round:.04})
    line(dark,.013,t=>flank(mix(-1.95,1.95,t),.555,s,.003),50)
   })
   patch(1,dark,.006,0,.53,.36,.034,{round:.03});patch(1,dark,.006,0,.33,.52,.06,{round:.09});slats(0,.28,.38,.48,3)
   patch(-1,dark,.005,0,.79,.36,.055,{round:.03});splitter();lipWing(-1.95,.035);script('KAZE',.79,.24,-1,'#ff4a56','#0c0e13');plate=[.42,.52]
   for(let i=0;i<5;i++){const z=1.02+i*.055;pair(s=>add(surface(12,3,(u,v)=>deck(s*mix(.2,.42,u),z+.03*v,.003+.012*v)),dark))}
   add(openWells(surface(300,10,(u,v)=>{
    const a=2*PI*u,n=plan[+(cos(a)>0)],m=(abs(sin(a))**n+abs(cos(a))**n)**(-1/n),kx=sin(a)*m,kz=cos(a)*m,y=mix(bottom,.42,v),q=share(y,f*kz),[W,B,F]=profile(q),z=(F+B)/2+kz*(F-B)/2
    return [kx*(W+.004)+sign(kx)*abs(kx)**4*flare(y,z),y,z+kz*.004]
   }),add,trim,false,R,R+.043,axles),dark)
  },
  taxi(){
   roundLamp(.6,.68,.092);patch(1,dark,.005,0,.66,.38,.09,{round:.12});slats(0,.59,.73,.35,5,chrome);bumper(1,.42);bumper(-1,.44)
   pair(s=>{patch(1,amber,.008,s*.6,.53,.05,.022);patch(-1,ruby,.008,s*.66,.68,.055,.1,{round:.12});patch(-1,lights,.015,s*.66,.72,.04,.045)
    line(second,.017,t=>flank(mix(-1.85,1.85,t),.74,s,.002),50);block(chrome,s*.45,.45,f+.07,.05,.13,.05);block(chrome,s*.45,.47,b-.07,.05,.13,.05)})
   rack(-.85,.2,.52,.1,steel)
   const sign=canvas(256,96);sign.fillStyle='#fff3c4';sign.fillRect(0,0,256,96);sign.fillStyle='#14161a';sign.textAlign='center';sign.font='900 74px Arial';sign.fillText('TAXI',128,75)
   block(second,0,roofTop+.075,.32,.42,.15,.1);panel(o,sign,0,roofTop+.075,.268,.36,.125);panel(o,sign,0,roofTop+.075,.372,.36,.125).rotation.y=0
   block(solid(0x7d2320,{roughness:.6}),.1,roofTop+.19,-.45,.66,.17,.45);script('MUMBAI',.62,.3,-1,'#f4b414','#15171b');plate=[.54,.56]
  }
 })[id]()
 combine(wing)
 // Mirrors, wheels, then the measurements shared with the garage.
 for(const s of [-1,1]){
  const v=.2,z=g.base[1]-(c.heavy?.22:.38),[x,y]=glassSide(z,v,s,0),m=new T.Group();m.name='wingMirror';shell.add(m)
  const X=max(abs(x)+.17,w*.98)
  m.position.set(s*X,y+.05,z);m.rotation.y=s*.19
  add(curve([[x,y-.02,z],[s*(X-.06),y+.01,z]],.02),trim)
  if(c.heavy){box(m,trim,0,0,.012,.25,.2,.12);rear.lens(m,s,.21,.16,-.052,true)}
  else{oval(m,paint,0,0,.02,.14,.076,.086);oval(m,trim,0,0,-.016,.134,.07,.06);const rim=mesh(m,new T.CylinderGeometry(1,1,1,40),trim,0,0,-.05);rim.rotation.x=PI/2;rim.scale.set(.13,.046,.066);rear.lens(m,s,.236,.115,-.075)}
  for(const a of axles){
   const wheel=new T.Group();root.add(wheel);wheel.position.set(s*(w-.115*c.wheel),R,a);wheel.scale.setScalar(c.wheel);tyres.push(wheel)
   roadWheel(wheel,s,mesh,chrome,trim,false,false,false,wheelStyle)
  }
 }
 const roofed=['chimni','gadh','pravas'].includes(id),back=g.base[1]+.08,front=f-.24
 o.userData.fit={front:end(1,0,bottom+.1)[2],rear:end(-1,0,bottom+.1)[2],base:roofed?g.roof+.06:deck(0,b+.2)[1]-.02,z:roofed?g.peak[0]+.08:b+.2,low:bottom+.06,wide:w-.045,length:axles[1]-axles[0]-2*open,tip:[bottom+.075,w*.58],electric:id==='bijli',
  plates:[[plate[0],end(1,0,plate[0],id==='rudra'||id==='bhaar'||id==='pravas'||id==='taxi'?.075:.02)[2]],[plate[1],end(-1,0,plate[1],id==='gadh'?.2:.02)[2]]],
  bonnet:[top(back)+crown,min(back,f-.55),front,w*.62,min(top(front),top(back))-.1]}
 // The van has no bonnet: its whole nose and windscreen swing up from the roof.
 if(id==='pravas')Object.assign(o.userData.fit,{bonnet:[1.02,1,1.9,.6,.89],flip:{y:1.94,back:1.38,front:2.45,half:.8}})
}
