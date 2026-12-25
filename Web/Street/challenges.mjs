import * as T from 'three'
import {roads,exits,pointAt,level,nearest,descent,TUBE,shore} from '../Blackwater/network.mjs'
import {ramps} from '../Blackwater/movement.mjs'
import {key} from '../Blackwater/regions.mjs'
import {wallet,money} from './wallet.mjs'
const {abs,sin,cos,hypot,min,max,atan2,PI,round}=Math
const wrap=a=>atan2(sin(a),cos(a))
export const RAMP={long:11,wide:3.7,high:1.55}
// Speed cameras on the straights, drift zones on the bends and jumps on the empty highways.
// The places come from the road plan, so every town gets its own.
function plan(){
 const list=[],far=(x,z,d)=>list.every(q=>hypot(q.x-x,q.z-z)>d)
 const straights=[],bends=[]
 for(const r of roads){
  if(exits.some(e=>e.route===r))continue
  for(let s=60;s<r.length-60;s+=25){
   const q=pointAt(r,s)
   if(r.segments.some(e=>e.near&&abs(e.s-s)<22))continue
   let run=0;for(let d=10;d<=260&&s-d>4;d+=10){if(abs(wrap(pointAt(r,s-d).a-q.a))>.16)break;run=d}
   if(run>=90&&s+30<r.length)straights.push({r,s,run,q})
   if(s+170<r.length){
    let turn=0,last=q.a;for(let d=10;d<=170;d+=10){const a=pointAt(r,s+d).a;turn+=abs(wrap(a-last));last=a}
    if(turn>1.5)bends.push({r,s,turn,q})
   }
  }
 }
 straights.sort((a,b)=>b.run-a.run)
 for(const {r,s,run,q} of straights){
  if(list.length===3)break
  if(!far(q.x,q.z,420))continue
  const top=min(175,round((80+run*.32)/5)*5)
  list.push({id:key+'-trap'+list.length,type:'trap',name:'Speed camera',x:q.x,z:q.z,a:q.a,r,s,goal:[top-35,top-15,top+5]})
 }
 bends.sort((a,b)=>b.turn-a.turn)
 let n=0
 for(const {r,s,turn,q} of bends){
  if(n===3)break
  const m=pointAt(r,s+85)
  if(!far(m.x,m.z,330))continue
  const base=round((210+turn*85)/50)*50
  list.push({id:key+'-drift'+n++,type:'drift',name:'Drift zone',x:m.x,z:m.z,a:m.a,r,s,to:s+170,goal:[base,base*2.4,base*4.4].map(v=>round(v/50)*50)})
 }
 n=0
 for(const e of exits){
  const open=e.route.length-TUBE
  if(open<430)continue
  let best=null
  for(let s=open-330;s>140;s-=10){
   const a=pointAt(e.route,s).a
   let bend=0;for(let d=-60;d<=110;d+=10)bend=max(bend,abs(wrap(pointAt(e.route,s+d).a-a)))
   if(!best||bend<best.bend-.01)best={s,bend}
  }
  if(!best||best.bend>.14)continue
  const q=pointAt(e.route,best.s),x=q.x+cos(q.a)*3,z=q.z-sin(q.a)*3
  list.push({id:key+'-jump'+n++,type:'jump',name:'Jump',x,z,a:q.a,r:e.route,s:best.s,goal:[14,24,34]})
 }
 return list
}
const colour={trap:0xffb12e,drift:0xff3f77,jump:0x43d3ff}
export const badge={trap:'📷',drift:'↻',jump:'▲'}
const unit={trap:' km/h',drift:' pts',jump:' m'}
export function challenges(scene,{toast,award}){
 let list=[],root=null,zone=null
 const plans=new Map()
 const post=new T.CylinderGeometry(.09,.09,1,8),cube=new T.BoxGeometry()
 function marker(q){
  const c=new T.MeshLambertMaterial({color:colour[q.type],emissive:colour[q.type],emissiveIntensity:.35}),dark=new T.MeshLambertMaterial({color:0x2b343b})
  const add=(g,m,x,y,z,sx,sy,sz,ry=0,rx=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,0,'YXZ');o.castShadow=true;root.add(o);return o}
  const w=q.r.width+.9
  if(q.type==='trap')for(const s of [-1,1]){
   const x=q.x+cos(q.a)*w*s,z=q.z-sin(q.a)*w*s,y=level(z,x)
   add(post,dark,x,y+1.9,z,1.4,3.8,1.4)
   const a=q.a+s*.5
   add(cube,c,x,y+3.9,z,.62,.5,.95,a);add(cube,dark,x-sin(a)*.5,y+3.9,z-cos(a)*.5,.34,.3,.1,a)
  }
  if(q.type==='drift')for(const at of [q.s,q.to])for(const s of [-1,1]){
   const g=pointAt(q.r,at),x=g.x+cos(g.a)*w*s,z=g.z-sin(g.a)*w*s,y=level(z,x)
   add(post,dark,x,y+1.3,z,1,2.6,1)
   for(let k=0;k<3;k++)add(cube,c,x,y+1.2+k*.55,z,.95,.3,.08,g.a+(k%2?.06:-.06))
  }
  if(q.type==='jump'){
   const {long,wide,high}=RAMP,y=level(q.z,q.x),e=.5
   // Wedge with the lip at +Z.
   const shape=new T.Shape([new T.Vector2(0,-.4),new T.Vector2(long,-.4),new T.Vector2(long,high),new T.Vector2(long*.5,high*.36),new T.Vector2(0,.02)])
   const g=new T.ExtrudeGeometry(shape,{depth:wide,bevelEnabled:false}).rotateY(-PI/2).translate(wide/2,0,0)
   const m=new T.Mesh(g,new T.MeshLambertMaterial({color:0x8f6235}));m.position.set(q.x,y,q.z)
   m.rotation.set(-Math.atan((level(q.z+cos(q.a)*long,q.x+sin(q.a)*long)-y)/long),q.a,0,'YXZ');m.castShadow=m.receiveShadow=true;root.add(m)
   for(const s of [-1,1]){const o=new T.Mesh(cube,c);o.scale.set(.16,.1,long*.98);o.position.set(s*(wide/2-.12),high*.44,long/2+.1);o.rotation.x=-.105;m.add(o)}
  }
 }
 return {
  get list(){return list},
  enter(){
   if(root){scene.remove(root);root.traverse(m=>{if(m.geometry&&m.geometry!==post&&m.geometry!==cube)m.geometry.dispose()})}
   if(!plans.has(key))plans.set(key,plan())
   list=plans.get(key);zone=null
   root=new T.Group();scene.add(root);list.forEach(marker)
   ramps.length=0
   for(const q of list)if(q.type==='jump')ramps.push({x:q.x,z:q.z,dx:sin(q.a),dz:cos(q.a),...RAMP})
  },
  clear(){if(root)scene.remove(root);root=null;list=[];ramps.length=0;zone=null},
  update(p,ox,oz,score){
   for(const q of list){
    if(q.type==='trap'){
     const dx=p.x-q.x,dz=p.z-q.z
     if(abs(dx)>14||abs(dz)>14)continue
     const now=dx*sin(q.a)+dz*cos(q.a),before=(ox-q.x)*sin(q.a)+(oz-q.z)*cos(q.a)
     if(now*before<0&&abs(dx*cos(q.a)-dz*sin(q.a))<q.r.width+1)result(q,abs(p.v)*3.6,true)
    }
    if(q.type==='drift'){
     const near=hypot(p.x-q.x,p.z-q.z)<150
     let s=null
     if(near&&p.road===q.r.name){const e=nearest(p.x,p.z);if(e.edge?.name===q.r.name)s=e.edge.s+e.t}
     const inside=s!==null&&s>=q.s-2&&s<=q.to+2
     if(inside&&zone?.q!==q){zone={q,sum:0,last:score.live};toast('Drift zone   '+q.goal[0]+' / '+q.goal[1]+' / '+q.goal[2])}
     if(zone?.q===q){
      const gain=score.live-zone.last
      if(gain>0)zone.sum+=gain
      zone.last=score.live
      if(!inside){const z=zone;zone=null;if(z.sum>50)result(q,z.sum)}
     }
    }
   }
   if(p.landed){
    const {d,x,z}=p.landed;p.landed=null
    const q=list.filter(q=>q.type==='jump').sort((a,b)=>hypot(a.x-x,a.z-z)-hypot(b.x-x,b.z-z))[0]
    if(q&&hypot(q.x-x,q.z-z)<60)result(q,d)
   }
  }
 }
 function result(q,value,quiet){
  const n=q.goal.filter(g=>value>=g).length,had=wallet.stars(q.id)
  wallet.best(q.id,round(value*10)/10,true)
  const coins=wallet.star(q.id,n),next=q.goal[max(n,had)]
  if(quiet&&!n&&value<q.goal[0]*.8)return
  award(q.name.toUpperCase()+'   '+round(value).toLocaleString('en-IN')+unit[q.type],'★'.repeat(max(n,had))+'☆'.repeat(3-max(n,had))+(coins?'   +'+money(coins):next?'   Next star at '+next+unit[q.type]:''))
 }
}
