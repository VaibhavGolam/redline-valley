globalThis.location={hash:'#up'}
const {L,at,angle,height}=await import('../../Web/track.mjs')
const data=JSON.parse((await import('node:fs')).readFileSync(new URL('amboli.json',import.meta.url)))
const grid=atob(data.grid)
for(let s=0;s<L;s+=500){
 const [x,z]=at(s),a=angle(s),h=height(s)
 console.log(s,(15.9+z/110658).toFixed(5),(73.82-x/107060).toFixed(5),Math.round(h),...[-1,1].map(sign=>4*grid.charCodeAt(Math.round((x+20000+Math.cos(a)*sign*40)/40)+551*Math.round((z+2000-Math.sin(a)*sign*40)/40))-Math.round(h)))
}
