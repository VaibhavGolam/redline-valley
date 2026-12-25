import {fleet} from './fleet.mjs'
// Synthesised straight-six and hatchback inline-four. A waveform cycle spans two crank revolutions.
// Each tail section has a resonant band, roll-off, bass response and overrun.
export function engine(ctx){
 const tail=[
  [580,1,1,1], [424,1.2,1.43,1.26], [685,1.13,1.12,1.13],
  [810,1.43,1.18,1.55], [1050,1.56,.94,1.72], [352,.64,1.15,.51]
 ]
 const out=ctx.createGain(), cabin=ctx.createBiquadFilter()
 out.gain.value=0
 cabin.type='lowpass';cabin.Q.value=-3
 const limiter=ctx.createDynamicsCompressor()
 limiter.threshold.value=-7;limiter.knee.value=6;limiter.ratio.value=10
 limiter.attack.value=.002;limiter.release.value=.105
 cabin.connect(out);out.connect(limiter);limiter.connect(ctx.destination)
 function voice(source,type,f,q){
  const filter=ctx.createBiquadFilter(),level=ctx.createGain()
  filter.type=type;filter.frequency.value=f;filter.Q.value=q
  level.gain.value=0;source.connect(filter);filter.connect(level);level.connect(cabin)
  return {level:level.gain,cut:filter.frequency}
 }
 function bank(shape,phase,type,f,q){
  function wave(cylinders,split=false){
   const real=new Float32Array(161),imag=new Float32Array(161)
   // Slightly different pulse strengths and timing keep the exhaust from
   // collapsing into a single pure tone at three times crank speed.
   // The Skynix pairs two triple-pulse collectors. A slight relative delay
   // produces a different balance of the 1.5, 3 and 6 engine orders.
   const weights=split?[1.25,.75,1.16,.78,1.23,.85]:[1.22,.78,1.14,.83,1.12,.81]
   for(let h=2;h<real.length;h++){
    for(let j=0;j<cylinders;j++){
     const a=h*(j*2*Math.PI/cylinders+(split?.038*(j%2):.007*Math.sin(j*4)))+phase*Math.sqrt(h)
     const level=weights[j]*shape(h/cylinders)*(split?1+.84*Math.exp(-(((h-19)/9)**2)):1)
     real[h]+=level*Math.cos(a);imag[h]+=level*Math.sin(a)
    }
   }
   return ctx.createPeriodicWave(real,imag)
  }
  const osc=ctx.createOscillator(),waves=[wave(6),wave(4),wave(6,true)]
  osc.setPeriodicWave(waves[0])
  const path=voice(osc,type,f,q)
  osc.start()
  return {...path,detune:osc.detune,hz:osc.frequency,profile:index=>osc.setPeriodicWave(waves[index])}
 }
 const exhaust=bank(n=>1/(.55+n**1.16),.42,'lowpass',800,1)
 const intake=bank(n=>Math.exp(-n*.175),-1.8,'bandpass',950,.92)
 const body=bank(n=>Math.exp(-n*.7),1.2,'lowpass',305,1)
 // A fixed exhaust resonance changes which harmonics stand out on a sweep.
 const rasp=bank(n=>Math.exp(-n*.093),.9,'bandpass',580,1.68)
 const cam=bank(n=>Math.exp(-n*.103),-.32,'bandpass',1890,1.38)
 // Feed one three-cylinder bank into a long resonator, retaining the
 // lower half-order in the exhaust below the sharper six-pulse note.
 const collector=bank(n=>Math.exp(-n*.86),2.1,'lowpass',264,.35)
 const layers=[exhaust,intake,body,rasp,cam,collector]
 let profile=0
 const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
 const samples=noise.getChannelData(0)
 for(let i=0;i<samples.length;i++)samples[i]=2*Math.random()-1
 const air=ctx.createBufferSource();air.buffer=noise;air.loop=true;air.start()
 const hiss=voice(air,'bandpass',2400,.8),rumble=voice(air,'lowpass',270,1)
 const breath=voice(air,'bandpass',1300,1.36)
 // The crank doesn't spin at exactly constant speed between ignition
 // events. Correlate this small pitch variation across the harmonic banks.
 const flutter=ctx.createBiquadFilter(),irregular=ctx.createGain()
 flutter.frequency.value=39;irregular.gain.value=0
 air.connect(flutter);flutter.connect(irregular)
 for(const layer of layers)irregular.connect(layer.detune)
 const turbo=voice(air,'bandpass',1300,38),second=voice(air,'bandpass',1680,53)
 // Modulate filtered broadband combustion noise at the firing rate.
 const pulse=ctx.createOscillator(),depth=ctx.createGain()
 pulse.connect(depth);depth.connect(rumble.level);depth.gain.value=0;pulse.start()
 const set=(param,v,t,k=.032)=>param.setTargetAtTime(v,t,k)
 let gear=1,boost=0,previous=0,armed=false
 function burst(t,level,f,end,length,q){
  const src=ctx.createBufferSource();src.buffer=noise
  const b=voice(src,'bandpass',f,q)
  b.cut.setValueAtTime(f,t);b.cut.exponentialRampToValueAtTime(end,t+length)
  b.level.setValueAtTime(0,t);b.level.linearRampToValueAtTime(level,t+.012)
  b.level.exponentialRampToValueAtTime(.0001,t+length)
  src.start(t,Math.random());src.stop(t+length+.01)
 }
 function reset(){
  out.gain.setTargetAtTime(0,ctx.currentTime,.012)
  boost=previous=0;armed=false;gear=1
 }
 function update(p,inside,dt,t=ctx.currentTime){
  const car=fleet[p.vehicle],kind=car?car.voice:p.vehicle,electric=kind==='electric'
  const hatch=kind==='hatch',lift=hatch?p.lift||0:0
  const sky=kind==='skynix',next=hatch?1:sky?2:0
  if(next!==profile){for(const layer of layers)layer.profile(next);profile=next}
  const {motor=0,pipe=0,turbo:kit=0}=p.tune||{}
  const [band,brightness,bass,burble]=tail[pipe]
  const enabled=!electric&&p.vehicle!=='bike'&&p.turbo!=='off'&&!!kit,sport=p.turbo==='sport'
  const twins=kit===2,stage=motor/3
  if(!enabled)boost=0
  const load=p.gas,rev=Math.min(1,p.rpm/6200)
  const cut=p.shift>.086*(p.tune?.shift||1),up=gear>0&&p.gear>gear
  const down=p.gear>0&&p.gear<gear
  if(enabled&&previous<.18&&load>=.18)burst(t,sport?.22:.13,475,1770,.29,1.05)
  if(load>.59)armed=true
  if(armed&&load<.55){
   armed=false
   if(boost>.05&&sport){
    for(let i=0;i<5;i++)burst(t+i*.075+i*i*.004,1.07*boost*.76**i,3100-i*325,900-i*105,.126+i*.013,2.9)
   }else if(boost>.05){
    burst(t,.66*boost,3500,680,.67,.92)
    burst(t+.082,.12*boost,2100,790,.29,1.4)
   }
   if(rev>.43&&!electric){
    burst(t+.05,.29*burble,band*.36,73,.145,1.3)
    if(motor>=2||sky)burst(t+.104,.16*burble,620+motor*120,125,.09,1.7)
    burst(t+.176,.11*burble,163,64,.125,1.2)
   }
  }
  if((up||down)&&!electric){
   burst(t,.21,160,55,.135,1.5)
   if(up&&motor>1&&rev>.48)burst(t+.032,.15*burble*stage,750,132,.09,1.1)
   if(up&&boost>.05)burst(t,(sport?.52:.32)*boost,2600,840,.265,1)
  }
  gear=p.gear
  boost+=((p.boost||0)-boost)*(1-Math.exp(-dt*18))
  if(!enabled)boost=0
  previous=load
  const throttle=cut?(p.shift<.16&&down?.7:.06):load
  const rpm=p.rpm*(p.vehicle==='bike'?1.38:kind==='suv'?.85:1)*(car?.pitch||1)+(Math.sin(t*17)*9+Math.sin(t*31)*6)*(1-rev)
  for(const layer of layers)set(layer.hz,layer===collector?rpm/240:rpm/120,t,.016)
  set(irregular.gain,sky?250+125*throttle:120+60*stage,t)
  set(collector.level,sky?(.19+.204*throttle+.093*rev)*bass:0,t,.027)
  set(collector.cut,170+rev*134+throttle*38,t)
  set(breath.cut,490+rev*880+stage*215,t)
  set(breath.level,sky?.055+throttle*(.18+.18*rev+.14*stage):.036*stage,t)
  set(pulse.frequency,rpm/(hatch?30:20),t,.016)
  const bite=rev*throttle
  const resonance=sky?1.19:kind==='suv'?.81:kind==='e30'?1.08:1
  const open=stage*throttle
  set(cam.cut,sky?1470+rev*1280:1120+rev*1080,t)
  set(cam.level,(lift*.42+(sky?.21*rev**1.6:0)+stage*.13*rev)*throttle,t,.015)
  set(depth.gain,.055+throttle*(sky?.46:.22),t)
  set(rasp.cut,band*resonance+stage*270+rev*(sky?440:130),t)
  set(rasp.level,(.065+.26*throttle+.08*rev+.13*open)*Math.sqrt(brightness)*(sky?.69:1),t,.016)
  set(exhaust.cut,(320+rev*640+throttle*(680+rev*1900)+open*1120)*brightness,t)
  set(exhaust.level,((cut?.048:.095)+.055*rev+throttle*(.136+.03*stage)+(1-throttle)*rev*.045*burble)*(sky?.68:1),t,.019)
  set(body.cut,(sky?345:305)*resonance+(bass-1)*100,t)
  set(body.level,((cut?.063:.117)+.061*throttle-.05*rev)*bass,t)
  set(intake.cut,(480+rev*830+throttle*175+lift*620+open*400)*resonance,t)
  set(intake.level,.036+throttle*(sky?.104:.21)+bite*(.17+stage*.16),t,.023)
  set(rumble.level,.17+(sky?.49:.23)*throttle+.12*rev,t)
  set(rumble.cut,225+rev*420,t)
  set(hiss.level,.007+throttle*(.027+boost*.097),t)
  const whistle=710+boost*(sport?2850:1950)+rev*310
  set(turbo.cut,whistle*(twins?1.15:1),t,twins?.057:.098)
  set(turbo.level,boost*(sport?.56:.34),t,.048)
  set(second.cut,whistle*1.39,t,.085)
  set(second.level,twins?boost*(sport?.43:.27):0,t,.055)
  set(cabin.frequency,inside?1550+lift*750:7200,t,.08)
  if(electric){
   // Two gear whines over tyre noise in place of combustion.
   for(const layer of layers)set(layer.level,0,t,.02)
   set(rumble.level,.05+.1*rev,t);set(depth.gain,0,t)
   for(const [layer,ratio,level] of [[cam,3.1,.2],[body,1.55,.16]]){set(layer.hz,Math.abs(p.v)*ratio*4+60,t,.03);set(layer.cut,500+Math.abs(p.v)*52,t);set(layer.level,(.1+level*throttle)*Math.min(1,Math.abs(p.v)/6),t,.04)}
  }
  set(out.gain,(inside?.49:.68)*(sky?.84:1),t,.04)
 }
 return {update,reset}
}
