import {points,ghat,terrainGrid} from './track.mjs'
import {aerial,lay} from './relief.mjs'
const {min,max,floor,hypot}=Math
// The passes use the surveyed heights: green valleys, dry crests, sunlit slopes and contour lines.
function hills(){
 const {x0,z0,w,h,grid}=terrainGrid,dem=atob(grid),step=10
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),edge=430
 const left=min(...xs)-edge,low=min(...zs)-edge
 const cols=Math.ceil((max(...xs)+edge-left)/step),rows=Math.ceil((max(...zs)+edge-low)/step)
 const at=(i,j)=>dem.charCodeAt(max(0,min(w-1,i))+w*max(0,min(h-1,j)))*4
 const ease=t=>t*t*(3-2*t)
 const height=new Float32Array((cols+1)*(rows+1))
 let base=Infinity,top=0
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const a=(left+i*step-x0)/40,b=(low+j*step-z0)/40,u=floor(a),v=floor(b),f=ease(a-u),g=ease(b-v)
  const y=(at(u,v)*(1-f)+at(u+1,v)*f)*(1-g)+(at(u,v+1)*(1-f)+at(u+1,v+1)*f)*g
  height[j*(cols+1)+i]=y;base=min(base,y);top=max(top,y)
 }
 const canvas=document.createElement('canvas');canvas.width=cols;canvas.height=rows
 const c=canvas.getContext('2d'),image=c.createImageData(cols,rows)
 let seed=71
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*(cols+1)+i,y=height[k],dx=(height[k+1]-y)/step,dz=(height[k+cols+1]-y)/step
  // Light from the north-west, the usual convention for printed relief.
  const light=(1.15-.62*(dx+dz))/hypot(1,dx,dz),t=(y-base)/max(1,top-base)
  const steep=min(1,hypot(dx,dz)*1.15),line=floor(y/40)!==floor(height[k+1]/40)||floor(y/40)!==floor(height[k+cols+1]/40)?.8:1
  seed=seed*16807%2147483647
  const tone=max(.4,min(1.35,light))*line*(.94+.12*seed/2147483647),o=((rows-1-j)*cols+cols-1-i)*4
  const mix=(low,high,rock)=>((low+(high-low)*t)*(1-steep*.55)+rock*steep*.55)*tone
  image.data[o]=mix(58,132,104);image.data[o+1]=mix(104,137,96);image.data[o+2]=mix(58,78,78);image.data[o+3]=255
 }
 c.putImageData(image,0,0)
 return c=>{c.save();c.scale(-1,-1);c.drawImage(canvas,-left-cols*step,-low-rows*step,cols*step,rows*step);c.restore()}
}
export function chartFor(){
 if(ghat)return hills()
 const listeners=[],img=aerial('lake',()=>listeners.forEach(f=>f()))
 const draw=c=>{c.fillStyle='#5f8570';c.fillRect(-2e3,-2e3,4e3,4e3);if(img.naturalWidth)lay(c,img,41,269,900)}
 draw.ready=f=>listeners.push(f)
 return draw
}
