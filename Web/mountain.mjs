import {townAt,blockAt} from './Story/streets.mjs'
import {createTowns} from './Story/city.mjs'
import {cover,basaltForms} from './understory.mjs'
import {wayside,stops} from './wayside.mjs'
import {lighting,roadFilm} from './ghat-light.mjs'
import {surface} from './detail.mjs'
import {treeAtlas,planeFor,species} from './konkan.mjs'
import {cascades} from './forest.mjs'
import * as T from 'three'
import {ghatLife} from './ghat-life.mjs'
import {valleyTerrain,gravel,tunnel} from './Story/valleys.mjs'
import {landmarks as storySites} from './Story/sites.mjs'
import {undercover,points,L,at,angle,height,terrainGrid,selected,passAt,junction} from './track.mjs'
import {buildJunction} from './gaganbawada.mjs'
const {sin,cos,abs,min,max,floor,hypot}=Math
const {x0,z0,w:cols,h:rows}=terrainGrid
const dem=atob(terrainGrid.grid)
const terrain=undercover?valleyTerrain(points):sampleTerrain
function sampleTerrain(x,z){
 const a=max(0,min(cols-1.001,(x-x0)/40)),b=max(0,min(rows-1.001,(z-z0)/40))
 const i=floor(a)+cols*floor(b),u=a%1,v=b%1
 const row=k=>dem.charCodeAt(k)*(1-u)+dem.charCodeAt(k+1)*u
 return 4*(row(i)*(1-v)+row(i+cols)*v)
}
function mesh(group,mat,pos,col,idx,uv){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 if(col)g.setAttribute('color',new T.Float32BufferAttribute(col,3))
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 const m=new T.Mesh(g,mat);m.receiveShadow=true;m.renderOrder=40;group.add(m)
 return m
}
export function mountain(scene,map){
 const lamps=lighting(scene),film=roadFilm(),plant=cover()
 const moss=document.createElement('canvas');moss.width=moss.height=256
 const brush=moss.getContext('2d')
 brush.fillStyle='#e1e3bb';brush.fillRect(0,0,256,256)
 for(let i=0;i<8000;i++){
  brush.fillStyle=['#80954469','#6e872e5e','#c4d59455','#40562938'][i%4]
  brush.fillRect(Math.sin(i*453.4)*128+128,Math.cos(i*9.4)*128+128,1+i%6,1+i%8)
 }
 const floorTex=new T.CanvasTexture(moss);floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping
 const soil=new T.MeshLambertMaterial({map:floorTex,side:T.DoubleSide,vertexColors:true})
 const street=surface(new T.MeshPhongMaterial({side:T.DoubleSide,map,color:0x747375}),'road',{course:'vec3((uv.x-.5)*9.8,uv.y*8.,-4.9)'})
 const land=surface(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),'ground',{forest:true})
 // Course the retaining blocks along the road. Use the same geometry for
 // the verges and the exposed side of the upper deck at a switchback.
 const wall=document.createElement('canvas');wall.width=512;wall.height=256
 const wc=wall.getContext('2d')
 wc.fillStyle='#252a27';wc.fillRect(0,0,512,256)
 for(let row=0;row<8;row++)for(let col=-1;col<8;col++){
  const x=col*64+(row%2)*32,y=row*32
  const tone=Math.floor(67+12*sin(row*19+col*71))
  wc.fillStyle='rgb('+tone+','+(tone+2)+','+(tone-2)+')'
  wc.fillRect(x+1,y+1,62,30)
  wc.fillStyle='#ffffff29';wc.fillRect(x+2,y+1,60,2)
  wc.fillStyle='#00000024';wc.fillRect(x+2,y+28,60,3)
 }
 for(let i=0;i<19000;i++){
  wc.fillStyle=i%3?'#11150c2f':'#aabc6c26'
  wc.fillRect(256+256*sin(i*129),128+128*cos(i*3.57),1+i%5,2+i%3)
 }
 const bricks=new T.CanvasTexture(wall)
 bricks.colorSpace=T.SRGBColorSpace;bricks.wrapS=bricks.wrapT=T.RepeatWrapping;bricks.anisotropy=4
 const retaining=new T.MeshLambertMaterial({map:bricks,side:T.DoubleSide})
 const crown=new T.PlaneGeometry(),grove=treeAtlas()
 const props=new T.MeshLambertMaterial()
 const box=new T.BoxGeometry(),leaf=new T.IcosahedronGeometry(1,0),trunk=new T.CylinderGeometry(.55,1,1,6)
 const obj=new T.Object3D(),color=new T.Color()
 const flora={kumbharli:[0,1,2,3,4,6,8,9],varandha:[1,3,3,4,5,6],karul:[2,3,4,6,7,8],bhuibawada:[0,1,3,4,5,9],tamhini:[0,1,3,4,5,8,9],amba:[0,1,3,5,6,7]}
 const cells=new Map(),key=(i,j)=>i*10000+j
 // Index the nearest stretches of road, including the other arm of a switchback.
 for(let s=-80;s<L+80;s+=4){
  const [x,z]=at(s),y=height(s)
  for(let i=floor(x/40)-1;i<=floor(x/40)+1;i++)for(let j=floor(z/40)-1;j<=floor(z/40)+1;j++){
   const k=key(i,j)
   if(!cells.has(k))cells.set(k,[])
   cells.get(k).push({x,z,y,s})
  }
 }
 // Cover only needs distance to the road, without a second terrain sample.
 function nearRoad(x,z,limit){
  const list=cells.get(key(floor(x/40),floor(z/40)))
  if(!list)return false
  for(const q of list)if((q.x-x)**2+(q.z-z)**2<limit*limit)return true
  return false
 }
 function ground(x,z){
  let h=terrain(x,z)-4,d=40,roadY=0,nearest=0
  for(const q of cells.get(key(floor(x/40),floor(z/40)))||[]){
   const r=hypot(q.x-x,q.z-z)
   if(r<d){d=r;roadY=q.y;nearest=q.s}
   if(r<40)h=min(h,q.y-1.1+max(0,r-18)*1.04)
  }
  if(junction!==null&&abs(x)<67&&abs(z)<72)h=min(h,height(junction)-1.4)
  return [h,d,roadY,nearest]
 }
 const ridge=new T.Group();scene.add(ridge)
 // Coarse distant hills and a finer grid near the road.
 const pos=[],idx=[],col=[]
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=i*40+x0,z=j*40+z0,k=j*cols+i
  pos.push(x,(undercover?terrain(x,z):dem.charCodeAt(k)*4)-38,z);col.push(.041,.112,.073)
  if(i*j)idx.push(k,k-cols,k-1,k-1,k-cols,k-cols-1)
 }
 const terrainPatch=mesh(ridge,land,pos,col,idx)
 // Only submit distant terrain cells inside the camera's reach.
 let ridgeKey=''
 function clipRidge(p){
  ridge.visible=scene.fog.density<.006
  if(!ridge.visible)return
  const i=floor((p.x-x0)/400)*10,j=floor((p.z-z0)/400)*10
  if(ridgeKey===key(i,j))return
  ridgeKey=key(i,j)
  const index=terrainPatch.geometry.index
  let size=0
  for(let row=max(1,j-55);row<=min(rows-1,j+65);row++){
   const begin=((row-1)*(cols-1)+max(0,i-55))*6
   const end=((row-1)*(cols-1)+min(cols-1,i+65))*6
   for(let t=begin;t<end;t++)index.array[size++]=idx[t]
  }
  index.clearUpdateRanges();index.addUpdateRange(0,size);index.needsUpdate=true
  terrainPatch.geometry.setDrawRange(0,size)
 }
 function batch(group,geo,items){
  if(!items.length)return
  const m=new T.InstancedMesh(geo===crown?planeFor(items.map(a=>a[10]??0)):geo,geo===crown?grove.material:geo.userData.basalt?stoneMat:props,items.length)
  if(geo===crown)m.customDepthMaterial=grove.depth
  items.forEach(([x,y,z,w,h,l,a,c,roll=0,pitch=0],i)=>{
   obj.position.set(x,y,z);obj.scale.set(w,h,l);obj.rotation.set(pitch,a,roll,'YXZ');obj.updateMatrix()
   m.setMatrixAt(i,obj.matrix);m.setColorAt(i,color.setHex(c))
  })
  m.castShadow=m.receiveShadow=true;group.add(m)
 }
 // Built a slice at a time, so new hills never hold up a frame.
 function* tile(i,j){
  const group=new T.Group(),pos=[],idx=[],col=[],trees=[],logs=[]
  let seed=(Math.abs(key(i,j))+77)%2147483647
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let b=0;b<=16;b++){yield;for(let a=0;a<=16;a++){
   const x=i*128+a*8,z=j*128+b*8,k=b*17+a,[y,d,roadY,nearest]=ground(x,z)
   pos.push(x,y,z)
   const shade=.64+.42*rand()
   col.push(.092*shade,.194*shade,.052*shade)
   if(a*b)idx.push(k,k-17,k-1,k-1,k-17,k-18)
   if(junction!==null&&abs(x)<68&&abs(z)<75)continue
   if(undercover&&blockAt(x,z))continue
   if(!a||!b||d<12||(d<39&&y<roadY-3.5)||rand()<.17)continue
   if(undercover&&d<25&&(abs(nearest%3600-1780)<170||abs(nearest-16700)<130||abs(nearest%3600-640)<20||abs(nearest%3600-2770)<25))continue
   const h=7+rand()*10,X=x+rand()*4-2,Z=z+rand()*4-2
   const family=flora[passAt(nearest).key]
   const kind=family?family[floor(rand()*family.length)]:undercover?(x< -15500?floor(rand()*3):x< -12200?7+floor(rand()*3):floor(rand()*10)):floor(rand()*10),[,width,high,,,,c]=species[kind]
   const palm=kind>=8
   logs.push([X,y+h*.25-2,Z,palm?.17:.33,h*.68+5,palm?.17:.32,0,0x60493a])
   const yaw=rand()*3
   for(let n=0;n<2;n++)trees.push([X,y+h*.68,Z,h*width,h*high,1,yaw+n*1.571,c,0,0,kind])
  }}
  const coverUV=[],tufts=[]
  for(let k=0;k<pos.length;k+=3)coverUV.push(pos[k]/8,pos[k+2]/8)
  yield;mesh(group,soil,pos,col,idx,coverUV)
  for(let b=0;b<16;b++){yield;for(let a=0;a<16;a++){
   const k=(b*17+a)*3,x=pos[k],z=pos[k+2]
   if(junction!==null&&abs(x)<68&&abs(z)<75)continue
   if(undercover&&blockAt(x+4,z+4))continue
   if(!nearRoad(x+4,z+4,39))continue
   for(let j=0;j<28;j++){
    const u=rand(),v=rand(),X=x+8*u,Z=z+8*v
    if(nearRoad(X,Z,9.6))continue
    const [A,B,C,D]=[pos[k+1],pos[k+4],pos[k+52],pos[k+55]]
    const y=u+v<1?A*(1-u-v)+C*v+B*u:D*(u+v-1)+B*(1-v)+C*(1-u)
    const r=rand(),type=r<.36?2:r>.954?3:j%2
    tufts.push([X,y-.033,Z,.42+.74*rand(),type,rand()])
   }
  }}
  yield;group.tufts=plant(group,tufts)
  yield;batch(group,crown,trees);batch(group,trunk,logs)
  return group
 }

 // Faceted basalt blocks with tapered caps.
 const forms=basaltForms()
 // Shared stone grain and weathering, generated once, sampled on each face.
 const grit=new Uint8Array(256*256*4)
 let rockSeed=19
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  rockSeed=rockSeed*16807%2147483647
  const vein=Math.sin(y*.27+Math.sin(x*.086)*1.7+.018*x)
  const v=185+46*rockSeed/2147483647+19*vein+18*Math.cos(.23*x+.14*y)
  grit.set([Math.min(255,v),Math.min(255,v+2),Math.min(255,v+6),255],(y*256+x)*4)
 }
 const stoneMap=new T.DataTexture(grit,256,256);stoneMap.magFilter=T.LinearFilter
 stoneMap.minFilter=T.LinearMipmapLinearFilter;stoneMap.generateMipmaps=true
 stoneMap.wrapS=stoneMap.wrapT=T.RepeatWrapping;stoneMap.repeat.set(4,2);stoneMap.needsUpdate=true
 stoneMap.dispose()
 const stoneMat=surface(new T.MeshPhongMaterial({color:0xcfc6ba,specular:0x15171c,shininess:17}),'stone',{mossy:.7})
 const streets=undercover?createTowns(scene):null
 const town=junction===null?null:buildJunction(scene,batch,box)
 const landmarks=undercover?storySites(scene,batch,box):wayside(scene,batch,box)
 const falls=undercover?()=>{}:cascades(scene,terrain,ground,batch,crown,box)
 const life=undercover?()=>{}:ghatLife(scene)
 const tiles=new Map()
 let last='',work=null,wanted=[]
 function finish(until){
  while(work||wanted.length){
   if(!work){
    const [a,b]=wanted.shift(),id=key(a,b)
    if(tiles.has(id)||abs(a-last.i)>4||abs(b-last.j)>4)continue
    work={a,b,id,step:tile(a,b)}
   }
   const {done,value:g}=work.step.next()
   if(done){g.i=work.a;g.j=work.b;tiles.set(work.id,g);scene.add(g);work=null}
   if(performance.now()>until)return
  }
 }
 function hills(p){
  const i=floor(p.x/128),j=floor(p.z/128),k=key(i,j)
  if(k===last.k)return finish(performance.now()+2.5)
  last={k,i,j}
  for(const [id,g] of tiles)if(abs(g.i-i)>4||abs(g.j-j)>4){
   scene.remove(g);tiles.delete(id)
   for(const m of g.children)if(m.isInstancedMesh){if(m.geometry.attributes.treeKind||m.geometry.userData.cover)m.geometry.dispose();m.dispose()}else m.geometry.dispose()
  }
  for(let a=i-4;a<=i+4;a++)for(let b=j-4;b<=j+4;b++){
   const id=key(a,b)
   if(tiles.has(id))continue
   if(!wanted.some(w=>w[0]===a&&w[1]===b))wanted.push([a,b])
  }
  wanted.sort((a,b)=>hypot(a[0]-i,a[1]-j)-hypot(b[0]-i,b[1]-j))
  // Right after a start or a jump the closest hills cannot wait.
  let near=0
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)near+=tiles.has(key(a,b))
  finish(near<9?Infinity:performance.now()+2.5)
 }
 const dirt=surface(new T.MeshPhongMaterial({side:T.DoubleSide,map,color:0xad8260,shininess:6,specular:0}),'gravel')
 const sections=[]
 for(let start=-80;start<L+80;start+=160){
  const group=new T.Group(),boxes=[],rocks=[],shrubs=[],verge=[],road=[],uv=[],faces=[],pos=[],col=[],idx=[]
  const sides=[],sideUV=[],sideIdx=[]
  const [cx,cz]=at(start+80)
  const dusty=undercover&&!townAt(start+80)&&gravel(start+80)
  sections.push({cx,cz,group});scene.add(group)
  for(let n=0;n<=80;n++){
   const s=start+2*n,[x,z]=at(s),y=height(s),a=angle(s)
   const urban=undercover&&townAt(s)
   const drop=urban&&abs(s-urban.s)<urban.w+15?.35:0
   const pt=(u,h)=>[x+cos(a)*u,y+h-drop,z-sin(a)*u]
   const turn=angle(s+12)-angle(s-12),bend=Math.atan2(sin(turn),cos(turn))
   const slope=-Math.atan((height(s+1)-height(s-1))/2)
   const ribbon=(u,v,h,k,c)=>{
    const m=pos.length/3
    pos.push(...pt(u,h),...pt(v,k));color.setHex(c);col.push(...color,...color)
    if(n)idx.push(m,m+1,m-stride,m-stride,m+1,m-stride+1)
   }
   const stride=18
   road.push(...pt(-4.9,0),...pt(4.9,0));uv.push(0,s/8,1,s/8)
   if(n)faces.push(n*2,n*2+1,n*2-2,n*2-2,n*2+1,n*2-1)
   ribbon(-.069,.069,.019,.019,dusty?0xa17b5b:s%12<4&&abs(bend)<.23?0x696867:0xffeabc)
   for(const side of [-1,1]){
    const r=side*5.07,[X,,Z]=pt(side*32,0)
    const village=junction!==null&&abs(s-junction)<65
    const bay=village||(undercover?(urban||tunnel(s)||Math.abs(s%3600-2770)<20||Math.abs(s%3600-1810)<410||Math.abs(s-16700)<340||Math.abs(s%3600-640)<140):stops.some(([loc,dir])=>dir===side&&abs(s-loc)<10))
    // On folded turns, taper the inside shoulder before its edge doubles
    // back or reaches the opposite road. Leave the full driving lane intact.
    const k=side*Math.atan2(sin(angle(s+2)-angle(s-2)),cos(angle(s+2)-angle(s-2)))/4
    const [testX,,testZ]=pt(side*12,0)
    const tight=k>.068||nearRoad(testX,testZ,10)
    const edge=tight?min(6.2,k>0?.94/k:6.2):12
    const cut=!bay&&!tight&&terrain(X,Z)>y+3
    ribbon(side*4.32,side*4.46,.022,.022,dusty?0x98704c:0xfff8da)
    ribbon(side*4.88,side*min(edge,6),-.02,-.09,village?0x575959:0x95745a)
    ribbon(side*min(edge,6),side*min(edge,8),-.09,cut?2.6:-.39,cut?0x3e4040:0x75833b)
    ribbon(side*min(edge,8),side*min(edge,10),cut?2.6:-.39,cut?4.7:-1.1,cut?0x657139:0x526a32)
    const cap=cut?4.7:-1.1,m=sides.length/3
    sides.push(...pt(side*min(edge,10),cap),...pt(side*edge,-55))
    sideUV.push(s/6,0,s/6,-(55+cap)/3)
    if(n)sideIdx.push(m,m+1,m-4,m-4,m+1,m-3)
    if(n===80||urban)continue
    const put=(u,h,w,H,l,c,roll=0)=>boxes.push([...pt(u,h),w,H,l,a,c,roll,slope])
    if(!bay&&!tight){
     for(let k=0;k<7;k++){
      const q=s*373.5+k*277.7+side,seed=.5+.5*sin(q),r=.5+.5*cos(q*87.5)
      const u=5.57+seed*(cut?.56:2.24)
      const h=u<6?-.08:-.09+(u-6)*(cut?1.345:-.15)
      const along=(k/7-.5)*2
      const [X,Y,Z]=pt(side*u,h-slope*along)
      verge.push([X+sin(a)*along,Y,Z+cos(a)*along,.17+.38*r+(u-5.57)*.16,r>.96?3:k%3,seed])
     }
    }
    if(cut&&n%2===0){
     const u=sin(s*137.5)*.5+.5
     const seam=.5+.5*sin(s*.085+Math.cos(s*.13)),lift=1.15+1.9*seam
     const tones=[0x434647,0x393b3e,0x2a3034,0x4b4e50,0x353737]
     rocks.push([...pt(side*(7.9+.31*u),.86),1.53+.23*u,1.67+u,2.46,a+u*.19,tones[floor(u*4.99)],side*(u-.5)*.36])
     rocks.push([...pt(side*(9.92+u),2.82+lift*.27),2.24+u,lift,2.68,a-u*.17,tones[floor(seam*4.99)],side*.21])
     if(n%4===0&&seam>.31){
      const [bx,,bz]=pt(side*14,0)
      if(ground(bx,bz)[1]>11){
       rocks.push([bx,y+1.7,bz,3.75,3.8,5.3,a-.23*u,tones[floor(u*4.99)],-side*.08])
       rocks.push([bx,y+4.4+lift,bz,3.85,lift*1.83,5.1,a+.31*u,tones[floor((1-u)*4.99)],side*.17])
      }
     }
     if(u<.55)rocks.push([...pt(side*6.53,.31),.52,.43+.68*u,1.12,a+u,0x383a3e])
     shrubs.push([...pt(side*8.96,4.5),6+u,3.5+u*2,1,a+1.57+u*.55,u>.5?0x91ad69:0x69935c])
     shrubs.push([...pt(side*7.8,2.84),4+u*2,1.4+u*2,1,a+1.25,u>.5?0x849748:0x729246])
    }
    if(village&&abs(s-junction)<15)continue
    if(n%2===0)put(r,.35,.14,.97,.14,n%4?0x30393b:0xffebba)
    const [bx,bz]=at(s+2),ba=angle(s+2),[ax,ay,az]=pt(r,.61)
    const dx=bx+r*cos(ba)-ax,dz=bz-r*sin(ba)-az,dy=height(s+2)-y
    boxes.push([ax+dx/2,ay+dy/2,az+dz/2,.16,.26,hypot(dx,dy,dz)+.05,Math.atan2(dx,dz),0xa9b1ac,0,-Math.atan2(dy,hypot(dx,dz))])
    if(n%4===0)put(r-side*.1,.67,.065,.13,.16,0xffb516)
    if(n%5===0&&side*bend<-.32){
     put(r,1.02,.095,.98,.095,0x313637)
     put(r,2.04,.94,1.12,.08,0xffb913)
     for(const t of [-1,1])put(r,2.04+t*.19,.66,.178,.14,0x171a21,t*side*.78)
    }
   }
  }
  if(start<=L&&start+160>L){
   const a=angle(L),[x,z]=at(L),slope=-Math.atan((height(L+1)-height(L-1))/2)
   for(let row=0;row<3;row++)for(let j=0;j<20;j++){
    const u=(j-9.5)*.48,v=(row-1)*.48
    boxes.push([x+cos(a)*u+sin(a)*v,height(L+v)+.034,z-sin(a)*u+cos(a)*v,.48,.02,.48,a,(row+j)%2?0x151821:0xfff8e7,0,slope])
   }
  }
  mesh(group,retaining,sides,null,sideIdx,sideUV)
  film.add(group,mesh(group,dusty?dirt:street,road,null,faces,uv).geometry,start+80);mesh(group,land,pos,col,idx);batch(group,box,boxes);group.tufts=plant(group,verge)
  const sets=forms.map(()=>[])
  rocks.forEach((item,k)=>{
   const v=.5+.5*sin(item[0]*.62+item[2]*.3+k*16.15)
   item[6]+=v*.47-.23;item[8]+=(v-.5)*.38;item[9]=.34*sin(item[0]+item[2]);item[5]*=.97+.34*v
   sets[Math.min(3,floor(v*4))].push(item)
  })
  forms.forEach((form,i)=>batch(group,form,sets[i]));batch(group,crown,shrubs)
 }
 for(let s=35;!undercover&&s<L;s+=2000){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=180
  const c=canvas.getContext('2d');c.fillStyle='#07564c';c.fillRect(0,0,512,180)
  c.strokeStyle=c.fillStyle='#fff7d9';c.lineWidth=6;c.strokeRect(6,6,500,168)
  const leg=passAt(s),remaining=(selected.linked&&s<junction?junction:L)-s
  c.textAlign='center';c.font='bold 49px "Nirmala UI",sans-serif';c.fillText(leg.local,256,60,478)
  c.font='bold 36px Arial';c.fillText(leg.name.toUpperCase(),256,107,476)
  c.font='bold 38px Arial';c.fillText('↑  '+(remaining/1000).toFixed(1)+' km',256,155)
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
  const m=new T.Mesh(new T.PlaneGeometry(3.4,1.2),new T.MeshBasicMaterial({map:tex}))
  const [x,z]=at(s),a=angle(s)
  m.position.set(x+5.6*cos(a),height(s)+3,z-5.6*sin(a));m.rotation.y=a+Math.PI;scene.add(m)
  batch(scene,box,[[x+5.6*cos(a),height(s)+1.3,z-5.6*sin(a),.1,2.9,.1,a,0x74797a]])
 }
 return (wet,dt,p,night,hour)=>{
  stoneMat.specular.setScalar(.034+.13*wet)
  town?.(p,night)
  landmarks(p,dt,wet,hour)
  streets?.(p,dt,wet,night)
  clipRidge(p);lamps(p,night);film.update(p,wet,dt)
  hills(p);falls(p,wet,dt);life(p,wet,dt,night,hour)
  // Skip entire patches hidden by the monsoon fog, including in mirror passes.
  const reach=92+2.56/scene.fog.density
  // A patch extends up to 91 m from its centre. Keep at least 160 m
  // of nearby ground cover even looking across a switchback.
  for(const g of tiles.values()){
   const d=hypot(g.i*128+64-p.x,g.j*128+64-p.z)
   g.visible=d<reach
   if(g.tufts)g.tufts.visible=d<260
  }
  for(const {cx,cz,group} of sections){
   const d=hypot(p.x-cx,p.z-cz)
   group.visible=d<min(1500,reach)
   if(group.tufts)group.tufts.visible=d<260
  }
  dirt.color.setHex(0xad8260).multiplyScalar(1-wet*.44)
  street.color.setHex(0x747375).multiplyScalar(1-wet*.46)
  street.specular.setScalar(.018+.33*wet);street.shininess=8+wet*48
 }
}
