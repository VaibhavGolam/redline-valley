// Exports Sawantwadi and the road from it to Amboli for the Unreal build.
// Run from the Gamedev folder: node Unreal/tools/export-town.mjs [folder for a picture of the map]
//
// Streets, lake, river and landmarks: OpenStreetMap (Assets/Tracks/Sawantwadi), ODbL. Heights: SRTM.
//
// sawantwadi_road.bin  float32 [x, z, y] per point, 2 m apart: the main road, from the south of the town
//                      through it and up the ghat. Its last 15 km are the game's Amboli Ghat, untouched.
// sawantwadi_dem.bin   as amboli_dem.bin, but the low country is smoothed: there the radar saw roofs and
//                      treetops, not the ground.
// sawantwadi_town.json streets, lake, river, landmarks.
import fs from 'node:fs'
import path from 'node:path'
import {gunzipSync} from 'node:zlib'

const root = process.cwd(), out = path.join(root, 'Unreal/RedlineValley/Content/Data')
const X = 107060, Z = 110658
export const place = (lon, lat) => [(73.82 - lon) * X, (lat - 15.9) * Z]
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

// ---- the ground
const tile = gunzipSync(fs.readFileSync(path.join(root, 'Assets/Tracks/N15E073.hgt.gz')))
function radar(x, z) {
  const u = clamp((.82 - x / X) * 3600, 0, 3599.99), v = clamp((.1 - z / Z) * 3600, 0, 3599.99), i = Math.floor(u), j = Math.floor(v)
  const read = k => lerp(tile.readInt16BE(2 * k), tile.readInt16BE(2 * k + 2), u - i)
  return lerp(read(j * 3601 + i), read((j + 1) * 3601 + i), v - j)
}
const x0 = -21000, z0 = -5500, step = 20, cols = 1351, rows = 831
const raw = new Float32Array(cols * rows)
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) raw[r * cols + c] = radar(x0 + c * step, z0 + r * step)
function blur(from, metres) {
  const s = metres / step, n = Math.ceil(s * 3), w = Array.from({length: 2 * n + 1}, (_, i) => Math.exp(-((i - n) ** 2) / (2 * s * s))), sum = w.reduce((a, b) => a + b)
  let a = from
  for (const [dc, dr] of [[1, 0], [0, 1]]) {
    const b = new Float32Array(a.length)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let t = 0
      for (let i = -n; i <= n; i++) t += w[i + n] * a[clamp(r + dr * i, 0, rows - 1) * cols + clamp(c + dc * i, 0, cols - 1)]
      b[r * cols + c] = t / sum
    }
    a = b
  }
  return a
}
const wide = blur(raw, 95), steep = new Float32Array(cols * rows)
for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const k = r * cols + c; steep[k] = Math.hypot(wide[k + 1] - wide[k - 1], wide[k + cols] - wide[k - cols]) / (2 * step) }
const hilly = blur(steep, 120), dem = new Float32Array(cols * rows)
for (let k = 0; k < dem.length; k++) dem[k] = lerp(wide[k], raw[k], smooth(.09, .24, hilly[k]) * smooth(85, 190, wide[k]))
// Cubic between the points, as the game reads it: no creases along the grid.
function ground(x, z) {
  const u = clamp((x - x0) / step, 1, cols - 2.001), v = clamp((z - z0) / step, 1, rows - 2.001), i = Math.floor(u), j = Math.floor(v)
  const w = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = w(u - i), b = w(v - j)
  let h = 0
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += a[p] * b[q] * dem[(j + q - 1) * cols + i + p - 1]
  return h
}

// ---- lines
const key = p => p.lon.toFixed(6) + ',' + p.lat.toFixed(6)
// Rounds every corner, then walks along it in equal steps.
function round(points, reach) {
  const p = points.filter((q, i) => !i || far(q, points[i - 1]) > .5), line = [p[0]]
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], la = far(a, b), lc = far(b, c), d = Math.min(reach, la * .49, lc * .49)
    const s = [b[0] + (a[0] - b[0]) * d / la, b[1] + (a[1] - b[1]) * d / la], e = [b[0] + (c[0] - b[0]) * d / lc, b[1] + (c[1] - b[1]) * d / lc]
    for (let k = 0; k <= 8; k++) { const t = k / 8, m = 1 - t; line.push([0, 1].map(j => m * m * s[j] + 2 * m * t * b[j] + t * t * e[j])) }
  }
  line.push(p.at(-1)); return line
}
function walk(line, gap = 2) {
  let long = 0
  for (let i = 1; i < line.length; i++) long += far(line[i], line[i - 1])
  const n = Math.max(2, Math.round(long / gap)), by = long / n, res = [line[0].slice(0, 2)]
  let left = by
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1], d = far(a, line[i])
    while (d >= left && res.length < n) { const t = left / d; a = [lerp(a[0], line[i][0], t), lerp(a[1], line[i][1], t)]; res.push(a); d = far(a, line[i]); left = by }
    left -= d
  }
  res.push(line.at(-1).slice(0, 2)); return res
}
const ease = (list, metres, gap = 2) => { // smooths a row of numbers, keeping its ends
  const s = metres / gap, n = Math.ceil(s * 2.5)
  return list.map((_, i) => { const m = Math.min(n, i, list.length - 1 - i); let t = 0, w = 0; for (let k = -m; k <= m; k++) { const g = Math.exp(-k * k / (2 * s * s)); t += g * list[i + k]; w += g } return t / w })
}

// ---- the main road
const osm = JSON.parse(fs.readFileSync(path.join(root, 'Assets/Tracks/Sawantwadi/sawantwadi-osm.json'), 'utf8')).elements
const middle = place(73.8219, 15.9062), REACH = 1000
const ways = osm.filter(w => w.type === 'way' && w.geometry && ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential'].includes(w.tags?.highway))
const route = JSON.parse(fs.readFileSync(path.join(root, 'Assets/Tracks/amboli-route.json'), 'utf8')).routes[0].geometry.coordinates
const ghat = JSON.parse(fs.readFileSync(path.join(root, 'Assets/Tracks/amboli.json'), 'utf8')).path

// Shortest way over the streets between two of their points: past Shiv Udyan and up the west shore of the lake.
const net = new Map(), at = new Map()
for (const w of ways) w.geometry.forEach((p, i) => {
  const k = key(p); at.set(k, place(p.lon, p.lat)); if (!net.has(k)) net.set(k, [])
  if (i) { const q = key(w.geometry[i - 1]), d = far(at.get(k), at.get(q)); net.get(k).push([q, d]); net.get(q).push([k, d]) }
})
const near = p => [...at].reduce((b, [k, q]) => far(p, q) < b[1] ? [k, far(p, q)] : b, ['', 1e9])[0]
function trip(from, to, shut = () => false) {
  const cost = new Map([[from, 0]]), back = new Map(), open = new Set([from])
  while (open.size) {
    const k = [...open].reduce((a, b) => cost.get(a) < cost.get(b) ? a : b); open.delete(k)
    if (k === to) break
    for (const [q, d] of net.get(k)) if (!shut(at.get(q)) && cost.get(k) + d < (cost.get(q) ?? 1e9)) { cost.set(q, cost.get(k) + d); back.set(q, k); open.add(q) }
  }
  const res = [to]; while (res[0] !== from) { const b = back.get(res[0]); if (!b) throw new Error('no way through'); res.unshift(b) }
  return res
}
const south = near(place(73.82365, 15.8968)), shore = near(place(route[0][0], route[0][1]))
const east = p => far(p, place(73.8246, 15.9045)) < 160 // the palace side
const start = trip(south, shore, east), begin = start.map(k => at.get(k))
const town = route.map(p => place(p[0], p[1]))
let split = 0, run = 0
while (run < 1700) { run += far(town[split], town[split + 1]); split++ }
const join = town[split]
let g = 0; for (let i = 1; i < 3000; i++) if (far(ghat[i], join) < far(ghat[g], join)) g = i
const lead = walk(round([...begin, ...town.slice(1, split), ghat[g + 6]], 15))
const rest = ghat.slice(g + 7)
let trimmed = 0, cut = 0
while (trimmed < 14000) { trimmed += far(ghat[cut], ghat[cut + 1]); cut++ }
const main = [...lead, ...rest.map(p => [p[0], p[1]])], keep = lead.length + cut - g - 7 // from here the ghat as it always was
{
  const low = ease(main.map(p => ground(p[0], p[1])), 55)
  main.forEach((p, i) => { p[2] = i < lead.length ? low[i] : lerp(low[i], rest[i - lead.length][2], smooth(keep - 500, keep - 20, i)) })
}

// ---- the other streets
const done = new Set(start.slice(1).map((k, i) => [k, start[i]].sort().join('|')))
{ const r = route.slice(0, split + 40).map(p => near(place(p[0], p[1]))); for (let i = 1; i < r.length; i++) done.add([r[i], r[i - 1]].sort().join('|')) }
const rank = {trunk: 0, primary: 0, secondary: 0, tertiary: 1, unclassified: 2, residential: 2}, half = [4.6, 4.3, 3.7]
let bits = []
for (const w of ways) {
  let line = []
  const end = () => { if (line.length > 1) bits.push({rank: rank[w.tags.highway], keys: line}); line = [] }
  w.geometry.forEach((p, i) => {
    const k = key(p), was = i ? key(w.geometry[i - 1]) : ''
    const inside = far(at.get(k), middle) < (rank[w.tags.highway] < 2 ? REACH : REACH - 180)
    if (!inside) return end()
    if (line.length && done.has([k, was].sort().join('|'))) end()
    line.push(k)
  })
  end()
}
// Ways that simply go on from one another become one street.
const turn = (a, b, c) => { const p = at.get(a), q = at.get(b), r = at.get(c); return Math.abs(Math.atan2((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]), (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]))) }
for (let again = true; again;) {
  again = false
  outer: for (const a of bits) for (const b of bits) if (a !== b && a.rank === b.rank) for (const [p, q] of [[a.keys, b.keys], [a.keys, b.keys.slice().reverse()], [a.keys.slice().reverse(), b.keys]])
    if (p.at(-1) === q[0] && turn(p.at(-2), q[0], q[1]) < .6) { bits = bits.filter(s => s !== a && s !== b); bits.push({rank: a.rank, keys: [...p, ...q.slice(1)]}); again = true; break outer }
}
// Only streets that can be reached from the main road.
const reached = [...main.slice(0, lead.length)]
let streets = [], waiting = bits.map(b => ({...b, line: walk(round(b.keys.map(k => at.get(k)), b.rank < 2 ? 11 : 8))})).filter(b => b.line.length > 12)
for (let more = true; more;) {
  more = false
  waiting = waiting.filter(b => {
    if (!b.line.some(p => reached.some(q => far(p, q) < 5))) return true
    streets.push(b); reached.push(...b.line); more = true; return false
  })
}
streets.sort((a, b) => a.rank - b.rank || b.line.length - a.line.length)

// Heights: every street follows the ground, but meets the ones built before it at exactly their height.
const built = main.slice(0, lead.length + 200).map(p => [...p, 4.9])
for (const s of streets) {
  s.half = half[s.rank]
  const h = ease(s.line.map(p => ground(p[0], p[1])), 30), fix = []
  s.line.forEach((p, i) => { let b = null, d = 1e9; for (const q of built) { const e = far(p, q); if (e < d) { d = e; b = q } } if (b && d < b[3]) fix.push([i, b[2] - h[i], d]) })
  const off = h.map((_, i) => {
    if (!fix.length) return 0
    let a = null, c = null
    for (const f of fix) { if (f[0] <= i) a = f; if (f[0] >= i && !c) c = f }
    if (a && c) return a === c ? a[1] : lerp(a[1], c[1], smooth(0, 1, (i - a[0]) / (c[0] - a[0])))
    const f = a ?? c; return f[1] * (1 - smooth(0, 70, Math.abs(f[0] - i)))
  })
  const free = i => !fix.some(f => f[0] === i)
  let y = h.map((v, i) => v + off[i])
  for (let k = 0; k < 60; k++) y = y.map((v, i) => i && i < y.length - 1 && free(i) ? (y[i - 1] + 2 * v + y[i + 1]) / 4 : v)
  s.line.forEach((p, i) => { p[2] = y[i] })
  const long = s.line.length - 1
  s.shut = [0, long].map(i => !fix.some(f => Math.abs(f[0] - i) < 4))
  built.push(...s.line.map(p => [...p, s.half]))
}
// An end that another street runs into later is not closed.
for (const s of streets) [0, s.line.length - 1].forEach((i, e) => { if (s.shut[e] && streets.some(o => o !== s && o.line.some(p => far(p, s.line[i]) < o.half))) s.shut[e] = false })

// ---- water
const water = osm.find(w => w.tags?.natural === 'water' && w.geometry)
let lake = water.geometry.map(p => place(p.lon, p.lat)); if (far(lake[0], lake.at(-1)) < 1) lake.pop()
{ // rounded, and kept clear of every road
  const n = lake.length, line = round([...lake.slice(n - 2), ...lake, ...lake.slice(0, 2)], 6); lake = walk(line, 3)
  const a = lake.findIndex(p => far(p, water.geometry.map(q => place(q.lon, q.lat))[0]) < 6)
  let b = lake.length - 1; while (b > a + 20 && far(lake[b], lake[a]) > 3.2) b--
  lake = lake.slice(a, b)
  for (let k = 0; k < 12; k++) {
    lake = lake.map(p => { let q = p; for (const r of built) { const d = far(q, r), want = r[3] + 3.6; if (d < want && d > .01) q = [r[0] + (q[0] - r[0]) * want / d, r[1] + (q[1] - r[1]) * want / d] } return q })
    lake = lake.map((p, i) => { const u = lake.at(i - 1), v = lake[(i + 1) % lake.length]; return [(u[0] + 2 * p[0] + v[0]) / 4, (u[1] + 2 * p[1] + v[1]) / 4] })
  }
}
const rim = lake.map(p => { let b = 1e9, y = 0; for (const q of built) { const d = far(p, q); if (d < b) { b = d; y = q[2] } } return b < 30 ? y : ground(p[0], p[1]) }).sort((a, b) => a - b)
const level = rim[Math.floor(rim.length * .04)] - 1.15
const stream = osm.find(w => w.tags?.waterway === 'river')
let river = walk(round(stream.geometry.map(p => place(p.lon, p.lat)), 25), 6).filter(p => far(p, middle) < 1700)
{ let y = 1e9; const h = ease(river.map(p => ground(p[0], p[1])), 80, 6), way = h[0] > h.at(-1) ? 1 : -1; for (let i = way > 0 ? 0 : river.length - 1; river[i]; i += way) { y = Math.min(y, h[i] - 2.7); river[i][2] = y } }

// ---- report, picture, files
const marks = {}
for (const w of osm) if (w.tags?.name && !w.tags.highway) { const q = w.lat ? w : w.bounds && {lon: (w.bounds.minlon + w.bounds.maxlon) / 2, lat: (w.bounds.minlat + w.bounds.maxlat) / 2}; if (q) marks[w.tags['name:en'] ?? w.tags.name] = place(q.lon, q.lat).map(v => +v.toFixed(1)) }
const shapes = osm.filter(w => w.type === 'way' && w.geometry && (w.tags?.building || w.tags?.historic || w.tags?.leisure || ['bus_station', 'school', 'prison'].includes(w.tags?.amenity)) && far(place(w.geometry[0].lon, w.geometry[0].lat), middle) < 1100)
  .map(w => ({name: w.tags.name ?? '', kind: w.tags.building ? 'building' : w.tags.historic ?? w.tags.leisure ?? w.tags.amenity, line: w.geometry.map(p => place(p.lon, p.lat).map(v => +v.toFixed(2)))}))
const grade = line => { let g = 0; for (let i = 5; i < line.length; i++) g = Math.max(g, Math.abs(line[i][2] - line[i - 5][2]) / far(line[i], line[i - 5])); return g }
const kink = line => { let g = 0; for (let i = 5; i < line.length - 5; i++) g = Math.max(g, Math.abs(line[i + 5][2] - 2 * line[i][2] + line[i - 5][2]) / 100); return g }
let total = 0; for (let i = 1; i < main.length; i++) total += far(main[i], main[i - 1])
let leadLong = 0; for (let i = 1; i < lead.length; i++) leadLong += far(lead[i], lead[i - 1])
console.log(`main ${(total / 1000).toFixed(2)} km, ${(leadLong / 1000).toFixed(2)} km of it in the town; steepest ${(grade(main.slice(0, keep)) * 100).toFixed(1)}% before the ghat, sharpest crest 1 in ${(1 / kink(main.slice(0, keep))).toFixed(0)} m`)
console.log(`${streets.length} streets, ${(streets.reduce((a, s) => a + s.line.length * 2, 0) / 1000).toFixed(1)} km, steepest ${(Math.max(...streets.map(s => grade(s.line))) * 100).toFixed(1)}%, closed ends ${streets.reduce((a, s) => a + s.shut.filter(Boolean).length, 0)}`)
console.log(`lake ${level.toFixed(1)} m, shore roads ${rim[0].toFixed(1)}..${rim.at(-1).toFixed(1)} m, river ${river[0][2].toFixed(1)} -> ${river.at(-1)[2].toFixed(1)} m`)
console.log('heights every km:', main.filter((_, i) => i % 500 === 0).map(p => p[2].toFixed(0)).join(' '))

const flat = new Float32Array(main.length * 3); main.forEach((p, i) => flat.set(p, i * 3))
fs.writeFileSync(path.join(out, 'sawantwadi_road.bin'), Buffer.from(flat.buffer))
const head = Buffer.alloc(20); head.writeInt32LE(cols, 0); head.writeInt32LE(rows, 4); head.writeFloatLE(x0, 8); head.writeFloatLE(z0, 12); head.writeFloatLE(step, 16)
fs.writeFileSync(path.join(out, 'sawantwadi_dem.bin'), Buffer.concat([head, Buffer.from(dem.buffer)]))
const plain = l => l.flatMap(p => p.map(v => +v.toFixed(3)))
fs.writeFileSync(path.join(out, 'sawantwadi_town.json'), JSON.stringify({town: Math.round(leadLong - 60), middle, level: +level.toFixed(2), streets: streets.map(s => ({half: s.half, shut: s.shut, line: plain(s.line)})), lake: plain(lake), river: plain(river), marks, shapes}))

if (process.argv[2]) {
  const {chromium} = await import('playwright-core')
  const S = .62, W = 1400, p2 = p => [(W / 2 - (p[0] - middle[0]) * S).toFixed(1), (W / 2 - (p[1] - middle[1]) * S).toFixed(1)].join()
  const tint = y => `hsl(${lerp(220, 0, clamp((y - 85) / 40, 0, 1))},70%,45%)`
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}"><rect width="100%" height="100%" fill="#f3efe4"/>`
  for (let z = -1100; z < 1100; z += 25) for (let x = -1100; x < 1100; x += 25) { const q = [middle[0] + x, middle[1] + z], [a, b] = p2([q[0] + 25, q[1] + 25]).split(','); s += `<rect x="${a}" y="${b}" width="${25 * S + .5}" height="${25 * S + .5}" fill="${tint(ground(...q))}" opacity=".28"/>` }
  s += `<path d="M${lake.map(p2).join('L')}Z" fill="#7ec0e8"/><path d="M${river.map(p2).join('L')}" fill="none" stroke="#39c" stroke-width="5"/>`
  for (const b of shapes) s += `<path d="M${b.line.map(p2).join('L')}Z" fill="${b.kind === 'building' ? '#c9a27a' : 'none'}" stroke="#3a7"/>`
  for (const t of streets) { s += `<path d="M${t.line.map(p2).join('L')}" fill="none" stroke="#444" stroke-width="${t.half * 2 * S}"/>`; t.shut.forEach((c, i) => { if (c) s += `<circle cx="${p2(t.line.at(i ? -1 : 0)).split(',')[0]}" cy="${p2(t.line.at(i ? -1 : 0)).split(',')[1]}" r="6" fill="red"/>` }) }
  s += `<path d="M${main.slice(0, lead.length + 400).map(p2).join('L')}" fill="none" stroke="#f60" stroke-width="6"/>`
  const line = main.slice(0, keep + 300); s += `<path d="M${line.map((p, i) => [50 + i * 1300 / line.length, 1380 - p[2] * 1.2].join()).join('L')}" fill="none" stroke="#000" stroke-width="2"/></svg>`
  const b = await chromium.launch({channel: 'chrome', headless: true}), page = await b.newPage({viewport: {width: W, height: W}})
  await page.setContent('<body style="margin:0">' + s + '</body>'); await page.screenshot({path: path.join(process.argv[2], 'town-net.png')}); await b.close()
}
