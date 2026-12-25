// Exports the other ghats of the web game for the Unreal build.
// Run from the Gamedev folder: node Unreal/tools/export-ghats.mjs
//
// <ghat>_road.bin  float32 [x, z, y] per point, 2 m apart, uphill, the same line as Web/routes.mjs.
// <zone>_dem.bin   as amboli_dem.bin: int32 [cols, rows], float32 [x0, z0, step], float32 heights.
//                  Sampled from the elevation tiles at 20 m, with 5.5 km of hills around the road.
import fs from 'node:fs'
import path from 'node:path'
import {gunzipSync} from 'node:zlib'

const root = process.cwd(), from = path.join(root, 'Assets/Tracks/WesternGhats'), out = path.join(root, 'Unreal/RedlineValley/Content/Data')
const {stages} = JSON.parse(fs.readFileSync(path.join(from, 'ghats.json'), 'utf8'))
const roads = JSON.parse(fs.readFileSync(path.join(from, 'roads.json'), 'utf8'))
const tiles = new Map()
// As prepare.mjs, but the tiles join: a point past the edge is read from the next one.
function elevation(lon, lat) {
  lon = Math.min(73.9999, Math.max(73, lon)); lat = Math.min(18.9999, Math.max(16, lat))
  const t = Math.floor(lat)
  if (!tiles.has(t)) tiles.set(t, gunzipSync(fs.readFileSync(path.join(from, `N${t}E073.hgt.gz`))))
  const buf = tiles.get(t), x = (lon - 73) * 3600, y = (t + 1 - lat) * 3600, i = Math.floor(x), j = Math.floor(y)
  const read = (a, b) => Math.max(0, buf.readInt16BE((Math.min(3600, b) * 3601 + Math.min(3600, a)) * 2))
  const row = k => read(i, k) * (i + 1 - x) + read(i + 1, k) * (x - i)
  return row(j) * (j + 1 - y) + row(j + 1) * (y - j)
}
const zones = {}
for (const [key, s] of Object.entries(stages)) {
  const b = Buffer.from(s.path, 'base64'), n = b.length / 12, road = new Float32Array(n * 3)
  const down = b.readInt32LE(8) > b.readInt32LE(b.length - 4) // some are stored from the top
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) road[i * 3 + k] = b.readInt32LE(((down ? n - 1 - i : i) * 3 + k) * 4) / 100
  fs.writeFileSync(path.join(out, key + '_road.bin'), Buffer.from(road.buffer))
  const z = zones[s.zone] ??= {x: [1e9, -1e9], z: [1e9, -1e9]}
  let length = 0
  for (let i = 0; i < n; i++) {
    z.x = [Math.min(z.x[0], road[i * 3]), Math.max(z.x[1], road[i * 3])]
    z.z = [Math.min(z.z[0], road[i * 3 + 1]), Math.max(z.z[1], road[i * 3 + 1])]
    if (i) length += Math.hypot(road[i * 3] - road[i * 3 - 3], road[i * 3 + 1] - road[i * 3 - 2])
  }
  const [lon, lat] = s.zone === 'gaganbawada' ? [73.831253, 16.544616] : roads[key][Math.floor(roads[key].length / 2)]
  Object.assign(z, {lon, lat})
  console.log(key, (length / 1000).toFixed(2), 'km', s.bottom, '->', s.top, 'm')
}
for (const [zone, {x, z, lon, lat}] of Object.entries(zones)) {
  const step = 20, pad = 5500, X = 111200 * Math.cos(lat * Math.PI / 180), Z = 111200
  const x0 = Math.floor((x[0] - pad) / step) * step, z0 = Math.floor((z[0] - pad) / step) * step
  const cols = Math.ceil((x[1] + pad - x0) / step) + 1, rows = Math.ceil((z[1] + pad - z0) / step) + 1
  const head = Buffer.alloc(20)
  head.writeInt32LE(cols, 0); head.writeInt32LE(rows, 4); head.writeFloatLE(x0, 8); head.writeFloatLE(z0, 12); head.writeFloatLE(step, 16)
  const h = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) h[r * cols + c] = elevation(lon - (x0 + c * step) / X, lat + (z0 + r * step) / Z)
  fs.writeFileSync(path.join(out, zone + '_dem.bin'), Buffer.concat([head, Buffer.from(h.buffer)]))
  // The road must lie on this ground: how far apart are they on average?
  let sum = 0, n = 0
  for (const [key, s] of Object.entries(stages)) if (s.zone === zone) {
    const b = fs.readFileSync(path.join(out, key + '_road.bin')), f = new Float32Array(b.buffer, b.byteOffset, b.length / 4)
    for (let i = 0; i < f.length; i += 90) { const c = Math.round((f[i] - x0) / step), r = Math.round((f[i + 1] - z0) / step); sum += Math.abs(h[r * cols + c] - f[i + 2]); n++ }
  }
  console.log('ground', zone, cols, 'x', rows, `${((cols * rows * 4) / 1e6).toFixed(1)} MB, road off the ground by ${(sum / n).toFixed(1)} m on average`)
}
