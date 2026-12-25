import * as T from 'three'
import {tiered,photoAlbum,barkLayer} from './detail.mjs'
import kit from '../Assets/Blender/nature.mesh.json' with {type:'json'}
// Card trees, shrubs, grass and boulders authored in Assets/Blender/nature.py.
export const wind={value:0}
export const leafy=new Set(['oak','poplar','acacia','cedar','pineTree','palm','shrub','grass','fern'])
export function nature(){
 const forms={},far={}
 for(const [id,m] of Object.entries(kit)){
  if(id==='atlas')continue
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(m.p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(m.n,3))
  g.setAttribute('color',new T.Float32BufferAttribute(m.c.flatMap(v=>[v,v,v]),3))
  if(id!=='rock')g.setAttribute('uv',new T.Float32BufferAttribute(m.u,2))
  g.setIndex(m.i)
  if(id.endsWith('Far'))far[id.slice(0,-3)]=g;else forms[id]=g
 }
 const map=typeof Image==='undefined'?new T.Texture():new T.TextureLoader().load(kit.atlas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const material=tiered(new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.42,side:T.DoubleSide}))
 material.onBeforeCompile=shader=>{
  shader.uniforms.wind=wind;shader.uniforms.photos=photoAlbum()
  shader.vertexShader='uniform float wind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  #ifdef USE_INSTANCING
   vec3 root=instanceMatrix[3].xyz;
   float gust=.6+.4*sin(wind*.37+root.x*.011+root.z*.017);
   // The bark tile stays still. Everything else on the atlas flutters.
   float bark=step(.5,uv.x)*step(uv.x,.75)*step(uv.y,.25);
   transformed.xz+=vec2(sin(wind*1.35+root.x*.31+root.z*.17),cos(wind*1.1+root.z*.27))*position.y*.0095*gust;
   transformed+=normal*sin(wind*3.7+position.x*3.+position.z*2.3+root.x)*.022*gust*(1.-bark);
  #endif`)
  // A photograph of bark on the trunk tile of the atlas.
  shader.fragmentShader='uniform sampler2DArray photos;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
 #ifdef RICH
 if(vMapUv.x>.5&&vMapUv.x<.75&&vMapUv.y<.25&&diffuseColor.a>.9){vec3 t=texture(photos,vec3(vMapUv.x*8.,vMapUv.y*8.,${barkLayer}.)).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,t*.95,.75);}
 #endif`)
   // Real leaves are duller than paint, and no two crowns match.
   .replace('#include <color_fragment>','#include <color_fragment>\n{float l=dot(diffuseColor.rgb,vec3(.25,.65,.1));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,.7)*vec3(.9,.86,.84);}')
   // Both sides of a leaf use the rounded crown normal.
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);')
   // Keep distant crowns full as the cutout fades in smaller mipmaps.
   .replace('#include <alphatest_fragment>',` vec2 tx=vMapUv*1024.;float lod=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))));
 diffuseColor.a*=1.+lod*.28;
 #include <alphatest_fragment>`)
 }
 material.customProgramCacheKey=()=>'nature'
 return {forms,far,material}
}
