// Randomised sequences shared by both drivers from the host's seed.
export function conditions(mode,seed,seconds){
 if(+mode>=0)return +mode
 const phase=seconds/36,i=Math.floor(phase)
 function pick(j){
  let x=(seed+Math.imul(0x9e3779b9,j>>1))|0
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  const n=(x^(x>>>16))>>>0
  return [0,.48,1][(n%3+(j%2)*(1+((n>>>5)%2)))%3]
 }
 const k=Math.max(0,(phase-i-.65)/.35)
 return pick(i)+(pick(i+1)-pick(i))*k*k*(3-2*k)
}
