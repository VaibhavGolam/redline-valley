import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
// Collects coloured shapes and joins them into one mesh.
export function parts(){
 const list=[],color=new T.Color()
 function add(g,c,x=0,y=0,z=0,ry=0,rx=0,rz=0){
  g=g.index?g.toNonIndexed():g
  g.deleteAttribute('uv')
  if(rx||ry||rz)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')))
  g.translate(x,y,z)
  const n=g.attributes.position.count,colors=new Float32Array(n*3);color.set(c)
  for(let i=0;i<n;i++)color.toArray(colors,i*3)
  g.setAttribute('color',new T.BufferAttribute(colors,3));list.push(g)
 }
 return {
  add,
  box:(c,x,y,z,w,h,d,ry,rx,rz)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,ry,rx,rz),
  tube:(c,x,y,z,r,h,ry,rx,rz,r2=r,n=14)=>add(new T.CylinderGeometry(r2,r,h,n),c,x,y,z,ry,rx,rz),
  ring:(c,x,y,z,r,t,ry,rx,rz)=>add(new T.TorusGeometry(r,t,8,18),c,x,y,z,ry,rx,rz),
  // `shade` bakes simple light into the colours, for rooms the sun never reaches.
  mesh(material,shade){
   const g=mergeGeometries(list);list.forEach(p=>p.dispose());list.length=0
   if(shade){
    const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color
    for(let i=0;i<c.count;i++){const k=shade(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i));c.setXYZ(i,c.getX(i)*k,c.getY(i)*k,c.getZ(i)*k)}
   }
   return new T.Mesh(g,material)
  }
 }
}
// A standing person, without the waving arm.
export function person(k,shirt,{skirt=false,skin=0xa5693f,arms=true}={}){
 if(skirt)k.tube(shirt,0,.5,0,.27,.98,0,0,0,.17)
 else for(const s of [-1,1])k.tube(0x2b3648,s*.1,.42,0,.075,.84)
 for(const s of [-1,1])k.box(0x1d1a18,s*.1,.05,.05,.14,.1,.28)
 k.add(new T.CapsuleGeometry(.21,.36,4,10),shirt,0,1.12,0)
 k.add(new T.SphereGeometry(.135,12,9),skin,0,1.6,0);k.add(new T.SphereGeometry(.145,12,9),0x1d1512,0,1.65,-.025)
 if(skirt)k.add(new T.SphereGeometry(.075,8,6),0x1d1512,0,1.6,-.17)
 for(const s of arms?[-1,1]:[-1]){k.tube(shirt,s*.27,1.08,0,.055,.56,0,0,-s*.12);k.add(new T.SphereGeometry(.055,8,6),skin,s*.31,.78,0)}
}
export function board(text,w,h,{back='#132b39',ink='#fff7db',sub='',line=ink,lit=true}={}){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.round(1024*h/w)
 const c=canvas.getContext('2d'),H=canvas.height
 c.fillStyle=back;c.fillRect(0,0,1024,H);c.strokeStyle=line;c.lineWidth=H*.035;c.strokeRect(H*.06,H*.06,1024-H*.12,H*.88)
 c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink
 c.font='italic 900 '+Math.round(H*(sub?.46:.56))+'px Segoe UI, Arial';c.fillText(text,512,H*(sub?.4:.52),950)
 if(sub){c.font='700 '+Math.round(H*.19)+'px Segoe UI, Arial';c.fillStyle=line;c.fillText(sub,512,H*.77,930)}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.Mesh(new T.PlaneGeometry(w,h),new (lit?T.MeshBasicMaterial:T.MeshLambertMaterial)({map}))
}
// Soft particles for water, foam, paint, dust and smoke.
export function puffs(scene,max=700){
 const pos=new Float32Array(max*3),look=new Float32Array(max*4),size=new Float32Array(max),seed=new Float32Array(max)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('look',new T.BufferAttribute(look,4));g.setAttribute('size',new T.BufferAttribute(size,1));g.setAttribute('seed',new T.BufferAttribute(seed,1))
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{tall:{value:720}},
  vertexShader:'attribute vec4 look;attribute float size,seed;uniform float tall;varying vec4 tone;varying float kind;void main(){tone=look;kind=seed;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(420.,size*tall*projectionMatrix[1][1]*.5/max(.1,-v.z));}',
  fragmentShader:`varying vec4 tone;varying float kind;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.,a=tone.a*smoothstep(1.,.15,r),light=1.;
 // Smoke has torn edges and is lit from above. Small drops stay plain.
 if(kind>0.){float c=cos(kind),s=sin(kind);vec2 t=mat2(c,s,-s,c)*q*3.4+kind*7.;float w=n(t)*.62+n(t*2.3+3.)*.38;a=tone.a*smoothstep(.12,.72,w*1.25-r*r*.95+.12);light=.8+.24*w-.3*q.y;}
 if(a<.004)discard;gl_FragColor=vec4(tone.rgb*light,a);\n#include <colorspace_fragment>\n}`})
 const points=new T.Points(g,m);points.frustumCulled=false;points.visible=false;points.renderOrder=6;scene.add(points)
 const live=[],color=new T.Color()
 return {
  points,
  // life in seconds, grow in metres per second, fall is gravity.
  add({x,y,z,vx=0,vy=0,vz=0,size=.3,grow=0,life=1,c=0xffffff,alpha=.6,fall=0,drag=0,floor=-1e9,smoke=0}){
   if(live.length>=max)live.shift()
   color.set(c);live.push({x,y,z,vx,vy,vz,size,grow,life,full:life,r:color.r,g:color.g,b:color.b,alpha,fall,drag,floor,seed:smoke?.1+Math.random()*6:0})
  },
  update(dt){
   let n=0
   for(let i=live.length-1;i>=0;i--){const q=live[i];q.life-=dt;if(q.life<=0)live.splice(i,1)}
   for(const q of live){
    const k=Math.exp(-q.drag*dt);q.vx*=k;q.vz*=k;q.vy=q.vy*k-q.fall*dt
    q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;q.size+=q.grow*dt
    if(q.y<q.floor){q.y=q.floor;q.vy*=-.15;q.vx*=.5;q.vz*=.5}
    pos.set([q.x,q.y,q.z],n*3);look.set([q.r,q.g,q.b,q.alpha*Math.min(1,q.life/q.full*2)*(q.seed?Math.min(1,(q.full-q.life)*5):1)],n*4);seed[n]=q.seed;size[n++]=q.size
   }
   points.visible=n>0;g.setDrawRange(0,n)
   if(n)for(const a of Object.values(g.attributes))a.needsUpdate=true
   m.uniforms.tall.value=innerHeight*Math.min(1.5,devicePixelRatio)
  },
  clear(){live.length=0;points.visible=false}
 }
}
