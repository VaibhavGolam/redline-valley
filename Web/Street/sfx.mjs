// Small synthesised sounds for the open world. Everything is made on the spot.
export function sounds(context){
 let noise,siren,tyres
 const ready=()=>{const c=context();return c&&c.state==='running'?c:null}
 function hiss(c){
  if(!noise){noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  const s=c.createBufferSource();s.buffer=noise;s.loop=true;return s
 }
 function tone(f,to,length,volume=.1,type='triangle',delay=0){
  const c=ready();if(!c)return
  const t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain()
  o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+length)
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+length)
  o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+length+.02)
 }
 function wash(f,length,volume=.2,q=.7,to=f){
  const c=ready();if(!c)return
  const t=c.currentTime,s=hiss(c),b=c.createBiquadFilter(),g=c.createGain()
  b.type='bandpass';b.Q.value=q;b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(to,t+length)
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(volume,t+Math.min(.2,length*.2));g.gain.setValueAtTime(volume,t+length*.7);g.gain.linearRampToValueAtTime(.0001,t+length)
  s.connect(b);b.connect(g);g.connect(c.destination);s.start(t);s.stop(t+length+.05)
 }
 return {
  coin(){tone(988,990,.09,.07,'square');tone(1319,1320,.22,.07,'square',.08)},
  star(){for(const [i,f] of [523,659,784,1047].entries())tone(f,f,.24,.09,'triangle',i*.09)},
  level(n){const f=392*2**(Math.min(n,8)*2/12);tone(f,f,.1,.055,'triangle');tone(f*1.5,f*1.5,.2,.055,'triangle',.07)},
  beep(high){tone(high?880:440,high?880:440,high?.55:.2,.16,'square')},
  fail(){tone(330,150,.6,.14,'sawtooth')},
  door(){wash(240,1.1,.16,2.5,190);tone(70,62,1,.12,'sawtooth')},
  spray(n){wash(4200,n,.12,.6)},water(n){wash(1500,n,.17,.4)},brush(n){wash(520,n,.2,1.4)},blow(n){wash(800,n,.22,.3)},
  crash(){wash(120,1.5,1.1,1,50);wash(1900,.7,.28,.6,300);tone(90,30,1.1,.5,'sine')},
  splash(){wash(900,2.4,.6,.3,350)},pop(){wash(1500,.18,.5,.8,300)},
  // Rubber on tarmac, or loose ground, while the wheels spin.
  squeal(level,loose){
   const c=ready()
   if(!c||!tyres&&!level)return
   if(!tyres){
    const g=c.createGain(),o=c.createOscillator(),w=c.createOscillator(),d=c.createGain(),f=c.createBiquadFilter(),s=hiss(c),b=c.createBiquadFilter(),a=c.createGain(),h=c.createGain()
    o.type='sawtooth';o.frequency.value=760;w.frequency.value=8.5;d.gain.value=42;f.type='bandpass';f.frequency.value=1250;f.Q.value=3.2;b.type='bandpass';b.frequency.value=1500;b.Q.value=.7;a.gain.value=.5;h.gain.value=.55
    w.connect(d);d.connect(o.frequency);o.connect(f);f.connect(a);a.connect(g);s.connect(b);b.connect(h);h.connect(g);g.gain.value=0;g.connect(c.destination);o.start();w.start();s.start()
    tyres={g:g.gain,a:a.gain}
   }
   tyres.g.setTargetAtTime(level*.15,c.currentTime,.06);tyres.a.setTargetAtTime(loose?.02:.5,c.currentTime,.05)
  },
  // One siren for the closest car. `near` runs from 0 to 1.
  siren(near,mode=0){
   const c=ready()
   if(!c)return
   if(!siren){
    if(!near)return
    const o=c.createOscillator(),g=c.createGain(),l=c.createOscillator(),d=c.createGain(),f=c.createBiquadFilter()
    o.type='square';o.frequency.value=920;l.frequency.value=.32;d.gain.value=330;f.type='bandpass';f.frequency.value=1100;f.Q.value=.8
    l.connect(d);d.connect(o.frequency);o.connect(f);f.connect(g);g.gain.value=0;g.connect(c.destination);o.start();l.start()
    siren={g:g.gain,l:l.frequency}
   }
   siren.g.setTargetAtTime(near*near*.075,c.currentTime,.12);siren.l.setTargetAtTime(mode?3.1:.32,c.currentTime,.05)
  }
 }
}
