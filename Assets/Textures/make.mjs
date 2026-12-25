// Packs the photo textures the game uses. Run: node Assets/Textures/make.mjs <folder with the Poly Haven downloads>
// Each layer becomes <name>.webp (colour) and <name>-n.webp (red, green: slope, blue: roughness).
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const from=process.argv[2],to=new URL('./',import.meta.url)
// Name, source, metres covered by one tile.
export const layers=[['asphalt','asphalt_04',4],['cracked','asphalt_02',3],['brick','red_bricks_04',2.5],['blocks','brick_wall_003',4],['plaster','painted_plaster_wall',2],['concrete','concrete_wall_008',2.7],['paving','concrete_pavement_02',1.8],['grass','leafy_grass',2],['rock','rock_face_03',2.7],['gravel','gravel_road',2],['sandstone','white_sandstone_bricks_03',2],['weathered','concrete_wall_003',3],['litter','forest_leaves_02',2],['bark','bark_brown_02',1]]
const browser=await chromium.launch({channel:'chrome'}),page=await browser.newPage()
const uri=f=>'data:image/jpeg;base64,'+fs.readFileSync(from+'/'+f).toString('base64')
const list=[]
for(const [name,id,metres] of layers){
 const out=await page.evaluate(async([diff,nor,arm])=>{
  const n=512,read=async src=>{const im=new Image();im.src=src;await im.decode();const c=new OffscreenCanvas(n,n).getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='high';c.drawImage(im,0,0,n,n);return c}
  const save=async(c,q)=>{const b=new Uint8Array(await(await c.canvas.convertToBlob({type:'image/webp',quality:q})).arrayBuffer());let s='';for(const v of b)s+=String.fromCharCode(v);return btoa(s)}
  const a=await read(diff),b=await read(nor),m=await read(arm)
  const p=a.getImageData(0,0,n,n),q=b.getImageData(0,0,n,n),r=m.getImageData(0,0,n,n).data
  // Fold the baked shade of cracks and joints into the colour.
  const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,mean=[0,0,0]
  for(let i=0;i<p.data.length;i+=4){
   const ao=.55+.45*r[i]/255
   for(let j=0;j<3;j++){p.data[i+j]*=ao;mean[j]+=lin(p.data[i+j]/255)/(n*n)}
   q.data[i+2]=r[i+1]
  }
  a.putImageData(p,0,0);b.putImageData(q,0,0)
  return {colour:await save(a,.8),slope:await save(b,.84),mean}
 },['diff','nor','arm'].map(k=>uri(id+'_'+k+'.jpg')))
 fs.writeFileSync(new URL(name+'.webp',to),Buffer.from(out.colour,'base64'));fs.writeFileSync(new URL(name+'-n.webp',to),Buffer.from(out.slope,'base64'))
 list.push([name,metres,out.mean.map(v=>+v.toFixed(4))])
 console.log(name,Math.round(out.colour.length*.75/1024)+' KB',Math.round(out.slope.length*.75/1024)+' KB',out.mean.map(v=>v.toFixed(3)).join(' '))
}
fs.writeFileSync(new URL('layers.json',to),'[\n '+list.map(v=>JSON.stringify(v)).join(',\n ')+'\n]\n')
fs.writeFileSync(new URL('CREDITS.md',to),'# Photo textures\n\nAll of these come from Poly Haven (https://polyhaven.com) and are CC0: free to use, change and sell, with no credit required.\n\n'+layers.map(([name,id])=>'- `'+name+'`: https://polyhaven.com/a/'+id).join('\n')+'\n')
await browser.close()
