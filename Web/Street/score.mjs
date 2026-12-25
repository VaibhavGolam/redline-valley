import {wallet,money} from './wallet.mjs'
const {abs,min,max,hypot,sin,cos}=Math
// Drift points with a chain that grows while you keep sliding. A crash loses the lot.
const ranks=[[6000,'LEGENDARY'],[3000,'INSANE'],[1500,'GREAT DRIFT'],[600,'NICE DRIFT'],[0,'DRIFT']]
export function scoring({show,hide,toast,level=()=>{}}){
 let shine=false,step=1,side=0,flips=0,points=0,chain=1,quiet=9,slide=0,near=new Map(),clean=0,closest=0,lastHit=0
 function bank(){
  const total=Math.round(points*chain)
  if(total>=60){
   const coins=wallet.earn(total/18*(shine?1.2:1))
   const best=wallet.best('drift',total,true)
   if(best)wallet.data.drift=total
   show(ranks.find(r=>total>=r[0])[1]+'  '+total.toLocaleString('en-IN'),'+'+money(coins)+(best?'   ·   NEW BEST':''),'done')
   banked=total
  }else hide()
  points=0;chain=step=1;slide=side=flips=0
 }
 let banked=0
 return {
  get live(){return points*chain},
  take(){const n=banked;banked=0;return n},
  reset(){points=0;chain=step=1;slide=side=flips=0;quiet=9;near.clear();hide()},
  update(p,dt,fleet,active=true){
   const speed=hypot(p.v,p.lat);shine=p.shine>0
   const crash=p.contact&&p.contact.force>.12
   if(crash){
    clean=0
    if(points>40)show('DRIFT LOST','Crashed','lost')
    points=0;chain=step=1;slide=side=flips=0;quiet=9
    near.clear();return
   }
   const sliding=active&&p.vehicle!=='bike'&&!p.air&&p.slip>.14&&speed>4&&(p.skid||p.drift>.12||p.lat*p.lat>5)
   if(sliding){
    quiet=0;slide+=dt
    points+=min(.9,p.slip)*speed*dt*27
    // Swinging straight from one side to the other is worth extra.
    const now=Math.sign(p.lat);if(side&&now!==side&&p.slip>.2){flips++;toast('Switch   ×'+flips)}if(p.slip>.2)side=now
    chain=min(8,1+slide*.42+flips*.5)
    if(Math.floor(chain)>step){step=Math.floor(chain);level(step)}
   }else quiet+=dt
   if(points>0){
    if(quiet>1.7)bank()
    else show(Math.round(points).toLocaleString('en-IN'),'×'+chain.toFixed(1)+(quiet?'':'     '+Math.round(p.slip*57.3)+'°'),'live',max(0,1-quiet/1.7))
   }
   // Close passes against moving traffic.
   for(const f of fleet){
    const m=f.mesh
    if(!m?.visible)continue
    const dx=m.position.x-p.x,dz=m.position.z-p.z,d=hypot(dx,dz)
    if(d>9){if(near.has(m)){const n=near.get(m);near.delete(m);if(n.min<2.55&&n.rel>11&&speed>11){wallet.earn(15);toast('Near miss   +'+money(15));closest++}}continue}
    const side=abs(dx*cos(p.a)-dz*sin(p.a)),a=m.rotation.y,v=f.v*(f.dir<0?1:1)
    const rel=hypot(sin(p.a)*p.v-sin(a)*v,cos(p.a)*p.v-cos(a)*v),q=near.get(m)||{min:99,rel:0}
    if(abs(dx*sin(p.a)+dz*cos(p.a))<3)q.min=min(q.min,side)
    q.rel=max(q.rel,rel);near.set(m,q)
   }
   // Every kilometre without a scratch pays a little.
   clean+=speed*dt
   if(clean>1000){clean-=1000;wallet.earn(40);toast('Clean kilometre   +'+money(40))}
  }
 }
}
