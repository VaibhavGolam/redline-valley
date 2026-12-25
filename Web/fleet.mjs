// The ten V25 cars. Driving traits and body dimensions in metres, with +Z at the nose.
// size: half width, half length for collisions. pull, turn, hold, stop: 1 is the sedan.
// lift: cabin height compared with the sedan. voice: which engine note to start from.
// top: bonnet, belt and deck heights along the car. cabin: [rear, front] of the glass at belt and roof.
// sides: [height share, half width change, rear change, front change] from sill to shoulder.
const soft=[[0,-.07,.07,-.09],[.09,-.01,.01,-.015],[.3,0,0,0],[.55,-.012,.015,-.01],[.72,.004,.02,-.03],[1,-.03,.06,-.09]]
const crisp=[[0,-.05,.04,-.05],[.08,0,0,0],[.36,.004,0,0],[.48,-.012,.025,-.025],[.8,-.006,.03,-.03],[1,-.025,.04,-.045]]
const slab=[[0,-.05,.03,-.04],[.07,0,0,0],[.4,0,0,0],[.75,-.004,.012,-.012],[1,-.02,.03,-.04]]
export const fleet={
 vayu:{name:'Vayu Hypercar',colour:'#b6d312',size:[1,2.19],pull:1.2,turn:1.1,hold:1.06,stop:1.1,max:61,lift:-.1,voice:'skynix',pitch:1.17,
  w:1,f:2.24,b:-2.16,axles:[-1.36,1.38],wheel:1.03,bottom:.13,r:.075,crown:.035,plan:[7,4.2],flare:.05,sides:[[0,-.09,.1,-.03],[.1,-.02,.03,0],[.32,.01,0,-.03],[.55,-.045,.02,-.05],[.78,0,.02,-.1],[1,-.03,.05,-.2]],
  top:[[-2.16,.83],[-1.7,.9],[-1.1,.93],[-.3,.85],[.7,.8],[1.35,.76],[1.85,.65],[2.24,.52]],
  cabin:{roof:1.15,belt:.78,base:[-1.62,1.3],peak:[-.62,.14],wide:[.79,.52],n:4.5,split:null,quarter:1.02},spokes:[5,0x20242c,.2]},
 rudra:{name:'Rudra V8',colour:'#0f4b34',size:[.96,2.33],pull:1.13,turn:.96,hold:.97,stop:.96,max:60,lift:0,voice:'suv',pitch:.92,
  w:.96,f:2.36,b:-2.3,axles:[-1.38,1.44],wheel:1.03,bottom:.2,r:.055,crown:.03,plan:[9,9],flare:.055,sides:crisp,
  top:[[-2.3,.93],[-1.8,.98],[-1,.945],[.5,.93],[1.5,.92],[2.36,.86]],
  cabin:{roof:1.345,belt:.9,base:[-1.98,.92],peak:[-.7,.12],wide:[.82,.6],n:7,split:null,quarter:1.02},spokes:[5,0xbfc5cd,.05]},
 toofan:{name:'Toofan RS',colour:'#f0f2f4',size:[.93,2.17],pull:1.06,turn:1.09,hold:1.07,stop:1.05,max:58,lift:0,voice:'skynix',pitch:.96,
  w:.93,f:2.15,b:-2.18,axles:[-1.32,1.33],wheel:1.02,bottom:.17,r:.07,crown:.03,plan:[8,6],flare:.075,sides:soft,
  top:[[-2.18,.98],[-1.6,1.01],[-.9,.95],[.95,.93],[1.6,.87],[2.15,.75]],
  cabin:{roof:1.44,belt:.91,base:[-1.52,1.06],peak:[-.86,.24],wide:[.82,.62],n:7,split:-.24,quarter:.36},spokes:[6,0xc9973c,.09]},
 bijli:{name:'Bijli EV',colour:'#9db9cf',size:[.95,2.28],pull:1.16,turn:1.02,hold:1.03,stop:1.06,max:59,lift:0,voice:'electric',pitch:1,
  w:.95,f:2.28,b:-2.28,axles:[-1.44,1.48],wheel:1.05,bottom:.17,r:.12,crown:.045,plan:[5.5,4.6],flare:.03,sides:soft,
  top:[[-2.28,1.0],[-1.7,1.04],[-.8,.99],[.9,.94],[1.6,.86],[2.28,.68]],
  cabin:{roof:1.42,belt:.92,base:[-2.05,1.44],peak:[-.78,.22],wide:[.83,.63],n:5.5,split:-.2,quarter:.62},spokes:[9,0x343b47,.03]},
 chimni:{name:'Chimni',colour:'#74cdae',size:[.82,1.63],pull:.88,turn:1.2,hold:.98,stop:1,max:47,lift:.02,voice:'hatch',pitch:1.06,
  w:.82,f:1.66,b:-1.6,axles:[-1.08,1.12],wheel:.9,bottom:.2,r:.09,crown:.04,plan:[6,4.6],flare:.045,sides:soft,
  top:[[-1.6,.97],[-.5,.96],[.6,.93],[1.2,.88],[1.66,.76]],
  cabin:{roof:1.47,belt:.9,base:[-1.55,1.02],peak:[-1.24,.36],wide:[.75,.62],n:6,split:-.42,quarter:.12},spokes:[8,0xf3f1e8,.02]},
 gadh:{name:'Gadh 4×4',colour:'#737a45',size:[.96,2.1],pull:.84,turn:.88,hold:.93,stop:.93,max:49,lift:.4,voice:'suv',pitch:1,heavy:true,
  w:.95,f:2.02,b:-1.98,axles:[-1.24,1.28],wheel:1.18,bottom:.37,r:.05,crown:.02,plan:[13,13],flare:.0,sides:slab,
  top:[[-1.98,1.2],[.6,1.2],[1.4,1.18],[2.02,1.15]],
  cabin:{roof:1.94,belt:1.16,base:[-1.93,.76],peak:[-1.89,.55],wide:[.88,.82],n:13,split:-.3,quarter:.1,rear:.62},spokes:[5,0x2c3036,.0]},
 bhaar:{name:'Bhaar Pickup',colour:'#a53a1f',size:[.99,2.47],pull:.87,turn:.84,hold:.92,stop:.92,max:51,lift:.34,voice:'suv',pitch:.95,heavy:true,
  w:.98,f:2.42,b:-2.5,axles:[-1.52,1.52],wheel:1.16,bottom:.33,r:.055,crown:.03,plan:[11,8],flare:.05,sides:slab,
  top:[[-2.5,1.13],[-.6,1.13],[.9,1.15],[1.8,1.11],[2.42,1.03]],
  cabin:{roof:1.87,belt:1.1,base:[-.66,1.24],peak:[-.52,.5],wide:[.88,.73],n:9,split:.12,quarter:.1},spokes:[6,0xaab1ba,.05]},
 pravas:{name:'Pravas Van',colour:'#1d8791',size:[.95,2.2],pull:.78,turn:.88,hold:.9,stop:.93,max:46,lift:.45,voice:'e30',pitch:.88,heavy:true,
  w:.94,f:2.1,b:-2.2,axles:[-1.34,1.32],wheel:1,bottom:.25,r:.05,crown:.03,plan:[8,5],flare:.02,sides:[[0,-.06,.05,-.06],[.08,0,0,0],[.5,.01,0,.01],[.9,0,.01,-.03],[1,-.02,.02,-.05]],
  top:[[-2.2,1.13],[1.6,1.13],[2.1,1.1]],
  cabin:{roof:1.93,belt:1.08,base:[-2.15,2.02],peak:[-2.06,1.42],wide:[.91,.8],n:6,split:.62,quarter:.1,extra:-.72},spokes:[4,0xf0ead9,.0]},
 kaze:{name:'Kaze GT',colour:'#c4182c',size:[.89,2.1],pull:.98,turn:1.13,hold:.99,stop:1.03,max:55,lift:-.05,voice:'hatch',pitch:1,
  w:.885,f:2.1,b:-2.08,axles:[-1.26,1.26],wheel:.98,bottom:.17,r:.05,crown:.025,plan:[9,8],flare:.03,sides:crisp,
  top:[[-2.08,.94],[-1.6,.95],[-.8,.91],[.8,.88],[1.5,.81],[2.1,.69]],
  cabin:{roof:1.3,belt:.87,base:[-1.78,.95],peak:[-.74,.08],wide:[.78,.58],n:8,split:null,quarter:.96},spokes:[8,0xd6dade,.0]},
 taxi:{name:'Kaali-Peeli Taxi',colour:'#15171b',size:[.83,2],pull:.8,turn:1.05,hold:.92,stop:.92,max:43,lift:.02,voice:'e30',pitch:.93,
  w:.82,f:1.98,b:-1.98,axles:[-1.2,1.2],wheel:.92,bottom:.23,r:.08,crown:.035,plan:[7,7],flare:.02,sides:soft,
  top:[[-1.98,.87],[-1.5,.94],[-.8,.95],[.75,.95],[1.45,.93],[1.98,.86]],
  cabin:{roof:1.5,belt:.91,base:[-1.28,.92],peak:[-.98,.36],wide:[.74,.63],n:7,split:-.24,quarter:.14},spokes:[10,0xc9ced4,.0]}
}
export const liftOf=id=>id==='suv'?.192:fleet[id]?.lift||0
export const wheelOf=id=>id==='suv'?.377:.337*(fleet[id]?.wheel||1)
// Bars on the home screen: speed, launch and grip out of ten.
const classic={skynix:[8.6,8.2,8],sedan:[7,7,7],e30:[6.8,7,6.8],hatch:[7.6,7,7.8],suv:[6.4,5.2,5.6],bike:[8.4,9.6,6.4]}
export function ratings(id){
 const c=fleet[id]
 if(!c)return classic[id]
 const cap=n=>Math.max(2,Math.min(10,n))
 return [cap(10-(61-c.max)*.24),cap(7+(c.pull-1)*15),cap(7+(c.hold*c.turn-1)*16)]
}
