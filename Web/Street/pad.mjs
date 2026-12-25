// Game controller. Triggers drive and brake, the left stick steers.
export function controller({press}){
 let held={},used=false
 const map={1:'e',2:' ',3:'c',4:'down',5:'up',8:'map',9:'p',10:'h',12:'h',13:'r',14:'t',15:'v'}
 return keys=>{
  const pad=[...(navigator.getGamepads?.()||[])].find(g=>g?.connected&&g.mapping==='standard')
  if(!pad)return
  const {axes,buttons}=pad,x=Math.abs(axes[0])>.12?Math.sign(axes[0])*((Math.abs(axes[0])-.12)/.88)**1.35:0
  const gas=buttons[7].value>.12||buttons[0].pressed,brake=buttons[6].value>.12
  const now=x||gas||brake||buttons[2].pressed
  // Let go of the keys once, so the keyboard keeps working beside the pad.
  if(now||used){keys.w=gas;keys.s=brake;keys[' ']=buttons[2].pressed;keys.axis=x}
  used=!!now
  for(const [i,k] of Object.entries(map)){
   const on=!!buttons[i]?.pressed
   if(on&&!held[i]&&k!==' ')press(k)
   held[i]=on
  }
 }
}
