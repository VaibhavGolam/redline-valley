// Rebuilds an exported car from its JSON (the same data Unreal reads) and saves a picture.
// node Unreal/tools/preview-car.mjs sedan
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const style = process.argv[2] || 'sedan'
const entry = `
import * as T from 'three'
const dec=(s,C)=>{const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));return new C(b.buffer)}
window.show=car=>{
 const r=new T.WebGLRenderer({antialias:true});r.setSize(1200,700);document.body.appendChild(r.domElement)
 const scene=new T.Scene();scene.background=new T.Color(0x9fb8c4)
 scene.add(new T.HemisphereLight(0xffffff,0x445566,2.2));const sun=new T.DirectionalLight(0xffffff,2.4);sun.position.set(3,5,4);scene.add(sun)
 const add=(sections,x,y,z)=>{for(const s of sections){const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(dec(s.pos,Float32Array),3));g.setAttribute('normal',new T.BufferAttribute(dec(s.nrm,Float32Array),3));g.setIndex(new T.BufferAttribute(dec(s.idx,Uint32Array),1))
  const m=new T.Mesh(g,new T.MeshStandardMaterial({color:new T.Color(...s.color),metalness:s.metal,roughness:s.rough,emissive:new T.Color(...s.emit),side:T.DoubleSide}));m.position.set(x,y,z);scene.add(m)}}
 add(car.parts.body,0,0,0)
 for(const w of car.wheels)add(w.x>0?car.parts.wheel_l:car.parts.wheel_r,w.x,w.y,w.z)
 add(car.parts.cabin,3.2+car.cabinOffset[0],car.cabinOffset[1],car.cabinOffset[2])
 const cam=new T.PerspectiveCamera(32,1200/700,.1,100);cam.position.set(-5.5,3.2,7.5);cam.lookAt(1.4,.7,0);r.render(scene,cam)
}`
const js = (await build({stdin: {contents: entry, resolveDir: process.cwd()}, bundle: true, write: false, format: 'iife'})).outputFiles[0].text
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=d3d11']})
const page = await browser.newPage({viewport: {width: 1200, height: 700}})
await page.setContent('<body style="margin:0"></body>')
await page.addScriptTag({content: js})
await page.evaluate(c => window.show(c), JSON.parse(fs.readFileSync(`Unreal/RedlineValley/Content/Data/Cars/${style}.json`, 'utf8')))
await page.screenshot({path: `Unreal/tools/preview-${style}.jpg`, quality: 85})
await browser.close()
console.log('saved Unreal/tools/preview-' + style + '.jpg')
