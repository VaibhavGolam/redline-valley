import {build} from 'esbuild'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'

const source=new URL('./',import.meta.url)
const release=new URL('../Releases/V28/',source)
const game=new URL('Redline-Valley-V28.html',release)
const site=new URL('Redline-Valley-V28-Netlify/',release)
const index=new URL('index.html',site)
const read=file=>fs.readFileSync(new URL(file,source),'utf8')
const bundle=await build({
 absWorkingDir:fileURLToPath(source),
 entryPoints:['main.mjs'],define:{STORY_ENABLED:'false'},bundle:true,write:false,minify:true,legalComments:'inline'
})
const js=bundle.outputFiles[0].text
const icon='../Assets/Branding/redline-icon.svg'
const licenses=['peerjs','three'].map(name=>'<!--'+read('../node_modules/'+name+'/LICENSE')+'-->').join('')
const html=licenses+read('index.html')
 .replace('<!-- atlas textures -->',()=>['harbor','pine','blackwood','silver','redstone','dead','blackwater','lake'].map(id=>'<template id="chart-'+id+'">data:image/webp;base64,'+fs.readFileSync(new URL('../Assets/Blackwater/Charts/'+id+'.webp',source)).toString('base64')+'</template>').join('')+JSON.parse(fs.readFileSync(new URL('../Assets/Textures/layers.json',source))).flatMap(([name])=>[name,name+'-n']).map(id=>'<template id="photo-'+id+'">data:image/webp;base64,'+fs.readFileSync(new URL('../Assets/Textures/'+id+'.webp',source)).toString('base64')+'</template>').join(''))
 .replace(icon,'data:image/svg+xml;base64,'+fs.readFileSync(new URL(icon,source)).toString('base64'))
 .replace('/* menu styles */',()=>read('menu.css')+read('studio.css')+read('garage.css')+read('loading.css')+read('Blackwater/ui.css')+read('Street/street.css'))
 .replace('<!-- loading -->',()=>read('loading.html'))
 .replace('<!-- menu -->',read('menu.html'))
 .replace('<!-- street -->',()=>read('Street/street.html'))
 .replace('<script type="module" src="./main.mjs"></script>',()=>'<script>'+js.replaceAll('</script','<\\/script')+'</script>')

if(process.argv.includes('--check')){
 for(const file of [game,index]){
  if(!fs.readFileSync(file).equals(Buffer.from(html)))throw Error('Build differs from '+fileURLToPath(file))
 }
 console.log('Verified both V28 HTML files against a fresh build.')
}else{
 fs.mkdirSync(site,{recursive:true})
 fs.writeFileSync(game,html)
 fs.writeFileSync(index,html)
 console.log('Built '+fileURLToPath(game)+' and '+fileURLToPath(index))
}
