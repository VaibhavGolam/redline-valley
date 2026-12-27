// Makes Content/Data/Cars/town.rvc: Sawantwadi's houses, shops, landmarks, palms and street furniture,
// and where each of them stands. Same file format as export-traffic.mjs. The floor heights are found in the game.
// Run from the Gamedev folder, after export-town.mjs: node Unreal/tools/export-buildings.mjs [--look [name ...]] [--map]
//   --look saves pictures of the models to RV_LOOK (a folder), --map a plan of the town; neither writes the game file.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import * as T from 'three'
import {join} from './shapes.mjs'
import * as B from './town-models.mjs'

const root = process.cwd(), data = path.join(root, 'Unreal/RedlineValley/Content/Data'), art = path.join(root, 'Unreal/RedlineValley/SourceArt/ground')
const look = process.argv.includes('--look'), map = process.argv.includes('--map'), only = look ? process.argv.slice(process.argv.indexOf('--look') + 1).filter(a => !a.startsWith('--')) : []

// ---- signs. Shops are invented; public places carry their own names.
const board = (id, a, b, bg, edge = '#ffda81', ink = '#fff8dd', w = 660, h = 148) => ({id, w, h, bg, edge, lines: b ? [[a, h * .5, ink, h * .37], [b, h * .25, edge, h * .77]] : [[a, h * .56, ink, h * .54]]})
const shops = [['कोकण किराणा', 'धान्य • मसाले • तेल', '#16605d'], ['वैभव वस्त्र भांडार', 'शर्ट • साड्या • टॉवेल', '#8f2a1e'], ['सह्याद्री हार्डवेअर', 'रंग • पाईप • अवजारे', '#20527a'], ['लक्ष्मी भांडी भांडार', 'तांबे • पितळ • स्टील', '#8a5a10'], ['रेशीम साडी सेंटर', 'पैठणी • सुती • सिल्क', '#59306b'], ['ताजी फळे', 'आंबा • नारळ • केळी', '#2c6b33'], ['सरस्वती पुस्तकालय', 'वह्या • पेन • नकाशे', '#8b4a26'],
  ['कोकण मेवा', 'काजू • कोकम • फणस पोळी', '#245e77'], ['नवरंग टेलर्स', 'शिवणकाम • ब्लाऊज', '#a33222'], ['संजीवनी मेडिकल', 'औषधे • २४ तास', '#1b6b46', '#eafff0'], ['गणेश स्टील सेंटर', 'डबे • कुकर • ताटे', '#374a8c'], ['मयुरी ड्रेसेस', 'लहान मुलांचे कपडे', '#8c2a5c'], ['माऊली भाजी केंद्र', 'रोज ताजी भाजी', '#3e6b1f'], ['सागर मोबाईल', 'रिचार्ज • दुरुस्ती', '#8a3a12']]
const num = '१२३४५६७८९'
const signs = [
  ...shops.map(([a, b, bg, e], k) => board('shop' + k, a, b, bg, e)),
  board('toys0', 'चितार आळी लाकडी खेळणी', 'सावंतवाडीची रंगीत खेळणी', '#7a1f16', '#ffd25a', '#fff3d0', 820), board('toys1', 'गंजिफा आणि लाकडी खेळणी', 'हस्तकला • चितार आळी', '#1f4a6b', '#ffd25a', '#fff3d0', 820),
  board('temple', '॥ श्री आत्मेश्वर मंदिर ॥', '', '#c05a16', '#ffe08a', '#fff8dd', 760, 106), board('palace', 'सावंतवाडी राजवाडा', '', '#e9dfc6', '#6d2a1c', '#6d2a1c', 760, 102), board('gate', 'लेस्टर गेट  १८९५', '', '#e9dfc6', '#6d2a1c', '#6d2a1c', 700, 112),
  board('busstand', 'सावंतवाडी बस स्थानक', 'महाराष्ट्र राज्य परिवहन', '#f3ead2', '#a8261c', '#a8261c', 1300, 150), board('pump', 'सह्याद्री पेट्रोलियम', '', '#c8421c', '#fff', '#fff', 760, 88), {id: 'price', w: 200, h: 210, bg: '#f4f2ea', lines: [['पेट्रोल', 44, '#c8421c', 36], ['१०४.८०', 46, '#222', 82], ['डिझेल', 44, '#c8421c', 130], ['९१.३०', 46, '#222', 176]]},
  board('hall0', 'राणी पार्वतीदेवी हायस्कूल', 'सावंतवाडी', '#f3ead2', '#2f5b46', '#2f5b46', 900, 152), board('hall1', 'एस. पी. के. महाविद्यालय', 'सावंतवाडी', '#f3ead2', '#6d2a1c', '#6d2a1c', 900, 152), board('hall2', 'उपजिल्हा रुग्णालय', 'सावंतवाडी', '#f4f8f8', '#a8201c', '#1d4a78', 900, 152), board('hall3', 'राणी पार्वतीदेवी कॉलेज', 'सावंतवाडी', '#f3ead2', '#7a3b22', '#7a3b22', 900, 152),
  board('jail', 'जिल्हा कारागृह सावंतवाडी', '', '#1f3a4c', '#e9dfc6', '#fff', 820, 98), board('stadium', 'जिमखाना मैदान', '', '#1d5a86', '#fff', '#fff', 900, 96), board('garden', 'शिव उद्यान', '', '#1f5a3a', '#ffe08a', '#fff8dd', 640, 122),
  board('town', 'सावंतवाडी', 'आपले स्वागत आहे', '#17543f', '#fff', '#fff', 760, 210), board('lake', 'मोती तलाव', 'पोहण्यास सक्त मनाई', '#1a4d7a', '#fff', '#fff', 560, 170),
  board('way', '↑ आंबोली २८     बस स्थानक →', '', '#17543f', '#fff', '#fff', 900, 130), board('ghat', 'आंबोली घाट  सुरू', 'सावकाश चालवा', '#e0b21c', '#111', '#111', 760, 190),
  ...[...num].map((n, k) => ({id: 'bay' + k, w: 76, h: 76, bg: '#a8261c', lines: [[n, 60, '#fff', 42]]}))]
for (const s of signs) if (s.id !== 'price' && !s.id.startsWith('bay')) { const f = .84; s.w = Math.round(s.w * f); s.h = Math.round(s.h * f); s.lines = s.lines.map(([a, b, c, d]) => [a, b * f, c, d * f]) }
const marks = {}
{ let x = 4, y = 4, row = 0; for (const s of [...signs].sort((a, b) => b.h - a.h)) { if (x + s.w > 2044) { x = 4; y += row + 6; row = 0 } s.x = x; s.y = y; x += s.w + 6; row = Math.max(row, s.h); marks[s.id] = [s.x / 2048, s.y / 2048, (s.x + s.w) / 2048, (s.y + s.h) / 2048] } if (y + row > 2044) throw new Error('signs do not fit ' + (y + row)) }

// ---- models
const list = {}
const add = (n, name, f) => { for (let k = 0; k < n; k++) list[n > 1 ? name + k : name] = far => f(k, far) }
add(8, 'house', B.house); add(4, 'wada', B.wada); add(10, 'shop', (k, far) => B.shop(marks, k, far)); add(6, 'block', (k, far) => B.block(marks, k, far)); add(2, 'toys', (k, far) => B.toys(marks, k, far)); add(3, 'market', B.market)
add(1, 'temple', (_, far) => B.temple(marks, far)); add(1, 'palace', (_, far) => B.palace(marks, far)); add(1, 'gate', (_, far) => B.gate(marks, far)); add(1, 'busstand', (_, far) => B.busstand(marks, far)); add(1, 'pump', (_, far) => B.pump(marks, far))
add(4, 'hall', (k, far) => B.hall(marks, k, far)); add(1, 'jail', (_, far) => B.jail(marks, far)); add(1, 'stand', (_, far) => B.stand(marks, far)); add(1, 'garden', (_, far) => B.garden(marks, far)); add(2, 'fence', B.fence)
add(3, 'palm', B.palm); add(2, 'banana', B.banana); add(1, 'lamp', (_, far) => B.lamp(far)); add(1, 'pole', (_, far) => B.pole(far)); add(1, 'yard', () => B.paving(12, 5)); add(1, 'drive', () => B.paving(5.4, 5, true)); add(1, 'bench', (_, far) => B.bench(far))
add(1, 'town', (_, far) => B.board(marks, 'town', 3.4, .94, far)); add(1, 'lake', (_, far) => B.board(marks, 'lake', 2, .6, far)); add(1, 'way', (_, far) => B.board(marks, 'way', 4.2, .61, far)); add(1, 'ghat', (_, far) => B.board(marks, 'ghat', 2.8, .7, far))
const KINDS = ['plaster', 'laterite', 'tile', 'tin', 'concrete', 'surface', 'picture', 'window', 'glow']
const pack = m => KINDS.map(k => m.pieces.filter(q => q.kind === k)).filter(l => l.length).map(join)
const tris = l => l.reduce((n, q) => n + q.i.length / 3, 0)
const models = {}
for (const [name, f] of Object.entries(list)) {
  if (only.length && !only.some(o => name.startsWith(o))) continue
  const near = pack(f(false)), far = pack(f(true)), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const q of near) for (let k = 0; k < q.p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], q.p[k]); hi[k % 3] = Math.max(hi[k % 3], q.p[k]) }
  models[name] = {near, far, lo, hi}
}

// ---- where they stand
function layout() {
  const town = JSON.parse(fs.readFileSync(path.join(data, 'sawantwadi_town.json'), 'utf8')), rb = fs.readFileSync(path.join(data, 'sawantwadi_road.bin')), road = new Float32Array(rb.buffer.slice(rb.byteOffset, rb.byteOffset + rb.length))
  const main = []; for (let k = 0; k < road.length && k / 3 * 2 < town.town + 400; k += 3) main.push([road[k], road[k + 1]])
  const lines = [{half: 4.9, line: main, main: true}, ...town.streets.map(s => ({half: s.half, line: Array.from({length: s.line.length / 3}, (_, k) => [s.line[k * 3], s.line[k * 3 + 1]])}))]
  const two = l => Array.from({length: l.length / 2}, (_, k) => [l[k * 2], l[k * 2 + 1]]), lake = Array.isArray(town.lake[0]) ? town.lake : two(town.lake), river = town.river.length && !Array.isArray(town.river[0]) ? Array.from({length: town.river.length / 3}, (_, k) => town.river.slice(k * 3, k * 3 + 2)) : town.river
  const shapes = town.shapes.map(s => ({...s, line: Array.isArray(s.line[0]) ? s.line : two(s.line)}))
  // Street pieces in squares of 24 m.
  const cell = 24, grid = new Map(), key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell)
  lines.forEach((s, id) => { for (let k = 0; k + 1 < s.line.length; k++) { const q = {a: s.line[k], b: s.line[k + 1], half: s.half, id}, c = new Set([key(...q.a), key(...q.b)]); for (const e of c) (grid.get(e) || grid.set(e, []).get(e)).push(q) } })
  const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), a[0] + dx * t, a[1] + dz * t] }
  const street = (x, z, reach = 1) => { let best = {d: 1e9}; const i = Math.floor(x / cell), j = Math.floor(z / cell); for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) for (const q of grid.get((i + a) + ',' + (j + b)) || []) { const [d, px, pz] = seg(x, z, q.a, q.b); if (d - q.half < best.d) best = {d: d - q.half, x: px, z: pz, id: q.id} } return best }
  const inside = (l, x, z) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > z) !== (l[j][1] > z) && x < (l[j][0] - l[i][0]) * (z - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c }
  const edge = (l, x, z, shut = true) => { let d = 1e9; for (let i = 0; i + (shut ? 0 : 1) < l.length; i++) d = Math.min(d, seg(x, z, l[i], l[(i + 1) % l.length])[0]); return d }
  const wet = (x, z, m) => inside(lake, x, z) || edge(lake, x, z) < m + 5 || edge(river, x, z, false) < m + 8
  const boxes = [], near = new Map()
  const corners = b => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + Math.cos(b.a) * u * b.w + Math.sin(b.a) * v * b.l, b.z - Math.sin(b.a) * u * b.w + Math.cos(b.a) * v * b.l])
  const apart = (p, q) => { for (const a of [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2]) { const s = b => corners(b).map(([x, z]) => x * Math.cos(a) - z * Math.sin(a)), u = s(p), v = s(q); if (Math.max(...u) < Math.min(...v) || Math.max(...v) < Math.min(...u)) return true } return false }
  const foot = (name, x, z, a, grow = 0) => { const {lo, hi} = models[name], cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2; return {x: x + Math.cos(a) * cx + Math.sin(a) * cz, z: z - Math.sin(a) * cx + Math.cos(a) * cz, a, w: (hi[0] - lo[0]) / 2 + grow, l: (hi[2] - lo[2]) / 2 + grow} }
  const free = (b, clear, skip) => {
    const n = Math.ceil(b.w / 1.6), m = Math.ceil(b.l / 1.6), c = Math.cos(b.a), s = Math.sin(b.a), R = Math.hypot(b.w, b.l)
    for (let u = -n; u <= n; u++) for (let v = -m; v <= m; v++) { const x = b.x + c * u / n * b.w + s * v / m * b.l, z = b.z - s * u / n * b.w + c * v / m * b.l; if (street(x, z).d < clear) return false; if ((Math.abs(u) === n || Math.abs(v) === m) && wet(x, z, 1)) return false }
    for (const q of boxes) if (q !== skip && Math.hypot(q.x - b.x, q.z - b.z) < R + Math.hypot(q.w, q.l) && !apart(b, q)) return false
    return true
  }
  const placed = [], put = (name, x, z, a, solid = true, grow = 0) => { placed.push([name, +x.toFixed(2), +z.toFixed(2), +a.toFixed(4)]); if (solid) boxes.push(foot(name, x, z, a, grow)) }
  const toStreet = (x, z) => { const s = street(x, z, 5); return Math.atan2(s.x - x, s.z - z) }
  // A landmark goes to the nearest free spot around its real place.
  const mark = (name, x, z, a, clear = 1.6) => {
    for (let r = 0; r < 90; r += 2) for (let k = 0; k < Math.max(1, r * 1.5); k++) { const t = k / Math.max(1, r * 1.5) * 2 * Math.PI, X = x + r * Math.sin(t), Z = z + r * Math.cos(t), A = a ?? toStreet(X, Z); if (free(foot(name, X, Z, A), clear)) { put(name, X, Z, A, true, .6); if (r > 12) console.log(`${name} stands ${r} m from its place`); return [X, Z, A] } }
    console.log(name + ' does not fit'); return [x, z, a ?? 0]
  }
  const mid = l => { const q = l.slice(0, -1); return [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length] }, long = l => { let b = 0, a = 0; for (let k = 0; k + 1 < l.length; k++) { const d = Math.hypot(l[k + 1][0] - l[k][0], l[k + 1][1] - l[k][1]); if (d > b) { b = d; a = Math.atan2(l[k + 1][0] - l[k][0], l[k + 1][1] - l[k][1]) } } return {a, b} }
  const N = n => town.marks[n], shape = (k, n) => shapes.find(s => s.kind === k && (!n || s.name === n))
  const square = (l, x, z) => { const a = long(l).a + Math.PI / 2, t = toStreet(x, z); return a + Math.round((t - a) / (Math.PI / 2)) * Math.PI / 2 } // along its own walls, facing the street
  const castle = mid(shape('castle').line), look = Math.atan2(-243 - castle[0], 640 - castle[1])
  const P = mark('palace', ...castle, look), G = mark('gate', P[0] + Math.sin(P[2]) * 62, P[1] + Math.cos(P[2]) * 62, P[2], .8)
  // Open ground in front, as far as the road: nothing is built there, and it is paved.
  const front = (name, [x, z, a], from, across, w, tile, stop) => { const s = Math.sin(a), c = Math.cos(a); let d = from; for (; d < 130 && street(x + s * (d + 5), z + c * (d + 5)).d > 1.2; d += 5) { if (stop && Math.abs(d + 2.5 - stop) < 4) continue; for (let k = 0; k < across; k++) { const u = (k - (across - 1) / 2) * w; put(tile, x + s * (d + 2.5) + c * u, z + c * (d + 2.5) - s * u, a, true, .4) } } return d }
  const clearing = ([x, z, a], from, to, half) => boxes.push({x: x + Math.sin(a) * (from + to) / 2, z: z + Math.cos(a) * (from + to) / 2, a, w: half, l: (to - from) / 2})
  clearing(P, 16, front('palace', P, 16, 1, 5.4, 'drive', Math.hypot(G[0] - P[0], G[1] - P[1])) + 4, 24)
  { const s = mid(shape('bus_station').line); const Q = mark('busstand', ...s, null, 3); clearing(Q, 8, front('busstand', Q, 7.2, 3, 12, 'yard') + 4, 19) } mark('temple', ...N('Aatmeshwar Mandir')); mark('pump', ...N('Nayra Petroleum'), null, .8)
  { const l = shape('prison').line; mark('jail', ...mid(l), square(l, ...mid(l))) } { const l = shape('school').line; mark('hall0', ...mid(l), square(l, ...mid(l))) }
  const bigs = shapes.filter(s => s.kind === 'building').sort((a, b) => long(b.line).b - long(a.line).b); { const l = bigs[0].line; mark('hall1', ...mid(l), square(l, ...mid(l))) } { const l = bigs[1].line; mark('hall3', ...mid(l), square(l, ...mid(l))) }
  mark('hall2', ...N('SDH Sawantwadi')); { const l = shape('stadium').line, m = mid(l); mark('stand', m[0] + 34, m[1], -Math.PI / 2) }
  const park = shape('park').line; { const s = street(...mid(park), 5), m = mid(park), d = Math.hypot(s.x - m[0], s.z - m[1]); mark('garden', s.x + (m[0] - s.x) / d * (7), s.z + (m[1] - s.z) / d * 7, null, .6) }
  const field = shape('stadium').line, open = (x, z) => inside(field, x, z) || inside(park, x, z)
  const by = (x, z) => { const s = street(x, z, 5); return [s.x, s.z] } // the street nearest to a place
  mark('toys0', ...by(-40, 800)); mark('toys1', ...by(-20, 850))
  for (let k = 0; k < 9; k++) mark('market' + k % 3, ...by(N('Ubha Bazaar')[0], N('Ubha Bazaar')[1]), null, 1.2)
  for (let k = 0; k < 4; k++) mark('market' + k % 3, ...by(...N('Aapla Bazar')), null, 1.2)
  // The buildings that are on the map stand where they really are.
  let r = 1234567; const rnd = () => (r = Math.imul(r, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff
  let real = 0; for (const s of bigs.slice(2)) { const m = mid(s.line), e = long(s.line), k = e.b > 13 ? 'wada' + (rnd() * 4 | 0) : 'house' + (rnd() * 8 | 0), a = square(s.line, ...m); if (free(foot(k, ...m, a), 1.2)) { put(k, ...m, a, true, .3); real++ } }
  // The rest: shops wall to wall round the markets, the bus stand and the main road, houses with gardens further out.
  const centres = [[N('Ubha Bazaar'), 210], [N('Sawantwadi Bus Stand'), 170], [[-257, 960], 150], [[-120, 590], 130], [[-250, 1190], 130], [[-292, -180], 120]]
  const busy = (x, z) => Math.max(...centres.map(([c, R]) => 1 - Math.hypot(x - c[0], z - c[1]) / R / 1.6))
  const count = {}
  for (const s of lines) for (const side of [1, -1]) {
    let S = 6 + rnd() * 6, at = 0, i = 0; const total = s.line.reduce((n, p, k) => k ? n + Math.hypot(p[0] - s.line[k - 1][0], p[1] - s.line[k - 1][1]) : 0, 0)
    const where = d => { while (i + 2 < s.line.length && at + Math.hypot(s.line[i + 1][0] - s.line[i][0], s.line[i + 1][1] - s.line[i][1]) < d) { at += Math.hypot(s.line[i + 1][0] - s.line[i][0], s.line[i + 1][1] - s.line[i][1]); i++ } const a = s.line[i], b = s.line[i + 1], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, (d - at) / h); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])] }
    while (S < total - 4) {
      const [x, z, A] = where(S), b = busy(x, z), trade = b > (s.main ? .05 : .32) || (s.main && rnd() < .3 && S < town.town - 250), out = s.main && S > town.town - 180
      if (out && rnd() < .6) { S += 14; continue }
      const name = trade ? (b > .55 && rnd() < .22 ? 'block' + (rnd() * 6 | 0) : 'shop' + (rnd() * 10 | 0)) : rnd() < .17 ? 'wada' + (rnd() * 4 | 0) : 'house' + (rnd() * 8 | 0)
      const m = models[name], face = A - side * Math.PI / 2, back = s.half + (trade ? 1.2 + rnd() * .5 : 2.2 + rnd() * 6) + m.hi[2], X = x + Math.cos(A) * side * back, Z = z - Math.sin(A) * side * back, w = (m.hi[0] - m.lo[0]) / 2
      if (!open(X, Z) && free(foot(name, X, Z, face + (trade ? 0 : (rnd() - .5) * .16)), 1.1)) { put(name, X, Z, face, true, trade ? 0 : .8); count[name.replace(/\d/, '')] = (count[name.replace(/\d/, '')] || 0) + 1; S += w * 2 + (trade ? .25 + (rnd() < .15 ? 3 : 0) : 3 + rnd() * 12) } else S += 2.5
    }
  }
  // Second row behind the first where there is room, so the town has depth.
  for (const b of [...boxes]) { if (rnd() > .4 || b.w > 12) continue; const k = 'house' + (rnd() * 8 | 0), d = b.l + 9 + rnd() * 5, x = b.x - Math.sin(b.a) * d, z = b.z - Math.cos(b.a) * d, a = b.a + (rnd() < .5 ? 0 : Math.PI / 2) + (rnd() - .5) * .2; if (!open(x, z) && free(foot(k, x, z, a), 3)) { put(k, x, z, a, true, 1); count.second = (count.second || 0) + 1 } }
  // The garden: its wall, palms and benches.
  const around = (l, step, f) => { let left = 0; for (let k = 0; k < l.length; k++) { const a = l[k], b = l[(k + 1) % l.length], h = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = left; d < h; d += step) f(a[0] + (b[0] - a[0]) * d / h, a[1] + (b[1] - a[1]) * d / h, Math.atan2(b[0] - a[0], b[1] - a[1])); left = 0 } }
  around(park, 7, (x, z, a) => { const X = x + Math.sin(a) * 3.5, Z = z + Math.cos(a) * 3.5; if (free({x: X, z: Z, a: a - Math.PI / 2, w: 3.4, l: .3}, .7)) put('fence0', X, Z, a - Math.PI / 2) })
  const tree = (name, x, z, clear, gap) => { if (street(x, z).d < clear || wet(x, z, 0) || boxes.some(b => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * Math.cos(b.a) - dz * Math.sin(b.a)) < b.w + gap && Math.abs(dx * Math.sin(b.a) + dz * Math.cos(b.a)) < b.l + gap }) || trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 3.4)) return false; trees.push([x, z]); put(name, x, z, rnd() * 6.28, false); return true }, trees = []
  for (let k = 0; k < 30; k++) { const m = mid(park), a = rnd() * 6.28, d = 8 + rnd() * 45, x = m[0] + Math.sin(a) * d, z = m[1] + Math.cos(a) * d; if (inside(park, x, z)) tree('palm' + k % 3, x, z, 2, 1) }
  // Coconut palms round the lake, in the gardens and along the road out; banana plants behind the houses.
  around(lake, 13, (x, z, a) => { for (const s of [1, -1]) { const X = x + Math.cos(a) * s * 7.6, Z = z - Math.sin(a) * s * 7.6; if (!inside(lake, X, Z) && street(X, Z).d > .9 && edge(lake, X, Z) > 6.5) { put('palm' + (rnd() * 3 | 0), X, Z, rnd() * 6.28, false); trees.push([X, Z]) } } })
  for (const b of [...boxes]) if (b.w > 3.3 && b.w < 9) for (let k = 0; k < 2; k++) { const a = rnd() * 6.28, d = Math.hypot(b.w, b.l) + 1 + rnd() * 4; tree(rnd() < .24 ? 'banana' + (rnd() * 2 | 0) : 'palm' + (rnd() * 3 | 0), b.x + Math.sin(a) * d, b.z + Math.cos(a) * d, 1.6, .9) }
  // Lamps on the main road and round the lake, electric poles on the others.
  const wires = []
  for (const s of lines) {
    let S = 9, at = 0, last = -1, side = s.main ? 1 : rnd() < .5 ? 1 : -1; const step = s.main ? 32 : 34
    for (let k = 0; k + 1 < s.line.length; k++) { const a = s.line[k], b = s.line[k + 1], h = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s.main && at > town.town) break
      if (at + h >= S) { const t = (S - at) / h, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, A = Math.atan2(b[0] - a[0], b[1] - a[1]), o = s.half + 1.15, X = x + Math.cos(A) * side * o, Z = z - Math.sin(A) * side * o, D = street(X, Z).d, hit = boxes.some(q => { const dx = X - q.x, dz = Z - q.z; return Math.abs(dx * Math.cos(q.a) - dz * Math.sin(q.a)) < q.w + .1 && Math.abs(dx * Math.sin(q.a) + dz * Math.cos(q.a)) < q.l + .1 })
        if (D > .8 && !hit) { if (s.main) { put('lamp', X, Z, A - side * Math.PI / 2, false); side = -side } else { put('pole', X, Z, A, false); if (last >= 0 && Math.hypot(placed[last][1] - X, placed[last][2] - Z) < 48) wires.push([last, placed.length - 1]); last = placed.length - 1 } S += step } else S += 3 }
      at += h }
  }
  around(lake, 28, (x, z, a) => { for (const s of [1, -1]) { const X = x + Math.cos(a) * s * 3.4, Z = z - Math.sin(a) * s * 3.4; if (!inside(lake, X, Z) && street(X, Z).d > .8) put('bench', X, Z, Math.atan2(Math.cos(a) * -s, Math.sin(a) * s), false) } })
  // Boards: welcome at both ends, the lake, the way to Amboli.
  const post = (name, S, side, back) => { let at = 0; for (let k = 0; k + 1 < main.length; k++) { const a = main[k], b = main[k + 1]; at += Math.hypot(b[0] - a[0], b[1] - a[1]); if (at < S) continue; const A = Math.atan2(b[0] - a[0], b[1] - a[1]); for (let o = 6.9; o < 12; o += .5) { const x = a[0] + Math.cos(A) * side * o, z = a[1] - Math.sin(A) * side * o; if (street(x, z).d > 1) { put(name, x, z, back ? A : A + Math.PI, false); return } } } }
  post('town', 60, -1); post('town', town.town - 40, 1, true); post('way', 520, -1); post('way', town.town - 420, -1); { let b = [1e9]; for (const p of main) { const d = edge(lake, ...p); if (d < b[0]) b = [d, p] } const k = main.indexOf(b[1]); post('lake', k * 2 + 30, 1) }
  console.log(`${placed.length} placed: ${real} on their mapped spots, ${Object.entries(count).map(([k, v]) => v + ' ' + k).join(', ')}, ${wires.length} spans of wire`)
  return {placed, wires, boxes, lines, lake, river, shapes}
}

const report = () => console.log(Object.entries(models).map(([k, m]) => `${k} ${tris(m.near)}/${tris(m.far)}`).join(', '))
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--use-angle=d3d11']})
try {
  const page = await browser.newPage({viewport: {width: 1800, height: 1000}})
  page.on('console', m => m.type() === 'error' && console.log(m.text()))
  await page.setContent('<body style="margin:0"><canvas id=a width=2048 height=2048></canvas></body>')
  const atlas = await page.evaluate(list => {
    const c = document.getElementById('a').getContext('2d'); c.fillStyle = '#777'; c.fillRect(0, 0, 2048, 2048)
    for (const s of list) {
      c.save(); c.translate(s.x, s.y); c.fillStyle = s.bg; c.fillRect(-3, -3, s.w + 6, s.h + 6); if (s.edge) { c.strokeStyle = s.edge; c.lineWidth = Math.max(3, s.h * .035); c.strokeRect(s.h * .05, s.h * .05, s.w - s.h * .1, s.h * .9) }
      c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [t, z, k, y] of s.lines) { c.font = `bold ${z}px "Nirmala UI", Mangal, "Segoe UI", sans-serif`; c.fillStyle = k; c.fillText(t, s.w / 2, y, s.w * .92) } c.restore()
    }
    // A little weather on the paint.
    let r = 7; const f = () => (r = r * 16807 % 2147483647) / 2147483647; for (let k = 0; k < 5000; k++) { c.fillStyle = `rgba(${f() < .5 ? '40,30,20' : '255,250,235'},${f() * .08})`; c.fillRect(f() * 2048, f() * 2048, 1 + f() * 26, 1 + f() * 3) }
    return document.getElementById('a').toDataURL('image/png').split(',')[1]
  }, signs)
  if (look) {
    const dir = process.env.RV_LOOK || os.tmpdir(); fs.mkdirSync(dir, {recursive: true}); report()
    const js = (await build({stdin: {contents: `
      import * as T from 'three';import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
      const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(1800,1000);r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;document.body.replaceChildren(r.domElement)
      const env=new T.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture,tex=async(b,srgb)=>{const i=new Image();i.src='data:image/png;base64,'+b;await i.decode();const t=new T.Texture(i);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;if(srgb)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t}
      let mats
      window.ready=async(atlas,walls)=>{const m={};for(const [k,{d,n,sx,sy}] of Object.entries(walls)){const a=await tex(d,true),b=await tex(n);for(const t of [a,b])t.repeat.set(1/sx,1/sy);m[k]=new T.MeshStandardMaterial({map:a,normalMap:b,vertexColors:true,roughness:.9})}
       m.picture=new T.MeshStandardMaterial({map:await tex(atlas,true),roughness:.5});m.surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.6});m.window=new T.MeshStandardMaterial({color:0x222a28,roughness:.1});m.glow=new T.MeshStandardMaterial({vertexColors:true,emissive:0xffcc88,emissiveIntensity:.6});mats=m}
      window.show=async(list,box)=>{const s=new T.Scene();s.background=new T.Color(0x9db4c4);s.environment=env;s.environmentIntensity=.55;const R=Math.hypot(...box)/2,sun=new T.DirectionalLight(0xfff0dc,3);sun.position.set(R*1.4,R*2.4,R*2);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);const c0=sun.shadow.camera;c0.left=c0.bottom=-R*1.3;c0.right=c0.top=R*1.3;c0.far=R*8;sun.shadow.bias=-.0005;s.add(sun);const g0=new T.Mesh(new T.PlaneGeometry(900,900).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x7a5a44}));g0.receiveShadow=true;s.add(g0)
       for(const q of list){const g=new T.BufferGeometry();for(const [k,n,a] of [['position',3,q.p],['normal',3,q.n],['color',3,q.c],['uv',2,q.uv]])if(a)g.setAttribute(k,new T.BufferAttribute(Float32Array.from(a),n));g.setIndex(q.i);const o=new T.Mesh(g,mats[q.kind]);o.castShadow=o.receiveShadow=true;s.add(o)}
       const c=new T.PerspectiveCamera(34,.9,.1,900),W=Math.max(box[0],box[2]*.8),D=W*1.05+box[1]*.75+3;r.setScissorTest(true);for(const [x,p] of [[0,[D*.55,box[1]*.42+1.2,D*1.05+box[2]*.35]],[900,[-D*1.05,box[1]*.9+3,-D*.7]]]){r.setScissor(x,0,900,1000);r.setViewport(x,0,900,1000);c.position.set(...p);c.lookAt(0,box[1]*.42,0);c.updateProjectionMatrix();r.render(s,c)}}`, resolveDir: root}, bundle: true, write: false, format: 'iife'})).outputFiles[0].text
    await page.addScriptTag({content: js}); const b64 = n => fs.readFileSync(path.join(art, n + '.png')).toString('base64'), W = (n, sx, sy) => ({d: b64(n + '_d'), n: b64(n + '_n'), sx, sy})
    await page.evaluate(a => window.ready(...a), [atlas, {plaster: W('plaster', 2.4, 2.4), concrete: W('plaster', 2.4, 2.4), laterite: W('laterite', 1.92, 1.6), tile: W('roof_tile', 1.92, 1.92), tin: W('tin', 1.92, 1.92)}])
    for (const [k, m] of Object.entries(models)) for (const far of process.argv.includes('--far') ? [false, true] : [false]) { await page.evaluate(a => window.show(...a), [(far ? m.far : m.near).map(q => ({kind: q.kind, p: [...q.p], n: [...q.n], c: [...q.c], i: [...q.i], uv: q.uv && [...q.uv]})), [m.hi[0] - m.lo[0], m.hi[1], m.hi[2] - m.lo[2]]]); await page.screenshot({path: path.join(dir, k + (far ? '-far' : '') + '.jpg'), type: 'jpeg', quality: 85}) }
  } else {
    const plan = layout()
    if (map) {
      const flat = {placed: plan.placed, boxes: plan.boxes, lines: plan.lines, lake: plan.lake, shapes: plan.shapes, wires: plan.wires}
      await page.evaluate(({boxes, lines, lake, placed, wires}) => { document.body.innerHTML = '<canvas id=m width=1800 height=1800></canvas>'; const c = document.getElementById('m').getContext('2d'); c.fillStyle = '#e8e4d4'; c.fillRect(0, 0, 1800, 1800); const k = .75, X = x => 900 + (x + 200) * k, Y = z => 900 - (z - 640) * k; c.fillStyle = '#6fa8c8'; c.beginPath(); lake.forEach(p => c.lineTo(X(p[0]), Y(p[1]))); c.fill(); for (const s of lines) { c.lineWidth = s.half * 2 * k; c.strokeStyle = s.main ? '#d8743a' : '#999'; c.beginPath(); s.line.forEach(p => c.lineTo(X(p[0]), Y(p[1]))); c.stroke() } for (const b of boxes) { c.save(); c.translate(X(b.x), Y(b.z)); c.rotate(b.a); c.fillStyle = '#7a3b2a'; c.fillRect(-b.w * k, -b.l * k, b.w * 2 * k, b.l * 2 * k); c.fillStyle = '#ffd050'; c.fillRect(-b.w * k, -(b.l) * k - .5, b.w * 2 * k, 1.5); c.restore() } c.font = '12px sans-serif'; for (const [n, x, z] of placed) { if (/palm|banana/.test(n)) { c.fillStyle = '#2f7a2a'; c.fillRect(X(x) - 1, Y(z) - 1, 2.5, 2.5) } else if (/lamp|pole/.test(n)) { c.fillStyle = n === 'lamp' ? '#e0c000' : '#000'; c.fillRect(X(x) - 1, Y(z) - 1, 2, 2) } else if (!/house|shop|wada|block|market|fence|bench|yard|drive/.test(n)) { c.fillStyle = '#c00'; c.fillText(n, X(x), Y(z)) } } c.strokeStyle = '#0008'; c.lineWidth = .5; for (const [a, b] of wires) { c.beginPath(); c.moveTo(X(placed[a][1]), Y(placed[a][2])); c.lineTo(X(placed[b][1]), Y(placed[b][2])); c.stroke() } }, flat)
      await (await page.$('#m')).screenshot({path: path.join(process.env.RV_LOOK || os.tmpdir(), 'plan.jpg'), type: 'jpeg', quality: 88})
    } else {
      const blobs = [], seen = new Map(); let at = 0
      const keep = b => { b = Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength); const id = createHash('sha1').update(b).digest('hex'); if (seen.has(id)) return seen.get(id); const q = [at, b.length], pad = (4 - b.length % 4) % 4; blobs.push(b, Buffer.alloc(pad)); at += b.length + pad; seen.set(id, q); return q }
      const section = q => {
        const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], count = q.p.length / 3, t = new T.Color(); for (let k = 0; k < q.p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], q.p[k]); hi[k % 3] = Math.max(hi[k % 3], q.p[k]) }
        const size = hi.map((h, j) => Math.max(1e-6, h - lo[j])), P = Uint16Array.from(q.p, (v, k) => Math.round((v - lo[k % 3]) / size[k % 3] * 65535)), N = new Int16Array(count * 2), col = new Uint8Array(count * 4)
        for (let k = 0; k < count; k++) { let x = q.n[k * 3], y = q.n[k * 3 + 1]; const z = q.n[k * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b } N[k * 2] = Math.round(x * 32767); N[k * 2 + 1] = Math.round(y * 32767); t.setRGB(...[0, 1, 2].map(j => Math.min(1, Math.max(0, q.c[k * 3 + j])))).convertLinearToSRGB(); col.set([t.r * 255, t.g * 255, t.b * 255].map(Math.round), k * 4) }
        const wide = count > 65535, o = {kind: q.kind, lo, size, pos: keep(P), nrm: keep(N), rgb: keep(col), shine: keep(Uint8Array.from(q.s, v => Math.round(Math.min(1, v) * 255))), wide, idx: keep(wide ? q.i : Uint16Array.from(q.i))}; if (q.uv) o.uv = keep(q.uv); return o
      }
      const names = Object.keys(models), r3 = l => l.map(v => +v.toFixed(3)), head = Buffer.from(JSON.stringify({image: keep(Buffer.from(atlas, 'base64')), models: names.map(n => ({name: n, lo: r3(models[n].lo), hi: r3(models[n].hi), near: models[n].near.map(section), far: models[n].far.map(section)})), placed: plan.placed.map(([n, ...v]) => [names.indexOf(n), ...v]), wires: plan.wires}))
      const full = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]), size = Buffer.alloc(4); size.writeInt32LE(full.length); fs.writeFileSync(process.env.RV_TOWN_OUTPUT || path.join(data, 'Cars/town.rvc'), Buffer.concat([Buffer.from('RVC2'), size, full, ...blobs]))
      report(); console.log(`town: ${(plan.placed.reduce((n, [k]) => n + tris(models[k].near), 0) / 1e6).toFixed(2)} M triangles near, ${(plan.placed.reduce((n, [k]) => n + tris(models[k].far), 0) / 1e3).toFixed(0)} k far, ${(fs.statSync(path.join(data, 'Cars/town.rvc')).size / 1e6).toFixed(1)} MB`)
    }
  }
} finally { await browser.close() }
