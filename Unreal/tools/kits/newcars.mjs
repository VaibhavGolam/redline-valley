// The ten cars of 0.12. They exist only in the Unreal game: hook.mjs adds them to the web game's tables while
// export-vehicles.mjs bundles, and the files in Web/ stay as they are. Units and meaning as in Web/fleet.mjs.
const soft = [[0, -.07, .07, -.09], [.09, -.01, .01, -.015], [.3, 0, 0, 0], [.55, -.012, .015, -.01], [.72, .004, .02, -.03], [1, -.03, .06, -.09]]
const crisp = [[0, -.05, .04, -.05], [.08, 0, 0, 0], [.36, .004, 0, 0], [.48, -.012, .025, -.025], [.8, -.006, .03, -.03], [1, -.025, .04, -.045]]
const slab = [[0, -.05, .03, -.04], [.07, 0, 0, 0], [.4, 0, 0, 0], [.75, -.004, .012, -.012], [1, -.02, .03, -.04]]
// roofed: the tail goes up to the roof (hatchbacks and off-roaders). cream: roof in a second colour.
export const NEW = {
  konkan: {name: 'Konkan RS', colour: '#e2571b', size: [.88, 1.97], pull: 1.03, turn: 1.16, hold: 1.04, stop: 1.04, max: 54, lift: .02, voice: 'hatch', pitch: 1.05, roofed: true, price: 14000,
    w: .875, f: 1.98, b: -1.94, axles: [-1.24, 1.26], wheel: 1, bottom: .17, r: .08, crown: .04, plan: [6.5, 4.8], flare: .065, sides: crisp,
    top: [[-1.94, 1.0], [-.6, .985], [.7, .94], [1.3, .89], [1.98, .76]],
    cabin: {roof: 1.46, belt: .92, base: [-1.87, 1.12], peak: [-1.44, .24], wide: [.79, .63], n: 6, split: -.32, quarter: .14}, spokes: [5, 0x1d2026, .12]},
  raigad: {name: 'Raigad 4×4', colour: '#2f4a5c', size: [.99, 2.33], pull: .95, turn: .87, hold: .95, stop: .96, max: 53, lift: .37, voice: 'suv', pitch: 1.05, heavy: true, roofed: true, price: 13000,
    w: .98, f: 2.3, b: -2.3, axles: [-1.42, 1.46], wheel: 1.2, bottom: .36, r: .085, crown: .035, plan: [9, 7.5], flare: .045, sides: slab,
    top: [[-2.3, 1.17], [.7, 1.17], [1.5, 1.14], [2.3, 1.05]],
    cabin: {roof: 1.88, belt: 1.13, base: [-2.24, 1.06], peak: [-2.02, .4], wide: [.88, .74], n: 8, split: -.2, extra: -1.24, quarter: .12, rear: .78}, spokes: [6, 0x24282e, .06]},
  vortex: {name: 'Vortex RX', colour: '#b01226', size: [.9, 2.12], pull: 1.07, turn: 1.14, hold: 1.03, stop: 1.05, max: 58, lift: -.08, voice: 'skynix', pitch: 1.24, sport: true, price: 20000,
    w: .9, f: 2.13, b: -2.12, axles: [-1.22, 1.24], wheel: 1.01, bottom: .14, r: .13, crown: .055, plan: [5, 3.9], flare: .06, sides: soft,
    top: [[-2.12, .87], [-1.6, .94], [-1, .9], [.7, .85], [1.3, .81], [2.13, .62]],
    cabin: {roof: 1.24, belt: .84, base: [-1.72, 1.02], peak: [-.66, .08], wide: [.76, .54], n: 4.6, split: null, quarter: .98}, spokes: [5, 0xc9ced5, .22]},
  shogun: {name: 'Shogun R4', colour: '#d9dde2', size: [.9, 2.21], pull: 1.1, turn: 1.12, hold: 1.1, stop: 1.06, max: 57, lift: .02, voice: 'hatch', pitch: .9, sport: true, price: 21000,
    w: .89, f: 2.2, b: -2.2, axles: [-1.3, 1.34], wheel: 1.03, bottom: .19, r: .065, crown: .035, plan: [8, 6.5], flare: .085, sides: crisp,
    top: [[-2.2, 1.04], [-1.6, 1.05], [-.9, .98], [.9, .955], [1.6, .92], [2.2, .81]],
    cabin: {roof: 1.46, belt: .94, base: [-1.52, 1.08], peak: [-.92, .28], wide: [.81, .64], n: 7, split: -.24, quarter: .2}, spokes: [10, 0xe9e9e4, .0]},
  thunder: {name: 'Thunder V8', colour: '#17191d', size: [.98, 2.36], pull: 1.16, turn: .93, hold: .95, stop: .94, max: 60, lift: 0, voice: 'suv', pitch: .82, sport: true, price: 23000,
    w: .98, f: 2.4, b: -2.3, axles: [-1.4, 1.44], wheel: 1.05, bottom: .2, r: .09, crown: .04, plan: [7.5, 11], flare: .06, sides: [[0, -.06, .06, -.06], [.09, 0, 0, 0], [.34, .002, .01, 0], [.55, -.022, .03, -.01], [.82, .006, .03, -.02], [1, -.03, .06, -.05]],
    top: [[-2.3, 1.0], [-1.6, 1.03], [-1, .97], [.4, .94], [1.5, .955], [2.4, .88]],
    cabin: {roof: 1.36, belt: .93, base: [-1.74, .72], peak: [-.8, -.02], wide: [.83, .66], n: 7, split: null, quarter: .56}, spokes: [5, 0x2a2d32, .0]},
  coastal: {name: 'Coastal GT', colour: '#1c6e8c', size: [.95, 2.27], pull: 1.14, turn: 1.06, hold: 1.06, stop: 1.08, max: 61, lift: -.02, voice: 'skynix', pitch: .9, sport: true, price: 28000,
    w: .95, f: 2.3, b: -2.24, axles: [-1.36, 1.44], wheel: 1.07, bottom: .15, r: .1, crown: .05, plan: [5.8, 4.6], flare: .075, sides: soft,
    top: [[-2.24, .97], [-1.75, 1.03], [-1, .97], [.8, .925], [1.6, .87], [2.3, .7]],
    cabin: {roof: 1.33, belt: .91, base: [-1.86, 1.14], peak: [-.74, .04], wide: [.81, .58], n: 5.4, split: null, quarter: .86}, spokes: [10, 0x30343b, .08]},
  heritage: {name: 'Sahyadri Classic', colour: '#4f7f8c', size: [.87, 1.95], pull: .74, turn: .92, hold: .9, stop: .88, max: 43, lift: .3, voice: 'e30', pitch: .84, heavy: true, roofed: true, cream: true, price: 8000,
    w: .86, f: 1.92, b: -1.88, axles: [-1.16, 1.2], wheel: 1.1, bottom: .37, r: .09, crown: .035, plan: [9, 7], flare: .035, sides: slab,
    top: [[-1.88, 1.11], [.5, 1.11], [1.3, 1.08], [1.92, 1.01]],
    cabin: {roof: 1.81, belt: 1.07, base: [-1.83, .74], peak: [-1.7, .44], wide: [.8, .71], n: 8, split: -.34, quarter: .1, rear: .74}, spokes: [8, 0xf3ead2, .0]},
  zenith: {name: 'Zenith S', colour: '#c9ccd0', size: [.93, 2.17], pull: 1.15, turn: 1.13, hold: 1.1, stop: 1.12, max: 61, lift: -.03, voice: 'skynix', pitch: 1.05, sport: true, price: 34000,
    w: .93, f: 2.18, b: -2.16, axles: [-1.2, 1.28], wheel: 1.04, bottom: .15, r: .13, crown: .055, plan: [4.8, 4.2], flare: .08, sides: soft,
    top: [[-2.16, .82], [-1.7, .93], [-1.1, .96], [-.4, .93], [.9, .87], [1.4, .84], [2.18, .68]],
    cabin: {roof: 1.3, belt: .86, base: [-1.8, 1.12], peak: [-.48, .18], wide: [.79, .58], n: 4.8, split: null, quarter: .98}, spokes: [5, 0xbfc5cd, .1]},
  malvan: {name: 'Malvan Mini', colour: '#c8202c', size: [.81, 1.73], pull: .92, turn: 1.22, hold: 1, stop: 1.02, max: 48, lift: .0, voice: 'hatch', pitch: 1.12, roofed: true, cream: true, price: 6000,
    w: .8, f: 1.74, b: -1.66, axles: [-1.12, 1.16], wheel: .92, bottom: .18, r: .085, crown: .035, plan: [7, 5.6], flare: .075, sides: crisp,
    top: [[-1.66, .93], [-.5, .92], [.7, .9], [1.3, .87], [1.74, .77]],
    cabin: {roof: 1.41, belt: .87, base: [-1.61, .92], peak: [-1.42, .32], wide: [.74, .63], n: 7.5, split: -.36, quarter: .1}, spokes: [8, 0xe9ecef, .0]},
  phantom: {name: 'Phantom GT', colour: '#26153f', size: [1, 2.25], pull: 1.25, turn: 1.09, hold: 1.1, stop: 1.14, max: 64, lift: -.12, voice: 'skynix', pitch: 1.3, sport: true, wide: true, price: 60000,
    w: 1, f: 2.28, b: -2.2, axles: [-1.36, 1.36], wheel: 1.02, bottom: .12, r: .06, crown: .025, plan: [8, 4.6], flare: .055, sides: [[0, -.08, .09, -.03], [.1, -.015, .02, 0], [.34, .008, 0, -.03], [.5, -.05, .03, -.06], [.8, .004, .02, -.1], [1, -.035, .06, -.18]],
    top: [[-2.2, .9], [-1.6, .95], [-1, .92], [-.2, .86], [.7, .82], [1.4, .785], [1.85, .68], [2.28, .52]],
    cabin: {roof: 1.15, belt: .79, base: [-1.74, 1.3], peak: [-.56, .08], wide: [.8, .5], n: 5.6, split: null, quarter: 1.06}, spokes: [7, 0x17191e, .16]}
}
const pick = k => Object.keys(NEW).filter(id => NEW[id][k])
export const ROOFED = pick('roofed'), CREAM = pick('cream'), SPORT = pick('sport'), ROUGH = pick('heavy')
export const PRICES = Object.fromEntries(Object.entries(NEW).map(([id, c]) => [id, c.price]))

export const NEW_ACCENT = {konkan: 0x14b8a6, raigad: 0xf2b01e, vortex: 0xf5f5f0, shogun: 0xe0342b, thunder: 0xf07a18, coastal: 0xf0cf65, heritage: 0xd8662a, zenith: 0xd8202a, malvan: 0xf5efdf, phantom: 0xa14bff}
export const NEW_ENGINE = {
  konkan: [4, 'KONKAN RS 1.6T', [0x2a2d33, 0xe2571b, 0x14b8a6, 0xf2f2ee]], raigad: [6, 'RAIGAD TD6', [0x3d434a, 0xf2b01e, 0x2f4a5c, 0xc9ced5]], vortex: [2, 'VORTEX ROTARY', [0x5b6068, 0xb01226, 0x23262d, 0xe8b423]],
  shogun: [4, 'SHOGUN R4 TURBO', [0x9b1c1c, 0xe0342b, 0x23262d, 0xc9ced5]], thunder: [8, 'THUNDER 7.0', [0x2c5aa0, 0xf07a18, 0x1a1c20, 0xd7dbe0]], coastal: [6, 'COASTAL BITURBO', [0x2a2f36, 0x1c6e8c, 0xf0cf65, 0xe9ecef]],
  heritage: [4, 'SAHYADRI 2.1 DIESEL', [0x4f7f8c, 0x5c6b3a, 0xd8662a, 0xb5a27a]], zenith: [6, 'ZENITH FLAT SIX', [0x2a2d32, 0xd8202a, 0xc9a13b, 0xe9ecef]], malvan: [4, 'MALVAN 1275', [0x2f6b4f, 0xc8202c, 0x23262d, 0xe9ecef]],
  phantom: [8, 'PHANTOM V8 TT', [0x17191e, 0xa14bff, 0xc7a23c, 0xf4f4f4]]
}
export const NEW_TITLES = {konkan: {2: 'Roof spoiler'}, raigad: {2: 'Roof & tail', 3: 'Side steps', 16: 'Front bar', 17: 'Rear bar'}, heritage: {2: 'Roof & tail', 3: 'Side steps', 16: 'Front bar', 17: 'Rear bar'}, malvan: {2: 'Roof & tail'}, thunder: {17: 'Roll pan'}}
export const NEW_BARE = {heritage: 'Bare roof', raigad: 'Factory rails only', malvan: 'Bare roof'}

// Lamps, grilles and trim, written inside Web/forge.mjs's own builder (its helpers are explained there).
export const FORGE_HELP = `
 const strip=(m,y,h,lift=0)=>pair(s=>add(surface(60,3,(u,v)=>{const z=mix(axles[0]+open+.03,axles[1]-open-.03,u);return flank(z,y+(2*v-1)*h+lift*u,s,.0035)}),m))
 const onDeck=(m,x0,x1,z0,z1,d=.004,skew=0)=>pair(s=>add(surface(16,16,(u,v)=>deck(s*(mix(x0,x1,u)+skew*(1-v)),mix(z0,z1,v),d)),m))
 const gills=(x0,x1,z0,z1,n=5,skew=.03)=>{for(let i=0;i<n;i++){const a=mix(z0,z1,(i+.12)/n),b=mix(z0,z1,(i+.8)/n);pair(s=>add(surface(14,5,(u,v)=>deck(s*(mix(x0,x1,u)+skew*(1-i/n)),mix(a,b,v),.003+.02*v*min(1,8*u,8-8*u))),dark))}}
 const tailLip=(m,z,half,h=.05,bend=.3)=>mesh(wing,surface(40,10,(u,v)=>{const x=(2*u-1)*half,q=(2*u-1)**2,p=deck(x,z+bend*q+.14*(1-min(1,v*1.4)));return [p[0],p[1]-.004+h*min(1,v*1.4)**1.8*(1-.85*q**4)-(v>.72?(v-.72)/.28*(h+.01)*(1-.85*q**4):0),p[2]]}),m,0,0,0)
 const vent=(m,z0,z1,y0,y1,lean=0,d=.004)=>pair(s=>add(surface(14,14,(u,v)=>flank(mix(z0,z1,u)+lean*v,mix(y0,y1,v),s,d)),m))
 const scoop=(half,z0,z1,h)=>{add(surface(24,14,(u,v)=>{const x=(2*u-1)*half,p=deck(x,mix(z0,z1,v));return [p[0],p[1]+h*(1-(2*u-1)**6)*min(1,.2+v),p[2]]}),paint);block(dark,0,deck(0,z1)[1]+h*.5,z1-.004,half*1.6,h*.6,.02)}
 const loose=fn=>{const n=o.children.length;fn();for(const q of o.children.slice(n))wing.add(q)}
 const band=(e,y,m,hw,h)=>{patch(e,m,.05,0,y,hw,h,{round:.06});patch(e,dark,.044,0,y-h,hw,.01,{round:0})}
 const roofLip=(m,reach=.2,half=.56,h=.03)=>mesh(wing,surface(30,12,(u,v)=>{const x=(2*u-1)*half,a=2*PI*v,q=(1-cos(a))/2;return [x,g.roof+.04-.03*(2*u-1)**4+h*sin(a)*.5-.02*q,g.peak[0]+.1-reach*q-.05*(1-(2*u-1)**2)]}),m,0,0,0)
 const lampBox=(x,y,hw,hh,o={})=>pair(s=>{patch(1,dark,.005,s*x,y,hw,hh,{round:.12,...o});for(const k of [-.45,.42])patch(1,lens,.013,s*(x+k*hw),y+k*hw*(o.rise||0)/hw,min(hh*.72,hw*.36),hh*.72,{disc:true})})
`
export const FORGE = `
  konkan(){
   lampBox(.6,.6,.19,.055,{rise:.022});pair(s=>patch(1,bulbs,.014,s*.6,.545,.17,.007,{round:0,rise:.022}))
   patch(1,dark,.006,0,.6,.33,.045,{round:.1});slats(0,.57,.63,.3,2,steel);patch(1,dark,.006,0,.33,.52,.1,{round:.12});slats(0,.26,.4,.47,4)
   pair(s=>{patch(1,bulbs,.012,s*.66,.33,.045,.03,{disc:true});patch(-1,ruby,.007,s*.66,.8,.14,.07,{round:.12,rise:.015});patch(-1,lights,.013,s*.68,.825,.11,.014,{round:0,rise:.015});patch(-1,lights,.013,s*.76,.79,.02,.05)})
   const teal=solid(0x14b8a6,{roughness:.25}),night=solid(0x15171c,{roughness:.3});strip(night,.34,.05);strip(teal,.415,.014)
   roofLip(dark,.26,.55);splitter();diffuser();scoop(.2,1.02,1.32,.035);script('KONKAN RS',.62,.3,-1,'#ffffff','#e2571b');plate=[.43,.49]
  },
  raigad(){
   patch(1,dark,.008,0,.84,.88*w,.115,{round:.07});patch(1,steel,.022,0,.84,.5,.013,{round:0});patch(1,steel,.022,0,.78,.46,.009,{round:0});patch(1,steel,.022,0,.9,.5,.009,{round:0})
   pair(s=>{patch(1,lens,.016,s*.72,.85,.1,.062,{round:.1});patch(1,bulbs,.02,s*.72,.77,.13,.011,{round:0});patch(1,bulbs,.02,s*.84,.84,.012,.07,{round:0});patch(1,amber,.012,s*.72,.55,.06,.022)
    patch(-1,ruby,.01,s*.82,.9,.07,.15,{round:.08});patch(-1,lights,.018,s*.84,.9,.018,.13,{round:0});patch(-1,lights,.018,s*.79,1.0,.045,.014,{round:0})})
   for(const e of [1,-1]){patch(e,rubber,.05,0,.5,w*.94,.1,{round:.06});patch(e,steel,.062,0,.46,.42,.045,{round:.1})}
   strip(rubber,.47,.06);rack(-1.75,.2,.7,.06,steel);gills(.24,.42,1.3,1.62,4);roofLip(paint,.2,.6)
   pair(s=>{block(rubber,s*(w+.01),.41,0,.16,.05,1.7);ring(o,steel,s*.42,.47,f+.07,.045,.013)})
   script('RAIGAD',1.0,.34,-1,'#f2b01e','#1d2a33');plate=[.62,.66]
  },
  vortex(){
   // Lamps under glass on the wings, a smiling intake, and a bar of round tail lamps.
   onDeck(dark,.575,.72,1.5,1.82,.004,.0);pair(s=>{for(const [x,z] of [[.645,1.58],[.645,1.73]]){const [,y]=deck(x,z);oval(o,steel,s*x,y+.001,z,.056,.018,.075);oval(o,bulbs,s*x,y+.008,z+.004,.044,.018,.06)}})
   patch(1,dark,.005,0,.3,.42,.085,{round:.24});slats(0,.25,.34,.34,2);pair(s=>{patch(1,dark,.004,s*.66,.3,.13,.05,{round:.2,rise:.02});patch(1,amber,.01,s*.62,.42,.07,.016,{rise:.01})})
   patch(-1,dark,.005,0,.63,w*.82,.075,{round:.12});pair(s=>{for(const x of [.38,.54,.69])patch(-1,lights,.013,s*x,.63,.056,.052,{disc:true})})
   vent(dark,.62,.8,.36,.58,-.06);gills(.24,.42,1.1,1.36,5)
   aerofoil(1.08,-1.98,.76,.5,paint,.22);splitter();diffuser();script('VORTEX',.76,.22);plate=[.4,.42]
  },
  shogun(){
   lampBox(.6,.64,.21,.062,{rise:.03,lean:.02});patch(1,dark,.006,0,.62,.3,.055,{round:.14,lean:.04});slats(0,.585,.655,.25,2,steel);patch(1,dark,.006,0,.35,.6,.13,{round:.16});for(let i=0;i<9;i++)patch(1,steel,.012,(i-4)*.1,.35,.004,.1,{round:0});slats(0,.27,.43,.5,4,steel)
   pair(s=>{patch(1,bulbs,.013,s*.7,.35,.05,.05,{disc:true});patch(-1,ruby,.007,s*.64,.86,.19,.075,{round:.14,rise:.014});patch(-1,lights,.013,s*.7,.865,.1,.045,{round:.2,rise:.014});patch(-1,steel,.013,s*.5,.85,.04,.035)
    block(rubber,s*.74,.27,axles[0]-.45,.22,.28,.014)})
   scoop(.32,1.1,1.62,.06);gills(.42,.58,1.25,1.5,5);
   const red=solid(0xe0342b,{roughness:.25}),ink=solid(0x16181d,{roughness:.3});strip(ink,.5,.07,.05);strip(red,.6,.02,.05)
   aerofoil(1.4,-2.02,.8,.62,paint,.28);splitter();diffuser();script('SHOGUN R4',.72,.3,-1,'#ffffff','#e0342b');plate=[.5,.55]
  },
  thunder(){
   // A full-width black grille with hidden lamps' glow, twin stripes and long tail lamps.
   patch(1,dark,.006,0,.64,w*.88,.12,{round:.07});slats(0,.55,.73,w*.8,8,steel);roundLamp(.72,.64,.085,chrome,.02);pair(s=>patch(1,bulbs,.016,s*.52,.64,.035,.035,{disc:true}))
   bumper(1,.42,chrome,w*.9,.045);bumper(-1,.46,chrome,w*.9,.045);patch(1,dark,.005,0,.29,.6,.045)
   patch(-1,dark,.006,0,.75,w*.88,.085,{round:.05});pair(s=>{for(const y of [.71,.79])patch(-1,lights,.015,s*.57,y,.27,.024,{round:.05})})
   const orange=solid(0xf07a18,{roughness:.25});for(const x of [-.24,.24]){stripe(orange,x,.13,.98,2.26);roofStripe(orange,x,.13);stripe(orange,x,.13,-2.2,-1.78)}
   scoop(.24,1.05,1.75,.085);strip(orange,.33,.022);vent(dark,-1.0,-.86,.62,.78,.05);vent(dark,-.8,-.66,.62,.78,.05)
   lipWing(-2.12,.034);script('THUNDER',.75,.3,-1,'#f07a18','#111317');plate=[.29,.58]
  },
  coastal(){
   pair(s=>{patch(1,dark,.005,s*.64,.5,.2,.04,{rise:.035,round:.14});for(const k of [-.5,0,.5])patch(1,lens,.012,s*(.64+k*.24),.5+k*.05,.032,.026,{round:.1});patch(1,bulbs,.013,s*.64,.462,.18,.007,{rise:.035,round:0})
    patch(1,dark,.005,s*.7,.28,.09,.08,{round:.18,lean:.025})})
   patch(1,dark,.006,0,.36,.34,.13,{round:.16,lean:-.03});for(let i=0;i<11;i++)patch(1,steel,.013,(i-5)*.058,.36,.004,.105,{round:0})
   patch(-1,dark,.004,0,.79,w*.84,.03,{round:.06});patch(-1,lights,.012,0,.795,w*.82,.01,{round:0});pair(s=>patch(-1,lights,.013,s*.72,.76,.1,.02,{rise:.01}))
   vent(dark,.74,.9,.42,.7,-.09);pair(s=>line(steel,.007,t=>flank(mix(.66,.3,t),.6-.02*t,s,.004)));gills(.28,.44,1.2,1.46,4)
   const gold=solid(0xf0cf65,{roughness:.25});for(const x of [-.05,.05])stripe(gold,x,.012,1.0,2.1)
   tailLip(paint,-2.13,.72,.045,.2);splitter();diffuser();script('COASTAL GT',.66,.28);plate=[.34,.5]
  },
  heritage(){
   // Round lamps in a pressed face, cream upper half, chrome where it was in the seventies.
   patch(1,second,.007,0,.8,w*.84,.11,{round:.12});roundLamp(.6,.8,.1);patch(1,dark,.014,0,.8,.38,.07,{round:.1});for(let i=0;i<9;i++)patch(1,chrome,.022,(i-4)*.082,.8,.012,.064,{round:.1})
   pair(s=>{patch(1,amber,.012,s*.6,.63,.05,.024,{disc:true});patch(-1,ruby,.012,s*.74,.8,.045,.1,{round:.12});patch(-1,lights,.02,s*.74,.84,.034,.045);patch(-1,amber,.02,s*.74,.74,.034,.026)})
   bumper(1,.5,chrome,w*.92,.055);bumper(-1,.5,chrome,w*.92,.055);pair(s=>{line(second,.02,t=>flank(mix(-1.72,1.66,t),.9,s,.002),50);line(chrome,.007,t=>flank(mix(-1.72,1.66,t),.868,s,.005),50)})
   const spare=new T.Group();o.add(spare);spare.position.set(0,1.08,b-.13);spare.rotation.y=PI/2;roadWheel(spare,1,mesh,chrome,trim,false,false,false,wheelStyle)
   loose(()=>{rack(-1.45,.15,.58,.09,chrome);block(solid(0x8a5a30,{roughness:.6}),.12,roofTop+.2,-.8,.6,.2,.8)});script('SAHYADRI',.94,.3,1,'#f5efdf','#4f7f8c');plate=[.6,.6]
   pair(s=>block(chrome,s*(w+.02),.4,0,.13,.03,1.2))
  },
  zenith(){
   roundLamp(.63,.545,.094,steel,.004);pair(s=>{patch(1,bulbs,.011,s*.62,.4,.1,.009,{rise:.012,round:0});patch(1,dark,.005,s*.64,.27,.15,.06,{round:.2,rise:.012})})
   patch(1,dark,.005,0,.24,.4,.045,{round:.2});patch(-1,dark,.004,0,.63,w*.82,.026,{round:.08});patch(-1,lights,.012,0,.635,w*.8,.01,{round:0});pair(s=>patch(-1,lights,.012,s*.66,.605,.13,.018,{rise:.01}))
   for(let i=0;i<7;i++){const z=-1.98+i*.045;add(surface(26,3,(u,v)=>deck((2*u-1)*.42,z+.024*v,.004+.012*v)),dark)}
   vent(dark,-.9,-.76,.42,.66,.1);pair(s=>line(dark,.006,t=>flank(mix(.75,-.72,t),.32,s,.002)))
   tailLip(paint,-2.03,.66,.05,.24);splitter();diffuser();script('ZENITH S',.5,.24,-1,'#ffffff','#20232a');plate=[.33,.38]
  },
  malvan(){
   roundLamp(.54,.59,.098);roundTail(.62,.68,.062);patch(1,dark,.006,0,.58,.33,.072,{round:.2});slats(0,.53,.63,.28,4,chrome);line(chrome,.01,t=>{const a=2*PI*t,q=(abs(cos(a))**5+abs(sin(a))**5)**-.2;return end(1,.345*cos(a)*q,.58+.082*sin(a)*q,.012)},60)
   band(1,.36,chrome,w*.94,.032);band(-1,.4,chrome,w*.94,.032);pair(s=>{patch(1,bulbs,.05,s*.2,.45,.05,.05,{disc:true});patch(1,amber,.01,s*.66,.46,.03,.02,{disc:true})
    for(const a of axles)line(dark,.026,t=>{const rad=open+.02,z=a+rad*cos(PI*t),y=R+rad*sin(PI*t);return flank(z,y,s,.006)},36)})
   for(const x of [-.2,.2])stripe(second,x,.075,.98,1.66);roofLip(second,.12,.5,.02);script('MALVAN',.74,.24,-1,'#f5efdf','#8e1620');plate=[.27,.5]
  },
  phantom(){
   // Arrow-shaped lamps, deep side intakes, engine louvres and a full-width light bar.
   pair(s=>{patch(1,dark,.004,s*.68,.385,.2,.034,{rise:.05,round:.1});patch(1,bulbs,.011,s*.7,.4,.17,.007,{rise:.055,round:0});patch(1,bulbs,.011,s*.56,.36,.07,.006,{rise:-.03,round:0});patch(1,lens,.009,s*.74,.375,.06,.015,{rise:.02})
    patch(1,dark,.005,s*.58,.23,.28,.07,{round:.14,lean:.05});patch(1,paint,.02,s*.5,.23,.01,.07,{round:0,lean:.05})})
   vent(dark,-.98,-.52,.3,.72,.16);vent(paint,-.78,-.74,.32,.7,.16,.02);vent(dark,.78,.92,.3,.5,-.1);gills(.2,.48,1.3,1.62,6,.05)
   for(let i=0;i<6;i++){const z=-1.86+i*.11;add(surface(24,4,(u,v)=>deck((2*u-1)*(.46-.03*i),z+.07*v,.004+.03*v)),dark)}
   patch(-1,dark,.005,0,.68,w*.86,.09,{round:.06});patch(-1,lights,.014,0,.73,w*.84,.009,{round:0});pair(s=>{patch(-1,lights,.014,s*.72,.68,.12,.007,{rise:-.03,round:0})})
   aerofoil(1.1,-2.02,.9,.6,dark,.3);splitter();diffuser();script('PHANTOM',.8,.24,-1,'#e7d6ff','#120b1f');plate=[.28,.52]
  },
`
