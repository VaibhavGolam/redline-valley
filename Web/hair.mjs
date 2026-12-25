import * as T from 'three'
// Hair, brows and beards from tapered locks that follow the head. Head space, millimetres.
const {PI,sin,cos,abs,min,max,sqrt,atan2,hypot,sign}=Math
const ramp=(a,b,v)=>{const t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
// Lowest hair from the forehead (0) round to the nape (180 degrees).
const edge=[[0,60],[18,63],[34,57],[48,42],[58,20],[64,0],[70,-20],[78,-18],[84,8],[98,17],[112,10],[122,-22],[140,-44],[160,-52],[180,-54]]
export function hairline(x,z){
 const a=abs(atan2(x,z+8))*180/PI
 for(let i=1;i<edge.length;i++)if(a<=edge[i][0]){const [p,q]=[edge[i-1],edge[i]];return p[1]+(q[1]-p[1])*(a-p[0])/(q[0]-p[0])}
 return -54
}
export function barber(head){
 const pos=head.attributes.position,nor=head.attributes.normal
 let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647
 // Distance from the middle of the skull to the scalp in every direction.
 const cy=8,cz=-12,U=72,V=44,far=new Float32Array(U*V)
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i)-cy,z=pos.getZ(i)-cz
  if(abs(x)>79&&y<14&&y>-66&&z<30&&z>-50||y<-130)continue
  const r=hypot(x,y,z),u=((atan2(x,z)/(2*PI)+1)%1*U|0)%U,v=min(V-1,(y/r+1)/2*V|0)
  far[v*U+u]=max(far[v*U+u],r)
 }
 for(let k=0;k<12;k++)for(let v=0;v<V;v++)for(let u=0;u<U;u++)if(!far[v*U+u]){
  let s=0,n=0;for(const [a,b] of [[-1,0],[1,0],[0,-1],[0,1]]){const w=v+b;if(w<0||w>=V)continue;const f=far[w*U+(u+a+U)%U];if(f){s+=f;n++}}
  if(n)far[v*U+u]=s/n
 }
 function reach(x,y,z){
  const r=hypot(x,y,z)||1,u=((atan2(x,z)/(2*PI)+1)%1)*U-.5,v=max(0,min(V-1.001,(y/r+1)/2*V-.5)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
  const at=(i,j)=>far[min(V-1,j)*U+(i+U)%U]
  return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
 }
 // One lock: three points across, tapered at both ends.
 function salon(){
  const xyz=[],tone=[],idx=[]
  const p=new T.Vector3(),d=new T.Vector3(),n=new T.Vector3(),s=new T.Vector3(),q=new T.Vector3()
  function lock(root,{length,segs=6,width=5,flow,lift=6,settle=4,follow=true,shade=1,wave=0,spread=0,thick=.45}){
   p.copy(root);const start=xyz.length/3,own=(.72+.5*rnd())*shade,ph=rnd()*6.28,step=length/segs
   d.set(0,0,0)
   for(let i=0;i<=segs;i++){
    const t=i/segs
    n.set(p.x,p.y-cy,p.z-cz)
    if(follow){
     const r=n.length(),want=reach(n.x,n.y,n.z)+1+lift*sin(min(1,t*1.5)*PI/2)*(1-t*.25)+settle*(1-t)*.2
     if(r<want||t<.8&&r>want+lift+3)p.set(n.x*want/r,cy+n.y*want/r,cz+n.z*want/r)
    }
    n.normalize()
    const f=flow(p,t,n);q.set(f[0],f[1],f[2]).normalize()
    if(i)d.lerp(q,.6).normalize();else d.copy(q)
    if(follow&&t<.75)d.addScaledVector(n,-d.dot(n)*.85).normalize()
    s.crossVectors(d,n).normalize()
    const w=width*(i===segs?.06:(.55+.45*sin(PI*min(1,t*1.15+.12))))*(1-.35*t),bend=wave*sin(t*8+ph)
    for(const e of [-1,0,1])xyz.push(p.x+s.x*(e*w+bend)+n.x*(e?0:w*thick),p.y+s.y*(e*w+bend)+n.y*(e?0:w*thick),p.z+s.z*(e*w+bend)+n.z*(e?0:w*thick)),tone.push(...Array(3).fill(own*(.5+.5*ramp(0,.4,t))*(e?.86:1.08)))
    if(i){const a=start+i*3;for(const k of [0,1])idx.push(a+k,a+k+1,a+k-2,a+k,a+k-2,a+k-3)}
    p.addScaledVector(d,step);if(spread){p.x+=(rnd()-.5)*spread;p.z+=(rnd()-.5)*spread}
   }
  }
  const done=()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('color',new T.Float32BufferAttribute(tone,3));g.setIndex(idx);g.computeVertexNormals();return g}
  return {lock,done}
 }
 // Evenly spread points on the scalp, above the hairline.
 function roots(count,test=()=>true,low=0){
  const list=[]
  for(let i=0;i<count;i++){
   const y=1-(i+.5)/count*1.62,r=sqrt(max(0,1-y*y)),a=i*2.39996
   const x=r*sin(a),z=r*cos(a),k=reach(x,y,z),q=new T.Vector3(x*k,cy+y*k,cz+z*k)
   if(q.y>hairline(q.x,q.z)+low&&test(q))list.push(q)
  }
  return list
 }
 // The scalp under the hair, faded in at the edge.
 function cap(pad,low=0,cut=null){
  const idx=head.index,xyz=[],tone=[],out=[],map=new Map(),d=[]
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),ear=abs(x)>84&&y<12;d[i]=ear?-1:cut?cut(x,y,z):y-hairline(x,z)-low}
  const put=(a,b)=>{
   const key=a<b?a+'_'+b:b+'_'+a;if(map.has(key))return map.get(key)
   const t=a===b?0:d[a]/(d[a]-d[b]),m=(q,k)=>q.array[a*3+k]*(1-t)+q.array[b*3+k]*t,e=a===b?d[a]:0,h=pad*ramp(-2,9,e)+.35
   for(let k=0;k<3;k++)xyz.push(m(pos,k)+m(nor,k)*h)
   const c=.5+.16*rnd();tone.push(c,c,c);map.set(key,xyz.length/3-1);return xyz.length/3-1
  }
  for(let i=0;i<idx.count;i+=3){
   const v=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];if(v.every(k=>d[k]<0))continue
   const poly=[];for(let j=0;j<3;j++){const a=v[j],b=v[(j+1)%3];if(d[a]>=0)poly.push(put(a,a));if(d[a]>=0!==d[b]>=0)poly.push(put(a,b))}
   for(let j=2;j<poly.length;j++)out.push(poly[0],poly[j-1],poly[j])
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('color',new T.Float32BufferAttribute(tone,3));g.setIndex(out);g.computeVertexNormals();return g
 }
 const styles=[
  // Side sweep
  s=>{
   for(const q of roots(720)){
    const top=ramp(52,78,q.y),left=q.x>28?1:-1
    s.lock(q,{length:26+top*(46+22*rnd()),width:4.6+2*top,lift:4+top*(9+7*rnd()),flow:p=>[left*(top*.95)+.02*p.x*(1-top)*.1,-.15-.75*(1-top),-.35-.4*(1-top)+(q.z>50?.55:0)*top]})
   }
  },
  // Curls
  s=>{
   for(const q of roots(860)){
    const ph=rnd()*6.28,turn=rnd()<.5?-1:1,k=4.5+2.5*rnd()
    s.lock(q,{length:58+20*rnd(),segs:9,width:4.6,lift:8+12*rnd()*ramp(0,70,q.y),flow:(p,t,n)=>{const a=ph+turn*t*10,u=[n.z,0,-n.x],l=hypot(n.z,n.x)||1;return [n.x*.35+u[0]/l*cos(a),n.y*.35+sin(a)-.1,n.z*.35+u[2]/l*cos(a)].map(v=>v*k)}})
   }
  },
  // High bun
  s=>{
   const b=[0,112,-52]
   for(const q of roots(620)){const d=hypot(q.x-b[0],q.y-b[1],q.z-b[2]);s.lock(q,{length:max(8,d*1.08),segs:7,width:5,lift:2.6,flow:p=>[b[0]-p.x,b[1]-p.y+6,b[2]-p.z]})}
   for(let i=0;i<260;i++){
    const a=i*2.4,h=((i+.5)/260-.5)*62,r=sqrt(max(0,33**2-h*h)),c=[0,130,-58],tilt=.35*sin(i*1.7)
    s.lock(new T.Vector3(c[0]+cos(a)*r,c[1]+h*.85,c[2]+sin(a)*r),{length:42,segs:7,width:6.4,follow:false,flow:p=>{
     const x=p.x-c[0],y=(p.y-c[1])/.85,z=p.z-c[2],l=hypot(x,y,z)||1,k=(33-l)*.09
     return [-z/33+x/l*k,tilt+y/l*k,x/33+z/l*k]
    }})
   }
  },
  // Buzz cut: only the shaded scalp
  ()=>{},
  // Quiff
  s=>{
   for(const q of roots(720)){
    const top=ramp(50,74,q.y),front=ramp(-20,60,q.z)*top
    s.lock(q,{length:22+top*34+front*26*(.7+.5*rnd()),width:4.6+1.6*top,lift:3.4+top*7+front*(20+9*rnd()),flow:(p,t)=>[.12*sin(q.y),front*(1.25-t*1.9)-.7*(1-top),-.45-.4*(1-top)-.5*top+(front>.5?.5*(1-t):0)]})
   }
  },
  // Long waves
  s=>{
   for(const q of roots(1050)){
    const side=q.x+4>0?1:-1,long=255+50*rnd()
    s.lock(q,{length:long,segs:12,width:7.6,wave:2.6,lift:6+5*rnd(),flow:(p,t)=>{
     if(p.y<cy-10||t>.45){const r=hypot(p.x,p.z+34),near=max(0,84-r);return [p.x*.0022+p.x/r*near*.05,-1,-.16-(p.z>-8?.7:0)+(p.z+34)/r*near*.05]}
     return [side*.95,-.5,-.55+(q.z>30?-.3:0)]
    }})
   }
  },
  // Ponytail
  s=>{
   const b=[0,58,-112]
   for(const q of roots(660)){const d=hypot(q.x-b[0],q.y-b[1],q.z-b[2]);s.lock(q,{length:max(8,d*1.12),segs:8,width:5,lift:2.8,flow:p=>[b[0]-p.x,b[1]-p.y,b[2]-p.z-10]})}
   for(let i=0;i<130;i++){const a=i*2.4,r=11*sqrt(i/130);s.lock(new T.Vector3(cos(a)*r,58+sin(a)*r,-114),{length:205+40*rnd(),segs:12,width:5.6,wave:3,follow:false,flow:(p,t)=>[cos(a)*r*.018*(1-t),.55-t*7,-1.1+t*1.9-(p.y<-60?.12:0)]})}
  }
 ]
 // Short hair on the face: every point that passes the test grows one.
 function fuzz(test,{length,width=1.6,lift=1.5,limit=900,flow}){
  const s=salon(),list=[]
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);if(test(x,y,z))list.push(i)}
  const gap=max(1,list.length/limit),n=new T.Vector3()
  for(let k=0;k<list.length;k+=gap){
   const i=list[k|0];n.fromBufferAttribute(nor,i)
   const q=new T.Vector3(pos.getX(i)+(rnd()-.5)*2,pos.getY(i)+(rnd()-.5)*2,pos.getZ(i)).addScaledVector(n,-.6),m=n.clone()
   s.lock(q,{length:length*(.7+.6*rnd()),segs:3,width:width*(.8+.5*rnd()),follow:false,flow:(p,t)=>{const f=flow(q),k=f[0]*m.x+f[1]*m.y+f[2]*m.z,l=lift*(1-t)-k*.94;return [f[0]+m.x*l,f[1]+m.y*l,f[2]+m.z*l]}})
  }
  return s.done()
 }
 return {
  style(i){const s=salon();styles[i](s);return [cap(i===3?1.3:3,0),i===3?null:s.done()]},
  brow(side){return fuzz((x,y,z)=>{const u=(x*side-16)/38;return z>30&&u>0&&u<1&&abs(y-(9+7.5*sin(min(1,u*1.35)*PI*.5)-9*ramp(.6,1,u)))<4.4*(1-.62*u)},{length:9,width:1.15,lift:.55,limit:150,flow:q=>[side,.42-.03*(q.x*side-16),-.45]})},
  cap,fuzz
 }
}
