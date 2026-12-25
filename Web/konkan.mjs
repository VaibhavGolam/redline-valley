import * as T from 'three'
// Width, crown height, branch spread, leaf scale and canopy tint.
export const species=[
 ['Mango',1.04,.86,166,153,1,0xb4bf80],
 ['Jackfruit',.72,1.14,139,176,1.14,0x90aa73],
 ['Cashew',1.23,.68,177,128,1.16,0xc2ba79],
 ['Jamun',.81,1.07,155,175,.88,0x6c9479],
 ['Kokum',.71,.92,119,179,.93,0x94a369],
 ['Banyan',1.43,.85,177,123,.94,0x97b078],
 ['Indian almond',1.07,.93,181,172,1.05,0xc0b46a],
 ['Gulmohar',1.24,.72,184,114,.8,0xdbc584],
 ['Coconut',.94,.94,0,0,1,0x9fb963],
 ['Areca',.58,.82,0,0,1,0xacc97a]
]
export function treeAtlas(){
 const sheet=document.createElement('canvas');sheet.width=1600;sheet.height=640
 const c=sheet.getContext('2d')
 let seed=734
 const r=()=>((seed=seed*16807%2147483647)/2147483647)
 function branch(x,y,u,v,a,b,width,color){
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(u,v,a,b);c.lineWidth=width;c.strokeStyle=color;c.stroke()
 }
 species.forEach(([,w,h,rx,ry,size],id)=>{
  c.save();c.translate(id%5*320,Math.floor(id/5)*320);c.scale(.625,.625)
  c.beginPath();c.rect(3,3,506,506);c.clip()
  if(id>=8){
   branch(256,512,254,340,256,198,17,'#756347')
   for(let n=0;n<22;n++){
    const dx=Math.cos(n*2.4)*231,dy=Math.sin(n*2.4)*169+66
    const point=t=>[256+t*dx,207+t*dy-249*t*(1-t)]
    branch(256,207,256+dx/2,207+dy/2-124,256+dx,207+dy,4,'#91aa50')
    for(let j=1;j<38;j++){
     const t=j/38,[x,y]=point(t),l=(17+43*Math.sin(t*Math.PI))*(.7+r()*.4)
     for(const side of [-1,1])branch(x,y,x+side*l*.52,y+8,x+side*l*.52+dx*.074,y+l,4+r()*4,n%2?'#85a646':'#5c873c')
    }
   }
  }else{
   const bunch=[]
   for(let i=0;i<40;i++){
    const a=i*2.4,d=Math.sqrt(r()),u=rx*d*Math.cos(a),x=256+u
    const y=id===6?100+(i%4)*86:226+ry*d*Math.sin(a)+Math.abs(u)*(id===7?.06:.22)
    branch(256,510,256+u*.14,333,x,y,4+r()*6,'#513b29')
    if(id===5&&i%3===0)branch(x,y,x+5,y+60,x,462+r()*46,3,'#71593c')
    bunch.push([x,y])
   }
   for(const [x,y] of bunch.sort((a,b)=>b[1]-a[1])){
    for(let k=0;k<215;k++){
     const a=r()*6.28,d=r()**.51,u=x+65*d*Math.cos(a),v=y+(id===6?31:59)*d*Math.sin(a)
     const f=.45+(y-v)/173+(510-v)/1360+r()*.28
     const bloom=id===7&&k>168&&v<y
     c.fillStyle=bloom?'#ff4621':'rgb('+[154*f,208*f,134*f]+')'
     c.beginPath();c.ellipse(u,v,(5+r()*10)*size,(3+r()*5)*size,a+r(),0,6.29);c.fill()
    }
   }
  }
  c.restore()
 })
 const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace
 const material=new T.MeshLambertMaterial({map,alphaTest:.36,side:T.DoubleSide})
 const depth=new T.MeshDepthMaterial({map,alphaTest:.36,depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 for(const mat of [material,depth])mat.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float treeKind;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vMapUv=(clamp(vMapUv,.01,.99)+vec2(mod(treeKind,5.),1.-floor(treeKind/5.)))/vec2(5.,2.);')
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{float l=dot(diffuseColor.rgb,vec3(.25,.65,.1));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,.74)*vec3(1.,.95,.92);}')
 }
 return {material,depth}
}
export function planeFor(kinds){
 const geo=new T.PlaneGeometry()
 geo.setAttribute('treeKind',new T.InstancedBufferAttribute(Float32Array.from(kinds),1))
 return geo
}
