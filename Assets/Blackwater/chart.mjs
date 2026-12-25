// Photograph the finished 3D towns from straight above for the in-game maps.
// node Assets/Blackwater/chart.mjs [town,town]   (run it again after changing a town)
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=new URL('../../',import.meta.url),web=fileURLToPath(new URL('Web',root))
const out=new URL('Charts/',import.meta.url)
fs.mkdirSync(out,{recursive:true})
// name, metres across, metres per tile, centre
const jobs=[['harbor',3000,500,0,0],['pine',3000,500,0,0],['blackwood',3000,500,0,0],['silver',3000,500,0,0],['redstone',3000,500,0,0],['dead',3000,500,0,0],['blackwater',3000,500,0,0],['lake',900,300,41,269]]
 .filter(j=>!process.argv[2]||process.argv[2].split(',').includes(j[0]))
const size=2048
const hook=`
window.chart=(span,tile,cx,cz,size)=>{
 redrawPaused=false;paused=true;screen='quit'
 const n=span/tile,px=Math.ceil(size/n),sheet=document.createElement('canvas');sheet.width=sheet.height=size
 const c=sheet.getContext('2d'),eye=new T.OrthographicCamera(-tile/2,tile/2,tile/2,-tile/2,1,1700)
 renderer.setPixelRatio(1);renderer.setSize(px*2,px*2,false);renderer.shadowMap.enabled=false
 scene.userData.tier='high';scene.userData.film=false;scene.userData.slim=false
 for(const f of roads.fleet||[])f.mesh.visible=false
 car.root.visible=false
 const flat=new T.MeshBasicMaterial({color:0x1d6d80})
 let sea,wet;scene.traverse(m=>{if(m.isWater){sea=m;wet=m.material;m.onBeforeRender=()=>{}}})
 // North is +Z and west is +X, so the picture is turned to put north on top.
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=cx+span/2-(i+.5)*tile,z=cz+span/2-(j+.5)*tile
  const q={...p,x,z,y:0,wet:0,slope:0,v:0}
  if(sea)sea.material=wet
  world(q,.016,12.6);world(q,.016,12.6)
  scene.traverse(m=>{if(m.isWater)m.visible=true;else if(m.isSprite||m.material?.isShaderMaterial)m.visible=false})
  if(sea)sea.material=flat
  const fog=scene.fog,back=scene.background;scene.fog=null;scene.background=new T.Color(0x1c4a5c)
  eye.position.set(x,1000,z);eye.up.set(0,0,1);eye.lookAt(x,0,z);eye.updateMatrixWorld()
  renderer.setRenderTarget(null);renderer.render(scene,eye)
  scene.fog=fog;scene.background=back
  c.drawImage(renderer.domElement,Math.round(i*size/n),Math.round(j*size/n),px,px)
 }
 return sheet.toDataURL('image/webp',.7)
}
`
const main=fs.readFileSync(new URL('Web/main.mjs',root),'utf8').replace("await stage('Rendering first frame',5)",hook+"\nawait stage('Rendering first frame',5)").replace('antialias:true','antialias:true,preserveDrawingBuffer:true')
const js=(await build({stdin:{contents:main,resolveDir:web},define:{STORY_ENABLED:'false'},bundle:true,write:false,logLevel:'error'})).outputFiles[0].text
const html=fs.readFileSync(new URL('Releases/V28/Redline-Valley-V28.html',root),'utf8').split('<script>')[0]+'<script>'+js.replaceAll('</script','<\\/script')+'</script>'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--force_high_performance_gpu']})
try{
 for(const [name,...view] of jobs){
  const page=await browser.newPage({viewport:{width:960,height:540}});page.setDefaultTimeout(90000)
  page.on('pageerror',e=>console.log('ERR',name,e.message))
  await page.addInitScript(()=>localStorage.setItem('redlineValley16',JSON.stringify({weather:'0',quality:'high',look:25})))
  await page.route('http://localhost:39241/**',r=>r.fulfill({contentType:'text/html',body:html}))
  await page.goto('http://localhost:39241/#'+name);await page.waitForSelector('#loading',{state:'hidden'})
  const url=await page.evaluate(([v,size])=>window.chart(...v,size),[view,size])
  const bytes=Buffer.from(url.split(',')[1],'base64')
  fs.writeFileSync(new URL(name+'.webp',out),bytes);console.log(name,bytes.length);await page.close()
 }
}finally{await browser.close()}
