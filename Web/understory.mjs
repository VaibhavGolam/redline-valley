import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Single atlas for local grasses, ferns and flowering weeds. Crossed sheets are
// anchored to the triangulated ground rather than the elevation lookup grid.
export function cover(){
 const tile=256,c=document.createElement('canvas');c.width=4*tile;c.height=tile
 const ctx=c.getContext('2d')
 let state=951
 const rand=()=>((state=state*16807%2147483647)/2147483647)
 for(let style=0;style<4;style++){
  ctx.save();ctx.translate(style*tile,0);ctx.beginPath();ctx.rect(2,0,252,256);ctx.clip()
  const dark=['#26411d','#2d4818','#152f17','#344518'][style],light=['#8eb543','#759836','#5a9e31','#a6b84f'][style]
  for(let i=0;i<(style===2?22:110);i++){
   const x=20+rand()*216,dx=(rand()-.5)*100+(x-128)*.37
   const high=265-(72+rand()*170)*(1-.35*Math.abs(x-128)/128)
   const end=x+dx,mid=.39*dx+x
   const grad=ctx.createLinearGradient(x,252,end,high)
   grad.addColorStop(0,dark);grad.addColorStop(1,light)
   ctx.fillStyle=ctx.strokeStyle=grad;ctx.globalAlpha=.76+.24*rand()
   ctx.beginPath();ctx.moveTo(x,263);ctx.quadraticCurveTo(mid,high+10,end,high)
   ctx.quadraticCurveTo(mid-4-rand()*6,high+21,x-2-rand()*4,263);ctx.fill()
   if(style===2){
    for(let j=1;j<=10;j++){
     const t=j/11,X=x+dx*t*(.78+.22*t),Y=263*(1-t)**2+2*(high+10)*t*(1-t)+high*t*t
     for(const d of [-1,1]){
      const l=18*(1-t)+5
      ctx.beginPath();ctx.ellipse(X+d*l*.45,Y-l*.33,l*.82,3.7,-d*.55,0,Math.PI*2);ctx.fill()
     }
    }
   }else if(style===3&&i%9===3){
    ctx.fillStyle=i%2?'#fffbd2':'#edb740'
    ctx.beginPath();ctx.arc(end,high,3+3*rand(),0,Math.PI*2);ctx.fill()
   }
  }
  ctx.restore()
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 const material=new T.MeshLambertMaterial({map:tex,alphaTest:.34,side:T.DoubleSide})
 material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float tuft;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vMapUv.x=(vMapUv.x+tuft)*.25;')
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{float l=dot(diffuseColor.rgb,vec3(.25,.65,.1));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,.74)*vec3(1.,.95,.92);}')
 }
 const crossed=mergeGeometries([new T.PlaneGeometry().translate(0,.43,0),new T.PlaneGeometry().translate(0,.43,0).rotateY(1.571)])
 const pose=new T.Object3D(),tint=new T.Color()
 function plant(parent,list){
  if(!list.length)return
  const g=crossed.clone();g.userData.cover=true
  g.setAttribute('tuft',new T.InstancedBufferAttribute(Float32Array.from(list,v=>v[4]),1))
  const m=new T.InstancedMesh(g,material,list.length);m.receiveShadow=true
  list.forEach(([x,y,z,h,type,r],i)=>{
   pose.position.set(x,y,z);pose.rotation.set(0,r*23,0);pose.scale.set(h*(1.8+r),h,h*2);pose.updateMatrix()
   m.setMatrixAt(i,pose.matrix);m.setColorAt(i,tint.setRGB(.74+r*.48,.75+r*.43,.69+r*.42))
  })
  parent.add(m)
  return m
 }
 return plant
}

export function basaltForms(){
 const forms=[new T.DodecahedronGeometry(),new T.IcosahedronGeometry(1,1),new T.OctahedronGeometry(1,1),new T.DodecahedronGeometry(1,1)]
 for(const [k,g] of forms.entries()){
  const p=g.attributes.position
  for(let j=0;j<p.count;j++){
   const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
   const cut=v=>Math.sign(v)*Math.pow(Math.abs(v),[.48,.79,.57,.41][k])
   const r=1+.112*Math.sin(x*11+y*2+k*1.71)*Math.cos(z*8+k)
   p.setXYZ(j,r*(cut(x)*(1-y*.14)+y*(k-.9)*.137),r*cut(y)*[1,.81,1.1,.66][k]+x*.13,r*cut(z)+.105*Math.sin(x*21+k)*y)
  }
  g.userData.basalt=true
  g.computeVertexNormals()
 }
 return forms
}
