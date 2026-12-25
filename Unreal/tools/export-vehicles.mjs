// Exports the web game's cars for the Unreal build: fleet.json, and one <style>.rvc each:
//   'RVC2', int32 header length, JSON header, then raw little-endian arrays.
//   Every array in the header is [byte offset, byte length]. Points are 16-bit inside lo + size,
//   normals are octahedral 16-bit pairs. people.rvc holds the jointed driver.
// Run from the Gamedev folder: node Unreal/tools/export-vehicles.mjs [style ...]
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fitCabin} from './cabins/fit.mjs'
import {fitTyres} from './tyre.mjs'
import {kits, swap} from './kits/hook.mjs'

const out = process.env.RV_CARS_OUT || path.join(process.cwd(), 'Unreal/RedlineValley/Content/Data/Cars')
fs.mkdirSync(out, {recursive: true})
// The garage keeps its tables to itself. Let the exporter read them without touching the web game.
const openGarage = {name: 'open-garage', setup(b) {
  b.onLoad({filter: /Web.garage\.mjs$/}, a => ({loader: 'js', contents: fs.readFileSync(a.path, 'utf8') + '\nexport {titles, tabs, details, focus, shot}\n'}))
  // The driver's pieces before they are joined, what each material is for, and more hairstyles.
  b.onLoad({filter: /Web.driver-model\.mjs$/}, a => ({loader: 'js', contents: swap(fs.readFileSync(a.path, 'utf8'), [
    ['lists.get(key).list.push(g)', 'lists.get(key).list.push(g);outfit.raw?.push({o,m:o.material,kind,g:g.clone()})'],
    ['styles=Array.from({length:7}', 'styles=Array.from({length:13}'],
    [' return {scene,rig:model.root', ' outfit.roles=new Map(Object.entries({skin,iris,hair,scalp,coat,arm,denim,shoe,glove,stripe,cap,beanie,black,lining,silver,gold,sole,dark,shell,smoke,amber,lens}).map(([k,m])=>[m,k]))\n return {scene,rig:model.root']])}))
  b.onLoad({filter: /Web.hair\.mjs$/}, a => ({loader: 'js', contents: swap(fs.readFileSync(a.path, 'utf8').replace(/\r\n/g, '\n'), [['\n ]\n // Short hair on the face', '\n' + fs.readFileSync('Unreal/tools/more-hair.txt', 'utf8') + ' ]\n // Short hair on the face']])}))
}}
const js = (await build({entryPoints: ['Unreal/tools/car-entry.mjs'], bundle: true, write: false, format: 'iife', define: {STORY_ENABLED: 'false'}, plugins: [openGarage, kits]})).outputFiles[0].text

const floats = s => { const b = Buffer.from(s || '', 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
class Pack {
  blobs = []; at = 0; seen = new Map()
  put(b) {
    b = Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength)
    const id = createHash('sha1').update(b).digest('hex'); if (this.seen.has(id)) return this.seen.get(id)
    const r = [this.at, b.length], pad = (4 - b.length % 4) % 4
    this.blobs.push(b, Buffer.alloc(pad)); this.at += b.length + pad; this.seen.set(id, r); return r
  }
  write(file, head) {
    head = Buffer.from(JSON.stringify(head)); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)])
    const size = Buffer.alloc(4); size.writeInt32LE(head.length)
    fs.writeFileSync(file, Buffer.concat([Buffer.from('RVC2'), size, head, ...this.blobs])); return fs.statSync(file).size
  }
}
// Corners that are exactly alike become one. `streams` are [array, numbers per corner].
function weld(count, streams) {
  const seen = new Map(), own = new Uint32Array(count), kept = []
  for (let i = 0; i < count; i++) {
    let key = ''
    for (const [a, n] of streams) for (let j = 0; j < n; j++) key += Math.round(a[i * n + j] * 20000) + ','
    let at = seen.get(key); if (at === undefined) { at = kept.length; seen.set(key, at); kept.push(i) }
    own[i] = at
  }
  return {own, kept}
}
function shape(pk, pos, nrm, kept) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const i of kept) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], pos[i * 3 + j]); hi[j] = Math.max(hi[j], pos[i * 3 + j]) }
  const size = hi.map((h, j) => Math.max(1e-6, h - lo[j])), P = new Uint16Array(kept.length * 3), N = new Int16Array(kept.length * 2)
  kept.forEach((i, k) => {
    for (let j = 0; j < 3; j++) P[k * 3 + j] = Math.round((pos[i * 3 + j] - lo[j]) / size[j] * 65535)
    let x = nrm[i * 3], y = nrm[i * 3 + 1]; const z = nrm[i * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1
    x /= l; y /= l
    if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b }
    N[k * 2] = Math.round(x * 32767); N[k * 2 + 1] = Math.round(y * 32767)
  })
  return {lo, size, pos: pk.put(P), nrm: pk.put(N)}
}
function section(pk, s) {
  const bytes = k => s[k] ? new Uint8Array(Buffer.from(s[k], 'base64')) : new Uint8Array(0), bone = bytes('bone'), weight = bytes('weight')
  const pos = floats(s.pos), nrm = floats(s.nrm), uv = floats(s.uv), col = floats(s.col), raw = Buffer.from(s.idx, 'base64')
  const idx = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), count = pos.length / 3
  const {own, kept} = weld(count, [[pos, 3], [nrm, 3], ...(uv.length ? [[uv, 2]] : []), ...(col.length ? [[col, 3]] : []), ...(bone.length ? [[bone, 2], [weight, 1]] : [])])
  const tris = []
  for (let i = 0; i < idx.length; i += 3) { const a = own[idx[i]], b = own[idx[i + 1]], c = own[idx[i + 2]]; if (a !== b && b !== c && a !== c) tris.push(a, b, c) }
  const wide = kept.length > 65535, take = (a, n) => { const r = new Float32Array(kept.length * n); kept.forEach((i, k) => { for (let j = 0; j < n; j++) r[k * n + j] = a[i * n + j] }); return pk.put(r) }
  const made = {...s, ...shape(pk, pos, nrm, kept), wide, idx: pk.put(wide ? Uint32Array.from(tris) : Uint16Array.from(tris))}
  if (uv.length) made.uv = take(uv, 2); else delete made.uv
  if (col.length) made.col = take(col, 3); else delete made.col
  if (bone.length) { const B = new Uint8Array(kept.length * 2), W = new Uint8Array(kept.length); kept.forEach((i, k) => { B[k * 2] = bone[i * 2]; B[k * 2 + 1] = bone[i * 2 + 1]; W[k] = weight[i] }); made.bone = pk.put(B); made.weight = pk.put(W) }
  return {made, kept, triangles: tris.length / 3}
}

const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=d3d11']})
let failed = 0; const shared = new Map(), some = process.argv.slice(2)
try {
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('page error:', e.message, (e.stack || '').split('\n').slice(1, 3).join(' ')))
  await page.route('http://localhost:39252/**', r => r.fulfill({contentType: 'text/html', body: '<!doctype html><html><body></body></html>'}))
  await page.goto('http://localhost:39252/')
  await page.addScriptTag({content: js})
  const fleet = await page.evaluate(() => window.exportFleet())
  fs.writeFileSync(path.join(out, 'fleet.json'), JSON.stringify(fleet))
  // The driver comes from driver/export-driver.mjs now; this older one is only written when asked for by name.
  if (some.includes('people')) {
    const folk = await page.evaluate(() => window.exportPeople()), pk = new Pack(), worn = {}, usual = {mood: 0, beard: 0, hair: 0, hat: 0, glasses: 0, top: 1, trousers: 0, shoes: 0}
    const pieces = folk.pieces.map(s => { const r = section(pk, s); if (Object.entries(s.when).every(([k, l]) => l.includes(usual[k]))) worn[s.part] = (worn[s.part] || 0) + r.kept.length; return r.made })
    const bytes = pk.write(path.join(out, 'people-old.rvc'), {bones: folk.bones, joints: folk.joints, pieces})
    console.log('people: ' + (bytes / 1e6).toFixed(1) + ' MB, ' + pieces.length + ' pieces, points worn ' + JSON.stringify(worn))
  }
  for (const style of (some.length ? some : fleet.cars.map(c => c.id)).filter(s => s !== 'people')) {
    let car
    try { car = await page.evaluate(s => window.exportCar(s), style) } catch (e) { failed++; console.log(style, 'FAILED', e.message.slice(0, 600)); continue }
    if (await fitCabin(car, style, page)) console.log(style + ': interior from Blender')
    if (!fitTyres(car, style)) throw new Error('no tyres found on ' + style)
    const pk = new Pack(), tally = {}, notes = new Set(), {parts} = car
    // Engines, gearboxes and springs are the same in most cars: those share a file.
    const kit = new Pack(), size = {}, works = Object.fromEntries(Object.entries(car.works).map(([k, list]) => [k, list.map(s => { const r = section(kit, s); size[k] = (size[k] || 0) + r.triangles; return r.made })]))
    const id = createHash('sha1').update(JSON.stringify([works, car.rotors, car.worksImages])).update(Buffer.concat(kit.blobs)).digest('hex')
    if (!shared.has(id)) {
      const name = 'works-' + id.slice(0, 6), bytes = kit.write(path.join(out, name + '.rvc'), {parts: works, rotors: car.rotors, images: car.worksImages.map(s => kit.put(Buffer.from(s, 'base64')))})
      shared.set(id, name); console.log(`${name}: ${(bytes / 1e6).toFixed(1)} MB, triangles ` + JSON.stringify(size))
    }
    for (const [name, list] of Object.entries(parts)) {
      tally[name] = 0
      parts[name] = list.map(s => {
        const r = section(pk, s); if (Object.values(s.when).every(v => v.includes(0))) tally[name] += r.triangles
        for (const k in s.when) notes.add(k); for (const k in s.tint) notes.add('c' + k); return r.made
      })
    }
    const png = s => pk.put(Buffer.from(s, 'base64'))
    for (const k in car.dials) car.dials[k] = png(car.dials[k])
    const bytes = pk.write(path.join(out, style + '.rvc'), {...car, worksImages: undefined, rotors: undefined, parts, works: shared.get(id), images: car.images.map(png)})
    console.log(`${style}: ${(bytes / 1e6).toFixed(1)} MB, triangles ` + Object.entries(tally).map(([k, v]) => k + ' ' + v).join(' ') + `, sections ${Object.values(parts).flat().length}, plates ${parts.body.filter(s => s.kind === 'plate').length}, rows ${[...notes].join(' ')}`)
  }
} finally { await browser.close() }
process.exitCode = failed ? 1 : 0
