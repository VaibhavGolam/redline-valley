// Puts the car-specific parts in place of the web game's shared ones, only inside the exporter's bundle.
// The files in Web/ are read, never written.
import fs from 'node:fs'
import {NEW, ROOFED, CREAM, PRICES, FORGE, FORGE_HELP} from './newcars.mjs'
const read = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
export function swap(text, pairs) { for (const [a, b] of pairs) { if (!text.includes(a)) throw new Error('web source changed near: ' + a.slice(0, 60)); text = text.replace(a, () => b) } return text }
// Replaces everything from `a` up to `b`.
const span = (text, a, b, put) => { const i = text.indexOf(a), j = text.indexOf(b, i); if (i < 0 || j < 0) throw new Error('web source changed near: ' + a); return text.slice(0, i) + put + text.slice(j) }

// The cars of 0.12 join the web game's own tables here.
const list = ids => ids.map(id => `'${id}'`).join(',')
const roofed = ["['chimni','gadh','pravas'].includes(id)", `['chimni','gadh','pravas',${list(ROOFED)}].includes(id)`]
export const openGarage = names => a => ({loader: 'js', contents: swap(read(a.path), [["tall=['chimni','gadh','pravas'].includes(id)", "tall=['chimni','gadh','pravas'," + list(ROOFED) + "].includes(id)"]]) + `\nexport {${names}}\n`})

export const kits = {name: 'kits', setup(b) {
  b.onLoad({filter: /Web.fleet\.mjs$/}, a => ({loader: 'js', contents: read(a.path) + `\nObject.assign(fleet, ${JSON.stringify(NEW)})\n`}))
  b.onLoad({filter: /Web.Street.wallet\.mjs$/}, a => ({loader: 'js', contents: read(a.path) + `\nObject.assign(prices, ${JSON.stringify(PRICES)})\n`}))
  b.onLoad({filter: /Web.cabin\.mjs$/}, a => ({loader: 'js', contents: swap(read(a.path), [["rows:id==='vayu'?0:", "rows:id==='vayu'||id==='phantom'?0:id==='raigad'?2:"], roofed])}))
  b.onLoad({filter: /Web.forge\.mjs$/}, a => ({loader: 'js', contents: swap(read(a.path), [
    ["['pravas','chimni','taxi'].includes(id)", `['pravas','chimni','taxi',${list(CREAM)}].includes(id)`], roofed, ["id==='bijli'||id==='vayu'?dark:roofPaint", "id==='bijli'||id==='vayu'||id==='phantom'?dark:roofPaint"],
    ["line(id==='rudra'||id==='taxi'||id==='pravas'?chrome", "line(['rudra','taxi','pravas','heritage','malvan','thunder'].includes(id)?chrome"],
    ["const lip=c.heavy&&id!=='pravas'", "const lip=c.heavy&&id!=='pravas'&&id!=='heritage'"], ["id==='rudra'||id==='bhaar'||id==='pravas'||id==='taxi'?.075", "['rudra','bhaar','pravas','taxi','thunder','heritage','raigad','malvan'].includes(id)?.075"],
    ["plate[1],id==='gadh'?.2:.02", "plate[1],id==='gadh'?.2:['thunder','raigad','malvan','heritage'].includes(id)?.075:.02"],
    [' ;({\n  vayu(){', FORGE_HELP + ' ;({\n' + FORGE + '  vayu(){']])}))
  b.onLoad({filter: /Web.accessories\.mjs$/}, a => {
    let t = read(a.path)
    t = swap(t, [["import {mechanics} from './mechanics.mjs'", "import {mechanics} from './mechanics.mjs'\nimport {kit} from '../Unreal/tools/kits/catalogue.mjs'"]])
    t = span(t, ' const spoiler=choose(outside', ' const mirrors=shell', ' const own=kit(ctx,[front,rear,base,z,low,wide])\n const spoiler=choose(outside,own.spoiler),skirts=choose(outside,own.skirts),nose=choose(outside,own.nose),tail=choose(outside,own.tail),tips=choose(outside,own.tips)\n')
    t = span(t, '   const count=[0,5,10,6,5,11,14][n]', '  })\n  const hub=group(root', '   own.wheel(g,s,n,rimColor)\n')
    // The brake sits a little further in, clear of the new spokes.
    return {loader: 'js', contents: swap(t, [['tint?colors[tint]:wheel===2?0xc18b4f:wheel===3||wheel===5?0x252b35:0xbfcada', 'tint?colors[tint]:own.rim(wheel)'], ['oval(disc,carbon,s*.012,0,0,.012,.074,.074)', 'oval(disc,carbon,s*.008,0,0,.006,.074,.074)'],
      ['group(hub,s*.119,0,-.139)', 'group(hub,s*.107,0,-.139)'], ['oval(pads,chrome,s*.021,i*.043,0,.004,.008,.008)', 'oval(pads,chrome,s*.018,i*.043,0,.004,.008,.008)']])}
  })
  // The factory hub cap and its nuts leave together with the factory spokes.
  b.onLoad({filter: /Web.classic\.mjs$/}, a => ({loader: 'js', contents: swap(read(a.path), [
    [' disc(.065,.025,alloy,.14);disc(.035,.012,trim,.154)', ' mesh(cast,new T.CylinderGeometry(.065,.065,.025,48),alloy,i*.14,0,0).rotation.z=PI/2;mesh(cast,new T.CylinderGeometry(.035,.035,.012,48),trim,i*.154,0,0).rotation.z=PI/2'],
    ['for(let k=0;k<5;k++)mesh(wheel,new T.CylinderGeometry(.008', 'for(let k=0;k<5;k++)mesh(cast,new T.CylinderGeometry(.008']])}))
  b.onLoad({filter: /Web.sahyadri\.mjs$/}, a => ({loader: 'js', contents: swap(read(a.path), [['   cyl(.073,.031,trim,.145)', '   mesh(cap,new T.CylinderGeometry(.073,.073,.031,48),trim,i*.145,0,0).rotation.z=PI/2']])}))
  // Each engine has its own number of cylinders, name and colours.
  b.onLoad({filter: /Web.mechanics\.mjs$/}, a => ({loader: 'js', contents: swap(read(a.path), [
    ["import {combine} from './workshop.mjs'", "import {combine} from './workshop.mjs'\nimport {ENGINE} from '../Unreal/tools/kits/catalogue.mjs'"],
    [' const cylinder=(p,m', ' const [CYL,NAME,HUES]=ENGINE[id],covers=HUES.map(c=>solid(c,.35,.34))\n const cylinder=(p,m'],
    ['const p=group(well),finish=[alloy,blue,scarlet,gold][stage]', 'const p=group(well),finish=covers[stage]'], ['const p=group(well),finish=[alloy,blue,scarlet,gold][stage]', 'const p=group(well),finish=covers[stage]'],
    ["length=id==='hatch'?.419:.538", 'length=[0,0,.3,.36,.419,.48,.538,.56,.58][CYL]'], ["n=id==='hatch'?4:6", 'n=CYL>4?CYL/2:CYL'], ["'RV • ELECTRIC'", 'NAME'], ["'RV • STOCK'", 'NAME']])}))
}}
