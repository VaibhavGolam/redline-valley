// Writes and plays original songs. Every instrument is synthesised here, so the
// stations work offline and belong to the game.
const {floor,random,min,max,sin}=Math
const minor=[0,2,3,5,7,8,10],major=[0,2,4,5,7,9,11],dorian=[0,2,3,5,7,9,10],pent=[0,3,5,7,10],bhairavi=[0,1,3,5,7,8,10],khamaj=[0,2,4,5,7,9,10]
// Chords are scale steps. x hits, o is a softer hit.
export const styles=[
 {name:'Valley Pulse',kind:'House',tempo:[120,126],scale:minor,chords:[[0,5,2,6],[0,3,5,4],[5,6,0,0],[0,2,3,5]],kick:'x...x...x...x...',clap:'....x.......x...',hat:'..x...x...x...x.',shake:'o.oo.o.oo.oo.o.o',bass:'..x..x..x.x...x.',tone:'round',stab:'x..x..x....x..x.',keys:'organ',lead:'pluck',pad:.5,words:['Sunday Terrace','Open Roof','Harbour Lights','Second Sunrise','Glass Elevator','Move the Valley','Warm Concrete']},
 {name:'Coast FM',kind:'Lo-fi',tempo:[74,86],scale:dorian,chords:[[1,4,0,5],[3,6,2,5],[0,3,1,4],[5,1,4,0]],kick:'x......x..x.....',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.xo',bass:'x.....x...x.....',tone:'sub',stab:'x.........x.....',keys:'tine',lead:'flute',pad:.35,swing:.17,seventh:true,words:['Rain on the Pier','Window Seat','Slow Ferry','Paper Boats','Coconut Shade','Last Local Train','Tea at Four']},
 {name:'Night Run',kind:'Synthwave',tempo:[98,112],scale:minor,chords:[[0,5,2,6],[0,6,5,6],[5,6,0,2],[0,3,5,6]],kick:'x...x...x...x...',snare:'....x.......x...',hat:'x.o.x.o.x.o.x.o.',bass:'x.x.x.x.x.x.x.x.',tone:'saw',stab:'',keys:'arp',lead:'saw',pad:1,words:['Neon Ghat','Tail Lights','Midnight Toll','Chrome Horizon','Redline Romance','Afterglow 88','No Speed Limit']},
 {name:'Apex FM',kind:'EDM',tempo:[126,134],scale:minor,chords:[[5,6,0,2],[0,5,2,6],[0,2,6,5],[3,5,0,6]],kick:'x...x...x...x...',clap:'....x.......x...',hat:'..x...x...x...x.',shake:'x.xxx.xxx.xxx.xx',bass:'..xx..xx..xx..xx',tone:'saw',stab:'x..x..x...x..x..',keys:'super',lead:'super',pad:.8,build:true,words:['Launch Control','Full Boost','Skyline Drop','Hands Off the Brake','Zero to Everything','Pulse Limiter','Top Gear Heart']},
 {name:'Konkan Beats',kind:'Folk fusion',tempo:[92,108],scale:khamaj,other:bhairavi,chords:[[0,3,0,4],[0,6,3,0],[0,4,3,0],[0,1,0,6]],kick:'x.....x...x.....',tabla:'x.oxo.xox.oxo.xx',hat:'....o.......o...',shake:'x.o.x.o.x.o.x.o.',bass:'x.....x...x...x.',tone:'round',stab:'',keys:'strum',lead:'bansuri',pad:.3,drone:true,words:['Monsoon Mela','Red Earth','Amboli Rain','Palkhi Road','Mango Season','Sahyadri Morning','Dhol by the River']},
 {name:'Redline Rock',kind:'Rock',tempo:[126,148],scale:minor,chords:[[0,5,2,6],[0,6,5,6],[0,2,3,5],[0,0,5,6]],kick:'x.....x.x.x.....',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.x.',bass:'x.x.x.x.x.x.x.x.',tone:'pick',stab:'x.xx.xx.x.xx.xx.',keys:'drive',lead:'drive',pad:0,words:['Burn the Clutch','Gravel Teeth','Loud Pedal','Broken Barrier','Iron Valley','Run It Back','Smoke Signals']},
 {name:'Bass District',kind:'Hip-hop',tempo:[68,78],scale:minor,chords:[[0,0,5,6],[0,3,0,5],[0,5,3,4],[0,1,0,6]],kick:'x.....x..x......',clap:'........x.......',hat:'x.xxx.x.x.xxx.xx',bass:'x.....x..x......',tone:'808',stab:'x.......x.......',keys:'bell',lead:'bell',pad:.25,roll:true,words:['Low Rider Lane','City Weight','Parking Lot Kings','Streetlight Sermon','Heavy Doors','Two Blocks Down','Cold Coffee']},
 {name:'Tunnel Vision',kind:'Drum & bass',tempo:[170,176],scale:minor,chords:[[0,5,6,2],[0,0,5,6],[5,6,0,0],[0,2,5,3]],kick:'x.........x.....',snare:'....x.......x...',hat:'x.xox.xox.xox.xo',shake:'..o...o...o...o.',bass:'x..x..x...x..x..',tone:'reese',stab:'x...............',keys:'tine',lead:'pluck',pad:.9,words:['Under the Ridge','Echo Portal','Fast Water','Night Shift','Pressure Drop','Forward Motion','Concrete River']}]
const pick=(a,r)=>a[floor(a.length*r())]
function dice(seed){let s=seed%2147483646+1;return ()=>(s=s*16807%2147483647)/2147483647}
// Decide a whole song: key, chords, a tune that comes back, and how it builds up.
export function write(style,seed){
 const r=dice(seed),scale=style.other&&r()<.4?style.other:style.scale
 const verse=pick(style.chords,r),chorus=pick(style.chords.filter(c=>c!==verse),r)
 // A two-bar idea, its answer, and a higher version for the chorus.
 const idea=()=>{
  const line=[];let at=floor(r()*5),t=0
  while(t<32){const long=pick([2,2,3,4,4,6],r);if(r()<.8||!line.length)line.push([t,at,min(long,32-t)]);at=max(-2,min(9,at+pick([-2,-1,-1,1,1,2,3,-3],r)));t+=long}
  return line
 }
 const a=idea(),b=a.map(([t,n,l],i)=>i>a.length*.6?[t,n+pick([-1,1,2],r),l]:[t,n,l]),c=idea().map(([t,n,l])=>[t,n+3,l])
 const plan=[['intro',4],['verse',16],['lift',4],['chorus',16],['break',8],['verse',8],['lift',4],['chorus',16],['outro',6]]
 const bars=plan.flatMap(([part,n])=>Array.from({length:n},(_,i)=>({part,i,n})))
 return {style,scale,bars,verse,chorus,tunes:[a,b,c],root:38+floor(r()*9),tempo:style.tempo[0]+r()*(style.tempo[1]-style.tempo[0]),title:pick(style.words,r)}
}
export function band(ctx,out){
 const bus=ctx.createDynamicsCompressor();bus.threshold.value=-15;bus.ratio.value=3.4;bus.attack.value=.006;bus.release.value=.16
 const trim=ctx.createGain();trim.gain.value=.82;bus.connect(trim).connect(out)
 // Kicks push the pads and bass down for a moment.
 const duck=ctx.createGain();duck.connect(bus)
 const echo=ctx.createDelay(1.4),loop=ctx.createGain(),damp=ctx.createBiquadFilter(),wet=ctx.createGain();loop.gain.value=.34;wet.gain.value=.5;damp.type='lowpass';damp.frequency.value=3600
 echo.connect(damp).connect(loop).connect(echo);damp.connect(wet).connect(bus)
 const hall=ctx.createConvolver(),tail=ctx.createBuffer(2,floor(ctx.sampleRate*1.9),ctx.sampleRate)
 for(let c=0;c<2;c++){const d=tail.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(random()*2-1)*(1-i/d.length)**3.2}
 hall.buffer=tail;const room=ctx.createGain();room.gain.value=.3;hall.connect(room).connect(bus)
 const noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);{const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=random()*2-1}
 const dirt=ctx.createWaveShaper();{const k=new Float32Array(1025);for(let i=0;i<1025;i++){const x=i/512-1;k[i]=Math.tanh(x*7)*.72}dirt.curve=k}
 const cab=ctx.createBiquadFilter();cab.type='lowpass';cab.frequency.value=3900;const amp=ctx.createGain();amp.gain.value=.34;dirt.connect(cab).connect(amp).connect(bus);amp.connect(hall)
 const hz=n=>440*2**((n-69)/12)
 let live=0
 // One voice: sources through a filter and an envelope.
 function voice(t,len,vol,{to=duck,pan=0,filter,attack=.006,hold=.6,release=.08,send=0,delay=0}={}){
  const g=ctx.createGain(),ends=t+len+release;let into=g
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.setTargetAtTime(vol*hold,t+attack,max(.02,len*.4));g.gain.setTargetAtTime(0,t+len,release*.35)
  if(filter){const f=ctx.createBiquadFilter();f.type=filter.type||'lowpass';f.Q.value=filter.q??.9;f.frequency.setValueAtTime(filter.from,t);if(filter.to)f.frequency.exponentialRampToValueAtTime(filter.to,t+(filter.time||len));f.connect(g);into=f}
  let last=g;if(pan){last=ctx.createStereoPanner();last.pan.value=pan;g.connect(last)}
  last.connect(to);if(send)last.connect(gainTo(hall,send));if(delay)last.connect(gainTo(echo,delay))
  return {into,osc(type,note,{detune=0,bend=0,level=1,vibrato=0}={}){
   const o=ctx.createOscillator();o.type=type;o.detune.value=detune;const f=hz(note);if(bend){o.frequency.setValueAtTime(hz(note+bend),t);o.frequency.exponentialRampToValueAtTime(f,t+.05)}else o.frequency.value=f
   if(vibrato){const l=ctx.createOscillator(),d=ctx.createGain();l.frequency.value=5.3;d.gain.setValueAtTime(0,t);d.gain.linearRampToValueAtTime(vibrato,t+min(.4,len));l.connect(d).connect(o.detune);l.start(t);l.stop(ends)}
   if(level!==1){const q=ctx.createGain();q.gain.value=level;o.connect(q).connect(into)}else o.connect(into)
   live++;o.onended=()=>live--;o.start(t);o.stop(ends);return o
  },hiss(level=1){const s=ctx.createBufferSource(),q=ctx.createGain();s.buffer=noise;s.loop=true;q.gain.value=level;s.connect(q).connect(into);s.start(t,random()*.8);s.stop(ends);return s}}
 }
 const sends=new Map()
 function gainTo(node,v){const k=(node===hall?'h':'e')+v;if(!sends.has(k)){const g=ctx.createGain();g.gain.value=v;g.connect(node);sends.set(k,g)}return sends.get(k)}
 function drum(kind,t,v,pan=0){
  if(kind==='kick'||kind==='deep'){
   const x=voice(t,kind==='deep'?.3:.16,v*.95,{to:bus,hold:.5,attack:.002,release:.12}),o=x.osc('sine',28);o.frequency.setValueAtTime(155,t);o.frequency.exponentialRampToValueAtTime(kind==='deep'?41:47,t+.085)
   duck.gain.cancelScheduledValues(t);duck.gain.setValueAtTime(.42,t);duck.gain.linearRampToValueAtTime(1,t+.2)
   voice(t,.008,v*.2,{to:bus,release:.01,filter:{type:'highpass',from:2600}}).hiss()
  }else if(kind==='snare'){
   voice(t,.05,v*.46,{to:bus,hold:.35,release:.13,filter:{type:'highpass',from:1300},send:.35}).hiss()
   const o=voice(t,.045,v*.42,{to:bus,release:.07}).osc('triangle',55);o.frequency.setValueAtTime(248,t);o.frequency.exponentialRampToValueAtTime(172,t+.06)
  }else if(kind==='clap'){for(const d of [0,.011,.024])voice(t+d,d?.05:.008,v*.36,{to:bus,release:d===.024?.14:.015,filter:{type:'bandpass',from:1500,q:1.1},send:d===.024?.4:0}).hiss()
  }else if(kind==='hat'||kind==='open')voice(t,kind==='open'?.13:.022,v*.17,{to:bus,pan,attack:.002,release:kind==='open'?.13:.035,filter:{type:'highpass',from:7600}}).hiss()
  else if(kind==='shake')voice(t,.03,v*.07,{to:bus,pan,attack:.014,release:.04,filter:{type:'bandpass',from:6200,q:1.4}}).hiss()
  else if(kind==='tabla'){
   // High ringing right hand; the left hand bends up from below.
   const x=voice(t,.1,v*.3,{to:bus,pan:.2,hold:.3,release:.16,send:.18});x.osc('sine',67);x.osc('sine',79.3,{level:.42});x.osc('sine',86,{level:.2})
   voice(t,.006,v*.18,{to:bus,release:.012,filter:{type:'bandpass',from:2500}}).hiss()
  }else if(kind==='ge'){const o=voice(t,.2,v*.55,{to:bus,pan:-.2,hold:.55,release:.16}).osc('sine',40);o.frequency.setValueAtTime(74,t);o.frequency.linearRampToValueAtTime(112,t+.17)}
 }
 function bass(tone,t,n,len,v){
  if(tone==='808'){const x=voice(t,len,v*.62,{hold:.7,release:.2});x.osc('sine',n-12,{bend:9});x.osc('triangle',n-12,{level:.2,bend:9})}
  else if(tone==='sub'){const x=voice(t,len,v*.5,{hold:.75,release:.09,filter:{from:700}});x.osc('sine',n-12);x.osc('triangle',n-12,{level:.45})}
  else if(tone==='reese'){const x=voice(t,len,v*.3,{hold:.9,filter:{from:260,to:820,q:2.2}});x.osc('sawtooth',n-12,{detune:-14});x.osc('sawtooth',n-12,{detune:13});x.osc('sine',n-12,{level:1.1})}
  else if(tone==='pick'){const x=voice(t,len,v*.34,{hold:.6,filter:{from:1500,to:480,time:.12}});x.osc('sawtooth',n-12);x.osc('square',n-12,{level:.35,detune:5})}
  else if(tone==='saw'){const x=voice(t,len*.8,v*.34,{hold:.6,filter:{from:1350,to:240,time:.14,q:3}});x.osc('sawtooth',n-12);x.osc('sine',n-12,{level:.8})}
  else{const x=voice(t,len*.8,v*.44,{hold:.6,filter:{from:900,to:300,time:.12,q:2}});x.osc('triangle',n-12);x.osc('square',n-12,{level:.2})}
 }
 function chord(keys,t,notes,len,v){
  notes.forEach((n,i)=>{
   const pan=(i/(notes.length-1||1)-.5)*.7
   if(keys==='organ'){const x=voice(t,min(len,.16),v*.13,{pan,filter:{from:2600,to:700,time:.16},send:.18,delay:.16});x.osc('square',n,{level:.5});x.osc('sine',n+12)}
   else if(keys==='tine'){const x=voice(t+i*.012,len,v*.13,{pan,hold:.25,release:.4,send:.3});x.osc('sine',n);x.osc('sine',n+12,{level:.3});x.osc('sine',n+31,{level:.06})}
   else if(keys==='super'){const x=voice(t,min(len,.24),v*.068,{pan,hold:.6,release:.14,filter:{from:6400,to:2200,time:.25},send:.25});for(const d of [-17,-6,5,16])x.osc('sawtooth',n+12,{detune:d})}
   else if(keys==='strum'){const x=voice(t+i*.02,.3,v*.12,{pan,hold:.2,release:.3,filter:{from:4200,to:900,time:.25},send:.22});x.osc('sawtooth',n+12,{level:.6});x.osc('triangle',n+12)}
   else if(keys==='bell'){const x=voice(t,.5,v*.1,{pan,hold:.2,release:.6,send:.4,delay:.12});x.osc('sine',n+12);x.osc('sine',n+31,{level:.32});x.osc('sine',n+43.1,{level:.12})}
  })
  if(keys==='drive'){const x=voice(t,len,v*.34,{to:dirt,hold:.8,release:.05});for(const n of [notes[0],notes[0]+7,notes[0]+12]){x.osc('sawtooth',n,{detune:-6,level:.4});x.osc('sawtooth',n,{detune:7,level:.4})}}
 }
 function pad(t,notes,len,v){
  notes.forEach((n,i)=>{const x=voice(t,len,v*.052,{pan:i%2?.55:-.55,attack:min(.6,len*.3),hold:1,release:.6,filter:{from:500,to:1900,time:len,q:.7},send:.4});x.osc('sawtooth',n,{detune:-9});x.osc('sawtooth',n,{detune:8})})
 }
 function sing(kind,t,n,len,v){
  if(kind==='flute'||kind==='bansuri'){const x=voice(t,len,v*.2,{attack:.05,hold:.85,release:.12,send:.5,delay:.12});x.osc('sine',n+12,{vibrato:16,bend:kind==='bansuri'?-1:0});x.osc('triangle',n+12,{level:.2,vibrato:16,bend:kind==='bansuri'?-1:0});x.hiss(.02)}
  else if(kind==='saw'){const x=voice(t,len,v*.11,{attack:.02,hold:.8,release:.16,filter:{from:3800,to:1700},send:.35,delay:.3});x.osc('sawtooth',n+12,{detune:-7,vibrato:9});x.osc('sawtooth',n+12,{detune:7,vibrato:9});x.osc('square',n,{level:.3})}
  else if(kind==='super'){const x=voice(t,len*.9,v*.075,{hold:.8,release:.12,filter:{from:7500,to:3200},send:.35,delay:.2});for(const d of [-19,-7,6,18])x.osc('sawtooth',n+12,{detune:d})}
  else if(kind==='drive'){const x=voice(t,len,v*.3,{to:dirt,hold:.85,release:.08});x.osc('sawtooth',n+12,{vibrato:14,level:.7})}
  else if(kind==='bell'){const x=voice(t,.3,v*.14,{hold:.25,release:.6,send:.4,delay:.25});x.osc('sine',n+12);x.osc('sine',n+31,{level:.3})}
  else{const x=voice(t,min(len,.3),v*.17,{hold:.25,release:.2,filter:{from:4800,to:700,time:.2,q:2},send:.25,delay:.3});x.osc('sawtooth',n+12,{level:.7});x.osc('triangle',n+12)}
 }
 return {get live(){return live},
  tempo(v){echo.delayTime.setTargetAtTime(min(1.3,45/v),ctx.currentTime,.05)},
  // Plays one sixteenth of a song.
  step(song,at,t){
   const {style:s,scale,root}=song,bar=song.bars[floor(at/16)],k=at%16,unit=15/song.tempo
   const {part,i,n}=bar,big=part==='chorus',thin=part==='intro'||part==='outro',calm=part==='break',lift=part==='lift',time=t+(s.swing&&k%2?unit*s.swing:0)+random()*.003
   const tone=d=>root+scale[(d%scale.length+scale.length)%scale.length]+12*floor(d/scale.length)
   const steps=big?song.chorus:song.verse,here=steps[i%4],notes=[0,2,4,...(s.seventh||big?[6]:[])].map(q=>{let v=tone(here+q)+12;while(v>root+25)v-=12;return v}).sort((a,b)=>a-b)
   const hit=(line,v=1)=>line?.[k]==='x'?v:line?.[k]==='o'?v*.5:0
   const last=i===n-1,on=(line,v)=>{const q=hit(line,v);return q?q*(.9+random()*.14):0}
   let q
   // Drums
   if(!calm&&!(thin&&i<2)&&!(lift&&s.build&&i>1)&&!(last&&k>11&&!thin)){if(q=on(s.kick,1))drum(s.tone==='808'?'deep':'kick',time,q)}
   if(!thin&&!calm){if(q=on(s.snare,.95))drum('snare',time,q);if(q=on(s.clap,.95))drum('clap',time,q)}
   if(part!=='intro'||i>1){if(q=on(s.hat,big?1:.8))drum('hat',time,q,k%4?.25:-.2);if(big&&k%4===2&&s.kick==='x...x...x...x...')drum('open',time,.8,.1)}
   if((big||part==='verse'&&i>7)&&(q=on(s.shake,1)))drum('shake',time,q,-.35)
   if(s.tabla&&!thin){if(q=on(s.tabla,1)){drum('tabla',time,q);if(k%8===0||k===6||k===14)drum('ge',time,q)}}
   if(s.roll&&!thin&&!calm&&k===14&&i%2)for(let j=0;j<4;j++)drum('hat',time+j*unit/2,.6+.1*j)
   if(lift&&s.build&&(i===n-1||k%2===0&&i>0))drum('snare',time,.25+.6*(i*16+k)/(n*16))
   else if(last&&!thin&&k>11)drum('snare',time,.4+.13*(k-11))
   // Bass follows the chord, with a step up now and then.
   if(!calm&&!(thin&&i<2)&&(q=hit(s.bass,1))){let len=1;while(len<6&&k+len<16&&s.bass[k+len]==='.')len++;bass(s.tone,time,tone(here)+(k>11&&i%4===3?7:0),unit*len,q)}
   // Harmony
   if(k===0&&s.pad&&(big||calm||lift||part==='intro'||s.pad>.6))pad(time,notes,unit*16,s.pad*(big?1:.8))
   if(s.drone&&k%8===0)for(const [d,v] of [[0,.5],[7,.35],[12,.4]])sing('pluck',time+d*.012,root+d,unit*6,v*.5)
   if(s.keys==='arp'){if(!thin||i>1)sing('pluck',time,notes[[0,1,2,1,3,2,1,2][k%8]%notes.length]+(k%16>7?12:0),unit*1.4,big?.62:.45)}
   else if(s.keys==='strum'){if('x..x..x.x..x.xx.'[k]==='x'&&!thin)chord('strum',time,notes,unit*2,.9)}
   else if(!(part==='verse'&&s.keys==='super')&&!(thin&&s.keys==='drive'&&i<2)&&(q=hit(s.stab,1))){let len=1;while(len<8&&k+len<16&&s.stab[k+len]==='.')len++;chord(s.keys,time,notes,unit*len,q*(big?1:.8))}
   // Tune: the same idea returns, rises in the chorus and rests in between.
   if(big||calm&&i>3||part==='verse'&&i>3&&i%8<6||lift){
    const line=big?song.tunes[2]:song.tunes[floor(i/2)%2],spot=(i%2)*16+k
    for(const [t0,d,l] of line)if(t0===spot)sing(s.lead,time,tone(d)+12,unit*l*.92,big?1:.72)
   }
  }
 }
}
