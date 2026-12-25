import * as T from 'three'
import data from '../Assets/Blender/human.mesh.json' with {type:'json'}
import {outfit} from './driver-model.mjs'
// The jointed driver. The same body stands in the studio, sits in every car and rides the bike.
export const bones=[...data.bones,'gripL','gripR']
const V=(...v)=>new T.Vector3(...v),J=Object.fromEntries(data.bones.map(k=>[k,V(...data.joints[k])]))
J.gripL=V();J.gripR=V()
const wrist={R:V(...data.joints.grip),L:V(-data.joints.grip[0],data.joints.grip[1],data.joints.grip[2])}
const long=(a,b)=>J[a].distanceTo(J[b])
const X=V(1,0,0),Y=V(0,1,0)
// The turn which takes one direction, with its side, to another.
const frame=(m,u,side,a=V(),b=V())=>{a.copy(side).addScaledVector(u,-side.dot(u)).normalize();b.crossVectors(u,a);return m.makeBasis(u,a,b)}
const M0=new T.Matrix4(),M1=new T.Matrix4()
function turn(q,u0,s0,u1,s1){frame(M0,u0,s0);frame(M1,u1,s1);return q.setFromRotationMatrix(M1.multiply(M0.transpose()))}
// How a closed hand sits on a bar: where the thumb points, where the fingers go, where the palm looks.
export function clasp(side,thumb,fingers,palm,q=new T.Quaternion()){
 return q.setFromRotationMatrix(M0.makeBasis(thumb.clone().multiplyScalar(-side),fingers.clone().negate(),palm.clone().negate()))
}
// The hand on a steering wheel, in the wheel's own axes (x: left, y: up, z: away from the driver).
export const onWheel=[-1,1].map(side=>{const a=.62,c=Math.cos(a),s=Math.sin(a);return clasp(side,Y,V(side*s,0,c),V(-side*c,0,s))})
export function figure({unit=.001,show=['body','head','open','feet'],plain=null,light=false}={}){
 const root=new T.Group(),body=new T.Group();root.add(body);body.scale.setScalar(unit);root.name='driver'
 const list=bones.map(k=>{const b=new T.Bone();b.name=k;b.position.copy(J[k]);body.add(b);return b}),B=Object.fromEntries(bones.map((k,i)=>[k,list[i]]))
 const skeleton=new T.Skeleton(list,bones.map(k=>new T.Matrix4().makeTranslation(-J[k].x,-J[k].y,-J[k].z)))
 const own=new Map(),still=new T.Matrix4()
 let version=-1,meshes=[]
 const paint=m=>{
  if(!plain)return m
  if(!own.has(m)){const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;for(const [k,v] of Object.entries(plain))if(outfit[k]===m)c.color.set(v);own.set(m,c)}
  return own.get(m)
 }
 function refresh(){
  if(version===outfit.version)return
  version=outfit.version;body.remove(...meshes)
  meshes=(light?[outfit.light(show,plain)]:outfit.parts.filter(p=>show.includes(p.kind))).map(p=>{
   const m=new T.SkinnedMesh(p.geometry,light?p.material:paint(p.material));m.bind(skeleton,still);m.frustumCulled=false;m.castShadow=!light;m.receiveShadow=true;m.userData.kind=p.kind;body.add(m);return m
  })
 }
 const p=V(),d=V(),e=V(),u=V(),v=V(),w=V(),side=V(),q0=new T.Quaternion(),q1=new T.Quaternion()
 // Shoulder, elbow, wrist (or hip, knee, ankle): bend towards `pole` and end at the target.
 function limb(a,b,c,from,to,pole,restPole){
  const l1=long(a,b),l2=long(b,c);d.subVectors(to,from);let l=Math.min(d.length(),(l1+l2)*.997);d.normalize()
  side.copy(pole).addScaledVector(d,-pole.dot(d)).normalize()
  const k=(l1*l1+l*l-l2*l2)/(2*l),h=Math.sqrt(Math.max(0,l1*l1-k*k))
  e.copy(from).addScaledVector(d,k).addScaledVector(side,h);w.copy(from).addScaledVector(d,l)
  u.subVectors(J[b],J[a]).normalize();v.subVectors(e,from).normalize()
  B[a].position.copy(from);turn(B[a].quaternion,u,restPole,v,side)
  u.subVectors(J[c],J[b]).normalize();v.subVectors(w,e).normalize()
  B[b].position.copy(e);turn(B[b].quaternion,u,restPole,v,side)
  return w
 }
 const from=V(),target=V(),pole=V(),mm=n=>n/unit
 /* All in the car's metres. hip: the hip joint. lean: back is positive. hands: {at, q} on a bar.
    feet: {at, pitch} for the ankles. head: [yaw, pitch]. */
 function pose({hip,lean=0,curl=.1,hands={},feet={},head=[0,0],elbow=.55,knee=.12}){
  refresh()
  B.hips.position.set(mm(hip[0]),mm(hip[1]),mm(hip[2]));B.hips.quaternion.setFromAxisAngle(X,-lean)
  B.chest.position.subVectors(J.chest,J.hips).applyQuaternion(B.hips.quaternion).add(B.hips.position);B.chest.quaternion.setFromAxisAngle(X,-lean+curl)
  B.head.position.subVectors(J.head,J.chest).applyQuaternion(B.chest.quaternion).add(B.chest.position)
  B.head.quaternion.setFromEuler(new T.Euler(head[1],head[0],0,'YXZ'))
  for(const [s,k] of [[1,'L'],[-1,'R']]){
   from.subVectors(J['arm'+k],J.chest).applyQuaternion(B.chest.quaternion).add(B.chest.position)
   const h=hands[k],back=V(s*.35,-.1,-1).normalize()
   if(h){
    target.copy(wrist[k]).applyQuaternion(h.q).add(p.copy(h.at).divideScalar(unit))
    B['grip'+k].position.copy(p);B['grip'+k].quaternion.copy(h.q)
    pole.set(s*elbow,-1,-.25);limb('arm'+k,'fore'+k,'hand'+k,from,target,pole,back)
    B['hand'+k].position.copy(target);B['hand'+k].quaternion.copy(B['fore'+k].quaternion)
   }else{
    // At rest the arms hang beside the body.
    q0.setFromAxisAngle(V(0,0,1),-s*.27);q1.copy(B.chest.quaternion).multiply(q0)
    for(const [a,b,c] of [['arm','fore',.0],['fore','hand',-.2]]){
     B[a+k].position.copy(a==='arm'?from:B[a+k].position);B[a+k].quaternion.copy(q1).multiply(new T.Quaternion().setFromAxisAngle(X,c))
     B[b+k].position.subVectors(J[b+k],J[a+k]).applyQuaternion(B[a+k].quaternion).add(B[a+k].position)
    }
    B['hand'+k].quaternion.copy(B['fore'+k].quaternion)
   }
   from.subVectors(J['thigh'+k],J.hips).applyQuaternion(B.hips.quaternion).add(B.hips.position)
   const f=feet[k]
   if(f){
    target.set(...f.at).divideScalar(unit);pole.set(s*knee,1,.55);limb('thigh'+k,'shin'+k,'foot'+k,from,target,pole,V(0,0,1))
    B['foot'+k].position.copy(target);B['foot'+k].quaternion.setFromEuler(new T.Euler(f.pitch||0,-s*.18,0,'YXZ'))
   }else for(const n of ['thigh','shin','foot']){B[n+k].position.subVectors(J[n+k],J.hips).add(B.hips.position);B[n+k].quaternion.identity()}
  }
 }
 return {root,pose,refresh,bones:B,stand(){pose({hip:J.hips.toArray().map(v=>v*unit),curl:0})}}
}
export const measure={hipToHead:J.head.y-J.hips.y,shoulder:V().subVectors(J.armL,J.hips).multiplyScalar(.001),neck:V().subVectors(J.head,J.hips).multiplyScalar(.001)}
